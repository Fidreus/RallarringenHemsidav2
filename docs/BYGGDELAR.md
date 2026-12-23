# Så är världen byggd

Världen består av delar i `src/varld/<del>/`. Varje del är ren Three.js, bygger sin egen grupp och känner inte till de andra.

## Regler för en del

- `index.ts` exporterar en funktion som ger en `Del` (`typer.ts`): `grupp`, `sattLage`, `uppdatera`, `kasta`.
- Meter, y upp. Världens x är öst och z söder. Det som hör till nr 66 byggs i husramen och ställs på plats med `placera66` (`plats.ts`).
- Mått hämtas ur `hus/matt.ts` (huset) och `tomt.ts` (tomten). Båda är uppmätta i foton. Ändra aldrig ett mått på ett annat ställe.
- Snö, mörker, vind och tid läses från `miljo.ts` (`uSno`, `uNatt`, `uTid`, `uVind`). Uppåtvända ytor får snö med `medSno`. Lägesbyten ska inte bygga om material.
- Material: `MeshStandardNodeMaterial` eller `MeshPhysicalNodeMaterial` från `three/webgpu`, noder från `three/tsl`. Koden ska fungera i både WebGL 2 och WebGPU: inga `ShaderMaterial`, ingen GLSL, inga compute-shaders.
- Högst 16 texturer per material i WebGL 2, och skuggor och omgivningsljus tar upp till fem av dem.
- Texturer hämtas från Poly Haven (CC0) via `tillgangar/<del>.json` och `npm run tillgangar`. UV i meter, `pbr(namn, meter)` i `texturer.ts`.
- Slump görs med `slump(frö)` så att världen ser likadan ut varje gång.
- Inga registreringsskyltar, namn eller personer.

## Studion

`npm run dev`, sedan till exempel:

- `studio.html?modul=hus&kam=ref-dronare` – en del ur samma vinkel som drönarfotot.
- `studio.html?modul=hus,oppningar,mark&ram=66&kam=9,3,14,4,2,0,45&lage=jul&bild=1` – flera delar, egen kamera i husramen, jul, med efterbehandling.
- `sno=0&natt=1` åsidosätter läget, till exempel för att jämföra med kvällsfotot (`kam=ref-kvall`).

`node verktyg/foto.mjs ut.png "studio.html?…" 1000 562` tar en bild och skriver ut trianglar, ritanrop och fel.
`node verktyg/serie.mjs <mapp> "kvalitet=lag&tid=1" 960x540 namn:dag:gatan namn2:jul:hus40` tar många bilder i en enda sidladdning, vilket är mycket snabbare. Med `FOTO_SIDA=studio.html` visas bara valda delar. Kameran kan vara `hus40` (nr 40 från gatan), `bak40`, ett namn i `data/kameror.json` eller åtta tal.
`node verktyg/provkor.mjs` klickar sig igenom sidan.
`python3 verktyg/jamfor.py ut.png docs/referens/66-dronare.jpg jamfor.png` lägger den bredvid fotot.

## Adressval för den som bygger

- `?prov` lägger världen i `window.__varld`.
- `?foto` väntar in allt och svarar i `window.__foto`, för verktygen.
- `?kvalitet=lag|mellan|hog`, `?webgpu`, `?lage=jul`.

Hela gatan: [GATAN.md](GATAN.md). Gokartspelet: [SPEL.md](SPEL.md).
