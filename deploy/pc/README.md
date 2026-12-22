# Riassunti con l'IA sul PC

`riassunti_ia.py` scrive gli **eventi principali** di un libro fino al punto in cui sei arrivato, nella lingua del libro, con **Ollama sul PC**. Niente costi, niente account, il testo non esce dal computer: lo script parla solo con `localhost` e rifiuta qualunque altro indirizzo.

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
