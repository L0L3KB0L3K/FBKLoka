// News order and the home page rule (SPEC.md §7.1, §7.8). Pure functions, tested in tests/news.test.ts.

interface Dated {
  id: string;
  data: { datum: Date };
}

/** Posts that are not drafts (osnutek: true in Decap); only these are on the site. */
export function published<T extends { data: { osnutek?: boolean } }>(posts: readonly T[]): T[] {
  return posts.filter((post) => !post.data.osnutek);
}

/** The home page has news only from this many posts on (SPEC.md §7.1). */
export const HOME_NEWS_MIN = 3;
/** Posts in the list next to the large one. */
export const HOME_NEWS_LIST = 4;

/** Newest first. Same day: by id (file name), so the order does not change between builds. */
export function newestFirst<T extends Dated>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
}

interface Post extends Dated {
  data: { datum: Date; vir?: string };
}

/**
 * Home page: one large post and a short list (23. 12. 2026). The large one is the newest post written by a person: the
 * weekly summaries all have the same cover (the logo). Of the summaries only the newest is listed, so four
 * "Povzetek tedna" in a row do not push out the real news. Null while there are fewer than 3 posts.
 */
export function homeNews<T extends Post>(posts: readonly T[]): { lead: T; list: T[] } | null {
  if (posts.length < HOME_NEWS_MIN) return null;
  const sorted = newestFirst(posts);
  const isSummary = (post: T) => post.data.vir === "samodejno";
  const lead = sorted.find((post) => !isSummary(post)) ?? (sorted[0] as T);
  const summary = sorted.find(isSummary);
  const list = sorted.filter((post) => post !== lead && (!isSummary(post) || post === summary)).slice(0, HOME_NEWS_LIST);
  return { lead, list };
}

/**
 * /novice: the newest post written by a person is large, the other written posts are tiles and the weekly summaries have
 * their own list. They all have the same cover (the logo), so between the photos they hid the real news (23. 12. 2026).
 */
export function splitNews<T extends Post>(posts: readonly T[]): { lead?: T; written: T[]; summaries: T[] } {
  const sorted = newestFirst(posts);
  const [lead, ...written] = sorted.filter((post) => post.data.vir !== "samodejno");
  return { lead, written, summaries: sorted.filter((post) => post.data.vir === "samodejno") };
}

/**
 * Ids of the teams in a weekly summary, in the order of the text. In the fixed template (src/lib/week.ts) every team has a
 * paragraph that starts with its name: "Člani so …", "Ekipa U17 je …". The next week's matches come after a heading and
 * do not count.
 */
export function summaryTeams(body: string, teams: readonly { id: string; ime: string }[]): string[] {
  const played = body.split(/^## /m)[0] as string;
  return played.split(/\n{2,}/).flatMap((paragraph) => {
    const text = paragraph.trim();
    const team = teams.find(({ ime }) => text.startsWith(`${ime} `) || text.startsWith(`Ekipa ${ime} `));
    return team ? [team.id] : [];
  });
}
