// Copies new posts of the club's Instagram account (fbk_loka) into src/content/novice, with their pictures (SPEC.md §6).
// .github/workflows/fetch-ff.yml runs it after the Sunday fetch and commits the news with the results: one deploy.
//   npm run fetch:ig                       posts of the last 14 days (a Sunday that GitHub dropped is caught up)
//   npm run fetch:ig -- --dry-run          only prints what it would do
//   IG_SINCE=2026-11-20 npm run fetch:ig   older posts too, from this day on (the last 40 posts at most)
// Every post is taken except one with the tag #samoig. How the caption becomes a title and a text: src/lib/instagram.ts.
// A post is copied once: its id stays in the news file (igId), so an edited news post is never overwritten. A deleted
// one comes back within 14 days; to hide a post, tick "Osnutek" instead.
// Secrets (GitHub, never in the repo): IG_ACCESS_TOKEN (permission instagram_basic only) and IG_USER_ID. The token goes in
// a header, never in a URL, and is never printed: the repository and its logs are public. Setup: docs/07-instagram-api.md.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { isoDay } from "../src/lib/format.ts";
import { newsSlug, pictures, skipReason, toNews, type IgPost } from "../src/lib/instagram.ts";

const API = "https://graph.facebook.com/v27.0";
const POSTS = 40;
const DAYS = 14;
const MAX_IMAGE_BYTES = 10_000_000;
const MAX_WIDTH = 1600; // the site shows 1440 px at most; a phone photo has 4000 px and 2 MB
const NEWS = new URL("../src/content/novice/", import.meta.url);
const EXTENSION: Record<string, string> = { jpeg: "jpg", png: "png", webp: "webp" };

const dryRun = process.argv.includes("--dry-run");
const since = process.env.IG_SINCE || isoDay(new Date(Date.now() - DAYS * 24 * 3_600_000).toISOString());
const token = process.env.IG_ACCESS_TOKEN?.trim();
const account = process.env.IG_USER_ID?.trim();
if (!token || !account) {
  console.error("IG_ACCESS_TOKEN or IG_USER_ID is missing.");
  process.exit(1);
}

/** The newest posts. On an error only Meta's code and message are shown. */
async function readPosts(): Promise<IgPost[]> {
  const params = new URLSearchParams({
    fields: "id,caption,alt_text,media_type,permalink,timestamp,media_url,thumbnail_url,children{media_type,media_url,alt_text}",
    limit: String(POSTS),
  });
  const response = await fetch(`${API}/${account}/media?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await response.json()) as { data?: IgPost[]; error?: { code: number; message: string } };
  if (!response.ok || !body.data) throw new Error(`HTTP ${response.status}, code ${body.error?.code}: ${body.error?.message}`);
  return body.data;
}

/** Downloads a picture and checks that it really is one: a broken file would stop the build of the whole site. */
async function download(url: string): Promise<{ bytes: Buffer; extension: string; poster: boolean }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`picture: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("picture: larger than 10 MB");
  const { format, width, height } = await sharp(bytes).metadata();
  const extension = EXTENSION[format ?? ""];
  if (!extension) throw new Error(`picture: format ${format}`);
  // The club's posters are at most 4:5 and dark at the bottom, behind the text. A wrong guess only moves the crop on the
  // lists, the editor can change it ("Slika je plakat").
  const strip = Math.floor(height / 10);
  const bottom = await sharp(bytes).extract({ left: 0, top: height - strip, width, height: strip }).toBuffer();
  const { channels } = await sharp(bottom).greyscale().stats(); // also reads the whole file
  const poster = height / width >= 1 && height / width < 1.3 && (channels[0]?.mean ?? 255) < 40;
  if (width <= MAX_WIDTH) return { bytes, extension, poster };
  return { bytes: await sharp(bytes).rotate().resize({ width: MAX_WIDTH }).toBuffer(), extension, poster };
}

/** One post as a news file. The pictures are saved first, so a news file never points to a missing one. */
async function save(post: IgPost, day: string): Promise<void> {
  const news = toNews(post.caption ?? "");
  const slug = newsSlug(day, news.naslov);
  const file = existsSync(new URL(`${slug}.md`, NEWS)) ? `${slug}-${post.id.slice(-4)}` : slug;
  if (dryRun) return console.log(`NEW   ${file}.md: ${news.naslov}`);

  const images = [];
  for (const [i, { url, alt }] of pictures(post).entries()) {
    const { bytes, extension, poster } = await download(url);
    const src = `./img/${file}${i ? `-${i + 1}` : ""}.${extension}`;
    // Nobody has described the picture, so the text says only where it is from; the editor can write a better one.
    images.push({ src, bytes, poster, alt: alt?.trim() || `${i ? `Slika ${i + 1}` : "Slika"} iz objave na Instagramu: ${news.naslov}` });
  }
  for (const { src, bytes } of images) writeFileSync(new URL(src, NEWS), bytes);

  const text = JSON.stringify; // a JSON string is also a YAML string
  const [cover, ...gallery] = images as [(typeof images)[number], ...typeof images];
  const lines = [
    "---",
    `naslov: ${text(news.naslov)}`,
    `datum: ${day}`,
    `povzetek: ${text(news.povzetek)}`,
    `naslovnaSlika: ${cover.src}`,
    `slikaAlt: ${text(cover.alt)}`,
    ...(news.selekcija ? [`selekcija: ${news.selekcija}`] : []),
    ...(cover.poster ? ["plakat: true"] : []),
    "vir: instagram",
    `instagram: ${text(post.permalink)}`,
    `igId: ${text(post.id)}`,
    ...(news.kratkotrajna ? [`veljaDo: ${day} # a preview or a reminder: never the large post`] : []),
    ...(post.media_type === "VIDEO" ? ["video: true"] : []),
    ...(gallery.length ? ["galerija:", ...gallery.flatMap(({ src, alt }) => [`  - src: ${src}`, `    alt: ${text(alt)}`])] : []),
    "---",
    news.besedilo,
    "",
  ];
  writeFileSync(new URL(`${file}.md`, NEWS), lines.join("\n"));
  console.log(`OK    src/content/novice/${file}.md: ${images.length} pictures`);
}

const known = new Set(
  readdirSync(NEWS)
    .filter((name) => name.endsWith(".md"))
    .flatMap((name) => readFileSync(new URL(name, NEWS), "utf8").match(/^(?:igId|instagram): .*$/gm) ?? [])
    .map((line) => line.replace(/^\w+: /, "").replace(/^["']|["']$/g, "")),
);

let failed = false;
try {
  for (const post of await readPosts()) {
    const day = isoDay(post.timestamp);
    if (day < since) continue;
    const reason = known.has(post.id) || known.has(post.permalink) ? "že med novicami" : skipReason(post);
    if (reason) {
      console.log(`Skip  ${day} ${post.permalink}: ${reason}`);
      continue;
    }
    // One bad post does not stop the others; the run still ends as failed, so it is noticed.
    await save(post, day).catch((error: Error) => {
      failed = true;
      console.log(`::warning::Instagram post ${post.permalink} not copied: ${error.message}`);
    });
  }
} catch (error) {
  failed = true;
  console.log(`::warning::Instagram not read: ${(error as Error).message}`);
}
if (failed) process.exit(1);
