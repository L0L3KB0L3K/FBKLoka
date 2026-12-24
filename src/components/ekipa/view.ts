// The parts of the hidden team pages that are built in the browser: a match, a row of the counters, an option of the
// name list. Names are written with textContent, never as HTML.
import { canCancel, driversLine, messageFor, teamsLine, whenLine, type EkipaMatch, type Mode } from "../../lib/ekipa.ts";

export type ActionType = "prijava" | "odjava";

type MatchView = {
  mode: Mode;
  myName: string | null;
  /** A plato can be cancelled until this many hours before the start. */
  cancelHours: number;
  /** The buttons wait while a saved list is being refreshed. */
  disabled: boolean;
  /** The message after an action at this match. */
  note?: string;
  onAction: (button: HTMLButtonElement, type: ActionType) => void;
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function actionButton(label: string, type: ActionType, view: MatchView): HTMLButtonElement {
  const button = element("button", type === "prijava" ? "ekipa-btn ekipa-btn-primary" : "ekipa-btn", label);
  button.type = "button";
  button.disabled = view.disabled;
  button.addEventListener("click", () => view.onAction(button, type));
  return button;
}

/** Who brings the plato, and what I can do: take a free one, cancel mine in time, nothing with somebody else's. */
function platoParts(match: EkipaMatch, view: MatchView): { text: string; action: HTMLElement | null } {
  if (!match.plato) return { text: "Prosto", action: actionButton("Prinesem jaz", "prijava", view) };
  const text = `Prinese: ${match.plato}`;
  if (match.plato !== view.myName) return { text, action: null };
  const inTime = canCancel(view.mode, match, view.cancelHours, new Date());
  return { text, action: inTime ? actionButton("Odjavi", "odjava", view) : element("p", "text-small text-muted", messageFor("po roku")) };
}

/** Who drives, and what I can do: join the others, or cancel. */
function prevozParts(match: EkipaMatch, view: MatchView): { text: string; action: HTMLElement } {
  const drivers = match.prevoz ?? [];
  const iDrive = view.myName !== null && drivers.includes(view.myName);
  return { text: driversLine(drivers), action: iDrive ? actionButton("Odjavi", "odjava", view) : actionButton("Vozim jaz", "prijava", view) };
}

export function matchItem(match: EkipaMatch, view: MatchView): HTMLLIElement {
  const li = element("li", "rounded-card border border-line bg-paper p-5");
  li.dataset.matchId = String(match.id);

  const { text, action } = view.mode === "plato" ? platoParts(match, view) : prevozParts(match, view);
  const status = element("p", "mt-4", text);
  status.tabIndex = -1; // gets the focus after an action when no button is left
  status.dataset.status = "";
  const actions = element("div", "mt-3 flex flex-wrap items-center gap-3");
  if (action) actions.append(action);

  li.append(
    element("p", "text-small text-muted", `${whenLine(match)} · ${match.tekmovanje}`),
    element("p", "mt-1 font-bold", teamsLine(match)),
    // Away matches: the place matters for the drive, so it is bold on the prevoz page.
    element("p", view.mode === "prevoz" ? "font-semibold" : "text-small text-muted", match.prizorisce),
    status,
    actions,
  );
  if (view.note) {
    const note = element("p", "mt-3 font-semibold", view.note);
    note.dataset.note = "";
    li.append(note);
  }
  return li;
}

export function counterRow(ime: string, n: number, isMe: boolean): HTMLTableRowElement {
  const tr = element("tr", isMe ? "border-t border-line font-bold" : "border-t border-line");
  tr.append(element("td", "px-4 py-2", ime), element("td", "px-4 py-2 text-right tabular-nums", String(n)));
  return tr;
}

export function nameOption(name: string): HTMLOptionElement {
  const option = element("option", "", name);
  option.value = name;
  return option;
}
