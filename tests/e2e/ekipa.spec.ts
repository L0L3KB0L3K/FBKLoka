// Browser tests for the hidden team pages (SPEC.md §19.8). The pages are built with PUBLIC_EKIPA_URL pointing at
// https://ekipa.test/exec (playwright.config.ts); every request there is answered by a mock that runs the real
// apps-script/ekipa/Rules.gs in a Node vm, so the pages and the rules are tested together without Google.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ENDPOINT = "https://ekipa.test/exec";
const CODE = "zelena palica hitri gol";

type Row = { row: number; ime: string; tekmaId: number; vloga: string; akcija: string; status: string };

const rules: Record<string, (...args: unknown[]) => unknown> = {};
vm.createContext(rules);
vm.runInContext(readFileSync(new URL("../../apps-script/ekipa/Rules.gs", import.meta.url), "utf8"), rules);

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/**
 * A tiny in-memory Apps Script: the same answers as Code.gs doPost, rules from Rules.gs. Returns a handle to slow
 * the answers down or stop them, to move the first match, to add sign-ups and to see which codes were sent.
 */
async function mockBackend(page: Page) {
  const rows: Row[] = [];
  const twinStart = inDays(10);
  const server = { delayMs: 0, down: false, firstInDays: 5, codes: [] as string[], rows };
  const ctx = () => ({
    players: ["Ana Novak", "Bor Kos"],
    matches: [
      { id: 1, zacetek: inDays(server.firstInDays), tekmovanje: "IFL", nasprotnik: "KAC Floorball", doma: true, prizorisce: "Dvorana Poden", drzava: "SI" },
      { id: 2, zacetek: inDays(8), tekmovanje: "IFL", nasprotnik: "FBC Dragons", doma: false, prizorisce: "Alterlaa, Wien", drzava: "AT" },
      // Away in Slovenia, one match in two competitions (two ids): one plato, no prevoz.
      { id: 3, zacetek: twinStart, tekmovanje: "IFL", nasprotnik: "FBC Borovnica", doma: false, prizorisce: "Osnovna šola Dobrova, Dobrova", drzava: "SI" },
      { id: 4, zacetek: twinStart, tekmovanje: "1. SFL", nasprotnik: "FBC Borovnica", doma: false, prizorisce: "Osnovna šola Dobrova, Dobrova", drzava: "SI" },
    ],
    rows,
    now: Date.now(),
    settings: { odjavaRokUr: 24 },
  });
  await page.route(`${ENDPOINT}**`, async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    server.codes.push(body.code);
    if (server.down) return route.abort();
    if (server.delayMs) await new Promise((resolve) => setTimeout(resolve, server.delayMs));
    let answer: Record<string, unknown>;
    if (body.code !== CODE) answer = { error: "bad_code" };
    else if (!body.action) answer = rules.buildData(ctx()) as Record<string, unknown>;
    else {
      const decision = rules.decide(body.action, ctx()) as { status: string; razlog: string; cancelRow?: number };
      rows.push({ row: rows.length + 2, ime: body.action.ime, tekmaId: body.action.tekmaId, vloga: body.action.vloga, akcija: body.action.type, status: decision.status });
      if (decision.cancelRow) rows.find((r) => r.row === decision.cancelRow)!.status = "preklicano";
      answer = { ...(rules.buildData(ctx()) as object), result: decision.status === "OK" ? { ok: true } : { ok: false, razlog: decision.razlog } };
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(answer), headers: { "access-control-allow-origin": "*" } });
  });
  return server;
}

const signUp = (ime: string, tekmaId: number, vloga: string, row = 2): Row => ({ row, ime, tekmaId, vloga, akcija: "prijava", status: "OK" });

const rememberMe = (page: Page, name: string) => page.addInitScript((ime) => localStorage.setItem("fbk-ekipa-ime", ime), name);

async function openWithCode(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel("Ekipna koda").fill(CODE);
  await page.getByRole("button", { name: "Odpri" }).click();
}

test("hidden: noindex and nofollow, not in the sitemap", async ({ page, request }) => {
  await page.goto("/ekipa/plato/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  const sitemap = await (await request.get("/sitemap-0.xml")).text();
  expect(sitemap).not.toContain("/ekipa/");
});

test("wrong team code: message, the list stays hidden", async ({ page }) => {
  await mockBackend(page);
  await page.goto("/ekipa/plato/");
  await page.getByLabel("Ekipna koda").fill("napacna koda");
  await page.getByRole("button", { name: "Odpri" }).click();
  await expect(page.getByText("Koda ni pravilna. Preveri jo v ekipni skupini.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tekme" })).toBeHidden();
});

test("plato: sign up with my name, the match is taken, cancel makes it free again", async ({ page }) => {
  await mockBackend(page);
  await openWithCode(page, "/ekipa/plato/");
  const first = page.locator("[data-match-id='1']");
  await first.getByRole("button", { name: "Prinesem jaz" }).click();
  await page.getByLabel("Ime in priimek").selectOption("Ana Novak");
  await page.getByRole("button", { name: "Potrdi" }).click();
  await expect(first.getByText("Prinese: Ana Novak")).toBeVisible();
  await expect(first.getByText("Prijavljen.")).toBeVisible();
  await expect(page.getByText("Ti si:")).toBeVisible();
  await first.getByRole("button", { name: "Odjavi" }).click();
  await expect(first.getByText("Prosto")).toBeVisible();
});

test("plato: the message of the second action stays its own 4 s, a failed one until the next action", async ({ page }) => {
  await mockBackend(page);
  await page.clock.install();
  await openWithCode(page, "/ekipa/plato/");
  const first = page.locator("[data-match-id='1']");
  await first.getByRole("button", { name: "Prinesem jaz" }).click();
  await page.getByLabel("Ime in priimek").selectOption("Ana Novak");
  await page.getByRole("button", { name: "Potrdi" }).click();
  await expect(first.getByText("Prijavljen.")).toBeVisible();

  // The timer of "Prijavljen." must not remove "Odjavljen." one second after it appears.
  await page.clock.runFor(3000);
  await first.getByRole("button", { name: "Odjavi" }).click();
  await expect(first.getByText("Odjavljen.")).toBeVisible();
  await page.clock.runFor(2000);
  await expect(first.getByText("Odjavljen.")).toBeVisible({ timeout: 100 });

  // Nor may the timer of "Odjavljen." remove the message that nothing was saved.
  await page.route(`${ENDPOINT}**`, (route) => route.abort());
  await first.getByRole("button", { name: "Prinesem jaz" }).click();
  await expect(first.getByText("Ni shranjeno.")).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(first.getByText("Ni shranjeno.")).toBeVisible({ timeout: 100 });
});

test("prevoz: only matches abroad, several drivers", async ({ page }) => {
  await mockBackend(page);
  await openWithCode(page, "/ekipa/prevoz/");
  await expect(page.locator("[data-match-id='1']")).toHaveCount(0); // home match: no prevoz
  await expect(page.locator("[data-match-id='3']")).toHaveCount(0); // away in Slovenia: no prevoz
  const away = page.locator("[data-match-id='2']");
  await away.getByRole("button", { name: "Vozim jaz" }).click();
  await page.getByLabel("Ime in priimek").selectOption("Bor Kos");
  await page.getByRole("button", { name: "Potrdi" }).click();
  await expect(away.getByText("Vozi: Bor Kos")).toBeVisible();
});

test("plato: a match in two competitions is on the list once", async ({ page }) => {
  await mockBackend(page);
  await openWithCode(page, "/ekipa/plato/");
  await expect(page.locator("[data-match-id]")).toHaveCount(3);
  await expect(page.locator("[data-match-id='3']").getByText("IFL in 1. SFL")).toBeVisible();
});

test("axe: plato page with data", async ({ page }) => {
  await mockBackend(page);
  await openWithCode(page, "/ekipa/plato/");
  await expect(page.getByRole("heading", { name: "Tekme" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test("repeat visit: the saved list shows at once while the server is slow, buttons wait for fresh data", async ({ page }) => {
  const server = await mockBackend(page);
  await openWithCode(page, "/ekipa/plato/");
  await expect(page.locator("[data-match-id='1']")).toBeVisible();
  server.delayMs = 3000;
  await page.reload();
  const first = page.locator("[data-match-id='1']");
  await expect(first).toBeVisible({ timeout: 1500 });
  await expect(page.getByText("Prikazani so podatki od zadnjič. Osvežujem…")).toBeVisible();
  await expect(first.getByRole("button", { name: "Prinesem jaz" })).toBeDisabled();
  await expect(first.getByRole("button", { name: "Prinesem jaz" })).toBeEnabled({ timeout: 6000 });
  await expect(page.getByText("Prikazani so podatki od zadnjič. Osvežujem…")).toBeHidden();
});

test("first visit: one request with an empty code wakes the server", async ({ page }) => {
  const server = await mockBackend(page);
  await page.goto("/ekipa/plato/");
  await expect(page.getByLabel("Ekipna koda")).toBeVisible();
  await expect.poll(() => server.codes.filter((code) => code === "").length).toBe(1);
});

test("a rejected code forgets the code and the saved list", async ({ page }) => {
  await mockBackend(page);
  await openWithCode(page, "/ekipa/plato/");
  await expect(page.locator("[data-match-id='1']")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("fbk-ekipa-code", "stara koda"));
  await page.reload();
  await expect(page.getByText("Koda ni pravilna. Preveri jo v ekipni skupini.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("fbk-ekipa-snapshot"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("fbk-ekipa-code"))).toBeNull();
});

test("first load on a device: the mug, then the note after 1 s, then the list", async ({ page }) => {
  const server = await mockBackend(page);
  server.delayMs = 2000;
  await page.addInitScript((code) => localStorage.setItem("fbk-ekipa-code", code), CODE);
  await page.goto("/ekipa/plato/");
  await expect(page.getByText("Nalagam podatke…")).toBeVisible();
  await expect(page.locator(".keg")).toBeVisible();
  // The beer fills through WAAPI (one running animation), not a script on every frame.
  expect(await page.locator(".keg-beer").evaluate((el) => el.getAnimations().length)).toBe(1);
  await expect(page.getByText("Prvi vstop na novi napravi rabi malo dlje.")).toBeVisible();
  await expect(page.locator("[data-match-id='1']")).toBeVisible({ timeout: 6000 });
  await expect(page.getByText("Nalagam podatke…")).toBeHidden();
});

test("reduced motion: a still, half-full mug, no filling animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const server = await mockBackend(page);
  server.delayMs = 1500;
  await page.addInitScript((code) => localStorage.setItem("fbk-ekipa-code", code), CODE);
  await page.goto("/ekipa/plato/");
  await expect(page.getByText("Nalagam podatke…")).toBeVisible();
  await expect(page.locator(".keg")).toBeVisible();
  const beer = page.locator(".keg-beer");
  expect(await beer.evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(await beer.evaluate((el) => getComputedStyle(el).transform)).toBe("matrix(1, 0, 0, 0.5, 0, 0)");
  await expect(page.locator("[data-match-id='1']")).toBeVisible({ timeout: 6000 });
});

test("plato: somebody else's has no button, mine cannot be cancelled after the deadline", async ({ page }) => {
  const server = await mockBackend(page);
  server.firstInDays = 0.5; // the deadline is 24 hours
  server.rows.push(signUp("Ana Novak", 1, "plato"), signUp("Bor Kos", 2, "plato", 3));
  await rememberMe(page, "Ana Novak");
  await openWithCode(page, "/ekipa/plato/");
  const mine = page.locator("[data-match-id='1']");
  await expect(mine.getByText("Prinese: Ana Novak")).toBeVisible();
  await expect(mine.getByText("Odjava ni več mogoča. Piši skrbniku.")).toBeVisible();
  await expect(mine.getByRole("button")).toHaveCount(0);
  const other = page.locator("[data-match-id='2']");
  await expect(other.getByText("Prinese: Bor Kos")).toBeVisible();
  await expect(other.getByRole("button")).toHaveCount(0);
});

test("plato: somebody was faster, the reason is shown and announced", async ({ page }) => {
  const server = await mockBackend(page);
  await rememberMe(page, "Ana Novak");
  await openWithCode(page, "/ekipa/plato/");
  const first = page.locator("[data-match-id='1']");
  await expect(first.getByText("Prosto")).toBeVisible();
  server.rows.push(signUp("Bor Kos", 1, "plato"));
  await first.getByRole("button", { name: "Prinesem jaz" }).click();
  await expect(first.getByText("Nekdo je bil hitrejši.")).toBeVisible();
  await expect(first.getByText("Prinese: Bor Kos")).toBeVisible();
  await expect(page.locator("[data-announce]")).toHaveText(/Nekdo je bil hitrejši/);
  await expect(first.locator("[data-status]")).toBeFocused(); // no button left at this match
});

test("prevoz: the second driver joins, cancels and keeps the focus at the match", async ({ page }) => {
  const server = await mockBackend(page);
  server.rows.push(signUp("Ana Novak", 2, "prevoz"));
  await rememberMe(page, "Bor Kos");
  await openWithCode(page, "/ekipa/prevoz/");
  const away = page.locator("[data-match-id='2']");
  await away.getByRole("button", { name: "Vozim jaz" }).click();
  await expect(away.getByText("Vozita: Ana Novak, Bor Kos")).toBeVisible();
  await expect(away.getByRole("button", { name: "Odjavi" })).toBeFocused();
  await away.getByRole("button", { name: "Odjavi" }).click();
  await expect(away.getByText("Vozi: Ana Novak")).toBeVisible();
});

test("name: cancelling the dialog changes nothing, \"Nisem jaz\" asks again", async ({ page }) => {
  const server = await mockBackend(page);
  await openWithCode(page, "/ekipa/plato/");
  const first = page.locator("[data-match-id='1']");
  await first.getByRole("button", { name: "Prinesem jaz" }).click();
  await page.getByRole("button", { name: "Prekliči" }).click();
  await expect(first.getByText("Prosto")).toBeVisible();
  expect(server.rows).toHaveLength(0);
  await first.getByRole("button", { name: "Prinesem jaz" }).click();
  await page.getByLabel("Ime in priimek").selectOption("Bor Kos");
  await page.getByRole("button", { name: "Potrdi" }).click();
  await expect(page.locator("[data-me-name]")).toHaveText("Bor Kos");
  await page.getByRole("button", { name: "Nisem jaz" }).click();
  await expect(page.getByText("Ob prvi prijavi izbereš svoje ime.")).toBeVisible();
  await expect(first.getByRole("button")).toHaveCount(0); // now it is somebody else's plato
});

test("no connection: an error with a retry, or the saved list with working buttons", async ({ page }) => {
  const server = await mockBackend(page);
  await page.addInitScript((code) => localStorage.setItem("fbk-ekipa-code", code), CODE);
  server.down = true;
  await page.goto("/ekipa/plato/");
  await expect(page.getByText("Podatkov trenutno ni mogoče naložiti.")).toBeVisible();
  server.down = false;
  await page.getByRole("button", { name: "Poskusi znova" }).click();
  const button = page.locator("[data-match-id='1']").getByRole("button", { name: "Prinesem jaz" });
  await expect(button).toBeVisible();
  server.down = true;
  await page.reload();
  await expect(page.getByText("Osvežitev ni uspela. Vidiš podatke od zadnjič.")).toBeVisible();
  await expect(button).toBeEnabled();
  // An action that works brings fresh data, so the note about the old list goes.
  server.down = false;
  await page.evaluate(() => localStorage.setItem("fbk-ekipa-ime", "Ana Novak"));
  await button.click();
  await expect(page.locator("[data-match-id='1']").getByText("Prinese: Ana Novak")).toBeVisible();
  await expect(page.getByText("Osvežitev ni uspela.")).toBeHidden();
});

test("a new team code during a visit: the next action asks for it and nothing is saved", async ({ page }) => {
  const server = await mockBackend(page);
  await rememberMe(page, "Ana Novak");
  await openWithCode(page, "/ekipa/plato/");
  // Wait for the sign-in to end: it saves the right code, and would overwrite the old one set below.
  await expect(page.getByRole("heading", { name: "Tekme" })).toBeVisible();
  await page.evaluate(() => localStorage.setItem("fbk-ekipa-code", "stara koda"));
  await page.locator("[data-match-id='1']").getByRole("button", { name: "Prinesem jaz" }).click();
  await expect(page.getByText("Koda ni pravilna. Preveri jo v ekipni skupini.")).toBeVisible();
  await expect(page.getByLabel("Ekipna koda")).toBeFocused();
  await expect(page.getByRole("heading", { name: "Tekme" })).toBeHidden();
  expect(server.rows).toHaveLength(0);
});
