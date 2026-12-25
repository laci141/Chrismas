# Starfall Sleigh: átadás (2026-12-25, Europe/Bucharest)

**Hol tartunk:** a játék kész, játszható és élesben fut. Félbehagyott munka nincs. Az utolsó munka a gáz elengedésekor és hátulról jött ütközéskor tapasztalt lefagyás javítása volt. **A következő munkát te választod, az ötletek az 1. rész végén vannak.**

| Mi | Hol |
| --- | --- |
| Játék | https://starfall-sleigh.laszlokasa6.workers.dev (a pull request összevonása után magától frissül, kb. 0,5–2 perc) |
| Repó (nyilvános) | https://github.com/laci141/Chrismas, éles ág: `main` |
| Szerver | Cloudflare Worker `starfall-sleigh`; a szobák Durable Objectben futnak (`worker/index.js`) |
| claude.ai oldal | Régi változat, nem frissítjük. A fenti cím az érvényes. |

## Így folytasd az új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/Chrismas` repót.
2. Írd be ezt:

```text
Olvasd el a CLAUDE.md és a docs/HANDOFF.md fájlt, aztán folytassuk a Starfall Sleigh játékot. Előbb git pull és git status. Mutasd meg, mi van hátra, és ajánld a következő munkát.
```

---

## 1. Ami még hátravan

**Csak te tudod ellenőrizni:**

- [x] FPS a saját telefonodon: 2026-12-24-én jónak találtad. Újra mérhető a menüben: `FPS: on`.
- [ ] Hangok: csengők, zene, az ajándék pukkanása. Itt nem lehet hangot hallani.
- [ ] Természetes-e az új vágta játék közben (a mozgóképes mintán jobbnak láttad).
- [ ] Túl nehéz-e megtalálni az arany ajándékot, és nem túl erős-e a hógolyó.
- [ ] Igazi online verseny két külön otthonból. Eddig két böngészővel ment, ugyanazon a gépen.
- [ ] Szellemfutam-link valódi csevegőappban: átmegy-e a teljes, kb. 1500 karakteres link.
- [ ] Valódi iPhone és Android telefon. A Firefox és a WebKit (a Safari motorja) Linuxon 2026-12-25-én hibátlan volt.

**Későbbi ötletek (nincs eldöntve):**

- [ ] Most nincs nyitott ötlet; a következőt te mondod

**Ha állítani kell valamin:**

| Mit | Hol |
| --- | --- |
| Hógolyó ereje, ideje, távolsága, védettség utána | `SLOW`, `REACH`, `PEACE` a `src/sim/gifts.js` fájlban; a lassítás mértéke a `0.55` a `sleigh.js` fájlban |
| Kék ajándék ideje, ajándéksorok száma, arany ajándék távolsága | `RUSH`, `ROWS`, `GOLD_AWAY` ugyanott |
| Knockout: körök, kapuk, rajthely | `LAPS`, `GATES`, `GRID` a `src/sim/race.js` fájlban |
| Szélárnyék ereje és távolsága | `WIND` a `src/sim/sleigh.js`, `DRAFT` a `src/sim/race.js` fájlban |
| Ugrás-jutalom | `FLIGHT`, `JUMP` a `src/sim/sleigh.js` fájlban |
| Völgyek: pálya, tó, szurdok, lavina helye | `PLANS` a `src/sim/valley.js` fájlban; a jég csúszóssága `ICE` a `sleigh.js` fájlban |
| Lavina ideje és ereje | `WARN`, `REST`, `LANE`, `HELD` a `src/sim/avalanche.js` fájlban |
| Ellenfelek szokásai | `strength` és `lane` a `src/sim/rivals.js` fájlban |
| Mennyire szoros befutónál jön célfotó | `CLOSE` a `src/main.js` fájlban |
| Gépi ellenfelek ereje | `LEVELS` a `src/sim/race.js` fájlban |
| Szán csúcssebessége | `TOP` a `src/sim/sleigh.js` fájlban, minden más követi (`PACE`); utána a `VERSION` emelkedjen a `duel.js` fájlban |
| Karácsony este ideje | `EVENING` a `src/sim/hunt.js` fájlban |
| Késés az online versenyben, ha ugrálnak a szánok | `LATE` a `src/sim/netrace.js` fájlban |
| Feladatok és szánszínek | `POOL` és `PAINTS` a `src/sim/missions.js` fájlban |
| Szellemkör linkjének pontossága és leghosszabb köre | `STEPS`, `LONGEST` a `src/sim/duel.js` fájlban; ha változik a pálya vagy a formátum, `VERSION` is emelkedjen |
| Kormány érzékenysége telefonon | `wheel` a `src/core/input.js`, a versenybeli segítség a `steady` a `src/sim/pilot.js` fájlban |
| Mit ad fel a `Low`, ha még mindig lassú | `LOW` a `src/render/world.js` fájlban |
| Mennyi szikla látszik | `smoothstep(.82, .66` a `src/render/ground.js`, a hósapka a tömbökön `smoothstep(.74, .92` a `rocks.js` fájlban |
| Ösvények helye | `LOOPS` és `CUTS` a `src/sim/valley.js` fájlban |

## 2. Kész munkák (2026-12-24)

| Commit | Mi készült el |
| --- | --- |
| `0fae99e` | Szabályok és tesztek grafika nélkül, behavazott képek |
| `c6124ee` | Játszható játék: Christmas Eve, Star hunt, Knockout race, Ghost lap |
| `84eb649` | Rénszarvas, szán és vezető 3D-ben, a te képeidből |
| `c1e4239` | Templom, faházak, bódék, karácsonyfa, fenyők, hegyek, ajándékok a képeidből |
| `ac46928` | Online verseny szobakóddal, legfeljebb 8 főnek; első éles változat |
| `aa71a10` | Az online próba az élő címet is tudja vizsgálni |
| `236df49` | Robbanó ajándékok, hógolyó, vízszintes Tejút, lassú fények |
| `21c513c` | 14 ösvény, 4 rövidítés, vezető fények, új térkép, napi feladatok, új vágta |
| `d789b29` | Szellemfutam küldése linkkel, visszavágó, erősebb kék szellem |
| `3074dbb` | Telefonos kormány, fektetett nézet, kevesebb rajzolás `Low` mellett, FPS-kijelző |
| `0f0e270` | `Gas` gomb: a szán csak nyomva megy, elengedve megáll |
| `c58c9b5` | Fele sebesség; a következő pont a térkép felett, a sebesség alatta |

## 3. Fontos tanulságok

- **Előbb mintakép, aztán kód.** A térkép csak a harmadik mintára lett jó. Mintán javítani sokkal gyorsabb, mint kész kódon.
- **Szín mellé minta is kell.** A világoskék és a világoszöld összefolyt. Most eltérő szín, vastagság és szaggatás különbözteti meg az utakat, és a térképen csak a csillag sárga.
- **Méréssel ellenőrizd a panaszt.** „A fények a pályán kívül vannak”: a csillagok 85%-a tényleg az úton kívül volt, átlagosan 60 méterre. Ezért lettek ösvények.
- **A sebesség nem FPS.** A lassabb szántól nem lesz több képkocka, csak könnyebb irányítani. Az FPS-t a kevesebb rajzolás növeli.
- **Telefonon valódi méretben próbálj.** A böngészősáv miatt fektetve csak kb. 300 képpont magas a kép, és a hüvelykujj lecsúszik a gombról.
- **2K kép elég.** Négynézetes képnél (oldal, felül, elöl, hátul) sima magenta háttér és kitöltött lap kell. A 4K nem ad többet.
- **Átszínezhető részt szürkén kérj.** A vezető kabátja ezért vehet fel nyolc színt.
- **Villogás:** legfeljebb 3 villanás másodpercenként a szabály (WCAG 2.3.1), a 3–30 közötti a veszélyes. Nálunk semmi nem villog: 1,5 mp felfénylés, 6 mp fény, 1,5 mp halványulás, 2 mp pihenő.
- **Természetes láb:** a láb a földön egyenletesen húz hátra, a levegőben behajlik, és lassabban ér előre. Az ingaszerű lengés gépiesnek látszik. A hát hajlása is sokat számít.
- **Online:** mindenki a saját szánját számolja, ezért a kormány sosem késik. A szerver csak továbbít. 20 bejövő üzenet számít egy kérésnek, így az ingyenes keretbe számítás szerint napi kb. 130 teli, 8 fős futam fér bele.
- **Új szabálynál az online versenyre is gondolni kell**, és a barátoknak frissíteniük kell az oldalt, mert a régi és az új változat nem érti egymást.

## 4. Megoldott hibák

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| A szán fának ütközve beragadt | Álló helyzetben nem tudott fordulni | Állva is fordul (`agile` a `sleigh.js` fájlban) |
| Az ég alig látszott | A sebesség-elmosás elhúzta a csillagokat, és a Tejútnak csak a sarka látszott | Az ég kimarad az elmosásból, a sáv vízszintesen fut körbe |
| Függőleges vágás az égen, amíg a csillagok visszatérnek | A foltok mintája képszelvényenként újrakezdődött | A minta az irányból készül (`piece` a `sky.js` fájlban) |
| A rénszarvas lába gyorsításkor kapkodott | A lépés üteme a teljes megtett útból és a pillanatnyi sebességből szorzódott | Az ütem lépésről lépésre gyűlik (`stride` a `sleighs.js` fájlban) |
| Foltos piros kabát | A világos szürke szövet prémnek látszott | A maszk a szín melegségét is nézi, elmosva |
| A tetőkön pikkelyes minta | A hófolt a kép széléről vett mintát | Egy tiszta hófolt mindegyikhez (`SNOW` a `buildings.js` fájlban) |
| A karácsonyfa égői függőleges csíkokba álltak | A szögosztás és az öt szín együtt ismétlődött | Aranyszög (2,4 rad) |
| Telefonon magától ment a szán, a Boost nem reagált | A gázt a játék adta, a lejtőn gurult, az üres Boost pedig nem szólt | `Gas` gomb, elengedve megáll és áll, az üres Boost halvány és kiírja |
| Telefonon elengedte a kormányt | Ha a hüvelykujj 14 képponttal lecsúszott a gombról, a kormány nullára ugrott | Az ujj a felemelésig kormányoz, és arányosan (`wheel`) |
| Fektetett telefonon kilógott a menü | Középre igazítva a teteje a képernyő fölé ment, és görgetni sem lehetett | Kéthasábos menü, `safe center`, `pan-y` |
| Telefonon akadozott, `Low` mellett is | Képkockánként 642 ezer háromszög és 11 élő üvegelmosás; 10 FPS alatt a lassulásfigyelő nem indult el | `Field`, csempézett talaj, könnyű modellek, elmosás nélküli panelek, `Pace` |
| Örökre a betöltő képernyőn maradt | Ha a betűtípus, a three.js vagy egy kép nem jött meg, semmi nem szólt | Újrapróbálás, időkorlát a betűkre, érthető szöveg és `Try again` gomb (`loading` az `index.html` fájlban) |
| Kis telefonon egymásra lógtak a panelek | A bal felső panel szélességét a szöveg szabta meg | Legnagyobb szélesség és külön szabály 365 képpont alatt |
| Verseny közben egy pillanatra megállt a kép | A könnyebb képhez a játék 22–31 rajzolóprogramot épített újra | Menet közben semmi nem épít programot, `World.warm()` előre elkészíti; `freeze.cjs` számolja |
| Kilökve, orral a fának a szán gázra sem indult | Egyenes kormánnyal a fának húzott | Magától a szabad oldal felé fordul (`wall` a `sleigh.js` fájlban) |
| Hátulról belementek az álló játékosba | A gépi ellenfél nem nézte a lassabb szánt maga előtt | Kikerüli (`_around` a `race.js` fájlban) |
| Célfotó után ott maradt az eredmény | A `#done.pictured` szabálya a rejtett panelt is megjelenítette | Csak az eredmény képernyőjén érvényes |
| 404 az élő címen | A repó még nem volt bekötve, és a Cloudflare `chrismas` nevet ajánlott | Project name: `starfall-sleigh`, üres build, `npx wrangler deploy` |

## 5. Tudnivalók a munkához

- **Próbák:** a böngészős próbákból egyszerre legfeljebb három fusson. Az `online.cjs race` egyedül fusson, mert túlterhelt gépen időtúllépéssel leáll, pedig nincs hiba.
- **Élő cím próbája:** `NODE_USE_ENV_PROXY=1 node tools/check/online.cjs race <mappa> https://starfall-sleigh.laszlokasa6.workers.dev/`. A címet a felhős környezetben engedélyezni kell; a Default környezetben már engedélyezve van.
- **Helyi szerver szobákkal:** `npm install`, majd `npm run online`.
- **Python-eszközök:** `numpy scipy pillow scikit-image fast-simplification opencv-python-headless` kell hozzájuk.
- **`tools/make-snow.py`:** a `touge-night` és az `ashfall` repó mappáját is kéri, mert onnan jön a cédrus, a favázas ház és a hordó.
- **Képek joga:** a kód MIT, a képek nem (`ASSETS-LICENSE.md`). A hordó képe a privát Ashfall repóból való, itt már nyilvános.
- **Képpromptok:** `docs/image-prompts.md`, mintának új képekhez.
