// Tests for news order and the home page rule (SPEC.md §7.1).
import assert from "node:assert/strict";
import { test } from "node:test";
import { homeNews, newestFirst, published } from "../src/lib/news.ts";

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
