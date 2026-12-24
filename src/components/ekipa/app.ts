// The behaviour of the hidden team pages: which part is shown, and what happens on a click. EkipaApp.astro has the
// HTML and loads this file; the browser storage, the mug, the list items and the connection are in the files beside it.
import {
  fromSnapshot,
  matchesFor,
  messageFor,
  MESSAGE_BAD_CODE,
  MESSAGE_NOT_SAVED,
  MESSAGE_STALE,
  MESSAGE_STALE_FAILED,
  SNAPSHOT_KEY,
  toSnapshot,
  type EkipaData,
  type EkipaMatch,
  type Mode,
} from "../../lib/ekipa.ts";
import { startLoading } from "./mug.ts";
import { askServer, BadCodeError } from "./server.ts";
import { CODE_KEY, NAME_KEY, store } from "./store.ts";
import { counterRow, matchItem, nameOption, type ActionType } from "./view.ts";

const NOTE_MS = 4000;

// --- Elements ---

const root = document.querySelector<HTMLElement>("[data-ekipa]")!;
const mode = root.dataset.mode as Mode;
const endpoint = root.dataset.endpoint ?? "";
const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const setupNote = $("[data-state=setup]");
const codeForm = $<HTMLFormElement>("[data-code-form]");
const codeInput = $<HTMLInputElement>("[data-code-input]");
const codeError = $("[data-code-error]");
const loading = $("[data-loading]");
const loadError = $("[data-load-error]");
const content = $("[data-content]");
const announce = $("[data-announce]");
const dialog = $<HTMLDialogElement>("[data-name-dialog]");
const nameSelect = $<HTMLSelectElement>("[data-name-select]");
const stale = $("[data-stale]");
const mug = { slow: $("[data-slow]"), beer: $<SVGRectElement>(".keg-beer"), foam: $<SVGPathElement>(".keg-foam") };

// --- State ---

let data: EkipaData | null = null;
// True while a saved list is shown and fresh data is on its way: the sign-up buttons wait, so nobody takes a
// plato that is already gone (SPEC.md §20.1 A1).
let refreshing = false;
// A request in this visit has already woken the Apps Script server (A2).
let warmed = false;
// Per-match message after an action, kept across re-renders: 4 s, or until the next action when nothing was saved.
const notes = new Map<number, string>();
const noteTimers = new Map<number, number>();

/** My name, when it is still on the list of players. */
function me(): string | null {
  const name = store.get(NAME_KEY);
  return name && data?.igralci.includes(name) ? name : null;
}

// --- Showing ---

/** Shows one of the parts and hides the others; null hides them all. */
function show(visible: HTMLElement | null) {
  for (const el of [setupNote, codeForm, loading, loadError, content]) el.hidden = el !== visible;
}

function render() {
  if (!data) return;
  const myName = me();
  const cancelHours = data.pravila.odjavaRokUr;
  $("[data-me]").hidden = !myName;
  $("[data-me-empty]").hidden = Boolean(myName);
  $("[data-me-name]").textContent = myName ?? "";

  const deadline = $("[data-deadline]");
  deadline.hidden = !(mode === "plato" && cancelHours > 0);
  deadline.textContent = `Odjava je mogoča najkasneje ${cancelHours} ur pred tekmo.`;

  const items = matchesFor(mode, data).map((match) =>
    matchItem(match, {
      mode,
      myName,
      cancelHours,
      disabled: refreshing,
      note: notes.get(match.id),
      onAction: (button, type) => act(button, type, match),
    }),
  );
  $("[data-matches]").replaceChildren(...items);
  $("[data-empty]").hidden = items.length > 0;

  const counters = mode === "plato" ? data.stevci.plato : data.stevci.prevoz;
  $("[data-counters]").replaceChildren(...counters.map(({ ime, n }) => counterRow(ime, n, ime === myName)));
}

/** Fresh data from the server: kept, saved for the next visit and shown. */
function showFresh(fresh: EkipaData) {
  data = fresh;
  store.set(SNAPSHOT_KEY, toSnapshot(fresh, Date.now()));
  refreshing = false;
  stale.hidden = true;
  render();
  show(content);
}

/** The list from the last visit, at once; the fresh one follows when the server answers (A1). */
function showSnapshot(snapshot: EkipaData) {
  data = snapshot;
  refreshing = true;
  stale.textContent = MESSAGE_STALE;
  stale.hidden = false;
  render();
  show(content);
}

/** The refresh failed: the saved list stays and its buttons work again, the server checks every action anyway. */
function keepSnapshot() {
  refreshing = false;
  stale.textContent = MESSAGE_STALE_FAILED;
  render();
}

/** The message at a match after an action. Without `time` it stays until the next action. */
function showNote(matchId: number, message: string, time?: number) {
  // The timer of the previous message must not remove this one.
  clearTimeout(noteTimers.get(matchId));
  notes.set(matchId, message);
  render();
  announce.textContent = message;
  if (!time) return;
  // Then only the message goes; no re-render, so keyboard focus stays where it is.
  const timer = window.setTimeout(() => {
    notes.delete(matchId);
    root.querySelector(`[data-match-id="${matchId}"] [data-note]`)?.remove();
  }, time);
  noteTimers.set(matchId, timer);
}

/** Focus stays at the same match: its first button, or its status line. */
function focusMatch(matchId: number) {
  const item = root.querySelector(`[data-match-id="${matchId}"]`);
  (item?.querySelector<HTMLElement>("button") ?? item?.querySelector<HTMLElement>("[data-status]"))?.focus();
}

// --- Team code and loading ---

function ask(body: object): Promise<EkipaData> {
  warmed = true;
  return askServer(endpoint, body);
}

function askCode(message = "") {
  codeError.textContent = message;
  codeInput.setAttribute("aria-invalid", String(message !== ""));
  refreshing = false;
  stale.hidden = true;
  show(codeForm);
  codeInput.focus();
  // First visit: an empty code wakes the server while the code is typed. It answers "bad_code" and reads,
  // writes and logs nothing (SPEC.md §20.1 A2).
  if (!warmed) ask({ code: "" }).catch(() => {});
}

/** The saved code no longer works: it goes, with the list saved with it (a new season brings a new code). */
function rejectSavedCode() {
  store.remove(CODE_KEY);
  store.remove(SNAPSHOT_KEY);
  askCode(MESSAGE_BAD_CODE);
}

async function load() {
  const code = store.get(CODE_KEY);
  if (!code) return askCode();
  const snapshot = fromSnapshot(store.get(SNAPSHOT_KEY), Date.now());
  if (snapshot) showSnapshot(snapshot);
  else show(null);
  const stopLoading = snapshot ? null : startLoading(mug, () => show(loading));
  try {
    const fresh = await ask({ code });
    await stopLoading?.(true);
    showFresh(fresh);
  } catch (error) {
    await stopLoading?.(false);
    if (error instanceof BadCodeError) rejectSavedCode();
    else if (snapshot) keepSnapshot();
    else show(loadError);
  }
}

async function submitCode(event: SubmitEvent) {
  event.preventDefault();
  const code = codeInput.value.trim();
  if (!code) return askCode("Vpiši ekipno kodo.");
  const button = codeForm.querySelector<HTMLButtonElement>("button[type=submit]")!;
  button.disabled = true;
  button.textContent = "Preverjam…";
  try {
    const fresh = await ask({ code });
    store.set(CODE_KEY, code);
    showFresh(fresh);
  } catch (error) {
    askCode(error instanceof BadCodeError ? MESSAGE_BAD_CODE : "Povezava ni uspela. Poskusi znova čez minuto.");
  } finally {
    button.disabled = false;
    button.textContent = "Odpri";
  }
}

// --- Sign up and cancel ---

/** Opens the "Kdo si?" dialog and resolves with the chosen name, or null when cancelled. */
function askName(): Promise<string | null> {
  nameSelect.replaceChildren(...(data?.igralci ?? []).map(nameOption));
  return new Promise((resolve) => {
    const onClose = () => {
      if (dialog.returnValue !== "ok" || !nameSelect.value) return resolve(null);
      store.set(NAME_KEY, nameSelect.value);
      resolve(nameSelect.value);
    };
    dialog.addEventListener("close", onClose, { once: true });
    dialog.returnValue = "";
    dialog.showModal();
  });
}

async function act(button: HTMLButtonElement, type: ActionType, match: EkipaMatch) {
  const name = me() ?? (await askName());
  if (!name) return;
  button.disabled = true;
  button.textContent = "Shranjujem…";
  try {
    const code = store.get(CODE_KEY) ?? "";
    const fresh = await ask({ code, action: { type, vloga: mode, ime: name, tekmaId: match.id } });
    if (!fresh.result) throw new Error("no result");
    showFresh(fresh);
    const done = type === "prijava" ? "Prijavljen." : "Odjavljen.";
    showNote(match.id, fresh.result.ok ? done : messageFor(fresh.result.razlog), NOTE_MS);
    focusMatch(match.id);
  } catch (error) {
    if (error instanceof BadCodeError) rejectSavedCode();
    else showNote(match.id, MESSAGE_NOT_SAVED); // draws the list again, so the button is back too
  }
}

// --- Start ---

codeForm.addEventListener("submit", submitCode);
loadError.querySelector("button")!.addEventListener("click", load);
$("[data-not-me]").addEventListener("click", () => {
  store.remove(NAME_KEY);
  render();
});

if (endpoint) load();
else show(setupNote);
