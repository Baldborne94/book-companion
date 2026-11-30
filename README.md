# 📖 Book Companion

La tua biblioteca personale, di notte: ePub, PDF e fumetti (CBZ/CBR, manga compresi) in un reader curato, con la musica di sottofondo, le tue saghe in ordine e un Oracolo che ti ricorda la storia fin dove sei arrivato — senza spoiler.

L'app è **local-first**: i libri stanno sul tuo dispositivo (e, sul computer, su un disco tuo), e tutto funziona anche senza account. La sincronizzazione fra dispositivi è facoltativa.

**Dove sta l'app:** sul NAS di casa, insieme alla sincronizzazione ([`deploy/nas/README.md`](deploy/nas/README.md)), raggiungibile anche fuori casa con Tailscale.

---

## Installazione

### Su Android e sul computer: installata da Chrome

Apri l'indirizzo dell'app in Chrome, poi dal menu ⋮ scegli **«Installa app»** (o «Aggiungi a schermata Home»). Si apre a tutto schermo, funziona anche offline e si aggiorna da sola; sul computer compare anche nel menu «Apri con» dei file `.epub`, `.pdf`, `.cbz` e `.cbr`.

---

## Primi passi

1. **Libreria → Importa**: scegli i tuoi ePub, PDF o fumetti. Titolo, autore, copertina e saga si leggono dal file da soli.
2. **Tocca un libro** per la sua scheda (quarta di copertina, voto, cuore dei preferiti, saga e numero di lettura), poi **Apri il libro**.
3. **Impostazioni → Cosa sa fare l'app**: una mappa di tutte le funzioni, divise per luogo.

Tutto il resto è facoltativo e si configura in **Impostazioni**.

---

## Configurazione facoltativa

### Sincronizzazione fra dispositivi (Supabase)

Serve per avere gli stessi libri, punti di lettura, evidenziazioni e preferenze su più dispositivi.

1. Crea un progetto gratuito su <https://supabase.com>.
2. Nel **SQL Editor** del progetto esegui tutto [`supabase/schema.sql`](supabase/schema.sql). Rilancialo anche dopo ogni aggiornamento che aggiunge colonne: l'app te lo dice quando serve.
3. **Authentication → Sign In / Providers → Email**: spegni **«Confirm email»**, così si entra con email e password senza aspettare una mail.
4. **Project Settings → API**: copia «Project URL» e la chiave «anon public» nelle variabili `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. I dettagli sono in [`.env.example`](.env.example).
5. Nell'app: **Impostazioni → Sincronizzazione**, registrati e entra.

### I libri sul disco del computer

Sul computer, con Chrome o Edge, **Libreria → Manutenzione → 🔍 Controlla il disco** guarda la cartella **`book-companion`** di un disco tuo (dentro `Libri`, `Fumetti`, `Manga`, una cartella per saga): dice cosa c'è, cosa manca e cosa è fuori posto, riordina, e aggiunge alla biblioteca le schede dei file che non ci sono ancora. I file restano sul disco.

### L'Oracolo

«Chi è costui?», «Dove eravamo rimasti», «Prima di cominciare» e la spiegazione dei passaggi usano l'API di Anthropic con **la tua chiave**, che resta sul dispositivo e non passa da nessun nostro server. Si incolla in **Impostazioni → Oracolo**, dove imposti anche il tetto di spesa del mese (5 $ di partenza).

---

## Sviluppo

Serve Node LTS.

```sh
npm install
npm run dev        # server di sviluppo
npm test           # test (Node; il test del tema vuole Playwright + Chromium)
npm run build      # build di produzione in dist/
```

- Codice in `src/`: `lib/` la logica (senza JSX, provata dai test), `components/` le schermate, `data/` le tavole.
- Regole di lavoro per chi scrive codice (persone o agenti): [`CLAUDE.md`](CLAUDE.md). Il perché di ogni scelta: [`docs/STORIA.md`](docs/STORIA.md).

---

[Privacy](PRIVACY.md) · [Terze parti](TERZE-PARTI.md) · [Licenza](LICENSE)
