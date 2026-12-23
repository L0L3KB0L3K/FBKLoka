// Tests for the e-mail after a publication (scripts/notify-deploy.ts): every outcome has its own subject.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isError, message, toMime, type Outcome } from "../scripts/notify-deploy.ts";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const subject = (outcome: Outcome) => message(outcome, "https://example.test/run").subject;

test("each outcome: subject and whether it is an error", () => {
  const cases: [Outcome, string, boolean][] = [
    [{ sha: SHA, live: true, dataRun: "" }, "fbkloka.si je uspešno posodobljena", false],
    [{ sha: SHA, live: true, dataRun: "success" }, "fbkloka.si je uspešno posodobljena", false],
    [{ sha: SHA, live: true, dataRun: "failure" }, "fbkloka.si je posodobljena, en korak ni uspel", true],
    [{ sha: SHA, live: false, dataRun: "success" }, "NAPAKA: fbkloka.si ni posodobljena", true],
    [{ sha: SHA, live: false, dataRun: "failure" }, "NAPAKA: fbkloka.si ni posodobljena", true],
    [{ sha: "", live: false, dataRun: "failure" }, "NAPAKA: rezultati niso posodobljeni", true],
    [{ sha: "", live: false, dataRun: "" }, "Preizkus: obvestila za fbkloka.si delujejo", false],
  ];
  for (const [outcome, expected, error] of cases) {
    assert.equal(subject(outcome), expected);
    assert.equal(isError(outcome), error, expected);
  }
});

test("the e-mail: č and š survive, the link to the run is in the text", () => {
  const { subject: title, text } = message({ sha: SHA, live: true, dataRun: "" }, "https://example.test/run");
  const [head = "", body = ""] = toMime("klub@example.test", title, text).split("\r\n\r\n");
  const encoded = head.match(/Subject: =\?UTF-8\?B\?(.+)\?=/)?.[1] ?? "";
  assert.equal(Buffer.from(encoded, "base64").toString("utf8"), title);
  assert.equal(Buffer.from(body, "base64").toString("utf8"), text);
  assert.match(text, /https:\/\/example\.test\/run/);
});
