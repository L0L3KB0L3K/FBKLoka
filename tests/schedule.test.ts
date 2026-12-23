// Tests for grouping training schedules on /vpis.
import assert from "node:assert/strict";
import { test } from "node:test";
import { groupBySchedule, joinSl, weekSchedule } from "../src/lib/schedule.ts";
import type { Training } from "../src/lib/trainings.ts";

const hall = { ime: "Dvorana Poden", naslov: "", zemljevid: "https://example.com/" };
const slot = (dan: Training["dan"], opomba = ""): Training => ({ selekcija: "x", dan, od: "15:45", do: "17:15", dvorana: hall, opomba });

test("teams with the same slots are grouped; notes are dropped in a group", () => {
  const groups = groupBySchedule([
    { ime: "U9", trainings: [slot("sreda", "Skupaj z U11")] },
    { ime: "U11", trainings: [slot("sreda", "Skupaj z U9")] },
    { ime: "U13", trainings: [slot("petek")] },
    { ime: "U19", trainings: [] },
  ]);
  assert.deepEqual(groups.map((g) => g.names), [["U9", "U11"], ["U13"]]);
  assert.equal(groups[0].trainings[0].opomba, "");
});

test("Slovenian lists", () => {
  assert.equal(joinSl(["U9"]), "U9");
  assert.equal(joinSl(["U9", "U11"]), "U9 in U11");
  assert.equal(joinSl(["U9", "U11", "U13"]), "U9, U11 in U13");
});

test("the week: teams that train together share a slot, youngest first, other notes stay", () => {
  const teams = [
    { id: "u9", coaches: ["A"] },
    { id: "u11", coaches: ["A"] },
    { id: "u13", coaches: ["B"] },
  ];
  const of = (selekcija: string, dan: Training["dan"], opomba = "") => ({ ...slot(dan, opomba), selekcija }) as Training;
  const week = weekSchedule(teams, [
    of("u13", "sreda", "Samo vratarji"),
    of("u11", "sreda", "Skupaj z U9"),
    of("u9", "sreda", "Skupaj z U11"),
    of("u13", "petek", "Skupaj z U15"),
    of("unknown", "petek"),
  ]);
  assert.deepEqual(
    week.map((day) => [day.dan, day.slots.map((s) => [s.teams.map((t) => t.id).join("+"), s.notes])]),
    [
      ["sreda", [["u9+u11", []], ["u13", ["Samo vratarji"]]]], // same time and hall, other coaches: an own row
      ["petek", [["u13", ["Skupaj z U15"]]]],
    ],
  );
});
