// Things with a last day on a static site (23. 12. 2026): the notice strip and the large news post. A build after that day leaves
// them out, but without new match data there is no build for weeks, so the browser checks the day too.
// data-until="2026-12-31": removed after that day. <template data-after="2026-12-31">: its content takes that place then;
// a template is inert, so until then nothing in it loads and no other script finds it.
import { currentTime } from "./clock.ts";
import { isoDay } from "./format.ts";

const today = isoDay(currentTime().toISOString());

for (const element of document.querySelectorAll<HTMLElement>("[data-until]")) {
  if ((element.dataset.until as string) < today) element.remove();
}
for (const template of document.querySelectorAll<HTMLTemplateElement>("template[data-after]")) {
  if ((template.dataset.after as string) < today) template.replaceWith(template.content.cloneNode(true));
}
