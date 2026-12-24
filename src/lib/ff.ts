// FloorballFlash normalisation (SPEC.md §5.3–5.5, standings and rosters §5.8).
// Pure functions without network access, so they can be tested (tests/normalize.test.ts).
import { byStart } from "./matches.ts";
import type { Match, Position, RosterPlayer, Standings } from "./types.ts";

export const FF_LOGO_BASE = "https://storage.googleapis.com/floorballflash.appspot.com/";
import { FF_WEB, type FfSite } from "../config/ff.ts";

/** GraphQL query for fixtures and results of one competition (SPEC.md §5.3). */
export const COMPETITION_DETAILS_QUERY = `query competitionDetailsTree($competitionId: Int!) {
  competitionDetails(competitionId: $competitionId) {
    id
    name
    teams { id name shortName logo }
    phases {
      id name mode order
      groups {
        id name order
        rounds {
          id name order
          games {
            id
            state
            home { id score comment }
            away { id score comment }
            venue { id name address { street number postCode city country } }
            schedule {
              date { year month day }
              time { hour min sec }
              timezone
            }
          }
        }
      }
    }
  }
}`;

// Raw API shapes: only the fields we query.
// FloorballFlash renamed the score field from "goals" to "score" (found 29. 9. 2026: the old name returned HTTP 422).
type FfSide = { id: number | null; score: number | null; comment: string | null };
type FfAddress = { street: string | null; number: string | null; postCode: string | null; city: string | null };
type FfGame = {
  id: number;
  state: string;
  home: FfSide;
  away: FfSide;
  venue: { name: string; address: FfAddress | null } | null;
  schedule: {
    date: { year: number; month: number; day: number } | null;
    time: { hour: number; min: number } | null;
    timezone: string | null;
  } | null;
};
type FfTeam = { id: number; name: string; shortName: string | null; logo: string | null };
export type FfCompetitionDetails = {
  id: number;
  name: string;
  teams: FfTeam[];
  phases: { name: string; groups: { rounds: { games: FfGame[] }[] }[] }[];
};

/** What normalize() needs to know about one configured competition. */
export type NormalizeConfig = { selekcija: string; label: string; teamNames: string[]; site: FfSite };

const pad = (n: number) => String(n).padStart(2, "0");

/** Offset of `timeZone` from UTC at the instant `utcMs`, in minutes (e.g. 120 for CEST). */
function offsetMinutes(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const wallAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((wallAsUtc - utcMs) / 60_000);
}

/**
 * Wall-clock time in an IANA time zone -> ISO 8601 with the offset valid on that day,
 * e.g. 25. 10. 2026 13:00 Europe/Vienna -> "2026-10-25T13:00:00+01:00".
 * The zone rules come from Intl, so summer time is handled without a date library.
 */
function zonedIso(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): string {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  // First guess, then one correction: the offset must be read at the real instant (matters on DST days).
  const guess = offsetMinutes(wallAsUtc, timeZone);
  const offset = offsetMinutes(wallAsUtc - guess * 60_000, timeZone);
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** IDs of our teams in this competition, matched by exact name. Empty if none is found. */
export function findTeamIds(details: FfCompetitionDetails, teamNames: string[]): Set<number> {
  return new Set(details.teams.filter((team) => teamNames.includes(team.name)).map((team) => team.id));
}

function formatAddress(address: FfAddress | null): string {
  if (!address) return "";
  const street = [address.street, address.number].filter(Boolean).join(" ");
  const city = [address.postCode, address.city].filter(Boolean).join(" ");
  return [street, city].filter(Boolean).join(", ");
}

/** All games of one competition in a flat list (phases -> groups -> rounds -> games), each with the name of its phase. */
function allGames(details: FfCompetitionDetails): { game: FfGame; faza: string }[] {
  return details.phases.flatMap((phase) =>
    phase.groups
      .flatMap((group) => group.rounds)
      .flatMap((round) => round.games)
      .map((game) => ({ game, faza: phase.name })),
  );
}

function toVenue(venue: FfGame["venue"]): Match["prizorisce"] {
  if (!venue) return null;
  return { ime: venue.name, kraj: venue.address?.city ?? "", naslov: formatAddress(venue.address) };
}

/** One game as our Match, or null when we do not show it: a playoff placeholder, no date or time, not our team. */
function toMatch(
  game: FfGame,
  faza: string,
  teams: Map<number, FfTeam>,
  ourIds: Set<number>,
  config: NormalizeConfig,
): Match | null {
  const { home, away, schedule } = game;
  // Playoff placeholders ("Winner Semi 1") have no team id and no time.
  if (home.id === null || away.id === null) return null;
  if (!schedule?.date || !schedule.time) return null;

  const homeIsOurs = ourIds.has(home.id);
  if (!homeIsOurs && !ourIds.has(away.id)) return null;

  const [ours, theirs] = homeIsOurs ? [home, away] : [away, home];
  const opponent = teams.get(theirs.id as number);
  // "Disciplinary": the federation set the result (forfeit), so the game is over too. The other states
  // (BeforeGame, InProgress) and unknown ones count as upcoming.
  const disciplinary = game.state === "Disciplinary";
  const finished = game.state === "Finished" || disciplinary;
  const { date, time } = schedule;

  return {
    id: game.id,
    selekcija: config.selekcija,
    tekmovanje: config.label,
    zacetek: zonedIso(date.year, date.month, date.day, time.hour, time.min, schedule.timezone ?? "Europe/Vienna"),
    doma: homeIsOurs,
    ekipaLoka: teams.get(ours.id as number)?.name ?? ours.comment ?? "FBK Loka",
    nasprotnik: {
      ime: opponent?.name ?? theirs.comment ?? "",
      logo: opponent?.logo ? FF_LOGO_BASE + opponent.logo : null,
    },
    prizorisce: toVenue(game.venue),
    stanje: finished ? "koncana" : "prihodnja",
    rezultat: finished ? { loka: ours.score ?? 0, nasprotnik: theirs.score ?? 0 } : null,
    ...(disciplinary && { poOdlocitvi: true as const }),
    faza,
    ffUrl: `${FF_WEB[config.site]}/game/${game.id}`,
  };
}

/** Turns one competition response into our Match list (SPEC.md §5.5 rule 3): only games with one of our teams, by start. */
export function normalize(details: FfCompetitionDetails, config: NormalizeConfig): Match[] {
  const ourIds = findTeamIds(details, config.teamNames);
  const teams = new Map(details.teams.map((team) => [team.id, team]));
  const matches = allGames(details)
    .map(({ game, faza }) => toMatch(game, faza, teams, ourIds, config))
    .filter((match) => match !== null);
  return sortMatches(matches);
}

/**
 * Local file name for a FloorballFlash logo URL, e.g. ".../uploads/public/abc-123.png" -> "abc-123.png".
 * Returns null for anything that is not a plain image file name, so a strange URL can never
 * write outside the logo folder.
 */
export function logoFileName(url: string): string | null {
  const name = url.split("/").pop() ?? "";
  return /^[a-z0-9-]+\.(svg|png|jpe?g|webp|gif)$/i.test(name) ? name.toLowerCase() : null;
}

/** Chronological order; the id and the competition decide between games that start together. */
export function sortMatches(matches: Match[]): Match[] {
  return [...matches].sort(
    (a, b) =>
      byStart(a, b) || a.id - b.id || a.tekmovanje.localeCompare(b.tekmovanje),
  );
}

/**
 * Adds the previous matches of every competition whose fetch failed, so a failed call
 * never wipes good data (SPEC.md §5.5 rule 4). A competition is identified by team + label.
 */
export function mergeWithPrevious(
  fresh: Match[],
  previous: Match[],
  failed: { selekcija: string; label: string }[],
): Match[] {
  const kept = previous.filter((match) =>
    failed.some((f) => f.selekcija === match.selekcija && f.label === match.tekmovanje),
  );
  return sortMatches([...fresh, ...kept]);
}

// --- Standings and rosters (SPEC.md §5.8). Queries found on 28. 9. 2026 in the FloorballFlash schema. ---

export const STANDINGS_QUERY = `query competitionStandings($competitionId: Int!) {
  competitionStandings(competitionId: $competitionId) {
    name
    teams {
      id
      rank
      name
      logo
      gamesPlayed
      winsRegular
      winsOvertime
      lossesRegular
      lossesOvertime
      ties
      goalsFor
      goalsAgainst
      points
    }
  }
}`;

// The person's birth date is deliberately not in the query: we never need it and never store it.
export const PLAYERS_QUERY = `query competitionPlayers($filter: CompetitionPlayerFilter, $pagination: Pagination) {
  competitionPlayers(filter: $filter, pagination: $pagination) {
    number
    position
    person {
      id
      firstname
      lastname
      incognito
    }
  }
}`;

type FfInt = number | null;

export type FfStandingsTable = {
  name: string;
  teams: {
    id: number;
    rank: FfInt;
    name: string;
    logo: string | null;
    gamesPlayed: FfInt;
    winsRegular: FfInt;
    winsOvertime: FfInt;
    lossesRegular: FfInt;
    lossesOvertime: FfInt;
    ties: FfInt;
    goalsFor: FfInt;
    goalsAgainst: FfInt;
    points: FfInt;
  }[];
};

export type FfCompetitionPlayer = {
  number: FfInt;
  position: string | null;
  person: { id: number; firstname: string | null; lastname: string | null; incognito: boolean | null };
};

/**
 * Keeps only the tables with one of our teams (IFL also has an Austria-only table) and maps the rows.
 * Missing numbers count as 0. The table order and FloorballFlash's ranks are kept as they are.
 * FloorballFlash can send the same table under two phase names (DP U19, 1. 11. 2026): it is kept once.
 */
export function normalizeStandings(
  tables: FfStandingsTable[],
  ourIds: Set<number>,
  config: { selekcija: string; label: string; competitionId: number },
): Standings {
  const seen = new Set<string>();
  return {
    selekcija: config.selekcija,
    tekmovanje: config.label,
    competitionId: config.competitionId,
    tabele: tables
      .filter((table) => table.teams.some((row) => ourIds.has(row.id)))
      .map((table) => ({
        ime: table.name,
        vrstice: table.teams.map((row) => ({
          mesto: row.rank ?? 0,
          ekipa: row.name,
          logo: row.logo ? FF_LOGO_BASE + row.logo : null,
          loka: ourIds.has(row.id),
          tekme: row.gamesPlayed ?? 0,
          zmage: row.winsRegular ?? 0,
          zmagePodaljsek: row.winsOvertime ?? 0,
          poraziPodaljsek: row.lossesOvertime ?? 0,
          porazi: row.lossesRegular ?? 0,
          remi: row.ties ?? 0,
          goliDani: row.goalsFor ?? 0,
          goliPrejeti: row.goalsAgainst ?? 0,
          tocke: row.points ?? 0,
        })),
      }))
      .filter((table) => {
        const rows = JSON.stringify(table.vrstice);
        if (seen.has(rows)) return false;
        seen.add(rows);
        return true;
      }),
  };
}

/**
 * One table per competition on a team page: entries of the same competition with the same rows (U17 A and B, both in
 * competition 763) become one, with every row of ours marked and the words their labels share as the name
 * ("DP U17 A" + "DP U17 B" -> "DP U17"). Different tables stay as they are (Maj, 7. 11. 2026).
 */
export function mergeSameCompetition(list: Standings[]): Standings[] {
  const rowsOf = (s: Standings) =>
    JSON.stringify(s.tabele.map((table) => table.vrstice.map((row) => ({ ...row, loka: false }))));
  const result: Standings[] = [];
  for (const entry of list) {
    const index = result.findIndex((s) => s.competitionId === entry.competitionId && rowsOf(s) === rowsOf(entry));
    const same = result[index];
    if (!same) {
      result.push(entry);
      continue;
    }
    const words = same.tekmovanje.split(" ");
    const other = entry.tekmovanje.split(" ");
    let shared = 0;
    while (shared < words.length && words[shared] === other[shared]) shared++;
    result[index] = {
      ...same,
      tekmovanje: words.slice(0, shared).join(" ") || same.tekmovanje,
      tabele: same.tabele.map((table, t) => ({
        ...table,
        vrstice: table.vrstice.map((row, r) => ({ ...row, loka: row.loka || Boolean(entry.tabele[t]?.vrstice[r]?.loka) })),
      })),
    };
  }
  return result;
}

const POSITIONS: Record<string, Position> = { G: "vratar", D: "branilec", F: "napadalec" };

/** "Miha " + "Triler" -> "Miha Triler": FloorballFlash names sometimes carry extra spaces. */
function fullName(first: string | null, last: string | null): string {
  return [first, last].join(" ").split(" ").filter(Boolean).join(" ");
}

/**
 * Roster of one team from one or more competitions. Players marked incognito in FloorballFlash are left out,
 * so are entries without a name. A player in two competitions (IFL and 1. SFL) is listed once:
 * the first competition in src/config/ff.ts wins, so the number from IFL is kept.
 * `teams` names the team of each list when a selection has several (U17: "FBK Loka A", "FBK Loka B"); each player
 * then carries the team, and a player on both teams is on both (Maj, 7. 11. 2026).
 */
export function normalizeRoster(
  lists: FfCompetitionPlayer[][],
  selekcija: string,
  teams: (string | null)[] = [],
): RosterPlayer[] {
  const players = new Map<string, RosterPlayer>();
  for (const [index, list] of lists.entries()) {
    const ekipa = teams[index] ?? null;
    for (const entry of list) {
      const ime = fullName(entry.person.firstname, entry.person.lastname);
      const id = `${entry.person.id}/${ekipa ?? ""}`;
      if (entry.person.incognito || !ime || players.has(id)) continue;
      players.set(id, {
        selekcija,
        ...(ekipa && { ekipa }),
        ffId: entry.person.id,
        ime,
        stevilka: entry.number,
        pozicija: POSITIONS[entry.position ?? ""] ?? null,
      });
    }
  }
  return [...players.values()].sort((a, b) => a.ime.localeCompare(b.ime, "sl") || a.ffId - b.ffId);
}
