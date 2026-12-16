# Sincronizzazione e copie sul NAS

## Lettura

Con il NAS aggiornato e lo stesso account, apri un libro associato al catalogo. Avanza nell’app, attendi il salvataggio e l’invio automatico e apri il volume in KOReader. In **Conferme dal Kindle** controlla l’ora della posizione accettata. La conferma del libro da sola indica soltanto che il file è stato ricevuto o aperto. Per provare il ritorno, avanza sul Kindle, chiudi il volume e riporta l’app in primo piano.

Il NAS confronta il momento della modifica per gli invii dell’app. KOReader può reinviare posizioni senza la data originale. Se il punto dell’app precede ancora la conferma, il NAS ignora un invio Kindle alla stessa percentuale o più indietro. Dopo la conferma consente anche il ritorno indietro. Un avanzamento del Kindle prevale subito. La cronologia locale permette di recuperare una posizione precedente.

## Backup

Dopo la sincronizzazione con account attivo, l’app servita dal NAS verifica la copia giornaliera per utente e dispositivo. Ripete il controllo ogni ora con la finestra visibile. Serve almeno una scheda in biblioteca. Con l’app chiusa non viene generato un archivio. Il giorno è calcolato in UTC.

In **Manutenzione → Integrità della libreria** si trova la data dell’ultima copia riletta e confrontata byte per byte. Da **Ripristina** seleziona lo ZIP in `_Copie/automatiche`. Il ripristino aggiunge le schede mancanti e conserva le preferenze di lettura già presenti. L’archivio include le note personali, quindi limita l’accesso alla cartella condivisa. Conserva separatamente gli ebook e le credenziali. Le copie precedenti restano sul NAS.

## Aggiornamenti Wi-Fi

Alla prima installazione copia `kindle/bcautopull.koplugin` in `koreader/plugins` accanto a `bookcompanion.koplugin`. Nella cartella di bcautopull crea `nas.txt` con il solo nome DNS Tailscale del NAS fidato, senza schema o porta. Il server di KOReader deve corrispondere a quel nome con HTTP sulla porta 8099. Abilita la sincronizzazione automatica e la ricezione silenziosa dei progressi più recenti. Il proxy locale usa la porta 1055.

All’apertura, alla ripresa o al ritorno del Wi-Fi, il modulo cerca il pacchetto HTTPS sul NAS. Dopo una verifica riuscita aspetta almeno sei ore prima di ricontrollare. Il modulo controlla certificato, nome, digest e sintassi Lua e conserva `bookcompanion.koplugin/main.lua.previous` prima della sostituzione. La nuova versione entra in funzione al riavvio di KOReader. Per tornare alla precedente, chiudi KOReader, togli `nas.txt` e copia `main.lua.previous` su `main.lua`. Il modulo di aggiornamento stesso resta separato.

Le prove di PostgreSQL e Lua sono eseguite dal workflow di test con dipendenze temporanee. Il test di aggiornamento simula il proxy e il filesystem. Sul dispositivo verifica `koreader/settings/bc_update.time` e le righe `BC Auto` del log dopo che il NAS ha pubblicato il pacchetto.
