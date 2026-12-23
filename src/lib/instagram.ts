// An Instagram post as a news post (SPEC.md §6). Pure functions, tested in tests/instagram.test.ts;
// scripts/fetch-ig.ts reads the posts and saves the files.

export interface IgMedia {
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  alt_text?: string;
}

export interface IgPost extends IgMedia {
  id: string;
  caption?: string;
  permalink: string;
  timestamp: string;
  children?: { data: IgMedia[] };
}

export interface IgNews {
  naslov: string;
  povzetek: string;
  /** Markdown, one paragraph per line of the caption. */
  besedilo: string;
  selekcija?: "clani";
}

/** The club's own tag. The posts of the senior team always have it, the posts of the younger teams do not. */
const CLUB_TAG = /#fbkloka\b/i;
/** U9 to U21, also "U-17" and "u 19". */
const YOUTH = /\bU[\s-]?(9|1\d|2[01])\b/i;
const TAX = /dohodnin/i;
const INVITATION = /dan za tekmo|vabljeni|pridi(te)? (navijat|in)|se vidimo|\bdanes (ob|nas|gostujemo|igramo)/i;
/** A result (8:0, "4 : 2"), not a time after "ob" (ob 17:00). */
const RESULT = /(?<!\bob )\b\d{1,2} ?: ?\d{1,2}\b/i;
/** "KAC Floorball 6:7 FBK Loka po podaljšku (4:2, 2:1, 0:3, 0:1)" */
const RESULT_LINE = /^(\D+? \d{1,2} ?: ?\d{1,2} [^\d(:]+?)\s*(?:\(([\d:, ]+)\))?$/;

/**
 * Why a post does not go into the news, or null when it does. Only posts with the club tag are taken: photos of children
 * need the parents' consent for the site, and many posts of the younger teams never name the team.
 */
export function skipReason(post: IgPost): string | null {
  const text = post.caption ?? "";
  if (!CLUB_TAG.test(text)) return "brez #fbkloka";
  if (YOUTH.test(text)) return "mlajša ekipa";
  if (TAX.test(text)) return "dohodnina (ima svojo novico)";
  if (INVITATION.test(text) && !RESULT.test(text)) return "napoved tekme";
  if (!pictures(post).length) return "brez slike";
  if (!toNews(text)) return "brez besedila";
  return null;
}

/** The pictures of a post, the cover first. A video inside an album is left out, a video alone gives its thumbnail. */
export function pictures(post: IgPost): { url: string; alt?: string }[] {
  const all: IgMedia[] = post.children?.data.length ? post.children.data : [post];
  return all.flatMap((media) => {
    const url = media.media_type === "VIDEO" ? (post.children ? undefined : media.thumbnail_url) : media.media_url;
    return url ? [{ url, alt: media.alt_text }] : [];
  });
}

/** Without emoji (on every device different, read aloud by screen readers) and double spaces. */
function plain(line: string): string {
  return line
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

const isCaps = (line: string) => /\p{Lu}{2}/u.test(line) && !/\p{Ll}/u.test(line);

/** "HVALA, TOMMI" -> "Hvala, Tommi": a word keeps the capitals that it has in the rest of the text (names, KAC). */
function sentenceCase(line: string, rest: string): string {
  const words = new Set(rest.match(/[\p{L}\d]+/gu) ?? []);
  const lower = line.replace(/[\p{L}\d]+/gu, (word) => {
    const small = word.toLowerCase();
    if (words.has(small)) return small;
    return [...words].find((other) => other.toLowerCase() === small) ?? small;
  });
  return lower.replace(/fbk lok/gi, "FBK Lok").replace(/^\P{L}*\p{L}/u, (start) => (/\d/.test(start) ? start : start.toUpperCase()));
}

/** Text of a caption as Markdown: signs with a meaning are escaped, links stay as they are. */
function escapeMarkdown(line: string): string {
  return line
    .split(/(https?:\/\/\S+)/)
    .map((part, i) => (i % 2 ? `<${part}>` : part.replace(/[\\`*_[\]<>#|~]/g, "\\$&")))
    .join("");
}

/** At most `max` characters, cut after a sentence or a word. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const part = text.slice(0, max);
  const sentence = part.search(/[.!?](?=\s[^.!?]*$)/);
  return sentence > max / 2 ? part.slice(0, sentence + 1) : `${part.slice(0, part.lastIndexOf(" ")).replace(/[\s,;:–-]+$/, "")} …`;
}

/** Title, summary and text from a caption. Null when nothing is left to read. */
export function toNews(caption: string): IgNews | null {
  const lines = caption
    .split("\n")
    .map((line) => plain(line.replace(/#[\p{L}\d_]+/gu, "")))
    // A line with only an account name ("sportskofjaloka") is a mention, not text.
    .filter((line) => line && !/^@?[a-z0-9._]+$/.test(line) && /[\p{L}\d]/u.test(line));

  const results = lines.filter((line) => RESULT_LINE.test(line) && line.includes("FBK Loka"));
  // One match: its result is the title ("ZMAGA!" and "REZULTAT NEDELJA" above it say less).
  if (results.length === 1) {
    const line = results[0] as string;
    const [, naslov, parts] = line.match(RESULT_LINE) as RegExpMatchArray;
    const at = lines.indexOf(line);
    const text = [...lines.slice(0, at).filter((other) => !isCaps(other)), ...lines.slice(at + 1)];
    if (!text.length) return null;
    const periods = parts?.split(",").length ?? 0;
    if (parts) text.push(`Po tretjinah${periods > 3 ? " in podaljšku" : ""}: ${parts}.`);
    return { ...news(naslov as string, text), selekcija: "clani" };
  }

  const [first, ...text] = lines;
  if (!first || !text.length) return null;
  let naslov = (isCaps(first) ? sentenceCase(first, text.filter((line) => !isCaps(line)).join(" ")) : first).replace(/[\s:.]+$/, "");
  // "Zadnji vikend" alone says too little, so a short second line joins it.
  const second = text[0] as string;
  if (naslov.length < 20 && second.length <= 50 && text.length > 1) {
    naslov = `${naslov.replace(/[!?]$/, "")}: ${second.charAt(0).toLowerCase()}${second.slice(1).replace(/\.$/, "")}`;
    text.shift();
  }
  return news(naslov, text);
}

function news(naslov: string, text: string[]): IgNews {
  // Neighbouring list items stay together, every other line is a paragraph.
  const item = (line?: string) => line !== undefined && /^(-|\d+\.) /.test(line);
  const besedilo = text.map((line, i) => (i === 0 ? "" : item(line) && item(text[i - 1]) ? "\n" : "\n\n") + escapeMarkdown(line)).join("");
  return { naslov: shorten(naslov, 90), povzetek: shorten(text[0] as string, 170), besedilo };
}

/** "8. mesto na svetu" on 16. 12. 2026 -> "2026-12-16-8-mesto-na-svetu" */
export function newsSlug(day: string, naslov: string): string {
  const words = naslov
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return [day, ...words.slice(0, 8)].join("-");
}
