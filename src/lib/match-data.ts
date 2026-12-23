// FloorballFlash data from src/data/ff/ (written by scripts/fetch-ff.ts, never edited by hand):
// matches, league tables and competition rosters.
import data from "../data/ff/matches.json";
import rosterData from "../data/ff/roster.json";
import standingsData from "../data/ff/standings.json";
import { forBoard, uniqueGames } from "./matches.ts";
import type { Match, RosterPlayer, StandingsFile } from "./types.ts";

export const allMatches = data as Match[];
/** Upcoming games of all teams, soonest first, each game once. */
export const futureGames = uniqueGames(allMatches).filter((game) => game.stanje === "prihodnja");
/** Matches for the ticket on the home page; the next ones take over when the first is over (src/lib/upcoming.ts). */
export const boardGames = forBoard(futureGames).slice(0, 5);
export const standingsFile = standingsData as StandingsFile;
export const ffRoster = rosterData as RosterPlayer[];
