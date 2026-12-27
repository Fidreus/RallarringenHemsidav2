# Rallarrallyt: gokart på Rallarringen

Ett gokartspel mitt i 3D-världen, för barn och vuxna på gatan. Man ska förstå det på tio sekunder, skratta inom en minut och vilja köra ett varv till.

## Känslan

- Lätt att köra, roligt att bli bra på. Full gas hela tiden går att ta sig runt på, men den som sladdar rätt och kör bra spår vinner.
- Gokarten ska kännas låg, kvick och lite för stark. Fartkänsla före verklighetstrogen fysik.
- Humorn är svensk och vardaglig: kanelbullar, reflexväst, fikapaus, robotgräsklippare.
- Alltid något på gång men aldrig orättvist länge: ingen träff kostar mer än ungefär 1,3 sekunder.

## Banan

Slingan mitt i gatan (kanterna i `src/varld/gatukant.ts`): från nr 66 norrut längs västra skänkeln, höger vid nr 56–58, österut på norra gatan, höger vid nr 22–24 och tillbaka sydväst förbi 20, 18, 16 och 14 till hårnålen vid nr 12 och 66. Ungefär 313 m. Mål och start ligger på raksträckan utanför nr 64 och 66. Tre varv.

- Asfalt är snabbast. Gräs, grus och rabatter bromsar men stoppar inte. Triangeln i mitten går att gena över: ojämn, bromsar, men med en hopprampa av plywood som gör genvägen lönsam bara om man träffar rampen med turbo.
- Hus, häckar, murar, stolpar, träd, bänkar, postlådor och parkerade bilar är fasta. De läses ur samma data som världen byggs av (`HINDER` i `gata/prylar/hinder.ts`, tomterna och `GEMENSAMT` i `gata/data.ts`, `PLATSER` för julpyntet, väggarna på typ B och C i `gata/husB/form.ts`, övriga hus ur `data/karta.json`), så att det man ser och det man kör på är samma sak. Bara de yttersta kvistarna på en buske får man skrapa i, och växter under en halvmeter går att köra över. Man studsar mjukt och glider längs hindren, man fastnar aldrig. Den som ändå hamnar fel, står fast eller kör bakvänt länge lyfts tillbaka till banan.
- Uppfarter och tomter går att köra in på en bit, men spelet leder tillbaka.
- Halmbalar i ytterkurvorna, koner, vimplar mellan stolpar, pilskyltar, startbåge med texten RALLARRALLYT, schackrutig mållinje. Inga namn på boende, inga registreringsskyltar, inga verkliga personer.
- Lösa saker som flyger när man kör på dem: koner, kartonger, bollar, tomma sopkärl. I julläget också snögubbar på triangeln som går i bitar. De kommer tillbaka efter en stund.
- Vid starten kommer någon förbi. På dagen ska grannens robotgräsklippare över gatan mitt i nedräkningen, stannar framför kartarna, får bråttom och klipper sedan på gräset. I jul står en snögubbe där som vinkar när man kommer och hoppar när man går i mål. De är bara bild (`bild/gast.ts`) och håller sig utanför vägen när loppet är igång.

## Sigge på banan

Katten Sigge går över hela gatan och sätter sig gärna mitt på vägen även när någon kommer. Det gör han i loppet också, dag och jul: två eller tre gånger på tre varv, aldrig vid starten och aldrig på väg in i första kurvan. Då går han ut från kanten, sitter kvar ungefär nio sekunder, tvättar sig och går vidare till andra sidan.

- **Platserna** står i `SIGGE` i `bana.ts`: på västra raksträckan (s 50, från varv två) och på östra (s 239,7). Båda har fri sikt minst 25 m och plats för en kart på var sida. Han går ut när den främsta är drygt hundra respektive sjuttio meter bort.
- **I god tid**: en gul skylt med kattsiluett och "Sigge!" 27–28 m före, med två lampor som blinkar när han är ute, samma märke på skärmen när han är framför dig, en prick på kartan, och en ring på marken och ett svävande märke där han sitter.
- **Ingen kan röra honom.** Kör man rakt på bromsar karten av sig själv och sladdar runt, med nosen rätt efteråt. Det kostar ungefär en sekund. Sigge tittar på dig och tvättar tassen. Regeln ligger sist i varje steg (`stegFredad` i `fysik.ts`), så den gäller även den som blivit knuffad, snurrar eller har turbo.
- **Tätt förbi i fart** utan att störa: "Sigge spinner" och en liten turbo. En gång per besök.
- Snöbollar och vattenballonger studsar mot en ring runt honom, robotgräsklipparen kör runt och fläckar glider åt sidan.
- Datorförarna väljer sida i god tid och kör förbi i två köer. Hjälpratten väjer också.
- I tidskörningen sitter han vid vägkanten och tittar på, så att tiderna går att jämföra. I fri körning promenerar han hela tiden längs gatan och sätter sig lite var som helst.

Allt ligger i reglerna (`sigge.ts`, `Lopp.sigge` och händelsen `sigge` i `typer.ts`): samma frö ger samma promenad. `bild/sigge.ts` ställer bara dit samma figur som på gatan (`skapaSigge`). Så länge spelet är öppet får resten av livet på gatan veta det genom `liv.lopp(true)`, och `liv.lopp(false)` när det stängs, så att han inte är på två ställen.

## Lägen

1. **Lopp**: du mot fem förare, tre varv, med paket att plocka. Svårighet: Lugn, Lagom, Vild.
2. **Tidskörning**: ensam, tre bullar per varv, spökförare av ditt bästa varv.
3. **Fri körning**: kör var du vill på hela gatan och leta tio gömda bullar (jul: pepparkakor). Ingen tid, inga motståndare. Bra för de minsta: med "hjälpratt" håller karten sig på gatan av sig själv.

Hjälpratten går att slå på i alla lägen. Den gasar och svänger med, likadant på tangentbord, handkontroll och telefon.

Rekorden sparas i webbläsaren, dag och jul för sig: bästa varv, bästa placering och tid per svårighet, flest hittade bullar, och det bästa med var och en av förarna. I menyn sitter en rosett med placeringen på de förare man kommit på pallen med, och affischen räknar hur många av de sex man vunnit med (på telefon har topplistan den platsen). Första segern med en förare får en egen stämpel på resultatet.

## Topplistan

Tio platser på varje lista, sommar (`dag`) och vinter (`jul`, som också gäller i Vinter och på nyår) för sig: **snabbaste varvet** (lopp och tidskörning), **snabbaste loppet** (tre varv i lopp) och **snabbast till alla tio** gömda bullar i fri körning. Ett lopp ger högst en rad på varje lista. Svårigheten och hjälpratten hindrar ingen från att komma med men står på raden. Vid lika tid står den kvar som var först.

Kom tiden med står platsen i resultatet, med ett namnfält som är ifyllt sedan förra gången. Fältet tar aldrig fokus själv, och Esc ångrar det man skrev och lämnar fältet. Den som kör vidare utan att trycka på Spara får det namn som står i fältet, och är det tomt står det "Hemlig förare". Varvet i ett lopp som avbryts räknas också.

I startmenyn ligger listan genomskinlig över åkarna, som i en tv-sändning: **tavlan**. Den visar listan för det valda läget (Lopp, Tidskörning, Fri körning) och sidans årstid, och byts i samma stund som man väljer, i en våg uppifrån och ner på en tredjedels sekund. Platserna som ingen tagit står kvar som streckade rader, som på en anmälningslista, så tavlan är alltid lika stor. Innan servern har svarat är alla platser streckade: att listan är tom står där först när det är säkert. På bred skärm hänger den bredvid arket med alla tio, och kameran lägger åkarna i det fria mellan arket och tavlan (`#skift` i `index.ts` räknar med samma mått som `.rr > .rr-tavla` i `spel.css`). På telefon och i små fönster täcker arket hela bilden, och då ligger de tre bästa över affischens färgfält, med namnen på ena sidan om föraren och tiderna på den andra. Med webbläsarens rader framme blir det ofta två eller en. På telefon på tvären hänger den i startbågen med fler rader, och där fältet är lågt ryms bara den bästa. Tavlan är bara till för att titta på. Knappen Topplista öppnar hela listan med datum, svårighet och hjälpratt. Så länge menyn är uppe hämtas listan om en gång i minuten, så att grannens nya tid dyker upp.

Texten på tavlan ska gå att läsa mot allt som kan synas bakom, medan bilden rör sig. Tonen under raderna är tunn, och en mörk kant runt bokstäverna tar det som är ljusast (lyktor, moln, vita väggar). `toppprov.mjs` räknar kontrasten på en färdig bild, minst 4,5 till 1. Lägg aldrig `backdrop-filter` där: oskärpan skulle räknas om för varje bild i spelet bakom.

Koden är `topplista.ts` (listorna och var de bor), `ui/Topplista.tsx` och `ui/Tavla.tsx`. En tid under det som banan medger tas aldrig in: `minstaTider` i `lopp.ts` räknar med högsta fart med turbo och vindsug hela vägen, och genvägen varje varv.

### Servern

Utan server gäller listan "på den här enheten" och sparas i webbläsaren. Med en adress i `VITE_TOPPLISTA` när sidan byggs (till exempel i `.env.local`) gäller den "hela gatan". Enhetens lista visas direkt och byts mot serverns när den kommer. Svarar servern inte inom 6 sekunder väntar raden på enheten och skickas nästa gång. Allt servern ska kunna:

- `GET <adress>?lista=jul-varv` svarar `{"rader":[...]}`, de tio bästa. Listorna heter `dag` eller `jul`, bindestreck, `varv`, `lopp` eller `bullar`.
- `POST <adress>?lista=jul-varv` med en rad som JSON (skickas som `text/plain`, så att webbläsaren inte frågar om lov först) sparar den och svarar `{"rader":[...],"plats":3}`, eller `"plats":null` om den inte kom med.
- Svara med `Access-Control-Allow-Origin` om sidan ligger på en annan adress.

| fält | |
|---|---|
| `id` | 1–40 tecken: a till z, siffror, bindestreck och understreck, och först en bokstav eller siffra. Inget annat, för id klistras in i kommandon när en rad ska bort. Samma id en gång till ger ingen ny rad och ändrar inte den gamla, men svaret är som vanligt: spelet skickar igen när svaret kom bort |
| `namn` | 0–14 tecken utan styrtecken, osynliga tecken och mellanslag i kanterna. Tomt = hemlig förare |
| `forare` | `rav`, `alg`, `igelkott`, `skata`, `ekorre`, `gravling` |
| `tid` | sekunder med högst tre decimaler |
| `nar` | när tiden sattes, millisekunder sedan 1970 |
| `svarighet` | `lugn`, `lagom`, `vild`, eller `null` för den som körde ensam |
| `hjalpratt` | sant eller falskt |

Servern kan inte lita på det som skickas. Den måste själv kontrollera listans namn, alla fält ovan, att tiden är rimlig, och att det inte kommer fler än ungefär tio rader i minuten från samma håll. Den som bygger den behöver också kunna ta bort en rad, för namnen syns för hela gatan, och ska inte spara något mer om den som körde än raden själv.

- Tiden: spelet tar in varv från 14,0 s, lopp från 41,9 s och bullar från 21,7 s, och ingenting över en timme. Siffrorna skrivs ut av `node verktyg/toppprov.mjs` och ändras om banan gör det. Serverns egna gränser (`MINST` i `server/regler.mjs`) ligger strax under, så att en tid som spelet har visat aldrig nekas. `serverprov.mjs` säger till om de inte passar längre.
- Ligger `nar` i framtiden går klockan fel i telefonen. Då sätter servern sin egen tid och tar in raden.
- En rad som är borttagen kommer inte in igen. Den som skickar den får ett vanligt svar.

Servern finns i `server/` och provas med `node verktyg/serverprov.mjs`. Hur den körs hemma på en Unraid står i [DRIFT.md](DRIFT.md).

Svarskoder: 400, 409, 413 och 422 betyder att raden aldrig tas in, då slänger spelet den. Allt annat, till exempel 429 för den som skickar för ofta och 500, betyder försök igen senare.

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
- Startskott: gasa i rätt ögonblick vid nedräkningen så får man en rivstart. Den som gasar för tidigt missar den bara. Hjulspinn får man på Vild, och inte med hjälpratt.
- Dra på bakom någon: vindsug efter 1 s.
- Vinter: mindre grepp på asfalten, längre sladdar, snörök i stället för däckrök.
- Tangentbord (pilar eller WASD, mellanslag eller Z sladd, skift eller X sak, C titta bakåt, R tillbaka, Esc paus), handkontroll, och telefon: styr med vänster tumme, gasen går av sig själv, stora knappar för sladd och sak till höger.
- Tillbaka till banan: ett tryck räcker för den som står fast eller är fel ute. Den som är på väg åt rätt håll på vägen måste hålla in knappen i 0,6 s, för den sitter bredvid sladd och sak. En gång var tredje sekund räcker.

## Ljudet

Allt skapas i webbläsaren med Web Audio, inga ljudfiler: motorer, däck, studsar, paket, nedräkning, målgång. Går att stänga av, och startar alltid först efter ett tryck.

## Nattlopp på nyår

När sidan visar nyår (`v.nyar`) är spelet ett nattlopp. Reglerna, banan, tiderna och topplistan är julens (`arstid` är fortfarande `'jul'`), bara ljuset och det som smäller är nytt. Det hämtas först när det behövs, så dag och jul är orörda.

- **Man ser vägen**: ett enda spotljus framför den egna karten (inte på lägsta nivån), ett längre sken på snön framför alla kartar, glöd kring lyktorna fram och bak, snökäppar med reflex som lyser i strålkastaren och böjer sig när man kör på dem, marschaller bakom snitselbandet och ljusslingor på halmen. Var de står räknas ut i `vagljus.ts`, ritas i `bild/natt.ts`. Marschaller står aldrig nära halm, häck eller trä.
- **Fyrverkerier** (`nyar.ts`, genom tablån i `varld/nyar/tabla.ts`): lugnt på himlen medan lamporna räknar ner, två raketer när de slocknar, en port av fontäner strax efter mållinjen när ledaren eller man själv är på väg in, och en salut vid målgången. Kraften följer placeringen, och en seger eller ett nytt rekord får allt. Ledaren får en liten. Raketerna går upp bakom husen norr om banan, så att de syns rakt fram men aldrig skymmer vägen. Den som lämnar loppet hör inga skott efteråt. Pausar man medan lamporna räknar ner får himlen liv igen under tiden. Den som bett om mindre rörelse får en hälften så stor salut.
- **Efter målgången** ställer sig kameran lågt bakom karten och ser upp mot saluten. Remsan "I mål" ligger längst ner, så att himlen är fri, och resultatet kommer först när saluten har brunnit ut, sex sekunder efter målgången.
- **Tolvslaget** kan komma mitt i ett lopp. Då skjuter spelet inga egna raketer, bara fontänerna och en liten salut, och loppet blir exakt detsamma.
- **Fri körning**: snitselbandet går en bit utanför grannarna som firar på gräset (`FEST` i `varld/nyar/platser.ts`). I loppet går banan aldrig dit.
- **Smällarna hörs** med spelets eget ljud, svagare än motorn (den egna saluten ungefär lika starkt), och tystnar i pausen.

## Så är koden delad

`src/spel/gokart/typer.ts` är avtalet mellan delarna.

- **Reglerna** (`bana.ts`, `fysik.ts`, `lopp.ts`, `forare.ts`, `saker.ts`, `sigge.ts`) är ren TypeScript utan Three.js och utan DOM. Fasta steg på 1/120 s, slump bara genom `slump(frö)`. Samma knapptryckningar ger alltid samma lopp, så allt går att prova utan webbläsare med `node verktyg/spelprov.mjs`.
- **Bilden** (`bild/`) läser reglernas läge och ritar: gokartar och förare, banans saker, effekter, kameran. Reglerna räknar med barmark även i jul. `snodjup.ts` läser av hur tjock snön är i världens egna marknät, så att kartar, halmbalar och skuggor står uppe på plogvallarna och inte inuti dem.
- **Ljudet** (`ljud.ts`) och bildens effekter lyssnar på reglernas händelser.
- **Rutorna** (`ui/`) är React: meny, mätare, minikarta, resultat, topplista, tavlan i menyn, tumknappar. `lager.ts` håller skedet, valen och rekorden, `topplista.ts` topplistorna.
- `index.ts` är en `Upplevelse` (se `varld.ts`) som knyter ihop allt. Där ett ark täcker en del av bilden (menyn, pausen, resultatet på bred skärm) glider motivet åt sidan så att karten syns bredvid. På telefon täcker arket allt, och då ritas ingenting förrän man kör igen eller vrider skärmen.

Världens koordinater används överallt: x öster, y upp, z söder, meter. En kart med riktning 0 pekar mot -z (norr), och riktningen ökar moturs sett uppifrån (som `rotation.y`).

## Prova

- `node verktyg/spelprov.mjs` kör alla regelprov utan webbläsare: varvtider, sladd, ramp, hårnål, tusentals slumpade körningar mot hindren, hela lopp. Provet `varlden` jämför hindren med det som står i världen, dag och jul: inget synligt får gå att köra rakt igenom, och ingen osynlig vägg får stå där det ser fritt ut. Kör det när något flyttats på gatan. Proven `sigge`, `siggefred` och `siggefri` provar katten: ingen får röra honom, ingen får fastna och tiderna får bli högst två procent sämre.
- `node verktyg/spelprov.mjs nyar` provar nattloppet: en salut per målgång, kraften, att ett avbrutet lopp tystnar, tolvslaget mitt i ett lopp och i pausen, att inget ljud blir kvar efter tio lopp, och att ingen kan köra på grannarna, tårtorna eller marschallerna.
- `node verktyg/toppprov.mjs` provar topplistan: ordningen, namnen, trasigt minne, gränserna och en låtsasserver som går ner och kommer upp igen. Med `--bilder` även rutorna, i sju storlekar och utan 3D-världen, med bilder i `.foto/topp`. Med `--tavlan` bara tavlan i startmenyn: varje läge och årstid i 22 storlekar, med fulla och tomma listor, växlingen med tangentbord och handkontroll, avbrutna byten, en server som dröjer, krockar, att inget annat i menyn flyttar sig, och kontrast. Ligger det stillbilder ur menyn i `.foto/tavla/bak` (`jul*.png`, `dag*.png`, 1920x1080) visas tavlan mot dem.
- `node verktyg/spelfoto.mjs --prov "kvalitet=lag&lage=dag"` provar spelet i den riktiga sidan: bildtakter, paus, byte av årstid och kvalitet, läckor, att livet på gatan får veta när spelet öppnas och stängs, och att gatan är som förut efteråt. `SPEL_NIVA=mellan` provar i en annan nivå.
- `node verktyg/spelfoto.mjs <mapp> "kvalitet=lag&lage=jul" 960x540 start hopp mal` tar bilder i valda ögonblick. Överst i filen står vilka som finns.
