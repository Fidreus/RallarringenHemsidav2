# Rallarringen

Gatan Rallarringen i Växjö i 3D, på [rallarringen.se](https://rallarringen.se): på sommaren, på vintern, i jul och på nyår, med liv på gatan, ett gokartspel och ett snöbollskrig.

Sidan väljer årstid själv: jul från första advent till och med 13 januari, och däremellan nyår från 29 december till och med 1 januari, med fyrverkerier och nedräkning till tolvslaget. Från 14 januari till sista februari är det vinter, och resten av året sommar. `?lage=sommar`, `?lage=vinter`, `?lage=jul` och `?lage=nyar` (eller `#sommar` och så vidare) visar en viss årstid när som helst. `?klocka=2026-12-31T23:59:30` låtsas att sidan öppnades just då.

Med ett husnummer efter adressen, som [rallarringen.se/40](https://rallarringen.se/40), visas hela gatan först och sedan åker kameran ner till det huset. Det går med alla husnummer på gatan, och tillsammans med en årstid: `/40?lage=sommar`.

`npm ci` och `npm run dev` startar sidan på http://localhost:5173/. `npm run build` kontrollerar typerna och bygger den.

- [docs/BYGGDELAR.md](docs/BYGGDELAR.md): hur världen är byggd, hur nyår fungerar och alla prov.
- [docs/LOKALT.md](docs/LOKALT.md): så görs en egen dator i ordning för att bygga vidare och köra proven.
- [docs/SPEL.md](docs/SPEL.md): gokartspelet och topplistan.
- [docs/SNOKRIG.md](docs/SNOKRIG.md): snöbollskriget, som på sommaren är ett vattenkrig.
- [docs/GATAN.md](docs/GATAN.md), [docs/HUSEN.md](docs/HUSEN.md) och [docs/UNDERLAG.md](docs/UNDERLAG.md): gatan, husen och underlaget de är mätta ur.
- `data/hus.json`: hustyp, färg och detaljer per adress. Redigeras för hand.
- `data/karta.json`: geometri i meter, genererad ur OpenStreetMap.
- `scripts/bygg-karta.mjs`: bygger om `data/karta.json` och `docs/karta.svg`. Kör den efter ändringar i `hus.json`.
- `server/`: visar den färdiga sidan och håller den gemensamma topplistan. Körs i Docker på en Unraid, se [docs/DRIFT.md](docs/DRIFT.md).

Kartdata © OpenStreetMaps bidragsgivare, [ODbL 1.0](https://www.openstreetmap.org/copyright).
