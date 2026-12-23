// Tests for the choice of matches on the home page (SPEC.md §7.1).
import assert from "node:assert/strict";
import { test } from "node:test";
import { forBoard, isAtPoden, teamLabel, topOfTable, venueText } from "../src/lib/matches.ts";
import type { Match, Standings, StandingsRow } from "../src/lib/types.ts";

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

test("venue with the town, once; team letter only when the club has several teams", () => {
  const at = (ime: string, kraj: string) => venueText({ ...noHall, prizorisce: { ime, kraj, naslov: "" } });
  assert.equal(at("Dvorana Poden", "Škofja Loka"), "Dvorana Poden, Škofja Loka");
  assert.equal(at("Dvorana Vitranc Kranjska Gora", "Kranjska Gora"), "Dvorana Vitranc Kranjska Gora");
  assert.equal(venueText(noHall), "");
  assert.equal(teamLabel({ ...noHall, ekipaLoka: "FBK Loka A" }, "U17"), "U17 A");
  assert.equal(teamLabel(noHall, "U11"), "U11");
});

test("top of the table: only when both teams are in the first three places after three matches", () => {
  const row = (mesto: number, ekipa: string, tekme: number) => ({ mesto, ekipa, tekme }) as StandingsRow;
  const table = (...vrstice: StandingsRow[]): Standings[] => [
    { selekcija: "clani", tekmovanje: "IFL", competitionId: 1, tabele: [{ ime: "", vrstice }] },
  ];
  const game = { ...seniorsPoden, tekmovanje: "IFL" };
  assert.equal(topOfTable(game, table(row(1, "FBK Loka", 12), row(2, "X", 11))), "Dvoboj prve in druge ekipe IFL");
  assert.equal(topOfTable(game, table(row(1, "X", 12), row(3, "FBK Loka", 11))), "Dvoboj prve in tretje ekipe IFL");
  assert.equal(topOfTable(game, table(row(1, "FBK Loka", 12), row(4, "X", 11))), null);
  assert.equal(topOfTable(game, table(row(1, "FBK Loka", 2), row(2, "X", 2))), null);
  assert.equal(topOfTable({ ...game, tekmovanje: "1. SFL" }, table(row(1, "FBK Loka", 12), row(2, "X", 11))), null);
});
