# Rallarrallyt: gokart på Rallarringen

Ett gokartspel mitt i 3D-världen, för barn och vuxna på gatan. Man ska förstå det på tio sekunder, skratta inom en minut och vilja köra ett varv till.

## Känslan

- Lätt att köra, roligt att bli bra på. Full gas hela tiden går att ta sig runt på, men den som sladdar rätt och kör bra spår vinner.
- Gokarten ska kännas låg, kvick och lite för stark. Fartkänsla före verklighetstrogen fysik.
- Humorn är svensk och vardaglig: kanelbullar, reflexväst, fikapaus, robotgräsklippare.
- Alltid något på gång men aldrig orättvist länge: ingen träff kostar mer än ungefär 1,3 sekunder.

## Banan

Slingan i kartan (`data/karta.json`): från nr 66 norrut längs västra skänkeln, höger vid nr 56–58, österut på norra gatan, höger vid nr 22–24 och tillbaka sydväst förbi 20, 18, 16 och 14 till hårnålen vid nr 12 och 66. Ungefär 320 m. Mål och start ligger på raksträckan utanför nr 64 och 66. Tre varv.

- Asfalt är snabbast. Gräs, grus och rabatter bromsar men stoppar inte. Triangeln i mitten går att gena över: ojämn, bromsar, men med en hopprampa av plywood som gör genvägen lönsam bara om man träffar rampen med turbo.
- Hus, häckar, murar, stolpar, träd och parkerade bilar är fasta. Man studsar mjukt och glider längs dem, man fastnar aldrig. Den som ändå hamnar fel, står fast eller kör bakvänt länge lyfts tillbaka till banan.
- Uppfarter och tomter går att köra in på en bit, men spelet leder tillbaka.
- Halmbalar i ytterkurvorna, koner, vimplar mellan stolpar, pilskyltar, startbåge med texten RALLARRALLYT, schackrutig mållinje. Inga namn på boende, inga registreringsskyltar, inga verkliga personer.
- Lösa saker som flyger när man kör på dem: koner, kartonger, bollar, tomma sopkärl. I julläget också snögubbar på triangeln som går i bitar. De kommer tillbaka efter en stund.

## Lägen

1. **Lopp**: du mot fem förare, tre varv, med paket att plocka. Svårighet: Lugn, Lagom, Vild.
2. **Tidskörning**: ensam, tre bullar per varv, spökförare av ditt bästa varv. Rekordet sparas i webbläsaren.
3. **Fri körning**: kör var du vill på hela gatan och leta tio gömda bullar (jul: pepparkakor). Ingen tid, inga motståndare. Bra för de minsta: med "hjälpratt" håller karten sig på gatan av sig själv.

## Förarna

Djur från skogen bakom gatan: Räven, Älgen, Igelkotten, Skatan, Ekorren och Grävlingen, tecknade med enkla tydliga former, hjälm och var sin kartfärg. I julläget har de tomteluva. Små skillnader: Älgen är tung och snabb på raksträckan, Ekorren lätt och kvick ur kurvorna, och så vidare. Ingen är klart bäst.

## Sakerna i paketen

Paketen svävar i rader över vägen (dag: bruna postpaket, jul: julklappar). Man har en sak åt gången. Den som ligger efter får oftare de starka.

| id | dag | jul | verkan |
|---|---|---|---|
| bulle | Kanelbulle | Lussekatt | turbo i 1,3 s |
| bullar | Tre bullar | Tre lussekatter | tre turbo |
| boll | Vattenballong | Snöboll | kastas framåt (bakåt med titta-bakåt intryckt), den som träffas snurrar ett varv |
| pol | Trädgårdsslang | Isfläck | lägger en hal fläck bakom sig |
| klippare | Robotgräsklippare | Robotgräsklippare med tomteluva | kör längs banan och jagar den framför |
| vast | Reflexväst | Reflexväst | skydd i 6 s, lyser |
| fika | Fikapaus | Fikapaus | alla framför dig tar en fikapaus: halv fart i 2 s, ångande kopp över karten. Bara för de två sista |

## Körningen

- Gas, broms och back, styr, sladd (hopp + sladd), använd sak, titta bakåt, tillbaka till banan.
- Sladda genom en kurva: gnistor efter 0,7 s (blå, liten turbo) och 1,5 s (orange, stor turbo) när man släpper.
- Startskott: gasa i rätt ögonblick vid nedräkningen så får man en rivstart, för tidigt ger hjulspinn.
- Dra på bakom någon: vindsug efter 1 s.
- Vinter: mindre grepp på asfalten, längre sladdar, snörök i stället för däckrök.
- Tangentbord (pilar eller WASD, mellanslag sladd, skift eller X sak, C titta bakåt, R tillbaka, Esc paus), handkontroll, och telefon: styr med vänster tumme, gasen går av sig själv, stora knappar för sladd och sak till höger.

## Ljudet

Allt skapas i webbläsaren med Web Audio, inga ljudfiler: motorer, däck, studsar, paket, nedräkning, målgång. Går att stänga av, och startar alltid först efter ett tryck.

## Så är koden delad

`src/spel/gokart/typer.ts` är avtalet mellan delarna.

- **Reglerna** (`bana.ts`, `fysik.ts`, `lopp.ts`, `forare.ts`, `saker.ts`) är ren TypeScript utan Three.js och utan DOM. Fasta steg på 1/120 s, slump bara genom `slump(frö)`. Samma knapptryckningar ger alltid samma lopp, så allt går att prova utan webbläsare med `node verktyg/spelprov.mjs`.
- **Bilden** (`bild/`) läser reglernas läge och ritar: gokartar och förare, banans saker, effekter, kameran.
- **Ljudet** (`ljud.ts`) och bildens effekter lyssnar på reglernas händelser.
- **Rutorna** (`ui/`) är React: meny, mätare, minikarta, resultat, tumknappar.
- `index.ts` är en `Upplevelse` (se `varld.ts`) som knyter ihop allt.

Världens koordinater används överallt: x öster, y upp, z söder, meter. En kart med riktning 0 pekar mot -z (norr), och riktningen ökar moturs sett uppifrån (som `rotation.y`).
