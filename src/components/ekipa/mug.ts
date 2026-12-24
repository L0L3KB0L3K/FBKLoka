// Loading without a saved list (SPEC.md §20.1 A3, A4): the beer mug that fills while the server answers.
import { toMs } from "../../lib/ekipa.ts";

type MugParts = { slow: HTMLElement; beer: SVGRectElement; foam: SVGPathElement };

// Motion values from the tokens in global.css (SPEC.md §9.6); the fallbacks are the same values.
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const ms = (name: string, fallback: number) => toMs(token(name), fallback);

/**
 * Towards 90 % over 8 s (ease-out cubic: about a third after 1 s), never the top: the mug shows that we are waiting,
 * not real progress. WAAPI interpolates the transform itself, no script runs on every frame.
 */
function fill(beer: SVGRectElement): Animation {
  return beer.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(0.9)" }], {
    duration: 8000,
    easing: "cubic-bezier(0.33, 1, 0.68, 1)",
    fill: "forwards",
  });
}

/** The beer goes from its current height to the top and the foam rises with it, about 260 ms in total. */
async function topUp({ beer, foam }: MugParts, filling: Animation) {
  const easing = token("--ease-out") || "cubic-bezier(0.23, 1, 0.32, 1)";
  const duration = ms("--dur-menu-in", 220);
  // The running animation is interrupted, not restarted.
  const from = getComputedStyle(beer).transform;
  filling.cancel();
  beer.animate([{ transform: from }, { transform: "scaleY(1)" }], { duration, easing, fill: "forwards" });
  await foam.animate(
    [{ opacity: 0, transform: "scale(0.9)" }, { opacity: 1, transform: "scale(1)" }],
    { duration: ms("--dur-hover", 150), delay: duration / 2, easing, fill: "forwards" },
  ).finished;
}

/**
 * Nothing for 300 ms, so a quick answer never flashes the mug, then `show` and the filling; after 1 s the note that the
 * first visit takes longer. Returns stop(): with full = true the beer tops up and the list can follow right after; on an
 * error it just stops. stop() can be called more than once.
 */
export function startLoading(parts: MugParts, show: () => void): (full: boolean) => Promise<void> {
  const { slow, beer, foam } = parts;
  slow.hidden = true;
  for (const el of [beer, foam]) for (const animation of el.getAnimations()) animation.cancel();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let filling: Animation | null = null;
  let stopped = false;
  const showTimer = window.setTimeout(() => {
    show();
    if (!reduce) filling = fill(beer);
  }, 300);
  const slowTimer = window.setTimeout(() => (slow.hidden = false), 1000);
  return async (full) => {
    if (stopped) return;
    stopped = true;
    clearTimeout(showTimer);
    clearTimeout(slowTimer);
    if (!filling) return; // answered within 300 ms, or reduced motion (still mug)
    if (full) await topUp(parts, filling);
    else filling.pause();
  };
}
