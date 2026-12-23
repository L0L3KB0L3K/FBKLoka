// Browser helpers for match lists: what is still ahead depends on the visitor's clock, not on the build.
import { isSameDay, pick } from "./upcoming.ts";

const startsOf = (items: HTMLElement[]) => items.map((item) => item.dataset.start ?? "");

/**
 * Renames the link of upcoming rows (MatchDays.astro) on match day: "Danes", from the start "V živo", and "Rezultat" when
 * the match is over but our data does not have the result yet (SPEC.md §5.8). Returns the rows that are not over.
 */
export function markMatchDay(rows: HTMLElement[], now: Date): Set<HTMLElement> {
  const starts = startsOf(rows);
  const { visible } = pick(starts, now);
  rows.forEach((row, i) => {
    const label = row.querySelector<HTMLElement>("[data-label]");
    const over = !visible[i];
    if (!label || !(over || isSameDay(starts[i], now))) return;
    label.textContent = over ? "Rezultat" : Date.parse(starts[i]) <= now.getTime() ? "V živo" : "Danes";
    label.dataset.label = "now"; // shown on a phone too
  });
  return new Set(rows.filter((_, i) => visible[i]));
}

/**
 * Every [data-next-match] block holds a few upcoming matches of one team; shows the first one that is not over and hides
 * the block when none is left. On match day its [data-next-label] reads "Danes igramo".
 */
export function showNextMatches(now: Date): void {
  for (const block of document.querySelectorAll<HTMLElement>("[data-next-match]")) {
    const items = [...block.querySelectorAll<HTMLElement>("[data-start]")];
    const { board, today } = pick(startsOf(items), now);
    items.forEach((item, i) => (item.hidden = i !== board));
    block.hidden = board === null;
    const label = block.querySelector<HTMLElement>("[data-next-label]");
    if (label && today) label.textContent = "Danes igramo";
  }
}
