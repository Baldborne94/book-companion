# Riassunti con l'IA sul PC

`riassunti_ia.py` scrive gli **eventi principali** di un libro fino al punto in cui sei arrivato, nella lingua del libro, con **Ollama sul PC**. Niente costi, niente account, il testo non esce dal computer: lo script parla solo con `localhost` e rifiuta qualunque altro indirizzo.

## Wiki delle saghe

Il servizio indicizza le saghe del catalogo Kindle anche con PC in uso. Il file vuoto `pausa-ia` nella cartella del servizio ferma nuove elaborazioni IA locali e richieste Opus del servizio, lasciando attive le wiki. `pausa-wiki` sospende le wiki e `pausa` sospende entrambi. Rimuovi solo il file della funzione da riprendere. Le richieste già partite possono terminare.

In `_Kindle/wiki-saghe` ogni saga ha indici di titoli e ID, termini estratti dai collegamenti delle voci pertinenti e stato per fonte. Questi file tecnici possono includere anticipazioni. Non aprirli come dizionari. Sul Kindle arrivano i profili soggetti ai normali controlli di lettura. Le voci originali restano sui siti delle rispettive comunità. Le wiki possono essere indisponibili o avere nomi ambigui.

## Opus 5.6 su richiesta

Per le scene decisive il riassunto distingue reazioni osservabili, interpretazioni e conseguenze. Nessuna generazione automatica. Per CBZ e PDF senza testo, il PC prepara fino a 36 immagini del volume corrente, escludendo la pagina aperta e le successive. Delle ultime sei opere precedenti segnate come lette nella stessa serie può includere quattro immagini ciascuna. Le immagini campionate possono omettere scene. Il primo avviso sul PC indica il numero di immagini prima di qualsiasi invio ad Anthropic, incluso il conteggio dei token. Il secondo autorizza la spesa.

Il lettore di tavole richiede Pillow e PyMuPDF, installati da installa-locale.ps1. Per un CBR o un CBZ con ordine ambiguo usa la copia CBZ numerata preparata per il Kindle e sincronizza il libro aperto. I PDF con testo usano il percorso testuale. I risultati già salvati restano disponibili.

In **Costi e limite mensile · Opus** la scheda del libro mostra lo storico delle nuove richieste e il limite dei riepiloghi per tutti i libri. Il valore iniziale è 5 USD per mese di calendario del PC. Imposta 0 per sospendere le nuove generazioni. Il limite si applica al programma sul PC, separatamente dagli altri utilizzi della chiave. Mantieni un solo PC incaricato della coda.

Il PC registra una riserva in `_Kindle/opus/storico.json` prima della generazione. Se riceve i consumi la sostituisce con una stima dai token, imposte escluse. Senza risposta conserva la riserva per il mese. Le impostazioni sono in `_Kindle/opus/limite.json`. Le risposte complete vengono conservate anche sul PC per facilitare il recupero. Non cancellare lo storico per evitare di azzerare il conteggio.

Nella scheda del libro sul NAS apri **Riassunti · Claude Opus 5.6**. Leggere il risultato salvato non chiama Anthropic. Per un nuovo riepilogo sincronizza prima la posizione e scegli **Richiedi i tre riassunti**. Lascia attivo il PC Windows con ANTHROPIC_API_KEY configurata. Il servizio controlla le richieste ogni minuto mentre il PC è attivo.

La prima conferma sul PC autorizza il trasferimento ad Anthropic del testo delle sezioni completate e di estratti (massimo 8.000 caratteri per volume) dei libri precedenti della stessa serie segnati come letti per il conteggio. La seconda autorizza una generazione a pagamento. Il servizio esclude il paragrafo aperto negli EPUB con posizione KOReader diretta e verificabile. Negli altri casi si ferma prima della sezione EPUB o della pagina PDF. Il PC rifiuta stime superiori a 1,50 USD prima delle imposte e non ripete automaticamente richieste fallite. Le tariffe in opus_bc.py sono statiche. Questa spesa è separata dai contatori dell’Oracolo.

A ogni richiesta il PC confronta la copia locale con quella sul NAS. Se libro, formato e volumi letti coincidono e la posizione è avanzata, invia i tre testi precedenti con la parte nuova e fino a sei brevi estratti dalle pagine già riassunte per verificare incontri e luoghi (27.000 caratteri complessivi al massimo per gli estratti). Altrimenti propone una sintesi completa. Il messaggio di conferma precisa che cosa viene inviato. Per più di dieci volumi precedenti la saga punta a 700–900 parole se le fonti lo consentono.

Il NAS conserva i risultati in _Kindle/opus sulla stessa rete del catalogo. Il Kindle scarica l’ultimo risultato e lo mostra in Assistente di lettura → Riassunto del libro → Altri metodi → Riassunto richiesto nell’app. In modalità automatica il Kindle preferisce le copie Opus anche per «Dove eravamo rimasti» e «Riassunto della saga». Con una vecchia copia limitata al libro le altre due funzioni restano locali. Il Kindle non genera richieste a pagamento.

## Elaborazione automatica su Windows

Il servizio locale usa **qwen3.5:4b**. Attiva la modalità locale di Ollama, installa il modello e, dalla cartella deploy/pc, esegui una volta:

```powershell
.\installa-locale.ps1 -Biblioteca '\\NAS\book-companion'
```

Il collegamento in Esecuzione automatica avvia Python all'accesso. Per sospendere il servizio crea il file vuoto `pausa` in `%LOCALAPPDATA%\BookCompanion\locale`, per riprenderlo rimuovilo. Per disattivare l'avvio rimuovi il collegamento Book Companion IA locale da shell:startup. Dopo aver aggiornato gli script ripeti l'installazione e rientra in Windows.

- La sincronizzazione dell'app sul NAS Tailscale accoda in `_Kindle/ia-coda` i libri in lettura con posizione KOReader nota. Il PC verifica l'impronta e prepara solo le sezioni EPUB o pagine PDF precedenti. Il PDF richiede pdftotext. Sono esclusi fumetti, scansioni senza testo ed edizioni non riconosciute.
- Dopo dieci minuti senza input, il PC controlla schermo intero, disponibilità di Ollama e GPU NVIDIA. Al ritorno dell'utente interrompe la richiesta, scarica il modello e conserva i blocchi finiti. La coda viene controllata ogni minuto. Il rilevamento dei giochi dipende dai segnali Windows e non identifica tutti i giochi in finestra.
- Il PC scrive prima il libro, poi i volumi precedenti completati della stessa saga e serie. I risultati restano sulla condivisione locale in `_Kindle/ia`, accessibili come il catalogo. Non esporre la porta 8099 a Internet. I risultati possono contenere errori. Offline lo stato dei volumi è quello dell'ultimo catalogo scaricato.
- Apri **Eventi principali · IA locale** nella scheda del libro. In KOReader scegli Strumenti → Book Companion → Assistente di lettura → Riassunto del libro → Altri metodi → Riassunto preparato dal PC oppure Assistente di lettura → Riassunto della saga. Con Wi-Fi attivo il plugin aggiorna la copia all'apertura e ogni dieci minuti. Gli estratti senza IA restano disponibili.

## Comandi manuali e confronto

I comandi seguenti sono indipendenti dal servizio. Per le posizioni espresse in percentuale il taglio manuale è approssimativo.

## Cosa serve (una volta sola)

1. **Ollama** già installato e avviato (l'icona del lama nella barra di Windows).
2. **Python 3.10 o più recente**. In PowerShell:

   ```
   winget install Python.Python.3.12
   ```

3. I modelli. Per il riassunto basta `qwen3:8b`, già scaricato. Per il confronto servono anche gli altri due:

   ```
   ollama pull qwen3:4b
   ollama pull qwen3.5:4b
   ```

   (Oppure aggiungi `--scarica` al confronto.)

4. Questa cartella sul PC: scarica `riassunti_ia.py` dal repository, ad esempio in `C:\BookCompanion\`.

## Il riassunto

```
py C:\BookCompanion\riassunti_ia.py riassunto "\\NAS\libri\book-companion\Libri\A Thousand Sons.epub" --posizione 80.81%
```

- `--posizione` accetta `80.81%`, `80,81` o `0.8081`, oppure il file `metadata.epub.lua` di KOReader.
- Con il Kindle collegato via USB, `--kindle E:\` legge da solo la posizione (dal `.sdr` del libro) e copia l'EPUB del riassunto in `documents\Riepiloghi`.
- `--controlla Emperor` dice alla fine se la parola c'è (un controllo tuo, oltre a quello automatico).
- Il risultato (HTML ed EPUB) va in `%LOCALAPPDATA%\BookCompanion\riassunti`, o dove dici con `--uscita`.

## Il confronto dei modelli

```
py C:\BookCompanion\riassunti_ia.py confronto "…\A Thousand Sons.epub" --posizione 80.81% --controlla Emperor
```

Prova `qwen3:4b`, `qwen3.5:4b` e `qwen3:8b` (altri con `--modelli a,b,c`), uno alla volta, sullo stesso testo, e scrive `confronto.html`: tempo, token al secondo, VRAM del modello, picco di VRAM della scheda, consumo medio ed energia (da `nvidia-smi`), parole, eventi chiave persi, parole da controllare, e sotto i tre riassunti da leggere. **Se il racconto è giusto lo decidi tu**, leggendo: eventi inventati, anticipazioni, personaggi confusi.

## Come lavora

1. Prende il testo del libro **solo fino alla posizione** (la pagina aperta e il resto non partono mai). **Il titolo e l'autore non vengono mai inviati al modello**: se riconoscesse il libro, risponderebbe a memoria, con le anticipazioni.
2. Divide il testo in blocchi di circa 3.500 token e per ognuno chiede al modello gli eventi, con un peso: 3 per le svolte (incontri, rivelazioni, tradimenti, decisioni, morti, battaglie), 2 per la trama, 1 per i dettagli.
3. Se gli eventi non stanno nel contesto, lascia i minori e poi li fonde a gruppi, senza perdere le svolte. Gli eventi delle **ultime due sezioni** restano interi: servono per «dove eravamo rimasti».
4. Scrive 8–15 punti in ordine (circa 250 parole, `--parole`) e un paragrafo «dove eravamo rimasti».
5. **Controllo di completezza**: il modello confronta il riassunto con le svolte. Se ne manca qualcuna, lo riscrive (al più due volte). Così l'incontro con l'Imperatore non si perde più.

## La GPU e i giochi

- Se la GPU è già sopra il 40% (stai giocando), lo script non parte. Con `--forza` parte lo stesso.
- Alla fine, anche se qualcosa va storto o premi Ctrl+C, il modello **esce dalla VRAM** (`keep_alive: 0`).
- I blocchi già elaborati restano in `cache`: se lo interrompi, riparte da dove era.
