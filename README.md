# Rallarringen

3D-värld av gatan Rallarringen i Växjö: gatuvy, julvy, bilspel och fler spel.

Projektet är i förberedelsefasen. Läs [docs/UNDERLAG.md](docs/UNDERLAG.md) för insamlat underlag.

- `data/hus.json`: hustyp, färg och detaljer per adress. Redigeras för hand.
- `data/karta.json`: geometri i meter, genererad ur OpenStreetMap.
- `scripts/bygg-karta.mjs`: bygger om `data/karta.json` och `docs/karta.svg`. Kör den efter ändringar i `hus.json`.
- `server/`: visar den färdiga sidan och håller den gemensamma topplistan. Körs i Docker på en Unraid, se [docs/DRIFT.md](docs/DRIFT.md).

Kartdata © OpenStreetMaps bidragsgivare, [ODbL 1.0](https://www.openstreetmap.org/copyright).
