# Sincronizzazione e copie sul NAS

## Lettura

Con il NAS aggiornato e lo stesso account, apri un libro associato al catalogo. Avanza nell’app, attendi il salvataggio e l’invio automatico e apri il volume in KOReader. In **Conferme dal Kindle** controlla l’ora della posizione accettata. La conferma del libro da sola indica soltanto che il file è stato ricevuto o aperto. Per provare il ritorno, avanza sul Kindle, chiudi il volume e riporta l’app in primo piano.

Il NAS confronta il momento della modifica per gli invii dell’app. KOReader può reinviare posizioni senza la data originale. Se il punto dell’app precede ancora la conferma, il NAS ignora un invio Kindle alla stessa percentuale o più indietro. Dopo la conferma consente anche il ritorno indietro. Un avanzamento del Kindle prevale subito. La cronologia locale permette di recuperare una posizione precedente.

## Backup

Dopo la sincronizzazione con account attivo, l’app servita dal NAS verifica la copia giornaliera per utente e dispositivo. Ripete il controllo ogni ora con la finestra visibile. Serve almeno una scheda in biblioteca. Con l’app chiusa non viene generato un archivio. Il giorno è calcolato in UTC.

In **Manutenzione → Integrità della libreria** si trova la data dell’ultima copia riletta e confrontata byte per byte. Da **Ripristina** seleziona lo ZIP in `_Copie/automatiche`. Il ripristino aggiunge le schede mancanti e conserva le preferenze di lettura già presenti. L’archivio include le note personali, quindi limita l’accesso alla cartella condivisa. Conserva separatamente gli ebook e le credenziali. Le copie precedenti restano sul NAS.

## Assistente KOReader

Nel menu Strumenti → Book Companion trovi la versione dell’assistente e la biblioteca personalizzata. L’app aggiorna il catalogo quando allinea il NAS. Per autore, saga, serie, stato e preferiti serve un catalogo generato dalla nuova versione dell’app. Senza Wi-Fi si consulta l’ultima copia disponibile. Dalla scheda di un volume si può scaricare la copia o il prossimo libro disponibile. Il seguito dipende dall’ordine e dallo stato pubblicati dall’app.

Con un libro aperto, seleziona un nome o una frase e scegli Book Companion. Le definizioni usano i dizionari installati. La traduzione online invia il testo scelto al servizio di traduzione di KOReader, con fino a 20 parole precedenti se richiesto e disponibili. Le voci di Lexicanum e Fandom 40K richiedono i relativi dizionari scaricati e possono contenere anticipazioni. Per altre saghe sono disponibili i riferimenti precedenti nel libro.

Il riepilogo è estrattivo, in lingua originale. Cerca frasi significative dalle pagine precedenti, anche dall’inizio, senza consultare wiki o servizi esterni. Non include la pagina corrente. Non ricostruisce le pagine effettivamente lette se si salta avanti. Serve testo selezionabile. Per interrompere la lettura dall’inizio, riapri la voce del riassunto e scegli Interrompi.

### Riepiloghi offline senza IA

Il NAS controlla il catalogo ogni cinque minuti. Per gli EPUB e PDF con testo in lettura e con impronta univoca prepara un pacchetto. Apri il libro con Wi-Fi attivo e attendi il download. In Strumenti → Book Companion → Assistente di lettura scegli Riassunto del libro → Riassunto fino a qui. Automatico cerca sul Kindle prima Opus, poi il riassunto locale, poi gli estratti. Esclude i riepiloghi oltre la posizione corrente. Altri metodi cambia la scelta per una sola lettura. In Impostazioni assistente puoi salvare il metodo, controllare la disponibilità offline e disattivare i download automatici. Aggiorna contenuti dal NAS resta disponibile manualmente.

- Dall’inizio mostra estratti in ordine di lettura. Il NAS seleziona frasi e nomi del libro corrente salvandone solo le impronte. Il Kindle cerca corrispondenze nelle pagine precedenti a quella aperta.
- La saga finora aggiunge estratti dei volumi precedenti della stessa saga e serie segnati come letti. Controlla ordine e stato prima della sincronizzazione. Offline vale l’ultimo catalogo scaricato.
- L’enciclopedia mostra citazioni e nomi che compaiono insieme. Le evidenziazioni locali si vedono solo se terminano prima della pagina aperta.

Il testo resta nella lingua originale. Le scansioni senza testo non sono supportate. Le ricerche wiki sono separate e possono contenere anticipazioni.

## Aggiornamenti Wi-Fi

Alla prima installazione copia `kindle/bcautopull.koplugin` in `koreader/plugins` accanto a `bookcompanion.koplugin`. Nella cartella di bcautopull crea `nas.txt` con il solo nome DNS Tailscale del NAS fidato, senza schema o porta. Il server di KOReader deve corrispondere a quel nome con HTTP sulla porta 8099. Abilita la sincronizzazione automatica e la ricezione silenziosa dei progressi più recenti. Il proxy locale usa la porta 1055.

All’apertura, alla ripresa o al ritorno del Wi-Fi, il modulo cerca il pacchetto HTTPS sul NAS. Dopo una verifica riuscita aspetta almeno 30 minuti prima di ricontrollare. Il modulo controlla certificato, nome, digest e sintassi Lua e conserva `bookcompanion.koplugin/main.lua.previous` prima della sostituzione. La nuova versione entra in funzione al riavvio di KOReader. Per tornare alla precedente, chiudi KOReader, togli `nas.txt` e copia `main.lua.previous` su `main.lua`. Il modulo di aggiornamento stesso resta separato.

Le prove di PostgreSQL e Lua sono eseguite dal workflow di test con dipendenze temporanee. Il test di aggiornamento simula il proxy e il filesystem. Sul dispositivo verifica `koreader/settings/bc_update.time` e le righe `BC Auto` del log dopo che il NAS ha pubblicato il pacchetto.


### Schede «Chi è?» già pagate

L’app NAS invia automaticamente le nuove schede EPUB e PDF. Se il NAS non risponde riprova alla riapertura, al ritorno online e ogni cinque minuti in primo piano. Per le vecchie risposte o per forzare un nuovo tentativo scegli **Sincronizza ora le schede «Chi è?»** nella scheda del libro sul dispositivo di origine. Copia le schede disponibili nella cache locale (fino a otto per libro) in un archivio condiviso sul NAS, leggibile da chi ha accesso alla biblioteca. Non invia i passaggi né la chiave e non contatta il modello. Conserva le versioni precedenti. Servono le copie locali delle edizioni coinvolte per verificarne le impronte.

Con libro aperto, Wi-Fi e download automatico attivi, KOReader controlla dopo circa 25 secondi e ogni dieci minuti. Per anticipare il controllo scegli **Assistente di lettura → Aggiorna contenuti dal NAS**. Seleziona il nome esatto e scegli **Book Companion → Chi è? · Oracolo offline**, oppure **Personaggi e luoghi → Oracolo · schede salvate**. Il testo è quello dell’app. La soglia dipende dagli estratti usati. Nel medesimo capitolo EPUB la selezione deve seguire l’ultimo paragrafo usato, se verificabile. Senza una corrispondenza certa si attende la fine della sezione o pagina PDF pertinente. Se nessuna risposta è sicura, la selezione avvia la ricerca dei passaggi precedenti. Tornando indietro le schede successive vengono nascoste. Offline valgono gli stati dell’ultimo catalogo scaricato.

**Nel libro finora** funziona anche senza schede: scorre le pagine precedenti a blocchi e conserva fino a dodici estratti in ordine di lettura. Per fermarlo usa **Interrompi estrazione**.
