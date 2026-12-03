// COSA MANCA ALLE TUE SAGHE (chiesto dal lettore dopo il resoconto fatto a
// mano: «riportami questa cosa anche nell'app così che abbia sotto mano
// sempre la lista di cosa mi manca… e che si aggiorni ogni volta che
// aggiungo o tolgo qualcosa»). Sta in «Da prendere», accanto alla lista.
//
// SI RICALCOLA SULLA BIBLIOTECA DI ADESSO: niente registro di cosa manca,
// solo una memoria di cosa dice Hardcover di ogni serie (`bc_cosa_manca`),
// che non cambia quando aggiungi un libro. Tre strade, per ogni saga dello
// scaffale, e una sola vale:
//   1. le GUIDE dell'app che hanno un volume in quella saga (o che la dicono
//      loro raccolta, `raccolta`: The World of Elan), con le sole tappe
//      (`ordine` non nullo: prologo e letture di sfondo non mancano a nessuno);
//   2. HARDCOVER, la serie col nome della saga (o della sua serie, se ne ha una
//      sola), i volumi interi gia' usciti dello stesso autore;
//   3. senza l'una e l'altra, i BUCHI nei tuoi numeri, solo dove sono pochi
//      (i pacchetti di capitoli «c11-20» farebbero buchi ovunque).

import { camminiDi, camminoDellaGuida, volume } from "./cammino.js";
import { TAVOLE } from "./sagaBooks.js";
import { segnaposto } from "./segnaposto.js";
import { serieHardcover, PASSO_MS, ChiaveRifiutata } from "./hardcover.js";
import { idTitolo, idNumero } from "./daPrendere.js";

const KEY = "bc_cosa_manca";
// una serie si richiede a Hardcover dopo un mese: escono volumi nuovi
export const SCADE_MS = 30 * 24 * 3600 * 1000;

const testo = (v) => String(v || "").trim();
const piano = (s) =>
  testo(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const chiave = (saga) => piano(saga);
const paroleDelNome = (s) => piano(s).split(" ").filter((w) => w.length >= 4);

function perSaga(libri) {
  const g = new Map();
  for (const b of libri || []) {
    const s = testo(b?.saga);
    if (!s) continue;
    const k = chiave(s);
    if (!g.has(k)) g.set(k, { saga: s, libri: [] });
    g.get(k).libri.push(b);
  }
  return g;
}

// ---- 1. le guide ----------------------------------------------------------

// la saga dello scaffale in cui sta una guida: quella dove sta la maggior
// parte dei suoi volumi che hai
function casaDellaGuida(cammino) {
  const conti = new Map();
  for (const t of cammino.tappe) {
    const s = testo(t.libro?.saga);
    if (s) conti.set(chiave(s), (conti.get(chiave(s)) || 0) + 1);
  }
  return [...conti.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

// un volume col titolo scritto male («The First Law 01», «Last Arugment Of
// Kings») la guida non lo riconosce, ma la scheda dice serie e numero: e'
// lui (`suoiNumeri`: serie col nome della guida → numeri che hai)
function mancaDallaGuida(cammino, tav, suoiNumeri) {
  const numeri = suoiNumeri.get(chiave(tav.saga)) || new Set();
  return cammino.tappe
    .filter((t) => volume(t.voce) && tav.ordine(t.voce) != null && (!t.libro || t.daCaricare) && !(!t.libro && numeri.has(tav.ordine(t.voce))))
    .map((t) => ({ titolo: t.voce.t, autore: t.voce.a || "", numero: tav.ordine(t.voce), serie: tav.saga, senzaFile: !!t.libro }));
}

export function dalleGuide(libri = [], { tavole = TAVOLE } = {}) {
  const saghe = perSaga(libri);
  const suoiNumeri = new Map();
  for (const b of libri) {
    if (!b || segnaposto(b) || !Number.isFinite(b.sagaOrder) || !testo(b.series)) continue;
    const k = chiave(b.series);
    if (!suoiNumeri.has(k)) suoiNumeri.set(k, new Set());
    suoiNumeri.get(k).add(b.sagaOrder);
  }
  const out = new Map();
  const metti = (k, tav, cammino) => {
    if (!out.has(k)) out.set(k, { guide: [], manca: [] });
    const o = out.get(k);
    if (o.guide.includes(tav.saga)) return;
    o.guide.push(tav.saga);
    o.manca.push(...mancaDallaGuida(cammino, tav, suoiNumeri));
  };
  // una tavola che non e' una guida intera (JoJo: solo i volumi che il nome
  // non dice) non sa cosa manca
  const intere = tavole.filter((t) => t.intera !== false);
  for (const c of camminiDi(libri, { tavole: intere, scaffale: libri })) {
    const tav = intere.find((t) => t.saga === c.saga);
    const k = tav && casaDellaGuida(c);
    if (k && saghe.has(k)) metti(k, tav, c);
  }
  // una guida che dice la sua raccolta sta in quella raccolta anche a zero volumi
  for (const tav of intere) {
    const k = tav.raccolta && chiave(tav.raccolta);
    if (k && saghe.has(k) && !out.get(k)?.guide.includes(tav.saga)) metti(k, tav, camminoDellaGuida(tav, libri));
  }
  return out;
}

// ---- 2. Hardcover ---------------------------------------------------------

export function leggiMemoria(st = globalThis.localStorage) {
  try {
    const m = JSON.parse(st?.getItem(KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch {
    return {};
  }
}
export function scriviMemoria(m, st = globalThis.localStorage) {
  try {
    st?.setItem(KEY, JSON.stringify(m || {}));
  } catch {
    /* memoria piena o negata: la lista resta quella dei numeri */
  }
}

// quel che si tiene di una serie: i soli volumi interi, poco per voce
export const daRicordare = (serie, ora = Date.now()) => ({
  quando: ora,
  nome: serie?.nome || null,
  volumi: (serie?.volumi || [])
    .filter((v) => !v.novella && Number.isInteger(v.numero) && v.numero > 0)
    .map((v) => ({ n: v.numero, t: v.titolo, a: v.autore || "", annunciato: !!v.annunciato })),
});

// una saga si chiede a Hardcover se ha almeno due schede o un volume numerato
// (un volume unico senza numero e' una raccolta: «The Complete Maus»)
const daGuardare = (g) => g.libri.length >= 2 || g.libri.some((b) => Number.isFinite(b.sagaOrder));

// I nomi con cui cercare la serie: la saga, poi la serie dei suoi libri se
// e' una sola e diversa («Belgariad & Malloreon» non e' un nome di serie)
export function nomiDaCercare(g) {
  const serie = [...new Set(g.libri.map((b) => testo(b.series)).filter(Boolean))];
  return [g.saga, ...(serie.length === 1 && chiave(serie[0]) !== chiave(g.saga) ? serie : [])];
}

export function daChiedere(libri = [], memoria = {}, { guide = dalleGuide(libri), ora = Date.now() } = {}) {
  const out = [];
  for (const [k, g] of perSaga(libri)) {
    if (guide.has(k) || !daGuardare(g)) continue;
    const m = memoria[k];
    if (!m || !(ora - (m.quando || 0) < SCADE_MS)) out.push({ k, saga: g.saga, nomi: nomiDaCercare(g) });
  }
  return out;
}

// UN'EDIZIONE NON SI CONTA COI NUMERI DI UN'ALTRA: cinque Deluxe di Sandman
// contro i settantacinque albi, i sei «Book» di Preacher contro due western
// omonimi. Se i tuoi volumi sono di un'edizione e quelli della serie no,
// Hardcover non dice niente di utile.
const EDIZIONE = /\b(deluxe|omnibus|absolute|compendium|collection|integrale?|book (one|two|three|four|five|six|\d+))\b/i;
const dEdizione = (titoli) => titoli.length > 0 && titoli.filter((t) => EDIZIONE.test(t)).length * 2 > titoli.length;

// UNA SAGA CHIESTA A HARDCOVER: i suoi nomi in fila, il primo che trova una
// serie con dei volumi. Anche il «non c'e'» si ricorda, per un mese: senza,
// si richiederebbe a ogni apertura.
export async function chiediSaga(voce, chiedi, ora = Date.now()) {
  for (const nome of voce.nomi) {
    const s = await serieHardcover(nome, chiedi);
    if (s?.volumi?.length) return daRicordare(s, ora);
  }
  return { quando: ora, nome: null, volumi: [] };
}

// tutte quelle da chiedere, una alla volta (Hardcover non vuole domande a
// raffica), scritte in memoria man mano: un giro interrotto riparte da dove era
export async function aggiornaDaHardcover(voci, chiedi, { memoria = leggiMemoria(), salva = scriviMemoria, vivo = () => true, passo = () => {}, aspetta = (ms) => new Promise((ok) => setTimeout(ok, ms)), ora = () => Date.now() } = {}) {
  let fatte = 0;
  for (const v of voci) {
    if (!vivo()) break;
    try {
      memoria = { ...memoria, [v.k]: await chiediSaga(v, chiedi, ora()) };
      salva(memoria);
    } catch (e) {
      // una chiave rifiutata ferma il giro; un intoppo di rete e' di quella saga
      if (e instanceof ChiaveRifiutata) throw e;
    }
    passo(++fatte, voci.length, memoria);
    if (fatte < voci.length) await aspetta(PASSO_MS);
  }
  return memoria;
}

function mancaDaHardcover(g, mem, tutti = []) {
  if (dEdizione(g.libri.map((b) => testo(b.title))) && !dEdizione((mem.volumi || []).map((v) => v.t))) return { noti: new Set(), manca: [], inArrivo: [] };
  const autori = new Set(g.libri.flatMap((b) => paroleDelNome(b.author)));
  // lo stesso autore, o un titolo che e' il nome della serie col numero
  // («Berserk, Vol. 42» di Studio Gaga, dopo Miura; non «Lady Monster»)
  const nome = piano(mem.nome || g.saga);
  const conNumero = (t) => t.startsWith(`${nome} `) && /^(vol|volume|tome|\d)/.test(t.slice(nome.length + 1));
  const suoAutore = (v) => !autori.size || !v.a || paroleDelNome(v.a).some((w) => autori.has(w)) || conNumero(piano(v.t));
  // il numero vale dove la saga ha una serie sola (in JoJo ogni parte riparte da 1)
  const serie = new Set(g.libri.map((b) => chiave(b.series)).filter(Boolean));
  // senza numero sulla scheda vale quello in fondo al titolo («Manacled 3»),
  // e il titolo che e' solo il nome della serie e' il primo («Manacled»)
  const numeroDi = (b) => {
    if (Number.isFinite(b.sagaOrder)) return b.sagaOrder;
    const t = piano(b.title);
    if (t === nome || t === piano(g.saga)) return 1;
    const m = / (\d{1,3})$/.exec(t);
    return m ? Number(m[1]) : null;
  };
  const numeri = serie.size <= 1 ? new Set(g.libri.filter((b) => !segnaposto(b)).map(numeroDi).filter(Number.isInteger)) : new Set();
  const titoli = g.libri.filter((b) => !segnaposto(b)).map((b) => piano(b.title)).filter((t) => t.length >= 4);
  // il titolo della serie dentro il tuo (il tuo ha spesso un sottotitolo in
  // piu'); al contrario no: «Ringworld» sta dentro «The Ringworld Engineers»
  // («Lies Weeping: A Chronicle of the Black Company…» e' il tuo «Lies
  // Weeping»: conta il titolo prima dei due punti)
  // (ma non quando prima dei due punti c'e' solo il nome della serie: «The
  // Girl from the Other Side: Siúil, a Rún, Vol. 9»)
  // (e prima della virgola o della parentesi: «The Hobbit, or There and
  // Back Again» e' il tuo «The Hobbit»)
  const nomiDellaSerie = [nome, piano(g.saga)];
  const principale = (t) => {
    const p = piano(String(t || "").split(/[:,(]/)[0]);
    return p.length >= 4 && !nomiDellaSerie.some((n) => n.startsWith(p)) ? p : piano(t);
  };
  // UN LIBRO CHE HAI IN UN'ALTRA RACCOLTA E' TUO lo stesso (il lettore, con
  // lo Hobbit sotto «Tolkienverse» e la serie «Middle Earth»: «perché mi dici
  // che i libri mancano?»), se e' dello stesso autore
  const altrove = (v) => {
    const suoi = paroleDelNome(v.a);
    if (!suoi.length) return [];
    return tutti.filter((b) => b && !segnaposto(b) && chiave(b.saga) !== chiave(g.saga) && paroleDelNome(b.author).some((w) => suoi.includes(w))).map((b) => piano(b.title));
  };
  const tuo = (v) => numeri.has(v.n) || (principale(v.t).length >= 4 && [...titoli, ...altrove(v)].some((t) => t.includes(principale(v.t))));
  const vol = (mem.volumi || []).filter(suoAutore);
  return {
    // i numeri che la serie conosce, tuoi o no: un buco nei tuoi numeri che
    // Hardcover conosce non e' un buco (Blood Rites senza numero e' il 6)
    noti: new Set(vol.map((v) => v.n)),
    manca: vol.filter((v) => !v.annunciato && !tuo(v)).map((v) => ({ titolo: v.t, autore: v.a, numero: v.n, serie: mem.nome || g.saga })),
    inArrivo: vol.filter((v) => v.annunciato && !tuo(v)).map((v) => ({ titolo: v.t, autore: v.a, numero: v.n, serie: mem.nome || g.saga })),
  };
}

// ---- 3. i buchi nei tuoi numeri ---------------------------------------------

export function buchi(g) {
  const serie = new Set(g.libri.map((b) => chiave(b.series)).filter(Boolean));
  if (serie.size > 1) return [];
  const n = [...new Set(g.libri.map((b) => b.sagaOrder).filter((x) => Number.isInteger(x) && x > 0))].sort((a, b) => a - b);
  if (n.length < 3) return [];
  const fuori = [];
  for (let i = 1; i < n[n.length - 1]; i++) if (!n.includes(i)) fuori.push(i);
  return fuori.length && fuori.length <= n.length / 2 ? fuori : [];
}

// ---- insieme ------------------------------------------------------------------

// Una riga per saga dello scaffale che ha qualcosa che manca o che aspetta:
// { saga, fonte: "guida"|"hardcover"|"numeri", guide, manca, inArrivo, buchi }
// «✓ CE L'HO» (il lettore, con la trilogia dell'Anello in un volume solo:
// nessuna fonte dice che quel volume contiene i tre): un volume segnato
// non manca piu'. Il segno e' lo scarto della lista di «Da prendere»
// (`scarta`, che viaggia), con l'id delle proposte: `giaTuoi` sono quegli id.
export const idDellaVoce = (saga, v) => (v.titolo ? idTitolo(v.titolo, v.autore) : idNumero(saga, "", v.numero));

export function cosaManca(libri = [], memoria = {}, { tavole = TAVOLE, guide = dalleGuide(libri, { tavole }), giaTuoi = new Set() } = {}) {
  const righe = [];
  const togli = (saga, voci) => voci.filter((v) => !giaTuoi.has(idDellaVoce(saga, v)));
  const segnati = (saga, voci) => voci.filter((v) => giaTuoi.has(idDellaVoce(saga, v))).map((v) => idDellaVoce(saga, v));
  for (const [k, g] of perSaga(libri)) {
    const dg = guide.get(k);
    if (dg) {
      if (dg.manca.length) righe.push({ tuoi: g.libri.length, saga: g.saga, fonte: "guida", guide: dg.guide, manca: togli(g.saga, dg.manca), inArrivo: [], buchi: [], segnati: segnati(g.saga, dg.manca) });
      continue;
    }
    const mem = daGuardare(g) ? memoria[k] : null;
    if (mem?.volumi?.length) {
      const { noti, manca: tutte, inArrivo } = mancaDaHardcover(g, mem, libri);
      // e i buchi nei tuoi numeri che Hardcover non conosce (Freesia: ne ha uno)
      const tuttiBuchi = buchi(g).filter((n) => !noti.has(n));
      const manca = togli(g.saga, tutte);
      const altri = tuttiBuchi.filter((n) => !giaTuoi.has(idNumero(g.saga, "", n)));
      const sono = [...segnati(g.saga, tutte), ...tuttiBuchi.filter((n) => giaTuoi.has(idNumero(g.saga, "", n))).map((n) => idNumero(g.saga, "", n))];
      if (manca.length || inArrivo.length || altri.length || sono.length) righe.push({ tuoi: g.libri.length, saga: g.saga, fonte: "hardcover", serieHC: mem.nome, manca, inArrivo, buchi: altri, segnati: sono });
      continue;
    }
    const tuttiBuchi = buchi(g);
    const b = tuttiBuchi.filter((n) => !giaTuoi.has(idNumero(g.saga, "", n)));
    const sono = tuttiBuchi.filter((n) => giaTuoi.has(idNumero(g.saga, "", n))).map((n) => idNumero(g.saga, "", n));
    if (b.length || sono.length) righe.push({ tuoi: g.libri.length, saga: g.saga, fonte: "numeri", manca: [], inArrivo: [], buchi: b, segnati: sono });
  }
  // dalla saga a cui manca di piu'; ma quella di cui hai un volume solo (One
  // Piece: il primo, e 115 dopo) sta in fondo, o coprirebbe le altre
  const quanti = (r) => r.manca.length + r.buchi.length;
  const assaggio = (r) => (r.tuoi <= 1 ? 1 : 0);
  return righe
    .sort((a, b) => assaggio(a) - assaggio(b) || quanti(b) - quanti(a) || a.saga.localeCompare(b.saga, "it"))
    .map(({ tuoi, ...r }) => r);
}
