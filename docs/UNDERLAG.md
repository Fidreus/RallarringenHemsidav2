# Underlag: Rallarringen i 3D

Insamlat 2026-12-22, kompletterat 2026-12-23 med mått ur drönarfilmen. Avlästa färger syns i [karta.svg](karta.svg). Data ligger i [`data/hus.json`](../data/hus.json) och [`data/karta.json`](../data/karta.json).

## Platsen

- Farmen, Hovshaga, Växjö (352 65). Mitt på gatan: 56.912° N, 14.801° Ö. Markhöjd cirka 177–179 m enligt en grov europeisk höjdmodell (25 m rutor).
- Gatan är 619 m lång enligt OpenStreetMap: infart från Kungsgårdsvägen, en triangel i mitten, en stump mot Domfällevägen i nordväst och en återvändsgata med vändplan i nordost. Asfalt, 30 km/h.
- 39 adresser: nr 1–7 (udda) och 2–70 (jämna).
- I triangelns spets mot söder ligger en gemensam gräsyta med höga björkliknande träd, stenar och en grusad uppställningsplats.
- Gång- och cykelvägen öster om gatan går på gamla järnvägen Växjö–Hultsfred–Västervik. Namnet Rallarringen passar bra ihop med det. Ett ånglok kan bli en rolig detalj.
- Runt om: skogsdunge och jordvall mot Kungsgårdsvägen i väster, slänt och Domfällevägen i norr, rondell i nordväst, svarta låga radhus och barrskog i öster.

## Husen

Alla hus är från samma tillverkare men har olika utbyggnader och färger (uppgift från boende). Det gör att vi kan bygga **en parametrisk husmodell** och variera den per adress.

| Typ | Antal | Beskrivning | Fotavtryck |
|---|---|---|---|
| A | 29 | 1½ plan, sadeltak, tvärställd frontespis med stort treluftsfönster mot gatan, garage eller carport på sidan | cirka 141–172 m² + 25–55 m² garage |
| B | 7 | 1 plan med korsande sadeltak (5, 12, 32, 36, 44, 46, 48) | cirka 206–229 m² |
| C | 3 | Flerbostadshus i ett plan (2, 4, 6) | cirka 350–398 m² |

Gemensamt i fotona:

- Rödorange tvåkupiga takpannor och breda vindskivor, oftast vita. Svarta eller röda skorstenar. Många har takfönster eller takkupa.
- Stående träpanel med lockläkt, vita knutar och foder, vita hängrännor och stuprör.
- Entrén ligger under frontespisens utkragade tak, som bärs av en stolpe i hörnet.
- Gråmelerad betongmarksten på uppfarterna, låga blockstensmurar, klippta häckar, soptunnor, låga husnummerskyltar.

Mått för typ A: huskroppen är cirka 10,5 × 12 m och garaget cirka 3,5 × 10,5 m (OpenStreetMap). Höjderna är uppmätta i foton och film, se `src/varld/hus/matt.ts`.

Byggår: 2003 för nr 16 och 2004 för nr 14 enligt mäklarsidor. Sökträffar anger 2003 för nr 12 och 2004 för nr 8.

Avvikelser mot bilderna: **nr 68 är svart i dag**, inte röd, och **nr 10 och 12 är vita**. Nr 20 och 22 har fått solceller, och nr 20 pool, efter översiktsfotot.

## Källor

| Källa | Ger | Får användas i sajten? |
|---|---|---|
| OpenStreetMap | Husgrunder, entréer, garage, vägar | Ja, med texten "© OpenStreetMaps bidragsgivare" (ODbL) |
| Era drönar- och kvällsbilder | Färger, fasader, material, stämning | Som referens, i [referens/](referens/). Personen på drönarbilden är pixlad. Bilarna tillhör nr 66, som har godkänt det. Lägg inte ut bilderna på sajten utan att fråga |
| Lantmäteriet, ortofoto 16 cm från 1 juli 2025 | Tomter, häckar, uppfarter, träd | Nedladdningsprodukten: CC BY 4.0. Hittills bara använt som referens |
| Lantmäteriet, markhöjdmodell (mars 2026) | Exakt marknivå, vallar och slänter | CC BY 4.0, kräver konto |
| Lantmäteriet, Laserdata Skog (mars 2026) | Takhöjder och trädhöjder | CC BY 4.0 med extra villkor för personuppgifter, kräver konto |
| Google Maps | Kartan visar Street View på nästan hela gatan, men bilderna gick inte att ladda härifrån | Nej, bara att titta på |
| Poly Haven, ambientCG | Asfalt, takpannor, panel, gräs, snö, himlar, gran och tall | Ja, CC0 |

Filer att hämta hos Lantmäteriet (dl1.lantmateriet.se):

- Mark: `hojd/data/grid/mhm/63_4/m630_48.tif` (227 MB)
- Laser: `hojd/data/pointcloud/sls/26a023/y26a023-63075_4875_25.copc.laz` (91 MB)

## Teknik

- **Vite, TypeScript och Three.js, med React för knappar och menyer.** Världen är en egen modul utan React (`src/varld`) som alla lägen delar: promenadvy, gokart, jul och framtida spel.
- **WebGL 2 som standard, WebGPU som val (`?webgpu` i adressen).** Koden är gemensam. WebGPU går inte att köra i byggmiljön och är därför otestat tills någon provar i en vanlig webbläsare.
- **Tre kvalitetsnivåer** (`lag`, `mellan`, `hog`) som väljs automatiskt och sänks om bilden hackar.
- **Husen byggs i kod** ur uppmätta data. En färgändring är en rad i en fil. Se [GATAN.md](GATAN.md), [HUSEN.md](HUSEN.md) och [BYGGDELAR.md](BYGGDELAR.md).
- Provbiten med nr 66 och gatan utanför är provkörd på dator och mobil och flyter bra (december 2026).

## Uppmätt ur drönarfilmen och fotona (december 2026)

- **Markhöjder** (`data/matning/niva.json`): gatan är nästan plan i norr och stiger cirka 1,5 m från nr 66 till infarten. Nr 68 ligger cirka 0,8 m högre än nr 66 och nr 70 ytterligare cirka 0,7 m. Östra sidan (8-22) är uppskattad.
- **Husen** (`data/matning/fasader-*.json`): 307 fönster, dörrar och portar, med läge, mått, spröjs och foder. De som är märkta `sakerhet: lag` är antagna, främst ytterdörrar som skyms.
- **Tomterna** (`data/matning/tomter-*.json`): tak, ytor, häckar, staket, träd och buskar ur ortofoto, foton och film.
- Filmen är från april 2017 och fotona från 2017-2021. Hus kan ha målats om eller byggts ut sedan dess.

## Julvyn

Vid midvinter står solen som högst knappt 10° över horisonten i Växjö och är uppe ungefär 08:40–15:20. Det ger långa skuggor, varmt sidoljus och lång blå skymning. Förslag: snö på tak och häckar, snöfall, ljusslingor, adventsstjärnor och ljusstakar i fönstren, gran på gemensamma ytan, rök ur skorstenarna.

## Integritet

Sajten bör inte visa namn, registreringsskyltar eller igenkännbara personer, och bilar bör sakna skyltar. Undantag i modell: på uppfarten till nr 66 står en röd Tesla Model 3 Performance och en vit Tesla Model Y Juniper (bilarna på fotona är gamla). På beställarens önskan står också bilar av samma sort och färg som grannarnas hos nr 8, 12, 14, 22 och 38, med tomma skyltar (`src/varld/bilar/platser.ts`). Stäm gärna av med grannarna innan den blir offentlig.

## Saknas

1. Hustillverkare och modellnamn, helst planritning och fasadritning med mått.
2. Foton i ögonhöjd av varje hus från gatan, i mulet väder. Baksidor bara om de ska synas nära.
3. Närbilder av fasadpanel, takpannor, marksten, lyktstolpe, brevlådor och gatuskylt.
4. Gemensamma ytan från flera håll, och gatan med snö och julbelysning om sådana bilder finns.
5. Rättningar av färgerna på kartan. Osäkra: 2, 4, 6, 8, 70.
6. Vad som ändrats sedan 2017-2021: omålade hus, nya uterum, plank och häckar.
