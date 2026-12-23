# Instagram: povezava s spletno stranjo

Stanje: 23. 12. 2026. **Povezava deluje.** Skripta `scripts/fetch-ig.ts` prebere zadnje objave računa `fbk_loka` in jih
samo izpiše. Kaj se zapiše na stran in kam, še ni odločeno (SPEC §6).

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

Zažene se sam ob spremembi skripte na veji `razvoj` (GitHub > Actions > `instagram-test`). Nič ne zapiše.
23. 12. 2026: dovoljenji `instagram_basic` in `public_profile`, 151 objav na računu, prebranih 12, slika se prenese.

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
