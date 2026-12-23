// Reads the latest posts of the club's Instagram account (fbk_loka) and prints them. It writes nothing: the first,
// read-only step of the Instagram import (docs/07-instagram-api.md). What is saved, and where, is decided with the club.
// Runs in the GitHub Action instagram-test.yml, which has the two secrets (SPEC.md §6):
//   IG_ACCESS_TOKEN  token of the system user "spletna-stran", permission instagram_basic only
//   IG_USER_ID       ID of the Instagram account
// The token goes in a header, never in a URL, and is never printed: the repository and its logs are public.
const API = "https://graph.facebook.com/v27.0";
const POSTS = 40;

interface Post {
  id: string;
  alt_text?: string;
  media_product_type?: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  permalink: string;
  timestamp: string;
  media_url?: string;
  thumbnail_url?: string;
  children?: { data: { media_type: string; media_url?: string }[] };
}

const token = process.env.IG_ACCESS_TOKEN?.trim();
const account = process.env.IG_USER_ID?.trim();
if (!token || !account) {
  console.error("IG_ACCESS_TOKEN or IG_USER_ID is missing.");
  process.exit(1);
}

/** One read from the Graph API. On an error only Meta's code and message are shown. */
async function read<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const response = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json()) as T & { error?: { code: number; message: string } };
  if (!response.ok || body.error) throw new Error(`HTTP ${response.status}, code ${body.error?.code}: ${body.error?.message}`);
  return body;
}

// What the token may do. Only for information, so a refusal here does not stop the run.
try {
  const { data } = await read<{ data: { permission: string; status: string }[] }>("me/permissions");
  console.log(`Permissions: ${data.map((p) => `${p.permission} (${p.status})`).join(", ")}`);
} catch (error) {
  console.log(`Permissions: not readable (${(error as Error).message})`);
}

try {
  const profile = await read<{ username: string; media_count: number }>(account, { fields: "username,media_count" });
  console.log(`Account: ${profile.username}, ${profile.media_count} posts`);

  const { data: posts } = await read<{ data: Post[] }>(`${account}/media`, {
    fields: "id,caption,alt_text,media_type,media_product_type,permalink,timestamp,media_url,thumbnail_url,children{media_type,media_url}",
    limit: String(POSTS),
  });
  console.log(`Read: ${posts.length} posts`);
  for (const post of posts) {
    const text = JSON.stringify(post.caption ?? "");
    const picture = post.media_type === "VIDEO" ? post.thumbnail_url : post.media_url;
    const parts = post.children ? ` ×${post.children.data.length}` : "";
    console.log(`${post.timestamp.slice(0, 10)} | ${post.media_type}${parts} | ${post.media_product_type} | alt: ${post.alt_text ? "yes" : "no"} | picture: ${picture ? "yes" : "NO"} | ${text} | ${post.permalink}`);
  }

  // One picture is really downloaded (and thrown away), because a link alone does not prove that it works.
  const first = posts.map((p) => (p.media_type === "VIDEO" ? p.thumbnail_url : p.media_url)).find(Boolean);
  if (first) {
    const image = await fetch(first, { signal: AbortSignal.timeout(20_000) });
    const size = (await image.arrayBuffer()).byteLength;
    console.log(`Picture test: HTTP ${image.status}, ${image.headers.get("content-type")}, ${Math.round(size / 1024)} KB`);
  }
} catch (error) {
  console.error(`Instagram read failed: ${(error as Error).message}`);
  process.exit(1);
}

export {}; // makes this file a module, so TypeScript allows the top-level await
