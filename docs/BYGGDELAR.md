# Så är världen byggd

Världen består av delar i `src/varld/<del>/`. Varje del är ren Three.js, bygger sin egen grupp och känner inte till de andra.

## Regler för en del

- `index.ts` exporterar en funktion som ger en `Del` (`typer.ts`): `grupp`, `sattLage`, `uppdatera`, `kasta`.
- Meter, y upp. Världens x är öst och z söder. Det som hör till nr 66 byggs i husramen och ställs på plats med `placera66` (`plats.ts`).
- Mått hämtas ur `hus/matt.ts` (huset) och `tomt.ts` (tomten). Båda är uppmätta i foton. Ändra aldrig ett mått på ett annat ställe.
- Snö, mörker, vind och tid läses från `miljo.ts` (`uSno`, `uNatt`, `uTid`, `uVind`). Uppåtvända ytor får snö med `medSno`. Lägesbyten ska inte bygga om material.
- Djup natt på nyår är `uMidnatt` (0 till 1, `uNatt` är 1 hela tiden). Belyst material mörknar av sig självt. Det som har skymningens ljus inräknat i färgen (rök, damm, glitter) ska gångras med `nattdamp`, och lampsken som gör ytan så och så många gånger ljusare räknas med `lampandel`. Båda är som förut när det inte är nyår. `uBlixt` är fyrverkeriernas ljus över gatan just nu.
- Material: `MeshStandardNodeMaterial` eller `MeshPhysicalNodeMaterial` från `three/webgpu`, noder från `three/tsl`. Koden ska fungera i både WebGL 2 och WebGPU: inga `ShaderMaterial`, ingen GLSL, inga compute-shaders.
- Högst 16 texturer per material i WebGL 2, och skuggor och omgivningsljus tar upp till fem av dem.
- Texturer hämtas från Poly Haven (CC0) via `tillgangar/<del>.json` och `npm run tillgangar`. UV i meter, `textur(fil)` i `texturer.ts`. Den försöker en gång till om nätet krånglar, och på dagen väntar den med julens bilder till efter den första bilden. I `lag` hämtas halvstora bilder ur `public/tillgangar/halv`: kör `python3 verktyg/halva.py` när en bild har ändrats eller kommit till.
- Varje bild ritas i ett enda pass. Budgeten för trianglar per del står i `src/app/budget.ts`, och `serie.mjs` larmar när den spräcks.
- **Långt håll** (`varld/fjarran.ts`): sett nere från marken långt utanför husen (kameran mer än 70 m från närmaste hus och under 25 m upp, alltså inte startvyn, turen eller någon plats på gatan) byts det som ändå är mindre än en och en halv bildpunkt mot enklare former. Från 150 m blir taken i etapperna släta, utan kupor och läkt. Från 180 m ritas 66:ans bilar som den enkla modellen, rummen bakom fönstren som en ruta i sin medelfärg, lamporna bara som glödkort och träden på sommaren bara som stam. Gränsen har 12 m tröghet, skuggorna är desamma och formerna byggs vid start. Ett nytt finmaskigt nät på gatan bör få en sådan form, med `Pahall`. Medan Stora varvet körs (`rorelse.langbana`) gäller det även inne på gatan, och från tre fjärdedelar av avstånden.
- Ett material som far förbi (snö, gnistor, rök) sätter `mrtNode = mrt({ velocity: vec2(9, 9) })`. Då lämnar det inga spår i utjämningen i `hog`. Ett som rör sig på egen hand räknar ut sin egen `velocity`. Allt annat ska räknas som stilla.
- Slump görs med `slump(frö)` så att världen ser likadan ut varje gång.
- Inga registreringsskyltar, namn eller personer.

## Skuggor

- `castShadow` och `receiveShadow` som vanligt. Solens kartor ritas bara om när rutan flyttas, när något ändras och var tredje bild för vindens skull. I julläget finns ingen sol och inga kartor ritas.
- Skuggkartorna ritar allt som har `castShadow`, även det som ligger bakom kameran. Ett detaljerat nät bör därför ha `castShadow = false` och en enkel skuggkropp bredvid sig: ett nät med `castShadow = true` och `layers.set(SKUGGLAGER)` (`miljo.ts`) syns inte i bilden men skuggar.
- Husets två utelampor skuggar i `hog` i julläget. Deras kartor ritas en gång per lägesbyte och ligger sedan still, så det som flyttar sig bör inte stå i lampljuset. Fler lampor i andra delar ska vara `PointLight` eller `SpotLight` utan `castShadow`: de räknas i en gemensam slinga (högst 8 av varje) och kostar ingen ny shader.
- Lampor som bara ska ge sken på det närmaste behöver ingen ljuskälla: `Skenytor` i `jul/sken.ts` lägger ljuset på väggen, snön eller bladen i ett enda ritanrop.
- Har något fast flyttats eller lagts till efter start: `ljus.ritaOmSkuggor()`. Rör sig stora saker hela tiden: `rorelse.skuggor = true` i `miljo.ts` så länge det pågår, då ritas den nära kartan om varje bild.

## Årstiderna

Besökaren väljer mellan årstiderna Sommar och Vinter och högtiderna Jul och Nyår. I koden finns två lägen, `lage: 'dag' | 'jul'` (sommar utan snö, och snö i skymning), och två tillägg till det andra: `vinter` och `nyar`. De är aldrig sanna samtidigt. `src/app/adress.ts` översätter mellan valet, adressen (`?lage=sommar`, och gamla `?lage=dag`) och de tre.

Vinter är exakt julen utan tomtenissar: regin får inga nissar, tomten flyger inte, och de små nissarna på trappor och i trädgårdar sänks under marken av `uNissar` i `miljo.ts` (allt de består av är märkt i `jul/bygge.ts` med `nisse`). Granar, ljus och snögubbar står kvar. En del av världen som har något eget till jul men inte till vintern får veta det i `sattVinter`.

## Raden och menyn

Under bilden finns en enda rad, aldrig två, och resten ligger i menyn som fälls upp ur den. `src/app/App.tsx` sätter ihop dem, och rutorna finns i `src/app/Meny.tsx`.

- **Raden** har namnet, knappen Spel och Meny på alla skärmar. Surfplattor och datorer har också årstidsväxeln, och sedan mer ju bredare det blir: Gå på gatan och Hitta ditt hus, nyårets knappar, och sist vyerna. Bredderna står överst i `Meny.tsx`, och `useRaden` säger vad som får plats. En knapp finns bara på ett ställe åt gången, utom spelen som ligger både bakom Spel och i menyn.
- **Växeln i raden** har Sommar, Vinter och den högtid som visas eller pågår enligt datumet (`iVaxeln` i `adress.ts`), som mest fyra val. Alla högtider finns i menyn.
- **På smala skärmar** står "Sluta gå" i stället för Spel medan man går, och "Avbryt" medan tolvslaget visas i repris.
- **En ny högtid** är en rad i `HOGTIDER` och ett ord i `Visning` (`adress.ts`). **Ett nytt spel** är ett id i `SPELIDN` (`adress.ts`) och en post i `SPEL` (`spelen.ts`). Menyn, rutan och adressen följer med av sig själva. Statistiken behöver dess id i `server/statistikregler.mjs` och ett namn i `NAMN` i `server/statistik.html`, och ett spel också i `SPELEN` i `src/app/statistik.ts`. `serverprov.mjs` och typkontrollen säger till om något glöms.
- **Menyn** är ett ark i full bredd på telefon, med tre spalter på tvären, och en ruta till höger på större skärmar. På telefon på höjden blir den så hög som den behöver, och lämnar minst en strimma av bilden: Göm menyn ligger sist, och i en iPhone finns ingen annan väg till hela bilden. Ryms ändå inte allt tonar den bort nertill, så att man ser att det finns mer.
- **Rutorna** (menyn och Spel) ligger alltid i sidan men är `inert` och gömda när de är stängda. Medan en är öppen når inga tangenter kameran. Kartan, listan, menyn och Spel är aldrig öppna samtidigt (`ruta` i `App.tsx`), och bakåtknappen stänger den som är öppen.
- **Med mycket stor text** bryts raden där det behövs (`data-trang`), och menyn rullar.
- **Gömd meny** är ett eget läge, `data-gomd` på `.ram` (`useSkarm` i `App.tsx`, "Gömd meny" i `stil.css`). Bilden får hela skärmen, och kvar är bara menyknappen, halvgenomskinlig i nedre högra hörnet. Ett tryck tar fram raden och menyn ovanpå bilden (`oppen`), och när menyn stängs göms båda (`stangd`). Bilden ändrar aldrig storlek. Man väljer Göm menyn och Visa menyn alltid under Mer, och webbläsaren minns valet (`rallarringen-meny`).
- **Helskärm** börjar alltid med gömd meny. Visa menyn alltid gäller där bara så länge helskärmen varar, och efteråt är det som förut.
- **Det som ligger nertill i bilden** (guiden, pilarna, listan) håller sig undan från den gömda menyns knapp. Lägg inget nytt i nedre högra hörnet. Kartan på telefon täcker hela bilden, och då är knappen borta så länge.
- **Kamerahål och hemstreck** (`env(safe-area-inset-…)`): ramen håller undan från dem när raden är framme. Med gömd meny går bilden ut till kanten, och då gör varje ruta det själv. Spelen gör det alltid själva, så i deras meny på tvären går bilden ut under kamerahålet. `ytprov kant` provar båda.
- **Knappen är 55 % tät** för att strecken ska synas mot både snö i sol och natt: minst 3:1 även mot helt vitt och helt svart.

`node verktyg/ytprov.mjs` provar allt detta utan 3D-världen. Prov som klickar på något här går genom `verktyg/menyn.mjs`, som öppnar menyn eller Spel när knappen inte står i raden.

## Husnummer i adressen

`rallarringen.se/40` visar hela gatan i fem sekunder och åker sedan ner till nummer 40. Husen läses ur `data/gatukarta.json`, så ett nytt hus där får sin adress av sig självt. Ett nummer som inte finns på gatan visar sidan som vanligt.

- **Sidan** läser numret i `src/app/adress.ts` (`husstart`), och `src/app/styr.ts` åker dit när titten är slut. Den som rör bilden eller väljer något annat innan dess får det i stället. Numret står kvar i adressen så länge huset visas. Väljs ett annat på kartan blir det `/?hus=12`, som visar huset direkt.
- **Den som bett om lugn** på skärmen börjar framför huset. Är det mindre än en minut kvar till tolvslaget väntar åkturen tills den första minuten på året är över.
- **Servern** svarar med sidan på alla nummer med en till tre siffror (`server/filer.mjs`). `npm run dev` gör det också. På en annan server, som förhandsvisningen, gäller `?hus=40` och `#nr40`.
- **Åkturen** ner till ett hus går ofta tätt över grannarnas tak. `#overTaken` i `titta.ts` räknar ut vägen i förväg, så att kameran stiger mjukt i stället för att knuffas upp av `begransaKamera`. `gaprov.mjs` åker till alla husen, på bred skärm och telefon, och säger till om det rycker.

## Nyår

Nyår är julläget med djupare natt och fyrverkerier: `lage` är fortfarande `'jul'`, och `nyar` är sant bredvid. Sidan visar det av sig själv från 29 december till och med 1 januari, sedan är det jul igen till och med 13 januari och därefter vinter till sista februari. Det går att välja hela året under Högtider i menyn, eller med `?lage=nyar` och `#nyar`.

- **Klockan** (`varld/nyar/klocka.ts`) är besökarens egen, räknad som svensk tid. Tolvslaget kommer därför samtidigt för alla, och servern behöver inte veta något. `?klocka=2026-12-31T23:59:30` låtsas att sidan öppnades just då.
- **Tablån** (`varld/nyar/tabla.ts`) är den enda som skjuter: `skjut`, `tarta`, `salut` och `repris`. `avboj` tystar det som någon har i kön. `Varld` stegar den en gång per bild, före alla andra. Himlen, röken, skenet över snön, ljudet, djuren och kameran läser samma lista.
- **Var** grannarna står och raketerna startar finns i `varld/nyar/platser.ts`. Gokartbanan, buset och kameran håller sig undan därifrån.
- **Filerna** hämtas första gången någon väljer nyår (omkring 65 kB packat), så dag och jul blir inte tyngre. En del som har något eget till nyår bygger det i `forberedNyar`, ger tillbaka de nya föremålen så att deras shaders byggs medan bilden går, och visar eller gömmer dem i `sattNyar`. Går raketerna eller natthimlen inte att hämta står världen kvar i det gamla läget och `uteblev` i `VarldVal` anropas. Nästa försök börjar om.
- **Blixtar**: aldrig fler än tre stora ljusa på en sekund. Skenets styrka över snön är begränsad i `sken.ts`, och `prefers-reduced-motion` ger färre och mjukare smällar.

Proven, alla utan webbläsare utom ljudet:

- `node verktyg/tablaprov.mjs` nedräkningen, tolvslaget, datumen, blixtarna, var raketerna startar.
- `node verktyg/firarprov.mjs` grannarna på gräset. Ingen står nära det som skjuter.
- `node verktyg/livprov.mjs nyar` hela gatan över tolvslaget, och nissarnas bus.
- `node verktyg/gaprov.mjs nyar` kameran mot himlen, hos grannarna och bakom nissarna.
- `node verktyg/spelprov.mjs nyar` nattloppet i gokarten, se [SPEL.md](SPEL.md).
- `node verktyg/ljudprov.mjs` ljudet från fyrverkerierna.

I `serie.mjs` är läget `nyar`, och `FOTO_TABLA=20` låter tablån gå 20 sekunder före varje bild så att något är i luften. Mitt i tolvslaget:

`FOTO_TABLA=20 node verktyg/serie.mjs mapp "kvalitet=mellan&tid=5&klocka=2026-12-31T23:59:50" 960x540 tolv:nyar:gatan`

## Lövblåsen på 7

Med snö skottar han på 7 allt på tomten. Utan snö blåser han löv, över hela tomten och taket.

- **Regin** (`varld/liv/regi.ts`) väljer efter läget: `#skottaren` i jul, `#blasaren` på dagen. Ett varv tar drygt fem minuter: uppfarten, gången, taket och sedan runt huset.
- **Munstycket** räknas på ett enda ställe, `varld/liv/blas.ts`. Figuren lägger röret där, regin säger det i världen (`regi.blas`) och löven flyger därifrån.
- **Figuren** byter kläder och redskap med `uSno`. Lövblåsen (`manniska/blasare.ts`) ligger i samma nät som kroppen.
- **Löven** (`varld/liv/lov/`) är ett ritanrop. `sim.ts` räknar bara dem som rör sig, och `ytor.ts` vet var mark, tak, väggar och häckar är. De som blåsts bort krymper undan efter en stund och nya singlar ner.
- **Kameran** som följer honom (`app/titta/rundblick.ts`) väljer själv en fri sida och lyfter sig över det som skymmer. `app/titta/tomt7.ts` vet hur högt husen och häckarna når.
- **Bytet mellan jul och dag** ska inte hacka. En del som har något tungt att bygga till det andra läget gör det i `forbered()`, som världen kör i bakgrunden en stund efter start. Den väntar tills ingen kör gokart. Bygg en sak i taget och vänta på `andrum()` (`varld/andrum.ts`) emellan.
- **Trakten i bakgrunden.** När allt annat är klart hämtas gatorna runt om också i de vanliga vyerna, i mellan och hög (`#hamtaRuntom` i `varld.ts`), om datorn räcker till (`orkarRuntom` i `app/gissa.ts`). Bygget får 5 ms av varje bild, och bara medan kameran är lugn (`KAMERARO`): aldrig på väg till ett hus, i ett lopp eller under nedräkningen. Allt som byggs i trakten går därför i steg med `andningspaus()` emellan: ett steg som tar 30 ms i ett svep syns som ett hack. Till sist tonas den in, och sedd högt uppifrån tonas bara det som ligger längre bort än 110 m. Väljer någon Stora varvet under tiden byggs resten så fort det går.

Prov utan webbläsare: `node verktyg/livprov.mjs dag` (vägen, taket, röret) och `node verktyg/lovprov.mjs` (löven).

## Gräsklippningen på 12

På sommaren går ett litet barn och klipper gräsmattan framför nr 12. Barnet är en påhittad figur och ska inte likna någon. I snön finns varken barnet, klipparen eller det långa gräset.

- **Måtten** som delarna har gemensamt står i `varld/liv/klippning/matt.ts`: mattan, elskåpen, klipparen, hur högt styret sitter och hur långt bakom barnet går. Där räknas också var en punkt på klipparen hamnar i världen (`paKlipparen`, `greppet`).
- **Banan** (`bana.ts`) räknas en gång ur måtten: runt kanten och elskåpen, sedan rader längs huset. Hjulen, uppsamlaren och barnets fötter håller sig på mattan. Bara styret, en meter upp, får luta lite över kanten.
- **Regin** (`regi.ts`) skriver varje bild var klipparen är (`regi.klippning`) och vad barnet gör. Barnet stannar för katter, hittar på saker emellan och vilar när allt är klart, tills gräset har växt. `vagval.ts` är vägen när det har släppt styret, och `vy.ts` därifrån kameran ser det bäst.
- **Barnet** (`barn*.ts`) lägger händerna på styret, **klipparen** (`klippare*.ts`) ställs efter samma tal, och **gräset** (`gras*.ts`) blir kort under kniven. De känner bara till måtten och `regi.klippning`, inte varandra.
- **Gräset** har ett rutnät (`grasrutor.ts`) som minns när och åt vilket håll varje ruta klipptes. Det skickas som en liten textur. En slöja på marken och tuvorna, två ritanrop, läser den. Grannarnas strån (`vaxter/gras.ts`) lämnar mattan fri så länge det är sommar.
- **Mitt i rundan**: öppnas sidan, byts årstiden eller tar ett lopp slut är raderna bakom klipparen redan klippta (`grasrunda.ts`).
- **I jul** byggs ingenting vid start. `index.ts` lämnar tomma grupper som fylls när världen förbereder sommaren i bakgrunden (`Del.forbered`), en stund efter den första bilden och alltid innan årstiden byts. Då byggs också alla shaders. Nät som får en egen shader för skuggan ska ha `userData.egenSkugga`, annars byggs den först när solen lyser på dem.

Prov utan webbläsare: `node verktyg/livprov.mjs dag` (mattans kant, katterna, händerna på styret) och `node verktyg/klippprov.mjs` (raderna, växten, stråna). I webbläsaren: `?lage=dag&folj=klippare`, och barnet för sig i `studio.html?modul=liv/klippning&lage=dag`.

## Kaffet framför 66

På sommaren kommer en man i stråhatt då och då ut genom ytterdörren på 66 med kaffe och cigarr. Han sätter sig i stolen närmast dörren, sitter några minuter och går in igen. Han är en påhittad figur och ska inte likna någon. I snön finns han inte, och under ett lopp är han inne.

- **Regin** (`varld/liv/kaffestund.ts`) styr vägen ut och in, hur öppen dörren är, och när han sätter och reser sig. Stolen, bordet och trappsteget står i `varld/tomt.ts`.
- **Rytmen** (`liv/manniska/njutning.ts`) är bara tider: ett bloss ungefär var trettionde sekund, röken ut långsamt efteråt, och en klunk emellan. Cigarren och koppen är aldrig vid munnen samtidigt.
- **Figuren** är en vanlig människa i `liv/manniska/` med rollen `njutare`. Röken är samma svaga puffar som andedräkten, fast långsammare.
- **Dörren** (`varld/oppningar/`): en dörr med `oppnas` får ett eget blad som svänger på gångjärnen, med en insida. Hur öppen den är läses ur `ytterdorr`, som `liv/index.ts` skriver. När den öppnas når dagsljuset in i hallen. Alla andra dörrar är kvar i de stora näten.
- Han går inte att välja under "Följ någon", eftersom nr 66 inte ska framhävas.

Prov utan webbläsare: `node verktyg/livprov.mjs dag` (dörren, trappsteget, stolen, rytmen). För sig: `studio.html?modul=liv/manniska&visa=njut&antal=1&lage=dag`.

## Bilarna

Var grannarnas bilar står, och vilka som ibland kör ut på gatan, står i `varld/bilar/platser.ts`. Modellerna ligger i `public/tillgangar/modeller/bilar/` och görs i den här ordningen: `verktyg/blender/bygg.py`, `verktyg/bilar_fin.mjs` och sist `verktyg/bilar_fjarr.mjs`, som gör de enkla bilarna för långt håll. `bilar_fin.mjs` gör fälgarna, stänkskydden, huven och fronten på 66:ans Model 3 direkt i filerna, och grannens Model 3 (`model3lr_lag.glb`) av samma filer. Den vägrar att göra det två gånger. Ska något av det ändras: hämta först tillbaka `model3_hog.glb` och `model3_lag.glb`, båda två, som de var före `bilar_fin.mjs` (`git show c7a1edf:<fil>`) och kör sedan om.

- **Fronten på Model 3** är uppmätt i foton och står som måttabeller. Noslinjen uppifrån, vecket och den plana läppen runt hjulhuset står i `verktyg/bilar_nos.mjs`. Hyllan, luftintaget, fickorna, läppen nertill, huvens främre hörn och springan bakom lyktan står i `verktyg/bilar_front.mjs`. Huvens fogar och skärmarnas höjd står i `verktyg/bilar_huv.mjs`, och räknehjälpen de delar i `verktyg/bilar_matt.mjs`. Bygget stannar av sig själv om plåten viker sig. Snön är en egen yta: runt framhjulen läggs den om efter plåten (`snoRunt`), så titta alltid på bilen i Jul också när formen ändras. Reflexerna avslöjar bucklor: skärmarna och lyktorna flyttas därför med en enda mjuk rörelse genom få mätpunkter.
- **Två olika Model 3**: 66:ans är en Performance och den på 38 en Long Range (från ägaren, 27 december 2026). De delar noslinje, veck, huv, lyktor och skärmar, men Long Range har en egen stötfångare med ett smalt luftintag, lack ända ner och varken fickor eller svart läpp. Den är uppmätt i foton och står i `verktyg/bilar_lr.mjs`. Vilken fil grannens bil ritas med står i `grannfil` i `varld/bilar/matt.ts`. Den enkla Model 3 för långt håll är också en Long Range, för bara grannens visas så.
- **Den röda lacken** på 66 speglar det som verkligen står runt uppfarten: grannhuset, garaget, buskarna, den vita bilen och stenläggningen (`narbild` i `varld/bilar/material.ts`). Måtten är skrivna för just den platsen. Flyttas bilen eller något bredvid den ska de ändras där.
- **Den som kör** är en enkel påhittad figur (`forare` i `varld/liv/fordon/kaross.ts`). Den syns bara när bilen är ute och kör, och har mössa bara i snön. Var stolen och ratten sitter i grannarnas bilar står i `FORARPLATS` i `varld/bilar/grannbilar.ts`.

För sig: `studio.html?modul=bilar&visa=mini,passatgte&fart=8&gira=35&kam=0.5,1.5,5.2,0,1,0,36`.

## Harar, rådjur och fåglar

På sommaren rör sig några harar, en rådjursget och en bock på gräsytorna, och ett tjugotal fåglar på tak, plank och gräs. I snön är de färre: en hare, geten och de fåglar som stannar över vintern. På nyår smäller det, och då är alla borta. Hur många det är i varje kvalitet, och måtten, står i `varld/liv/vilt/matt.ts`.

- **Regin** (`vilt/regi.ts`) styr hararna och rådjuren: de betar, spanar, vilar, leker och ser sig för innan de går över gatan. De flyr för folk, bilar, lövblåsen, gräsklipparen och kameran, men vänjer sig. Den kamera som följer ett djur är de inte rädda för.
- **Figurerna** (`vilt/hare/`, `vilt/radjur/`) är byggda som katterna i `liv/djur/` och lånar deras päls. Vinterpälsen följer `lage`.
- **Fåglarna** (`vilt/faglar/`) är ett enda ritanrop och sköter sig själva i `sim.ts`. `platser.ts` räknar ut var man kan sitta ur husens och staketens mått.
- **Hopsättningen** görs i `liv/index.ts`, som också väljer vilken hare och vilket rådjur kameran får följa (`?folj=hare`, `?folj=radjur`).

Prov utan webbläsare: `node verktyg/viltprov.mjs` (väggar, bilar, flykten, var de håller till) och `node verktyg/fagelprov.mjs`. För sig: `studio.html?modul=liv/vilt/hare&ram=66`, och likadant `radjur` och `faglar`.

## Trakten: träden och det längs vägarna

`trakten/vaxter.ts` och `trakten/prylar.ts` ritar det som `data/trakten-prylar.json` räknar upp: träd, häckar, buskar, lyktor, räcken, stolpar, stenar, skyltar och småsaker. Samma data ger spelets väggar i `trakten/hinder.ts`. Filen görs av `node verktyg/trakten_prylar.mjs` ur `data/matning/trakten-prylar-matt.json` och ändras inte för hand. Kör om den när banans linje ändras: allt hålls minst 1,6 m från körytans kant, utom mittrefugens stolpar och det som står så nära på riktigt (lyktorna längs cykelvägen bakom tomterna, häckarna vid s 790 och s 2285). Ett träd som då får kronan i en husvägg flyttas längs vägen, till luckan mellan husen (`franHus`). Verktyget känner bara kartans vägar: det som ändå hamnade på ritad asfalt står för hand i `UR_ASFALTEN` och `PA_ASFALT` överst i det. Tomternas häckar och staket vid cykelvägen (data/matning) slutar minst 0,3 m utanför körytan, och i skogslistorna (`gata/vaxter/skogsrand.json`, `vaxter/skog.json`) står inga träd på väg eller stig. `node verktyg/vaxter/rensa.mjs` tar bort de kort ur `vaxter/skog.json` som står i ett hus: kör om det när husen runt om ändras. Räckena vid de två gångtunnlarna står inte här utan i `gata/tunnel.ts`.

- Riktiga kronor finns bara helt nära, längre bort samma kort som skogen. Bara två kronformer används (lövträd har björkens form), för varje form är två ritanrop. Det som är fem meter eller högre är träd, inte buskar: rondellens två mörka på höjden till exempel.
- Buskarna är flera klot i varandra med häckens blad i kors, och häckarnas fria ändar har en bit häck på tvären: egna slags klossar vore fler ritanrop.
- Lyktornas ljus på marken är egna fläckar med gatans pölmaterial: markens material behöver inte veta något. I branta slänter är de finare, och de tonas bort vid tunnlarnas mynningar. Det som står i ljuset (stolpar, häckar, planket vid tunneln) ritas efter dem (`renderOrder` 3), annars lyser det nedtill.
- Tak för det som syns: 50 000, 25 000 och 12 000 trianglar i hög, mellan och låg, och 10 ritanrop.
- Lyktorna som i kartan stod inne i tomternas häckar är flyttade för hand i `UR_HACKEN`, och övergångsställenas skyltar vid affären står i `OVERGANGAR`, båda i verktyget. Varje fläck lyktljus lyfts på vintern över den högsta snövallen i den (`snolyft`), annars sticker vallen upp som en mörk flik.

## De långa gokartbanorna

Gatans egen bana räknas fram i spelet. De långa banorna är ren data i `data/banor/<id>.json`, så att världen kan hålla undan för dem utan att känna till spelet.

- **Filen**: `linje` är en sluten slinga av `[x, z, halva körytans bredd]` med två meter mellan punkterna, från mållinjen och i körriktningen. `delar` ger sträckorna namn, i meter från målet. Höjden står inte där: den kommer ur marken, tunneln och hoppet.
- **Så räknas den i världen**: `tillBanlinje(x, z)` i `varld/banlinjer.ts` ger avståndet till närmaste mittlinje och halva bredden där. Det som ska hållas fritt (snövallar, träd, häckar, stolpar) jämför `d - halv` med sin egen marginal. En ny fil i mappen räknas med av sig själv.
- **Linjen är utjämnad i förväg**, så flytta inte enstaka punkter för hand: det känns som ett ryck i ratten. Minsta radien är 6 m.
- **Stora varvet** (2,5 km) följer riktiga vägar och stigar. Det lämnar dem på fyra ställen: förbi radhusen vid (-73, -224), över gräsplanen till hoppet, över gräshörnet vid affären och i svängen in på gatan i nordöst.

## Marken, vägarna och snön

Gatans mark (`varld/gata/mark/`) och traktens (`varld/trakten/mark.ts`) är samma kod: en karta med avståndet till varje kant, ett nät som är finast där något händer, och tre material (asfalt, sten, grönt) som läser kartan. Bara området skiljer (`Omrade` i `former.ts`): gatans är `GATAN`, traktens står i `trakten/omrade.ts`.

- **Gränsen** är rektangeln `KVAR` i `former.ts`. Innanför är det alltid gatans egen mark. Utanför ritar gatan en grövre mark i egna föremål, som göms när trakten är framme (`ersatts()`). Traktens nät tar gatans hörn längs kanten (`skarv`), så höjd, färg och snö går ihop. Flyttas `KVAR` ska den ligga i gräs och på hela 8 m i husramen.
- **Vägarna** i trakten kommer ur kartan, men uppmätta linjer går före: `BYT` i `trakten/vagar.ts` ersätter en av kartans vägar, och där står också rondellerna, refugerna, stenytorna och den stora asfaltytan vid affären. `korbar` på en stenyta betyder att den plogas som väg. Infarterna till carportarna räknas ur husen (`trakten/infarter.ts`): rakt ut från den öppna sidan till närmaste väg.
- **Målningen** står som linjer i `trakten/malning.ts` och klipps ut ur marknätets egna trianglar (`klipp.ts`), så att den alltid ligger på marken. Refugerna och kantstenen är geometri i `rondell.ts`.
- **Där en lång bana går** ligger inga snövallar (`mark/plogfri.ts`), och går den över gräs är det nedkört (`nedkort` i `former.ts`): färgen, spåren i snön och grässtråna följer med av sig själva när linjen ändras.
- **Skogen** (`trakten/skog.ts`) är rader av enskilda träd från 44 till 66 m från banan och utåt. Det täta krontaket ligger bakom dem, minst 100 m bort: på nära håll ser det ut som en vägg. Marken räcker 130 m utanför banan, och längst ut växer skogen ihop över vägarna. Kungsgårdsvägen norrut är förlängd dit för hand (`KUNGSNORR` i `vagar.ts`), för kartans utsnitt tar slut i det öppna.
- **Trianglarna** styrs av tabellerna i `traktplan` (meter per ruta efter avståndet till banan). Marken är delad i rutor på hundra meter, så bara det framför kameran ritas.

## Husen runt om

En del av trakten (`varld/trakten/hus.ts`), som hämtas efter första bilden.

- **Tabellen** `data/trakten-hus.json` görs av `node verktyg/trakten_hus.mjs`. Rätta i `data/matning/trakten-hus-matt.json` (uppmätta hus, och `karta` för enskilda byggnader ur kartan) och kör om. Kör om också när en banlinje har ändrats mycket: framsidan väljs mot banan. Fält som är gissade står i `gissat`.
- **Formen**: kroppar och tak räknas som gatans hus (`gata/husB/form.ts`). Fönster och dörrar är inte inmätta ett och ett: varje hustyp har en planlösning i `trakten/husform.ts`, och det som ritas står i `husbygg.ts`.
- **Tre former** efter avståndet till kameran (`GRANSER` i `hus.ts`). Bara hus inom 25 m från en bana har formen för nära håll, och bara hus inom 30 m kastar skugga. Fyra nät (`Samnat`) för väggar, tak, glas och snö.
- **De enkla husen** i `gata/husB` ligger i egna nät, `husB-bak-*`, och göms när trakten har kommit (`trakten/ersatts.ts`). Tabellen måste därför ha alla hus som `bakhus()` ger.
- **Hinder**: väggar och uterum finns som konturer i `trakten/hinder.ts`.

## Höjderna och gångtunnlarna

`gata/hojd.ts` ger markens höjd ur två nät. Rallarringen, tomterna och infarten ligger i `data/hojd.json` (två meter mellan punkterna). Vägarna och kvarteren runt om ligger i `data/hojd-ute.json` (fyra meter), som görs av `node verktyg/hojd_ute.mjs` ur höjderna i `data/matning/niva-ute.json`. Där står varje väg som en linje med bredd: den blir mjuk i längdled och plan i sidled. På gatan och tomterna räknas bara det gamla nätet, så där är varje tal detsamma som förut. Ändra i `niva-ute.json`, kör verktyget och läs vad det skriver ut om fel och lutning per väg.

- **Två höjder på samma plats.** `hojd(x, z)` ger alltid den översta ytan: vägen över en tunnel, stigen i skärningen utanför. Det som är nere i röret står i `gata/tunnel.ts`: `TUNNLAR` ger ytan sedd uppifrån, taket och golvet, och `nere(x, z, y)` säger om någon på höjden y är nere i röret eller uppe på marken.
- **Måtten** på båda tunnlarna, stigarna ner till dem och räckena står i `ROR` och `RACKEN` i samma fil. Den norra är uppmätt i foton. Golvet i den södra syns inte i något foto: det ligger så att vägen ryms ovanpå.
- **Slänterna** räknas i `gata/skarning.ts` och läggs på marken i `hojd.ts`. `rojt` håller träd och buskar borta från mynningarna, och `iMynning` gräset.
- **Modellen** ritas av `gata/mark/tunnel.ts` och finns från första bilden. Marknätet lämnar hål där (`TUNNELHAL`), och `skapaTunnelmark` fyller dem med marken intill röret. Den som ritar marken runt om ropar på den med sin egen karta och sina egna material, annars syns skarven: gatans mark gör det först, och trakten när den tar över. Längs hålets kant har båda näten ett hörn varje halvmeter.
- **I spelet** ger `gata/tunnelhinder.ts` rörens sidor, mynningarnas kant och räckena, alla med lägsta och högsta höjd, så att vägen och tunneln inte stoppar varandra. De ligger i `TRAKTHINDER.vaggar`.
- Tak för modellerna: 3 000, 2 000 och 1 000 trianglar i hög, mellan och låg.

## Studion

`npm run dev`, sedan till exempel:

- `studio.html?modul=hus&kam=ref-dronare` – en del ur samma vinkel som drönarfotot.
- `studio.html?modul=hus,oppningar,mark&ram=66&kam=9,3,14,4,2,0,45&lage=jul&bild=1` – flera delar, egen kamera i husramen, jul, med efterbehandling.
- `sno=0&natt=1` åsidosätter läget, till exempel för att jämföra med kvällsfotot (`kam=ref-kvall`).

`node verktyg/foto.mjs ut.png "studio.html?…" 1000 562` tar en bild och skriver ut trianglar, ritanrop och fel.
`python3 verktyg/jamfor.py ut.png docs/referens/66-dronare.jpg jamfor.png` lägger den bredvid fotot.

## Hela sidan

`node verktyg/serie.mjs mapp "kvalitet=hog&tid=5" 960x540 gata:dag:gatan entre:jul:entre` tar flera bilder i en enda sidladdning. Kameran är en av sidans vyer, ett namn i `data/kameror.json` eller tal i husramen. `FOTO_DELAR=1` skriver ut trianglar och ritanrop per del, och för den senaste skuggkartan.

`node verktyg/provkor.mjs` klickar igenom hela gränssnittet och rapporterar konsolfel. `PROV_TOM=1` byter ut de tunga delarna mot tomma, för att snabbt prova bara gränssnittet. Det går att dela upp: sist på raden väljer `gatan`, `krig` eller `mobil` en del, och delarna får köras var för sig i egna mappar.

`node verktyg/granser.mjs hog mellan lag` går genom dag, jul och nyår och räknar texturerna i varje shader. Fler än 16 går inte att rita på en vanlig dator.

Verktygen startar webbläsaren genom `verktyg/lasare.mjs`, som använder datorns grafikkort när det finns ett (se [LOKALT.md](LOKALT.md)), och delar på låsen i `.foto/`, så att bara så många som datorn orkar körs samtidigt.

`node verktyg/scen.mjs` tar bilder med ett eget litet program som styr kameran, klockan och livet på gatan. Hur det används står överst i filen. `FOTO_ADRESS` väljer en annan server än `http://localhost:5173/` och `FOTO_TID` den längsta väntan i sekunder.

## Statistiken

`app/statistik.ts` räknar på besökarens sida och skickar hela besöket till `POST /api/besok` på den egna servern: inga kakor, inget sparat i webbläsaren och ingenting till någon annan. Den byggs bara med `VITE_STATISTIK` (adressen dit den skickar), och `main.tsx` hämtar den först när bilden visas eller inte gick att visa. En flik som aldrig tas fram räknas inte.

- **Läser bara lagren** (sidans, gokartens och snöbollskrigets) och jämför med hur de såg ut förut. Nya saker i gränssnittet behöver därför inget anrop. Ett nytt spel läggs in i `SPELEN`, annars säger typkontrollen ifrån.
- **Det sidan gör av sig själv räknas inte**: helgens årstid (`adress.lageValt`), gatans nya kamera efter ett spel, att den som slutar gå hamnar i Hela gatan, att kameran går till Livet på gatan eller till huset eller den man följer i adressen utan att någon trycker, och att en länk öppnar ett spel. Det spelet räknas först när någon startar det. Lägger sidan till fler egna byten måste de undantas i `sidan`.
- **Tolvslaget** räknas när någon trycker på knappen, också strax före tolv på nyårsafton. Den som bara har sidan framme när klockan slår räknas inte.
- Koderna i `spar` och vilka värden servern tar emot står i `server/statistikregler.mjs`.
- `node verktyg/statistikprov.mjs` gör besök mot den riktiga servern med en enfärgad bild, på dator och på telefon, och öppnar sidan med siffrorna. Det trycker på knapparna efter deras namn, så byter en knapp namn eller plats ändras provet.
