import { readFileSync } from "node:fs";
// Tests for Instagram posts as news (SPEC.md §6). Captions are from the club's account, shortened.
import assert from "node:assert/strict";
import { test } from "node:test";
import { newsSlug, pictures, skipReason, toNews, type IgPost } from "../src/lib/instagram.ts";

const post = (caption: string, more: Partial<IgPost> = {}): IgPost => ({
  id: "1",
  media_type: "IMAGE",
  media_url: "https://cdn.example/a.jpg",
  permalink: "https://www.instagram.com/p/x/",
  timestamp: "2026-11-23T10:00:00+0000",
  caption,
  ...more,
});

const WIN =
  "ZMAGA! 💛🖤\nKAC Floorball 6:7 FBK Loka po podaljšku (4:2, 2:1, 0:3, 0:1)\nPo dveh tretjinah smo zaostajali 3:6.\nIgralec tekme: Tommi Lehto\n#fbkloka #floorball";

test("every post goes into the news, all teams; only #samoig stays on Instagram", () => {
  for (const caption of [WIN, "Turnir selekcije U15\nObe tekmi sta bili napeti.", "DAN ZA TEKMO\nDanes ob 18.00.", "Dohodnina\nŠe 10 dni.", "💛🖤", undefined]) {
    assert.equal(skipReason(post("", { caption })), null);
  }
  assert.equal(skipReason(post("Priprave\nBilo je dobro. #SamoIG")), "oznaka #samoig");
  assert.equal(skipReason(post(WIN, { media_url: undefined })), "brez slike");
});

test("previews and tax reminders are short-lived, a report with an invitation is not", () => {
  const short = (caption: string) => toNews(caption).kratkotrajna;
  assert.equal(short("DAN ZA TEKMO 🟡⚫\nDanes ob 18.00 gostujemo pri KAC Floorball.\n#fbkloka"), true);
  assert.equal(short("Floorball se vrača.\nVabljeni na prvo domačo tekmo ob 17:00."), true);
  assert.equal(short("Zadnji opomnik\nDo četrtka lahko 1 % dohodnine nameniš klubu."), true);
  assert.equal(short("PRVI NA LESTVICI\nGoli 98:45 in 30 točk. Vabljeni na naslednjo tekmo."), false);
});

test("team: named once in the first two lines", () => {
  const team = (caption: string) => toNews(caption).selekcija;
  assert.equal(team("Prvi turnir U-17 v Poljanah\nBilo je dobro."), "u17");
  assert.equal(team("Turnir U13 in U17\nDve ekipi."), undefined);
  assert.equal(team("Švigalice zmagale\nBilo je dobro."), "svigalice");
  assert.equal(team("Prague games\nNaši fantje U16 so igrali dobro."), undefined);
  assert.equal(team("Polfinale v Dobrovi\nČlani so zmagali.\nTudi U15 je zmagala."), undefined);
});

test("account names never reach the site (many players are minors)", () => {
  const news = toNews(
    "U19 reprezentanca v Estoniji\nIgrali so dobro. Ponosni smo, da so igrali ana27.ab , _novak2_ in miha.n9 . Zmaga!\nPohvale našemu golmanu janez_ , ki je bil najboljši.\nVeč na fbkloka.si.",
  );
  assert.equal(news.besedilo, "Igrali so dobro. Zmaga!\n\nPohvale našemu golmanu, ki je bil najboljši.\n\nVeč na fbkloka.si.");
});

test("a long first line: its beginning is the title, the whole line stays in the text", () => {
  const news = toNews("🏒 Prva tekma selekcije U19 je danes potekala v Beljaku, kjer smo spremljali zelo napet obračun do zadnje minute!\nČestitke.");
  assert.equal(news.naslov, "Prva tekma selekcije U19 je danes potekala v Beljaku");
  assert.ok(news.besedilo.startsWith("Prva tekma selekcije U19 je danes potekala v Beljaku, kjer smo"));
  assert.equal(toNews("Vikend paket⚡️….. Za vikend se floorball spet vrača na Poden po enem tednu premora.").naslov, "Vikend paket");
  assert.equal(toNews("Danes je v Poljanah nad Škofjo Loko potekal turnir v floorballu in videli smo veliko borbenosti").naslov, "Danes je v Poljanah nad Škofjo Loko potekal turnir v floorballu");
});

test("a caption without words or with one line only", () => {
  assert.equal(toNews("💛🖤 #fbkloka").naslov, "Utrinek z Instagrama");
  assert.deepEqual(toNews("Floorball priprave 2026!☀️"), { naslov: "Floorball priprave 2026!", povzetek: "Floorball priprave 2026!", besedilo: "", kratkotrajna: false });
});

test("a match: the result is the title, the team is Člani, the periods go to the end", () => {
  assert.deepEqual(toNews(WIN), {
    naslov: "KAC Floorball 6:7 FBK Loka po podaljšku",
    povzetek: "Po dveh tretjinah smo zaostajali 3:6.",
    besedilo: "Po dveh tretjinah smo zaostajali 3:6.\n\nIgralec tekme: Tommi Lehto\n\nPo tretjinah in podaljšku: 4:2, 2:1, 0:3, 0:1.",
    selekcija: "clani",
    kratkotrajna: false,
  });
  assert.equal(toNews("REZULTAT NEDELJA\nZMAGA!\nFBK Loka 8:0 Phoenix Fireball (3:0, 1:0, 4:0)\nStrelci: Blaž Tomc 3").naslov, "FBK Loka 8:0 Phoenix Fireball");
});

test("title in capitals: normal letters, names keep theirs, no emoji", () => {
  assert.equal(toNews("HVALA, TOMMI 💛🖤\n\nTommi, hvala, da si prišel k nam. Vedno si dobrodošel pri nas v Loki.").naslov, "Hvala, Tommi");
  assert.equal(toNews("🇸🇮 8. MESTO NA SVETU 🟡⚫\n\nSlovenija je med osmimi najboljšimi reprezentancami na svetu, prvič v zgodovini.").naslov, "8. mesto na svetu");
  assert.equal(toNews("ZADNJI VIKEND\nDve tekmi, dve zmagi, goli 20:5. 💪\nSobota: FBK Loka 12:5 IBK\nNedelja: FBK Loka 8:0 PHX").naslov, "Zadnji vikend: dve tekmi, dve zmagi, goli 20:5");
  assert.equal(toNews("ČESTITKE!\nBlaž Tomc je igralec meseca.\nZa ekipo.").naslov, "Čestitke: Blaž Tomc je igralec meseca");
});

test("text: tags and mentions are gone, Markdown and HTML have no effect, links work, lists stay lists", () => {
  const news = toNews("Naslov objave za preizkus\nBesedilo <script> *zvezdica* [oklepaj].\n- prva\n- druga\nhttps://a.si/x_y\nsportskofjaloka\n#fbkloka #loka");
  assert.equal(news.besedilo, "Besedilo \\<script\\> \\*zvezdica\\* \\[oklepaj\\].\n\n- prva\n- druga\n\n<https://a.si/x_y>");
});

test("a date or a lone number at the start of a line is text, not a numbered list; no colon at the end of a title", () => {
  const item = toNews("2026 v Loki\nLeto, ki ga ne pozabimo:\n18. 10. smo praznovali\n19. 10. smo počivali\n8. mesto na svetu\nKako?\n1. Odpri\n2. Oddaj");
  assert.equal(item.naslov, "2026 v Loki: Leto, ki ga ne pozabimo");
  assert.equal(item.besedilo, "18\\. 10. smo praznovali\n\n19\\. 10. smo počivali\n\n8\\. mesto na svetu\n\nKako?\n\n1. Odpri\n2. Oddaj");
});

test("summary is cut at a sentence or a word", () => {
  const long = toNews(`Naslov objave za preizkus\n${"Beseda ".repeat(40)}`).povzetek;
  assert.ok(long.length <= 172 && long.endsWith("Beseda …"), long);
});

test("pictures: album in order without videos, a video gives its thumbnail", () => {
  const album = post("", { media_type: "CAROUSEL_ALBUM", children: { data: [{ media_type: "IMAGE", media_url: "1" }, { media_type: "VIDEO", media_url: "v" }, { media_type: "IMAGE", media_url: "2", alt_text: "Opis" }] } });
  assert.deepEqual(pictures(album).map((p) => p.url), ["1", "2"]);
  assert.equal(pictures(album)[1]?.alt, "Opis");
  assert.deepEqual(pictures(post("", { media_type: "VIDEO", media_url: "v", thumbnail_url: "t" })).map((p) => p.url), ["t"]);
});

test("file name", () => {
  assert.equal(newsSlug("2026-12-16", "8. mesto na svetu"), "2026-12-16-8-mesto-na-svetu");
  assert.equal(newsSlug("2026-11-23", "Žiga, Čedo & Đuro: zmaga!"), "2026-11-23-ziga-cedo-duro-zmaga");
});

test("the guide for the people who post (docs/08) shows the titles the site really makes", () => {
  const guide = readFileSync(new URL("../docs/08-objave-na-instagramu.md", import.meta.url), "utf8");
  const examples = [...guide.matchAll(/\(naslov na strani: »(.+?)«\)\n\n```text\n([\s\S]+?)\n```/g)];
  assert.equal(examples.length, 6);
  for (const [, title, caption] of examples) assert.equal(toNews(caption as string).naslov, title);
  assert.deepEqual(examples.map(([, , caption]) => toNews(caption as string).selekcija), ["clani", "u19", "u15", undefined, undefined, undefined]);
  assert.deepEqual(examples.map(([, , caption]) => toNews(caption as string).kratkotrajna), [false, false, false, true, false, false]);
});
