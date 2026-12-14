# Book Companion sul NAS, tutto compreso

Chiesto dal lettore: «voglio che sia tutto sul nas». App, libri e sincronizzazione stanno sul NAS (UGREEN DXP2800). Niente Vercel, niente Supabase nel cloud.

```
https://book-companion.<rete>.ts.net/            → l'app
https://book-companion.<rete>.ts.net/libri/      → Biblioteca (Libri, Fumetti, Manga): l'app la legge e ci scrive (sposta, rinomina, aggiunge; i tolti in _Eliminati)
https://book-companion.<rete>.ts.net/auth/v1/    ┐
https://book-companion.<rete>.ts.net/rest/v1/    ├ il Supabase del NAS
https://book-companion.<rete>.ts.net/storage/v1/ ┘
```

- **nginx** serve l'app e le cartelle e fa da porta per Supabase, tutto dallo stesso indirizzo.
- **Supabase self-hosted**, solo i pezzi che l'app usa:
  - Postgres;
  - GoTrue, per entrare con email e password;
  - PostgREST;
  - Storage, per le copertine.

  Immagini e impostazioni vengono dal self-hosting ufficiale (`supabase/docker`). Lo schema dell'app (`supabase/schema.sql`) si riapplica a ogni avvio, ed è rieseguibile.
- **Tailscale** dà l'HTTPS e la strada da fuori casa. Sul tablet l'app Tailscale va tenuta accesa.

Provato in Docker, con Tailscale sostituito da una porta locale:
- registrazione e accesso, schede e prefs, copertine in Storage;
- ogni utente vede solo le sue righe;
- l'app vera entra dal pannello e scarica la scheda.

## Come si aggiorna: da solo

Le immagini dell'app e del database le costruisce **GitHub** a ogni cambio su `main` (`.github/workflows/nas.yml`) e le pubblica su GHCR, senza chiavi dentro: l'app legge indirizzo e chiave di Supabase all'avvio dal `.env` del NAS (`config.sh` → `/config.js`). Sul NAS l'**aggiornatore**, ogni ora:
1. riprende `docker-compose.yml` e `serve.json` da `main`, ma solo se `docker compose` li legge senza errori, altrimenti tiene quelli di prima;
2. scarica le immagini nuove;
3. riavvia solo i servizi cambiati. Se stesso non lo ricrea.

Niente ZIP né SSH: fai il merge su GitHub, e entro un'ora il NAS è aggiornato.

## Prima volta

Tutto sta in **`/volume1/Docker/book-companion-dati`**: chiavi, Tailscale, database, copertine e anche la configurazione. Il codice sul NAS non serve più.

1. Una volta sola, su GitHub: **Packages → `book-companion-app` e `book-companion-db` → Package settings → Change visibility → Public.** Così il NAS le scarica senza password. Non contengono chiavi.
2. Il `.env`, con la chiave Tailscale e il nome della rete al posto dei segnaposto:

```bash
sudo mkdir -p /volume1/Docker/book-companion-dati && printf '%s\n' DATI=/volume1/Docker/book-companion-dati BIBLIOTECA_PATH=/volume1/book-companion TS_HOSTNAME=book-companion TS_AUTHKEY=LA_CHIAVE_TAILSCALE SUPABASE_PUBLIC_URL=https://book-companion.<rete>.ts.net | sudo tee /volume1/Docker/book-companion-dati/.env > /dev/null
```

3. Le chiavi di Supabase, **una volta sola**: rigenerarle cambierebbe la password del database già creato.

```bash
sudo docker run --rm node:22-alpine node --input-type=module -e "$(curl -fsSL https://raw.githubusercontent.com/Baldborne94/book-companion/main/deploy/nas/chiavi.mjs)" | sudo tee -a /volume1/Docker/book-companion-dati/.env > /dev/null
```

4. La configurazione e l'avvio. Dopo questo, ci pensa l'aggiornatore:

```bash
cd /volume1/Docker/book-companion-dati && sudo curl -fsSLO https://raw.githubusercontent.com/Baldborne94/book-companion/main/deploy/nas/docker-compose.yml && sudo curl -fsSLO https://raw.githubusercontent.com/Baldborne94/book-companion/main/deploy/nas/serve.json
```

```bash
cd /volume1/Docker/book-companion-dati && sudo docker compose up -d
```

5. Controllo: `schema` deve risultare `Exited (0)`, tutti gli altri `Up`:

```bash
cd /volume1/Docker/book-companion-dati && sudo docker compose ps -a
```

D'ora in poi ogni comando `docker compose` si dà **da dentro `book-companion-dati`**.

## Nell'app

1. Apri l'app e tocca la **nuvola** (Sincronizzazione). Tocca **Registrati** con la tua email e una password. Entri subito, senza email di conferma, perché sul NAS non c'è un server di posta.
2. In **Impostazioni → Il NAS** scrivi `book-companion.<rete>.ts.net/libri/`, poi «Salva e prova».
3. Sull'altro dispositivo basta entrare con lo stesso account.
4. Quando tutti i tuoi dispositivi sono entrati, chiudi le registrazioni:

```bash
cd /volume1/Docker/book-companion-dati && echo DISABLE_SIGNUP=true | sudo tee -a .env && sudo docker compose up -d
```

## Il Kindle

Sul Kindle sbloccato, **KOReader** sfoglia la biblioteca e scarica i libri dal NAS, dalla rete di casa.

- Il catalogo lo scrive l'app nella cartella `book-companion/_Kindle/`: raccolte, serie e parti come sullo scaffale, «Stai leggendo», «Ultimi arrivati», le copertine. Lo aggiorna a ogni giro col NAS, quando l'app è aperta, e manda al più 200 copertine per giro.
- Il NAS lo serve sulla porta **8099** (il servizio `kindle` del compose): solo il catalogo e i libri, solo in lettura. Il resto, cioè l'app, Supabase e le copie, resta su Tailscale. Per usare un'altra porta, aggiungi `KINDLE_PORTA=…` nel `.env`.
- Su KOReader: menu in alto → 🔍 → **Catalogo OPDS** → **＋**, e come indirizzo `http://<indirizzo del NAS in casa>:8099/`. Tocca un libro e scegli dove salvarlo.
- KOReader apre ePub, PDF e CBZ. I CBR non entrano nel catalogo: vanno prima convertiti in CBZ, dalla scheda o dalla Manutenzione.

### Il punto di lettura condiviso

KOReader e l'app si passano il punto di lettura attraverso il NAS, sulla stessa porta 8099: chiudi un libro sul Kindle e l'app lo riapre lì, e il contrario.

- Nell'app: **Impostazioni → Il Kindle**, scegli un nome e una password. Il NAS tiene solo l'impronta della password, come la manda KOReader; se la perdi, scegline un'altra lì.
- Su KOReader, con un libro aperto: menu in alto → 🔧 → **Sincronizzare la posizione di lettura** → **Server sincronizzazione personalizzato**: `http://<indirizzo del NAS in casa>:8099`. Poi **Registrati / Accedi** → **Accedi**, col nome e la password scelti nell'app.
- Vale per i libri che il Kindle ha preso dal catalogo: l'app li riconosce dall'impronta del file, che calcola quando guarda il NAS. Il punto viaggia quando l'app sincronizza.
- Le tabelle (`kosync_*`) le mette `supabase/schema.sql`, che il NAS riapplica a ogni avvio: dopo l'aggiornamento non c'è niente da fare a mano.

### Il Kindle fuori casa, con Tailscale

La porta 8099 è anche nella rete Tailscale: il Tailscale del NAS la pubblica su `http://book-companion.<rete>.ts.net:8099` (`serve.json`), in chiaro come in casa, perché la rete Tailscale è già cifrata. Il Kindle ci arriva se anche lui è in Tailscale. Catalogo, punto di lettura, plugin e dizionari passano tutti da lì: basta cambiare un indirizzo.

Sul Kindle sbloccato, con KUAL (provato da altri sui Paperwhite; KOReader non lo vede da solo perché il kernel del Kindle di solito non ha il TUN, e Tailscale gira «in userspace» con un proxy):

1. Nella console di Tailscale (**Settings → Keys**) crea una chiave di accesso (*auth key*).
2. Sul computer scarica [tailscale_kual](https://github.com/mitanshu7/tailscale_kual), scrivi la chiave nel file `tailscale/bin/auth.key`, collega il Kindle e copia la cartella `tailscale` dentro `extensions/` del Kindle.
3. Sul Kindle, col wifi acceso: KUAL → **Tailscale** → **Install / Update Binaries**, poi **Start Tailscaled** in modalità proxy, qualche secondo di attesa, e **Start Tailscale**. Il Kindle compare nella console di Tailscale: lì, su di lui, **Disable key expiry**.
4. In KOReader: menu in alto → ⚙ → **Rete** → tieni premuto **Proxy HTTP**, scrivi `http://localhost:1055` e accendilo. Vale per tutto KOReader, anche per il plugin dell'app.
5. Cambia l'indirizzo di casa con quello di Tailscale nel **Catalogo OPDS** e nel **Server sincronizzazione personalizzato**. L'indirizzo esatto lo dice l'app aperta dal NAS: **Impostazioni → Il Kindle**.

Con il proxy acceso Tailscale serve anche in casa: se lo spegni, spegni anche il proxy in KOReader (o rimetti l'indirizzo di casa). Dopo un riavvio del Kindle Tailscale si riaccende da KUAL. I nomi dei comandi di KUAL e la porta del proxy sono quelli del README di tailscale_kual: se una versione nuova li cambia, vale il suo README.

### Evidenziazioni, parole e tempo letto dal Kindle

Le evidenziazioni che fai sul Kindle, le parole che ci cerchi nel dizionario e il tempo che ci passi a leggere arrivano nell'app: le evidenziazioni nel libro (con la loro nota e il colore), le parole nel **Quaderno**, con la frase in cui le hai trovate. Una strada sola: dal Kindle all'app.

- Serve il plugin dell'app per KOReader. Nell'app: **Impostazioni → Il Kindle → ⬇ Scarica il plugin per KOReader**. Collega il Kindle al computer e copia la cartella `bookcompanion.koplugin` (quella dentro lo zip) in `koreader/plugins/`, poi riavvia KOReader.
- Usa il server, il nome e la password del punto di lettura: se il punto viaggia, non c'è altro da scrivere.
- Le parole: su KOReader accendi il **Vocabolario** (menu in alto → 🔧 → **Vocabolario**), che tiene le parole cercate.
- Il plugin manda tutto quando chiudi un libro, poco dopo un'evidenziazione o una parola nuova, e quando torna la rete. A mano: menu in alto → 🔧 → **Book Companion** → **Manda evidenziazioni, parole e tempo letto**.
- Un'evidenziazione tolta sul Kindle se ne va anche dall'app; una tolta nell'app resta tolta.
- **Il tempo di lettura**: il plugin manda anche le ore lette secondo le statistiche di KOReader (accese di serie), e l'app le conta nel diario e nella riga di oggi come quelle lette sul tablet. Nell'app, **Impostazioni → Il Kindle** dice quanto hai letto sul Kindle quest'anno.
- Le tabelle (`kosync_note`, `kosync_parole`, `kosync_tempo`) le mette `supabase/schema.sql` come le altre: dopo l'aggiornamento del NAS non c'è niente da fare a mano.

### Il seguito e le raccolte sul Kindle

Col plugin, il Kindle tiene da solo quel che leggi e lo mette in ordine:

- **I libri che stai leggendo e il seguito delle tue saghe** si scaricano da soli dal NAS (al più 20), e **quando finisci un volume sul Kindle** arriva subito quello dopo, anche ad app spenta: l'app scrive sul NAS a ogni giro cosa tenere e il volume dopo ogni libro (`_Kindle/bookcompanion.json`, che la porta 8099 dà al plugin). Dei fumetti si prende solo la copia per il Kindle.
- Un libro che il plugin ha scaricato e che tu togli dal Kindle non torna.
- **Ogni libro sul Kindle sta nella collezione della sua raccolta** (il ripiano della Libreria), coi volumi nell'ordine di lettura. Il plugin toglie e rinomina solo le collezioni che ha fatto lui: un libro che hai tolto a mano da una collezione resta fuori, e le tue collezioni non si toccano.
- Si fa all'avvio di KOReader, quando torna la rete e quando finisci un libro. A mano: menu in alto → 🔧 → **Book Companion** → **Prendi adesso il seguito, i libri in lettura e i dizionari**. Le due cose si spengono dallo stesso menu.
- Per i libri già sul Kindle serve che l'app abbia guardato il NAS (riconosce i file dall'impronta, come il punto di lettura).

### Lexicanum e Fandom come dizionari del Kindle

Se nell'app hai scaricato Lexicanum o Fandom (**Impostazioni → I wiki del 40K**), il plugin li porta sul Kindle come dizionari di KOReader, «Lexicanum (Book Companion)» e «Fandom 40K (Book Companion)»: tieni il dito su un nome del 40K e c'è la voce, coi suoi link.

- **Gli spoiler come nell'app**: su Lexicanum un paragrafo che viene da un libro del 40K che non hai finito non c'è, e una riga dice da quale; su Fandom, che non dice le fonti paragrafo per paragrafo, la voce intera c'è solo se hai finito tutti i libri delle sue fonti, se no una riga dice quali mancano. Il riquadro dei dati di Lexicanum non c'è (non cita fonti).
- Sul Kindle il dizionario è uno per tutti i libri: decide cosa hai **finito** (non il libro che hai in mano). Quando ne finisci uno, l'app rifà i dizionari al giro dopo del NAS, e il plugin li riprende.
- L'app li scrive in `_Kindle/dizionari/` sul NAS (la porta 8099 li dà al plugin da `/bookcompanion/dizionari/`); il plugin li mette fra i dizionari di KOReader, e la prima volta si vedono dal libro aperto dopo. Si spengono dal menu **Book Companion**.

## Password dimenticata

«Password dimenticata?» manda un'email, e sul NAS la posta non c'è. Si cambia da qui, mettendo la tua email e la nuova password:

```bash
cd /volume1/Docker/book-companion-dati && sudo docker compose exec db psql -U supabase_admin -d postgres -c "update auth.users set encrypted_password = crypt('NUOVA_PASSWORD', gen_salt('bf')) where email = 'TUA@EMAIL'"
```

## Copia di sicurezza

Tutto quello che conta sta in `book-companion-dati`:
- `supabase/dati`: il database;
- `supabase/file`: le copertine;
- `tailscale/`: l'accesso del NAS alla rete;
- `.env`: senza la sua password il database non si apre, quindi va copiato insieme al resto.

Una copia del database, senza fermare niente:

```bash
cd /volume1/Docker/book-companion-dati && sudo docker compose exec db pg_dump -U supabase_admin -d postgres --schema=public --schema=auth --schema=storage > copia-$(date +%F).sql
```

## Aggiornare

Non serve: lo fa l'aggiornatore. Per non aspettare l'ora:

```bash
cd /volume1/Docker/book-companion-dati && sudo docker compose pull && sudo docker compose up -d
```

Per costruire le immagini dal codice invece di scaricarle (prove, o prima che GitHub le pubblichi), dalla cartella `deploy/nas` del codice:

```bash
sudo docker compose -f docker-compose.yml -f docker-compose.costruisci.yml --env-file /volume1/Docker/book-companion-dati/.env up -d --build
```

## Ancora da fare

- **Installare l'app su Android.** Chrome fa costruire l'app installata (WebAPK) dai server di Google, che non vedono la rete Tailscale: per ora si usa «Aggiungi a schermata Home → Crea scorciatoia». La strada è Tailscale Funnel con `/libri/` e Supabase riservati a chi arriva da Tailscale, da provare.
