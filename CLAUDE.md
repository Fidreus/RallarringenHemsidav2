# Rallarringen

Gatan Rallarringen i Växjö i 3D: sommar, vinter, jul och nyår, liv på gatan, ett gokartspel och ett snöbollskrig. Ligger på https://rallarringen.se. Ägaren bor på gatan och skriver svenska. Svara på svenska, kort och utan tekniska ord som inte behövs. All kod, alla kommentarer och dokument är också på svenska.

Läs först den del du ska ändra i [docs/BYGGDELAR.md](docs/BYGGDELAR.md) (världen, nyår, proven), [docs/SPEL.md](docs/SPEL.md) (gokarten och topplistan) eller [docs/SNOKRIG.md](docs/SNOKRIG.md) (snöbollskriget). Hur en egen dator görs i ordning står i [docs/LOKALT.md](docs/LOKALT.md), och driften på Unraid i [docs/DRIFT.md](docs/DRIFT.md).

## Bestämt av ägaren

- Världen ska vara så verklighetstrogen som möjligt. Husen är från samma tillverkare men har olika utbyggnader och färger. Fakta om varje hus står i `data/hus.json`, som redigeras för hand, och grannarnas bilar i `src/varld/bilar/platser.ts`. Gissa inte om någons hus eller bil: fråga.
- Årstiderna heter Sommar och Vinter. Jul och Nyår är högtider. Vinter är som Jul men utan tomtenissar. I koden heter sommaren `dag`.
- Under bilden finns bara en smal rad, och resten ligger i menyn. Högtiderna väljs under Högtider där, hela året, och spelen ligger under Spel. Nya högtider och spel läggs till i sin lista (`HOGTIDER` i `src/app/adress.ts`, `SPEL` i `src/app/spelen.ts`), så att raden inte växer.
- Hela menyn går att gömma bakom en halvgenomskinlig knapp (Göm menyn, under Mer). I helskärm är den gömd från början.
- Jul är standard under julen, och Vinter från 14 januari till sista februari. "Livet på gatan" tar då över kameran av sig själv efter en stund.
- `rallarringen.se/40`, och likadant för alla husnummer på gatan, visar hela gatan först och åker sedan ner till huset.
- Inga beskrivande texter i bild när kameran följer någon.
- Nr 66 har ingen egen knapp och framhävs inte. Åkturerna går genom hela området.
- Topplistan i spelet är gemensam för alla och ligger på ägarens egen server.
- Besöken räknas bara på ägarens egen server, utan kakor och utan något som pekar ut någon. Siffrorna ligger på en hemlig adress som aldrig får stå i git: skriv `/<adress>` i exempel. Hur den visas och byts står under Statistik i DRIFT.md.
- Johnny på 64 kör hjullastare, en Cat 938M med vikplog. Aldrig en traktor. Han får nämnas vid förnamn.
- Harar, rådjur och fåglar rör sig på gatan i Sommar. I snön finns de som hör vintern till, men färre.
- Katterna: Sigge och en till bor på 12, Vegas på 66. Sigge och Vegas får nämnas vid namn.

## Får aldrig hamna på sidan eller i git

Sidan är öppen för alla.

- Namn på personer (utom Johnny), registreringsskyltar, företagsnamn och märken på nya föremål, eller någon som går att känna igen. Människor är påhittade figurer.
- Ägarens foton och filmer. De är bara förebilder och får inte användas som texturer. Fråga efter dem om de behövs. Tre äldre ligger redan i `docs/referens/`: lägg inte till fler.
- Barnet som klipper gräset på 12 kallas "Gräsklipparen på 12" och inget annat: inget namn, ingen ålder och ingen likhet med någon.
- Bilder från Google, Esri eller Lantmäteriet. Kartan bygger på OpenStreetMap.

## Så går en ändring till

1. Hämta det senaste (`git fetch origin`) och bygg på en ny gren från `origin/main`. `npm run dev` visar sidan på http://localhost:5173/.
2. Titta på den i bild, i låg, mellan och hög kvalitet och i de årstider den rör: `verktyg/serie.mjs` och `verktyg/scen.mjs`.
3. Kör proven som hör till, se nedan. Alla ska vara gröna innan något läggs på `main`.
4. Lägg den provade versionen på `main` och säg till ägaren att den ligger där. Det är ett stående ja från ägaren (23 december 2026), så fråga inte varje gång. Lägg aldrig något halvfärdigt där: servern driftsätts från `main`. Kontrollera först vilka ändringar som följer med, och skriv aldrig om historiken.
5. Skicka gärna en bild i hög upplösning (1920x1080).

Att lägga ut betyder att lägga på `main`. Rör servern bara när ägaren ber om det, enligt Uppdatera i DRIFT.md.

Skriver ägaren "snabb version" räcker det att bygga, prova det som ändringen rör och lägga ut. Annars granskas större saker av någon med friska ögon först.

## Proven

| Rör ändringen | Kör |
|---|---|
| allt | `npm run typecheck` och `node verktyg/provkor.mjs` (klickar igenom hela sidan) |
| livet på gatan | `node verktyg/livprov.mjs dag`, `vinter`, `jul` och `nyar`, `node verktyg/viltprov.mjs`, `node verktyg/fagelprov.mjs`, `node verktyg/lovprov.mjs`, `node verktyg/klippprov.mjs`, `node verktyg/firarprov.mjs` |
| kameran | `node verktyg/gaprov.mjs dag`, `jul` och `nyar` |
| hur något ser ut | `node verktyg/granser.mjs hog mellan lag`, och budgetlarmen i `serie.mjs` |
| knappar och rutor | `node verktyg/ytprov.mjs` |
| nyår | `node verktyg/tablaprov.mjs`, `node verktyg/ljudprov.mjs` |
| gokarten | `node verktyg/spelprov.mjs`, `node verktyg/spelfoto.mjs --prov`, och samma sak med `"kvalitet=lag" bana=stora` efter |
| snöbollskriget | `node verktyg/snokrigprov.mjs`, `node verktyg/snokrigfoto.mjs --prov` |
| topplistan, statistiken och servern | `node verktyg/toppprov.mjs`, `node verktyg/serverprov.mjs`, `node verktyg/statistikprov.mjs` |

Känt sedan förut: `livprov dag` med ojämn bildtakt (0) kan säga "bilen vrider sig" om lådcykeln, och någon enstaka gång "bilen hoppar" om en besökare långt bort på Kungsgårdsvägen. Korta körningar kan säga att något händer "för sällan". `provkor` slutar med 1 även när bara varningar om byggtider skrivits ut: läs raden "N av N steg fungerade".

Webbläsare startas alltid genom `verktyg/lasare.mjs` och `taLas()` i `verktyg/las.mjs`. Då används grafikkortet när det finns, och datorn blir inte överbelastad.
