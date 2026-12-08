// I FUMETTI ADATTI AL KINDLE (chiesto dal lettore, fra le cose del Kindle:
// «fumetti adatti al Kindle»). KOReader apre il CBZ del NAS com'e': tavole
// a colori da duemila pixel e piu', che il Paperwhite decodifica a fatica
// (una voltata lenta) e mostra in sedici grigi su 1236×1648, coi bordi
// bianchi della scansione a rubare schermo; e il CBR non lo apre affatto.
// Come fa Kindle Comic Converter, l'app ne scrive una COPIA PER IL KINDLE,
// accanto al catalogo (`_Kindle/fumetti/`): ogni tavola senza i bordi (la
// misura del lettore, `bordiDaMisure`), ridotta alla misura dello schermo
// (mai ingrandita), in grigio, in JPG. Il catalogo e le impronte di KOReader
// puntano alla copia; l'originale resta dov'e', intatto.
//
// UNA TAVOLA, UNA PAGINA, NELLO STESSO ORDINE: il punto di lettura dei
// fumetti viaggia come numero di pagina (`puntoDalKindle`), quindi la copia
// non divide le tavole doppie e non toglie pagine. Una tavola che il browser
// non decodifica resta com'era, al suo posto.
//
// Si decide sullo STATO del NAS, come le copertine del catalogo: la copia si
// chiama `<id>_<peso>_k<versione>.cbz`, col peso dell'originale. Un
// originale cambiato (o una ricetta nuova, `VERSIONE_COPIE`) e' un altro
// nome, e la copia vecchia va in `_Eliminati` (il NAS non cancella). Il
// tablet e il computer vedono le stesse copie.
//
// Qui niente rete e niente canvas: quel che si decide si prova in Node. Il
// disegno sta in `copiaKindle.js`, la rete si passa da fuori.
export const PAPERWHITE = { larghezza: 1236, altezza: 1648 };
export const VERSIONE_COPIE = 1;
export const CARTELLA_COPIE = "fumetti";
export const QUALITA = 0.85;
const DA_COPIARE = /\.(cbz|cbr)$/i;
const COPIA = /^(.+)_(\d+)_k(\d+)\.cbz$/;

export const nomeCopia = (id, peso) => `${id}_${peso}_k${VERSIONE_COPIE}.cbz`;
const chiave = (id, peso) => `${id}_${peso}`;

// le copie lassu' della ricetta di adesso: «id_peso» -> { nome, byte }
export function copieLassu(elenco = []) {
  const m = new Map();
  for (const v of elenco) {
    const r = v?.type === "file" && COPIA.exec(v.name || "");
    if (r && Number(r[3]) === VERSIONE_COPIE) m.set(chiave(r[1], r[2]), { nome: v.name, byte: Number(v.size) || 0 });
  }
  return m;
}

// i fumetti del NAS senza la copia del loro peso: prima quelli letti da poco
// (`letto`: l'ora della lettura), poi nell'ordine delle cartelle, cosi' una
// serie si prepara un volume dopo l'altro. Una raccolta «Non sul Kindle»
// (`tolti`, gli id di `libriFuori`) non si copia.
export function fumettiDaCopiare(sulNas = {}, lassu = new Map(), { letto = () => 0, tolti = new Set() } = {}) {
  const fuori = [];
  for (const [id, v] of Object.entries(sulNas)) {
    if (tolti.has(id)) continue;
    if (!v?.pezzi?.length || !(v.byte > 0) || !DA_COPIARE.test(v.pezzi.at(-1))) continue;
    if (lassu.has(chiave(id, v.byte))) continue;
    fuori.push({ id, pezzi: v.pezzi, byte: v.byte, letto: letto(id) || 0 });
  }
  const via = (f) => f.pezzi.join("/");
  return fuori.sort((a, b) => b.letto - a.letto || via(a).localeCompare(via(b), "it", { numeric: true })).map(({ letto: _, ...f }) => f);
}

// SOLO LE SERIE CHE STAI LEGGENDO (chiesto dal lettore davanti a 1042
// fumetti da preparare: «analizza la serie che sto leggendo e fai solo
// quella»): di ogni volume in lettura, lui e i volumi della stessa raccolta
// (e della stessa serie, se lui ne ha una) non letti ne' abbandonati, dal suo
// numero in poi. Un volume in lettura senza raccolta e' solo se stesso.
// Si decide sullo stato di adesso: finita una serie, il tasto passa alla dopo.
// E SI SEGUE L'ORDINE DELL'APP, NON LE CARTELLE (il lettore, con Hellboy:
// «passarmi i volumi per l'ordine che ho messo nell'app»): una raccolta che
// lo scaffale tiene in fila (`inFila`, `sagaInFila`: Hellboy, gli Omnibus
// e i B.P.R.D. mescolati nell'ordine di lettura) e' un filo solo, la serie
// non la divide; e `ordine` da' i volumi nell'ordine di lettura, per
// prepararli in quell'ordine (`inOrdineDiLettura`).
const chiaro = (s) => String(s || "").trim().toLowerCase();
const CHIUSI = new Set(["read", "abandoned"]);
export function serieInLettura(libri = [], stato = () => "unread", { inFila = () => false } = {}) {
  const gruppi = new Map();
  for (const r of libri) {
    if (stato(r.id) !== "reading") continue;
    const saga = chiaro(r.saga);
    if (!saga) {
      gruppi.set(`#${r.id}`, { nome: String(r.title || "").trim(), ids: new Set([r.id]), libri: [r] });
      continue;
    }
    const fila = inFila(r.saga);
    const serie = fila ? "" : chiaro(r.series);
    const k = `${saga}|${serie}`;
    const da = Number.isFinite(r.sagaOrder) ? r.sagaOrder : null;
    const g = gruppi.get(k) || { nome: [String(r.saga).trim(), serie && serie !== saga ? String(r.series).trim() : ""].filter(Boolean).join(" · "), ids: new Set(), libri: [], da };
    if (da != null && (g.da == null || da < g.da)) g.da = da;
    g.ids.add(r.id);
    gruppi.set(k, g);
  }
  for (const [k, g] of gruppi) {
    if (k.startsWith("#")) continue;
    const [saga, serie] = k.split("|");
    for (const b of libri) {
      if (chiaro(b.saga) !== saga || (serie && chiaro(b.series) !== serie)) continue;
      if (CHIUSI.has(stato(b.id))) continue;
      if (g.da != null && Number.isFinite(b.sagaOrder) && b.sagaOrder < g.da) continue;
      g.ids.add(b.id);
      g.libri.push(b);
    }
  }
  const posto = (b) => (Number.isFinite(b.sagaOrder) ? b.sagaOrder : Infinity);
  return [...gruppi.values()].map(({ nome, ids, libri: ls }) => ({ nome, ids, ordine: ls.sort((a, b) => posto(a) - posto(b)).map((b) => b.id) }));
}
// i fumetti da preparare nell'ordine di lettura delle serie che stai
// leggendo: il volume dopo e' pronto per primo
export function inOrdineDiLettura(daFare = [], gruppi = []) {
  const posto = new Map(gruppi.flatMap((g) => g.ordine || []).map((id, i) => [id, i]));
  const di = (f) => posto.get(f.id) ?? Infinity;
  return [...daFare].sort((a, b) => di(a) - di(b));
}

// le copie che non servono piu': di un'altra ricetta, di un peso che
// l'originale non ha piu', di un libro che il NAS non ha piu'
export function copieVecchie(elenco = [], sulNas = {}) {
  return elenco
    .filter((v) => {
      const r = v?.type === "file" && COPIA.exec(v.name || "");
      if (!r) return false;
      return Number(r[3]) !== VERSIONE_COPIE || String(sulNas[r[1]]?.byte) !== r[2];
    })
    .map((v) => v.name);
}

// I LIBRI COME LI VEDE IL KINDLE: un fumetto con la sua copia e' la copia
// (il catalogo la offre, KOReader ne prende l'impronta); il resto com'e'
export function conLeCopie(sulNas, lassu, casa, cartella) {
  const fuori = {};
  for (const [id, v] of Object.entries(sulNas)) {
    const c = lassu.get(chiave(id, v.byte));
    fuori[id] = c ? { ...v, pezzi: [...casa, cartella, CARTELLA_COPIE, c.nome], byte: c.byte || v.byte } : v;
  }
  return fuori;
}

// LA MISURA DI UNA TAVOLA: il ritaglio dei bordi (frazioni, come il
// lettore) e la misura che sta nello schermo, mai piu' grande della tavola
export function misuraDellaPagina(w, h, bordi = null, schermo = PAPERWHITE) {
  const b = bordi && bordi.r > bordi.l && bordi.b > bordi.t ? bordi : { l: 0, t: 0, r: 1, b: 1 };
  const sx = Math.round(b.l * w);
  const sy = Math.round(b.t * h);
  const sw = Math.max(1, Math.round(b.r * w) - sx);
  const sh = Math.max(1, Math.round(b.b * h) - sy);
  const s = Math.min(1, schermo.larghezza / sw, schermo.altezza / sh);
  return { sx, sy, sw, sh, dw: Math.max(1, Math.round(sw * s)), dh: Math.max(1, Math.round(sh * s)) };
}

// il nome della pagina nella copia: lo stesso ordine per chiunque ordini i
// nomi (anche KOReader), qualunque fosse quello dell'originale
export const nomePagina = (i, est = "jpg") => `${String(i + 1).padStart(4, "0")}.${est}`;

// IL GIRO: uno alla volta, `vivo()` per fermarsi. Un intoppo e' di quel
// fumetto; un NAS che non lascia scrivere ferma il giro. La copia si scrive
// lassu' solo intera: un giro fermato a meta' volume non lascia mezze copie.
export async function copiaTutti(daFare, { apri, copia, carica, cartella, vivo = () => true, onProgress }) {
  const esito = { fatte: 0, falliti: [], fermato: false, chiuso: false };
  for (let i = 0; i < daFare.length; i++) {
    if (!vivo()) {
      esito.fermato = true;
      break;
    }
    const v = daFare[i];
    const nome = v.pezzi.at(-1);
    onProgress?.({ i, totale: daFare.length, nome });
    try {
      const blob = await copia(await apri(v), { onPagina: (n, di) => onProgress?.({ i, totale: daFare.length, nome, pagina: n, pagine: di }) });
      if (!vivo()) {
        esito.fermato = true;
        break;
      }
      await carica([...cartella, nomeCopia(v.id, v.byte)], blob);
      esito.fatte++;
    } catch (e) {
      if (e?.motivo === "solaLettura") {
        esito.chiuso = true;
        break;
      }
      esito.falliti.push({ id: v.id, nome, perche: String(e?.message || e) });
    }
  }
  return esito;
}

export function fraseCopie({ fatte = 0, falliti = [], fermato = false, chiuso = false } = {}) {
  if (chiuso) return "Il NAS non lascia scrivere: aggiorna il NAS (si aggiorna da solo ogni ora) e riprova.";
  const parti = [];
  if (fatte) parti.push(fatte === 1 ? "📚 Un fumetto pronto per il Kindle" : `📚 ${fatte} fumetti pronti per il Kindle`);
  if (falliti.length) parti.push(falliti.length === 1 ? `«${falliti[0].nome}» non si è lasciato copiare` : `${falliti.length} non si sono lasciati copiare`);
  if (fermato) parti.push("fermato: il resto riparte dal tasto");
  return parti.length ? `${parti.join(" · ")}.` : "Nessun fumetto da preparare.";
}

export const fraseInLettura = (gruppi) =>
  `Le serie che stai leggendo: ${gruppi.map((g) => (g.n === 1 ? `${g.nome} (un volume)` : `${g.nome} (${g.n} volumi)`)).join(", ")}.`;

export const fraseDaCopiare = (n) => (n === 1 ? "Un fumetto del NAS non è ancora pronto per il Kindle." : `${n} fumetti del NAS non sono ancora pronti per il Kindle.`);
