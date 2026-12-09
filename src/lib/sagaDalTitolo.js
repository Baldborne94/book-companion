// LA SAGA SCRITTA NEL TITOLO.
//
// Segnalato con la Libreria in mano: quattro John Gwynne sotto il nome
// dell'autore, «02 Valour», «Malice: The Faithful and the Fallen Series
// Book 1», «Ruin», «Wrath» — e nessuna saga. La tavola non lo conosce, la
// collana nel file non c'era, la deduzione dalla biblioteca ha bisogno di
// un ALTRO libro dello stesso autore che la saga ce l'abbia gia': nessuna
// delle tre strade poteva dire niente. Ma la saga sta scritta nel titolo,
// per esteso, col numero accanto — e' l'etichettatura dell'editore, la
// stessa che `retroInRete.js` TOGLIE per interrogare il catalogo. Qui si
// fa il contrario: si legge prima di buttarla.
//
// Tre forme, e sono quelle che gli ePub portano davvero:
//   Titolo: Saga Series Book N     Titolo (Saga Book N)    Titolo (Saga, #N)
//   Saga Book N - Titolo           Saga 09 - Titolo        Saga 1: Titolo
//   02 Titolo                      (solo il numero: la saga la dice un altro)
// Quel che non e' in una di queste forme non si legge: un'etichetta
// indovinata mette il libro nella saga sbagliata, ed e' peggio di un
// ripiano in piu'.

const NUMERO = "(\\d{1,3}(?:[.,]\\d)?)";
// col confine di parola davanti, o «Season 2» si leggerebbe «Seaso» + «n 2»
const ETICHETTA =
  "(?<![a-z])(?:book|bk|vol\\.?|volume|no\\.?|n\\.?|#|part|parte|chapter|capitolo|episode|episodio|season|stagione|libro|tome|tomo)";
const CODA = /[\s,:;.\-–—]+$/;
const SERIE = /\s+(series|serie|saga|cycle|ciclo)$/i;

// «2.5» e' la novella fra il secondo e il terzo, e resta 2.5; lo zero e'
// il modo di dire «non lo so», e vale niente
function numero(s) {
  const n = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// una saga e' un nome, non un'etichetta ne' un numero: «Book», «Vol 2» o
// «3» non sono saghe, e senza questa guardia lo diventerebbero
function sagaBuona(s) {
  // «Winter, Evan - The Burning 01 - The Rage of Dragons»: quando il
  // titolo E' il nome del file, davanti alla saga c'e' l'autore, e la saga
  // usciva «Winter, Evan - The Burning» (visto in fotografia). Una saga
  // non contiene mai un « - »: si tiene l'ultimo pezzo.
  const pezzi = String(s || "").split(/\s+-\s+/);
  const pulito = (p) => String(p || "").replace(CODA, "").replace(SERIE, "").trim();
  // «The Sandman - The Deluxe Edition Book»: l'ultimo pezzo e' l'edizione,
  // e la saga e' quello prima
  const ultimo = pulito(pezzi[pezzi.length - 1]);
  const nome = pezzi.length > 1 && EDIZIONE.test(ultimo) ? pulito(pezzi[pezzi.length - 2]) : ultimo;
  if (nome.length < 3 || nome.length > 60) return null;
  if (!/[a-z]/i.test(nome)) return null;
  if (new RegExp(`^${ETICHETTA}\\s*\\d*$`, "i").test(nome)) return null;
  // «Book 3 of the Wheel of Time» lascia l'articolo minuscolo: un nome
  // di saga comincia maiuscolo, o sul ripiano stonerebbe coi fratelli
  return nome[0].toUpperCase() + nome.slice(1);
}

// A. la saga DOPO il titolo, dietro un separatore: «Malice: The Faithful
//    and the Fallen Series Book 1», «Eric (Discworld, #9)», «The Final
//    Empire (Mistborn Book 1)». Dentro le parentesi il numero puo' stare
//    nudo — «(Discworld 9)» — fuori no, o «Fahrenheit 451» diventerebbe una
//    saga: li' l'etichetta e' obbligatoria.
const DOPO_PARENTESI = new RegExp(
  `^(.{2,}?)\\s*[(\\[]\\s*(.+?)\\s*(?:,\\s*)?(?:${ETICHETTA}\\s*)?${NUMERO}\\s*[)\\]]\\s*$`,
  "i"
);
const DOPO_SEPARATORE = new RegExp(
  `^(.{2,}?)\\s*[:\\-–—]\\s*(.+?)\\s*(?:,\\s*)?${ETICHETTA}\\s*${NUMERO}\\s*$`,
  "i"
);
// B. la saga PRIMA del titolo, col numero in mezzo: «Discworld 09 - Eric»,
//    «The Faithful and the Fallen Book 1 - Malice», «Mistborn 1: The Final
//    Empire». Il pezzo davanti deve avere una lettera — «2001: A Space
//    Odyssey» non e' la saga «2001».
const PRIMA = new RegExp(
  `^(.+?)\\s+(?:${ETICHETTA}\\s*)?${NUMERO}\\s*[:\\-–—]\\s*(.{2,})$`,
  "i"
);
// C. il solo numero in testa: «02 Valour», «1 - Malice». Non dice la saga,
//    dice il posto: vale solo se la saga arriva da un altro (un fratello, il
//    file, la tavola). Due cifre al massimo, o «1984» sarebbe il volume 1984.
const IN_TESTA = /^(\d{1,2})(?:\s*[-–.)_]\s*|\s+)(?=\D)/;
const SIGLA = /^[a-z]+-$/;
// D. «Book N of the Saga», in coda o in testa: «The Dragon Reborn: Book 3
//    of the Wheel of Time», «Book 3 of the Wheel of Time: The Dragon
//    Reborn». E' la forma delle edizioni inglesi vecchie.
const DI_IN_CODA = new RegExp(
  `^(.{2,}?)\\s*[:\\-–—(]\\s*${ETICHETTA}\\s*${NUMERO}\\s+(?:of|di|del|della|dei|delle)\\s+(.+?)\\s*\\)?\\s*$`,
  "i"
);
const DI_IN_TESTA = new RegExp(
  `^${ETICHETTA}\\s*${NUMERO}\\s+(?:of|di|del|della|dei|delle)\\s+(.+?)\\s*[:\\-–—]\\s*(.{2,})$`,
  "i"
);
// E. la saga fra parentesi quadre IN TESTA, che e' come certi archivi
//    battezzano i file: «[Wheel of Time 03] The Dragon Reborn».
const QUADRE_IN_TESTA = new RegExp(
  `^[\\[(]\\s*(.+?)\\s+(?:${ETICHETTA}\\s*)?${NUMERO}\\s*[\\])]\\s*(.{2,})$`,
  "i"
);
// F. il solo NUMERO fra parentesi, in mezzo: «Wheel of Time [02]: The Great
//    Hunt». E' la forma dei Jordan del lettore, e non la leggeva nessuna
//    delle altre — le quadre in testa vogliono la parentesi al primo
//    carattere, e la forma B (`PRIMA`) il numero nudo. Qui i due punti
//    sono FACOLTATIVI, e si puo' perche' la parentesi chiusa fa gia' da
//    separatore: col numero nudo servono, o «Halo 2 Anniversary» sarebbe
//    la saga «Halo».
const PRIMA_QUADRE = new RegExp(
  `^(.+?)\\s*[\\[(]\\s*(?:${ETICHETTA}\\s*)?${NUMERO}\\s*[\\])]\\s*[:\\-–—]?\\s*(.{2,})$`,
  "i"
);

// G. IL VOLUME DI UN FUMETTO: «Berserk v01», «One Piece 042 (2010)
//    (Digital)», «Vinland Saga - Volume 03». Non c'e' un titolo dopo il
//    numero: il nome E' la saga, e quel che segue fra parentesi e' rumore
//    di chi ha impacchettato il file. Il numero nudo si prende SOLO con lo
//    zero davanti («042», «01»): «Fahrenheit 451» e «Slaughterhouse 5» non
//    ne hanno, e sono romanzi.
// Nei nomi scritti per un disco le parentesi sono diventate trattini bassi
// («Fullmetal_Alchemist_v01_2005_Digital_LostNerevarine_Empire»): il rumore
// comincia dall'anno. E «v08v2» e' la seconda uscita del volume 8
// (segnalato dal lettore: «perché non hai riconosciuto questi?»).
const FUMETTO = new RegExp(
  `^(.+?)(?:\\s*[-–—:]\\s*|\\s+)(?:(?:v|vol\\.?|volume|tomo|t\\.)\\s*(\\d{1,3})(?:v\\d)?|(0\\d{1,2}))(?:\\s*[(\\[].*|\\s+(?:19|20)\\d{2}\\b.*)?$`,
  "i"
);
// G2. IL CAPITOLO DI UN FUMETTO, numero nudo senza zero davanti: «Kagurabachi
//     100 (2025) (Digital)», «Kagurabachi 112.1» (segnalato dal lettore: dal
//     capitolo 100 in poi, e i mezzi capitoli, restavano sciolti). Solo nei
//     fumetti (`fumetto`): in un romanzo «Fahrenheit 451» e' un titolo.
const CAPITOLO_NUDO = /^(.+?)\s+(\d{1,4}(?:\.\d)?)(?:\s*[(\[].*)?$/;

// H. I FUMETTI DEL LETTORE, letti in biblioteca (segnalato: «sistemami
//    le saghe che da solo non è riuscito a sistemare, tipo JoJo»). Sui
//    nomi dei suoi file su Drive, cinque forme restavano senza saga:
//    - «Locke & Key v06 - Alpha & Omega (2014)»: il volume con la «v» e il
//      titolo dopo. La «v» non e' un'etichetta delle altre forme (diventava
//      «Locke & Key v» + 06), e con la «v» il numero dice il volume.
//      Viene prima di tutte: «Invincible v25 - The End of All Things, Part
//      02» era la saga «The End of All Things».
const V_TITOLO = new RegExp(`^(.+?)\\s+v\\s?${NUMERO}\\s*[-–—:]\\s*(.{2,})$`, "i");
//    - «JoJo's Bizarre Adventure Part 5 v16 The Requiem Plays Quietly»: la
//      parte e' un ciclo, e il volume riparte da uno a ogni parte.
const PARTE_V = new RegExp(
  `^(.+?)\\s+(?:part|parte)\\s*(\\d{1,2})\\s*[-–—:,]?\\s*(?:v|vol\\.?|volume)\\s*${NUMERO}(?:\\s*[-–—:]\\s*|\\s+|$)(.*)$`,
  "i"
);
//    - «Solo Leveling c91-100 (2020) (Digital)»: un pacchetto di capitoli.
//      Senza la «c» ci vogliono due numeri col trattino («131-140»), e il
//      posto e' l'ultimo capitolo: «c0-10» comincia da zero, che non vale.
const CAPITOLI = /^(.+?)\s+(?:c(\d{1,4})|(\d{1,4}))-(\d{1,4})(?:\s*[(\[].*)?$/i;
//    - «[ME] Kingdom [760] @MangaEstate»: il numero fra quadre IN CODA, senza
//      niente dopo (le firme se ne sono gia' andate, `senzaFirme`). Fra
//      quadre e' un posto e non un pezzo del titolo, anche in un PDF.
const QUADRE_IN_CODA = /^(.+?)\s*\[\s*(\d{1,4}(?:[.,]\d)?)\s*\]$/;
//    - «Volume 20 - Love Train»: il solo posto, la saga la dice un altro.
const SOLO_VOLUME = new RegExp(`^(?:vol\\.?|volume)\\s*${NUMERO}(?:\\s*[-–—:]\\s*|\\s+)(\\D.+)$`, "i");
//    - «The Sandman - The Deluxe Edition Book 02»: l'edizione non e' la
//      saga (era il ripiano «The Deluxe Edition Book»); la saga e' davanti.
const EDIZIONE = /^(?:the\s+)?(?:deluxe|absolute|omnibus|complete|collected|ultimate|definitive|compendium)(?:\s+(?:edition|collection))?(?:\s+(?:book|volume|vol))?$/i;
//    E i nomi scritti per un disco: «JoJo's_Bizarre_Adventure_Part_2_v07».
const DISTESO = (s) => (/_/.test(s) ? s.replace(/_+/g, " ").replace(/\s+/g, " ").trim() : s);

// «Book Two-027» e' il secondo libro nella copia di Drive (il lettore:
// «Kill Six Billion Demons - Book Two-027» proposto come la saga «Book Two»,
// n. 27): il numero in lettere si scrive in cifre, e da li' la copia di
// Drive si legge come «Book 2-027»
const LETTERE = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const IN_LETTERE_DRIVE = new RegExp(`\\b(book|part|volume|tome)\\s+(${Object.keys(LETTERE).join("|")})(?=-\\d{3,4}$)`, "i");
const INCIFRE = (s) => s.replace(IN_LETTERE_DRIVE, (_, a, n) => `${a} ${LETTERE[n.toLowerCase()]}`);

// LE FIRME DI CHI HA FATTO IL FILE NON SONO IL NOME (il lettore coi capitoli
// di Kingdom, «[ME] Kingdom [760] @MangaEstate»: la raccolta veniva «[ME]
// Kingdom» e il titolo «@MangaEstate»): il gruppo fra quadre in testa, senza
// cifre («[Wheel of Time 03]» e' una saga col numero), e il canale in coda.
const FIRMA_IN_TESTA = /^\s*\[[^\]\d]{1,16}\]\s*/;
const CANALE_IN_CODA = /\s+@[\p{L}\p{N}_.-]+\s*$/u;
// e i volumi dello stesso gruppo si scrivono «[ME] Kingdom [Volume] [61]
// @MangaEstate»: la parola fra quadre e' il «Vol.», non un pezzo del nome
// (la raccolta veniva «Kingdom [Volume]», e il volume un capitolo 61)
const VOLUME_IN_QUADRE = /\s*\[\s*volume\s*\]\s*\[\s*(\d{1,4})\s*\]/i;
export const senzaFirme = (s = "") =>
  String(s).replace(FIRMA_IN_TESTA, "").replace(CANALE_IN_CODA, "").replace(VOLUME_IN_QUADRE, " Vol. $1").trim();

// QUEL CHE RESTA TOLTA L'ETICHETTA E' IL TITOLO VERO, e nelle stesse
// espressioni sta gia' catturato: dove il numero e la saga se ne vanno,
// il gruppo rimasto e' il nome del romanzo. Si tiene perche' sullo
// scaffale «Wheel of Time [02]: The Great Hunt» tronca a «Wheel of Time
// [02]:…» e i sei volumi di una saga diventano indistinguibili — la
// copertina il titolo ce l'ha stampato sopra, la didascalia no.
function leggi(campo, { fumetto = false } = {}) {
  const s = senzaFirme(INCIFRE(DISTESO(String(campo || "").trim())));
  if (!s) return null;
  let m = PARTE_V.exec(s);
  if (m) {
    const saga = sagaBuona(m[1]);
    if (saga) return { saga, ciclo: `Parte ${Number(m[2])}`, sagaOrder: numero(m[3]), resto: m[4].trim() || null };
  }
  m = V_TITOLO.exec(s);
  if (m) {
    const saga = sagaBuona(m[1]);
    // la «v» e' dei fumetti: chi ripulisce il titolo di un romanzo lo sa
    if (saga) return { saga, sagaOrder: numero(m[2]), resto: m[3], forma: "v" };
  }
  m = CAPITOLI.exec(s);
  // «Spawn Origins Collection Vol. 02-017»: dopo «Vol.» il numero e' il
  // volume, e «-017» e' la copia che Drive numera, non i capitoli 2-17
  if (m && /(?:^|\s)(?:v|vol\.?|volume)$/i.test(m[1])) m = null;
  if (m) {
    const saga = sagaBuona(m[1]);
    if (saga) return { saga, sagaOrder: numero(m[4]), resto: null };
  }
  m = DOPO_PARENTESI.exec(s) || DOPO_SEPARATORE.exec(s);
  // LA SIGLA DI CHI HA FATTO IL FILE NON E' UNA SAGA (segnalato dal lettore
  // con «Dragon Haven (trwc-2)» proposto come «Trwc · n. 2»: «perche'
  // pensi che sia corretto scrivere trwc quando lo vedi che fanno parte di
  // una saga e hanno un loro titolo»). Minuscola, attaccata al numero col
  // trattino: «(ttm-1)», «(trwc-2)», «(farseer-1)». E il numero e' quello
  // dentro la sigla, non nella saga.
  if (m && SIGLA.test(m[2])) m = null;
  if (m) {
    const saga = sagaBuona(m[2]);
    if (saga && EDIZIONE.test(saga)) {
      const davanti = sagaBuona(m[1]);
      if (davanti) return { saga: davanti, sagaOrder: numero(m[3]), resto: null };
    }
    if (saga) return { saga, sagaOrder: numero(m[3]), resto: m[1] };
  }
  m = DI_IN_CODA.exec(s);
  if (m) {
    const saga = sagaBuona(m[3]);
    if (saga) return { saga, sagaOrder: numero(m[2]), resto: m[1] };
  }
  m = DI_IN_TESTA.exec(s);
  if (m) {
    const saga = sagaBuona(m[2]);
    if (saga) return { saga, sagaOrder: numero(m[1]), resto: m[3] };
  }
  m = QUADRE_IN_TESTA.exec(s) || PRIMA_QUADRE.exec(s) || PRIMA.exec(s);
  if (m) {
    const saga = sagaBuona(m[1]);
    if (saga) return { saga, sagaOrder: numero(m[2]), resto: m[3] };
  }
  m = FUMETTO.exec(s);
  // il nome E' la saga: non c'e' un titolo da tenere
  if (m) {
    const saga = sagaBuona(m[1]);
    if (saga) return { saga, sagaOrder: numero(m[2] || m[3]), resto: null };
  }
  m = QUADRE_IN_CODA.exec(s);
  if (m) {
    const saga = sagaBuona(m[1]);
    if (saga) return { saga, sagaOrder: numero(m[2]), resto: null };
  }
  m = SOLO_VOLUME.exec(s);
  if (m) return { saga: null, sagaOrder: numero(m[1]), resto: m[2] };
  m = fumetto ? CAPITOLO_NUDO.exec(s) : null;
  if (m) {
    const saga = sagaBuona(m[1]);
    if (saga) return { saga, sagaOrder: numero(m[2]), resto: null };
  }
  m = IN_TESTA.exec(s);
  // qui l'espressione e' un PREFISSO e non tiene il resto in un gruppo:
  // il titolo e' quel che sta dopo il pezzo consumato
  if (m) return { saga: null, sagaOrder: numero(m[1]), resto: s.slice(m[0].length) };
  return null;
}

// I pezzi di un campo, com'e' scritto: serve a chi il titolo lo vuole
// ripulire, non a chi cerca la saga. `sagaDalTitolo` resta la porta di
// prima e non cambia forma.
export const pezziDalTitolo = (campo) => leggi(campo);

// Il nome del file senza l'estensione, e con l'autore davanti tolto quando
// il file e' scritto «Autore - Saga 09 - Titolo»: il primo segmento che
// non porta numeri e' quasi sempre lui, e lasciandolo la forma B lo
// prenderebbe per la saga.
function pulisciFile(fileName, author) {
  let s = String(fileName || "").replace(/\.(epub|pdf|mobi|azw3|kepub|cbz|cbr)$/i, "").trim();
  const pezzi = s.split(/\s+-\s+/);
  if (pezzi.length >= 3 && !/\d/.test(pezzi[0])) {
    const primo = pezzi[0].toLowerCase();
    const cognome = String(author || "").toLowerCase().split(/[\s,]+/).filter(Boolean).pop();
    if (!cognome || primo.includes(cognome)) s = pezzi.slice(1).join(" - ");
  }
  return s;
}

// Titolo prima, nome del file dopo: il titolo e' quel che il lettore
// vede, e se dice una cosa diversa dal file comanda lui. Torna `null` se
// nessuno dei due dice niente; `saga: null` col solo `sagaOrder` quando
// c'e' il numero e non la saga.
export function sagaDalTitolo({ title, fileName, author, fileType } = {}) {
  const fumetto = fileType === "cbz" || fileType === "cbr" || /\.(cbz|cbr)$/i.test(String(fileName || ""));
  const dalTitolo = leggi(title, { fumetto });
  if (dalTitolo?.saga) return dalTitolo;
  const dalFile = leggi(pulisciFile(fileName, author), { fumetto });
  if (dalFile?.saga) {
    // il titolo aveva il solo numero: quello resta suo
    return { saga: dalFile.saga, sagaOrder: dalTitolo?.sagaOrder ?? dalFile.sagaOrder, ...(dalFile.ciclo ? { ciclo: dalFile.ciclo } : {}) };
  }
  const n = dalTitolo?.sagaOrder ?? dalFile?.sagaOrder ?? null;
  return n != null ? { saga: null, sagaOrder: n } : null;
}
