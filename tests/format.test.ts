// Tests for date formatting in Europe/Ljubljana and match list helpers (SPEC.md §7.3, §10).
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDate, formatDateLong, formatDayShort, formatTime, isoDay } from "../src/lib/format.ts";
import { groupByDay, scoreForLoka, scoreHomeAway, shareTwinResults, splitByState, uniqueGames } from "../src/lib/matches.ts";
import type { TimelineEntry } from "../src/lib/timeline.ts";
import type { Match } from "../src/lib/types.ts";

test("short date and time in Ljubljana", () => {
  assert.equal(formatDayShort("2026-10-10T17:00:00+02:00"), "sob 10. 10.");
  assert.equal(formatTime("2026-10-10T17:00:00+02:00"), "17:00");
});

test("a late game keeps its Ljubljana date even when UTC is already the next day", () => {
  // 23:30 in Ljubljana = 21:30 UTC, same day; 00:30 in Ljubljana = 22:30 UTC on the previous day.
  assert.equal(formatDayShort("2026-10-10T23:30:00+02:00"), "sob 10. 10.");
  assert.equal(formatDayShort("2026-10-11T00:30:00+02:00"), "ned 11. 10.");
});

test("long date", () => {
  assert.equal(formatDateLong("2026-10-25T13:00:00+01:00"), "nedelja, 25. oktober 2026");
});

test("news date: a date-only value (UTC midnight) stays on the same day in Ljubljana", () => {
  assert.equal(formatDate("2025-04-07T00:00:00.000Z"), "7. april 2025"); // summer time, +02:00
  assert.equal(formatDate("2025-12-07T00:00:00.000Z"), "7. december 2025"); // winter time, +01:00
});

test("the calendar day is the one in Ljubljana, also just after midnight and across the DST change", () => {
  assert.equal(isoDay("2026-10-05T00:10:00+02:00"), "2026-10-05");
  assert.equal(isoDay("2026-10-04T22:10:00Z"), "2026-10-05");
  assert.equal(isoDay("2026-10-25T23:30:00Z"), "2026-10-26"); // clocks went back that night
});

const base: Match = {
  id: 1,
  selekcija: "u17",
  tekmovanje: "U17 A",
  zacetek: "2026-10-10T10:00:00+02:00",
  doma: true,
  ekipaLoka: "FBK Loka A",
  nasprotnik: { ime: "FBK Loka B", logo: null },
  prizorisce: null,
  stanje: "koncana",
  rezultat: { loka: 5, nasprotnik: 3 },
  faza: "",
  ffUrl: "",
};

test("a game between our two teams is listed once, from the home team's side", () => {
  const home = base;
  const away: Match = { ...base, tekmovanje: "U17 B", doma: false, ekipaLoka: "FBK Loka B", nasprotnik: { ime: "FBK Loka A", logo: null } };
  const other: Match = { ...base, id: 2, zacetek: "2026-10-11T10:00:00+02:00" }; // another game, another day
  const unique = uniqueGames([away, home, other]);
  assert.equal(unique.length, 2);
  assert.equal(unique.find((m) => m.id === 1)?.ekipaLoka, "FBK Loka A");
});

test("scores: home – away in general lists, FBK Loka's side on team pages", () => {
  const away: Match = { ...base, doma: false, rezultat: { loka: 13, nasprotnik: 6 } };
  assert.equal(scoreHomeAway(away), "6:13");
  assert.equal(scoreForLoka(away), "Zmaga 13:6");
  assert.equal(scoreForLoka({ ...base, rezultat: { loka: 2, nasprotnik: 4 } }), "Poraz 2:4");
  assert.equal(scoreForLoka({ ...base, rezultat: { loka: 3, nasprotnik: 3 } }), "Neodločeno 3:3");
});

test("finished games newest first, upcoming soonest first, grouped by day", () => {
  const a: Match = { ...base, id: 1, zacetek: "2026-10-03T10:00:00+02:00" };
  const b: Match = { ...base, id: 2, zacetek: "2026-10-04T10:00:00+02:00" };
  const c: Match = { ...base, id: 3, zacetek: "2026-10-10T10:00:00+02:00", stanje: "prihodnja", rezultat: null };
  const { prihodnje, odigrane } = splitByState([a, b, c]);
  assert.deepEqual(odigrane.map((m) => m.id), [2, 1]);
  assert.deepEqual(prihodnje.map((m) => m.id), [3]);
  assert.deepEqual(groupByDay([a, { ...a, id: 4 }, b, c]).map((g) => [g.date, g.matches.length]), [
    ["2026-10-03", 2],
    ["2026-10-04", 1],
    ["2026-10-10", 1],
  ]);
});

test("birth year is shown only when the player is certainly an adult", async () => {
  const { canShowBirthYear } = await import("../src/lib/players.ts");
  const today = new Date("2026-09-27T12:00:00Z");
  assert.equal(canShowBirthYear(2007, today), true); // 19 this year
  assert.equal(canShowBirthYear(2008, today), false); // 18 only if the birthday has passed: unknown
  assert.equal(canShowBirthYear(2012, today), false);
  assert.equal(canShowBirthYear(undefined, today), false);
});

test("milestones on /klub: foundings, names and the last four seasons, no events, unconfirmed hidden", async () => {
  const { milestones } = await import("../src/lib/timeline.ts");
  const input: TimelineEntry[] = [
    { leto: 2024, vrsta: "ime", klub: "FBK Loka", dogodek: "Novo ime." },
    { leto: 2024, vrsta: "naslovi", sezona: "2023/24", dogodek: "IFL." },
    { leto: 2019, vrsta: "dogodek", dogodek: "Prestop." },
    { leto: 2001, vrsta: "naslovi", sezona: "2000/01", dogodek: "DP.", opomba: "TODO: potrdi" },
    { leto: 2000, vrsta: "ustanovitev", klub: "FBK Loka Spiders", dogodek: "Ustanovitev." },
    ...[2010, 2011, 2012, 2013].map((leto) => ({ leto, vrsta: "naslovi" as const, sezona: `${leto}`, dogodek: `DP ${leto}.` })),
  ];
  assert.deepEqual(
    milestones(input).map((entry) => entry.dogodek),
    ["Ustanovitev.", "DP 2011.", "DP 2012.", "DP 2013.", "IFL.", "Novo ime."],
  );
});

test("history timeline: plain events too, unconfirmed hidden, titles first in the same year", async () => {
  const { historyTimeline } = await import("../src/lib/timeline.ts");
  const input: TimelineEntry[] = [
    { leto: 2024, vrsta: "dogodek", dogodek: "Turnir." },
    { leto: 2024, vrsta: "ime", klub: "FBK Loka", dogodek: "Novo ime." },
    { leto: 2024, vrsta: "naslovi", sezona: "2023/24", dogodek: "IFL." },
    { leto: 2019, vrsta: "dogodek", dogodek: "Prestop." },
    { leto: 2001, vrsta: "naslovi", sezona: "2000/01", dogodek: "DP.", opomba: "TODO: potrdi" },
  ];
  assert.deepEqual(
    historyTimeline(input).map((entry) => entry.dogodek),
    ["Prestop.", "IFL.", "Turnir.", "Novo ime."],
  );
});

test("history periods: one per club name, each lasts until the next, events before the first club stand alone", async () => {
  const { eras } = await import("../src/lib/timeline.ts");
  const input: TimelineEntry[] = [
    { leto: 1991, vrsta: "dogodek", dogodek: "Prvič." },
    { leto: 2000, vrsta: "ustanovitev", klub: "Spiders", dogodek: "Ustanovitev." },
    { leto: 2001, vrsta: "naslovi", sezona: "2000/01", dogodek: "DP." },
    { leto: 2024, vrsta: "ime", klub: "FBK Loka", dogodek: "Novo ime." },
  ];
  assert.deepEqual(
    eras(input).map((era) => [era.club?.klub ?? null, era.until, era.entries.length]),
    [
      [null, 2000, 1],
      ["Spiders", 2024, 1],
      ["FBK Loka", null, 0],
    ],
  );
  assert.deepEqual(eras([]), []);
});

test("clean page paths for canonical URLs and the menu", async () => {
  const { cleanPath } = await import("../src/lib/paths.ts");
  assert.equal(cleanPath("/index.html"), "/");
  assert.equal(cleanPath("/"), "/");
  assert.equal(cleanPath("/tekme.html"), "/tekme");
  assert.equal(cleanPath("/tekme"), "/tekme");
  assert.equal(cleanPath("/ekipe/clani.html"), "/ekipe/clani");
  assert.equal(cleanPath("/ekipe/"), "/ekipe");
});

test("a game that counts for IFL and 1. SFL: the twin gets the result, lists show it once (IFL first)", () => {
  const ifl: Match = { ...base, id: 16450, tekmovanje: "IFL", rezultat: { loka: 5, nasprotnik: 4 } };
  const sfl: Match = { ...base, id: 17645, tekmovanje: "1. SFL", stanje: "prihodnja", rezultat: null };
  const shared = shareTwinResults([ifl, sfl]);
  assert.equal(shared[1]?.stanje, "koncana");
  assert.deepEqual(shared[1]?.rezultat, { loka: 5, nasprotnik: 4 });
  assert.deepEqual(
    uniqueGames(shared).map((m) => m.id),
    [16450],
  );
  const other: Match = { ...sfl, id: 17000, zacetek: "2026-10-31T17:00:00+01:00" }; // another day: no twin
  assert.equal(shareTwinResults([ifl, other])[1]?.rezultat, null);
});
