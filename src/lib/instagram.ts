// An Instagram post as a news post (SPEC.md §6). Pure functions, tested in tests/instagram.test.ts;
// scripts/fetch-ig.ts reads the posts and saves the files.

interface IgMedia {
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
  /** Markdown, one paragraph per line of the caption. Empty when the caption is only a title. */
  besedilo: string;
  /** Id of the team in src/content/selekcije, when the text names exactly one. */
  selekcija?: string;
  /** Match previews and reminders for the 1 % dohodnine: old news a day later, so never the large post. */
  kratkotrajna: boolean;
}

/** Every post of the club goes into the news, all teams (Maj, 23. 12. 2026). With this tag it stays on Instagram only. */
const ONLY_INSTAGRAM = /#samoig\b/i;
/** The senior team's posts have the club's tag. */
const CLUB_TAG = /#fbkloka\b/i;
const YOUTH = /\bU[\s-]?(9|1\d|2[01])\b/gi;
const YOUTH_TEAMS = ["u9", "u11", "u13", "u15", "u17", "u19"];
const TAX = /dohodnin/i;
const INVITATION = /dan za tekmo|vabljeni|\bobeta|pridi(te)? (navijat|in)|se vidimo|\bdanes (ob|nas|naš|gostujemo|igramo)/i;
/** A result (8:0, "4 : 2"), not a time after "ob" (ob 17:00). */
const RESULT = /(?<!\bob )\b\d{1,2} ?: ?\d{1,2}\b/i;
/** "KAC Floorball 6:7 FBK Loka po podaljšku (4:2, 2:1, 0:3, 0:1)" */
const RESULT_LINE = /^(\D+? \d{1,2} ?: ?\d{1,2} [^\d(:]+?)\s*(?:\(([\d:, ]+)\))?$/;
const TITLE_MAX = 70;

/** Why a post does not go into the news, or null when it does. */
export function skipReason(post: IgPost): string | null {
  if (ONLY_INSTAGRAM.test(post.caption ?? "")) return "oznaka #samoig";
  if (!pictures(post).length) return "brez slike";
  return null;
}

/**
 * The one team in the first two lines (further down is often another team's result): "U-17" -> u17. Undefined for two
 * teams, none, or a selection that is not a team (U16).
 */
function teamOf(caption: string): string | undefined {
  const youth = new Set([...caption.matchAll(YOUTH)].map((match) => `u${match[1]}`));
  if (/švigalic/i.test(caption)) youth.add("svigalice");
  const [team] = youth;
  return youth.size === 1 && team && [...YOUTH_TEAMS, "svigalice"].includes(team) ? team : undefined;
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
    .replace(/(…|\.{3,})[….]*/g, "…")
    .replace(/\s+/g, " ")
    .replace(/ (?=[)])/g, "")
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

/** An account name: "binelang_", "tilen27.tom". Instagram gives mentions without the @. Not a web address (fbkloka.si). */
const isAccount = (word: string) => /^@?[a-z0-9._]*[a-z][a-z0-9._]*$/.test(word) && (word.startsWith("@") || word.includes("_") || (/[a-z0-9]\.[a-z0-9]/.test(word) && !/\.(si|com|net|org|eu|at|sport)$/.test(word)));

/**
 * Account names are a contact, and many players are minors (CLAUDE.md), so none of them reaches the site. One in a sentence
 * is taken out ("golmanu binelang_ , ki je"); a sentence that lists more of them says nothing without them and is left out.
 */
function withoutAccounts(line: string): string {
  if (!line.split(/[\s,()]+/).some(isAccount)) return line;
  return line
    .split(/(?<=[.!?])\s+(?=\p{Lu})/u)
    .flatMap((sentence) => {
      const words = sentence.split(/\s+/);
      const accounts = words.filter((word) => isAccount(word.replace(/[,;:!?()]|\.+$/g, "")));
      if (accounts.length > 1) return [];
      return [words.filter((word) => !accounts.includes(word)).join(" ").replace(/ (?=[,.!?])/g, "")];
    })
    .join(" ");
}

/** Title, summary and text from a caption. A post without words still gets a title. */
export function toNews(caption: string): IgNews {
  const kratkotrajna = TAX.test(caption) || (INVITATION.test(caption) && !RESULT.test(caption));
  const lines = caption
    .split("\n")
    // A line with only an account name ("sportskofjaloka") is a mention, not text.
    .filter((line) => !/^\s*@?[a-z0-9._]+\s*$/.test(line))
    .map((line) => plain(withoutAccounts(line.replace(/#[\p{L}\d_]+/gu, "").trim())))
    .filter((line) => /[\p{L}\d]/u.test(line));
  const team = teamOf(lines.slice(0, 2).join(" "));

  const results = lines.filter((line) => RESULT_LINE.test(line) && /fbk loka/i.test(line));
  // One match: its result is the title ("ZMAGA!" and "REZULTAT NEDELJA" above it say less).
  if (results.length === 1) {
    const line = results[0] as string;
    const [, naslov, parts] = line.match(RESULT_LINE) as RegExpMatchArray;
    const at = lines.indexOf(line);
    const text = [...lines.slice(0, at).filter((other) => !isCaps(other)), ...lines.slice(at + 1)];
    const periods = parts?.split(",").length ?? 0;
    if (parts) text.push(`Po tretjinah${periods > 3 ? " in podaljšku" : ""}: ${parts}.`);
    return news(naslov as string, text, team ?? (CLUB_TAG.test(caption) ? "clani" : undefined), kratkotrajna);
  }

  const [first = "Utrinek z Instagrama", ...text] = lines;
  let naslov = isCaps(first) ? sentenceCase(first, text.filter((line) => !isCaps(line)).join(" ")) : first;
  // A long first line is a sentence, not a title: the title is its beginning, the whole line stays in the text.
  if (naslov.length > TITLE_MAX) {
    naslov = beginning(naslov);
    text.unshift(first);
  }
  naslov = naslov.replace(/ \| /g, " – ").replace(/[\s:.,…]+$/, "");
  // "Zadnji vikend" alone says too little, so a short second line joins it.
  const second = text[0] ?? "";
  if (naslov.length < 20 && second.length <= 50 && text.length > 1) {
    // A small letter after the colon, except for a name ("Blaž Tomc", "FBK Loka").
    const start = /^\p{Lu}\p{Ll}* (?!\p{Lu})/u.test(second) ? second.charAt(0).toLowerCase() : second.charAt(0);
    naslov = `${naslov.replace(/[!?]$/, "")}: ${start}${second.slice(1).replace(/[.:]$/, "")}`;
    text.shift();
  }
  return news(naslov, text, team, kratkotrajna);
}

/** The first sentence of a line or, when that is too long, the part before a comma or a whole word. */
function beginning(line: string): string {
  const sentence = line.split(/(?<=\p{L}{3}[.!?…]+)\s/u)[0] as string;
  if (sentence.length <= TITLE_MAX) return sentence;
  const part = sentence.slice(0, TITLE_MAX + 1);
  const comma = part.search(/(,| –)[^,–]*$/);
  return comma > 25 ? part.slice(0, comma) : part.slice(0, part.lastIndexOf(" ")).replace(/( \p{L}{1,2})+$/u, "");
}

function news(naslov: string, text: string[], selekcija: string | undefined, kratkotrajna: boolean): IgNews {
  // Neighbouring list items stay together, every other line is a paragraph. "18. 10. smo ..." and a lone "8. mesto" are not
  // items: their first dot is escaped, or Markdown makes a numbered list of them (30. 12. 2026).
  const numbered = (line = "") => /^\d+\. (?!\d+\.)/.test(line);
  const item = (i: number) => /^- /.test(text[i] ?? "") || (numbered(text[i]) && (numbered(text[i - 1]) || numbered(text[i + 1])));
  const besedilo = text
    .map((line, i) => {
      const markdown = item(i) ? escapeMarkdown(line) : escapeMarkdown(line).replace(/^(\d+)\. /, "$1\\. ");
      return (i === 0 ? "" : item(i) && item(i - 1) ? "\n" : "\n\n") + markdown;
    })
    .join("");
  return { naslov: shorten(naslov, 90), povzetek: shorten(text[0] ?? naslov, 170), besedilo, ...(selekcija && { selekcija }), kratkotrajna };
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
