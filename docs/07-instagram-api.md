# Instagram: povezava s spletno stranjo

Stanje: 23. 12. 2026. **Povezava deluje.** Vsako nedeljo gredo nove objave računa `fbk_loka` med novice (SPEC §6).

**Za tistega, ki objavlja:** na stran gre samo objava z oznako `#fbkloka`. Brez oznake ostane samo na Instagramu. Oznake ne dodajaj
objavam s fotografijami otrok, dokler klub ne potrdi soglasij staršev za spletno stran.

Ta datoteka ne vsebuje žetonov ali gesel. Žetona nikoli ne piši vanjo, v Git, v klepet, na sliko ali v navadno e-pošto.

## Kako je nastavljeno

| Del | Kje | Vrednost |
|---|---|---|
| Portfelj | business.facebook.com | "Rok Ritonja"; v njem sta Facebook stran in Instagram kluba |
| Aplikacija | developers.facebook.com | "Loka spletna stran", vrsta Podjetje, način **Development** |
| Sistemski uporabnik | Settings > Users > System users | `spletna-stran`, vloga Employee |
| Njegove pravice | Assigned assets | aplikacija: polna; `fbk_loka`: samo Vsebina; Facebook stran: nič |
| Žeton | Generate token | dovoljenje samo `instagram_basic`, potek Never |
| Skrivnosti | GitHub > Settings > Secrets and variables > Actions | `IG_ACCESS_TOKEN`, `IG_USER_ID` |

Zakaj sistemski uporabnik in ne "API setup with Unified login": predloga tam zahteva tudi `instagram_manage_messages`,
torej branje zasebnih sporočil kluba. Stara pot "Instagram Login" za nove aplikacije ni več na voljo.

## Preizkus

GitHub > Actions > `instagram-test` se zažene ob spremembi skripte na veji `razvoj` in samo izpiše, katere objave zadnjih 14 dni bi
šle med novice. Pravi uvoz je korak "Instagram posts" v `fetch-floorballflash` (nedelja ali ročni zagon na `main`).

## Če neha delovati

| Znak | Kaj narediti |
|---|---|
| Koda 190 (žeton ni veljaven) | System users > `spletna-stran` > Generate token, samo `instagram_basic`, nato zamenjaj `IG_ACCESS_TOKEN` |
| Koda 10 ali 200 (ni pravic) | Preveri, ali ima `spletna-stran` pri `fbk_loka` še pravico Vsebina |
| Žeton je kdo videl | System users > `spletna-stran` > **Revoke tokens**, nato ustvari novega |

## Česa ne delati

- Aplikacije ne preklopi v **Live** in je ne pošiljaj v App Review.
- Žetonu ne dodajaj dovoljenj (sporočila, komentarji, objavljanje, oglasi).
- Ne deli gesla računa `fbk_loka`. Ta račun ima poln dostop do portfelja, zato naj ima dvostopenjsko prijavo.

## Tveganje

Portfelj je vezan na eno osebo. Poln dostop imajo trije računi: Rok Ritonja, Maj Oman in `fbk_loka` (23. 12. 2026).
