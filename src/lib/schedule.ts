// Grouping of training schedules for /vpis (SPEC.md §7.5) and /treningi (§7.4). Pure, tested in tests/schedule.test.ts.
import type { Training } from "./trainings.ts";

/**
 * Teams with exactly the same slots (day, time, hall) become one group, so parents read the
 * schedule once: "U9, U11 in U13" instead of three identical tables. Notes are dropped in groups.
 */
export function groupBySchedule(teams: { ime: string; trainings: Training[] }[]) {
  const groups = new Map<string, { names: string[]; trainings: Training[] }>();
  for (const { ime, trainings } of teams) {
    if (trainings.length === 0) continue;
    const key = trainings.map((t) => `${t.dan} ${t.od} ${t.do} ${t.dvorana.ime}`).join("|");
    const group = groups.get(key);
    if (group) group.names.push(ime);
    else groups.set(key, { names: [ime], trainings: trainings.map((t) => ({ ...t, opomba: "" })) });
  }
  return [...groups.values()];
}

/**
 * The week for /treningi: days with their slots, both in the order of the input (sorted by day and time). Teams that
 * train together (same time, hall and coaches) share one slot, in the order of `teams`. The note "Skupaj z U13" is
 * dropped there, because the names already say it; any other note stays.
 */
export function weekSchedule<T extends { id: string; coaches: string[] }>(teams: T[], trainings: Training[]) {
  const days: { dan: string; slots: { training: Training; teams: T[]; notes: string[] }[] }[] = [];
  for (const training of trainings) {
    const team = teams.find((t) => t.id === training.selekcija);
    if (!team) continue;
    let day = days.find((d) => d.dan === training.dan);
    if (!day) days.push((day = { dan: training.dan, slots: [] }));
    const key = (t: Training, coaches: string[]) => [t.od, t.do, t.dvorana.ime, ...coaches].join("|");
    let slot = day.slots.find((s) => key(s.training, s.teams[0].coaches) === key(training, team.coaches));
    if (!slot) day.slots.push((slot = { training, teams: [], notes: [] }));
    slot.teams.push(team);
    if (training.opomba && !slot.notes.includes(training.opomba)) slot.notes.push(training.opomba);
  }
  for (const slot of days.flatMap((day) => day.slots)) {
    slot.teams.sort((a, b) => teams.indexOf(a) - teams.indexOf(b));
    if (slot.teams.length > 1) slot.notes = slot.notes.filter((note) => !note.startsWith("Skupaj z"));
  }
  for (const day of days) {
    // Same start: in the order of `teams`, so the youngest come first.
    day.slots.sort((a, b) => a.training.od.localeCompare(b.training.od) || teams.indexOf(a.teams[0]) - teams.indexOf(b.teams[0]));
  }
  return days;
}

/** Slovenian list: "U9", "U9 in U11", "U9, U11 in U13". */
export function joinSl(items: string[]): string {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} in ${items.at(-1)}`;
}
