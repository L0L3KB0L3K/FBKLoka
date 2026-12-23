// Tests for the choice of matches on the home page (SPEC.md §7.1).
import assert from "node:assert/strict";
import { test } from "node:test";
import { forBoard, isAtPoden } from "../src/lib/matches.ts";
import type { Match } from "../src/lib/types.ts";

const hall = (ime: string) => ({ ime, kraj: "", naslov: "" });
const match = (id: number, selekcija: string, prizorisce: Match["prizorisce"], doma = true): Match => ({
  id,
  selekcija,
  tekmovanje: "",
  zacetek: "2027-01-09T09:00:00+01:00",
  doma,
  ekipaLoka: "FBK Loka",
  nasprotnik: { ime: "X", logo: null },
  prizorisce,
  stanje: "prihodnja",
  rezultat: null,
  faza: "",
  ffUrl: "",
});
const u13Poljane = match(1, "u13", hall("Osnovna šola Poljane nad Škofjo Loko"));
const seniorsPoden = match(2, "clani", hall("Dvorana Poden"));
const seniorsAway = match(3, "clani", hall("Center GIB"), false);
const u19Poden = match(4, "u19", hall("Dvorana Poden"));
const noHall = match(5, "u11", null);

test("board: the seniors anywhere and any team at Poden, in the same order", () => {
  assert.deepEqual(forBoard([u13Poljane, seniorsPoden, seniorsAway, noHall, u19Poden]).map((m) => m.id), [2, 3, 4]);
});

test("board: without such a match every match counts", () => {
  assert.deepEqual(forBoard([u13Poljane, noHall]).map((m) => m.id), [1, 5]);
  assert.deepEqual(forBoard([]), []);
});

test("at Poden: by the hall, not by the home team; a match without a hall is not", () => {
  assert.deepEqual([u13Poljane, seniorsPoden, seniorsAway, u19Poden, noHall].map(isAtPoden), [false, true, false, true, false]);
});
