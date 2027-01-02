# Snöbollskriget

Röda mot blå på triangeln mitt emot nr 66, fyra i varje lag, i tre minuter. På sommaren heter det Vattenkriget: halmbalar i stället för snöblock och vattenballonger i stället för snöbollar. Reglerna är desamma. Ett barn ska förstå det på tio sekunder och oftast vinna på lugn.

## Så spelas det

- En **träff** ger laget 1 poäng. Att ta motståndarnas **flagga** och bära hem den till det egna fortet ger 5. Flest poäng vinner. Står det lika vinner nästa poäng, och efter 30 sekunder till är det oavgjort.
- Håll inne för att dra armen bakåt, släpp för att kasta. Ju längre bakåt, desto längre kast. Bågen visar var bollen slår ner. Står någon alldeles framför sänker siktstödet kastet, så att bollen inte går över huvudet.
- Man bär sex bollar. Nya kramas där man står, eller fylls på sommaren. Med alla sex i famnen lagar samma knapp den trasiga muren framför.
- Efter tre träffar är man **nersnöad** (på sommaren genomblöt): då går det inte att kasta eller ta flaggan förrän man värmt sig vid bordet i det egna fortet. Ingen är ute ur spelet, och den som är på väg hem kan inte träffas.
- Murarna går sönder. Det som står på en bit som försvinner rasar.
- Den som bär flaggan går lite långsammare. Tappad ligger den kvar i tolv sekunder. En medspelare tar hem den genom att gå fram till den.
- **Sigge** kommer ut en eller två gånger, sätter sig mitt på fältet och går hem när han tröttnat. Ingen boll når honom.
- **Johnny** svänger in med hjullastaren två gånger och skjuter upp en driva mitt på fältet att gömma sig bakom.

| | Dator | Handkontroll | Telefon |
|---|---|---|---|
| gå | W A S D | vänster spak | vänster tumme |
| sikta | musen eller pilarna | höger spak | dra med höger tumme |
| kasta | klick eller mellanslag | RT, RB | Kasta |
| ducka | Skift eller C | LT, B | Ducka |
| krama, laga (håll in) | E | X | Krama |
| paus | Esc eller P | Start | pausknappen |

De tre första matcherna börjar med ett tips i taget under ställningen: sikta, gå och kasta. Det försvinner när man gjort det, annars efter åtta sekunder. Ett kort tryck på E, X eller Krama räcker till en hel boll.

Datorn spelar de sju andra, och alla åtta bakom menyn. De fuskar inte: de laddar lika länge som en människa och ser bara det som inte är gömt.

Bara den som spelar räknas på **topplistan**: flest egna poäng i en match, en lista per årstid och svårighet. Vinter, Jul och Nyår delar lista. Servern beskrivs i [SPEL.md](SPEL.md).

## Så är koden delad

Allt ligger i `src/spel/snokrig/`, uppbyggt som gokarten. `typer.ts` är avtalet mellan delarna: reglerna räknar, bilden, ljudet och rutorna läser.

- **Reglerna**, utan bild och i fasta steg (60 i sekunden). Samma frö och samma styrning ger samma match. `match.ts` knyter ihop allt, `falt.ts` säger var forten, skydden och gränsen är, `fysik.ts` räknar rörelser och bollar, `dator.ts` och `sokvag.ts` är datorspelarna, `sigge.ts`, `lastare.ts` och `lastarvag.ts` gästerna.
- **Bilden** i `bild/`: `slagfalt.ts` (murar, spår, flaggor, bord, gräns och ljus), `folk.ts` (de åtta), `kast.ts` (bollarna och bågen), `gaster.ts` (Sigge och hjullastaren), `skylt.ts` (Du, ovanför spelaren i nedräkningen) och `kamera.ts`.
- **Rutorna** i `ui/`, med `lager.ts` (skeden, val och rekord), `ord.ts` (det som heter olika på vintern och sommaren) och `topplista.ts`.
- `styrning.ts` läser knapparna, `ljud.ts` gör allt ljud i webbläsaren, `runtom.ts` lånar triangeln av livet på gatan.
- `index.ts` driver spelet: bygger i steg bakom rutan, räknar reglerna, säger till bilden och ljudet, och städar efter sig. Slagfältet byggs en gång per årstid och kvalitet och används i alla matcher.

Hinder på triangeln (granen, björkarna, renarna, lyktorna) läses ur gatan. Flyttas något där flyttar det sig i spelet också: kör då `snokrigprov.mjs`.

Medan spelet är öppet är triangeln spelets. Gatans Sigge, hjullastare och bilar är borta, djur och nissar håller sig utanför, och på nyår flyttar grannarna in sin fest. Allt kommer tillbaka när man går till gatan.

## Det som går att ställa in

| Vad | Var |
|---|---|
| matchens längd, förlängning, antal bollar, träffar till nersnöad, poäng | överst i `typer.ts` |
| fart, tid att krama, laga och värma sig, hur mycket en boll tar av muren, siktstödet | `REGLER` i `match.ts` |
| hur nära någon ska vara för att kastet ska gå rakt på i stället för i en båge | `NARA` i `fysik.ts` |
| hur duktiga kompisarna och motståndarna är per svårighet, och hur gärna de skonar spelaren | `DUKTIG` och `SKONA` i `dator.ts` |
| fortens plats, murarnas höjd och bredd | överst i `falt.ts` och `BYGGE` |
| när Johnny kommer | `KOMMER` i `lastare.ts` |
| hur länge Sigge sitter | `SITTER` i `sigge.ts` |
| kamerans avstånd och höjd | `BAK`, `HOGER` och `UPP` i `bild/kamera.ts` |
| hur länge man ser jublet innan resultatet | `JUBEL` i `index.ts` |
| styrkan i skakningarna | `#kann` i `index.ts` |

Ändras matchens längd, antalet bollar eller tiden att krama kan fler poäng vara möjliga. Provet `grans` räknar ut hur många och säger till om `KRIG.hogst` i `server/regler.mjs` måste höjas.

## Prova

- `node verktyg/snokrigprov.mjs` kör reglerna utan webbläsare: fältet, kasten, också på nära håll, murarna, flaggorna, gästerna, att ingen kompis skymmer siktet, slutbilden (att vinnarna syns) och hela matcher, dator mot dator och med påhittade spelare. Ett ord efter kör bara de proven: `node verktyg/snokrigprov.mjs mur flagga`.
- `node verktyg/snokrigfoto.mjs --prov "kvalitet=lag&lage=jul"` spelar en match i den riktiga sidan med tangenter och mus: startar, går, kastar, träffar, tar flaggan, blir nersnöad, pausar, slutar. Dessutom bildtakter, läckor, byte av årstid och att gatan är som förut efteråt. `SPEL_NIVA=mellan` före byter också kvalitet, precis när matchen startas och mitt i den.
- `node verktyg/snokrigfoto.mjs <mapp> "kvalitet=mellan&lage=vinter" 1280x720 meny mur full johnny sigge slut resultat` tar bilder i valda ögonblick. Överst i filen står vilka som finns. `jmf=1` skriver också vad spelet kostar utöver gatan.
- `node verktyg/krigsljudprov.mjs` mäter ljudet.
- `node verktyg/ytprov.mjs .foto/yta krig` provar menyn, mätarna, pausen och resultatet i alla skärmstorlekar: inget får krocka, kapas eller hamna utanför.
- Topplistan provas tillsammans med gokartens, i `toppprov.mjs` och `serverprov.mjs`.
