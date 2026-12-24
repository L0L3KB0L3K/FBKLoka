// Helpers for match lists (SPEC.md §7.2, §7.3). Pure functions, tested in tests/matches.test.ts.
import { isoDay } from "./format.ts";
import type { Match, Standings } from "./types.ts";

/** Compares by start, earliest first. Instants, not strings: offsets differ across the DST change. */
export const byStart = (a: { zacetek: string }, b: { zacetek: string }) => Date.parse(a.zacetek) - Date.parse(b.zacetek);

/** The same game in two competitions: an IFL game between two Slovenian teams also counts for 1. SFL. */
function twinKey(match: Match): string {
  return `${match.selekcija}|${match.zacetek}|${match.nasprotnik.ime}`;
}

/**
 * One entry per game. A game between two of our teams (U17 A vs U17 B) is in the data once per team; the home team's
 * entry is kept, so "home – away" reads correctly. A game listed in two competitions (twin, other game id) is kept
 * once: the first entry, which is the first competition of src/config/ff.ts (IFL before 1. SFL).
 */
export function uniqueGames(matches: Match[]): Match[] {
  const byId = new Map<number, Match>();
  for (const match of matches) {
    const seen = byId.get(match.id);
    if (!seen || (match.doma && !seen.doma)) byId.set(match.id, match);
  }
  const twins = new Set<string>();
  return matches.filter((match) => {
    if (byId.get(match.id) !== match || twins.has(twinKey(match))) return false;
    twins.add(twinKey(match));
    return true;
  });
}

/**
 * FloorballFlash enters the result of a twin game in one competition only (Borovnica in IFL, 27. 9. 2026: the 1. SFL
 * entry stayed without one). The twin without a result gets it, so a team page and the weekly summary do not wait for
 * it. Used by scripts/fetch-ff.ts before matches.json is written.
 */
export function shareTwinResults(matches: Match[]): Match[] {
  const finished = new Map(matches.filter((m) => m.stanje === "koncana" && m.rezultat).map((m) => [twinKey(m), m]));
  return matches.map((match) => {
    const twin = finished.get(twinKey(match));
    return match.stanje !== "koncana" && twin ? { ...match, stanje: "koncana", rezultat: twin.rezultat } : match;
  });
}

/** Played in our home hall (Dvorana Poden). "doma" is not enough: a youth tournament in Poljane has a home team too. */
export const isAtPoden = (match: Match): boolean => match.prizorisce?.ime.includes("Poden") ?? false;

/**
 * Matches for the board on the home page: the seniors anywhere, any team at Poden. A U13 match in Poljane no longer hides
 * the seniors' home match on the same day (9. 1. 2027). Without such a match, every match counts.
 */
export function forBoard(matches: Match[]): Match[] {
  const main = matches.filter((match) => match.selekcija === "clani" || isAtPoden(match));
  return main.length > 0 ? main : matches;
}

/** "Dvorana Poden, Škofja Loka"; the town is left out when the hall name already has it ("Alterlaa, Wien"). */
export function venueText(match: Match): string {
  if (!match.prizorisce) return "";
  const { ime, kraj } = match.prizorisce;
  return [ime, ime.includes(kraj) ? "" : kraj].filter(Boolean).join(", ");
}

/** Our team in a list where the team name alone is not enough: "U17 A" when the club has two U17 teams. */
export function teamLabel(match: Match, name: string): string {
  const letter = match.ekipaLoka.match(/ ([A-Z])$/)?.[1];
  return letter ? `${name} ${letter}` : name;
}

const PLACES = ["prve", "druge", "tretje"];

/**
 * "Dvoboj prve in druge ekipe IFL": when both teams are in the top 3 of the same table and have played at least 3 matches
 * (before that the table says nothing). Otherwise null. The table changes only with the match data, so it cannot be stale.
 */
export function topOfTable(match: Match, standings: Standings[]): string | null {
  for (const s of standings) {
    if (s.selekcija !== match.selekcija || s.tekmovanje !== match.tekmovanje) continue;
    for (const { vrstice } of s.tabele) {
      const pair = vrstice.filter((row) => row.ekipa === match.ekipaLoka || row.ekipa === match.nasprotnik.ime);
      if (pair.length !== 2 || pair.some((row) => row.mesto > 3 || row.tekme < 3)) continue;
      const [first, second] = pair.map((row) => row.mesto).sort((a, b) => a - b) as [number, number];
      if (first === second) continue;
      return `Dvoboj ${PLACES[first - 1]} in ${PLACES[second - 1]} ekipe ${match.tekmovanje}`;
    }
  }
  return null;
}

/** Upcoming soonest first, finished newest first. Input must be in chronological order. */
export function splitByState(matches: Match[]) {
  return {
    prihodnje: matches.filter((m) => m.stanje === "prihodnja"),
    odigrane: matches.filter((m) => m.stanje === "koncana").reverse(),
  };
}

/** Consecutive groups by Ljubljana day ("2027-01-09"), in the order of the input. */
export function groupByDay(matches: Match[]): { date: string; matches: [Match, ...Match[]] }[] {
  const groups: { date: string; matches: [Match, ...Match[]] }[] = [];
  for (const match of matches) {
    const date = isoDay(match.zacetek);
    const last = groups.at(-1);
    if (last?.date === date) last.matches.push(match);
    else groups.push({ date, matches: [match] });
  }
  return groups;
}

/** Result in home:away order for the general list, e.g. "13:6". */
export function scoreHomeAway(match: Match): string {
  if (!match.rezultat) return "";
  const { loka, nasprotnik } = match.rezultat;
  return match.doma ? `${loka}:${nasprotnik}` : `${nasprotnik}:${loka}`;
}

/** Result from FBK Loka's side for team pages, e.g. "Zmaga 13:6" (SPEC.md §10). */
export function scoreForLoka(match: Match): string {
  if (!match.rezultat) return "";
  const { loka, nasprotnik } = match.rezultat;
  const word = loka > nasprotnik ? "Zmaga" : loka < nasprotnik ? "Poraz" : "Neodločeno";
  return `${word} ${loka}:${nasprotnik}`;
}
