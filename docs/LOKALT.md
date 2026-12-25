# Arbeta med Rallarringen på en egen dator

En dator med riktigt grafikkort ritar bilderna och kör proven mycket fortare än en molnsession, där processorn får rita. Här står hur datorn görs i ordning. Det görs en gång.

## Vad som behövs

- Windows, Mac eller Linux med ett grafikkort. En Mac med M-processor går bra. En server utan grafikkort, som en vanlig Unraid, ger ingen vinst.
- [Node.js](https://nodejs.org) 22.12 eller nyare och [Git](https://git-scm.com).
- Claude-appen för datorn, eller Claude Code i terminalen.
- Ungefär 3 GB ledigt på disken.

## Gör i ordning

Hämta projektet, om det inte redan finns på datorn. Logga in på GitHub när Git frågar:

```bash
git clone https://github.com/Fidreus/RallarringenHemsidav2.git
```

Finns det redan? Hämta den senaste versionen i stället:

```bash
git switch main
```

```bash
git pull --ff-only
```

Gå in i mappen och hämta det som sidan byggs med:

```bash
npm ci
```

Hämta webbläsaren till proven. Den är en egen Chromium och rör inte din vanliga webbläsare:

```bash
npm run verktyg
```

Kontrollera datorn. Kommandot ritar gatan i alla tre kvaliteterna och säger hur många bilder i sekunden kortet orkar:

```bash
npm run dator
```

Sist ska det stå `Allt är redo.`, och en rad ska säga `Grafikkortet ritar` med namnet på ditt kort. Står det i stället att processorn ritar fungerar allt, men långsamt: se Om något krånglar.

## Börja arbeta

Öppna mappen i Claude-appen på datorn och skriv vad du vill ha gjort. Vill du följa arbetet från telefonen: skriv `/remote-control` i chatten. Med Claude Code i terminalen går det också att starta så här i mappen, så dyker sessionen upp i telefonen:

```bash
claude remote-control
```

Datorn måste vara igång och vaken hela tiden medan något byggs.

En ny session vet inte vad som sagts i tidigare chattar. Det viktigaste, det som är bestämt och det som aldrig får hamna på sidan, står i [CLAUDE.md](../CLAUDE.md) och läses av sig självt. Dina foton och filmer finns inte i projektet: skicka dem igen om något ska se ut som på en bild.

## För den som bygger

- `npm run dev` startar sidan på http://localhost:5173/. De flesta verktygen i `verktyg/` tar bilderna därifrån, så låt den vara igång. `FOTO_ADRESS` väljer en annan, `PROV_ADRESS` för `granser.mjs`, och `provkor.mjs` tar adressen som första ord.
- Grafikkortet väljs av sig självt i `verktyg/lasare.mjs`. `GRAFIK=mjuk` låter processorn rita som i molnet, till exempel för att jämföra bilder. `GRAFIK=kort` stannar med en förklaring i stället för att falla tillbaka på processorn.
- Hur många webbläsare som får köras samtidigt räknas ut från antalet kärnor. `SAMTIDIGT=4` ändrar det.
- `node verktyg/scen.mjs` tar bilder av den riktiga sidan med ett eget litet program som styr kameran, klockan och livet på gatan. Hur det används står överst i filen.
- Ange alltid `tid=5` när bilder ska jämföras (`"kvalitet=hog&tid=5"`). Utan det hinner vind och vatten olika långt beroende på hur fort datorn ritar.
- Siffrorna från `npm run dator` gäller hela datorn, så kör det när inget annat prov är igång.
- På en Mac och i Linux skrivs inställningar före kommandot: `GRAFIK=kort node verktyg/dator.mjs`. I PowerShell på Windows sätts de först: `$env:GRAFIK='kort'; node verktyg/dator.mjs`.
- `verktyg/serverprov.mjs` provar servern som i Linux. På Windows körs det i WSL, i en egen kopia av projektet med eget `npm ci`: samma mapp fungerar inte i båda.
- Python-filerna i `verktyg/` och `src/` behövs bara när bilar, texturer eller kartor görs om från grunden.
- Webbläsaren till proven har ett eget `package.json` i `verktyg/`, så att den inte hämtas när sidan byggs för servern.

## Lägga ut

När allt är provat läggs versionen på `main`. Därifrån driftsätts [rallarringen.se](https://rallarringen.se) enligt Uppdatera i [DRIFT.md](DRIFT.md).

Förhandsvisningen på claude.ai (https://claude.ai/artifact/S6GMNpqoUPkDq6h8asSu8m) är en kopia vid sidan om. `node verktyg/forhandsvisning.mjs` bygger den och skriver vilka filer som ska skickas. Den som har verktygen för artefakter skickar dem med `publish_files`: hämta först versionen och vilka filer som ligger där, och skicka aldrig med något i `remove` och använd aldrig `mode: replace`. Båda tar bort filer för den som har sidan öppen.

## Om något krånglar

| Det står | Gör så här |
|---|---|
| `Playwright saknas` eller `Webbläsaren är inte hämtad` | `npm run verktyg` |
| `Projektets paket saknas eller är gamla` | `npm ci` |
| `Processorn ritar` fast datorn har ett grafikkort | Uppdatera grafikkortets drivrutin och starta om. `GRAFIK=kort` säger vad som gick fel. I WSL når webbläsaren sällan kortet: kör direkt i Windows |
| Webbläsaren startar inte i Linux | `npx --prefix verktyg playwright install-deps chromium` |
| `Port 5173 is already in use` | Sidan är redan igång i ett annat fönster. Är den startad i samma mapp: använd den. Annars: stäng den och försök igen |
| `running scripts is disabled on this system` (Windows) | Skriv `npm.cmd` i stället för `npm`, eller använd Kommandotolken |
| `Väntar på sin tur` | Andra prov kör redan. Det börjar av sig självt när det blir ledigt |
