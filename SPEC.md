# FBK Loka – spletna stran: build spec v4

Dokument je navodilo za Claude Code. Iz njega mora biti mogoče zgraditi stran brez dodatnih vprašanj.
Kjer podatek manjka, je označen s `TODO:` in ima določeno začasno vrednost.

Jezik strani: slovenščina. Koda, imena datotek in komentarji v kodi: angleščina.

**Spremembe v2:** popravljena logika "Danes igramo" (brskalnik, ne build), preusmeritve in bash v Actionu;
dodani testi, članarina in pogosta vprašanja na `/vpis`, klubski računi; odstranjeni rezultat v živo,
samodejni uvoz IG novic, `EmptyGuard` in dodatni filtri; določeno gibanje; dodana začetna vsebina iz Instagrama (poglavje 18).

**Spremembe v3:** plato in prevoz sta del te strani kot skriti strani `/ekipa/*` (Google Form + Sheet + Apps Script, poglavje 19). Ločena aplikacija v Dockerju odpade.

**Spremembe v4 (po pregledu):** HSTS brez `includeSubDomains` do preverbe DNS; CSP najprej Report-Only, brez `'unsafe-inline'` za skripte;
nov token `--color-input-border` (stari rob polj je imel 1,30:1); build ukaz `npm run verify` s preverbami (13.5);
mobilni wireframe in tri glavne naloge (9.5); načrt fotografij (9.1a); `latin-ext`; plato in prevoz z lastnim obrazcem na strani
namesto Google Forms (19); `docs/01-brief.md` in `CLAUDE.md`.

**Po zagonu (29. 9.–26. 10. 2026):** poglavje 20 (hitrost platoja, urnik podatkov, MVP vikenda, tedenski povzetek,
krediti, umik privolitve), urejevalnik Decap (13.4), `/podpri-nas` (7.8), slovenska tekmovanja in dvojne tekme (5.7a).
Pregled za ljudi: `README.md`.

---

## 0. Kako delaš (za Claude Code)

1. Gradi **po fazah** (poglavje 15). Po vsaki fazi se ustavi, izpiši kaj je narejeno in kako to preverim.
2. Vsaka faza ima definicijo "narejeno". Faza ni končana, dokler ta ne drži.
3. Najmanjša sprememba, ki reši nalogo. Brez dodatnih knjižnic, če jih naloga ne zahteva.
4. Pri vsakem popravku pokaži celotno spremenjeno datoteko s komentarji.
5. Predpostavke vedno izpiši. Če nekaj ni jasno, vprašaj, ne ugibaj.
   Pred kodo, ki uporablja Astro API (collections, slike, config, CSP), preveri trenutno verzijo prek `astro-docs` MCP.
   Namen in merila uspeha so v `docs/01-brief.md`; ko je odločitev nejasna, velja tisto, kar bolj pomaga nalogam iz brifa.
6. Po vsakem zaključenem koraku predlagaj commit sporočilo. Push na vejo `razvoj`; v `main` samo po dogovoru (20.6).
7. Za vsak korak najprej zapiši kratek plan v obliki `korak → preverim: ...` in ponavljaj, dokler preverjanje ne uspe.
8. Ne dodajaj funkcij, ki niso v tem dokumentu. Če vidiš preprostejšo pot, jo predlagaj, ne uvedi je sam.
9. Različice paketov: uporabi zadnjo stabilno. Za Astro, Tailwind, Decap in Meta API preveri trenutno
   dokumentacijo, preden pišeš konfiguracijo. Ta dokument ne zaklepa verzij.

---

## 1. Projekt

**Klub:** FBK Loka, floorball klub iz Škofje Loke.
**Domača dvorana:** Dvorana Poden, Podlubnik 1c, 4220 Škofja Loka.
**Domena:** fbkloka.si (trenutno one-pager na drugem strežniku, se zamenja).

### Komu je stran namenjena in kaj mora najti v nekaj sekundah

| Obiskovalec | Kaj išče |
|---|---|
| Starš (obstoječi) | Kdaj in kje je trening, kdaj je tekma, vstop v EOS |
| Starš (nov) | Ali lahko moj otrok začne, koliko je star, kdaj pridemo, kako se vpišemo |
| Igralec, navijač | Razpored, rezultati, lestvica za svojo selekcijo |
| Sponzor, občina | Kaj klub dela, dosežki, zgodovina, kako postati sponzor |

### Temeljno pravilo

**Sekcija brez vsebine se ne prikaže.** Nikoli prazna tabela, nikoli "Kmalu", nikoli "Ni podatkov"
na javni strani. Vsaka komponenta, ki dobi prazen seznam, vrne `null`.

---

## 2. Stack

| Del | Izbira | Opomba |
|---|---|---|
| Framework | Astro (statični output) | Brez SSR. Vse strani so statične. |
| Stil | Tailwind CSS (v4, prek Vite plugina) | Tokeni v `@theme` (poglavje 9) |
| Jezik | TypeScript, `strict` | |
| Vsebina | Astro content collections (Content Layer) | Markdown za besedila, JSON/YAML za podatke |
| CMS | Decap CMS | **Faza 2.** V fazi 1 samo strukturiraj vsebino tako, da jo Decap kasneje ureja brez prestrukturiranja. |
| Gostovanje | Netlify (free) | |
| Obrazci | Netlify Forms | Vpis, kontakt, povpraševanje sponzorjev |
| Podatki tekem | FloorballFlash GraphQL | Pobira GitHub Action, ne Netlify build (poglavje 5) |
| Instagram | Meta Graph API | Objave kluba med novice, ob nedeljah in sredah v GitHub Action (poglavje 6) |
| Interaktivnost | Vanilla TS v `<script>` | Brez React/Vue. JS samo za: datumsko logiko na naslovnici, filter, zavihke, meni. |
| Razredi | Astro `class:list` | Brez `clsx`. `cva` samo, če gumb dobi več kot dve različici. |
| Testi | `node:test` (vgrajen v Node) | Brez Vitest/Jest. Samo za normalizacijo FF in datumsko logiko. |
| Mobilni meni | Nativni `<dialog>` | Brez knjižnice |
| OG slike tekem | Satori | **Faza 3** |

**Ne uporabljaj:** React, Vue, jQuery, UI knjižnic komponent, CSS frameworkov poleg Tailwinda,
analitike, piškotkov, zunanjih fontov prek CDN (fonti se gostijo lokalno prek `@fontsource-variable`).

---

## 3. Struktura repozitorija

```
/
├─ .github/workflows/
│  ├─ fetch-ff.yml            # cron: FloorballFlash -> src/data/ff/*.json -> commit ob spremembi
│  └─ instagram-test.yml      # preizkus branja Instagrama
├─ public/
│  ├─ admin/                  # Decap (faza 2)
│  ├─ fonts/ (če ne prek fontsource)
│  ├─ ig/                     # prenesene IG slike (faza 2)
│  └─ favicon.svg
├─ tests/
│  ├─ fixtures/ff-738.json    # shranjen odgovor competitionDetailsTree
│  ├─ normalize.test.ts
│  └─ upcoming.test.ts
├─ scripts/
│  ├─ fetch-ff.ts             # pokliče GraphQL, normalizira, zapiše JSON
│  ├─ scan-fbk-loka.ts        # najde tekmovanja, kjer nastopa FBK Loka (enkrat na sezono)
│  ├─ contrast.mjs            # preveri barvne pare iz 9.2
│  ├─ check-seo.mjs           # preveri zgrajene strani v dist/
│  └─ fetch-ig.ts             # objave z Instagrama med novice (§6)
├─ src/
│  ├─ assets/logo/            # logo-light.svg, logo-dark.svg
│  ├─ components/
│  ├─ content/                # markdown in yaml, ki ga ureja klub
│  ├─ data/
│  │  ├─ ff/                  # generirano, commita ga Action
│  ├─ config/ff.ts            # preslikava selekcija -> tekmovanja
│  ├─ layouts/Base.astro
│  ├─ lib/                    # date format, helperji, tipi
│  ├─ pages/
│  └─ styles/global.css
├─ apps-script/ekipa/        # Apps Script za plato in prevoz (poglavje 19), deploy ročno
│  ├─ Code.gs
│  ├─ Ff.gs
│  ├─ appsscript.json
│  └─ README.md
├─ docs/
│  └─ 01-brief.md             # namen, občinstvo, naloge, merila uspeha
├─ tests/e2e/                 # Playwright + axe (lokalno)
├─ astro.config.mjs
├─ netlify.toml
├─ .htmlvalidate.json
├─ CLAUDE.md                  # kratka pravila za Claude Code
└─ SPEC.md                    # ta dokument
```

---

## 4. Vsebina, ki jo ureja klub (content collections)

Vse zbirke imajo zod shemo v `src/content.config.ts`. Ob napačnem podatku build pade z jasno napako.

### 4.1 `selekcije` (YAML, ena datoteka na selekcijo)

```yaml
# src/content/selekcije/clani.yaml
slug: clani
ime: Člani
vrstniRed: 1
starostniRazpon: "18+"          # prikaz za starše
kapetan: "TODO"                  # ime ali prazno
trenerji: [ "TODO" ]             # reference na zbirko trenerji (slug)
kratekOpis: "..."                # 1–2 stavka
prikaziSestavo: true
```

**Začasni seznam selekcij** (TODO: potrdi s klubom za 2026/27):

| slug | ime | tekmovanja (FloorballFlash) |
|---|---|---|
| `clani` | Člani | 3 Nations – IFL, 1. SFL |
| `svigalice` | Švigalice | 2. SFL (mešana liga). TODO: sestava in trener |
| `u19` | U19 | SLO DP U19 |
| `u17` | U17 (A in B) | SLO DP U17, dve ekipi |
| `u15` | U15 | SLO DP U15 |
| `u13` | U13 | SLO DP U13 |
| `u11` | U11 | SLO DP U11 |

U17 ima dve ekipi v istem tekmovanju (FBK Loka A, FBK Loka B). Na strani selekcije so tekme obeh v enem seznamu, z oznako tekmovanja (23. 12. 2026).

### 4.2 `treningi` (YAML, en zapis na termin)

```yaml
- selekcija: u15
  dan: ponedeljek          # enum: ponedeljek..nedelja
  od: "17:00"
  do: "18:30"
  dvorana: poden           # referenca na zbirko dvorane
  opomba: ""               # neobvezno
```

Iz te ene zbirke se zgradita: tabela na `/treningi` in urnik na strani vsake selekcije.

### 4.3 `trenerji`

```yaml
slug: janez-novak
ime: Janez Novak
vloga: Glavni trener      # prosto besedilo
foto: ./janez-novak.jpg   # neobvezno
email: ""                 # neobvezno, prikaže se samo, če je izpolnjeno
```

### 4.4 `dvorane`

```yaml
slug: poden
ime: Dvorana Poden
naslov: Podlubnik 1c, 4220 Škofja Loka
zemljevid: "https://maps.google.com/?q=..."   # povezava, ne vgrajen iframe
```

### 4.5 `igralci` (ročni dodatki k podatkom iz FloorballFlash)

FloorballFlash za IFL nima številk in pozicij. Te vpiše klub.

```yaml
slug: maj-oman
ime: Maj Oman              # mora se ujemati z imenom v FloorballFlash za povezavo statistike
selekcija: clani
stevilka: 0                # TODO
pozicija: napadalec        # enum: vratar | branilec | napadalec
foto: ./maj-oman.jpg       # neobvezno
letnik: 2002               # prikaže se SAMO, če je igralec polnoleten
aktiven: true              # false = skrij s strani (npr. po preklicu privolitve)
```

**Pravilo za mladoletne:** letnik se ne prikaže, če je igralec mlajši od 18 let na dan builda.
Nikoli se ne prikaže šola, kontakt ali naslov.

### 4.6 `novice` (Markdown)

```md
---
naslov: "Zmaga v Érdu"
datum: 2026-09-20
povzetek: "Člani so na gostovanju premagali Phoenix Fireball 12:6."
naslovnaSlika: ./erd.jpg
selekcija: clani          # neobvezno, za filtriranje na strani selekcije
vir: instagram            # neobvezno: instagram | facebook | rocno
---
Besedilo novice.
```

### 4.7 Ostale zbirke

| Zbirka | Vsebina |
|---|---|
| `sponzorji` | ime, logo (SVG ali PNG), povezava, raven (glavni / zlati / podporni) |
| `zgodovina` | leto, dogodek, neobvezna fotka, neobvezna `opomba`, `vrsta` (dogodek, ustanovitev, ime, naslovi), `klub` (ime po ustanovitvi ali preimenovanju), `sezona` (pri naslovih, npr. 2024/25), `prvaki` (člani so to sezono državni prvaki). Vnos z opombo, ki vsebuje `TODO`, se ne prikaže. |
| `dokumenti` | naslov, kategorija (pravila, obrazci, klubski), povezava ALI lokalna datoteka |
| `strani` | Markdown za `/klub`, `/kodeks`, `/zasebnost`, `/podpri-nas` |
| `nastavitve` | ena YAML datoteka: kontakt, e-mail, telefon, socialna omrežja, EOS povezave, povezava na plato/prevoz |

```yaml
# src/content/nastavitve/site.yaml
imeKluba: FBK Loka
email: "TODO"
telefon: "TODO"
naslov: "TODO"
eos:
  portal: "TODO"             # gumb "Za starše in člane"
  registracija: "TODO"       # gumb "Vpišite otroka" na /vpis
socialna:
  instagram: https://www.instagram.com/fbk_loka/
  facebook: https://www.facebook.com/FloorballInsport   # TODO: potrdi, da je uradna
```

---

## 5. FloorballFlash

### 5.1 Kaj je znano

- Neuradni GraphQL API: `POST https://internal.floorballflash.at/`, `Content-Type: application/json`.
- Stari REST (`/rest/main/screen/competition/{id}/games`) ne deluje več.
- API vrača `access-control-allow-origin: *` (klic iz brskalnika je mogoč).
- Obstaja tudi **uradni javni ICS vir** `https://api.floorballflash.at/v1/games.ics` s filtri (klub, ekipa, tekmovanje) iz vmesnika na FloorballFlash.
  Dogodki so **celodnevni, brez ure začetka** (`DTSTART;VALUE=DATE`), zato ni glavni vir podatkov. Uporaben je kot rezervni vir in za preverjanje.
  `UID` je `game-{id}`, kar se ujema z ID-ji iz GraphQL. Filter za člane: `?teamId=3462&teamId=3597`. Različni tipi filtrov se med seboj sekajo (IN), zato ne kombiniraj `competitionId` in `competitionSeriesId`. ID-ji ekip se vsako sezono spremenijo, zato URL ni primeren za trajno naročnino staršev; za "Dodaj v koledar" ostanejo Google koledarji iz Apps Scripta (stalen URL, z urami). TODO: filtriran URL za FBK Loka in ali obstajajo JSON končne točke pod `/v1`.
- **ID tekmovanja je vezan na sezono. ID ekipe je vezan na tekmovanje.** Ista FBK Loka ima v vsakem
  tekmovanju drug ID in vsako sezono nov ID. Nikoli ne hardcodiraj ID ekipe. Ekipo išči po imenu.
- Organizator 86 = Slovenska floorball zveza. Organizator 55 = avstrijska zveza (IFL).
- Znano za 2026/27: IFL `competitionId: 738`, FBK Loka `teamId: 3462`. 1. SFL ("SLO 1.SFL - DP VF", serija `85`): FBK Loka `teamId: 3597`, `competitionId` TODO. Mladinska tekmovanja 2026/27 še niso vnesena.
- Slovenska tekmovanja 2026/27 še niso vnesena (TODO). Ko bodo, jih najde `scan-fbk-loka.ts`.

### 5.2 Konfiguracija

```ts
// src/config/ff.ts
export type FfCompetition = {
  competitionId: number | null;   // null = še ni znano, selekcija se prikaže brez tekem
  label: string;                  // prikaz pri tekmi in lestvici, npr. "IFL"
  teamNames: string[];            // točna imena v FF, npr. ["FBK Loka"] ali ["FBK Loka A"]
};

export const FF_CONFIG: Record<string, FfCompetition[]> = {
  clani: [
    { competitionId: 738, label: "IFL", teamNames: ["FBK Loka"] },
    { competitionId: null, label: "1. SFL", teamNames: ["FBK Loka"] },   // TODO: tekmovanje "SLO 1.SFL - DP VF" 2026 že obstaja (ekipa 3597, serija 85). ID poišči s scan-fbk-loka.ts
  ],
  u17: [
    { competitionId: null, label: "U17 A", teamNames: ["FBK Loka A"] },  // TODO
    { competitionId: null, label: "U17 B", teamNames: ["FBK Loka B"] },  // TODO
  ],
  // ostale selekcije: competitionId null, dokler zveza ne vnese sezone
};
```

### 5.3 Poizvedba za razpored in rezultate

```graphql
query competitionDetailsTree($competitionId: Int!) {
  competitionDetails(competitionId: $competitionId) {
    id
    name
    teams { id name shortName logo }
    phases {
      id name mode order
      groups {
        id name order
        rounds {
          id name order
          games {
            id
            state
            home { id goals comment }
            away { id goals comment }
            venue { id name address { street number postCode city country } }
            schedule {
              date { year month day }
              time { hour min sec }
              timezone
            }
          }
        }
      }
    }
  }
}
```

Telo zahteve: `{ "operationName": "competitionDetailsTree", "query": "...", "variables": { "competitionId": 738 } }`.

Opažanja iz dejanskih odgovorov:
- `state`: `"BeforeGame"` ali `"Finished"` (drugih vrednosti še nismo videli, obravnavaj neznane kot "BeforeGame").
- Končnica ima placeholder tekme: `home.id === null`, `comment` npr. `"Winner Semi 1"`, `venue: null`, `time: null`. **Te izloči.**
- Ime ekipe v tekmi je v `home.comment` / `away.comment`. Zanesljivejše je ime iz `teams[]` prek ID-ja.
- `logo` je relativna pot. Polni URL: `https://storage.googleapis.com/floorballflash.appspot.com/` + `logo`.
- `timezone` je `"Europe/Vienna"`, ki ima enak zamik kot Ljubljana. Čas pretvori z upoštevanjem cone
  (knjižnica `date-fns-tz` ali `Temporal` polyfill), ne z `Date.UTC`.
- Povezava na tekmo: `https://www.floorballflash.at/game/{id}`.

### 5.4 Normaliziran format (kar zapiše `fetch-ff.ts`)

```ts
// src/lib/types.ts
export type Match = {
  id: number;                 // FF game id
  selekcija: string;          // slug
  tekmovanje: string;         // label iz konfiguracije, npr. "IFL"
  zacetek: string;            // ISO 8601 z zamikom, npr. "2026-10-10T17:00:00+02:00"
  doma: boolean;              // ali FBK Loka igra doma
  ekipaLoka: string;          // "FBK Loka A"
  nasprotnik: { ime: string; logo: string | null };
  prizorisce: { ime: string; kraj: string; naslov: string } | null;
  stanje: "prihodnja" | "koncana";
  rezultat: { loka: number; nasprotnik: number } | null;   // samo pri "koncana"
  faza: string;               // ime faze, npr. "Qualification Round"
  ffUrl: string;
};
```

Izhod: `src/data/ff/matches.json` (vse tekme vseh selekcij, urejene po `zacetek`) in
`src/data/ff/meta.json` (`{ fetchedAt, competitions: [{ competitionId, name, ok }] }`).

### 5.5 Pravila za `fetch-ff.ts`

1. Za vsak vnos v `FF_CONFIG` z `competitionId !== null` pokliči poizvedbo. Med klici 300 ms premora.
2. Ekipo FBK Loka poišči v `teams[]` po `teamNames` (točno ujemanje). Če je ni, zapiši opozorilo in nadaljuj.
3. Sploščij `phases → groups → rounds → games`, izloči placeholderje, obdrži samo tekme z našo ekipo.
4. **Če katerikoli klic spodleti, ne prepiši obstoječega JSON-a za to tekmovanje.** Obdrži zadnje dobre podatke.
5. Ko so vsi klici neuspešni, skripta konča z izhodno kodo 1 (GitHub pošlje e-mail lastniku repoja).
6. Zapiši datoteko samo, če se vsebina spremeni (brez spremembe ni commita in ni builda).
7. Normalizacija je čista funkcija `normalize(details, config) => Match[]`, ločena od omrežja, da jo lahko testiraš.

**Testi (`tests/normalize.test.ts`, fixture iz dejanskega odgovora za tekmovanje 738):**
- placeholder tekme končnice (`home.id === null`) so izločene,
- `doma` je pravilen za tekmo 16493 (FBK Loka doma) in 16450 (FBK Loka v gosteh),
- tekma 16496 (FBK Loka – FBC Dragons, **25. 10. 2026 ob 13:00, dan premika ure**) ima `zacetek` `2026-10-25T13:00:00+01:00`,
- tekma 16494 (10. 10. 2026 ob 17:00, poletni čas) ima `+02:00`,
- končana tekma 16458 ima `rezultat: { loka: 13, nasprotnik: 6 }`.

### 5.6 GitHub Action

```yaml
# .github/workflows/fetch-ff.yml
name: fetch-floorballflash
on:
  schedule:
    - cron: "0 4 * * *"           # vsak dan ob 06:00 po lokalnem času (poleti)
    - cron: "0 10-21/2 * * 6,0"   # ob sobotah in nedeljah vsaki 2 uri 12:00–23:00
  workflow_dispatch: {}
permissions:
  contents: write
jobs:
  fetch:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npx tsx scripts/fetch-ff.ts
      - name: Commit if changed
        run: |
          git config user.name "ff-bot"
          git config user.email "ff-bot@users.noreply.github.com"
          git add src/data/ff
          git diff --cached --quiet || (git commit -m "data: update FloorballFlash" && git push)
```

GitHub ustavi načrtovane Actione v javnih repozitorijih po 60 dneh brez aktivnosti. Preveri po prvem poletju, ali cron še teče.

Commit sproži Netlify build. Ker se commita samo ob spremembi, gradimo le, ko se rezultat res spremeni
(Netlify free ima 300 build minut na mesec).

### 5.7 `scan-fbk-loka.ts` (ročno ob začetku sezone, preverjanje vsako nedeljo)

**Tedensko preverjanje (1. 10. 2026):** zadnji korak nedeljskega zagona (`node scripts/scan-fbk-loka.ts --check`) poišče
tekmovanja tekoče sezone z ekipo FBK Loka, ki jih `src/config/ff.ts` še nima (npr. mladinske lige, ko začnejo). Takrat
korak pade, GitHub pošlje e-pošto o neuspelem zagonu, podatki so ta čas že objavljeni. Ponavlja se vsako nedeljo, dokler
tekmovanja ne dodaš. Samodejno se ne doda, ker bi lahko narobe povezal ekipi A in B.

Za organizatorje `[55, 86]` pokliče `competitionsCurrentSeason(organizerId)`, za vsako tekmovanje
`competitionDetailsTree` in izpiše vsa tekmovanja, kjer se ime ekipe začne s `"FBK Loka"`.
Izhod lastnik prepiše v `src/config/ff.ts`.

```graphql
query competitionsCurrentSeason($organizerId: Int) {
  competitions: competitionsCurrentSeason(organizerId: $organizerId) { id name season }
}
```

### 5.7a Slovenska tekmovanja, dvojne tekme (23. 10. 2026)

- Tekmovanja Floorball zveze Slovenije so na **floorballflash.si**, IFL na floorballflash.at. V `src/config/ff.ts` ima
  vsako tekmovanje `site` (`si` ali `at`) in `teamId` naše ekipe. Povezave na tekmo, lestvico in vse tekme ekipe
  (`/competition/<id>/games?team=<teamId>`, pod tekmami na strani ekipe) gredo na pravo stran.
- Švigalice igrajo mešano 2. SFL (761) kot "Švigalice Loka". Tedensko preverjanje išče vse ekipe z besedo "Loka".
- Tekma IFL med slovenskima ekipama (npr. z Borovnico) šteje tudi za 1. SFL in je na FloorballFlash dvakrat, z
  rezultatom samo v enem tekmovanju. Prenos rezultat prepiše dvojnici (`shareTwinResults`), seznami, koledar, MVP in
  povzetek jo štejejo enkrat (`uniqueGames`, ključ: ekipa, začetek, nasprotnik). Enako na strani ekipe.

### 5.8 Faza 3: lestvica, statistika, rezultat v živo

- **Lestvica** in **statistika igralcev**: poizvedbi še nista znani. TODO: lastnik ujame Payload in
  Response v DevTools na `/competition/738/standings` in na strani igralca. Do takrat teh zavihkov ni.
- **Rezultata v živo ne gradimo.** Na dan tekme vrstica tekme dobi gumb "V živo na FloorballFlash" (`ffUrl`).

---

## 6. Instagram

**Odločitev (Maj, 23. 12. 2026): objave `fbk_loka` gredo med novice.** Povezava: sistemski uporabnik v Metinem portfelju,
dovoljenje samo `instagram_basic`, žeton brez poteka (`docs/07-instagram-api.md`).

- `npm run fetch:ig` (`scripts/fetch-ig.ts`) teče v vsakem zagonu (nedelja, sreda, ročno) `fetch-ff.yml`, pred preverjanjem strani. Novice in
  rezultati gredo v en commit in en deploy. Napaka Instagrama ne zadrži rezultatov; zagon na koncu pade in GitHub pošlje e-pošto.
- Zajame objave zadnjih 14 dni. `igId` v novici prepreči drugi uvoz, zato ročno urejene novice ne prepiše. Izbrisana novica v 14
  dneh pride nazaj: namesto brisanja jo označi kot osnutek.
- **Gredo vse objave, tudi mlajših ekip** (Maj, 23. 12. 2026). Izjema je oznaka `#samoig` (`skipReason` v `src/lib/instagram.ts`).
  Navodila za tiste, ki objavljajo: `docs/08-objave-na-instagramu.md`.
- Napovedi tekem in opomniki za dohodnino dobijo `veljaDo` na dan objave: niso velika novica in po tem dnevu niso na naslovnici.
- **Imena računov (`@…`) nikoli ne pridejo na stran**, ker so kontakt in je veliko igralcev mladoletnih. Poved, ki jih našteva, se izpusti.
- Za fotografije otrok rabimo soglasje staršev za stran. TODO: klub potrdi, ali soglasja veljajo tudi za spletno stran.
- Naslov: pri eni tekmi vrstica z izidom, sicer prva vrstica (velike črke postanejo navadne), dolga se skrajša na
  prvo poved ali del pred vejico. Ekipa: tista v prvih dveh vrsticah; člani pri izidu z oznako `#fbkloka`.
- Slike se shranijo v `src/content/novice/img`, široke največ 1600 px (povezave Meta potečejo). Opis slike je splošen ("Slika iz objave
  na Instagramu: …"), urednik ga lahko izboljša v Decap. `plakat: true` (skripta ga prepozna po temnem spodnjem robu) pomeni obrez od
  vrha; druge fotografije se obrežejo malo nad sredino, da so glave cele.
- Skrivnosti: `IG_USER_ID`, `IG_ACCESS_TOKEN` kot GitHub Secrets. Nikoli v repo.

**Narejeno:** `tests/instagram.test.ts` (izbor, naslovi, besedilo, slike) in preizkus `instagram-test` na GitHubu zelena.

---

## 7. Strani

Glavni meni: **Domov, Klub, Ekipe, Tekme, Treningi, Vpis, Novice, Kontakt**.
Desno v glavi: gumb **Za starše in člane** (EOS portal).

Strani `/ekipa/*` niso v meniju, nogi, sitemapu ali kjerkoli drugje na javni strani (poglavje 19).

| Pot | Faza | Vir |
|---|---|---|
| `/` | 1 | FF, novice, IG, sponzorji |
| `/klub` | 1 | `strani`, `zgodovina`, `trenerji`, `dvorane` |
| `/ekipe` | 1 | `selekcije` |
| `/ekipe/[slug]` | 1 | `selekcije`, FF, `treningi`, `igralci` |
| `/tekme` | 1 | FF |
| `/treningi` | 1 | `treningi` |
| `/vpis` | 1 | `strani`, Netlify Forms, EOS |
| `/kontakt` | 1 | `nastavitve`, Netlify Forms |
| `/zasebnost` | 1 | `strani` |
| `/hvala` | 1 | statika |
| `/404` | 1 | statika |
| `/novice`, `/novice/[slug]` | 2 | `novice` |
| `/dokumenti` | 2 | `dokumenti` |
| `/podpri-nas` | 2 | `strani`, `sponzorji`, Netlify Forms |
| `/kodeks` | 2 | `strani` |
| `/o-floorballu` | 2 | `strani` (za starše: kaj je floorball, pravila, oprema) |
| `/graficna-podoba` | 2 | statika, datoteke v `public/graficna-podoba/` |
| `/ekipa/plato`, `/ekipa/prevoz` | 2 | Apps Script (skrito, koda) |
| `/zgodovina` | 3 | `zgodovina` |
| `/igralci/[slug]` | 3 | `igralci`, FF statistika |

Stran iz faze, ki še ni zgrajena, ni v meniju.

### 7.1 `/` Domov

Namen: v 3 sekundah pokaže, kdaj je naslednja tekma, in pripelje novega starša do vpisa.

1. **Tekmovalna tabla (hero).** Edini "glasen" element strani. Ena fotografija (`naslovnaFotografija` v `site.yaml`; pet
   naenkrat je bilo prepočasno, 23. 12. 2026). Zgoraj, kaj je klub (h1), pod fotografijo rumena vstopnica s tekmo: zelo
   velik datum, ura, ekipi, dvorana, odštevanje, na dan tekme "Danes igramo", gumb "Dodajte v koledar" (datoteka ene
   tekme, `/koledar/tekma-<id>.ics`). Pot do vpisa je rumen gumb "Vpis" v glavi, ki ostane na zaslonu.
   **Katera tekma** (`forBoard` v `src/lib/matches.ts`): prva naslednja tekma članov (doma ali v gosteh) ali katere koli
   ekipe na Podnu. Če takih ni, prva naslednja katere koli ekipe. Brez prihodnjih tekem: zadnji rezultat. Brez vsega
   ostaneta naslov in gumb.

   **Datumska logika teče v brskalniku, ne ob buildu.** Build se zgodi samo ob spremembi podatkov, zato bi bil
   "danes" ali odštevanje, izračunano ob buildu, napačen. HTML vsebuje naslednjih 5 tekem z atributom `data-start` (ISO).
   Skripta ob nalaganju in vsako minuto: skrije tekme, ki so se začele pred več kot 3 urami, izbere prvo naslednjo
   za tablo, označi "Danes igramo" in izračuna odštevanje. Brez JS se pokaže prva tekma iz HTML z datumom, brez odštevanja.
   Logika je v `src/lib/upcoming.ts` (čista funkcija `pick(matches, now)`) in ima teste.
2. **Naslednje tekme** (`NextMatches`). Izbira "Na Podnu" (privzeto), "Vse" in ekipe; pokaže največ 4 tekme, prva na
   rumeni. HTML ima vse prihodnje tekme, skripta v brskalniku skrije začete. Brez JS: tekme na Podnu, izbire vodijo na `/tekme/`.
3. **Poziv za vpis.** Rumen pas: "Prvi treningi so brezplačni", gumb, fotografija mladega igralca s tekme.
4. **Novice** (`HomeNews`). Velika je zadnja ročno napisana novica; med ostalimi je največ en povzetek tedna.
5. **Zadnji rezultati in lestvica** (`ResultsBand`), na črni podlagi.
6. **Igralec tedna** (20.3).
7. **Sponzorji.** Pas z logotipi v nogi vsake strani, vedno v eni vrsti, ki se počasi vrti (Maj, 23. 12. 2026).

### 7.2 `/ekipe` in `/ekipe/[slug]`

Smer "Dan tekme" (23. 12. 2026).

**`/ekipe`** (`TeamCard`): fotografija ekipe z imenom na črnem traku, pod njo samo naslednja tekma in ure treningov.
Prvi dve ekipi (člani, Švigalice) sta veliki, ostale po tri v vrsti, na telefonu po dve. Ekipa brez fotografije dobi enako
visoko rumeno ploskev z zelo velikim imenom. Trener, tekmovanja in opis so na strani ekipe. Prej so bile kartice samo z
besedilom (28. 9. 2026).

**`/ekipe/[slug]`**, od zgoraj navzdol:

1. `TeamHero`: rumen pas z imenom, kratkim opisom in naslednjo tekmo. Od 1280 px je desno fotografija ekipe, na telefonu pod
   pasom. Brez fotografije gre naslednja tekma na desno, brez tekme ostaneta ime in opis. Na dan tekme piše "Danes igramo".
2. `TeamSummary`: treningi, trenerji, kapetan, starost in "Dodajte v koledar" v eni vrsti. Brez podatka se ne izriše.
3. En nivo zavihkov: **Prihodnje**, **Odigrane**, **Lestvica**, **Sestava**, samo tisti z vsebino. Tekme vseh tekmovanj so v
   enem seznamu po dnevih (`MatchDays`, enako kot `/tekme`), tekmovanje piše pri vsaki tekmi. Tekma, ki šteje za dve
   tekmovanji, je navedena enkrat. Prej so bili zavihki v dveh nivojih in ločeni po tekmovanjih.
4. Fotografije s tekem (`galerija`), po tri v vrsti.

- Fotografija: polje `foto` (`src`, `alt`) v `src/content/selekcije/<ekipa>.yaml`. Zdaj člani, U19, U17, U15 in Švigalice
  (`src/assets/foto/ekipe/`); U13, U11 in U9 je še nimajo.
- **Sestava**: iz FloorballFlash in `igralci`, samo `aktiven: true`, razvrščeno vratarji, branilci, napadalci.
- **Dodajte v koledar**: naročnina na `/koledar/[slug].ics`, samo če ima ekipa tekme.
- Brez JS so vsi zavihki eden pod drugim, vsak s svojim naslovom. JS samo preklaplja.

### 7.3 `/tekme`

- Dva pogleda: **Prihodnje** (privzeto) in **Odigrane** (`?pogled=odigrane`, najnovejše prve). Prej je bilo oboje na eni,
  zelo dolgi strani (23. 12. 2026).
- Izbira ekipe (`?s=u15`) in dvorane: "Vse tekme", "Na Podnu", "V gosteh" (`?kraj=poden` ali `gosti`). "V gosteh" je vse, kar ni na
  Podnu (Maj, 23. 12. 2026): mladinski turnir v Poljanah ima tudi "domačo" ekipo, igra pa se drugje. Brez zadetka piše "Za to izbiro ni tekem."
- Grupirano po dnevih (`MatchDays`): velik datum enkrat, ob njem tekme tega dne. Najbližji dan je na rumeni.
- Najprej je vidnih približno 12 tekem (celi dnevi), gumb "Pokažite še …" odpre ostale.
- Vrstica: ura, tekma (domači – gostje), ekipa in tekmovanje, dvorana, na desni velik rezultat z besedo "Zmaga" na rumeni
  ali povezava na FloorballFlash. Na dan tekme piše "Danes", od začetka "V živo", po 3 urah brez podatka "Rezultat".
- Brez JS sta oba seznama na strani, vsak s svojim naslovom.

### 7.4 `/treningi`

Smer "Dan tekme" (23. 12. 2026): urnik po dnevih, enak vzorec kot `/tekme`.

- Velik dan enkrat, ob njem termini tega dne: ekipe (povezava na stran ekipe), ura, dvorana (povezava na zemljevid) z
  naslovom in trenerji. Dan brez termina se ne izriše.
- Ekipe, ki trenirajo skupaj (ista ura, dvorana in trenerji), so v eni vrstici (`weekSchedule`). Opomba "Skupaj z …" se tam ne
  ponovi, druge opombe ostanejo. Prej je bila kartica na ekipo in pet mladinskih kartic z istim urnikom.
- Ekipa s `treniraZ` (U19) je v vrstici gostitelja, njena opomba je pod seznamom.
- Današnji dan je na rumeni z besedo "danes". Stran ne pozna praznikov, zato ne piše "naslednji trening".
- Na koncu rumen pas "Prvi treningi so brezplačni" z gumbom na `/vpis`.

### 7.5 `/vpis`

Smer "Dan tekme" (23. 12. 2026). Nov starš najprej izve, kaj naj naredi: pride na trening.

- Rumen pas: naslov, "Prvi treningi so brezplačni", termini mladih (dan v velikosti ekip na tekmi, ura, dvorana z zemljevidom in
  naslovom) in fotografija. Termini so na strani samo enkrat. Ekipe z istim urnikom so v eni skupini (`groupBySchedule`).
- "Kako začnete": 1 pridite na trening, 2 preizkusite, 3 vpišite otroka. Gumb **Vpis v aplikaciji EOS** je pri tretjem koraku
  (`nastavitve.eos.registracija`), tam se uredi tudi članarina.
- **Pogosta vprašanja** iz `vpis.md`, odprta (brez harmonike). Odgovor s TODO je skrit: starosti po selekcijah še manjkajo.
- Vprašanja gredo na obrazec na `/kontakt` (odločitev 28. 9. 2026).

### 7.6 `/klub`

O klubu (Markdown) s fotografijo, vodstvo (ko ga klub pošlje), trenerji z ekipami in dvorani z zemljevidom, v vrsticah brez okvirjev.
Ob besedilu (telefon: pod njim) časovnica (odločitev kluba 29. 9. 2026), od 23. 12. 2026 skrajšana (`milestones`): ustanovitvi, novo
ime in zadnje štiri sezone z naslovi. Vsi naslovi so na `/zgodovina`. Naslovi niso na straneh ekip.

### 7.7 `/kontakt`

Smer "Dan tekme" (23. 12. 2026): e-mail, naslov, socialna omrežja in obrazec (ime, e-mail, zadeva, sporočilo) so na vrhu, ob njih
povezave na vpis, sponzorstvo in EOS. Rumen je samo obrazec (Maj: cel rumen pas je bil preveč). Pod njimi glavni trenerji po selekcijah. Davčna in matična številka sta v nogi.
Kontakt je dosegljiv z enim klikom z vsake strani (noga).

### 7.8 Faza 2 in 3

- `/novice` (smer "Dan tekme", 23. 12. 2026): najnovejša ročno napisana novica velika (`NewsLead`), ob njej "Povzetki tedna"
  kot kratek seznam (datumi in ekipe, ki so igrale; prvi štirje, gumb pokaže vse), pod njima ostale novice s fotografijami
  (`NewsTile`, na telefonu majhna slika levo). Razdelitev: `splitNews`. Povzetki imajo vsi isto sliko z logotipom, zato na
  seznamu nimajo slike.
- Akcija z rokom ima `veljaDo`: po tem dnevu ni več velika novica (tudi na naslovnici), na seznamu ostane. To velja tudi brez nove
  gradnje, ker dan preveri še brskalnik (`src/lib/expiry.ts`, enako rumeni pas nad glavo).
- Filter po selekciji (`?s=u15`). Povzetek se pokaže pri vsaki ekipi, ki je tisti teden igrala (`summaryTeams` bere začetke
  odstavkov predloge iz §20.5).
- `/novice/[slug]`: datum, ekipa, naslov, slika, besedilo; ob njem (telefon: pod njim) "Več novic". Povzetek tedna nima slike,
  ima pa povezavo "Vsi rezultati".
- `/dokumenti`: kategorije, povezave na vire pri FZS in IFF. Lokalno samo klubski dokumenti.
- `/podpri-nas` (zgrajena 1. 10. 2026, prenovljena 23. 12. 2026): na vrhu kaj ponujamo (`ponudba` v `podpri-nas.md`)
  in rumen obrazec `sponzorstvo` (podjetje, ime, e-mail, sporočilo), pod njima dosežki, več kot rezultat in stroški članov v IFL.
  Sponzorji so samo v pasu na dnu vsake strani. Povezava v nogi in "Postanite sponzor" ob pasu, ne v glavnem meniju.
  Odprto: sponzorski paketi in cene.
- `/graficna-podoba` (28. 12. 2026): logotip v petih različicah za prenos (SVG in PNG), klubske barve s
  HEX, RGB in CMYK, kratka navodila za uporabo. Povezava samo v nogi. Datoteke naredi `node scripts/logo-files.ts` iz klubskega
  vektorja; naslovi datotek so stalni, da jih lahko pošljete tiskarju.
- `/kodeks`: kdo vodi katero ekipo, pravila ravnanja do otrok, kontakt za prijavo težav.
- `/zgodovina` (smer "Dan tekme", 23. 12. 2026): vsi vnosi zbirke `zgodovina`, tudi z vrsto `dogodek`, razdeljeni na obdobja po
  imenu kluba (`eras`). Na rumenem pasu število članskih naslovov državnih prvakov, sešteto iz `prvaki: true`. Te sezone so
  rumene. Fotografije niso obrezane.
- `/igralci/[slug]`: fotka, ime, številka, pozicija, statistika po tekmovanjih.

---

## 8. Komponente

| Komponenta | Namen |
|---|---|
| `Header` | Logo na sredini, meni levo in desno, povezava EOS, rumen gumb Vpis, mobilni meni |
| `Footer` | Kontakt, socialna omrežja, pas sponzorjev, povezave na `/zasebnost` in `/kodeks`, besedilo "Član Floorball zveze Slovenije" s povezavo na floorballslo.si. Logo zveze samo z dovoljenjem (TODO) in po njihovi celostni podobi: na črni nogi **alternativna različica brez napisa**, prazen prostor okoli logotipa vsaj 1/4 njegove širine, brez spreminjanja barv |
| `MatchBoard` | Hero z naslednjo tekmo in odštevanjem |
| `NextMatches` | Naslednje 4 tekme na naslovnici z izbiro ekipe |
| `HomeNews`, `ResultsBand` | Novice ter rezultati z lestvico na naslovnici |
| `TeamHero` | Prvi zaslon strani ekipe: ime, naslednja tekma, fotografija |
| `MatchDays` | Tekme po dnevih na `/tekme` in na strani ekipe |
| `TeamSummary` | Levi stolpec na strani selekcije |
| `Tabs` | Dostopni zavihki (ARIA `tablist`), delujejo brez JS |
| `TrainingTable` | Urnik treningov |
| `RosterList` | Sestava |
| `NewsLead`, `NewsTile`, `NewsList` | Novica: velika, s fotografijo v mreži, vrstica brez fotografije |
| `SponsorStrip` | Logotipi sponzorjev |
| `CalendarButton` | "Dodaj v koledar" |

---

## 9. Dizajn

### 9.1 Smer

Klubske barve so **črna in rumena**. Črna je dominantna, rumena je samo poudarek. Rumeno barvo uporablja
tudi sosednji FBC Žiri, zato razlikovanje dela črna in motiv žogice iz loga.

**Smer A "Dan tekme" (izbral Maj, 23. 12. 2026):** velike ozke črke, zelo velik datum tekme, ostri robovi, polne ploskve
rumene in črne. Najprej naslovnica, nato stran za stranjo Tekme, Ekipe, Treningi, Novice.

**En sam drzen element:** rumena vstopnica z datumom na naslovnici. Vse ostalo je mirno, belo, urejeno.

**Anti-generic preverba:** "skoraj črna + en sam živ poudarek" je pogost AI vzorec. Tu je utemeljen, ker sta to
klubski barvi (logo, dresi, objave na IG). Ker barva sama ne dela prepoznavnosti, jo morajo nositi:
1. vstopnica z datumom naslednje tekme,
2. prave fotografije iz dvorane Poden in s tekem,
3. ozka debela Archivo v naslovih in številkah.
Brez teh treh bi stran izgledala kot katerakoli predloga.

### 9.1a Fotografije

Stran ob lansiranju potrebuje vsaj te posnetke. IG slike so kvadratne in nizke ločljivosti, zato niso dovolj za glavne sloge.

| Posnetek | Kje | Razmerje | Opomba |
|---|---|---|---|
| Članska ekipa na Podnu | `/klub`, OG slika | 3:2, ≥ 2000 px | Skupinska, v dresih |
| Akcija s tekme (3–4) | `/ekipe/[slug]`, novice | 3:2 | Na domači tekmi, z navijači v ozadju |
| Trenerji (portret) | `/klub`, `TeamSummary` | 4:5 | Enako ozadje za vse |
| Otroci na treningu (2) | `/vpis` | 3:2 | Samo z obstoječo privolitvijo |
| Dvorana od zunaj | `/klub`, `/treningi` | 3:2 | Za nove starše: kam pridem |

Predlog: en fotografiran večer na domači tekmi (npr. 10. 10. proti KAC) pokrije večino seznama.
Do takrat se namesto manjkajoče fotke **ne** uporabi stock ali IG slika v velikem formatu; sekcija ostane brez slike.
Vse slike gredo skozi `astro:assets` iz `src/`, ne iz `public/`, z odstranjenim EXIF.

Obrez (Maj, 23. 12. 2026): glave so vedno vidne, raje odreži noge. Skupinska fotografija izgubi največ četrtino višine
(`TeamHero`, test "nobody's head is cut off"), zato mora imeti nad glavami vsaj 12 % praznega prostora.

### 9.2 Barve

| Token | Hex | Uporaba |
|---|---|---|
| `--color-ink` | `#0B0B0C` | Skoraj črna (ne čista `#000`, na zaslonu mirnejša): glava, noga, tabla, glavno besedilo |
| `--color-ball` | `#FFF200` | Rumena iz klubskega vektorja (PDF, 30. 10. 2026; prej `#FFF112`, odčitana s PNG). CMYK ali Pantone za tisk potrdi klub. Gumbi na črni, poudarki, "Danes igramo" |
| `--color-paper` | `#FFFFFF` | Ozadje vsebine |
| `--color-court` | `#F4F4F2` | Izmenične vrstice, ozadje sekcij |
| `--color-muted` | `#5C5C5C` | Datumi, pomožno besedilo (kontrast na beli ≥ 6:1) |
| `--color-muted-ink` | `#B5B5B2` | Pomožno besedilo na črni |
| `--color-line-ink` | `#38383A` | Dekorativna ločila na črni |
| `--color-line` | `#E2E2DE` | Samo dekorativna ločila in robovi tabel (1,30:1, ni UI meja) |
| `--color-input-border` | `#767676` | Robovi vnosnih polj, izbirnih polj, kontrolnikov (4,54:1 na beli, 4,12:1 na `court`) |

Tokeni so v `@theme` s `--color-*: initial;`, da privzeta Tailwind paleta ni dostopna. Surove hex vrednosti
ali poljubne vrednosti (`text-[#...]`) v komponentah so napaka.

**Preverjeni kontrasti (skripta `scripts/contrast.mjs`, teče v `npm run verify`):**

| Par | Razmerje | Zahteva |
|---|---|---|
| `ink` na `paper` | 21:1 | 4,5 |
| `muted` na `paper` | 6,69:1 | 4,5 |
| `muted` na `court` | 6,07:1 | 4,5 |
| `ball` na `ink` | 16,90:1 | 4,5 |
| `ink` na `ball` | 16,90:1 | 4,5 |
| `muted-ink` na `ink` | 9,57:1 | 4,5 |
| `input-border` na `paper` | 4,54:1 | 3 |
| `ball` na `paper` | 1,24:1 | **prepovedano** |

**Pravila kontrasta (obvezno):**
- Rumena **nikoli** kot besedilo na beli ali svetli podlagi (kontrast ~1,2:1).
- Dovoljeno: rumeno besedilo na črni, črno besedilo na rumeni.
- Gumb na beli podlagi: črno ozadje, rumeno ali belo besedilo. Gumb na črni podlagi: rumeno ozadje, črno besedilo.
- Vse kombinacije besedila morajo dosegati WCAG AA.

### 9.3 Tipografija

Ena družina: **Archivo** (variabilna, os širine `wdth`). Širina ustvari razliko med naslovi in besedilom
(od 23. 12. 2026 ozki naslovi, prej razširjeni).

| Vloga | Nastavitev |
|---|---|
| Naslovi H1–H2, datumi, rezultati, imena ekip na tabli | Archivo, `wdth` 62, `wght` 850 (utility `display`) |
| Naslovi H3–H4 in naslovi v besedilu | Archivo, `wdth` 75, `wght` 800 |
| Besedilo | Archivo, `wdth` 100, `wght` 400, razmik vrstic 1.6 |
| Ure in tabele | Archivo, `font-variant-numeric: tabular-nums`, `wght` 700 |

Velikosti so tokeni `--text-*` v `global.css` (mobilno → desktop, rem): H1 2.5 → 4.5, H2 2 → 3, H3 1.375 → 1.625,
datum na tabli 7 → 11.875, besedilo 1.0625, pomožno 0.9375. Dolžina vrstice besedila največ 70 znakov.

Fonti se gostijo lokalno (`@fontsource-variable/archivo` s širinsko osjo). `font-display: swap`.
Naloži samo podnabora `latin` in `latin-ext` (č, š, ž, Č, Š, Ž). Preload samo ene datoteke, ki je nad pregibom.
Preveri, da paket vsebuje os `wdth`; če je ne, uporabi `@fontsource-variable/archivo/wdth.css` ali enakovreden vnos po dokumentaciji paketa.

### 9.4 Grafični elementi iz loga

- **Luknje žogice:** statičen SVG vzorec (krogi in ovali kot na žogici v logu), rumen na črni, prosojnost ~12 %. Samo na
  sliki povzetka tedna (`scripts/summary-cover.ts`), na naslovnici ga ni več (23. 12. 2026).
- **Fotografija za tablo:** na telefonu nad vstopnico, na računalniku z naslovom na levi. Igralci naj bodo na desni polovici,
  obrazi v zgornji tretjini, leva stran mirna.
- Črte pod naslovom H1 ni več (23. 12. 2026): naslov je dovolj močan sam.
- Palica iz loga se ne uporablja kot dekoracija.

### 9.5 Postavitev

- Vsebina levo poravnana, največja širina 1200 px, stranski rob 20 px mobilno, 32 px desktop.
- Glava: črna, 64 px mobilno in 80 px desktop, logo na sredini, meni levo in desno, rumen gumb Vpis. Mobilno: Meni,
  logo, Vpis; meni se odpre čez celo stran.
- Noga: črna, velik logo in trije stolpci (kontakt, povezave, socialna), nad njimi pas sponzorjev na beli podlagi.
- Zaobljenost: gumbi so okrogli (`--radius-button`, klub, 23. 12. 2026), vse drugo ima ravne vogale. Brez senc, razen fokusa.
- Seznami tekem so vrstice, ne kartice. Kartice samo za trenerje in ekipe.

**Mobilno najprej.** Naslovnica in stran selekcije se najprej zgradita za 360 px, stolpci se dodajo šele, ko vsebina postane stisnjena.

```text
NASLOVNICA (360 px)
[1 % dohodnine →]                      ← rumen trak
[☰ Meni]     [logo]      [Vpis]        ← črna glava
Floorball klub iz Škofje Loke
[fotografija s tekme]
┌ sobota ob 20:00 ─────────────┐
│ 9. 1.                        │       ← rumena vstopnica
│ FBK Loka – FBC Borovnica     │
│ [ Dodajte v koledar ]        │
└──────────────────────────────┘
Naslednje tekme   (Na Podnu, Vse, ekipe)
Prvi treningi so brezplačni [Vpišite otroka]   ← rumen pas
Novice
Zadnji rezultati, lestvica             ← črn pas
Igralec tedna
[sponzorji]
Logo, kontakt, povezave, omrežja       ← črna noga
```

**Tri glavne naloge, preverjene na tem wireframu:**

| Naloga | Pot | Dotiki |
|---|---|---|
| Starš: kdaj je trening U15? | Meni → Treningi → kartica U15 | 2 |
| Nov starš: kako vpišem otroka? | Vpis v glavi → Vpišite otroka (EOS) | 2 |
| Navijač: kdaj in kje je naslednja tekma? | Naslovnica, prvi zaslon | 0 |

Če katera od teh nalog na zgrajeni strani rabi več dotikov, je to napaka.

Desktop ima isti vrstni red: naslov je na levi strani fotografije, vstopnica čez njen spodnji rob, tekme so v 4 stolpcih,
novice, rezultati z lestvico in Igralec tedna v dveh.

### 9.6 Gibanje

Stran je informativna, starši jo obiščejo vsak teden. Gibanje samo tam, kjer potrdi dejanje.

| Element | Gibanje |
|---|---|
| Nalaganje strani, vzorec lukenj | Brez animacije |
| Zavihki, filter | Brez animacije, takojšen preklop |
| Mobilni meni (odpiranje) | `opacity` in `transform: translateY(-8px → 0)`, 220 ms, `--ease-out` |
| Mobilni meni (zapiranje) | Isto obratno, 160 ms (izhod hitrejši od vhoda) |
| Gumbi | `:active { transform: scale(0.97) }`, 120 ms, `--ease-out` |
| Hover na povezavah in gumbih | Samo barva, 150 ms `ease`, samo pod `@media (hover: hover) and (pointer: fine)` |

Pravila: nikoli `transition: all`, vedno naštej lastnosti. Nobena UI animacija ni daljša od 250 ms.
`prefers-reduced-motion: reduce`: premiki izklopljeni, prehodi prosojnosti in barve ostanejo.

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--dur-press: 120ms;
--dur-menu-in: 220ms;
--dur-menu-out: 160ms;
```

### 9.7 Česa ne delaj

- ALL CAPS oznake nad naslovi, razmaknjene črke.
- Poudarjanje ene besede v naslovu z drugo barvo ali poševnim. Ena izjema: "brezplačni" v naslovu črnega okvirja
  na `/vpis`, ker je to glavno sporočilo strani (odločitev 30. 10. 2026).
- Puščice `→` na koncu gumbov in povezav, razen kjer povezava vodi naprej na več istega ali na naslednji korak
  (`ArrowLink`, `Button` z `arrow`, kartica ekipe): "Vse tekme", "Vse novice", "Vsa zgodovina", "Kdaj in kje so
  treningi", "Vpišite otroka". Tam puščica pove "pojdi naprej" (odločitev 30. 10. 2026). Nikoli pri oddaji obrazca;
  zunanje povezave imajo ikono za nov zavihek, ne puščice.
- Številčenje 01 / 02 / 03 za vsebino, ki ni zaporedje.
- Enake kartice z enako senco za vse.
- Verige pikic kot ločilo v metapodatkih (`A · B · C`). Dovoljena je ena pikica med dvema podatkoma
  (`2000 · Ustanovitev`, `datum · ekipa`, `ekipe · vikend`): časovnica, novice, Igralec tedna (odločitev 30. 10. 2026).

---

## 10. Besedila

- Slovenščina, stavčna velikost črk (samo prva črka velika), kratki stavki.
- Gumbi povedo, kaj se zgodi: "Vpišite otroka", "Pošljite sporočilo", "Dodajte v koledar", "Vse tekme".
- Javne strani vikajo povsod: besedila, gumbi in napake (audit 30. 10. 2026). Interna aplikacija `/ekipa` za člane ekip tika.
- Datumi: `sob 10. 10.`, polno `sobota, 10. oktober 2026`. Ure: `17:00`. Vse v `Europe/Ljubljana`.
- Rezultat vedno z vidika FBK Loke v seznamih selekcije ("Zmaga 12:6"), v splošnem seznamu domači – gostje.
- Napake v obrazcih povedo, kaj popraviti: "Vpiši e-mail v obliki ime@domena.si".

---

## 11. EOS, plato in prevoz

- **EOS:** klub ga uporablja za člane, starše, prisotnost in vpis. Stran nanj samo povezuje, ničesar ne podvaja.
  Gumb "Za starše in člane" v glavi, gumb "Vpišite otroka" na `/vpis`.
- **Plato in prevoz:** skriti strani `/ekipa/plato` in `/ekipa/prevoz`, zaščiteni z ekipno kodo. Podrobnosti v poglavju 19.

---

## 12. Zasebnost in podatki igralcev

- Vsi člani imajo podpisano privolitev za objavo in fotografiranje (za mladoletne podpišejo starši).
- Za mladoletne se prikaže: ime, številka, pozicija, statistika, fotka. **Ne:** letnik, šola, kontakt.
- `aktiven: false` skrije igralca povsod (preklic privolitve).
- Obrazci zbirajo samo nujna polja. Pod vsakim obrazcem povezava na `/zasebnost`.
- Brez piškotkov, brez vgrajenih iframov tretjih strani (zemljevid je povezava, ne iframe).
- Analitike ob lansiranju ni. Doseg na `/podpri-nas` temelji na Instagram statistiki. Če klub želi obisk strani,
  uporabi analitiko brez piškotkov (npr. GoatCounter), ki ne rabi pasice. TODO: odločitev kluba.
- `/zasebnost` vsebuje: upravljavec (klub), kateri podatki se zbirajo prek obrazcev, namen, hramba,
  Netlify kot obdelovalec, pravice posameznika, kontakt. TODO: besedilo potrdi klub.

---

## 13. Tehnične zahteve

### 13.1 `netlify.toml`

```toml
[build]
  # verify = astro check + build + html-validate + linkinator + check-seo (13.5).
  # Pokvarjen vnos iz Decap ali napačen podatek ustavi deploy, namesto da gre v živo.
  command = "npm run verify"
  publish = "dist"

[[headers]]
  for = "/*"
  [headers.values]
    # Brez includeSubDomains, dokler ni preverjeno, da VSE poddomene fbkloka.si tečejo na HTTPS
    # (stari VPS). includeSubDomains bi poddomene brez HTTPS zaklenil za eno leto. TODO: preveri DNS.
    Strict-Transport-Security = "max-age=31536000"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"
    # Faza 1: Report-Only. Brez 'unsafe-inline' za skripte (Astro skripte so bundlane kot datoteke).
    # Ko je konzola na vseh straneh čista, ime glave zamenjaj s Content-Security-Policy.
    # frame-ancestors 'none' nadomesti X-Frame-Options.
    Content-Security-Policy-Report-Only = "default-src 'self'; img-src 'self' data: https://storage.googleapis.com; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://internal.floorballflash.at https://script.google.com https://script.googleusercontent.com; frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'"

# /admin (Decap) v fazi 2 rabi razširjen CSP. Dodaj ločen [[headers]] for = "/admin/*", nikoli ne rahljaj "/*".
```

**Pravilo za skripte:** brez `is:inline` skript. Če jo kakšna komponenta nujno rabi, najprej vprašaj.
`style-src 'unsafe-inline'` ostane, ker Astro vstavlja kritične sloge inline; to je sprejeto tveganje.

### 13.2 SEO

- Vsaka stran ima svoj `<title>` in `meta description`. Vzorec naslova: `Treningi | FBK Loka`.
- Lokalne ključne besede v naslovih in besedilih: "floorball Škofja Loka", "floorball za otroke Škofja Loka".
- JSON-LD: `SportsOrganization` na `/`, `SportsTeam` na `/ekipe/[slug]`, `SportsEvent` za prihodnje tekme.
- `@astrojs/sitemap` (izključi `/ekipa/`), `robots.txt` z `Disallow: /ekipa/`, kanonični URL-ji, OG slika (privzeta s logom na črni).
- Sidrnih povezav stare strani (`/#tekme`) ni mogoče preusmeriti s strežnika, ker del za `#` ne pride do strežnika.
  Preusmeri samo stare poti, če obstajajo (npr. `/index.html` → `/`), s `301` v `netlify.toml`. Stare strani
  ekip (`/ekipa/?s=u9`) so v `public/_redirects`, `robots.txt` jih izrecno dovoli, da Google vidi preusmeritev (23. 12. 2026).
- Klub je imel prej stran **fbkinsport.si**. Če je domena še v lasti kluba, naj z `301` preusmerja na fbkloka.si (ohrani povezave in iskalniško vrednost). TODO: preveri lastništvo.

### 13.3 Dostopnost in zmogljivost

- WCAG 2.2 AA. Viden fokus: 2 px obroč z 2 px odmikom, rumen na črni, črn na beli. Ne sme se skriti pod glavo (`scroll-margin-top`).
- Prvi element na strani je povezava "Skoči na vsebino". `<html lang="sl">`.
- Cilji dotika vsaj 44 × 44 px na mobilnem.
- Meni, zavihki in filtri delujejo s tipkovnico.
- Slike prek Astro `<Image>`, WebP/AVIF, `loading="lazy"` razen hero.
- Lighthouse na mobilnem: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95.
- Brez JS mora vsebina (tekme, treningi, zavihki) ostati berljiva.

### 13.4 Decap CMS (faza 2)

- Admin na `/admin` (`public/admin/index.html` in `config.yml`). Decap 3.16.3 z unpkg, pripet z SRI hashem.
- Prijava (odločitev 30. 9. 2026): **DecapBridge**. Uredniki iz kluba se prijavijo z Googlom ali e-pošto, brez
  GitHub računa; brezplačno do 10 urednikov. Git Gateway z Netlify Identity je opuščen. DecapBridge hrani
  fine-grained žeton samo za ta repozitorij, samo **Contents: Read and write**, brez Workflows, z rokom veljavnosti.
  Nastavljeno 30. 9. 2026 (backend `git-gateway` s PKCE, prijava z Googlom ali e-pošto). Sporočila commitov imajo
  samo ime urednika, brez prijavnega imena (lahko je e-naslov, repozitorij je javen). Login URL v DecapBridge
  mora biti isti kot naslov urejevalnika; po objavi z domeno ga nastavi na `https://fbkloka.si/admin/index.html`.
- Shranjevanje gre na vejo **`vsebina`**, ne na `main`. Zagon iz 20.2 (nedelja, sreda) jo združi v `main` skupaj s podatki:
  največ dva deploya na teden (20.6). Nujna objava med tednom: ročni zagon workflowa (15 kreditov). Po pushu
  na `main` workflow poravna `vsebina` z `main` (samo fast-forward). Ob sporu pri združitvi urejanja počakajo,
  rezultati gredo ven (opozorilo v GitHub Actions).
- Novica ima polje **`osnutek`**: obkljukana ni nikjer na strani (naslovnica, `/novice`, lastna stran), dokler je
  urednik ne odkljuka.
- CSP v dveh delih: Netlify združi vsa pravila za pot, zato bi strog CSP za "/*" veljal tudi za `/admin`, kjer Decap
  rabi `'unsafe-eval'` in inline sloge. Strog CSP strani je `<meta>` v `Base.astro` (`src/config/csp.ts`), glava za
  "/*" ima samo `frame-ancestors`, `base-uri` in `object-src`, `/admin/*` ima svojo glavo.
- Urejljive zbirke: novice, treningi, sponzorji, trenerji (brez brisanja: ekipa kaže na datoteko), igralci (letnik
  samo za polnoletne, `max` v Decap = leto − 19; repozitorij je javen). Decap pri shranjevanju izbriše komentarje na
  vrhu YAML datotek. Ostale ostanejo v
  kodi, dokler jih klub res ne ureja: selekcije, dvorane, zgodovina, strani (zasebnost je pravno besedilo), nastavitve.
- **Ne** urejljivo: `src/data/ff/*`, `src/config/ff.ts`, postavitev strani.
- Vsaka zbirka ima v Decap kratko pomoč (`hint`) v slovenščini.

### 13.5 Kakovostna vrata

`package.json`:

```json
{
  "scripts": {
    "dev": "astro dev",
    "check": "astro check",
    "build": "astro build",
    "test": "node --test --experimental-strip-types tests/",
    "check:contrast": "node scripts/contrast.mjs",
    "check:html": "html-validate \"dist/**/*.html\"",
    "check:links": "linkinator dist --recurse --silent",
    "check:seo": "node scripts/check-seo.mjs",
    "verify": "npm run check && npm test && npm run check:contrast && npm run build && npm run check:html && npm run check:links && npm run check:seo",
    "test:a11y": "playwright test"
  }
}
```

- `scripts/check-seo.mjs` preveri v `dist/`: `<html lang>`, natanko en `<h1>`, `alt` in `width`/`height` na vsaki sliki;
  za strani brez `noindex` še `<title>` (unikaten), `meta description`, canonical, `og:image`. Izpusti `admin/` in `ekipa/`.
- `scripts/contrast.mjs` preveri pare iz tabele v 9.2 in konča z izhodno kodo 1, če kateri pade.
- `.htmlvalidate.json`: `{ "extends": ["html-validate:recommended"] }`. Če pravilo trči z veljavnim Astro izhodom,
  izklopi **samo to pravilo** s komentarjem, zakaj.
- **Playwright + axe** (`@axe-core/playwright`) teče lokalno pred lansiranjem, ne v Netlify buildu. Strani: `/`, `/ekipe/clani`,
  `/tekme`, `/treningi`, `/vpis`, `/kontakt`. Projekti: Pixel 7, Desktop Chrome, iPhone 14. Plus test: mobilni meni se odpre
  z Enter, zapre z Escape, fokus se vrne na gumb.
- Axe brez napak je nujen, ne zadosten. Ročno: samo tipkovnica, 200 % povečava, 320 px širina, `prefers-reduced-motion`.

---

## 14. Začetna vsebina (za razvoj)

Dokler klub ne pošlje vsebine, uporabi jasno označene začasne podatke:
- Selekcije iz tabele v 4.1.
- En trening na selekcijo z `opomba: "TODO"`.
- Tekme IFL iz pravega API-ja (`competitionId: 738`).
- Brez izmišljenih novic, sponzorjev in igralcev. Te sekcije ostanejo skrite (temeljno pravilo).

Začasni podatki imajo v vrednosti `TODO`, da jih je lahko najti z iskanjem.

---

## 15. Faze in "narejeno"

**Lansiranje je po fazi 1.** Fazi 2 in 3 se gradita, ko stran že teče.

**Računi:** GitHub repozitorij (organizacija) in Netlify sta na klubskem e-mailu, lastnik ima dostop kot član. Ne na osebnem računu.

### Faza 1 – MVP

Obseg: struktura, dizajn sistem, strani `/`, `/klub`, `/ekipe`, `/ekipe/[slug]`, `/tekme`, `/treningi`,
`/vpis`, `/kontakt`, `/zasebnost`, `/hvala`, `/404`, FF skripta in Action, `netlify.toml`.

Korak za korakom:
0. Priprava: `claude mcp add --transport http --scope user astro-docs https://mcp.docs.astro.build/mcp` (enkrat na računalnik), `npm create astro@latest` (strict TS), `npx astro add tailwind`, `npx astro add sitemap`, `CLAUDE.md` iz repozitorija, povezava z Netlify. **Narejeno:** Deploy Preview URL deluje.
1. Tokeni, fonti, `Base` layout s skip povezavo, `Header`, `Footer`. **Narejeno:** prazna stran s pravo glavo in nogo pri 360 px in desktopu, tipkovnica deluje, `npm run check:contrast` zeleno.
2. Content collections s shemami in začasno vsebino. **Narejeno:** `npm run build` uspe, napačen YAML vrne jasno napako.
3. `fetch-ff.ts`, `src/data/ff/matches.json` in testi. **Narejeno:** `npm test` zeleno (vključno s tekmo 25. 10.); skripta zapiše tekme IFL za FBK Loka; ob izklopljenem omrežju obdrži stare podatke.
4. Strani `/tekme`, `/ekipe/[slug]`, `/treningi`. **Narejeno:** tekme IFL vidne na obeh straneh, filtri delujejo, prazne sekcije niso izrisane.
5. Naslovnica s tekmovalno tablo in `upcoming.ts`. **Narejeno:** testi `upcoming.ts` zeleni (dan tekme, tekma pred 2 in pred 4 urami, brez tekem); v dev načinu z `?now=2026-10-10T12:00` se pokaže "Danes igramo"; brez JS se pokaže prva tekma z datumom.
6. `/vpis` (s članarino in pogostimi vprašanji), `/kontakt`, obrazci, `/hvala`, `/zasebnost`, `/404`. **Narejeno:** testna oddaja na Netlify pride kot e-mail.
7. GitHub Action, `netlify.toml`, glave, SEO, `npm run verify` kot build ukaz. **Narejeno:** ročni zagon Actiona commita samo ob spremembi; `curl -sI` pokaže vse glave; CSP Report-Only brez kršitev v konzoli na vseh straneh; `npm run test:a11y` zeleno; Lighthouse cilji iz 13.3 doseženi.
8. Po čisti konzoli: preklop CSP iz Report-Only v vsiljenega. Po preverbi DNS: odločitev o `includeSubDomains`.

### Faza 2 – Vsebina

Decap CMS, `/novice`, `/dokumenti`, `/podpri-nas`, `/kodeks`, Instagram feed.
**Narejeno:** urednik brez pomoči objavi novico in spremeni termin treninga; IG feed kaže 6 objav.

Opomba: `/novice` in `/podpri-nas` imata začetno vsebino že pripravljeno (poglavje 18). Lastnik lahko odloči, da se zgradita že v fazi 1.

**Plato in prevoz (poglavje 19)** sta neodvisna od Decap in se lahko gradita vzporedno s fazo 1. Narejeno: glej 19.8.

### Faza 3 – Nadgradnje

Lestvica, statistika igralcev, `/igralci/[slug]`, `/zgodovina`, OG slike tekem (Satori), galerija (če ima lastnika).
**Narejeno:** lestvica in statistika za vse selekcije brez ročnega dela; deljena povezava tekme pokaže OG sliko z ekipama in uro.

### Pogoji za lansiranje (pred prestavitvijo domene)

- [x] Logo v SVG, svetla in temna različica (klubski PDF, 30. 10. 2026)
- [x] Tekme vsaj za člane (IFL) se nalagajo same (od 23. 10. 2026 tudi 1. SFL, 2. SFL in mladinske lige)
- [ ] Treningi, trenerji in kontakti za vse selekcije
- [x] Zasebnost v nogi, obrazec testiran do prejetega e-maila (kontakt, 1. 10. 2026; vpis gre prek EOS)
- [ ] Vsaka stran ima en jasen naslednji korak
- [ ] Preverjeno na pravem telefonu z mobilnimi podatki, tri naloge iz 9.5 v predvidenem številu dotikov
- [ ] `npm run verify` in `npm run test:a11y` zeleno, ročni pregled s tipkovnico in pri 200 %
- [x] CSP vsiljen (ne več Report-Only), od 28. 9. 2026; od 30. 9. kot `<meta>` + glava (13.4)
- [x] Vsaj ena prava fotografija ekipe (9.1a): skupinske fotografije petih ekip in finale 2026 (26. 10. 2026)
- [ ] MFA na GitHubu in Netlifyju, domena na imenu kluba
- [ ] Za vsako sekcijo imenovan lastnik v klubu

---

## 16. Predpostavke

- Obstoječi logo in barve ostanejo. Rumena `#FFF200` je iz klubskega vektorja (glej 9.2).
- Klub ostane na EOS za člane, starše in prisotnost.
- Člani igrajo v IFL in 1. SFL, zato stran selekcije podpira več tekmovanj.
- Netlify free zadostuje (en klub, gradnja samo ob spremembi podatkov).
- FloorballFlash API ostane dostopen. Če se spremeni, stran kaže zadnje shranjene podatke.
- Plato in prevoz: ekipna koda zadošča, ker ne gre za osebne račune. Podatki ostanejo v zasebnem Google Sheetu.

## 17. Odprto (TODO od kluba)

- Logo v SVG (originalna datoteka).
- Seznam selekcij 2026/27, trenerji, termini treningov, kapetani.
- Kontaktni podatki, EOS povezavi (portal, registracija).
- Letniki za vpis, ali je prvi trening brezplačen, kaj otrok prinese.
- Zgodovina: leto ustanovitve, naslovi po letih, prejšnja imena kluba.
- Sponzorji z logotipi.
- Kdo je admin FB strani "Floorball Insport" in IG računa (za Meta API).
- Članarina in odgovori za pogosta vprašanja na `/vpis`.
- Sponzorski paketi za `/podpri-nas`.
- Potrditve v `zgodovina.yaml` (vnosi z `opomba: TODO`).
- URL-ji javnih Google Koledarjev po selekcijah (iz obstoječega Apps Scripta).
- ID-ji slovenskih tekmovanj 2026/27 (ko jih zveza vnese).
- Poizvedbi za lestvico in statistiko igralcev (DevTools).
- Vprašaj operaterja FloorballFlash za dokumentacijo javnega API-ja `api.floorballflash.at/v1` (stabilnejše od notranjega GraphQL).
- Besedilo za `/zasebnost` in `/kodeks`.
- Domena fbkinsport.si je naprodaj (23. 12. 2026), nanjo pa še kaže floorballslo.si/klubi. Klub naj prosi zvezo za popravek.
- Dovoljenje za logo Floorball zveze Slovenije v nogi in datoteka alternativne različice logotipa.
- Prošnja zvezi, da na seznamu klubov (floorballslo.si/klubi) posodobi povezavo na fbkloka.si.
- Igralci FBK Loka v reprezentanci za SP 2026 v Tampereju (5.–13. 12. 2026), za novico in stran `/klub`.
- Aktualni igralci in trenerji kluba v članski reprezentanci in strokovnem vodstvu.
- Klubski Google račun za Sheet, Form in Apps Script, ter vsaj dva urednika Sheeta.
- Ekipna koda (štiri naključne besede) in admin skrbnik za popravke.
- ~~Odločitev: rok za odjavo platoja~~ Odločeno: 24 ur pred tekmo (§19.1).

---

## 18. Začetna vsebina iz Instagrama

Iz izvoza Instagram računa `@fbk_loka` (119 objav, 2018–2026), Wikipedije, Gorenjskega glasa in strani Floorball zveze Slovenije je pripravljena začetna vsebina v `src/content/`. Stran floorballslo.si samodejnega branja ne dovoli, zato so podatki zveze iz iskalnih zadetkov.
Uporabljene so samo objave in statistika dosega, brez zasebnih podatkov. Slike so pomanjšane na največ 1600 px
in **brez EXIF podatkov** (vsaj ena izvorna slika je imela GPS koordinate).

| Datoteka | Vsebina | Stanje |
|---|---|---|
| `novice/*.md` (11) | Novice od aprila 2025 do septembra 2026, vsaka z naslovno sliko | Preberi pred objavo |
| `novice/img/*.jpg` | Naslovne slike novic | Pripravljeno |
| `zgodovina/zgodovina.yaml` | Časovnica 1991–2026 (Loka Spiders, Insport, FBK Loka) | Vnosi z `opomba: TODO` potrebujejo potrditev |
| `strani/klub.md` | Osnutek strani O klubu | Osnutek, TODO v komentarjih |
| `strani/podpri-nas.md` | Dosežki, vrednote kluba in ponudba za sponzorje (številke z Instagrama izpuščene 1. 10. 2026) | Dosežke osveži vsako sezono |
| `strani/o-floorballu.md` | Kaj je floorball, pravila, lige in klubi v Sloveniji | Na strani `/o-floorballu` od 24. 12. 2026. Lige osveži vsak september po razpisu zveze |

Ugotovitve iz strani Floorball zveze Slovenije:
- Barve zveze (modra `#0093D0`, zelena `#A0CF67`, temno modra `#22353C`) in pisave (Brandon Grotesque, Open Sans) **ne prevzemamo**. Stran kluba ostane rumeno-črna. Zveza se pojavi le kot logo v nogi.
- EOS Digital je od avgusta 2026 digitalni partner zveze. To potrjuje odločitev, da stran za člane in vpis povezuje v EOS in ga ne podvaja.
- Razpis državnih prvenstev 2026/27 je potrjen 3. 9. 2026. Tekmovanja v FloorballFlash (organizator 86) se pričakujejo kmalu, takrat poženi `scan-fbk-loka.ts`.

Ugotovitve iz objav, ki vplivajo na stran:
- Klub je do sezone 2023/24 nastopal kot **FBK Insport**, od 2024/25 kot FBK Loka (FloorballFlash; FB stran se še imenuje "Floorball Insport"). Besedila uporabljajo "FBK Loka", zgodovina omeni prejšnje ime.
- Klubski barvi v objavah sta rumena in črna, kar potrjuje paleto.
- Mladi nastopajo tudi kot U16 (Prague Games 2026). TODO: ali je U16 ločena selekcija ali del U17.
- Reprezentanti U19 (2026): Tadej Tomažin, Tilen Tomažin, Matija Notar, Bine Lang, Miha Triler, Žak Kankel Kular, Tim Kankel Kular; Gašper Triler pomočnik trenerja. Kandidat za razdelek "Reprezentanti" na `/klub`.

---

## 19. Ekipa: plato in prevoz (skrito, z ekipno kodo)

### 19.1 Namen in pravila

- **Plato:** na vsako tekmo prinese hrano ena oseba. Ko je tekma zasedena, je drugi ne morejo vzeti.
- **Prevoz:** samo tekme v tujini. Na tekmo lahko vozi več ljudi (več avtov). Ista oseba se na isto tekmo ne more prijaviti dvakrat.
- **Števca:** kolikokrat je kdo prinesel plato in kolikokrat je vozil. Prikazani so vsi aktivni igralci, tudi z 0.
- **Velja samo za člansko ekipo**, v tekmovanjih 3 Nations – IFL in 1. SFL. Mladinske selekcije niso vključene.
- Pri vsaki tekmi je oznaka tekmovanja (`IFL` ali `1. SFL`).
- **Odločitve kluba (28. 9. 2026):** plato na vseh tekmah, doma in v gosteh; prijavijo se
  samo aktivni igralci, tudi kot vozniki; plato se lahko odjavi najkasneje 24 ur pred tekmo (`odjavaRokUr`).
- **Odločitev 23. 12. 2026:** prevoz samo na tekme v tujini. Vožnja po Sloveniji je prekratka in ne šteje. Država dvorane
  pride iz FloorballFlash. Če je še ni, tekma ostane na seznamu.
- **Dvojna tekma** (isti začetek in nasprotnik, šteje za IFL in 1. SFL) je na strani enkrat: en plato, en števec.
- Netlify Database namesto Sheeta: ne (23. 12. 2026), ker porablja skupne kredite strani.

### 19.2 Arhitektura

Obrazec je na strani sami, ne v Google Forms. Stran pošlje dejanje naravnost v Apps Script, ki ga preveri, zapiše v Sheet
in takoj vrne nove podatke. Uporabnik takoj vidi rezultat ("Prijavljen" ali "Tekma je že zasedena").

```mermaid
flowchart LR
  FF[FloorballFlash API] -->|vsak dan| AS[Apps Script]
  AS -->|tekme| GS[Google Sheet, zaseben]
  W[Stran /ekipa/*] -->|POST: koda + dejanje| AS
  AS -->|preveri, zapiše| GS
  AS -->|JSON: nove tekme in števci| W
```

- Vse na **klubskem** Google računu: Sheet in Apps Script. Ne na osebnem.
- **Sheet se nikoli ne objavi na splet** (vsebuje imena mladoletnih in vožnje). Podatki gredo ven samo prek Apps Scripta s kodo.
- Brez Google Forms, brez baze, brez Netlify Functions, brez dodatnih storitev.
- Sheet ostane mesto, kjer skrbnik ročno popravi napake.

### 19.3 Google Sheet "FBK Loka – plato in prevoz"

| Zavihek | Stolpci | Kdo piše |
|---|---|---|
| `Nastavitve` | `kljuc`, `vrednost`: `competitionIds` (`738` za IFL, 1. SFL TODO: tekmovanje že obstaja, ekipa 3597), `teamNames` (`FBK Loka`), `odjavaRokUr` (npr. `24` ali prazno) | Skrbnik |
| `Igralci` | `ime`, `aktiven` (TRUE/FALSE). Samo članska sestava. | Skrbnik |
| `Tekme` | `id` (FF game id), `zacetek` (ISO z zamikom), `tekmovanje`, `nasprotnik`, `doma` (TRUE/FALSE), `prizorisce`, `drzava` (`SI`, `AT`, `HU`) | Apps Script, vsak dan |
| `Prijave` | `casovniZig`, `ime`, `tekmaId`, `vloga` (`plato`/`prevoz`), `akcija` (`prijava`/`odjava`), `status`, `razlog` | Apps Script |

- `status`: `OK`, `zavrnjeno`, `preklicano`. Vrstice se nikoli ne brišejo. Števci štejejo samo `OK`.
- Zavrnjeni poskusi se tudi zapišejo (sled za skrbnika). `razlog`: `koda` se **ne** zapisuje (ne polnimo Sheeta z ugibanjem kode), ostali da: `zasedeno`, `podvojeno`, `ni prijave`, `po roku`, `tekma mimo`, `neznano ime`, `neznana tekma`.
- Skrbnik lahko ročno spremeni `status` ali `ime`. To je uradni način popravka.

### 19.4 Apps Script (`apps-script/ekipa/`)

Projekt je vezan na Sheet. Koda je v repozitoriju, deploy je ročen (kopiraj v urejevalnik ali `clasp push`). Navodila v `README.md`.

**Script Properties (ne v kodi):** `TEAM_CODE`.

**Funkcije:**

1. `refreshMatches()` – časovni sprožilec, vsak dan ob 06:00.
   - Za vsak `competitionId` iz `Nastavitve` pokliče `competitionDetailsTree` (poizvedba iz 5.3, koda v `Ff.gs`, prenesena iz obstoječega `Fetch.gs`).
   - Zapiše prihodnje in pretekle tekme ekip iz `teamNames` v `Tekme` (upsert po `id`). Placeholderje končnice izloči kot v 5.5.
   - Ob napaki pusti obstoječe vrstice in pošlje e-mail skrbniku.
   - Na koncu `CacheService.getScriptCache().remove('data')`.

2. `doPost(e)` – spletna aplikacija, edina vstopna točka za stran.
   - Telo kot `text/plain` (brez preflight zahteve), vsebina JSON.
   - Brez dejanja: `{ "code": "..." }` → vrne podatke.
   - Z dejanjem: `{ "code": "...", "action": { "type": "prijava" | "odjava", "vloga": "plato" | "prevoz", "ime": "...", "tekmaId": 16493 } }`
     → preveri in zapiše, nato vrne `{ "result": { "ok": true } | { "ok": false, "razlog": "zasedeno" }, ...podatki }`.
   - Napačna koda → `{ "error": "bad_code" }`, nič se ne zapiše.
   - Zapis teče pod `LockService.getScriptLock().waitLock(20000)`, sprostitev v `finally`. Ob poteku zaklepa → `{ "error": "busy" }`.
   - Po vsakem zapisu `CacheService.getScriptCache().remove('data')`. Branje brez dejanja se predpomni 60 s (ključ `data`).
   - Objava: "Execute as: Me" (klubski račun), "Who has access: Anyone". Zaščito dela koda.

**Pravila za dejanje (v tem vrstnem redu):**

| Pogoj | Rezultat |
|---|---|
| Ime ni aktivni igralec | `zavrnjeno` / `neznano ime` |
| `tekmaId` ni v `Tekme` | `zavrnjeno` / `neznana tekma` |
| Tekma se je že začela | `zavrnjeno` / `tekma mimo` |
| Prevoz za domačo tekmo | `zavrnjeno` / `domaca tekma` |
| Prevoz za tekmo v Sloveniji | `zavrnjeno` / `v sloveniji` |
| Prijava, plato, tekma že ima `OK` plato | `zavrnjeno` / `zasedeno` |
| Prijava, isto ime + tekma + vloga že `OK` | `zavrnjeno` / `podvojeno` |
| Prijava, sicer | `OK` |
| Odjava, ni `OK` prijave za ime + tekmo + vlogo | `zavrnjeno` / `ni prijave` |
| Odjava platoja, `odjavaRokUr` nastavljen in do tekme manj ur | `zavrnjeno` / `po roku` |
| Odjava, sicer | najnovejša ustrezna `OK` prijava → `preklicano`; vrstica odjave → `OK` |

Pravila so v čisti funkciji `decide(action, rows, now, settings)` v `Rules.gs`, ki ne kliče Sheeta. Enaka funkcija
je kopirana v `tests/ekipa-rules.test.ts` in testirana z `node:test` (vsaka vrstica tabele en test).

**Oblika odgovora (podatki):**

```json
{
  "generatedAt": "2026-09-24T18:00:00+02:00",
  "igralci": ["Ime Priimek", "Ime Priimek"],
  "tekme": [
    {
      "id": 16493,
      "zacetek": "2026-09-26T17:00:00+02:00",
      "tekmovanje": "IFL",
      "nasprotnik": "VSV Unihockey",
      "doma": true,
      "prizorisce": "Dvorana Poden",
      "plato": "Ime Priimek",
      "prevoz": ["Ime Priimek", "Ime Priimek"]
    }
  ],
  "stevci": {
    "plato":  [{ "ime": "Ime Priimek", "n": 2 }],
    "prevoz": [{ "ime": "Ime Priimek", "n": 5 }]
  }
}
```

- `igralci`: aktivni, po abecedi (za izbiro imena).
- `tekme`: samo prihodnje, urejene po `zacetek`. `plato` je `null`, če je prosto.
- `stevci`: vse tekme sezone, vsi aktivni igralci (tudi `n: 0`), urejeno padajoče po `n`, nato po imenu.

**Omejitve Apps Scripta:** odgovor 1–3 s. Brez zaklepanja poskusov kode, zato mora biti koda dolga (štiri naključne besede).

### 19.5 Strani `/ekipa/plato` in `/ekipa/prevoz`

- Statična lupina, podatki se naložijo v brskalniku. To je edino mesto na strani, ki brez JS ne deluje (sporočilo v `<noscript>`).
- `<meta name="robots" content="noindex, nofollow">`, izključeno iz sitemapa, `Disallow` v `robots.txt`, brez povezav z javnih strani. Povezavo klub deli v ekipni skupini.
- **Koda:** ob prvem obisku obrazec "Ekipna koda". Ob uspehu se koda shrani v `localStorage` (`fbk-ekipa-code`), branje in pisanje v `try/catch`; če shranjevanje ne deluje, se koda vpraša znova. Ob `bad_code` se izbriše in obrazec se pokaže znova s sporočilom "Koda ni pravilna. Preveri jo v ekipni skupini."
- **Moje ime:** ob prvi prijavi uporabnik izbere ime iz seznama; ime se zapomni v `localStorage` (`fbk-ekipa-ime`) z možnostjo "Nisem jaz". Tako naslednjič klikne samo gumb.
- **Nalaganje:** "Nalagam podatke…". Ob napaki: "Podatkov trenutno ni mogoče naložiti. Poskusi znova čez minuto." z gumbom "Poskusi znova".
- Zgoraj preklop med **Plato** in **Prevoz** (povezavi na obe strani).

**`/ekipa/plato`:**

```text
Plato
▬▬
Ti si: Ime Priimek  [Nisem jaz]

sob 26. 9. 17:00 · IFL
FBK Loka – VSV Unihockey · Poden
Prinese: Ime Priimek              [Odjavi]    ← samo, če je to "moje ime"

sob 10. 10. 17:00 · IFL
FBK Loka – KAC Floorball · Poden
Prosto                            [Prinesem jaz]

Kdo je že prinesel
Ime Priimek   3
Ime Priimek   2
Ime Priimek   0
```

**`/ekipa/prevoz`:** enako, pri tekmi seznam voznikov in gumb "Vozim jaz". "Odjavi" je samo ob mojem imenu. Števec "Kdo je že vozil". Pri gostujočih tekmah je kraj poudarjen.

**Obnašanje gumba (`Prinesem jaz`, `Vozim jaz`, `Odjavi`):**
1. Če "moje ime" še ni izbrano, se odpre `<dialog>` z izbiro imena in gumbom "Potrdi".
2. Po kliku: gumb onemogočen, besedilo "Shranjujem…". Drugi gumbi ostanejo aktivni.
3. Uspeh: seznam se na novo izriše iz odgovora, pod tekmo se za 4 s pokaže "Prijavljen" ali "Odjavljen" (`aria-live="polite"`).
4. Zavrnitev: besedilo iz tabele spodaj, seznam se osveži (npr. nekdo je bil hitrejši).
5. Omrežna napaka ali `busy`: "Ni shranjeno. Poskusi znova." in gumb spet aktiven.

| `razlog` | Sporočilo |
|---|---|
| `zasedeno` | "Nekdo je bil hitrejši. Plato za to tekmo je že zaseden." |
| `podvojeno` | "Na to tekmo si že prijavljen." |
| `po roku` | "Odjava ni več mogoča. Piši skrbniku." |
| `tekma mimo` | "Tekma se je že začela." |
| `domaca tekma` | "Za domače tekme prevoza ne urejamo." |
| `v sloveniji` | "Za tekme v Sloveniji prevoza ne urejamo." |
| `ni prijave`, `neznano ime`, `neznana tekma` | "Nekaj ni v redu. Osveži stran in poskusi znova." |

- Plato velja za vse tekme, doma in v gosteh.

Konfiguracija strani:

```ts
// src/config/ekipa.ts
export const EKIPA = {
  appsScriptUrl: "TODO", // URL objavljene spletne aplikacije (ni skrivnost)
};
```

### 19.6 Zasebnost

- Sheet ima najmanj dva urednika na klubskem računu. Ni deljen s povezavo.
- Ekipna koda se menja vsako sezono (Script Property + obvestilo v ekipni skupini).
- Po koncu sezone skrbnik kopira zavihek `Prijave` v arhiv in ga izprazni.
- Na javni strani ni nobenega podatka iz tega sistema. "Moje ime" ostane samo v brskalniku uporabnika.

### 19.7 Kaj Claude Code gradi in česa ne

- **Gradi:** `apps-script/ekipa/*` (`Code.gs`, `Ff.gs`, `Rules.gs`, `appsscript.json`, `README.md`), `tests/ekipa-rules.test.ts`,
  `src/pages/ekipa/plato.astro`, `src/pages/ekipa/prevoz.astro`, `src/config/ekipa.ts`, skripto za nalaganje, prikaz in dejanja, CSP in `robots.txt` spremembe.
- **Ne gradi:** Sheeta (ustvari ga lastnik ročno po `README.md`, ker mora biti na klubskem računu).
- `README.md` vsebuje: ustvarjanje Sheeta z zavihki iz 19.3, Script Properties, namestitev sprožilca, objavo spletne aplikacije in kako URL vpisati v `src/config/ekipa.ts`.

### 19.8 Narejeno

- [ ] `npm test` zeleno za vse vrstice tabele pravil.
- [ ] `refreshMatches()` ročno zagnan: `Tekme` vsebuje prihodnje tekme IFL.
- [ ] Dva brskalnika hkrati kliknita "Prinesem jaz" za isto tekmo: eden dobi "Prijavljen", drugi "Nekdo je bil hitrejši".
- [ ] Odjava platoja: prejšnji vnos `preklicano`, tekma je takoj "Prosto".
- [ ] Napačna koda na strani: sporočilo "Koda ni pravilna", v Sheetu ni nove vrstice.
- [ ] Prevoz: dva voznika na isto tekmo sta oba `OK`, isto ime dvakrat je `podvojeno`.
- [ ] Ročna sprememba `status` v Sheetu se pokaže na strani v največ 60 s.
- [ ] Gumb med shranjevanjem ne sprejme drugega klika; sporočila berejo bralniki zaslona (`aria-live`).
- [ ] `/ekipa/` ni v sitemapu, ima `noindex`, `robots.txt` vsebuje `Disallow: /ekipa/`, iskanje "ekipa" po HTML javnih strani ne najde povezave.

## 20. Nadgradnje po zagonu (29. 9. 2026)

Vrstni red: 20.1 (A1, A2, A5) → 20.2 → 20.1 (A3, A4) → 20.4 (če potrjeno) → 20.3 → 20.5 (najprej ročni poskus).
Po vsakem koraku se ustavi.

**Predpostavke:** točke = gol + podaja; vikend = sobota in nedelja po ljubljanskem času; Netlify Free ostane;
repozitorij ostane javen; tedenski povzetek se objavi samodejno (odločitev kluba 29. 9. 2026).

### 20.1 Plato in prevoz: hitrost

Vzrok počasnosti: stran ob odprtju čaka na Apps Script (hladen zagon 1–3 s in preusmeritev) in pred tem ne pokaže
ničesar. Vsaka akcija dvakrat prebere Sheet.

Cilj: ponovni obisk pokaže seznam v manj kot 1 s, klik takoj pokaže "Shranjujem…". Hladnega zagona ne odpravimo
(Google po nekaj minutah nedejavnosti strežnik spet uspava). Posnetek ga skrije pri ponovnih obiskih, prazen klic
skrajša prvi vnos.

- **A1 Posnetek zadnjega odgovora** (`src/components/ekipa/EkipaApp.astro`): ključ `fbk-ekipa-snapshot` v localStorage,
  prek obstoječega `store` (try/catch, rezerva v pomnilniku). Shrani se po uspešni kodi, po vsaki osvežitvi in po vsaki
  akciji, brez polja `result` (da se star "Prijavljen." ne pokaže znova).
  - Ob odprtju: posnetek, ki ni starejši od 7 dni, se takoj prikaže, tekme, ki so že mimo, se skrijejo. Opomba
    "Prikazani so podatki od zadnjič. Osvežujem…" (`role="status"`). Vzporedno gre klic na strežnik.
  - **Med osveževanjem so gumbi za prijavo in odjavo onemogočeni**, da nihče ne klikne na plato, ki ga je nekdo že vzel.
  - Zavrnjena koda pobriše kodo in posnetek. Neuspešna osvežitev: "Osvežitev ni uspela. Vidiš podatke od zadnjič."
  - Posnetek hrani imena igralcev v brskalniku. To je enako občutljivo kot koda, ki je tam že shranjena: novega
    tveganja ne doda, a ga tudi ne zmanjša.
- **A2 Prazen klic za bujenje strežnika:** ob prvem prikazu obrazca za kodo stran pošlje `api({ code: "" })`.
  Strežnik odgovori `bad_code`, nič ne prebere, nič ne zapiše in nič ne zabeleži. Ko uporabnik tipka kodo, se Apps
  Script že zbuja.
- **A3, A4 Nalaganje brez posnetka:** en sam element `data-loading`, prikazan šele po 300 ms (brez utripa pri hitrem
  odgovoru). Krigla piva, ki se polni (odločitev kluba): polnjenje ni pravi napredek, v 8 s gre proti 90 %. Ob odgovoru
  se od trenutne višine v 220 ms dopolni do vrha, nad robom se dvigne pena in takoj zatem se pokaže seznam (brez
  dodatnega čakanja, podatki so že tu). Po 1 s čakanja še opomba "Prvi vstop na novi napravi rabi malo dlje."
  Nalagalnik in opomba se pokažeta mehko (`@starting-style`: prosojnost, pri nalagalniku še `scale(0.97)`). Pri
  `prefers-reduced-motion` mirujoča krigla, napolnjena do polovice, brez polnjenja. Polnjenje teče prek WAAPI na
  `transform` piva (brez skripte na vsak kader). Barve iz tokenov (`ball` samo kot polnilo, nikoli kot besedilo).
  Pregled po načelih emil-design-eng (29. 9. 2026).
- **A5 Strežnik** (`apps-script/ekipa/Code.gs`): po zapisu akcije se odgovor sestavi iz podatkov, prebranih pod
  zaklepom, in nove vrstice, brez drugega branja štirih zavihkov. Predpomnilnik: vrednosti nad 90 KB ne shrani
  (CacheService sprejme največ 100 KB), napaka predpomnilnika ne podre odgovora. Po spremembi skrbnik v Apps Scriptu
  naredi novo različico uvedbe (URL ostane isti).

**Narejeno:** ponovni obisk pokaže seznam pod 1 s; klik takoj pokaže "Shranjujem…", rezultat pod 3 s; zavrnjena koda
pobriše kodo in posnetek; `npm run verify` in `tests/e2e/ekipa.spec.ts` zelena. Playwright z lažnim strežnikom:
(1) strežnik odgovarja 3 s, pri drugem obisku se seznam vidi v 1,5 s, gumbi so do odgovora onemogočeni;
(2) prvi obisk pošlje en klic s prazno kodo.

### 20.2 Urnik osveževanja FloorballFlash

**Sreda (Maj, 23. 12. 2026):** zagon teče v nedeljo in v sredo od 22:00, vratca do naslednjega dne ob 18:00. V sredo gredo na
stran rezultati, prestavljene tekme, vnosi urejevalnika in Instagram; povzetek tedna in preverjanje novih tekmovanj ostaneta v
nedeljo. Brez sprememb ni objave in ne stane nič. GitHub zamuja: novembra in decembra 2026 je zagon začel med 00:15 in 02:55.

**Mail po objavi (Maj, 23. 12. 2026):** `obvestilo.yml` in `scripts/notify-deploy.ts`. Po pushu na `main` in po vsakem
samodejnem zagonu z objavo čaka do 15 minut, da `/verzija.txt` na fbkloka.si pokaže nov commit, nato pošlje en mail: posodobljeno,
posodobljeno z napako v enem koraku ali napaka. Brez sprememb ni maila. Pošilja Gmail z geslom za aplikacije (GitHub Secrets
`MAIL_USER`, `MAIL_APP_PASSWORD`). Netlify ima take maile samo na paketu Pro. Omejitev: če GitHub ne začne nobenega zagona, tudi
maila ni.

**Izpad in popravek (23. 10. 2026):** 4., 11. in 18. 10. je GitHub edini nedeljski zagon začel 2 do 3,5 ure pozno
(ob 00:22–01:35 po ljubljanskem času), vratca pa so dovolila le 45 minut. Vsi trije so se končali brez prenosa, kot
uspešni, zato ni bilo e-pošte: rezultati in povzetki treh vikendov niso bili objavljeni. Popravek:

- Več vnosov cron na noč: nedelja 20:07–23:07 UTC in ponedeljek 00:07–03:07 UTC (ponovni poskusi, ko GitHub zagon izpusti).
- Vratca spustijo zagon od nedelje 22:00 do ponedeljka 18:00 (sobota 22:30–06:30), dokler bot v tem oknu še ni objavil
  podatkov (`LAST_DATA_COMMIT` iz `git log`): največ en deploy na vikend. Do 23. 12. 2026 je bil konec ob 06:00; dodani
  so še ponedeljkovi poskusi ob 06:07, 09:07 in 12:07 UTC, če GitHub izpusti vso noč.
- Vratca zapišejo tudi `window=saturday|sunday|manual`; povzetek, združitev veje `vsebina` in preverjanje novih tekmovanj
  so vezani na okno, ne več na niz cron.
- Povzetek tedna gleda teden pred 24 urami, zato zagon v ponedeljek še vedno objavi teden, ki se je končal v nedeljo.
- Zamujeno: podatki prenešeni 23. 10., povzetka 28. 9.–4. 10. in 5.–11. 10. z MVP objavljena za nazaj (12.–18. 10. ni
  bilo tekem).

Prvotni načrt:

Zdaj nedelja 22:00 (`.github/workflows/fetch-ff.yml`). Novo: sobota ob 22:37 in nedelja ob 22:07 po ljubljanskem času.
Sobotni cron ostane izklopljen (odločitev 26. 10. 2026): nedelja pokrije obe tekmi vikenda, sobota bi stala okoli 60
kreditov na mesec (20.6). Vratca sobotno okno še poznajo.
GitHub cron teče samo v UTC, zato sta na dan dva vnosa in vratca, ki spustijo samo pravo uro. Minute niso :00 in :30,
ker GitHub ob polni in pol ure najbolj zamuja.

```yaml
on:
  schedule:
    - cron: "37 20,21 * * 6" # sobota: 22:37 poleti (20:37 UTC), pozimi (21:37 UTC)
    - cron: "7 20,21 * * 0"  # nedelja: 22:07
  workflow_dispatch: {}
```

- Vratca (`scripts/ff-gate.ts`, korak za `setup-node`): ročni zagon vedno teče. Sicer teče samo, če je v Ljubljani
  sobota med 22:30 in 23:15 ali nedelja med 22:00 in 22:45 (`Intl` s časovnim pasom `Europe/Ljubljana`). Skripta zapiše
  `run=true|false` v `$GITHUB_OUTPUT`, vsi ostali koraki imajo `if: steps.gate.outputs.run == 'true'`.
- Commit in deploy samo ob spremembi podatkov, kot zdaj. V nedeljo gre povzetek iz 20.5 v isti commit (en deploy).
- Prehod na zimski čas je 25. 10. 2026. Vratca poskrbijo, da v obeh obdobjih teče samo eden od dveh vnosov.
- Sobotni rezultat morda še ni vnesen v FloorballFlash. Nedelja to pokrije.
- GitHub po 60 dneh brez commitov izklopi načrtovane workflowe v javnem repozitoriju. Pred sezono jih znova vklopi.

**Narejeno:** `tests/ff-gate.test.ts` za poletni in zimski čas: od dveh vnosov na dan teče natanko eden (sobota 22:37,
nedelja 22:07), zamuda do 45 min še šteje, drugi dnevi ne tečejo, ročni zagon vedno.

### 20.3 Igralec tedna (MVP vikenda, vse ekipe)

**Odločitve kluba (29. 9. 2026):** ime "MVP vikenda", s fotografijo; štejejo vsa članska tekmovanja iz `src/config/ff.ts`
(IFL, 1. SFL s končnico, pokal, ko bo v FloorballFlash). Izračun **LBS-MVPI 1.0** (dokument "Academic MVP Formula for
Floorball"): brez praga za vratarja, ena zvezna ocena v enoti "goli" za igralce in vratarje. Uteži in različica so v
`src/config/mvp.ts`; uteži so uredniške, ne izmerjene.

- Igralec na tekmo: `W × (1,00 × goli + 0,70 × podaje − 0,05 × kazenske minute)`. FloorballFlash nima strelov
  posameznega igralca, zato člena za strele ni.
- Vratar na tekmo (vsaj en strel): `W × ((1 − p₀) × streli − prejeti goli + 0,25 za ničlo ob vsaj 8 strelih)`. p₀ je
  povprečje obramb vseh vratarjev istega tekmovanja v sezoni (IFL 2026/27 na dan 29. 9.: 305/405 = 0,753), dokler
  tekmovanje nima 100 strelov, pa 0,80.
- Utež tekme W: razlika 0–1 → 1,15, razlika 2 → 1,05, 3+ → 1,00; zmaga × 1,05, remi × 1,00, poraz × 0,95.
- Vikend je sobota in nedelja po ljubljanskem času: zadnji vikend s končanimi tekmami katerekoli ekipe. Ocena vikenda je
  vsota tekem. Tekma med tednom šteje samo v sezonske številke.
- Izenačenje (razlika ≤ 0,10): več golov, manj kazenskih minut, več tekem s pozitivno oceno, nato ID (vedno isti izid).
- Kandidati so samo igralci s seznamov ekip (`roster.json`, brez oseb z `incognito`) in brez igralcev, skritih z
  `aktiven: false` v `src/content/igralci` (umaknjena privolitev, 20.7). Mladoletni so dovoljeni; brez letnika, šole in kontakta.
- Tekma med dvema našima ekipama (U17 A in B, 22. 12. 2026): vsak igralec šteje s strani svoje ekipe po `roster.json`
  (nasprotnik na kartici in utež zmage ali poraza).
- Omejitev: formula ne vidi obrambe igralcev v polju, zato branilec brez točk ne more biti MVP.

**Sprememba (26. 10. 2026, lastnik kluba in trener):** štejejo vse ekipe iz `src/config/ff.ts`, z isto formulo in brez
popravka za starost, ker člani igrajo veliko pogosteje. MVP je lahko tudi igralec U13. Kartica pokaže ekipo; vrstica
"Skupaj v sezoni" je za člana IFL, za druge njihovo tekmovanje (npr. DP U13). FloorballFlash ima gole, podaje in obrambe
po tekmah tudi pri mlajših (preverjeno na DP U13 2025/26). Statistika vseh tekem sezone pomeni do okoli 300 klicev na
teden (pavza 300 ms, 2–3 minute).

**Kartica (22. 12. 2026):** ob več tekmah je najprej seštevek vikenda ("10 golov, 2 podaji na 3 tekmah"), tekma brez
gola in podaje nima svoje vrstice, "Skupaj v sezoni" je za tekmovanje igralčeve najboljše tekme vikenda (prej prve).

**Kartica (23. 12. 2026):** naslov je "Igralec tedna" z imenom igralca; brez fotografije je na njenem mestu zelo velika
številka dresa iz `roster.json`.

**Ime (26. 10. 2026):** na strani "Igralec tedna" z ikono krone (SVG, rumena z obrobo kot žogica v logotipu, skrita
pred bralnikom zaslona; emoji ne, ker je na vsaki napravi drugačen). Računa se še vedno vikend. V kodi ostane ime `mvp`
(`mvp.json`, `fetch-mvp.ts`), objavljeni povzetki obdržijo "MVP vikenda".

**Podatki (preverjeno 29. 9. 2026; 23. 10. je FloorballFlash `playerStats` preimenoval v `fieldPlayerStats`, kar je od
4. 10. podiralo MVP s HTTP 422):** `fieldPlayerStats` in `goalieStats` z `baseFilter: { gameId, for: "Game" }` vrneta
vrstice ene tekme. Filter `teamId` ne deluje, zato se naši igralci izberejo po `roster.json`. Fotografija:
`https://storage.googleapis.com/floorballflash.appspot.com/images/crop/ratio3x4/960/<imageId>.jpeg` (tudi 240 in 480).

- `scripts/fetch-mvp.ts` teče za `fetch-ff.ts` v `npm run fetch:ff` (isti korak in commit v workflowu): statistika
  naših končanih članskih tekem, p₀ po tekmovanju, izbor, `src/data/ff/mvp.json` in fotografija v `src/data/ff/mvp/`
  (samo trenutni MVP). Piše samo ob spremembi; ob napaki ostanejo stari podatki in workflow ne pade.
- Kartica `src/components/MvpCard.astro` na naslovnici pod rezultati: naslov z imenom, fotografija,
  vikend, en odstavek za vsako tekmo ("Tekma proti FBC Borovnica: 2 gola, 1 podaja"; vratar: "25 obramb od 31 strelov
  (81 %)") in "Skupaj v sezoni IFL: …" (samo IFL, `SEASON_LABEL`, odločitev kluba 29. 9. 2026; brez tekme v IFL
  vrstice ni). Brez podatka se kartica ne izriše.
- Repozitorij je javen: fotografija ostane v zgodovini gita. Umik privolitve: 20.7.

**Narejeno:** `tests/mvp.test.ts` (primeri iz dokumenta, vikend, izenačenje, izločitev, slovenske oblike), kartica samo
ob podatku, `npm run verify` in `npm run test:a11y` zelena.

### 20.4 "Odigrano" pod tablo (potrjeno 29. 9. 2026)

Tekma izgine s table 3 ure po začetku. `SHOW_AFTER_START_MS` ostane (sicer bi sobotna tekma zakrila naslednjo).
Pod tablo se doda vrstica "Odigrano" z gumbom "Rezultat na FloorballFlash" za tekmo, ki se je končala (začetek + 3 h)
in ni starejša od 48 ur (`lastPlayed()` v `src/lib/upcoming.ts`, test v `tests/upcoming.test.ts`). Vrstico osvežuje
isti `setInterval` kot tablo. Ko je rezultat v deployu, vrstica izgine.

### 20.5 Tedenski povzetek (nedelja, samodejna objava)

**23. 12. 2026:** povzetek ostane tudi ob novicah z Instagrama (§6): med 1. in 16. 12. na Instagramu ni bilo objave, mlajših ekip pa
uvoz ne zajame. (26. 10. 2026 je bilo predvideno, da ga objave nadomestijo.)

**Odločitev kluba (29. 9. 2026): povzetek se objavi samodejno, brez pregleda, iz fiksne predloge. Brez AI**, ker API
stane. Samo dejstva: brez ocen ("odlična igra"), napovedi, citatov in lastnosti igralcev.

Cevovod v nedeljskem zagonu iz 20.2 (samo nedeljski cron, ročni zagon povzetka ne piše):

1. **Podatki** (`buildWeek` v `src/lib/week.ts`): tekme tedna (ponedeljek–nedelja, Ljubljana) z rezultati iz
   FloorballFlash, MVP iz 20.3 in tekme naslednjega tedna.
2. **Besedilo** (`templateSummary`): en stavek na tekmo po ekipah, MVP, nato "## Naslednji teden" z dnevom, datumom,
   uro, tekmovanjem, doma ali v gosteh in nasprotnikom (ali "Naslednji teden ni tekem.").
3. **Varovalka** (`verifySummary`): predloga mora prestati isto strogo preverjanje kot pisano besedilo. Vsak rezultat
   in izid, vsako število in ime iz podatkov, brez besed mnenja. Če ne prestane, se nič ne objavi (napaka v kodi).
4. **Objava** (`npm run week:publish`): `src/content/novice/<nedelja>-povzetek-tedna.md` z `vir: samodejno`, v istem
   commitu kot podatki iz 20.2, torej en deploy.

- Brez povzetka: teden brez odigranih tekem; tekma tedna se je začela, a v FloorballFlash še nima rezultata (raje nič
  kot napačno, opozorilo v GitHub Actions); novica je bila ročno urejena (`vir` ni več `samodejno`).
- Naslov "Povzetek tedna 21.–27. 9.", datum je nedelja, povzetek za kartico je prvi odstavek. Oznaka ekipe samo, ko
  je igrala ena ekipa.
- Naslovna slika: fiksna klubska grafika brez ljudi, `src/content/novice/img/povzetek-tedna.webp` (logotip na črni
  podlagi z vzorcem žogice, `node scripts/summary-cover.ts` iz tokenov). Samodejna objava ne izbira fotografij otrok.
- Instagram (slika ali objava) je opuščen 29. 9. 2026: registracija v Meta for Developers ne pošlje SMS kode na
  slovensko številko.
- Zamujen povzetek (22. 12. 2026): vsak nedeljski zagon napiše tudi manjkajoče povzetke zadnjih treh tednov
  (`missedWeeks`), brez igralca tedna. Izbrisana novica zato v treh tednih pride nazaj; namesto brisanja jo uredi.
  Starejši teden ročno: `WEEK_END=2026-09-27 npm run week:publish`, commit, push.
- Tekma s stanjem "Disciplinary" v FloorballFlash (rezultat je določila zveza) je končana; povzetek doda
  "(po odločitvi zveze)".
- Skill `.claude/skills/tedenska-novica/SKILL.md`, `week:collect` in `week:verify` ostanejo za ročno ali kasnejšo AI
  različico. Dejstva morajo biti enaka kot v predlogi.

**Narejeno:** vsako nedeljo po odigranih tekmah se objavi povzetek; brez tekem ni novice; tekma brez rezultata ustavi
objavo (test); podatki in povzetek sta en deploy.

### 20.6 Netlify krediti

Cene (Netlify docs, preverjeno 30. 9. 2026): uspešen produkcijski deploy 15 kreditov, promet 20 kreditov na GB,
2 kredita na 10.000 zahtevkov. Neuspela gradnja in vrnitev na prejšnji deploy (rollback) ne stane nič. Free ima 300
kreditov na obdobje in trdo mejo: ko zmanjka, so vse strani ekipe ustavljene ("Site not available") do novega
obdobja. Netlify pošlje e-pošto lastniku ekipe pri 50 %, 75 % in 100 %. Deploy Previews in branch deployi so
brezplačni, promet nanje se šteje. Krediti so na Netlify ekipo, ne na stran: druga stran v isti ekipi troši iste.

Teža strani (lokalni build, prvi obisk s praznim predpomnilnikom, besedilo stisnjeno z brotli, 30. 9. 2026):

| Stran | Telefon | Desktop | Zahtevki |
|---|---|---|---|
| `/` | 479 KB | 436 KB | 36 |
| `/tekme/` | 229 KB | 222 KB | 28 |
| `/novice/` | 882 KB | 524 KB | 31 |
| `/klub/` | 267 KB | 249 KB | 17 |

Datoteke v `/_astro/` imajo predpomnilnik za eno leto, zato ponovni obisk prenese skoraj samo HTML. Ocena: obisk
okoli 1 MB in 60 zahtevkov, torej okoli 32 kreditov na 1.000 obiskov.

Proračun na obdobje:

| Vir | Na obdobje | Krediti |
|---|---|---|
| Podatki nedelja in sreda, samo ob spremembi (povzetek v nedeljskem commitu) | do 9 deployev | do 135 |
| Promet | 1.000 obiskov | ~32 |
| Razvoj: združitev `razvoj` → `main` | 4 (enkrat na teden) | 60 |
| Rezerva: nujni popravek, več obiskov | | ~70 |

Pravila:

- Razvoj teče na veji `razvoj` z brezplačnim branch deployem (`razvoj--fbkloka.netlify.app`). Na `main` gre
  združitev največ enkrat na teden, med tednom (ne v nedeljo ali sredo, ko tečejo podatki).
- Pred združitvijo pogled v Netlify: Usage & billing > Credit balance (poraba in datum novega obdobja).
- Commit samo z docs, SPEC.md, CLAUDE.md, .github ali .claude ne sproži gradnje (`scripts/netlify-ignore.sh`). Širši
  seznam (tests, scripts, apps-script) 25.–30. 9. ne bi prihranil nobenega deploya, zato ostane tak.

Ko krediti zmanjkujejo (najprej prvo):

1. Nič več združitev na `main` do novega obdobja.
2. GitHub > Actions > fetch-floorballflash > Disable workflow: ni podatkovnih deployev, rezultati na strani zastarijo.
3. Netlify > Deploys > Stop auto publishing: po dokumentaciji potem stane samo objavljen deploy (Publish deploy).
4. Plan Personal: 9 $ na mesec, 1.000 kreditov.

Stanje 30. 9. 2026 (Usage & billing, obdobje 27. 9.–27. 10.): 14 produkcijskih deployev = 210 kreditov, promet
1,3 kredita (2.560 zahtevkov), ostane 88,7. Do 27. 10. so še štirje vikendi: sobota in nedelja bi stali do 120
kreditov, več kot ostane. Zato do 27. 10. ni združitev na `main` in podatki samo v nedeljo (odločitev 30. 9.: 4
deployi, 60 kreditov; sobotni rezultati so na strani v nedeljo zvečer). Sprememba samo v `.github` (npr. cron) ne
sproži gradnje, torej ne stane. Po 27. 10. se odloči, ali se sobota vrne (proračun zgoraj jo dopušča).

Obdobje 27. 9.–27. 10. 2026 je minilo brez ustavitve strani: poleg 14 deployev do 30. 9. še združitvi 1. 10. in 23. 10. ter
nedeljski deploy 25. 10. Od 27. 10. novo obdobje s 300 krediti. Sobotni cron ostaja izklopljen, dokler se ne odločimo
drugače (proračun zgoraj ga dopušča). Od 26. 10. ne sprožijo gradnje tudi `README.md` in `apps-script/`.

**Narejeno:** proračun zapisan; veja `razvoj` ima branch deploy; na `main` gre največ enkrat na teden.

### 20.7 Umik privolitve

Ena oznaka skrije igralca povsod na strani: `aktiven: false` v `src/content/igralci/<ime>.yaml`. Velja za sestavo
ekipe, vrstico "Kapetan" in za MVP, z njim tudi za tedenski povzetek. `MVP_EXCLUDED` je odstranjen (30. 9. 2026), da nista dva seznama.

Koraki ob umiku:

1. Decap → Igralci: igralec z odkljukanim "Prikazan na strani" (ali `src/content/igralci/<ime>.yaml` z
   `aktiven: false`). Ime točno kot na FloorballFlash; številka in pozicija sta obvezni, prepiši ju s strani ekipe.
   Na stran gre v nedeljo; ker je umik nujen, ga objavi ročni zagon workflowa (en deploy).
2. Sheet `Igralci`: `aktiven` na `FALSE` (plato in prevoz).
3. Če je trenutni MVP: `npm run fetch:ff` ali nedeljski zagon. Nov izbor zbriše njegovo fotografijo iz
   `src/data/ff/mvp/`.
4. Objavljeni povzetki z njegovim imenom (`src/content/novice/*-povzetek-tedna.md`): odstrani stavek z MVP in
   nastavi `vir: rocno`.
5. Ime in fotografija ostaneta v javni zgodovini gita. Prepis zgodovine je ločena odločitev.

Odprto pri klubu: kdo sprejme preklic (igralec ali starši) in ga vnese (`docs/04-odprto-pri-klubu.md`).
