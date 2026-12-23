// Tests for news order and the home page rule (SPEC.md §7.1).
import assert from "node:assert/strict";
import { test } from "node:test";
import { homeNews, newestFirst, published, splitNews, summaryTeams } from "../src/lib/news.ts";

const post = (id: string, day: string) => ({ id, data: { datum: new Date(`${day}T00:00:00Z`) } });

test("newest first, same day ordered by id, input untouched", () => {
  const posts = [post("a", "2026-04-11"), post("c", "2026-09-24"), post("b", "2026-04-12"), post("d", "2026-04-12")];
  assert.deepEqual(
    newestFirst(posts).map((p) => p.id),
    ["c", "d", "b", "a"],
  );
  assert.equal(posts[0]?.id, "a");
});

test("home page: nothing below 3 posts, then the newest written post large and one weekly summary in the list", () => {
  assert.equal(homeNews([post("a", "2026-01-01"), post("b", "2026-01-02")]), null);
  const summary = (id: string, day: string) => ({ id, data: { datum: new Date(`${day}T00:00:00Z`), vir: "samodejno" } });
  const posts = [
    summary("s1", "2026-12-06"),
    summary("s2", "2026-12-13"),
    post("a", "2026-01-01"),
    post("b", "2026-01-02"),
    post("c", "2026-01-03"),
    post("d", "2026-01-04"),
    post("e", "2026-11-19"),
  ];
  const news = homeNews(posts);
  assert.equal(news?.lead.id, "e");
  assert.deepEqual(news?.list.map((p) => p.id), ["s2", "d", "c", "b"]);
  // Only summaries: the newest one is large, nothing is listed twice.
  const only = homeNews([summary("x", "2026-12-06"), summary("y", "2026-12-13"), summary("z", "2026-12-20")]);
  assert.equal(only?.lead.id, "z");
  assert.deepEqual(only?.list, []);
});

test("drafts: osnutek true is left out, false or missing is shown", () => {
  const posts = [{ id: "a", data: { osnutek: true } }, { id: "b", data: { osnutek: false } }, { id: "c", data: {} }];
  assert.deepEqual(
    published(posts).map((p) => p.id),
    ["b", "c"],
  );
});

test("/novice: the newest written post is large, summaries have their own list", () => {
  const summary = { ...post("s", "2026-12-13"), data: { datum: new Date("2026-12-13T00:00:00Z"), vir: "samodejno" } };
  const { lead, written, summaries } = splitNews([post("a", "2026-01-01"), summary, post("b", "2026-02-01")]);
  assert.equal(lead?.id, "b");
  assert.deepEqual(written.map((p) => p.id), ["a"]);
  assert.deepEqual(summaries.map((p) => p.id), ["s"]);
  assert.equal(splitNews([summary]).lead, undefined);
});

test("teams of a weekly summary: only those that played, not the next week and not opponents", () => {
  const teams = [
    { id: "clani", ime: "Člani" },
    { id: "u17", ime: "U17" },
    { id: "u15", ime: "U15" },
  ];
  const body =
    "Ekipa U17 je v soboto premagala ekipo FBC Borovnica U15 s 5:3.\n\nČlani so v nedeljo izgubili.\n\n" +
    "Igralec tedna je Ime Priimek.\n\n## Naslednji teden\n\nEkipa U15 igra v soboto.";
  assert.deepEqual(summaryTeams(body, teams), ["u17", "clani"]);
  assert.deepEqual(summaryTeams("", teams), []);
});

test("a post with a last day is the large one through that day, then the next written one is", () => {
  const until = { id: "akcija", data: { datum: new Date("2026-11-19T00:00:00Z"), veljaDo: new Date("2026-12-31T00:00:00Z") } };
  const posts = [until, post("a", "2026-09-29"), post("b", "2026-09-24"), post("c", "2026-09-12")];
  const day = splitNews(posts, new Date("2026-12-31T20:00:00Z"));
  assert.equal(day.lead?.id, "akcija");
  assert.equal(day.next?.id, "a"); // waits in the page for the browser
  const after = splitNews(posts, new Date("2027-01-01T10:00:00Z"));
  assert.equal(after.lead?.id, "a");
  assert.equal(after.next, undefined);
  assert.deepEqual(after.written.map((p) => p.id), ["akcija", "b", "c"]); // it stays in the list
  assert.equal(homeNews(posts, new Date("2027-01-01T10:00:00Z"))?.lead.id, "a");
});

test("home page: a post whose last day is over is not in the list", () => {
  const preview = { id: "p", data: { datum: new Date("2026-11-21T00:00:00Z"), veljaDo: new Date("2026-11-21T00:00:00Z") } };
  const posts = [preview, post("a", "2026-11-20"), post("b", "2026-11-19"), post("c", "2026-11-18")];
  assert.deepEqual(homeNews(posts, new Date("2026-11-22T12:00:00Z"))?.list.map((p) => p.id), ["b", "c"]);
});
