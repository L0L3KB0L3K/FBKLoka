// Weekly summary (SPEC.md §20.5): the facts of one week as a small JSON (tmp/week.json), a text from a fixed template,
// and a strict check of any written text against those facts. The summary is published without review, so a text that
// fails the check is replaced by the template. Pure functions, tested in tests/week.test.ts.
import { formatTime, partsInLjubljana } from "./format.ts";
import { statsText, sumStats, type Mvp, type MvpStats } from "./mvp.ts";
import type { Match } from "./types.ts";

export type WeekMatch = {
  id: number;
  selekcija: string; // team slug for the news label, e.g. "clani"
  ekipa: string; // team name, e.g. "Člani", "U17"
  tekmovanje: string; // e.g. "IFL", "1. SFL"
  zacetek: string;
  dan: string; // "sobota", "nedelja" …
  doma: boolean;
  nasprotnik: string;
  goliLoka: number;
  goliNasprotnik: number;
  poOdlocitvi?: true; // the federation set the result (forfeit)
  izid: "zmaga" | "poraz" | "remi";
};

/** A match of next week, for the preview at the end of the summary. */
export type WeekUpcoming = {
  id: number;
  ekipa: string;
  tekmovanje: string;
  zacetek: string;
  dan: string;
  ura: string; // "15:00", Ljubljana
  doma: boolean;
  nasprotnik: string;
};

export type Week = {
  teden: { od: string; do: string }; // Monday and Sunday, YYYY-MM-DD
  tekme: WeekMatch[];
  naslednjiTeden: { od: string; do: string };
  prihodnje: WeekUpcoming[]; // matches of next week, in order
  mvp: { ime: string; vratar: boolean; tekme: ({ nasprotnik: string } & MvpStats)[]; skupaj: MvpStats } | null;
};

const DAYS = ["nedelja", "ponedeljek", "torek", "sreda", "četrtek", "petek", "sobota"];
const DAYS_ACCUSATIVE = ["nedeljo", "ponedeljek", "torek", "sredo", "četrtek", "petek", "soboto"];
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const localDay = (iso: string) => {
  const p = partsInLjubljana(iso);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
};

/** Monday and Sunday of the week that contains `now`, in Ljubljana. */
export function weekBounds(now: Date): { od: string; do: string } {
  const p = partsInLjubljana(now.toISOString());
  const monday = new Date(Date.UTC(p.year, p.month - 1, p.day - ((p.weekday + 6) % 7)));
  return { od: isoDay(monday), do: isoDay(new Date(monday.getTime() + 6 * 86_400_000)) };
}

/** Finished matches of all our teams in the week, the MVP when its weekend is in the week, and next week's matches. */
export function buildWeek(matches: Match[], teamNames: Record<string, string>, mvp: Mvp | null, teden: { od: string; do: string }): Week {
  const tekme = matches
    .filter((m) => m.stanje === "koncana" && m.rezultat && localDay(m.zacetek) >= teden.od && localDay(m.zacetek) <= teden.do)
    .sort((a, b) => Date.parse(a.zacetek) - Date.parse(b.zacetek))
    .map((m): WeekMatch => {
      const loka = m.rezultat!.loka;
      const them = m.rezultat!.nasprotnik;
      return {
        id: m.id,
        selekcija: m.selekcija,
        ekipa: teamNames[m.selekcija] ?? m.selekcija,
        tekmovanje: m.tekmovanje,
        zacetek: m.zacetek,
        dan: DAYS[partsInLjubljana(m.zacetek).weekday]!,
        doma: m.doma,
        nasprotnik: m.nasprotnik.ime,
        goliLoka: loka,
        goliNasprotnik: them,
        ...(m.poOdlocitvi && { poOdlocitvi: true as const }),
        izid: loka > them ? "zmaga" : loka < them ? "poraz" : "remi",
      };
    });
  const inWeek = mvp && mvp.vikend.do >= teden.od && mvp.vikend.do <= teden.do;
  const next = { od: isoDay(new Date(Date.parse(teden.do) + 86_400_000)), do: isoDay(new Date(Date.parse(teden.do) + 7 * 86_400_000)) };
  // Every match of next week, played or not: a summary made later for an old week lists them as they were planned.
  const prihodnje = matches
    .filter((m) => localDay(m.zacetek) >= next.od && localDay(m.zacetek) <= next.do)
    .sort((a, b) => Date.parse(a.zacetek) - Date.parse(b.zacetek))
    .map((m): WeekUpcoming => ({
      id: m.id,
      ekipa: teamNames[m.selekcija] ?? m.selekcija,
      tekmovanje: m.tekmovanje,
      zacetek: m.zacetek,
      dan: DAYS[partsInLjubljana(m.zacetek).weekday]!,
      ura: formatTime(m.zacetek),
      doma: m.doma,
      nasprotnik: m.nasprotnik.ime,
    }));
  return {
    teden,
    tekme,
    naslednjiTeden: next,
    prihodnje,
    mvp: inWeek
      ? {
          ime: mvp.ime,
          vratar: mvp.vratar,
          tekme: mvp.tekme.map(({ nasprotnik, goli, podaje, obrambe, streli }) => ({ nasprotnik, goli, podaje, obrambe, streli })),
          skupaj: sumStats(mvp.tekme),
        }
      : null,
  };
}

/** "z" or "s" before a score, by the first sound of the first number read aloud (s 7:8 = "s sedem", z 12:6 = "z dvanajst"). */
export function prepositionFor(n: number): "z" | "s" {
  const voiceless = [3, 4, 5, 6, 7, 13, 14, 15, 16, 17];
  if (n < 20) return voiceless.includes(n) ? "s" : "z";
  if (n < 30) return "z"; // dvajset …
  return "s"; // trideset …
}

/** Subject and verb forms: "Člani so premagali / igrajo", "Švigalice so premagale / igrajo", "Ekipa U17 je premagala / igra". */
function grammar(ekipa: string) {
  if (ekipa === "Člani") return { subject: "Člani", aux: "so", ending: "i", play: "igrajo" };
  if (ekipa === "Švigalice") return { subject: "Švigalice", aux: "so", ending: "e", play: "igrajo" };
  return { subject: `Ekipa ${ekipa}`, aux: "je", ending: "a", play: "igra" };
}

/** "3. 10." */
function shortDate(iso: string): string {
  const p = partsInLjubljana(iso);
  return `${p.day}. ${p.month}.`;
}

/** Next week's matches as a subheading and one sentence per match, grouped by team, or one sentence when there are none. */
function nextWeekText(week: Week): string {
  if (week.prihodnje.length === 0) return "Naslednji teden ni tekem.";
  const paragraphs: string[] = [];
  for (const team of [...new Set(week.prihodnje.map((m) => m.ekipa))]) {
    const g = grammar(team);
    const sentences = week.prihodnje
      .filter((m) => m.ekipa === team)
      .map((m, i) => {
        const when = `v ${DAYS_ACCUSATIVE[partsInLjubljana(m.zacetek).weekday]}, ${shortDate(m.zacetek)}, ob ${m.ura}`;
        const rest = `v ${m.tekmovanje} ${m.doma ? "doma" : "v gosteh"} proti ekipi ${m.nasprotnik}.`;
        return i === 0 ? `${g.subject} ${g.play} ${when} ${rest}` : `${when.charAt(0).toUpperCase()}${when.slice(1)} ${g.play} ${rest}`;
      });
    paragraphs.push(sentences.join(" "));
  }
  return ["## Naslednji teden", ...paragraphs].join("\n\n");
}

/** The fixed-template text: one sentence per match, grouped by team, the MVP and next week. No AI, so no invented facts. */
export function templateSummary(week: Week): string {
  const paragraphs: string[] = [];
  const teams = [...new Set(week.tekme.map((m) => m.ekipa))];
  for (const team of teams) {
    const g = grammar(team);
    const sentences = week.tekme
      .filter((m) => m.ekipa === team)
      .map((m, i) => {
        const day = DAYS_ACCUSATIVE[partsInLjubljana(m.zacetek).weekday]!;
        const where = m.doma ? "doma" : "v gosteh";
        const verb =
          m.izid === "zmaga"
            ? `premagal${g.ending} ekipo ${m.nasprotnik}`
            : m.izid === "poraz"
              ? `izgubil${g.ending} proti ekipi ${m.nasprotnik}`
              : `igral${g.ending} neodločeno z ekipo ${m.nasprotnik}`;
        const score = `${prepositionFor(m.goliLoka)} ${m.goliLoka}:${m.goliNasprotnik}${m.poOdlocitvi ? " (po odločitvi zveze)" : ""}`;
        const opening = i === 0 ? `${g.subject} ${g.aux} v ${day}` : `V ${day} ${g.aux}`;
        return `${opening} v ${m.tekmovanje} ${where} ${verb} ${score}.`;
      });
    paragraphs.push(sentences.join(" "));
  }
  if (week.mvp) paragraphs.push(`Igralec tedna je ${week.mvp.ime} (${statsText(week.mvp.skupaj, week.mvp.vratar)}).`);
  paragraphs.push(nextWeekText(week));
  return paragraphs.join("\n\n");
}

/** Words that describe or predict: the summary only states facts (SPEC.md §20.5). Stems, lowercase. */
const OPINION = ["odlič", "izjemn", "fantast", "neverjet", "sijaj", "briljant", "junak", "junaš", "dramatič", "razburljiv", "vrhunsk", "čudovit", "bleste", "blestel", "napoved", "pričakuj", "upamo", "zasluž"];

/**
 * Problems of a written summary against the week's facts; empty = OK. A score must be one of the week's results (either
 * way round), and a sentence with a score must say the right outcome (premagali / izgubili / neodločeno); every other
 * number must be a number of the data (scores, stats, dates, digits in names), every capitalised word that does not
 * start a sentence must be a word of a name in the data, and there must be no opinion words. A heuristic: it catches
 * invented facts and a wrong outcome, not every wrong reading, so the rules of the skill still matter.
 */
export function verifySummary(text: string, week: Week): string[] {
  const problems: string[] = [];
  // A start time of next week ("ob 15:00") is not a score; heading marks are not words.
  const times = new Set(week.prihodnje.map((m) => m.ura));
  text = text.replace(/^#+\s*/gm, "").replace(/ob (\d{1,2}:\d{2})/g, (all: string, time: string) => (times.has(time) ? " " : all));
  const scores = new Set(week.tekme.flatMap((m) => [`${m.goliLoka}:${m.goliNasprotnik}`, `${m.goliNasprotnik}:${m.goliLoka}`]));
  for (const found of text.match(/\d+\s*:\s*\d+/g) ?? []) {
    if (!scores.has(found.replace(/\s/g, ""))) problems.push(`rezultat ${found} ni v podatkih`);
  }

  // The outcome word next to a score must match that match: "premagali ekipo X s 7:8" after a 7:8 loss fails. Two
  // matches can share a score (a 5:4 win and a 4:5 loss): then the opponent named in the sentence decides, and without
  // one the outcome must fit at least one of them.
  const OUTCOME = { zmaga: /premagal|zmag/i, poraz: /izgubil|poraz/i, remi: /neodločen|remi/i } as const;
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const found of sentence.match(/\d+\s*:\s*\d+/g) ?? []) {
      const score = found.replace(/\s/g, "");
      const same = week.tekme.filter((m) => score === `${m.goliLoka}:${m.goliNasprotnik}` || score === `${m.goliNasprotnik}:${m.goliLoka}`);
      if (same.length === 0) continue;
      const named = same.filter((m) => sentence.includes(m.nasprotnik));
      const possible = new Set((named.length > 0 ? named : same).map((m) => m.izid));
      const said = (Object.keys(OUTCOME) as (keyof typeof OUTCOME)[]).filter((izid) => OUTCOME[izid].test(sentence));
      if (said.length > 0 && !said.some((izid) => possible.has(izid))) problems.push(`izid ob ${found} ni ${said.join("/")}`);
    }
  }

  const names = [
    ...[...week.tekme, ...week.prihodnje].flatMap((m) => [m.ekipa, m.tekmovanje, m.nasprotnik]),
    ...(week.mvp ? [week.mvp.ime, ...week.mvp.tekme.map((t) => t.nasprotnik)] : []),
    "FBK Loka",
    "MVP",
  ];
  const numbers = new Set<number>();
  const addDate = (iso: string) => {
    const p = partsInLjubljana(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
    [p.day, p.month, p.year].forEach((n) => numbers.add(n));
  };
  addDate(week.teden.od);
  addDate(week.teden.do);
  addDate(week.naslednjiTeden.od);
  addDate(week.naslednjiTeden.do);
  for (const m of week.prihodnje) addDate(m.zacetek);
  for (const m of week.tekme) {
    numbers.add(m.goliLoka).add(m.goliNasprotnik);
    addDate(m.zacetek);
  }
  if (week.mvp) {
    for (const s of [...week.mvp.tekme, week.mvp.skupaj]) {
      numbers.add(s.goli).add(s.podaje).add(s.obrambe).add(s.streli);
      if (s.streli > 0) numbers.add(Math.round((s.obrambe / s.streli) * 100));
    }
  }
  for (const name of names) for (const digits of name.match(/\d+/g) ?? []) numbers.add(Number(digits));
  for (const found of text.replace(/\d+\s*:\s*\d+/g, " ").match(/\d+/g) ?? []) {
    if (!numbers.has(Number(found))) problems.push(`število ${found} ni v podatkih`);
  }

  const vocabulary = new Set(names.flatMap((name) => name.split(/\s+/)));
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    const words = sentence.split(/\s+/).map((w) => w.replace(/^[„“"(]+|[.,;:!?)“"]+$/g, "")).filter(Boolean);
    for (const word of words.slice(1)) {
      if (/^\p{Lu}/u.test(word) && !vocabulary.has(word)) problems.push(`ime ${word} ni v podatkih`);
    }
  }

  const lower = text.toLowerCase();
  for (const stem of OPINION) if (lower.includes(stem)) problems.push(`mnenje ali napoved: "${stem}…"`);
  return problems;
}

/** Matches of the week that have started but have no result in FloorballFlash yet: the summary waits for them. */
export function unfinishedMatches(matches: Match[], teden: { od: string; do: string }, now: Date): Match[] {
  return matches.filter(
    (m) => m.stanje !== "koncana" && Date.parse(m.zacetek) <= now.getTime() && localDay(m.zacetek) >= teden.od && localDay(m.zacetek) <= teden.do,
  );
}

/** How many past weeks a run looks back for a missing summary. */
const MISSED_WEEKS = 3;

/**
 * Past weeks without a post, oldest first. A week is missed when GitHub starts no run in the Sunday window or when a
 * result came late (7.–13. 12. and 16.–22. 11. 2026); the next run then writes it too, in the same deploy.
 */
export function missedWeeks(teden: { od: string; do: string }, posts: ReadonlySet<string>): { od: string; do: string }[] {
  const back = (iso: string, weeks: number) => isoDay(new Date(Date.parse(iso) - weeks * 7 * 86_400_000));
  return Array.from({ length: MISSED_WEEKS }, (_, i) => MISSED_WEEKS - i)
    .map((weeks) => ({ od: back(teden.od, weeks), do: back(teden.do, weeks) }))
    .filter((week) => !posts.has(postFile(week)));
}

/** File name of the summary of a week, by its Sunday. */
const postFile = (teden: { do: string }) => `${teden.do}-povzetek-tedna.md`;

/** The week's dates for the title: "21.–27. 9.", or "28. 9.–4. 10." across two months. */
export function weekRange(teden: { od: string; do: string }): string {
  const from = partsInLjubljana(`${teden.od}T12:00:00Z`);
  const to = partsInLjubljana(`${teden.do}T12:00:00Z`);
  return from.month === to.month ? `${from.day}.–${to.day}. ${to.month}.` : `${from.day}. ${from.month}.–${to.day}. ${to.month}.`;
}

/** The fixed cover of every summary (made by scripts/summary-cover.ts), relative to src/content/novice. */
export const SUMMARY_COVER = { src: "./img/povzetek-tedna.webp", alt: "Logotip FBK Loka na črni podlagi." };

/**
 * The week as a news post (collection "novice"): file named by the Sunday, title with the dates, the first paragraph as
 * the teaser, the fixed cover, the team label only when one team played, and vir "samodejno" (a hand edit changes it,
 * and scripts/week-publish.ts then keeps the post). Strings are JSON-quoted, which is valid YAML.
 */
export function summaryPost(week: Week): { file: string; markdown: string } {
  const body = templateSummary(week);
  const teams = [...new Set(week.tekme.map((m) => m.selekcija))];
  const frontmatter = [
    `naslov: ${JSON.stringify(`Povzetek tedna ${weekRange(week.teden)}`)}`,
    `datum: ${week.teden.do}`,
    `povzetek: ${JSON.stringify(body.split("\n\n")[0])}`,
    `naslovnaSlika: ${SUMMARY_COVER.src}`,
    `slikaAlt: ${JSON.stringify(SUMMARY_COVER.alt)}`,
    ...(teams.length === 1 ? [`selekcija: ${teams[0]}`] : []),
    "vir: samodejno",
  ];
  return { file: postFile(week.teden), markdown: ["---", ...frontmatter, "---", body, ""].join("\n") };
}
