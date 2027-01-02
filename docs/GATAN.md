# Resten av gatan

Hela Rallarringen: 39 hus, tomter, häckar, vägen, lyktstolpar, triangeln i mitten och julen på hela gatan. Nr 66, 64 och 68 med gatan utanför finns redan i full detalj (provbiten). Det här dokumentet är avtalet för resten.

**Målet:** varje granne ska känna igen sitt hus när man går, eller kör gokart, förbi på gatan. Det mest verklighetstrogna vi kan få i en webbläsare, och ändå flyt på en vanlig mobil.

## Underlag i koden

| Fil | Innehåll |
|---|---|
| `src/varld/gata/data.ts` | Alla mått, typade: `HUSA`, `HUSB`, `TOMTER`, `GEMENSAMT`, `iVarlden(plats, X, Z)`, `ruta(x, z)` |
| `src/varld/gata/hojd.ts` | `hojd(x, z)`: markens höjd i världen. Allt som står på marken ska stå på den |
| `src/varld/gata/vall.ts` | Vallen mot Kungsgårdsvägen bakom nr 60 till 70 och den lägre på andra sidan vägen, som räknad form ovanpå mätnätet. Ingår i `hojd(x, z)`; `grundhojd(x, z)` är marken utan den, för kameror som flyger högt. `ovardat(x, z)` säger var gräset växer fritt |
| `src/varld/gata/stodmur.ts` | Jorden bakom stödmuren vid nr 5, i jämnhöjd med krönet. Ingår i `hojd(x, z)`. Den som ritar marken tar `hojdMark(x, z, fran)`, där stigningen ligger inne i muren |
| `src/varld/gatukant.ts` | Gatans kant: `sdGata(X, Z)` är meter till asfaltens kant (negativt på asfalten), `motKanten(x, z)` detsamma i världen, och `franGatan(p, minst)` flyttar ut något som står för nära. Gemensam för marken, spelet och prylarna |
| `docs/HUSEN.md` | Egenheter per hus i ord. Läs husets rader innan du bygger det |
| `data/matning/` | Råa avläsningar. Ändras de: kör `python3 verktyg/gata_data.py` och `verktyg/gata_hojd.py` |

Husen ställs på `niva` (golvets marknivå), marken runt om på `hojd`. Skillnaden är liten men sockeln ska gå ner under marken (dra den minst 0,5 m nedåt), så att inget svävar.

## Gatans kant

Tomterna går i en rak linje mot asfalten, utan kantsten. Häckar, plattor och gräs går ända fram. Bara ön i mitten har en remsa armerat gräs längst ut, där det parkeras: hålsten med jord, mossa och kort gräs i hålen (`armering` i `mark/ytor.ts`). Stenen ligger bar i hörnet vid nr 5, och på resten av remsan har den vuxit igen. Framför uppfarterna och den låga muren på nr 5 och 7 är det asfalt.

Runt hörnet vid nr 5 och längs häckarna i norr står en stödmur av staplade betongstenar innanför remsan, och häcken och planket står uppe på den. Linjen och antalet skift är avlästa i foto och står som `stapelsten` i `data/matning/fasader-norr.json`. Ändras de följer jorden, häcken, staketet och hindren med.

- Kanten står i `data/matning/gatukant.json`: hörn med rundning, och raka linjer emellan. Ska den flyttas ändras den där, och sedan körs `python3 verktyg/gata_data.py`. Då dras tomternas ytor, häckar, staket och murar till kanten (`verktyg/gata_kant.py`), och `--flyttat` skriver ut hur långt varje sak flyttades.
- Rita aldrig en egen kant. Fråga `gatukant.ts`, annars blir den vågig igen: förr räknades den ur kartans mittlinje, och tomternas ytor slutade olika långt från den.
- Asfalten är ungefär 5,4 m bred. Flyttas kanten behöver filerna (`liv/vagar.ts`), klipparens väg (`liv/klippning/`), den plogade linjen (`mark/plogfri.ts`), snötjockleken under julsakerna (`gata/jul/platser.ts`) och platserna längs varvet i `spel/gokart/bana.ts` ses över. Flyttas banan byts också siffran i spökets nyckel (`spel/gokart/lager.ts`), så att gamla spöken inte kör genom halmbalarna. Proven säger till om det mesta.

## Delarna

Varje del är en funktion `(ctx: Sammanhang) => Del | Promise<Del>` i en egen mapp under `src/varld/gata/` med en `studio.ts` som visar den för sig. Ingen del ändrar filer i en annan mapp.

| Mapp | Funktion | Vad |
|---|---|---|
| `mark/` | `skapaGatumark` | All mark utanför den färdiga ytan runt 66: gata, uppfarter, gångar, gräs, rabatter, grus, trall, snö, plogkanter |
| `husA/` | `skapaHusA` | De 26 husen av typ A |
| `husB/` | `skapaHusB` | Husen av typ B och C, bodar, och de grå radhusen och villorna runt om |
| `vaxter/` | `skapaGatuvaxter` | Häckar, träd, buskar, gräs nära kameran |
| `prylar/` | `skapaGatuprylar` | Lyktstolpar, staket, murar, stenblock, brevlådor, elskåp, skyltar, bord i triangeln. Trädgårdarna bakom husen (damm, växthus, klätterställning, odlingslådor, pergola) ligger i `tradgardar.ts` |
| `jul/` | `skapaGatujul` | Julpynt på hela gatan |

`src/varld/gata/index.ts` sätter ihop dem (skrivs sist).

## Regler

- **Rutor:** slå ihop geometri per material och ruta (`ruta(x, z)`, 50 m), så att det som är utom synhåll inte ritas. Upprepade saker blir `InstancedMesh`, också per ruta. Sätt rätt `boundingSphere`.
- **Budget** (hela delen, trianglar / ritanrop): mark 60 000 / 6 i `lag`, 250 000 / 10 i `hog`. HusA 260 000 / 50 och 800 000 / 60. HusB 80 000 / 30 och 220 000 / 40. Växter 160 000 / 40 och 700 000 / 60. Prylar 50 000 / 25 och 200 000 / 40. Jul 50 000 / 20 och 200 000 / 30.
- **Bygget** får ta högst ungefär 400 ms per del på huvudtråden i `hog`, annars delas det upp med pauser.
- **Färg, ljus och snö** läses från `miljo.ts`: `uSno`, `uNatt`, `uTid`, `uVind`. Allt ska fungera i alla lägen däremellan, för bytet tonas.
- **Lampor** är självlysande glas och ett skensprajt. Inga riktiga ljuskällor per lampa.
- **Material** delas. Nya shaders kostar laddtid: högst ett par nya per del. Skuggor kastas av det som är stort nog att synas.
- Allt ska tåla att kameran kommer inom 3 meter på gatusidan, och inom 10 meter på baksidorna.
- **Inget personligt:** inga namn, bilar som liknar grannars, registreringsnummer, husdjur eller människor. Husnummer på väggen går bra. Undantag: bilarna i `src/varld/bilar/platser.ts` (nr 8, 12, 14, 22 och 38), som beställaren har bett om. De har tomma skyltar och inga märken. Fotona är underlag för mått, de får aldrig användas som textur eller läggas i projektet.
- Koden är på svenska och tät som resten av projektet. Kommentera varför, inte vad.

## Prova

Studion: `node verktyg/foto.mjs` och `verktyg/serie.mjs` (se början av filerna). Ta små bilder (960x540) och få, datorn delas av många. Jämför med fotona i arbetsmappen, aldrig med minnet.
