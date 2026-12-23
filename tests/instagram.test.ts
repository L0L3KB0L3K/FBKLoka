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

test("which posts go into the news", () => {
  assert.equal(skipReason(post(WIN)), null);
  // The younger teams: no club tag, also when the text does not name the team.
  assert.equal(skipReason(post("DVE TEKMI, DVE ZMAGI ZA FBK LOKO!\n\nFBK LOKA 2:1 VSV\nNa prvi tekmi se je pokazal karakter.")), "brez #fbkloka");
  assert.equal(skipReason(post("Turnir selekcije U15\nObe tekmi sta bili napeti. #fbkloka")), "mlajša ekipa");
  assert.equal(skipReason(post("Priprave u-17\nBilo je dobro. #FBKLoka")), "mlajša ekipa");
  assert.equal(skipReason(post("Zadnji opomnik\nDo četrtka lahko 1 % dohodnine nameniš klubu. #FBKLoka")), "dohodnina (ima svojo novico)");
  assert.equal(skipReason(post("DAN ZA TEKMO 🟡⚫\nDanes ob 18.00 gostujemo pri KAC Floorball.\n#fbkloka")), "napoved tekme");
  assert.equal(skipReason(post("Floorball se vrača.\nVabljeni na prvo domačo tekmo ob 17:00.\n#fbkloka")), "napoved tekme");
  // An invitation at the end of a report does not hide the report.
  assert.equal(skipReason(post("PRVI NA LESTVICI\nGoli 98:45 in 30 točk. Vabljeni na naslednjo tekmo.\n#fbkloka")), null);
  assert.equal(skipReason(post(WIN, { media_url: undefined })), "brez slike");
  assert.equal(skipReason(post("💛🖤 #fbkloka")), "brez besedila");
  assert.equal(skipReason(post("", { caption: undefined })), "brez #fbkloka");
});

test("a match: the result is the title, the team is Člani, the periods go to the end", () => {
  assert.deepEqual(toNews(WIN), {
    naslov: "KAC Floorball 6:7 FBK Loka po podaljšku",
    povzetek: "Po dveh tretjinah smo zaostajali 3:6.",
    besedilo: "Po dveh tretjinah smo zaostajali 3:6.\n\nIgralec tekme: Tommi Lehto\n\nPo tretjinah in podaljšku: 4:2, 2:1, 0:3, 0:1.",
    selekcija: "clani",
  });
  assert.equal(toNews("REZULTAT NEDELJA\nZMAGA!\nFBK Loka 8:0 Phoenix Fireball (3:0, 1:0, 4:0)\nStrelci: Blaž Tomc 3")?.naslov, "FBK Loka 8:0 Phoenix Fireball");
});

test("title in capitals: normal letters, names keep theirs, no emoji", () => {
  assert.equal(toNews("HVALA, TOMMI 💛🖤\n\nTommi, hvala, da si prišel k nam. Vedno si dobrodošel pri nas v Loki.")?.naslov, "Hvala, Tommi");
  assert.equal(toNews("🇸🇮 8. MESTO NA SVETU 🟡⚫\n\nSlovenija je med osmimi najboljšimi reprezentancami na svetu, prvič v zgodovini.")?.naslov, "8. mesto na svetu");
  assert.equal(toNews("ZADNJI VIKEND\nDve tekmi, dve zmagi, goli 20:5. 💪\nSobota: FBK Loka 12:5 IBK\nNedelja: FBK Loka 8:0 PHX")?.naslov, "Zadnji vikend: dve tekmi, dve zmagi, goli 20:5");
});

test("text: tags and mentions are gone, Markdown and HTML have no effect, links work, lists stay lists", () => {
  const news = toNews("Naslov objave za preizkus\nBesedilo <script> *zvezdica* a_b.\n- prva\n- druga\nhttps://a.si/x_y\nsportskofjaloka\n#fbkloka #loka");
  assert.equal(news?.besedilo, "Besedilo \\<script\\> \\*zvezdica\\* a\\_b.\n\n- prva\n- druga\n\n<https://a.si/x_y>");
});

test("summary is cut at a sentence or a word", () => {
  const long = toNews(`Naslov objave za preizkus\n${"Beseda ".repeat(40)}`)?.povzetek ?? "";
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
