# Drift: Rallarringen på Unraid

En körbok för den som ska få upp sidan och hålla den igång. Den är skriven så att en AI-agent som aldrig har sett projektet kan följa den, och så att ägaren kan läsa med och förstå vad som händer.

## Målet

https://rallarringen.se visar gatan i 3D, och topplistan i gokartspelet är gemensam för alla som kör.

```
besökare
   |  https
Cloudflare        orange moln. Sparar de tunga filerna närmare besökaren
   |  https, rakt till routern hemma
Traefik           finns redan på Unraid. Släpper bara in Cloudflare och det egna nätet
   |  http, på Traefiks dockernät
rallarringen      den här containern. Visar sidan och svarar på /api/topplista
   |
/mnt/user/appdata/rallarringen     topplistan, en liten fil per lista
```

Allt som hör till sidan ligger i en container. Ingen databas, ingen öppen port på Unraid, och inget sparas om besökarna mer än raderna på topplistan.

Klart är det när allt det här stämmer:

1. Provkommandot i steg 10 svarar bara OK och INFO, och slutkoden är 0.
2. En tid som körs på en telefon syns på topplistan i en annan telefon eller dator.
3. `docker compose ps` säger `healthy`.
4. Ägaren har fått rapporten som står sist i det här dokumentet.

## Det här behöver agenten

- Den här filen. Den ligger i projektet, men agenten behöver den innan koden är hämtad.
- En terminal på Unraid som root: knappen `>_` uppe till höger i Unraids webbsida, eller ssh dit från en annan dator. Ägaren ordnar inloggningen.
- Docker igång på Unraid, och `docker compose` (tillägget Compose Manager Plus, eller det äldre Compose Manager).
- Traefik igång på samma Unraid.
- Ägaren i närheten för det som står under Gränser och för frågorna i steg 3.

Kommandona från steg 3 och framåt körs på Unraid i mappen `/mnt/user/appdata/rallarringen-kod`. Den som kör varje kommando för sig över ssh börjar varje gång med att gå dit:

```
cd /mnt/user/appdata/rallarringen-kod
```

Traefiks container antas heta `traefik`. Heter den något annat byts det ordet ut i kommandona.

## Gränser

Agenten får göra det här själv:

- Läsa det som behövs för att ta reda på hur Docker och Traefik är inställda, med kommandona i det här dokumentet.
- Skriva i `/mnt/user/appdata/rallarringen-kod` (koden och `.env`), `/mnt/user/appdata/rallarringen` (topplistan) och `/mnt/user/appdata/rallarringen-kopior`.
- Skapa en egen nyckel för att hämta koden: `/root/.ssh/rallarringen`.
- Bygga bilden `rallarringen` och starta, starta om och stanna containern `rallarringen`.

Agenten frågar ägaren först, varje gång:

- Allt i Cloudflare och på GitHub. Ägaren gör det själv, efter listorna här.
- Allt i Traefiks egna inställningar och filer, och att starta om Traefik.
- Routern, brandväggen och Unraids inställningar.
- Att ta bort eller skriva över något i `/mnt/user/appdata`, också en rad på topplistan och en säkerhetskopia som läses tillbaka.
- Att visa sidan utåt första gången.

Agenten gör aldrig det här:

- Rör andra containrar, bilder, nät eller mappar.
- Kör `docker system prune`, `docker image prune`, `docker volume prune` eller något annat med `prune`.
- Skriver ut hela svaret från `docker inspect`, eller miljövariabler, nycklar, lösenord, `acme.json` eller Traefiks filer utan att sålla. Kommandona här är sållade.
- Checkar in `.env` eller lägger en nyckel i chatten, i en logg eller i rapporten. Den del av en ssh-nyckel som slutar på `.pub` är inte hemlig.

Säger verkligheten något annat än dokumentet stannar agenten och frågar. Den gissar inte.

## Steg 1. Kolla förutsättningarna

```
docker version --format '{{.Server.Version}}'
```

Ska ge ett versionsnummer, 24 eller högre. Ett fel om att servern inte går att nå betyder att Docker är avstängt i Unraids inställningar. Fråga ägaren.

```
docker compose version
```

Ska ge 2.24.4 eller högre. Finns inte kommandot, eller är det äldre, ber agenten ägaren installera eller uppdatera Compose Manager Plus under Apps i Unraid.

```
git --version
```

Git följer med Unraid 7. Saknas det går koden att hämta på en annan dator och kopieras hit.

```
docker ps --format '{{.Names}}  {{.Image}}  {{.Status}}'
```

I listan ska Traefik finnas. Skriv upp vad containern heter. Finns redan en som heter `rallarringen` är sidan driftsatt sedan tidigare, eller så blev ett försök avbrutet. Fråga ägaren vilket. Är den driftsatt: gå till Uppdatera. Annars går det bra att börja om härifrån, inget steg förstör det som redan är gjort.

```
df -h /var/lib/docker /mnt/user/appdata
```

Det behövs ungefär 2 GB ledigt i Docker och 1 GB i appdata. Är det för lite: fråga ägaren, och städa inget själv.

## Steg 2. Hämta koden

Projektet är privat på GitHub. Det enklaste är en nyckel som bara får läsa just det projektet, en så kallad deploy key. Den gäller tills ägaren tar bort den.

Skapa nyckeln. Kommandot gör inget om den redan finns:

```
test -f /root/.ssh/rallarringen || ssh-keygen -q -t ed25519 -N "" -C rallarringen -f /root/.ssh/rallarringen
```

Visa den öppna delen, som ska till GitHub:

```
cat /root/.ssh/rallarringen.pub
```

**Ägaren gör:** öppna projektet på GitHub, Settings, Deploy keys, Add deploy key. Klistra in raden, kalla den Unraid och låt rutan Allow write access vara tom. Tala om för agenten vad kontot som äger projektet heter, och vilken gren som är den färdiga. Här nedan står de som `KONTO` och `main`.

Hämta:

```
git clone -b main -c core.sshCommand="ssh -i /root/.ssh/rallarringen -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new" git@github.com:KONTO/RallarringenHemsidav2.git /mnt/user/appdata/rallarringen-kod
```

Kolla att allt kom med:

```
ls /mnt/user/appdata/rallarringen-kod/docker-compose.yml /mnt/user/appdata/rallarringen-kod/server/server.mjs
```

| Det man ser | Gör så här |
|---|---|
| `Permission denied (publickey)` | Nyckeln är inte inlagd på GitHub än, eller i fel projekt. |
| `Repository not found` | Fel konto eller namn i adressen, eller en nyckel som hör till ett annat projekt. |
| `already exists and is not an empty directory` | Koden är redan hämtad. Kör `git -C /mnt/user/appdata/rallarringen-kod pull --ff-only`. |
| `Remote branch main not found`, eller `ls` hittar inga filer | Fel gren. Fråga ägaren vilken som är den färdiga. |

Andra sätt: en token av sorten fine-grained som bara har Contents: Read-only för det här projektet. Den skriver ägaren själv in som lösenord när `git clone https://github.com/KONTO/RallarringenHemsidav2.git` frågar, aldrig i själva adressen eftersom den då sparas i klartext. Eller en färdigbyggd bild från GitHubs eget bildförråd, så att Unraid slipper bygga. Det är inte uppsatt.

## Steg 3. Inställningarna

Skapa mappen för topplistan, med Unraids vanliga ägare (99 är nobody, 100 är users):

```
install -d -o 99 -g 100 -m 775 /mnt/user/appdata/rallarringen
```

```
ls -ldn /mnt/user/appdata/rallarringen
```

Raden ska innehålla `99 100`. Gör den inte det har mappen en annan ägare sedan tidigare. Det rättas så här:

```
chown -R 99:100 /mnt/user/appdata/rallarringen
```

Skapa `.env`. Finns den redan rörs den inte:

```
cp -n .env.example .env
```

Ta sedan reda på hur Traefik är inställd. Kommandona läser bara. Svaren skrivs in i `.env`.

**Vilket nät?** Skriv det i `TRAEFIK_NAT`.

```
docker inspect -f '{{range $n, $v := .NetworkSettings.Networks}}{{println $n}}{{end}}' traefik
```

Ett namn: ta det. Flera: ta det som de andra sidorna bakom Traefik använder, se nästa kommando. Heter det `host`, `br0` eller `bridge` stannar agenten och frågar, för då når Traefik containrar på ett annat sätt. Ett `bridge` går inte att använda här: ägaren behöver skapa ett eget nät och lägga Traefik på det.

**Hur gör de andra sidorna?** Det här visar vad som redan fungerar hos ägaren:

```
docker ps -q | xargs -r docker inspect -f '{{$n := .Name}}{{range $k, $v := .Config.Labels}}{{$n}} {{$k}}={{$v}}{{println}}{{end}}' | grep -E 'traefik\.(docker\.network|http\.routers\.[^.]+\.(entrypoints|tls\.certresolver))='
```

Kommer det rader styrs Traefik av etiketter. Skriv samma entrypoint i `TRAEFIK_ENTRYPOINT` och samma certresolver i `TRAEFIK_CERTRESOLVER`. Kommer inget styrs Traefik troligen av filer, se nedan.

**Vad heter entrypoints och certresolvers?** Behövs om förra kommandot inte gav svar. De kan stå som startargument:

```
docker inspect -f '{{range .Config.Cmd}}{{println .}}{{end}}' traefik | grep -iE '^--(entrypoints|providers|certificatesresolvers)' | grep -viE 'email|token|secret|password|key'
```

Eller i en fil. Se först var filerna ligger på Unraid:

```
docker inspect -f '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{println}}{{end}}' traefik
```

Läs sedan `traefik.yml` i den mappen. Kommandot visar bara rubrikerna och adresserna, inga värden. Byt ut sökvägen mot den som kom fram:

```
grep -nE '^[^#]*:[[:space:]]*$|address:|directory:|filename:' /mnt/user/appdata/traefik/traefik.yml
```

Eller som miljövariabler. Det här visar bara vad de heter, med stora bokstäver:

```
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' traefik | grep -oE '^TRAEFIK_(ENTRYPOINTS|PROVIDERS|CERTIFICATESRESOLVERS)_[A-Z0-9_]+'
```

| Det man ser | Betyder | Skrivs i `.env` |
|---|---|---|
| Ett namn under `entryPoints` med adressen `:443` | Där kommer https in | `TRAEFIK_ENTRYPOINT` |
| Ett namn under `certificatesResolvers` | Den hämtar certifikat själv | `TRAEFIK_CERTRESOLVER` |
| Inget under `certificatesResolvers`, eller ett Cloudflare Origin CA bland filerna | Certifikatet ligger i Traefiks egna filer | `TRAEFIK_CERTRESOLVER=` (tomt) |
| `docker:` under `providers`, eller `--providers.docker` | Styrs av etiketter | `TRAEFIK_ETIKETTER=true` |
| Bara `file:` under `providers` | Styrs av filer. Se steg 7, den andra vägen | `TRAEFIK_ETIKETTER=false` |

**Vilken version?** Ska vara 3. Etiketterna är skrivna för den versionen. Är den äldre: stanna och fråga ägaren.

```
docker exec traefik traefik version
```

**Vilken port tar emot https på Unraid?** Skriv upp siffran till höger om `443/tcp`, den behövs i steg 8.

```
docker port traefik
```

**Vilket är nätet hemma?** Skriv det i `EGET_NAT`. Svarar kommandot till exempel `192.168.1.10/24` är Unraids adress 192.168.1.10 och nätet `192.168.1.0/24`.

```
ip -4 -br addr show br0
```

Finns inte `br0` heter kortet `bond0` eller `eth0`. Lägg aldrig in 172.16.0.0/12 här: anrop utifrån kan se ut att komma från Dockers egna adresser, och då är listan inget värd.

Det här kan bara ägaren svara på:

| Fråga | Om svaret saknas |
|---|---|
| Vad heter GitHub-kontot, och vilken gren är den färdiga? | Stanna i steg 2. |
| Är rallarringen.se köpt, och ligger domänen i Cloudflare? | Steg 1 till 8 går att göra ändå. |
| Hur pekar de andra adresserna hem: med fast ip eller med ett namn som uppdateras av sig självt? | Behövs i steg 9. |
| Vilket certifikat ska Traefik visa för rallarringen.se? | Se steg 9 om certifikat. |
| Går port 443 från routern till Traefik redan? | Fungerar andra sidor hemifrån så är svaret ja. |
| Vart ska säkerhetskopiorna? | `/mnt/user/appdata/rallarringen-kopior`. |
| Är det ok att visa sidan för alla nu? | Stanna före steg 9. |

Visa till sist det som kommer att gälla. Kommandot visar inga hemligheter, det finns inga i `.env`:

```
docker compose config
```

Kolla att nätet, adresserna, entrypoint och mappen är de rätta. Ett fel här pekar ut raden i `.env` som är fel.

## Steg 4. Bygg

```
docker compose build
```

Tar några minuter. Sist står det att `rallarringen:senaste` är byggd. Bygget hämtar Node från Docker Hub och paketen från npm.

Märk bilden med vilken version av koden den är byggd av. Det behövs för att kunna gå tillbaka:

```
docker tag rallarringen:senaste rallarringen:$(git rev-parse --short HEAD)
```

```
docker image ls rallarringen
```

Ska visa två rader med samma id, `senaste` och en kort kod.

| Det man ser | Gör så här |
|---|---|
| `npm error network` eller `ETIMEDOUT` | Nätet hackade. Kör om. |
| `no space left on device` | Dockers utrymme är fullt. Fråga ägaren, städa inget själv. |
| `Killed` eller `exit code: 137` | Minnet tog slut. Stäng något tungt och kör om. |

## Steg 5. Prova på det egna nätet

Startar containern med en tillfällig port och utan Traefik. Sidan syns bara hemma.

```
docker compose -f docker-compose.yml -f docker-compose.lokal.yml up -d
```

```
docker compose ps
```

Efter högst en halv minut ska det stå `healthy`. Kör provkommandot:

```
docker compose exec sida node server/koll.mjs http://127.0.0.1:8080
```

Varje rad ska börja med OK eller INFO, och sist ska det stå `Allt är OK.` En rad med FEL säger själv vad som är fel.

Öppna `http://192.168.1.10:8088` i en webbläsare hemma, med Unraids adress. Be gärna ägaren köra ett varv i gokartspelet. Tiden ska stå under rubriken för hela gatan i Topplista, och här:

```
docker compose exec sida node server/topp.mjs
```

| Det man ser | Gör så här |
|---|---|
| `bind source path does not exist` | Mappen i steg 3 finns inte, eller `DATAMAPP` pekar fel. |
| `port is already allocated` | Något annat använder porten. Sätt `LOKAL_PORT` i `.env` till en annan. |
| `FEL   Datamappen går att skriva i` | Kör `chown` i steg 3. Containern behöver inte startas om. |
| Containern startar om hela tiden | Läs `docker compose logs --tail 50`. |

Stäng provet. Topplistan ligger kvar i sin mapp:

```
docker compose -f docker-compose.yml -f docker-compose.lokal.yml down
```

## Steg 6. Syns adressen utåt redan?

Pekar DNS redan hem till Traefik blir sidan öppen för alla i nästa steg. Kolla först:

```
docker run --rm rallarringen:senaste nslookup rallarringen.se 1.1.1.1
```

Ingen adress i svaret (`NXDOMAIN` eller `No answer`): gå vidare. Kommer det en adress jämförs den med adressen hemma:

```
curl -s https://api.ipify.org
```

Är de olika pekar namnet någon annanstans, till exempel på domänbolagets egen sida. Gå vidare, och kom ihåg att de gamla posterna ska bort i steg 9. Är de lika, eller är det en av Cloudflares adresser (listan i steg 7), blir sidan synlig för alla i nästa steg. Då frågar agenten ägaren om det är ok.

## Steg 7. Koppla till Traefik

**Med etiketter** (`TRAEFIK_ETIKETTER=true`). Etiketterna står i `docker-compose.yml` och fylls i från `.env`:

```
docker compose up -d
```

```
docker compose ps
```

Vänta tills det står `healthy`. Traefik visar inte sidan innan dess. Kolla att Traefik inte klagar:

```
docker logs --since 5m traefik 2>&1 | grep -i rallarringen
```

Inget svar är bra. Rader med `GET` är vanliga besök.

| Det man ser | Gör så här |
|---|---|
| `network ... declared as external, but could not be found` | `TRAEFIK_NAT` är fel. Se steg 3. |
| `EntryPoint doesn't exist` | `TRAEFIK_ENTRYPOINT` är fel. |
| `Router uses a nonexistent certificate resolver` | `TRAEFIK_CERTRESOLVER` är fel, eller ska vara tomt. |
| `Unable to obtain ACME certificate` | Se om certifikat i steg 9. Försök inte om och om igen, Let's Encrypt spärrar den som misslyckas ofta. |

Efter en ändring i `.env` räcker det med `docker compose up -d` en gång till.

**Med filer** (`TRAEFIK_ETIKETTER=false`). Starta containern med samma kommando. Lägg sedan det här i en egen fil i mappen som Traefik läser, till exempel `rallarringen.yml`. Det är en ändring hos Traefik, så ägaren säger ja först. Byt `websecure` och `letsencrypt` mot det som gäller, och `192.168.1.0/24` mot nätet hemma.

```yaml
http:
  routers:
    rallarringen:
      rule: "Host(`rallarringen.se`)"
      entryPoints: [websecure]
      middlewares: [rallarringen-slapp-in]
      service: rallarringen
      tls:
        certResolver: letsencrypt # ta bort raden och skriv tls: {} om certifikatet ligger i en fil
    rallarringen-www:
      rule: "Host(`www.rallarringen.se`)"
      entryPoints: [websecure]
      middlewares: [rallarringen-slapp-in, rallarringen-utan-www]
      service: rallarringen
      tls:
        certResolver: letsencrypt
  middlewares:
    rallarringen-utan-www:
      redirectRegex:
        regex: '^https?://www\.(.*)$'
        replacement: 'https://${1}'
        permanent: true
    rallarringen-slapp-in:
      ipAllowList:
        sourceRange:
          - 192.168.1.0/24 # nätet hemma. Resten är Cloudflares, från cloudflare.com/ips
          - 173.245.48.0/20
          - 103.21.244.0/22
          - 103.22.200.0/22
          - 103.31.4.0/22
          - 141.101.64.0/18
          - 108.162.192.0/18
          - 190.93.240.0/20
          - 188.114.96.0/20
          - 197.234.240.0/22
          - 198.41.128.0/17
          - 162.158.0.0/15
          - 104.16.0.0/13
          - 104.24.0.0/14
          - 172.64.0.0/13
          - 131.0.72.0/22
          - 2400:cb00::/32
          - 2606:4700::/32
          - 2803:f800::/32
          - 2405:b500::/32
          - 2405:8100::/32
          - 2a06:98c0::/29
          - 2c0f:f248::/32
  services:
    rallarringen:
      loadBalancer:
        servers:
          - url: "http://rallarringen:8080"
```

Traefik läser in filen av sig självt inom några sekunder. Namnet `rallarringen` fungerar som adress så länge båda containrarna är på samma dockernät.

**Varför adresslistan behövs.** Servern stoppar den som skickar fler än tio tider i minuten. Vem det är står i `CF-Connecting-IP`, som Cloudflare fyller i. Den som når Traefik utan att gå genom Cloudflare kan hitta på vad som helst där. Listan gör att bara Cloudflare och nätet hemma kommer fram. Ägaren kan göra samma sak i brandväggen i stället. Listan ändras sällan. Så här ser man den som gäller nu:

```
curl -s https://www.cloudflare.com/ips-v4 https://www.cloudflare.com/ips-v6
```

Skiljer den sig skrivs den nya i `SLAPP_IN` i `.env`, med kommatecken emellan. Cloudflares adresser delas av alla deras kunder, så skyddet är inte helt tätt. Det värsta som kan hända är att någon slipper förbi spärren mot för många tider. Vill ägaren stänga också det heter det Authenticated Origin Pulls hos Cloudflare.

## Steg 8. Prova genom Traefik, innan DNS ändras

Fråga Traefik direkt och låtsas att adressen redan pekar hit. Använd Unraids adress, inte 127.0.0.1. Har Traefik en annan port än 443 på Unraid (steg 3) byts båda 443 mot den, och adressen skrivs `https://rallarringen.se:8443/`.

```
curl -skI --resolve rallarringen.se:443:192.168.1.10 https://rallarringen.se/
```

Första raden ska vara `HTTP/2 200`, och längre ner ska `content-security-policy` finnas. Kör sedan hela provet samma väg. Med en annan port skrivs `--via 192.168.1.10:8443`:

```
docker run --rm --network host rallarringen:senaste node server/koll.mjs https://rallarringen.se --via 192.168.1.10 --osakert
```

`--osakert` betyder att certifikatet inte kontrolleras. Det gör Cloudflare sedan.

| Det man ser | Trolig orsak |
|---|---|
| `404` | Traefik känner inte till sidan. Är containern `healthy`? Är entrypoint rätt? Har Traefik en regel (constraints) för vilka containrar den tar med? |
| `403` och `Forbidden` | Anropet kommer från en adress utanför `EGET_NAT`. Använd Unraids adress i kommandot, eller prova från en annan dator hemma. |
| `502` eller `504` | Traefik når inte containern. De är på olika dockernät. |
| Inget svar | Fel port, eller så har Traefik en egen adress på nätet (br0). Unraid når den då inte själv: prova från en annan dator. |
| En helt annan sida | Porten hör till Unraids egen webbsida, inte till Traefik. |

## Steg 9. Cloudflare

**Agenten frågar först. Ägaren gör ändringarna.** Det mesta gäller bara domänen rallarringen.se och påverkar inte ägarens andra domäner. Ordningen är viktig: certifikatet först, DNS sist.

**Domänen måste ligga i Cloudflare.** Gör den inte det lägger ägaren till den där och byter namnservrar hos domänbolaget till de två som Cloudflare visar. Det kan ta upp till ett dygn.

**Certifikatet hos Traefik.** SSL-läget Full (strict) kräver att Traefik visar ett giltigt certifikat för rallarringen.se och www.rallarringen.se. Det finns två bra sätt:

- *Let's Encrypt med DNS-utmaning.* Har Traefik redan en certresolver med `dnsChallenge` och `provider: cloudflare` behövs inget mer, utom att dess token (`CF_DNS_API_TOKEN`) också får ändra i den här domänen. Rättigheterna är Zone Read och DNS Edit. En certresolver med `tlsChallenge` fungerar inte bakom det orange molnet, för då kommer utmaningen aldrig fram till Traefik. En med `httpChallenge` kan bara hämta certifikatet när DNS redan pekar hit.
- *Cloudflare Origin CA.* Ägaren skapar det i Cloudflare under SSL/TLS, Origin Server, Create Certificate, för `rallarringen.se` och `*.rallarringen.se`. De två filerna läggs hos Traefik och pekas ut i en av Traefiks filer. I `.env` ska det stå `TRAEFIK_CERTRESOLVER=` utan något efter. Bara Cloudflare litar på certifikatet, så den som går rakt på Traefik får en varning. Det ska vara så. Cloudflare säger inte till när det går ut, så skriv upp datumet.

```yaml
tls:
  certificates:
    - certFile: /certs/rallarringen.pem
      keyFile: /certs/rallarringen.key
```

Se vilket certifikat Traefik visar nu:

```
echo | openssl s_client -connect 192.168.1.10:443 -servername rallarringen.se 2>/dev/null | openssl x509 -noout -subject -issuer -enddate
```

Utfärdaren ska vara Let's Encrypt eller Cloudflare. Står det `TRAEFIK DEFAULT CERT` är certifikatet inte klart, och Cloudflare kommer att visa fel 526.

**Inställningarna, i den här ordningen:**

| Var i Cloudflare | Vad |
|---|---|
| SSL/TLS, Overview | Läget Full (strict). |
| SSL/TLS, Edge Certificates | Always Use HTTPS på. |
| Caching, Configuration | Browser Cache TTL på Respect Existing Headers. Standard är fyra timmar, och då får webbläsarna gamla filer efter en uppdatering. |
| Caching, Cache Rules | Regeln här nedanför. |
| Rules, Configuration Rule för `rallarringen.se` | Rocket Loader av, Email Obfuscation av, Disable RUM (Web Analytics) och Disable Zaraz på. |
| Security, Settings, Bot traffic | Bot Fight Mode av. Det kan stoppa tider som skickas in, går inte att undanta en adress från och skjuter in ett eget skript. Servern har sin egen spärr. |
| DNS, Records | Posterna här nedanför. |

**Cacheregeln.** Cloudflare sparar inte `.glb` av sig självt, och modellerna är tunga för en uppkoppling hemma. Skapa en regel som heter Rallarringen filer, välj Edit expression och klistra in:

```
http.host eq "rallarringen.se" and (starts_with(http.request.uri.path, "/assets/") or starts_with(http.request.uri.path, "/tillgangar/"))
```

Välj Eligible for cache. Under Edge TTL: Use cache-control header if present. Låt resten vara. Servern säger själv hur länge varje fil gäller: `/assets/` ett år, för filerna byter namn när de ändras, och `/tillgangar/` en timme. Startsidan och `/api/` säger servern nej till, och de ska aldrig vara med i en regel. Finns redan en regel som sparar allt på domänen måste den bort.

**Varför skript ska vara av.** Sidan talar om för webbläsaren att bara dess egna skript får köras (Content-Security-Policy). Det som Cloudflare skjuter in stoppas. Rocket Loader skriver dessutom om sidans egna skript, och då kan den bli helt tom.

**DNS-posterna:**

| Typ | Namn | Innehåll | Proxy |
|---|---|---|---|
| A | `rallarringen.se` | Ip-adressen hemma | Orange moln |
| CNAME | `www` | `rallarringen.se` | Orange moln |

Finns det redan A-, AAAA- eller CNAME-poster för `rallarringen.se` eller `www` ska de bytas ut mot de här. Rör inte posterna för e-post (MX och TXT).

Uppdateras ip-adressen hemma genom ett eget namn (DDNS) blir den första posten i stället en CNAME till det namnet. Det går bra på huvudadressen hos Cloudflare. Båda posterna måste ha orange moln: med grått moln går besökarna rakt på Traefik och får 403.

## Steg 10. Prova utifrån

Hela provet, genom Cloudflare:

```
docker compose exec sida node server/koll.mjs https://rallarringen.se
```

Ska sluta med `Allt är OK.` Provet kollar startsidan, skripten, en modell, säkerhetshuvudena, vad som sparas hos Cloudflare, att topplistan svarar och aldrig sparas på vägen, www och http. Det skickar ett tomt meddelande till topplistan för att se att det kommer fram. Servern nekar det, så ingen tid läggs in.

Får provet inget svar alls fast sidan fungerar på en telefon har Traefiks dockernät ingen väg ut på internet. Kör det då så här:

```
docker run --rm --network host rallarringen:senaste node server/koll.mjs https://rallarringen.se
```

Öppna sedan https://rallarringen.se på en telefon utan wifi och kör ett varv. Tiden ska synas på topplistan på en annan enhet.

Till sist: kolla att sidan kommer tillbaka av sig själv.

```
docker compose restart
```

Vänta en halv minut och kör provet igen. Containern startar också av sig själv när Unraid startar om.

Vill ägaren sköta den från Unraids webbsida: Docker, Compose, Add Stack, med namnet `rallarringen` och mappen `/mnt/user/appdata/rallarringen-kod` som plats (indirect stack). Namnet måste vara just det, annars blir det två. Knapparna Compose Up och Compose Down gör samma sak som kommandona här.

## Uppdatera

1. Säkerhetskopiera topplistan, se nedan.

2. Se till att den version som är igång har en egen märkning, så att det går att gå tillbaka:

```
docker image ls rallarringen
```

`senaste` ska ha samma id som en rad med en kort kod. Annars körs `docker tag` i steg 4 nu, innan ny kod hämtas.

3. Hämta den nya koden:

```
git pull --ff-only
```

Säger git nej har någon ändrat i filerna här. Visa ägaren `git status --short` och fråga.

4. Se om det kommit nya inställningar. Det som bara finns i `.env.example` skrivs in i `.env`:

```
diff .env.example .env
```

5. Bygg:

```
docker compose build
```

6. Märk:

```
docker tag rallarringen:senaste rallarringen:$(git rev-parse --short HEAD)
```

7. Starta. Sidan är borta i några sekunder, och tider som skickas just då väntar i webbläsaren:

```
docker compose up -d
```

8. Prova:

```
docker compose exec sida node server/koll.mjs https://rallarringen.se
```

Säger provet att Cloudflare visar en gammal modell går det över inom en timme. Vill ägaren inte vänta: Caching, Configuration, Purge Everything i Cloudflare.

## Gå tillbaka till förra versionen

Se vilka som finns, nyast först:

```
docker image ls rallarringen
```

Peka ut den gamla. Byt `abc1234` mot dess kod:

```
docker tag rallarringen:abc1234 rallarringen:senaste
```

```
docker compose up -d --no-build
```

Prova som vanligt. Topplistan påverkas inte. Nästa uppdatering går framåt igen. En riktigt gammal bild tas bort med `docker image rm rallarringen:abc1234`, en i taget och aldrig den som är igång.

## Säkerhetskopiera och återställa topplistan

Kopian går att ta medan servern är igång:

```
mkdir -p /mnt/user/appdata/rallarringen-kopior
```

```
tar -C /mnt/user/appdata/rallarringen -czf /mnt/user/appdata/rallarringen-kopior/topplista-$(date +%Y%m%d-%H%M).tar.gz .
```

```
ls -l /mnt/user/appdata/rallarringen-kopior
```

Den nya filen ska finnas där och vara större än 100 byte. Säkerhetskopierar ägaren hela appdata redan räcker det.

Återställa skriver över listan, så agenten frågar först. Ta en ny kopia av det som finns nu. Stanna sedan servern, annars skriver den tillbaka det den har i minnet:

```
docker compose stop
```

```
tar -C /mnt/user/appdata/rallarringen -xzpf /mnt/user/appdata/rallarringen-kopior/topplista-DATUM.tar.gz
```

```
docker compose up -d
```

```
docker compose exec sida node server/topp.mjs
```

## Ta bort en rad

Namnen syns för alla. Servern måste vara igång, och den fortsätter ta emot tider under tiden. Visa alla rader:

```
docker compose exec sida node server/topp.mjs
```

En enda lista, till exempel `jul-varv`:

```
docker compose exec sida node server/topp.mjs jul-varv
```

Ta bort en rad. Id står sist på raden:

```
docker compose exec sida node server/topp.mjs bort mjq3k1x2-ab12cd34
```

Ta bort alla rader med ett visst namn, på alla listor. Stora och små bokstäver räknas:

```
docker compose exec sida node server/topp.mjs bort --namn "Fult namn"
```

Nästa rad i listan flyttar upp. Den som körde ser fortfarande sin egen tid under "på den här enheten" hos sig själv.

## Felsökning

| Det man ser | Trolig orsak | Kommando eller åtgärd |
|---|---|---|
| Containern är `unhealthy` eller startar om | Står i loggen | `docker compose logs --tail 50` |
| Loggen säger `går inte att skriva i` | Mappen ägs av någon annan | `chown -R 99:100 /mnt/user/appdata/rallarringen` |
| Loggen säger `var trasig och ligger nu i` | En fil gick sönder. De rader som gick att läsa är kvar | `ls -l /mnt/user/appdata/rallarringen` och sedan Återställa, om något saknas |
| Traefik svarar 404 | Containern är inte `healthy`, eller fel entrypoint eller nät | `docker compose ps` och steg 7 |
| 403 med texten `Forbidden` för alla | Traefik ser en annan adress än Cloudflares. Är Traefiks accesslogg på står den först på varje rad | Se nedan |
| Cloudflare 521 eller 522 | Ingen svarar hemma: port 443 i routern, brandväggen, eller en ny ip-adress | Fråga ägaren. `curl -s https://api.ipify.org` visar adressen hemma |
| Cloudflare 525 eller 526 | Traefik har inget giltigt certifikat för adressen | `openssl` i steg 9 |
| Sidan laddas om och om igen (för många omdirigeringar) | SSL-läget är Flexible | Full (strict) i steg 9 |
| Sidan är tom, konsolen nämner Content Security Policy | Cloudflare skjuter in skript | Rocket Loader med mera i steg 9 |
| Provet säger att startsidan har ändrats, men sidan fungerar | Cloudflares Bot Fight Mode lägger in ett eget skript, som stoppas. Ofarligt | Låt vara, eller stäng av det |
| Provet säger att modellen inte sparas hos Cloudflare | Cacheregeln saknas eller gäller inte | Steg 9 |
| Topplistan säger "på den här enheten" | Spelet når inte servern | `docker compose exec sida node server/koll.mjs https://rallarringen.se` |
| Listan syns, men nya tider kommer inte fram | Cloudflares botskydd stoppar det som skickas | Se nedan |
| Många får inte in sina tider på samma gång | Alla räknas som samma besökare. `LITA_PA_PROXY` är fel, eller så är Remove visitor IP headers på i Cloudflare | `docker compose exec sida printenv LITA_PA_PROXY` ska svara `cloudflare` |
| `dubious ownership` från git | Mappen har bytt ägare | `git config --global --add safe.directory /mnt/user/appdata/rallarringen-kod` |

**När Traefik svarar 403 till alla.** Jämför adressen i Traefiks accesslogg med listan i steg 7:

```
docker logs --since 5m traefik 2>&1 | grep rallarringen
```

Är det en av Cloudflares men saknas i listan har Cloudflare fått nya: uppdatera `SLAPP_IN`. Är det en adress som börjar på 172 eller 192.168 byter Docker eller routern ut adressen på vägen, och då kan Traefik inte veta vem som kommer. Då får brandväggen släppa in bara Cloudflare i stället, och `SLAPP_IN=0.0.0.0/0,::/0` stänger av listan. Det bestämmer ägaren.

**När Cloudflares botskydd stoppar tider.** Spelet skickar tiderna i bakgrunden och kan inte lösa en uppgift av sorten "visa att du är människa". Tiderna försvinner inte: de väntar i webbläsaren och skickas nästa gång spelet öppnas. Ägaren tittar i Cloudflare under Security, Analytics, Events och letar efter `/api/topplista`. I kolumnen Service står vad som stoppade:

- *Bot Fight Mode.* Går inte att undanta en adress från. Stäng av det under Security, Settings, Bot traffic. Spärren i servern och kontrollen av tiderna finns kvar.
- *En egen regel, Managed Rules eller Browser Integrity Check.* Skapa en regel under Security rules med åtgärden Skip för den som stoppade, med villkoret här nedanför.
- *Under Attack Mode.* Ska bara vara på under ett angrepp.

```
http.host eq "rallarringen.se" and http.request.uri.path eq "/api/topplista"
```

## Rapporten till ägaren

När allt är klart, eller när det tar stopp, skriver agenten kort:

1. Vad som är gjort, och vad som inte är gjort.
2. Vilken version som är igång (den korta koden) och när den startades.
3. De sista raderna från provet i steg 10, och varje rad som inte är OK.
4. Vad som ändrats utanför den egna mappen: nyckeln i `/root/.ssh`, en fil hos Traefik, inställningar i Cloudflare.
5. Värdena i `.env` som skiljer sig från `.env.example`.
6. Var topplistan och säkerhetskopiorna ligger, och hur man tar bort en rad.
7. Det ägaren behöver komma ihåg, till exempel när certifikatet går ut om det är ett Origin CA.

Inga hemligheter, inga ip-adresser till besökare.

## Så är servern gjord

För den som ska ändra något. Allt ligger i `server/`, är vanlig JavaScript för Node 24 och använder inga paket.

- `server.mjs` tar emot anropen. Överst i filen står alla inställningar.
- `regler.mjs` är kontrollen av varje rad. Kontraktet med spelet står i [SPEL.md](SPEL.md) under Servern.
- `lager.mjs` skriver listorna: en ny fil trycks ner på disken och byter sedan namn, så att ett strömavbrott aldrig lämnar en halv. 200 rader per lista sparas, fler än de tio som syns, så att nästa kan flytta upp.
- `besokare.mjs` räknar hur ofta någon skickar, bara i minnet. Ingen adress skrivs någonstans.
- `filer.mjs` visar den byggda sidan, `komprimera.mjs` packar filerna när bilden byggs.
- `topp.mjs` tar bort rader, `koll.mjs` är provet.

`node verktyg/serverprov.mjs` provar allt på en vanlig dator på en halv minut, också att spelet och servern förstår varandra. Kör det efter varje ändring i `server/` eller i spelets `topplista.ts`.
