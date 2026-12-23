// Tells the club by e-mail whether fbkloka.si was really updated (SPEC.md §20.2, Maj 23. 12. 2026). Netlify sends such
// e-mails only on the Pro plan, and GitHub does not know how the Netlify build ended: on 1. 11. 2026 it failed and nobody
// saw it for a week. So this waits until https://fbkloka.si/verzija.txt shows the new commit, then sends one e-mail.
// Run by .github/workflows/obvestilo.yml. Environment:
//   EXPECT_SHA   the commit that must go live; empty = nothing was published
//   DATA_RUN     result of the scheduled run ("success", "failure", "cancelled"); empty for a normal push
//   MAIL_USER, MAIL_APP_PASSWORD   GitHub Secrets: a Gmail address (sender and recipient) and its app password
//   RUN_URL      link to the run
// Without the secrets nothing is sent; an error still fails the job, and then GitHub itself e-mails the owner.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SITE = "https://fbkloka.si";
const WAIT_MINUTES = 15; // a Netlify build with all checks takes a few minutes
const EVERY_SECONDS = 20;

export type Outcome = { sha: string; live: boolean; dataRun: string };

/** True when something the owner should look at went wrong. */
export function isError({ sha, live, dataRun }: Outcome): boolean {
  return (sha !== "" && !live) || (dataRun !== "" && dataRun !== "success");
}

/** Subject and text of the e-mail. No commit = a scheduled run that failed before publishing, or a test by hand. */
export function message(outcome: Outcome, runUrl: string): { subject: string; text: string } {
  const { sha, live, dataRun } = outcome;
  const runFailed = dataRun !== "" && dataRun !== "success";
  const details = `\n\nPodrobnosti: ${runUrl}`;
  if (sha !== "" && !live) {
    return {
      subject: "NAPAKA: fbkloka.si ni posodobljena",
      text: `Nova različica po ${WAIT_MINUTES} minutah še ni na strani. Stran deluje naprej s staro vsebino.\n\nPoglej Netlify > Deploys: tam piše, ali je gradnja padla ali je zmanjkalo kreditov.${details}`,
    };
  }
  if (sha === "" && runFailed) {
    return {
      subject: "NAPAKA: rezultati niso posodobljeni",
      text: `Samodejni zagon ni uspel, zato ni bilo objave. Stran deluje naprej s staro vsebino.${details}`,
    };
  }
  if (runFailed) {
    return {
      subject: "fbkloka.si je posodobljena, en korak ni uspel",
      text: `Nova vsebina je na strani, eden od korakov pa je javil napako (npr. Instagram ali novo tekmovanje).${details}`,
    };
  }
  if (sha === "") return { subject: "Preizkus: obvestila za fbkloka.si delujejo", text: `To je samo preizkus maila. Na strani se ni nič spremenilo.${details}` };
  return { subject: "fbkloka.si je uspešno posodobljena", text: `Nova vsebina je na ${SITE}/.\n\nRazličica: ${sha.slice(0, 7)}${details}` };
}

/** The e-mail as SMTP sends it: UTF-8 subject and text in base64, so "č" and "š" arrive in every mail program. */
export function toMime(address: string, subject: string, text: string): string {
  const base64 = (value: string) => Buffer.from(value, "utf8").toString("base64");
  return [
    `From: FBK Loka spletna stran <${address}>`,
    `To: <${address}>`,
    `Subject: =?UTF-8?B?${base64(subject)}?=`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    ...(base64(text).match(/.{1,76}/g) ?? []),
    "",
  ].join("\r\n");
}

async function liveVersion(): Promise<string> {
  try {
    const answer = await fetch(`${SITE}/verzija.txt`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return answer.ok ? (await answer.text()).trim() : "";
  } catch {
    return ""; // the site does not answer right now: try again
  }
}

async function main() {
  const sha = process.env.EXPECT_SHA?.trim() ?? "";
  const end = Date.now() + WAIT_MINUTES * 60_000;
  let live = false;
  while (sha !== "" && !(live = (await liveVersion()) === sha) && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, EVERY_SECONDS * 1000));
  }

  const outcome: Outcome = { sha, live, dataRun: process.env.DATA_RUN ?? "" };
  const { subject, text } = message(outcome, process.env.RUN_URL ?? "");
  console.log(`${subject}\n${text}`);

  const user = process.env.MAIL_USER?.trim();
  const password = process.env.MAIL_APP_PASSWORD?.replace(/\s/g, ""); // Google shows it in four groups
  if (user && password) {
    // The password goes to curl through stdin (-K -), never on the command line.
    const config = `user = "${user}:${password}"\n`;
    const file = join(mkdtempSync(join(tmpdir(), "mail-")), "mail.txt");
    writeFileSync(file, toMime(user, subject, text));
    execFileSync(
      "curl",
      ["-sS", "--fail", "--max-time", "60", "--url", "smtps://smtp.gmail.com:465", "--mail-from", user, "--mail-rcpt", user, "-T", file, "-K", "-"],
      { input: config, stdio: ["pipe", "inherit", "inherit"] },
    );
    console.log("E-mail sent.");
  } else {
    console.log("::warning::No e-mail: the secrets MAIL_USER and MAIL_APP_PASSWORD are not set (README.md).");
  }
  if (isError(outcome)) process.exit(1);
}

if (process.argv[1]?.endsWith("notify-deploy.ts")) await main();
