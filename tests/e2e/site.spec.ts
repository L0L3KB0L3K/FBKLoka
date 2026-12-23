// Pages from SPEC.md §13.5 plus /klub, /zgodovina, /zasebnost and the news pages:
// 1. axe finds no WCAG 2.2 A/AA violations,
// 2. no CSP violation: the site policy is the <meta> tag in the built page (src/config/csp.ts), plus the "/*" header,
// 3. mobile menu: Enter opens it, Escape closes it, focus returns to the button,
// 4. the team filter on /novice shows only that team and goes back to all,
// 5. the sponsor strip scrolls, the button stops it, and it stands still with "reduce motion" (WCAG 2.2.2),
// 6. on a phone the home page shows the club, "Vpis" and the date of the match at once, the match choice switches the
//    four matches in place, and league tables show the points,
// 7. the "Doma / V gosteh" filter on /tekme shows only matches of that venue,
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
  "/tekme/",
  "/treningi/",
  "/vpis/",
  "/kontakt/",
  "/klub/",
  "/zgodovina/",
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

test("news filter: ?s=u17 shows only U17 posts, Vse shows all again", async ({ page }) => {
  await page.goto("/novice/?s=u17");
  const cards = page.locator("[data-selekcija]");
  const total = await cards.count();
  const visible = page.locator("[data-selekcija]:visible");
  await expect(visible.first()).toBeVisible();
  for (const value of await visible.evaluateAll((items) => items.map((item) => item.getAttribute("data-selekcija")))) {
    expect(value).toBe("u17");
  }
  await expect(page.getByRole("link", { name: "U17", exact: true })).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Vse selekcije", exact: true }).click();
  await expect(visible).toHaveCount(total);
  expect(new URL(page.url()).search).toBe("");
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

test("matches filter: Doma shows only home matches, the URL keeps it", async ({ page }) => {
  await page.goto("/tekme/");
  const rows = page.locator("[data-kraj]");
  const total = await rows.count();
  await page.getByRole("link", { name: "Doma", exact: true }).click();
  await expect(page).toHaveURL(/kraj=doma/);
  const visible = page.locator("[data-kraj]:visible");
  for (const value of await visible.evaluateAll((items) => items.map((item) => item.getAttribute("data-kraj")))) {
    expect(value).toBe("doma");
  }
  await page.getByRole("link", { name: "Vse", exact: true }).click();
  await expect(visible).toHaveCount(total);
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
