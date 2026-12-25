# Starfall Sleigh: tesztjelentés tényleges futtatással

**Dátum:** 2026-12-25 · **Vizsgált kód:** `d2f34b5` (javítás előtt) és a javított változat

Az első jelentés (ugyanezen a napon) csak az oldal szövegét tudta beolvasni, ezért a legtöbb pontja „Nem ellenőrzött” volt. Itt ugyanaz a tesztterv **ténylegesen lefutott**.

## 1. Összefoglaló

- A tesztterv gépen (PC), mobilon és online minden pontja átment a javított változaton.
- Hat valódi hibát találtam és javítottam. Mindegyikhez van tartós próba.
- **Nem ellenőrzött:** valódi telefon, valódi Safari, hang, tényleges FPS, két külön otthon hálózata.

## 2. Talált és javított hibák

| Súly | Hiba | Ok | Javítás |
| --- | --- | --- | --- |
| P0 | Örökre a betöltő képernyőn maradt, ha a betűtípus, a three.js vagy egy kép nem érkezett meg | Nem volt hibafigyelés, időkorlát, újrapróbálás | Minden fájlra három próbálkozás, a betűkre legfeljebb 2,5 mp várakozás, érthető szöveg és `Try again` gomb |
| P1 | Hiányzó képnél a játék WebGL-hibát írt ki | Egyetlen szöveg volt minden hibára | Külön szöveg a hálózatra és a WebGL-re |
| P1 | 320 képpont széles telefonon a menü teteje nem volt elérhető, 320–390 között panelek lógtak egymásra | A menü felfelé lógott ki, a bal panel szélességét a szöveg szabta meg | Görgethető menü, legnagyobb szélesség, külön szabály 365 képpont alatt |
| P2 | 900–1024 képpont széles ablakban a feladatok eltakarták a billentyűk listáját | A lista nem hagyott helyet | A lista keskenyebb |
| P2 | Tiltott vágólapnál a meghívó linkjét nem lehetett kimásolni | A link a gomb feliratába került | Kijelölt szövegmező, telefonon megosztás menü |
| P2 | Megszakadt hálózatnál percekig nem derült ki, hogy vége, és újra be kellett írni a kódot | A böngésző későn zárja a kapcsolatot | Azonnali jelzés, a kód beírva marad, a `Join` visszavisz |

## 3. Eredmények

**Gép (Chromium, 1366×768)**

| Pont | Eredmény |
| --- | --- |
| PC-01 betöltés, hiányzó betűk, nincs WebGL | Átment (javítás után) |
| PC-02, PC-03 indítás, WASD és nyilak | Átment |
| PC-04 drift, PC-05 boost, PC-06 vissza a pályára | Átment |
| PC-07 térkép, PC-08 szünet, PC-09 újraindítás, PC-10 teljes képernyő | Átment |
| PC-11 ablakméretek: 1920×1080, 1024×768, 900×600, 700×900, 500×600 | Átment (javítás után) |
| PC-12 másik ablak, elrejtett oldal | Átment |
| PC-13 névmező | Átment |
| PC-14 szoba, PC-15 meghívó link | Átment (javítás után) |

**Mobil (Chromium, érintéssel)**

| Pont | Eredmény |
| --- | --- |
| MOB-01, MOB-02, MOB-11: 320×480, 320×568, 360×640, 360×800, 390×844, 412×915, 667×320, 800×300, 844×390, 768×1024 | Átment (javítás után) |
| MOB-03 Gas, MOB-04 Brake, MOB-05 Drift, MOB-06 Boost | Átment |
| MOB-07 Gas és Drift, Gas és Boost egyszerre | Átment |
| MOB-08 húzás nem görgeti az oldalt, MOB-09 képernyő-billentyűzet, MOB-10 hívás | Átment (utánozva) |
| MOB-12 hiányzó vagy lassú fájlok | Átment (javítás után) |

**Online (a valódi szerverkód helyben)**

| Pont | Eredmény |
| --- | --- |
| Hibás kód, túl rövid kód, harmadik játékos linkkel | Átment |
| Megszakadó kapcsolat verseny közben, visszacsatlakozás | Átment (javítás után) |
| 8 játékos befér, a 9. nem | Átment |
| Verseny végig, a házigazda kilép | Átment |

**Böngészők**

| Böngésző | Eredmény |
| --- | --- |
| Chromium | Minden pont átment |
| Firefox 162 (Linux) | Átment: menü, verseny `High` és `Low`, billentyűk, szünet, egy kör, kihívás-link; a konzol üres |
| WebKitGTK 2.52.6 (a Safari motorja, Linux) | Ugyanaz, átment; a konzol üres |
| Safari iPhone-on és Macen, Chrome valódi Androidon | Nem ellenőrzött, nincs hozzá eszköz |

## 4. Így ismételhető

| Parancs | Mit néz |
| --- | --- |
| `npm test` | 36 szabály-teszt |
| `node tools/check/plan.cjs pc`, `phone`, `sizes`, `loading` | A tesztterv PC- és MOB-pontjai |
| `node tools/check/online.cjs server`, `room`, `race` | Szobák, meghívó, kapcsolat, verseny |
| `xvfb-run -a python3 tools/check/engines.py firefox`, `webkit` | A másik két böngészőmotor (a szükséges csomagok a fájl elején) |

## 5. Ami csak kézzel ellenőrizhető

- [ ] iPhone Safari: indul-e, működik-e a kormány és a `Gas` egyszerre
- [ ] Hangok
- [ ] Online verseny két külön otthonból
- [ ] Meghívó és kihívás linkje valódi csevegőappban
