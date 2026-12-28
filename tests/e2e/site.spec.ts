// Pages from SPEC.md §13.5 plus /klub, /zgodovina, /zasebnost and the news pages:
// 1. axe finds no WCAG 2.2 A/AA violations,
// 2. no CSP violation: the site policy is the <meta> tag in the built page (src/config/csp.ts), plus the "/*" header,
// 3. mobile menu: Enter opens it, Escape closes it, focus returns to the button,
// 4. the team filter on /novice shows only that team and goes back to all,
// 5. the sponsor strip scrolls, the button stops it, and it stands still with "reduce motion" (WCAG 2.2.2),
// 6. on a phone the home page shows the club, "Vpis" and the date of the match at once, the match choice switches the
//    four matches in place, and league tables show the points,
// 7. /tekme: upcoming or played, team and hall, a short list with a button for the rest, matches without a result yet;
//    a team page moves on to the next match by itself, tiles on /ekipe line up, /treningi marks today,
// 8. a match that ended gets a line "Odigrano" under the board with a link to the result (SPEC.md §20.4),
// 9. at 320 CSS px no page scrolls sideways (WCAG 1.4.10; the /treningi table did, audit 30. 10. 2026),
// 10. the yellow notice strip above the header links to the 1 % dohodnine news while it is active (src/lib/announcement.ts).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const PAGES = [
  "/",
  "/ekipe/",
  "/ekipe/clani/",
  "/ekipe/u13/", // no team photo
  "/ekipe/svigalice/", // no coach and no training times
  "/tekme/",
  "/treningi/",
  "/vpis/",
  "/kontakt/",
  "/klub/",
  "/zgodovina/",
  "/o-floorballu/",
  "/graficna-podoba/",
  "/zasebnost/",
  "/podpri-nas/",
  "/novice/",
  "/novice/2026-04-12-u17-drzavni-prvaki/",
];

// The header policy Netlify sends for "/*" (the first CSP in netlify.toml), read from there so the test cannot drift.
const policy = readFileSync(new URL("../../netlify.toml", import.meta.url), "utf8").match(
  /Content-Security-Policy = "([^"]+)"/,
)?.[1];

for (const path of PAGES) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const summary = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    expect(summary).toEqual([]);
  });

  test(`CSP: ${path}`, async ({ page }) => {
    expect(policy, "CSP not found in netlify.toml").toBeTruthy();
    await page.addInitScript(() => {
      (window as unknown as { cspViolations: string[] }).cspViolations = [];
      document.addEventListener("securitypolicyviolation", (event) => {
        (window as unknown as { cspViolations: string[] }).cspViolations.push(
          `${event.effectiveDirective} blocked ${event.blockedURI || "inline"}`,
        );
      });
    });
    await page.route("**/*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy as string } });
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const violations = await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations);
    expect(violations).toEqual([]);
  });

  test(`reflow at 320 px: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(scroll, "the page scrolls sideways").toBeLessThanOrEqual(client);
  });
}

test("mobile menu: Enter opens, Escape closes, focus returns to the button", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the menu button exists only on small screens");
  await page.goto("/");
  const button = page.getByRole("button", { name: "Meni" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Meni" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Meni" })).toBeHidden();
  await expect(button).toBeFocused();
});

test("news filter: ?s=u17 shows only news with U17, Vse shows all again", async ({ page }) => {
  await page.goto("/novice/");
  const visible = page.locator("[data-ekipe]:visible");
  await expect(visible.first()).toBeVisible();
  const total = await visible.count();
  await page.goto("/novice/?s=u17");
  await expect(visible.first()).toBeVisible();
  for (const value of await visible.evaluateAll((items) => items.map((item) => item.getAttribute("data-ekipe")))) {
    expect(value?.split(" ")).toContain("u17");
  }
  await expect(page.getByRole("link", { name: "U17", exact: true })).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Vse selekcije", exact: true }).click();
  await expect(visible).toHaveCount(total);
  expect(new URL(page.url()).search).toBe("");
});

test("news: four weekly summaries, the button shows the rest and moves the focus to the next one", async ({ page }) => {
  await page.goto("/novice/");
  const weeks = page.getByRole("region", { name: "Povzetki tedna" });
  const total = await weeks.locator("li").count();
  test.skip(total < 5, "fewer than five summaries");
  await expect(weeks.locator("li:visible")).toHaveCount(4);
  await weeks.getByRole("button", { name: "Pokažite vse povzetke" }).click();
  await expect(weeks.locator("li:visible")).toHaveCount(total);
  await expect(weeks.locator("li").nth(4).getByRole("link")).toBeFocused();
  await expect(weeks.getByRole("button")).toBeHidden();
  // The ring is drawn by ::after around the whole row.
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => getComputedStyle(document.activeElement as Element, "::after").outlineStyle)).toBe("solid");
});

test("news: twelve posts, the button shows the older ones and moves the focus to the next one", async ({ page }) => {
  await page.goto("/novice/");
  const rest = page.getByRole("region", { name: "Več novic" });
  const total = await rest.locator("li:not([hidden])").count();
  test.skip(total < 13, "fewer than thirteen posts");
  await expect(rest.locator("li:visible")).toHaveCount(12);
  await rest.getByRole("button", { name: "Pokažite starejše novice" }).click();
  await expect(rest.locator("li:visible")).toHaveCount(total);
  await expect(rest.locator("li:not([hidden])").nth(12).getByRole("link")).toBeFocused();
  await expect(rest.getByRole("button")).toBeHidden();
});

test("sponsors: the button stops the scrolling, reduced motion keeps them still", async ({ page }) => {
  await page.goto("/hvala/");
  const strip = page.locator("[data-sponsors]");
  await expect(strip).toHaveAttribute("data-marquee", "on");
  await page.getByRole("button", { name: "Ustavite pomikanje logotipov" }).click();
  await expect(strip).toHaveAttribute("data-marquee", "paused");
  await expect(page.getByRole("button", { name: "Nadaljujte pomikanje logotipov" })).toBeVisible();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(strip).not.toHaveAttribute("data-marquee");
  // Still, but in the same single row (Maj, 23. 12. 2026).
  const tops = await strip.locator("li:visible").evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top + item.clientHeight / 2)));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
  await expect(page.getByRole("button", { name: /pomikanje logotipov/ })).toBeHidden();
});

test("home: the club, the way to /vpis and the date of the match are on the first screen of a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await expect(page.locator("[data-board] img")).toHaveCount(1); // five photos at once made the page slow (23. 12. 2026)
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  // The header stays on screen, so the way in is one tap away on the whole page.
  await expect(page.getByRole("banner").getByRole("link", { name: "Vpis", exact: true })).toBeInViewport({ ratio: 1 });
  const date = page.locator("[data-ticket] [data-slide]:visible time");
  if ((await date.count()) > 0) await expect(date).toBeInViewport({ ratio: 1 });
});

test("home: the match choice shows at most four matches of that team, the first one on yellow", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("[data-next-matches]");
  test.skip((await section.count()) === 0, "no upcoming match in the data");
  const shown = section.locator("[data-start]:visible");
  await expect(shown.first()).toBeVisible();
  await section.getByRole("link", { name: "U17", exact: true }).click();
  await expect(section.getByRole("link", { name: "U17", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(section.locator("[aria-current]")).toHaveCount(1);
  expect(new URL(page.url()).pathname).toBe("/"); // switched in place, without leaving the page
  expect(await shown.count()).toBeLessThanOrEqual(4);
  for (const team of await shown.evaluateAll((items) => items.map((item) => item.getAttribute("data-selekcija")))) {
    expect(team).toBe("u17");
  }
  await expect(section.locator("[data-first]")).toHaveCount(1);
  await expect(shown.first()).toHaveAttribute("data-first", "");
});

test("home: after a full weekend without a deploy the list still shows four coming matches", async ({ page }) => {
  await page.goto("/");
  const first = await page.locator("[data-next-matches] [data-start]").first().getAttribute("data-start");
  test.skip(!first, "no upcoming match in the data");
  const later = Date.parse(first as string) + 3 * 24 * 60 * 60 * 1000;
  await page.clock.setFixedTime(new Date(later));
  await page.goto("/");
  const shown = page.locator("[data-next-matches] [data-start]:visible");
  await page.getByRole("navigation", { name: "Izberite tekme" }).getByRole("link", { name: "Vse", exact: true }).click();
  for (const start of await shown.evaluateAll((items) => items.map((item) => item.getAttribute("data-start") ?? ""))) {
    expect(Date.parse(start)).toBeGreaterThan(later - 3 * 60 * 60 * 1000);
  }
  await expect(shown).toHaveCount(4);
});

test("standings on a phone: the points column is visible without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/ekipe/clani/");
  await page.getByRole("tab", { name: "Lestvica" }).click(); // hidden until then: a hidden table has no width
  const tables = page.locator("table:has(.standings-row)");
  await expect(tables.first()).toBeVisible();
  for (const table of await tables.all()) {
    const { right, box } = await table.evaluate((el) => ({
      right: el.querySelector("tbody td:last-child")!.getBoundingClientRect().right,
      box: el.parentElement!.getBoundingClientRect().right,
    }));
    expect(right).toBeLessThanOrEqual(box);
  }
});

test("team page: next match on top, matches of all competitions in one list, one row of tabs", async ({ page }) => {
  await page.goto("/ekipe/clani/");
  await expect(page.locator("[data-tablist]")).toHaveCount(1);
  const list = page.locator("[data-upcoming] [data-start]");
  const next = page.locator("[data-next-match] [data-start]:visible");
  test.skip((await list.count()) < 2, "no upcoming matches in the data");
  const starts = await list.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.start ?? ""));
  await expect(next).toHaveCount(1);
  await expect(next).toHaveAttribute("data-start", starts[0]);
  await expect(page.locator("[data-day][data-first]")).toHaveCount(1);

  // Match day, then after the match: the next one takes its place.
  await page.clock.setFixedTime(new Date(Date.parse(starts[0]) + 30 * 60 * 1000));
  await page.reload();
  await expect(page.locator("[data-next-label]")).toHaveText("Danes igramo");
  await expect(list.first()).toContainText("V živo");
  await page.clock.setFixedTime(new Date(Date.parse(starts[0]) + 4 * 60 * 60 * 1000));
  await page.reload();
  await expect(next).toHaveAttribute("data-start", starts[1]);
  await expect(list.first()).toContainText("Rezultat");
});

test("trainings: only today is marked, and only when there is training", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-13T12:00:00+01:00")); // a Wednesday
  await page.goto("/treningi/");
  await expect(page.locator("[data-current]")).toHaveCount(1);
  await expect(page.locator("[data-current]")).toContainText(/Sreda\s*danes/i);
  await page.clock.setFixedTime(new Date("2027-01-17T12:00:00+01:00")); // a Sunday
  await page.reload();
  await expect(page.locator("[data-current]")).toHaveCount(0);
  await expect(page.locator("[data-today]:visible")).toHaveCount(0);
});

test("teams: every team is a tile with one link, a tile without a photo is as high as its neighbour", async ({ page }) => {
  await page.goto("/ekipe/");
  const tiles = page.locator(".team-card .tile");
  await expect(page.locator(".team-card a")).toHaveCount(await tiles.count());
  const boxes = await tiles.evaluateAll((all) => all.map((tile) => tile.getBoundingClientRect()).map(({ top, bottom }) => [top, bottom]));
  for (const [top, bottom] of boxes) {
    for (const [otherTop, otherBottom] of boxes) if (Math.abs(top - otherTop) < 2) expect(Math.abs(bottom - otherBottom)).toBeLessThan(3);
  }
});

test("matches: opens with the upcoming ones, Odigrane shows only results, the URL keeps the choice", async ({ page }) => {
  await page.goto("/tekme/");
  await expect(page.locator("[data-view=odigrane]")).toBeHidden();
  await expect(page.locator("[data-day][data-first]")).toHaveCount(1); // the nearest day is on yellow
  await page.getByRole("link", { name: "Odigrane", exact: true }).click();
  await expect(page).toHaveURL(/\?pogled=odigrane$/);
  await expect(page.locator("[data-view=prihodnje]")).toBeHidden();
  await expect(page.locator("[data-start]:visible").first()).toContainText(/\d+:\d+/);

  // The choice survives a reload and combines with a team and a place.
  await page.getByRole("link", { name: "Člani", exact: true }).click();
  await page.getByRole("link", { name: "Na Podnu", exact: true }).click();
  await page.reload();
  await expect(page).toHaveURL(/\?pogled=odigrane&s=clani&kraj=poden$/);
  const shown = page.locator("[data-start]:visible");
  expect(await shown.count()).toBeGreaterThan(0);
  for (const row of await shown.evaluateAll((rows) => rows.map((r) => [r.dataset.selekcija, r.dataset.kraj]))) {
    expect(row).toEqual(["clani", "poden"]);
  }
});

test("matches: a long list opens short, the button brings the rest and moves the focus there", async ({ page }) => {
  await page.goto("/tekme/");
  const rows = page.locator("[data-view=prihodnje] [data-start]");
  const more = page.getByRole("button", { name: /^Pokažite še \d+/ });
  test.skip((await more.count()) === 0, "a short list in the data");
  const before = await page.locator("[data-start]:visible").count();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(more).toBeHidden();
  await expect(page.locator("[data-start]:visible")).toHaveCount(await rows.count());
  expect(await page.evaluate(() => [...document.querySelectorAll("[data-start]")].findIndex((r) => r.contains(document.activeElement)))).toBe(before);
});

test("matches: a match that is over but has no result yet links to the result and gives up the yellow day", async ({ page }) => {
  await page.goto("/tekme/");
  const start = await page.locator("[data-view=prihodnje] [data-start]").first().getAttribute("data-start");
  test.skip(!start, "no upcoming match in the data");
  await page.clock.setFixedTime(new Date(Date.parse(start as string) - 60 * 60 * 1000));
  await page.goto("/tekme/");
  await expect(page.locator("[data-start]:visible").first()).toContainText("Danes");
  await page.clock.setFixedTime(new Date(Date.parse(start as string) + 30 * 60 * 1000));
  await page.goto("/tekme/");
  await expect(page.locator("[data-start]:visible").first()).toContainText("V živo");
  await page.clock.setFixedTime(new Date(Date.parse(start as string) + 40 * 60 * 60 * 1000));
  await page.goto("/tekme/");
  await expect(page.locator("[data-start]:visible").first()).toContainText("Rezultat");
  await expect(page.locator("[data-day]").first()).not.toHaveAttribute("data-first");
});

test("matches: a link to the results does not jump while loading, and works when the script fails", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    if (!PerformanceObserver.supportedEntryTypes.includes("layout-shift")) return; // Safari
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) (window as unknown as { shift: number }).shift += (entry as unknown as { value: number }).value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/tekme/?pogled=odigrane");
  await expect(page.locator("[data-start]:visible").first()).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1);

  await page.route("**/*.js", (route) => route.abort());
  await page.goto("/tekme/");
  await expect(page.locator("[data-start]").first()).toBeVisible();
});

test("matches: a choice without matches says so", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-23T12:00:00+01:00"));
  await page.goto("/tekme/?s=svigalice&kraj=poden");
  const shown = await page.locator("[data-start]:visible").count();
  const message = page.getByRole("status");
  if (shown === 0) await expect(message).toHaveText("Za to izbiro ni tekem.");
  else await expect(message).toHaveText(/^\d+ tek/);
});

test("played: after a match ends, a line under the board links to the result on FloorballFlash", async ({ page }) => {
  await page.goto("/");
  const start = await page.locator("[data-slide]").first().getAttribute("data-start");
  test.skip(!start, "no upcoming match in the data");
  const t = Date.parse(start as string);

  // During the match: no line.
  await page.clock.install({ time: new Date(t + 60 * 60 * 1000) });
  await page.goto("/");
  await expect(page.locator("[data-played]")).toBeHidden();

  // Four hours after the start: the line, with the teams and a link that opens in a new tab.
  await page.clock.setFixedTime(new Date(t + 4 * 60 * 60 * 1000));
  await page.goto("/");
  const played = page.locator("[data-played]");
  await expect(played).toBeVisible();
  await expect(played.locator("[data-played-teams]")).not.toBeEmpty();
  await expect(played.getByRole("link", { name: /Rezultat na FloorballFlash/ })).toHaveAttribute("target", "_blank");
});

test("notice strip: one link to the 1 % dohodnine news, above the header", async ({ page }) => {
  await page.goto("/");
  const strip = page.locator("[data-announcement]");
  test.skip((await strip.count()) === 0, "the notice is over (until in src/lib/announcement.ts)");
  await expect(strip.getByRole("link")).toHaveAttribute("href", "/novice/2026-11-19-dohodnina/");
  const [stripBox, headerBox] = await Promise.all([strip.boundingBox(), page.locator("header").first().boundingBox()]);
  expect(stripBox && headerBox && stripBox.y < headerBox.y).toBe(true);
});

test("the notice and its large news post go away after the last day without a new build", async ({ page }) => {
  await page.goto("/novice/");
  const until = await page.locator("[data-announcement]").getAttribute("data-until", { timeout: 1000 }).catch(() => null);
  test.skip(until === null, "the notice is over (until in src/lib/announcement.ts)");
  await page.clock.setFixedTime(new Date(Date.parse(`${until}T12:00:00Z`) + 24 * 60 * 60 * 1000));
  for (const path of ["/", "/novice/"]) {
    await page.goto(path);
    await expect(page.locator("[data-announcement]")).toHaveCount(0);
    await expect(page.locator("template[data-after]")).toHaveCount(0);
    const lead = page.locator("main article h2, main article h3").first();
    await expect(lead).toBeVisible();
    await expect(lead).not.toContainText("dohodnine");
  }
});

test("team pages: nobody's head is cut off, on any screen width", async ({ page }) => {
  for (const width of [360, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    for (const team of ["clani", "svigalice", "u19", "u17", "u15"]) {
      await page.goto(`/ekipe/${team}/`);
      // Part of the photo that is visible: heads start 12 % from the top, the lowest face ends at 85 %, people at the sides at 6 %.
      const shown = await page.locator("main img").first().evaluate((img: HTMLImageElement) => {
        const { width: w, height: h } = img.getBoundingClientRect();
        const [x, y] = getComputedStyle(img).objectPosition.split(" ").map((part) => parseFloat(part) / 100);
        const ratio = 3 / 2;
        const high = Math.min(1, ratio / (w / h));
        const wide = Math.min(1, w / h / ratio);
        return { top: (1 - high) * y, bottom: (1 - high) * y + high, left: (1 - wide) * x };
      });
      expect(shown.top, `${team} ${width}`).toBeLessThanOrEqual(0.12);
      expect(shown.bottom, `${team} ${width}`).toBeGreaterThanOrEqual(0.84);
      expect(shown.left, `${team} ${width}`).toBeLessThanOrEqual(0.06);
    }
  }
});

test("buttons are round, on every kind of page (club, 23. 12. 2026)", async ({ page }) => {
  for (const path of ["/", "/vpis/", "/podpri-nas/", "/ekipe/clani/"]) {
    await page.goto(path);
    const radii = await page.locator(".btn").evaluateAll((all) => all.map((el) => parseFloat(getComputedStyle(el).borderRadius)));
    expect(radii.length, path).toBeGreaterThan(0);
    expect(Math.min(...radii), path).toBeGreaterThanOrEqual(24);
  }
});

test("Igralec tedna (MVP): the name in the heading, one line per match and the season total", async ({ page }) => {
  await page.goto("/");
  const card = page.locator("section[aria-labelledby=igralec-tedna]");
  test.skip((await card.count()) === 0, "no MVP in src/data/ff/mvp.json");
  // The crown is hidden from screen readers, so the heading's name is the label and the player's name.
  await expect(card.getByRole("heading", { name: /^Igralec tedna \S+/ })).toBeVisible();
  await expect(card.getByText(/^Tekma proti /).first()).toBeVisible();
  // Any team since 26. 10. 2026 (e.g. "Skupaj v sezoni DP U17 A:"), not only IFL.
  await expect(card.getByText(/^Skupaj v sezoni .+:/)).toBeVisible();
  const photo = card.locator("img");
  if ((await photo.count()) > 0) await expect(photo).toHaveAttribute("alt", /\S/);
});
