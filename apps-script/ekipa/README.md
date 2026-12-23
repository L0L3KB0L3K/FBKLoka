# Plato in prevoz: Google Sheet in Apps Script

Zaledje za skriti strani `/ekipa/plato/` in `/ekipa/prevoz/` (SPEC.md §19). Vse je na **klubskem** Google računu, ne na osebnem.
Sheet se nikoli ne objavi na splet: v njem so imena mladoletnih igralcev. Podatki gredo ven samo prek Apps Scripta in samo z ekipno kodo.

Datoteke v tej mapi:

| Datoteka | Kaj dela |
|---|---|
| `Code.gs` | Spletna aplikacija (`doPost`), branje in pisanje Sheeta, dnevna osvežitev, `setup()` |
| `Rules.gs` | Pravila (kdo se lahko prijavi, zaseden plato, rok za odjavo) in oblika podatkov. Testirano v repozitoriju (`tests/ekipa-rules.test.ts`) |
| `Ff.gs` | Tekme in igralci s FloorballFlash |
| `appsscript.json` | Časovni pas, dovoljenja, nastavitve spletne aplikacije |

## Namestitev (enkrat, okoli 15 minut)

1. **Sheet.** Prijavi se v klubski Google račun. V Google Drive ustvari nov Google Sheet z imenom `FBK Loka – plato in prevoz`.
2. **Apps Script.** V Sheetu: **Extensions → Apps Script**. Odpre se urejevalnik, vezan na ta Sheet.
3. **Koda.** V urejevalniku:
   - izbriši vsebino datoteke `Code.gs` in prilepi vsebino `Code.gs` iz te mape,
   - z gumbom **+** dodaj datoteki `Rules.gs` in `Ff.gs` (tip *Script*) in prilepi vsebino,
   - **Project Settings** (zobnik) → **Show "appsscript.json" manifest file in editor**, nato prilepi vsebino `appsscript.json`.
4. **Ekipna koda.** **Project Settings → Script Properties → Add script property**: ime `TEAM_CODE`, vrednost štiri naključne besede
   (npr. `zelena palica hitri gol`, ne te). Koda je edina zaščita, zato naj bo dolga. Velike črke in presledki niso pomembni.
5. **Prvi zagon.** V urejevalniku izberi funkcijo `setup` in klikni **Run**. Google vpraša za dovoljenja (Sheet, zunanji klic
   na FloorballFlash, e-pošta ob napaki, sprožilec). Potrdi. `setup` ustvari zavihke, dnevni sprožilec ob 6.00 in napolni tekme
   ter igralce. Preveri zavihka `Tekme` in `Igralci`.
6. **Objava.** **Deploy → New deployment → Select type: Web app**. **Execute as: Me** (klubski račun), **Who has access:
   Anyone**. Kopiraj URL, ki se konča z `/exec`.
7. **Povezava s stranjo.** URL vpiši v `src/config/ekipa.ts` (`appsScriptUrl`) in pushaj. Stran je nato povezana.
8. **Deljenje.** V ekipno skupino pošlji povezavo `https://fbkloka.si/ekipa/plato/` in ekipno kodo. Na javni strani povezave ni.

Ko spremeniš kodo v urejevalniku: **Deploy → Manage deployments →** obstoječa uvedba **→ Edit** (svinčnik) **→ Version:
New version → Deploy**. URL ostane isti. **Ne** delaj nove uvedbe (New deployment): ta dobi nov URL, ki ga stran ne pozna
(29. 9. 2026 je nova uvedba vračala 404).

Po posodobitvi 23. 12. 2026 enkrat zaženi še funkcijo `refreshData`: v zavihek `Tekme` doda stolpec `drzava`.

## Zavihki v Sheetu

| Zavihek | Stolpci | Kdo piše |
|---|---|---|
| `Nastavitve` | `kljuc`, `vrednost` | Skrbnik |
| `Igralci` | `ime`, `aktiven`, `ffId` | Skript doda nove igralce iz FloorballFlash, skrbnik ureja `aktiven` |
| `Tekme` | `id`, `zacetek`, `tekmovanje`, `nasprotnik`, `doma`, `prizorisce`, `drzava` | Skript, vsak dan ob 6.00 |
| `Prijave` | `casovniZig`, `ime`, `tekmaId`, `vloga`, `akcija`, `status`, `razlog` | Skript ob vsakem kliku |

Nastavitve (`setup` jih vpiše sam):

| `kljuc` | Privzeto | Pomen |
|---|---|---|
| `competitionIds` | `738=IFL; 760=1. SFL` | Tekmovanja na FloorballFlash. **Vsako sezono nova številka.** |
| `teamNames` | `FBK Loka` | Ime naše ekipe na FloorballFlash |
| `odjavaRokUr` | `24` | Plato se lahko odjavi najkasneje toliko ur pred tekmo. `0` = do začetka tekme |
| `skrbnikEmail` | prazno | Kdo dobi e-pošto, če osvežitev ne uspe (prazno = lastnik računa) |

## Pravila (odločitve kluba, 28. 9. 2026, prevoz 23. 12. 2026)

- **Plato:** vse tekme članov (IFL in 1. SFL), doma in v gosteh. En igralec na tekmo, kdor prvi izbere, ga ima.
  Tekma, ki šteje za dve tekmovanji (dve številki v zavihku `Tekme`), je na strani enkrat: en plato, en števec.
- **Prevoz:** samo tekme v tujini (`drzava` ni `SI`). V Sloveniji je vožnja prekratka in ne šteje, tudi v števcu ne. Več voznikov na tekmo, ista oseba enkrat.
- **Kdo:** samo aktivni igralci iz zavihka `Igralci`, tudi za prevoz.
  Pozor: na uradnem seznamu so tudi mladoletni igralci. Če se tak igralec prijavi kot voznik, skrbnik njegovo vrstico nastavi na `preklicano`.
- **Števca:** štejejo samo tekme, ki so že bile.

## Popravki (skrbnik)

- Vrstice se nikoli ne brišejo. Za popravek v zavihku `Prijave` spremeni `status` (`OK` ali `preklicano`) ali `ime`.
  Stran spremembo pokaže v največ 60 sekundah.
- Igralec ni več v ekipi ali ne želi biti na seznamu: v `Igralci` nastavi `aktiven` na `FALSE`. Skript ga ne vrne nazaj.
- Zapisani so tudi zavrnjeni poskusi (`status` = `zavrnjeno`, `razlog`), napačna koda pa ne.

## Vsako sezono

1. Nova koda: **Project Settings → Script Properties → TEAM_CODE**. Pošlji jo v ekipno skupino.
2. Nova tekmovanja v `Nastavitve → competitionIds` (številke najdeš na FloorballFlash ali z `npm run scan:ff` v repozitoriju).
   Za spletno stran jih ločeno vpiši še v `src/config/ff.ts`.
3. Zavihek `Prijave` kopiraj v arhiv (nov zavihek ali nov Sheet) in ga izprazni do glave. Števca se začneta znova.

## Omejitve

- Kdor ima kodo, se lahko prijavi pod katerim koli imenom. Vse se zapiše s časom, zato skrbnik vidi, kaj se je zgodilo.
  Če bi prišlo do zlorab, lahko dodamo osebne PIN-e.
- Izmerjeno 30. 9. 2026: branje 1–4 s (hladen strežnik dlje), prijava ali odjava 4–6 s. Ponovni obisk takoj pokaže
  shranjen seznam in ga osveži v ozadju. Branje se na strežniku predpomni 60 sekund.
- Ob napaki FloorballFlash ostanejo stare tekme, skrbnik dobi e-pošto.
