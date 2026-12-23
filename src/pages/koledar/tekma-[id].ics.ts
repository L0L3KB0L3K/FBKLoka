// /koledar/tekma-[id].ics: one match for the button "Dodajte v koledar" on the home page. A plain file, not webcal: a
// phone without a calendar app for webcal: (Android) opens it too, and the visitor gets this match, not a subscription
// to the whole team. The subscription stays on the team page (/koledar/[slug].ics).
import type { APIRoute, GetStaticPaths } from "astro";
import meta from "../../data/ff/meta.json";
import { toIcs } from "../../lib/ics.ts";
import { boardGames } from "../../lib/match-data.ts";
import type { Match } from "../../lib/types.ts";

export const getStaticPaths = (() =>
  boardGames.map((match) => ({ params: { id: String(match.id) }, props: { match } }))) satisfies GetStaticPaths;

export const GET = (({ props }) =>
  new Response(toIcs([props.match], { name: "FBK Loka", stamp: meta.fetchedAt }), {
    headers: { "Content-Type": "text/calendar; charset=utf-8" },
  })) satisfies APIRoute<{ match: Match }>;
