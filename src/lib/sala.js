// LA SALA: la biblioteca in cui si cammina (chiesto dal lettore: «vedo la
// mia libreria e ci entro, con gli scaffali divisi per genere ed autore,
// prendo il mio libro, lo apro e inizio a leggerlo»).
//
// Qui sta la PIANTA, cioè tutto quel che si decide senza disegnare: in che
// reparto va un libro, su quale ripiano e a che punto, dove stanno gli
// scaffali nella stanza, dove non si passa. La scena (`sala3d.js`) la
// disegna e basta, così la regola si prova in Node.
//
// Le misure sono in metri. Un modulo si guarda da davanti: `x` va da
// sinistra a destra, `y` sale, `z` viene verso chi guarda. Nel mondo un
// modulo è girato di 0 o di mezzo giro (`giro`), mai altro: le file sono
// tutte parallele.
import { disponi, SOLI } from "./ripiani.js";
import { famigliaDi, SEP } from "../data/generi.js";
import { tipiDi, tipoDi } from "./library.js";
import { chiaveAutore, chiaveSaga, riconosci, capitoloDi, nucleoSerie } from "./sagaBooks.js";
import { del40k } from "./lexicanum.js";

export const SCAFFALE = {
  largo: 1,
  alto: 2.24,
  fondo: 0.34,
  base: 0.16,
  passo: 0.37,
  ripiani: 5,
  asse: 0.03,
  fianco: 0.03,
  // i libri stanno a filo del bordo, appena dentro
  rientro: 0.015,
};
export const UTILE = SCAFFALE.largo - 2 * SCAFFALE.fianco;

// la navata, larga: ci passano i leggii della sala di lettura, e da lei si
// vedono le volte
export const NAVATA = 5;
export const CORSIA = 1.9;
export const PASSO_FILA = CORSIA + 2 * SCAFFALE.fondo;
export const INGRESSO = 9;
export const OCCHI = 1.62;
// ACCOVACCIATI (chiesto dal lettore: «sui volumi più in basso è difficile
// leggerli, c'è modo di abbassarmi?»): gli occhi all'altezza del secondo
// ripiano dal basso, e lo sguardo che si stringe con la rotella
export const ACCOVACCIATO = 0.92;
export const VISTA = 62;
export const VISTA_STRETTA = 24;
export const RAGGIO = 0.28;
// fra un autore e il successivo: senza, due autori sembrano uno
export const STACCO = 0.03;

export const SENZA_GENERE = "Senza genere";
export const SENZA_AUTORE = "Senza autore";
export const LIBRI_SINGOLI = "Libri singoli";
// il manga è un tipo, non un genere (`library.js`): fumetti e manga hanno
// il loro reparto, come in una biblioteca vera, qualunque genere dicano
const REPARTO_DEL_TIPO = { fumetti: "Fumetti", manga: "Manga" };
// I TRE TIPI, OGNUNO NELLE SUE CORSIE (chiesto dal lettore: «dividere per
// libri, manga, fumetti, e lì le saghe più grandi con le loro serie, poi le
// altre serie e i singoli»). `saghe` è il nome dei reparti delle saghe
// piccole, lettera per lettera; `soli` quello dei volumi senza saga.
export const ZONE = [
  { id: "libri", nome: "Libri", saghe: "Saghe", soli: LIBRI_SINGOLI },
  { id: "fumetti", nome: "Fumetti", saghe: "Fumetti", soli: "Fumetti singoli" },
  { id: "manga", nome: "Manga", saghe: "Manga", soli: "Manga singoli" },
];
// i nomi dei sotto-ripiani senza nome, gli stessi della Libreria
export const VOLUMI_A_SE = "Volumi a sé";
export const FUORI_PERCORSO = "Fuori dal percorso";

const perNome = (a, b) => a.localeCompare(b, "it", { sensitivity: "base", numeric: true });
const tra = (v, a, b) => Math.min(b, Math.max(a, v));

// Un numero stabile da un testo (FNV-1a): la forma di un libro non deve
// cambiare da un'apertura all'altra, o lo scaffale si rimescola.
export function seme(testo) {
  let h = 2166136261;
  const s = String(testo ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const frazione = (testo) => seme(testo) / 4294967296;

const FORME = {
  libri: { alto: [0.19, 0.245], spesso: [0.024, 0.05] },
  fumetti: { alto: [0.255, 0.285], spesso: [0.014, 0.022] },
  manga: { alto: [0.175, 0.19], spesso: [0.014, 0.02] },
};
// la copertina è due per tre: il libro è profondo quanto è larga lei
const DUE_TERZI = 0.66;

// cuoi e tele: scuri, perché le lettere d'oro si leggano sopra
export const CUOI = [
  "#5a1f1f", "#6b2a1a", "#3d2a1c", "#22382c", "#1f2f45", "#3a2348",
  "#2b2b30", "#4a3a1e", "#16363a", "#4d1f33", "#2f3d1f", "#283055",
];

// I volumi di una saga hanno lo stesso dorso e la stessa altezza, come una
// collana vera; lo spessore resta di ciascuno.
export function misureDelLibro(libro, tipo = "libri") {
  const f = FORME[tipo] || FORME.libri;
  const collana = String(libro?.saga || libro?.series || "").trim().toLowerCase();
  const casa = collana ? `saga:${collana}` : `libro:${libro?.id}`;
  const alto = f.alto[0] + (f.alto[1] - f.alto[0]) * frazione(`${casa}|alto`);
  const spesso = f.spesso[0] + (f.spesso[1] - f.spesso[0]) * frazione(`${libro?.id}|spesso`);
  return {
    alto,
    spesso,
    fondo: alto * DUE_TERZI,
    colore: CUOI[seme(`${casa}|cuoio`) % CUOI.length],
  };
}

// GENERE, POI AUTORE. Dentro un autore l'ordine è quello di lettura dello
// scaffale (`disponi` «per autore»: saga, numero); chi là finisce fra i
// «Volumi soli» qui ha comunque il suo nome sul ripiano. E UN VOLUME SENZA
// AUTORE STA CON LA SUA SAGA (visto nella sala del lettore: centinaia di
// fumetti sotto un'unica targa «Senza autore», in ordine di titolo): la
// targa dice la saga, i volumi stanno in ordine di lettura.
const perLettura = (a, b) => (a.sagaOrder ?? Infinity) - (b.sagaOrder ?? Infinity) || perNome(String(a.title || ""), String(b.title || ""));
function autoriDi(libri) {
  const per = new Map();
  const metti = (chiave, nome, b) => {
    if (!per.has(chiave)) per.set(chiave, { nome, libri: [], tipo: !chiave ? "senza" : chiave.startsWith("saga:") ? "saga" : "autore" });
    per.get(chiave).libri.push(b);
  };
  const orfani = new Set();
  for (const r of disponi(libri, null, "autore")) {
    for (const b of r.libri) {
      const k = chiaveAutore(b.author);
      const saga = String(b.saga || "").trim();
      if (!k && saga) {
        metti(`saga:${saga.toLowerCase()}`, saga, b);
        orfani.add(`saga:${saga.toLowerCase()}`);
      } else if (r.tipo === "soli" || !k) metti(k || "", k ? String(b.author).trim() : SENZA_AUTORE, b);
      else metti(k, r.nome, b);
    }
  }
  for (const k of orfani) per.get(k).libri.sort(perLettura);
  const senza = per.get("");
  per.delete("");
  if (senza) senza.libri.sort((a, b) => perNome(String(a.title || ""), String(b.title || "")));
  const out = [...per.values()].sort((a, b) => perNome(a.nome, b.nome));
  if (senza) out.push(senza);
  return out;
}

// LE SAGHE, ognuna con la sua targa e i volumi in ordine di lettura; in
// ordine di nome senza l'articolo («The Black Company» sta alla B)
function sagheDi(libri) {
  const per = new Map();
  for (const b of libri) {
    const saga = String(b.saga || "").trim();
    const k = saga.toLowerCase();
    if (!per.has(k)) per.set(k, { nome: saga, libri: [], tipo: "saga" });
    per.get(k).libri.push(b);
  }
  for (const g of per.values()) g.libri.sort(perLettura);
  return [...per.values()].sort((a, b) => perNome(chiaveSaga(a.nome), chiaveSaga(b.nome)) || perNome(a.nome, b.nome));
}

// LE TRE DISPOSIZIONI (chiesto dal lettore: «scegli se vedere gli scaffali
// ordinati per autore, saghe e libri singoli, o per genere»).
export const MODI = [
  { id: "genere", nome: "Per genere" },
  { id: "autore", nome: "Per autore" },
  { id: "saga", nome: "Per saga" },
];
const MEMORIA_MODO = "bc_sala_vista";
// la prima volta si parte da come il lettore guarda la Libreria («Saga e
// autore» e «Saga» sono collezioni, «Autore» è per autore); poi vince la
// scelta fatta nella sala, che si ricorda sul dispositivo
export function modoDellaSala(st = globalThis.localStorage) {
  try {
    const scelto = st?.getItem(MEMORIA_MODO);
    if (MODI.some((m) => m.id === scelto)) return scelto;
    const gruppo = JSON.parse(st?.getItem("bc_vista") || "{}")?.group;
    if (gruppo === "saga" || gruppo === "shelf") return "saga";
    if (gruppo === "autore") return "autore";
  } catch {
    /* memoria illeggibile: la disposizione di sempre */
  }
  return "genere";
}
export function ricordaModo(modo, st = globalThis.localStorage) {
  try {
    if (MODI.some((m) => m.id === modo)) st?.setItem(MEMORIA_MODO, modo);
  } catch {
    /* non si ricorda: la prossima volta si riparte dalla Libreria */
  }
}

// LETTERA PER LETTERA, COME IN UNA BIBLIOTECA VERA: «Autori A–C», «Saghe D».
// Una lettera non si spezza fra due reparti, e le lettere con pochi libri
// stanno insieme finché non riempiono mezzo scaffale (`SOGLIA_LETTERE`):
// un reparto per la Q da tre libri sarebbe un modulo quasi vuoto.
export const SOGLIA_LETTERE = 60;
export const letteraDi = (s) => {
  const c = String(s || "").trim().normalize("NFD").charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
};
export function inLettere(gruppi = [], prefisso = "", chiave = (g) => g.nome) {
  const fuori = [];
  let corrente = null;
  for (const g of gruppi) {
    const l = letteraDi(chiave(g));
    if (corrente && corrente.ultima !== l && corrente.quanti >= SOGLIA_LETTERE) {
      fuori.push(corrente);
      corrente = null;
    }
    if (!corrente) corrente = { prima: l, ultima: l, gruppi: [], quanti: 0 };
    corrente.ultima = l;
    corrente.gruppi.push(g);
    corrente.quanti += g.libri.length;
  }
  if (corrente) fuori.push(corrente);
  return fuori.map((c) => ({ nome: `${prefisso} ${c.prima === c.ultima ? c.prima : `${c.prima}–${c.ultima}`}`, gruppi: c.gruppi }));
}

// LE GRANDI SAGHE HANNO UNO SCAFFALE LORO (chiesto dal lettore: «uno
// scaffale dedicato per le saghe più grandi, tipo Cosmoverso, Warhammer,
// Malazan, o i manga come One Piece, Kingdom»): nella disposizione per saga,
// da `SAGA_GRANDE` volumi in su, un reparto col nome della saga, PRIMA delle
// altre saghe del suo tipo. Dentro, i sotto-ripiani della Libreria.
export const SAGA_GRANDE = 15;

// COME LA LIBRERIA (il lettore, davanti a Hellboy: «non ti basi su come sono
// costruite nella libreria»): le saghe sono i ripiani di `disponi` «per
// saga», con gli stessi cicli e gli stessi capitoli della guida (`parteDi`
// dal riconoscimento, come in Libreria), nello stesso ordine e con gli
// stessi nomi. Una targa per sotto-ripiano; `serie` è il ciclo, per l'indice.
const parteDi = (b) => capitoloDi(riconosci({ title: b.title, author: b.author, saga: b.saga }));
function targheDelRipiano(r) {
  if (!r.cicli) return [{ nome: r.nome, serie: r.nome, libri: r.libri }];
  const out = [];
  for (const c of r.cicli) {
    const ciclo = c.nome ?? VOLUMI_A_SE;
    if (c.parti) for (const p of c.parti) out.push({ nome: p.nome ?? FUORI_PERCORSO, serie: ciclo, libri: p.libri });
    else out.push({ nome: ciclo, serie: ciclo, libri: c.libri });
  }
  return out;
}
function perSaga(libri, zona, alfabetica = false) {
  // l'ordine d'arrivo decide i pari, come l'ordinamento in Libreria: qui è il titolo
  const inFila = [...libri].sort((a, b) => perNome(String(a.title || ""), String(b.title || "")));
  const ripiani = disponi(inFila, null, "saga", null, parteDi);
  const saghe = ripiani.filter((r) => r.id !== SOLI).sort((a, b) => perNome(chiaveSaga(a.nome), chiaveSaga(b.nome)) || perNome(a.nome, b.nome));
  const grandi = saghe.filter((r) => r.libri.length >= SAGA_GRANDE);
  const piccole = saghe.filter((r) => r.libri.length < SAGA_GRANDE).map((r) => ({ nome: r.nome, libri: r.libri }));
  const soli = ripiani.find((r) => r.id === SOLI)?.libri || [];
  if (alfabetica) return [...inOrdineAlfabetico(saghe), ...(soli.length ? [{ nome: zona.soli, gruppi: autoriDi(soli) }] : [])];
  return [
    ...grandi.map((r) => ({ nome: r.nome, grande: true, gruppi: targheDelRipiano(r) })),
    ...inLettere(piccole, zona.saghe, (g) => chiaveSaga(g.nome)),
    ...(soli.length ? [{ nome: zona.soli, gruppi: autoriDi(soli) }] : []),
  ];
}

// TUTTA LA STANZA IN ORDINE ALFABETICO (il lettore, nella stanza dei Manga:
// «perché a sinistra metti i titoli e a destra solo le lettere? vorrei tutti
// i titoli delle serie dove trovarli, oppure solo un'indicazione
// alfabetica»): le serie lunghe prima e le corte dopo erano due file
// dalla A alla Z, e un'insegna di lettere non poteva dire dove cercare. Qui
// una fila sola: la serie lunga ha il suo reparto al suo posto
// nell'alfabeto, le corte fra una lunga e l'altra stanno insieme (al più
// `SOGLIA_LETTERE` volumi), col nome della prima e dell'ultima; le insegne
// dicono i cartelli delle corsie (`cartelliDelleCorsie`).
function inOrdineAlfabetico(saghe) {
  const fuori = [];
  let corte = [];
  const chiudi = () => {
    if (!corte.length) return;
    const nome = corte.length === 1 ? corte[0].nome : `${corte[0].nome} – ${corte.at(-1).nome}`;
    fuori.push({ nome, gruppi: corte.map((r) => ({ nome: r.nome, libri: r.libri })) });
    corte = [];
  };
  for (const r of saghe) {
    if (r.libri.length >= SAGA_GRANDE) {
      chiudi();
      fuori.push({ nome: r.nome, grande: true, gruppi: targheDelRipiano(r) });
      continue;
    }
    if (corte.length && corte.reduce((n, x) => n + x.libri.length, 0) + r.libri.length > SOGLIA_LETTERE) chiudi();
    corte.push(r);
  }
  chiudi();
  return fuori;
}

// I CARTELLI DELLE CORSIE COME IN UN NEGOZIO (il lettore, davanti a «2 – O»
// e «O – V»: «che vuol dire? come lo gestirebbe un negozio? lo voglio
// così»). Come le parole guida di un dizionario: i titoli che cominciano
// con un numero stanno prima della A, sotto «0–9»; dove una lettera e'
// divisa fra due corsie, i due cartelli usano le lettere che bastano a
// distinguerle («A – On» e «Oy – V»); una serie che scavalca due corsie
// le chiude e le apre col suo nome («A – One Piece», «One Piece – V»).
// `corsie`: in ordine, il nome della prima e dell'ultima serie di ognuna.
const chiaveDelCartello = (nome) =>
  String(chiaveSaga(String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")) || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
const NUMERI = "0–9";
const capo = (s) => s.charAt(0) + s.slice(1).toLowerCase();
export function cartelliDelleCorsie(corsie = []) {
  const chiavi = corsie.map((c) => ({ da: chiaveDelCartello(c.prima), a: chiaveDelCartello(c.ultima) }));
  // per ogni corsia il capo e la coda del cartello, prima a una lettera
  const capi = chiavi.map((k) => capo(k.da.slice(0, 1)));
  const code = chiavi.map((k) => capo(k.a.slice(0, 1)));
  for (let i = 0; i + 1 < corsie.length; i++) {
    const fine = chiavi[i].a;
    const inizio = chiavi[i + 1].da;
    if (fine === inizio) {
      code[i] = String(corsie[i].ultima).trim();
      capi[i + 1] = String(corsie[i + 1].prima).trim();
      continue;
    }
    let k = 0;
    while (k < fine.length && k < inizio.length && fine[k] === inizio[k]) k++;
    code[i] = capo(fine.slice(0, k + 1));
    capi[i + 1] = capo(inizio.slice(0, k + 1));
  }
  return corsie.map((_, i) => {
    const numeroDa = /^\d/.test(chiavi[i].da);
    const numeroA = /^\d/.test(chiavi[i].a);
    if (numeroDa && numeroA) return NUMERI;
    const da = numeroDa ? "A" : capi[i];
    const tratto = da === code[i] ? da : `${da} – ${code[i]}`;
    return numeroDa ? `${NUMERI} · ${tratto}` : tratto;
  });
}

// un reparto coi suoi volumi misurati, pronto per i ripiani
function misurato(r, tipi) {
  return {
    nome: r.nome,
    tipo: r.tipo,
    grande: !!r.grande,
    conSotto: !!r.conSotto,
    parti: !!r.parti,
    quanti: r.gruppi.reduce((n, g) => n + g.libri.length, 0),
    gruppi: r.gruppi.map((g) => ({ nome: g.nome, serie: g.serie ?? g.nome, autore: g.tipo === "autore", libri: g.libri.map((b) => ({ libro: b, ...misureDelLibro(b, tipoDi(b, tipi)) })) })),
  };
}

// LA STANZA DI WARHAMMER (chiesta dal lettore, davanti all'Eresia di Horus
// divisa in parti: «una zona dedicata solo a Warhammer, una sua stanza che
// quando entri hai solo Warhammer, con tanto di tema»; e poi: «metà stanza
// il 40K e metà la parte fantasy»). Si entra da una porta della sala grande
// (`porte`), e i suoi libri nella sala grande non ci sono piu'. Dentro, PER
// SERIE (scelto dal lettore): ogni serie un reparto con la sua targa grande
// («THE HORUS HERESY»), le sue parti o i suoi cicli sulle targhette, i
// romanzi a sé in fondo; il 40K a sinistra, il Fantasy a destra.
// LE STANZE: la rotonda d'ingresso (`biblioteca`) e le quattro sale delle
// sue porte (il lettore: «una grossa sala circolare dove entrare, e poi 4
// porte per Warhammer, Manga, Libri, Fumetti»)
export const STANZA = { biblioteca: "biblioteca", libri: "libri", fumetti: "fumetti", warhammer: "warhammer", manga: "manga" };
export const LATI_WARHAMMER = [
  { id: "40k", nome: "Warhammer 40K", corto: "40K", dove: "a sinistra" },
  { id: "fantasy", nome: "Warhammer Fantasy", corto: "Fantasy", dove: "a destra" },
];
export const ROMANZI_A_SE = "Romanzi a sé";
// il Fantasy si dice per nome (saga, serie o titolo), prima del 40K: il
// riconoscimento del 40K prende ogni «Warhammer» e la «Black Library»
const FANTASY = /\b(?:warhammer fantasy|fantasy battles?|age of sigmar|old world|gotrek|time of legends|end times|malus darkblade|warhammer chronicles|vampire wars|ulrika|thanquol|mordheim|blood bowl)\b/i;
export function latoWarhammer(b) {
  if (!b) return null;
  if (FANTASY.test([b.saga, b.series, b.title].filter(Boolean).join(" · "))) return "fantasy";
  return del40k(b) ? "40k" : null;
}

// PER SERIE: le saghe come in Libreria (`disponi` col riconoscimento), e
// di ognuna le serie (i cicli) come reparti, con le parti per targhette; i
// volumi senza serie e i libri soli vanno coi romanzi a sé
function perSerie(libri) {
  const inFila = [...libri].sort((a, b) => perNome(String(a.title || ""), String(b.title || "")));
  const ripiani = disponi(inFila, null, "saga", null, parteDi);
  const saghe = ripiani.filter((r) => r.id !== SOLI).sort((a, b) => perNome(chiaveSaga(a.nome), chiaveSaga(b.nome)) || perNome(a.nome, b.nome));
  const soli = [...(ripiani.find((r) => r.id === SOLI)?.libri || [])];
  const reparti = [];
  for (const r of saghe) {
    if (!r.cicli) {
      reparti.push({ nome: r.nome, gruppi: [{ nome: r.nome, serie: r.nome, libri: r.libri }] });
      continue;
    }
    for (const c of r.cicli) {
      if (c.nome == null) {
        soli.push(...(c.parti ? c.parti.flatMap((x) => x.libri) : c.libri));
        continue;
      }
      reparti.push(
        c.parti
          ? { nome: c.nome, parti: true, gruppi: c.parti.map((x) => ({ nome: x.nome ?? FUORI_PERCORSO, serie: c.nome, libri: x.libri })) }
          : { nome: c.nome, gruppi: [{ nome: c.nome, serie: c.nome, libri: c.libri }] }
      );
    }
  }
  if (soli.length) reparti.push({ nome: ROMANZI_A_SE, gruppi: autoriDi(soli) });
  return reparti;
}

export function repartiWarhammer(libri = []) {
  const tipi = tipiDi(libri);
  return LATI_WARHAMMER.flatMap((lato) => perSerie(libri.filter((b) => latoWarhammer(b) === lato.id)).map((r) => misurato({ ...r, tipo: lato.id }, tipi))).filter((r) => r.gruppi.length);
}

export function repartiDi(libri = [], modo = "genere", { alfabetica = false } = {}) {
  const tipi = tipiDi(libri);
  const conMisure = (r) => misurato(r, tipi);
  if (modo === "autore" || modo === "saga") {
    const perTipo = { libri: [], fumetti: [], manga: [] };
    for (const b of libri) perTipo[tipoDi(b, tipi)].push(b);
    const reparti = [];
    for (const zona of ZONE) {
      const suoi = perTipo[zona.id];
      if (!suoi.length) continue;
      const dellaZona = [];
      if (modo === "saga") dellaZona.push(...perSaga(suoi, zona, alfabetica));
      else if (zona.id === "libri") {
        const gruppi = autoriDi(suoi);
        dellaZona.push(...inLettere(gruppi.filter((g) => g.tipo === "autore"), "Autori"));
        const senza = gruppi.filter((g) => g.tipo !== "autore");
        if (senza.length) dellaZona.push({ nome: SENZA_AUTORE, gruppi: senza });
      } else dellaZona.push({ nome: zona.nome, gruppi: autoriDi(suoi) });
      reparti.push(...dellaZona.map((r) => ({ ...r, tipo: zona.id })));
    }
    return reparti.filter((r) => r.gruppi.length).map(conMisure);
  }
  const per = new Map();
  for (const b of libri) {
    const tipo = tipoDi(b, tipi);
    const nome = REPARTO_DEL_TIPO[tipo] || famigliaDi(b.genre) || SENZA_GENERE;
    const k = nome.toLowerCase();
    if (!per.has(k)) per.set(k, { nome, tipo, libri: [] });
    per.get(k).libri.push(b);
  }
  // PRIMA I LIBRI, POI FUMETTI E MANGA (il lettore, entrato: «vedo solo
  // manga e fumetti, io ho anche tanti libri»: i suoi romanzi, quasi tutti
  // senza genere, stavano in fondo alla sala dietro centinaia di albi):
  // i generi in ordine alfabetico, chi non ha genere subito dopo
  const peso = (r) => (r.nome === REPARTO_DEL_TIPO.manga ? 3 : r.nome === REPARTO_DEL_TIPO.fumetti ? 2 : r.nome === SENZA_GENERE ? 1 : 0);
  return [...per.values()]
    .sort((a, b) => peso(a) - peso(b) || perNome(a.nome, b.nome))
    .map((r) => conMisure({ nome: r.nome, tipo: r.tipo, ...perSottogenere(r) }));
}

// I SOTTOGENERI (chiesto dal lettore: «catalogati non solo come genere ma
// anche con sottogeneri, cosi' che sia piu' dettagliata la catalogazione»):
// dentro una famiglia una targa per sottogenere («Grimdark», «Epico»), in
// ordine di nome, e i volumi in ordine d'autore con le saghe in fila; chi il
// sottogenere non ce l'ha chiude. Senza nessun sottogenere, come prima: una
// targa per autore.
export const SENZA_SOTTOGENERE = "Senza sottogenere";
const sottoDi = (b) => {
  const g = String(b.genre || "");
  const i = g.indexOf(SEP.trim());
  return i < 0 ? "" : g.slice(i + 1).trim();
};
function perSottogenere(r) {
  if (REPARTO_DEL_TIPO[r.tipo] || !r.libri.some((b) => sottoDi(b))) return { gruppi: autoriDi(r.libri) };
  const per = new Map();
  for (const b of r.libri) {
    const k = sottoDi(b);
    if (!per.has(k)) per.set(k, []);
    per.get(k).push(b);
  }
  const nomi = [...per.keys()].filter(Boolean).sort(perNome);
  if (per.has("")) nomi.push("");
  return { conSotto: true, gruppi: nomi.map((k) => ({ nome: k || SENZA_SOTTOGENERE, libri: autoriDi(per.get(k)).flatMap((g) => g.libri) })) };
}

// SUI RIPIANI. Un reparto comincia dal primo ripiano libero, anche a meta'
// di uno scaffale (chiesto dal lettore, davanti a Malazan su due ripiani di
// cinque: «nello stesso scaffale possiamo metterci piu' saghe sui ripiani per
// non lasciarle completamente vuote»): mai sullo stesso ripiano di un altro
// reparto, e un tipo nuovo comincia uno scaffale suo (e' un altro piano).
// Il cartiglio in cima dice i reparti dello scaffale (`reparti`, dall'alto),
// e una saga che cresce spinge avanti quelle dopo. Un gruppo (un autore, una
// saga) non comincia in fondo a un ripiano dove non entrerebbe nemmeno il suo
// primo libro, e la sua targa si ripete a ogni ripiano su cui prosegue. Sul
// libro resta il suo autore vero, che l'etichetta dice quando lo punti: in
// una saga la targa dice la saga.
export const nomeDelloScaffale = (reparti = []) => reparti.map((r) => r.nome).join(" · ") || null;
// quanti ripiani vuole un reparto, messo come lo mette `riempi`
export function ripianiServono(reparto) {
  let righe = 1;
  let x = 0;
  for (const gruppo of reparto.gruppi) {
    if (x > 0) x += STACCO;
    for (const v of gruppo.libri) {
      if (x + v.spesso > UTILE + 1e-9) {
        righe += 1;
        x = 0;
      }
      x += v.spesso;
    }
  }
  return righe;
}

export function riempi(reparti = []) {
  const moduli = [];
  let modulo = null;
  let ripiano = 0;
  let x = 0;
  const nuovoModulo = (tipo) => {
    modulo = { tipo, reparti: [], libri: [], targhe: [] };
    moduli.push(modulo);
    ripiano = 0;
    x = 0;
  };
  // il reparto che sta riempiendo questo scaffale: chi prosegue da quello
  // prima e' un seguito
  const entra = (reparto, n, seguito) => modulo.reparti.push({ nome: reparto.nome, n, ripiano, seguito });
  reparti.forEach((reparto, n) => {
    // UN REPARTO CHE STA IN UNO SCAFFALE NON SI SPEZZA FRA DUE (il lettore:
    // «fai stare le stesse sullo stesso scaffale»): se nei ripiani rimasti
    // non entra tutto, comincia da uno scaffale nuovo
    const restano = modulo ? SCAFFALE.ripiani - ripiano - 1 : 0;
    const servono = ripianiServono(reparto);
    if (!modulo || modulo.tipo !== reparto.tipo || restano < 1 || (servono > restano && servono <= SCAFFALE.ripiani)) nuovoModulo(reparto.tipo);
    else if (modulo.libri.length) {
      ripiano += 1;
      x = 0;
    }
    entra(reparto, n, false);
    const aCapo = () => {
      ripiano += 1;
      x = 0;
      if (ripiano >= SCAFFALE.ripiani) {
        nuovoModulo(reparto.tipo);
        entra(reparto, n, true);
      }
    };
    for (const gruppo of reparto.gruppi) {
      if (x > 0) x += STACCO;
      let targa = null;
      for (const v of gruppo.libri) {
        if (x + v.spesso > UTILE + 1e-9) {
          aCapo();
          targa = null;
        }
        if (!targa) {
          targa = { ripiano, x, largo: 0, nome: gruppo.nome, serie: gruppo.serie ?? gruppo.nome, autore: !!gruppo.autore, n };
          modulo.targhe.push(targa);
        }
        modulo.libri.push({
          id: v.libro.id,
          titolo: String(v.libro.title || "").trim(),
          autore: String(v.libro.author || "").trim(),
          gruppo: gruppo.nome,
          reparto: reparto.nome,
          ripiano,
          x,
          alto: v.alto,
          spesso: v.spesso,
          fondo: v.fondo,
          colore: v.colore,
        });
        x += v.spesso;
        targa.largo = x - targa.x;
      }
    }
  });
  for (const m of moduli) m.reparto = nomeDelloScaffale(m.reparti);
  return moduli;
}

// I DECORI DEI MURI (il lettore, con le foto della stanza di Warhammer:
// «vedi da te che le immagini si sovrappongono, non va bene»: l'aquila sul
// muro di fondo copriva la finestra, le vetrate alte toccavano gli
// stendardi, uno stendardo la cornice della porta). Dove sta ogni cosa sui
// due muri di testa lo decide la pianta, una volta sola, e la scena li mette
// li': nessuno tocca un altro (`MARGINE_DECORI`), e quel che sta in alto si
// mette sopra quel che ha sotto, o non si mette se non entra sotto la volta.
// Muri: «ingresso» (z1, guardato verso +z) e «fondo» (z0); `x` e `y` sono il
// centro, `w` e `h` la misura.
export const MARGINE_DECORI = 0.12;
export const decoriSovrapposti = (decori = []) => {
  const coppie = [];
  decori.forEach((a, i) =>
    decori.slice(i + 1).forEach((b) => {
      if (a.muro === b.muro && Math.abs(a.x - b.x) < (a.w + b.w) / 2 + MARGINE_DECORI - 1e-9 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + MARGINE_DECORI - 1e-9) coppie.push([a, b]);
    })
  );
  return coppie;
};
// QUEL CHE STA CONTRO I MURI dei decori: gli scaffali dell'ultima fila col
// dorso sul muro di fondo (preso dagli scatti: uno stendardo in fondo finiva
// dentro uno scaffale)
function ingombriDeiMuri({ moduli, confini }) {
  const out = [];
  // (l'ultima fila guarda la sala: il suo dorso e' il suo `z`)
  for (const m of moduli) {
    if (Math.abs(m.z - confini.z0) < 0.05) out.push({ muro: "fondo", cosa: "scaffale", x: m.x + SCAFFALE.largo / 2, w: SCAFFALE.largo, y: (m.y || 0) + SCAFFALE.alto / 2, h: SCAFFALE.alto });
    // e i fianchi delle file contro i muri di lato (lungo il muro: lo z, da
    // una parte e dall'altra della fila)
    const [xa, xb] = m.giro ? [m.x - SCAFFALE.largo, m.x] : [m.x, m.x + SCAFFALE.largo];
    const muro = xa <= confini.x0 + 0.05 ? "sinistra" : xb >= confini.x1 - 0.05 ? "destra" : null;
    if (muro) out.push({ muro, cosa: "scaffale", x: m.z, w: 2 * SCAFFALE.fondo, y: (m.y || 0) + SCAFFALE.alto / 2, h: SCAFFALE.alto });
  }
  return out;
}

// I QUADRI DELLA STANZA DI WARHAMMER (il lettore, con otto immagini scelte:
// «io tappezzerei le pareti»): sui muri di lato, dove `x` e' la coordinata
// lungo il muro (lo z del mondo), tre grandi per lato lungo la sala di
// lettura e uno per corsia; in fondo sopra gli scaffali, all'ingresso sopra
// la porta e di fronte. `w`×`h` e' il posto: il quadro prende la forma
// dell'immagine dentro di lui.
export const QUADRO_GRANDE = { w: 2.4, h: 1.6 };
export const QUADRO_CORSIA = { w: CORSIA - 0.3, h: 1.6 };
export const QUADRO_MURO = { w: 1.2, h: 1.2 };
// due file, quella bassa per prima: i quadri scelti vanno prima li'
export const FILE_DEI_QUADRI = [2.4, 4.2];
// GLI SHOJI DELLA STANZA DEI MANGA sono uno zoccolo sotto i quadri, con la
// sua trave (il lettore, con la foto: «perché mi tagli a metà le
// immagini?»: alti quanto una porta, la trave passava davanti alla fila
// bassa dei quadri e li tagliava)
export const ALTO_SHOJI = 1.45;
// IL CAMINO della sala dei Libri, contro il muro di fondo: `fondo` e' quanto
// sporge (il focolare non si attraversa)
export const CAMINO = { largo: 2.0, alto: 2.1, fondo: 0.6 };
// LA BOISERIE della sala dei Libri: i pannelli di legno lungo i muri, sotto i quadri
export const ALTO_BOISERIE = 1.45;
export const TRAVE_SHOJI = 0.12;
function quadriDiLato({ file, confini }) {
  const out = [];
  const fila0 = file[0] + SCAFFALE.fondo + MARGINE_DECORI;
  const spazio = confini.z1 - MARGINE_DECORI - fila0;
  const passo = QUADRO_GRANDE.w + 0.4;
  const n = Math.max(0, Math.floor((spazio + 0.4) / passo));
  for (const y of FILE_DEI_QUADRI) {
    for (const lato of [-1, 1]) {
      const muro = lato < 0 ? "sinistra" : "destra";
      // i grandi, lungo la sala di lettura, a partire da chi entra
      for (let i = 0; i < n; i++) out.push({ muro, cosa: "poster", lato, x: confini.z1 - MARGINE_DECORI - QUADRO_GRANDE.w / 2 - (i * (spazio - QUADRO_GRANDE.w)) / Math.max(1, n - 1), y, ...QUADRO_GRANDE });
      // uno per corsia, sopra la mensola delle candele
      for (let j = 0; j + 1 < file.length; j++) out.push({ muro, cosa: "poster", lato, x: (file[j] + file[j + 1]) / 2, y, ...QUADRO_CORSIA });
    }
  }
  return out;
}

function decoriDeiMuri({ stanza, porte, soffitto, ingombri = [], file = [], confini = null }) {
  const out = [];
  // un decoro che toccherebbe uno scaffale sale sopra di lui
  const tocca = (d) => decoriSovrapposti([...ingombri, d]).some(([, b]) => b === d);
  const metti = (d) => (tocca(d) ? sopra(d, d.y) : out.push(d));
  // sopra quel che ha sotto: almeno alla quota che preferisce, e dentro la volta
  const sopra = (d, preferita = 0) => {
    const sotto = [...ingombri, ...out].filter((o) => o.muro === d.muro && Math.abs(o.x - d.x) < (o.w + d.w) / 2 + MARGINE_DECORI);
    const base = Math.max(0, ...sotto.map((o) => o.y + o.h / 2)) + MARGINE_DECORI;
    const y = Math.max(base + d.h / 2, preferita);
    if (y + d.h / 2 <= soffitto - 0.3) out.push({ ...d, y });
  };
  for (const x of porte) metti({ muro: "ingresso", cosa: "porta", x: x.x, y: 1.33, w: x.largo + 0.3, h: 2.66, verso: x.verso });
  // sopra la porta il nome della stanza dove porta, come nella rotonda: la
  // porta non lo scrive piu' sulla soglia (il lettore: «la scritta la terrei
  // solo sopra»)
  for (const x of porte) metti({ muro: "ingresso", cosa: "insegna", nome: NOMI_DELLE_STANZE[x.verso], x: x.x, y: 3.1, w: 1.5, h: 0.5 });
  // nella fumetteria al posto degli stendardi le scritte dei fumetti
  // («BAM!», «POW!»: `boom`, il numero sceglie la parola), come sui muri dei
  // locali nerd che il lettore ha mandato
  const fu = stanza === STANZA.fumetti;
  let botti = 0;
  for (const lato of [-1, 1]) metti(fu ? { muro: "ingresso", cosa: "boom", n: botti++, lato, x: lato * 1.3, y: 2.2, w: 0.9, h: 0.75 } : { muro: "ingresso", cosa: "stendardo", lato, x: lato * 1.34, y: 2.15, w: 0.8, h: 2 });
  // i quadri delle stanze a tema: in fondo sopra gli scaffali, all'ingresso
  // sopra la porta e di fronte, e lungo i muri di lato
  const quadri = () => {
    for (const lato of [-1, 1]) sopra({ muro: "fondo", cosa: "poster", lato, x: lato * 3.75, ...QUADRO_MURO });
    for (const lato of [-1, 1]) sopra({ muro: "ingresso", cosa: "poster", lato, x: lato * 2.7, ...QUADRO_MURO }, 3.6);
    out.unshift(...quadriDiLato({ file, confini }));
  };
  if (stanza === STANZA.warhammer) {
    // IL DIVISORIO (scelto dal lettore: «due temi e un divisorio»): un
    // pilastro in mezzo al muro di fondo, l'insegna di ogni meta' ai suoi
    // lati e sopra l'emblema scelto dal lettore per quella meta'
    metti({ muro: "fondo", cosa: "divisorio", x: 0, y: 1.7, w: 0.5, h: 3.4 });
    // vicino al divisorio: piu' in la' le insegne delle corsie, appese
    // davanti al muro, le coprivano a chi si avvicina
    for (const lato of [-1, 1]) metti({ muro: "fondo", cosa: "insegna", lato, x: lato * 1.1, y: 1.9, w: 1.36, h: 0.4 });
    for (const lato of [-1, 1]) metti({ muro: "fondo", cosa: "stendardo", lato, x: lato * 2.75, y: 2.35, w: 0.5, h: 1.24 });
    for (const lato of [-1, 1]) sopra({ muro: "fondo", cosa: "emblema", lato, x: lato * 1.1, w: 1.3, h: 1.3 });
    quadri();
  } else {
    // in fondo alla navata: nella sala dei Libri il camino del vecchio mago,
    // nella fumetteria l'insegna al neon, se no la finestra sulla notte
    // (nella stanza dei Manga tonda, di carta, con la luna)
    if (stanza === STANZA.libri) metti({ muro: "fondo", cosa: "camino", x: 0, y: CAMINO.alto / 2, w: CAMINO.largo, h: CAMINO.alto });
    else if (stanza === STANZA.fumetti) metti({ muro: "fondo", cosa: "neon", x: 0, y: 2.0, w: 1.8, h: 0.6 });
    else metti({ muro: "fondo", cosa: "finestra", x: 0, y: 1.95, w: 1.7, h: 2.5 });
    for (const lato of [-1, 1]) metti(fu ? { muro: "fondo", cosa: "boom", n: botti++, lato, x: lato * 1.55, y: 2.1, w: 0.9, h: 0.75 } : { muro: "fondo", cosa: "stendardo", lato, x: lato * 1.4, y: 2.35, w: 0.5, h: 1.24 });
    if (stanza !== STANZA.biblioteca) {
      // l'emblema scelto dal lettore sopra la finestra (sopra il camino, l'insegna)
      sopra({ muro: "fondo", cosa: "emblema", lato: 0, x: 0, w: 1.3, h: 1.3 });
      quadri();
    }
  }
  return out;
}

// TOCCARE UNA PORTA: chi spinge contro il muro davanti a una porta la
// attraversa. Ogni porta guarda fuori lungo (`nx`, `nz`): nel muro
// dell'ingresso di una sala verso +z, nella rotonda verso il suo punto
// cardinale
export function portaToccata(pos, p, raggio = RAGGIO) {
  return (
    (p.porte || []).find((x) => {
      const dx = pos.x - x.x;
      const dz = pos.z - x.z;
      const lungo = dx * x.nx + dz * x.nz;
      const accanto = Math.abs(dx * x.nz - dz * x.nx);
      return accanto < x.largo / 2 - 0.1 && lungo >= -raggio - PORTA.soglia;
    }) || null
  );
}

// l'altezza del piano su cui poggiano i libri; il ripiano 0 è quello in alto
export const quotaRipiano = (ripiano) => SCAFFALE.base + (SCAFFALE.ripiani - 1 - ripiano) * SCAFFALE.passo;

// Dal modulo al mondo: mezzo giro o niente.
export function nelMondo(modulo, lx, ly, lz) {
  const s = modulo.giro ? -1 : 1;
  return { x: modulo.x + s * lx, y: ly, z: modulo.z + s * lz };
}

// LE OMBRE SUL PAVIMENTO (il lettore, sulle stanze: «se voglio che siano
// reali e ti diano la giusta sensazione quando entri»): dove la luce non
// arriva il pavimento e' piu' scuro, sotto gli scaffali, sotto i mobili e
// lungo i muri. Si calcolano una volta dalla pianta e la scena le dipinge su
// una tela sola (un'ombra vera, calcolata a ogni fotogramma, il tablet non
// la reggerebbe). Il camino e i bracieri no: accanto al fuoco c'e' luce.
// Nella rotonda il muro e' tondo, e l'ombra lungo il muro lo segue (`tondo`,
// il raggio).
export const OMBRA = { scaffale: 0.7, arredo: 0.45, muro: 0.5, bordo: 0.7, sporge: 0.1 };
const ACCESI = new Set(["camino", "braciere"]);
export function ombreDelPavimento(p) {
  const rett = [];
  const scatola = (a, b, forza) => rett.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), forza });
  for (const m of p.moduli || []) scatola(nelMondo(m, -OMBRA.sporge, 0, -OMBRA.sporge), nelMondo(m, SCAFFALE.largo + OMBRA.sporge, 0, SCAFFALE.fondo + OMBRA.sporge), OMBRA.scaffale);
  for (const o of p.ostacoli || []) {
    if (!o.arredo || ACCESI.has(o.arredo)) continue;
    rett.push({ x0: o.x0 - OMBRA.sporge, x1: o.x1 + OMBRA.sporge, z0: o.z0 - OMBRA.sporge, z1: o.z1 + OMBRA.sporge, forza: OMBRA.arredo });
  }
  return { rett, muro: OMBRA.muro, bordo: OMBRA.bordo, tondo: p.cerchio ? p.cerchio.r : 0 };
}

// dove sta un libro, nel mondo: il centro e le sue tre misure
export function postoDelLibro(modulo, libro) {
  const lx = SCAFFALE.fianco + libro.x + libro.spesso / 2;
  const ly = quotaRipiano(libro.ripiano) + libro.alto / 2;
  const lz = SCAFFALE.fondo - SCAFFALE.rientro - libro.fondo / 2;
  return { ...nelMondo(modulo, lx, ly, lz), giro: modulo.giro };
}

const zFila = (j) => -j * PASSO_FILA;

// LE STANZE A UN PIANO (il lettore, passando alla stanza dei Manga: «se
// facciamo poi a stanze non c'è bisogno di avere tutti questi piani, ma mi
// piace l'idea che le stanze siano belle curate e ricche di arredamento a
// tema»). La biblioteca a piani (un piano per tipo, ballatoi e scaloni) e'
// stata tolta: ogni stanza ha un piano solo, alto `ALTEZZA_PIANO` piu' la
// volta, e chi ha una stanza sua (Warhammer, i Manga) non sta nella sala
// grande. All'ingresso di ogni stanza la sala di lettura.
export const ALTEZZA_PIANO = 3.8;
export const SALA_LETTURA = INGRESSO;
const VOLTA = 2.2;

// LA STANZA. Una navata, e ai due lati le corsie fra file di scaffali messe
// a pettine; i moduli si riempiono girando ogni corsia a ferro di cavallo,
// sempre da sinistra a destra per chi li guarda, una corsia a sinistra e una
// a destra man mano che si va in fondo.
function postiDelPiano(perFaccia, perLato, mezza) {
  const posti = [];
  for (let j = 0; j < perLato; j++) {
    for (const lato of [-1, 1]) {
      const corsia = posti.length / (2 * perFaccia);
      // la faccia che guarda in fondo alla sala (fila j) e quella che
      // guarda l'ingresso (fila j+1): a sinistra si parte dalla prima,
      // a destra dalla seconda, e si torna alla navata dall'altra
      const versoFondo = (k) => ({ corsia, lato, giro: 1, x: lato < 0 ? -(mezza + k) : mezza + k + 1, z: zFila(j) });
      const versoIngresso = (k) => ({ corsia, lato, giro: 0, x: lato < 0 ? -(mezza + k + 1) : mezza + k, z: zFila(j + 1) });
      const andata = [...Array(perFaccia).keys()];
      const ritorno = [...andata].reverse();
      if (lato < 0) posti.push(...andata.map(versoFondo), ...ritorno.map(versoIngresso));
      else posti.push(...andata.map(versoIngresso), ...ritorno.map(versoFondo));
    }
  }
  return posti;
}

// LE PORTE fra la sala grande e le stanze: nel muro dell'ingresso, quella
// di Warhammer a sinistra di chi entra e quella dei Manga a destra, e nella
// stanza la sua porta sta dallo stesso lato (si esce da una e si entra
// nell'altra davanti alla sua porta); lontane dai mappamondi, dai bracieri e
// dai ciliegi, che stanno piu' in la' sul muro
export const PORTA = { largo: 1, scosta: 0.2, soglia: 0.12, davanti: 0.8 };
export const LATO_DELLA_PORTA = { [STANZA.warhammer]: -1, [STANZA.manga]: 1, [STANZA.libri]: -1, [STANZA.fumetti]: 1 };
const porta = (verso, nome, lato) => ({ verso, nome, x: lato * (NAVATA / 2 + PORTA.scosta), z: SALA_LETTURA, largo: PORTA.largo, nx: 0, nz: 1 });
// chi arriva da una porta le sta davanti, voltato verso la stanza
const davantiAllaPorta = (x) => ({ x: x.x - x.nx * PORTA.davanti, z: x.z - x.nz * PORTA.davanti, verso: Math.atan2(x.nx, x.nz) });
export const NOMI_DELLE_STANZE = {
  [STANZA.biblioteca]: "La biblioteca",
  [STANZA.libri]: "La sala dei Libri",
  [STANZA.fumetti]: "La fumetteria",
  [STANZA.warhammer]: "La stanza di Warhammer",
  [STANZA.manga]: "La stanza dei Manga",
};

export function pianta(libri = [], modo = "genere", stanza = STANZA.biblioteca) {
  const lati = new Map(libri.map((b) => [b, latoWarhammer(b)]));
  const diWarhammer = libri.filter((b) => lati.get(b));
  const fuoriWarhammer = libri.filter((b) => !lati.get(b));
  const tipi = tipiDi(fuoriWarhammer);
  const delTipo = (id) => fuoriWarhammer.filter((b) => tipoDi(b, tipi) === id);
  if (stanza === STANZA.warhammer) return piantaWarhammer(diWarhammer);
  if (stanza === STANZA.manga) return piantaAlfabetica(delTipo("manga"), STANZA.manga, "Manga");
  if (stanza === STANZA.fumetti) return piantaAlfabetica(delTipo("fumetti"), STANZA.fumetti, "Fumetti");
  if (stanza === STANZA.libri) return piantaLibri(delTipo("libri"), modo);
  return rotonda(libri.length);
}

// LA SALA DEI LIBRI: i soli romanzi, nelle tre disposizioni (`MODI`); la
// porta riporta alla rotonda
function piantaLibri(libri, modo) {
  const reparti = repartiDi(libri, modo);
  const riempiti = riempi(reparti);
  const perFaccia = tra(Math.ceil(Math.sqrt(riempiti.length / 2)), LARGA_MINIMA, 6);
  const perLato = Math.max(1, Math.ceil(riempiti.length / (2 * perFaccia)));
  return edificio({
    stanza: STANZA.libri,
    reparti,
    riempiti,
    perFaccia,
    perLato,
    assegna: (posti) => posti.map((_, i) => riempiti[i] || null),
    zonaDi: () => null,
    sezioni: [{ id: "libri", nome: "Libri" }],
    porte: [porta(STANZA.biblioteca, NOMI_DELLE_STANZE[STANZA.biblioteca], LATO_DELLA_PORTA[STANZA.libri])],
  });
}

// LA ROTONDA D'INGRESSO (il lettore: «una grossa sala circolare dove
// entrare con lo stile di adesso e poi 4 porte»; al centro «scala e albero
// di libri»): un muro tondo con quattro porte ai punti cardinali (i Libri di
// fronte a chi entra, i Fumetti alle spalle, Warhammer a sinistra e i Manga
// a destra, come le porte di prima), al centro l'albero dei libri con la
// scala a chiocciola attorno al tronco, e fra l'uno e le porte la sala di
// lettura coi leggii della biblioteca intera. Niente scaffali.
export const RAGGIO_ROTONDA = 8;
export const ALBERO = { raggio: 2.0 };
// L'ENTRATA DI OGNI STANZA nella rotonda: gli arredi ai lati della porta
// (misure per porta: `dentro` dal muro, `accanto` dal mezzo, `mezzo`
// d'ingombro) e i decori sul muro (`accanto` sull'arco). I Libri: due
// librerie murate, piene, con le candele sopra; i Manga: il portale rosso
// e le lanterne di pietra, come alla porta della loro stanza; i Fumetti: le
// scritte dei fumetti e la cornice al neon (la disegna la porta); Warhammer:
// il portale gotico coi contrafforti (lo disegna la porta), gli stendardi
// delle due metà e i bracieri accesi
export const ENTRATE = {
  [STANZA.libri]: { decori: [{ cosa: "libreriaMuro", accanto: 1.45, y: 1.3, w: 1.2, h: 2.6 }] },
  [STANZA.manga]: {
    arredi: [
      // piu' alti e piu' larghi che nella stanza: le travi passano sopra il
      // nome della stanza e i pilastri ai suoi lati, senza coprirlo
      ["pilastro", { dentro: 0.3, accanto: 0.97, mezzo: 0.1, alto: 3.55 }],
      ["lanterna", { dentro: 0.55, accanto: 1.3, mezzo: 0.2 }],
    ],
  },
  [STANZA.fumetti]: { decori: [{ cosa: "boom", accanto: 1.45, y: 2.1, w: 1.2, h: 1.2 }] },
  [STANZA.warhammer]: {
    arredi: [["braciere", { dentro: 0.85, accanto: 1.1, mezzo: 0.25 }]],
    decori: [{ cosa: "stendardo", accanto: 1.75, y: 2.2, w: 0.8, h: 2.2 }],
  },
};
const PORTE_DELLA_ROTONDA = [
  { verso: STANZA.libri, nx: 0, nz: -1 },
  { verso: STANZA.manga, nx: 1, nz: 0 },
  { verso: STANZA.fumetti, nx: 0, nz: 1 },
  { verso: STANZA.warhammer, nx: -1, nz: 0 },
];
// un punto del muro tondo per il suo arco, da 0 a un giro intero, misurato
// verso est da un punto fra la porta dei Fumetti e la prima vetrata: dove
// l'arco ricomincia non sta nessun decoro
const CUCITURA = 0.4;
export const arcoDi = (x, z) => {
  const a = Math.atan2(x, z) - CUCITURA;
  return (a < 0 ? a + 2 * Math.PI : a) * RAGGIO_ROTONDA;
};
// e il contrario: dove sta sul pavimento il punto dell'arco `s`, `scosta`
// dentro dal muro, e come si volta per guardare il centro
export const angoloDellArco = (s) => s / RAGGIO_ROTONDA + CUCITURA;
export function posaSullArco(s, scosta = 0) {
  const a = angoloDellArco(s);
  const r = RAGGIO_ROTONDA - scosta;
  return { x: Math.sin(a) * r, z: Math.cos(a) * r, ry: a + Math.PI };
}
// LO ZOCCOLO DEL MURO TONDO SI FERMA ALLE PORTE (il lettore, con la foto
// della porta di Warhammer: «le porte le lascerei libere senza la striscia
// sotto»): l'anello di pietra passava davanti a ogni porta. Gli archi vanno
// da una porta all'altra, stipiti compresi, sull'arco del muro (`arcoDi`);
// l'ultimo passa la cucitura e finisce oltre il giro.
export function zoccoloFraLePorte(porte, R = RAGGIO_ROTONDA) {
  const giro = 2 * Math.PI * R;
  const vani = porte.map((x) => ({ s: arcoDi(x.x, x.z), mezzo: x.largo / 2 + 0.2 })).sort((a, b) => a.s - b.s);
  if (!vani.length) return [{ da: 0, a: giro }];
  return vani.map((v, i) => {
    const dopo = vani[(i + 1) % vani.length];
    return { da: v.s + v.mezzo, a: dopo.s - dopo.mezzo + (i === vani.length - 1 ? giro : 0) };
  });
}
function rotonda(quanti) {
  const R = RAGGIO_ROTONDA;
  const porte = PORTE_DELLA_ROTONDA.map((d) => ({ ...d, nome: NOMI_DELLE_STANZE[d.verso], x: d.nx * R, z: d.nz * R, largo: PORTA.largo }));
  const diag = (5.2 / Math.SQRT2);
  const arredi = [
    { tipo: "albero", x: 0, z: 0, mezzo: ALBERO.raggio },
    { tipo: "leggio", x: -diag, z: -diag, mezzo: 0.35, stat: 0 },
    { tipo: "leggio", x: diag, z: -diag, mezzo: 0.35, stat: 1 },
    { tipo: "leggio", x: -diag, z: diag, mezzo: 0.35, stat: 2 },
    { tipo: "tavolo", x: diag, z: diag, mezzo: 0.6, lungo: 1.2 },
    { tipo: "poltrona", x: diag, z: diag + 1.7, mezzo: 0.42, verso: 0 },
    { tipo: "poltrona", x: diag, z: diag - 1.7, mezzo: 0.42, verso: Math.PI },
  ];
  // OGNI STANZA HA LA SUA ENTRATA (il lettore, davanti alla facciata del
  // negozio: «non riesci a metterci una facciata ad impronta warhammer?», e
  // poi «puoi mettere per ogni stanza una sua entrata in tema e
  // caratteristica»): ai lati di ogni porta quel che dice la stanza dietro.
  // Gli arredi stanno fuori dal passaggio; `accanto` e' quanto di lato dal
  // mezzo della porta, `dentro` quanto dentro dal muro
  const arredoAllaPorta = (x, tipo, lato, { dentro, accanto, mezzo, alto }) => ({
    tipo,
    ...(alto ? { alto } : {}),
    x: x.x - x.nx * dentro + lato * x.nz * accanto,
    z: x.z - x.nz * dentro - lato * x.nx * accanto,
    mezzo,
    porta: x.verso,
    lato,
  });
  for (const x of porte)
    for (const lato of [-1, 1])
      for (const [tipo, misure] of ENTRATE[x.verso].arredi || []) arredi.push(arredoAllaPorta(x, tipo, lato, misure));
  const ostacoli = arredi.map((a) => ({ x0: a.x - a.mezzo, x1: a.x + a.mezzo, z0: a.z - (a.lungo || a.mezzo), z1: a.z + (a.lungo || a.mezzo), arredo: a.tipo }));
  // sul muro tondo: le porte col loro nome, l'entrata di ogni stanza, l'icona
  // dell'app sopra la porta dei Libri e una vetrata fra una porta e l'altra.
  // L'arco del muro cresce verso la sinistra di chi guarda la porta dal
  // centro: alla porta di Warhammer il 40K sta a sinistra (`meta` -1)
  const decori = [];
  porte.forEach((x, i) => {
    const s = arcoDi(x.x, x.z);
    decori.push({ muro: "giro", cosa: "porta", x: s, y: 1.33, w: x.largo + 0.3, h: 2.66, verso: x.verso });
    for (const lato of [-1, 1])
      for (const d of ENTRATE[x.verso].decori || []) decori.push({ muro: "giro", ...d, lato, meta: lato > 0 ? -1 : 1, porta: x.verso, x: s + lato * d.accanto, n: i * 2 + (lato > 0) });
    // sopra la porta il nome della stanza, da leggere dal centro
    decori.push({ muro: "giro", cosa: "insegna", nome: NOMI_DELLE_STANZE[x.verso], x: s, y: 3.1, w: 1.7, h: 0.5 });
  });
  decori.push({ muro: "giro", cosa: "ritratto", x: arcoDi(0, -R), y: 4.1, w: 1.1, h: 1.1 });
  for (const [vx, vz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) decori.push({ muro: "giro", cosa: "vetrata", x: arcoDi(vx, vz), y: 2.9, w: 1.1, h: 3.2 });
  return {
    stanza: STANZA.biblioteca,
    cerchio: { x: 0, z: 0, r: R },
    zoccolo: zoccoloFraLePorte(porte, R),
    decori,
    ingombri: [],
    sezioni: [],
    porte,
    arrivi: Object.fromEntries(porte.map((x) => [x.verso, davantiAllaPorta(x)])),
    moduli: [],
    ostacoli,
    confini: { x0: -R, x1: R, z0: -R, z1: R },
    insegne: [],
    tabelle: [],
    arredi,
    indice: [],
    soffitto: ALTEZZA_PIANO + VOLTA + 2,
    perFaccia: 0,
    perLato: 0,
    file: [],
    partenza: { x: 0, z: R - 1.6, verso: 0 },
    libri: quanti,
  };
}

export const ARREDI = {
  [STANZA.libri]: { tavolo: "scrittoio", seduta: "poltrona", accanto: "mappamondo", angolo: "pila" },
  // L'ANGOLO DEI FUMETTI (il lettore: «non vederlo come negozio ma come aria
  // fumetti nerd», e pouf e scatoloni «non mi piacciono»): il tavolo nero
  // con gli albi aperti, le sedie, le vetrine illuminate con le copertine
  [STANZA.fumetti]: { tavolo: "tavolone", seduta: "sedia", accanto: "vetrina" },
  [STANZA.manga]: { tavolo: "tavolino", seduta: "cuscino", accanto: "ciliegio", angolo: "bonsai" },
  // IL NEGOZIO DI MINIATURE (il lettore: «riesci a farmi la stanza che
  // somigli un po' a un Games Workshop?», tenendo le meta'): in ogni meta'
  // il tavolo da gioco col suo campo di battaglia (rovine nel 40K, colline e
  // boschi nel Fantasy), gli sgabelli alti e la rastrelliera dei colori
  [STANZA.warhammer]: {
    [-1]: { tavolo: "campo40k", seduta: "sgabello", accanto: "colori" },
    [1]: { tavolo: "campoFantasy", seduta: "sgabello", accanto: "colori" },
  },
};
// la tavola degli arredi di una meta' della stanza (una stanza sola ne ha una)
export const arrediDi = (stanza, lato) => {
  const t = ARREDI[stanza] || ARREDI[STANZA.libri];
  return t[lato] || t;
};

// OGNI STANZA E' LARGA ALMENO TRE SCAFFALI PER FACCIA anche con pochi libri:
// la sala di lettura coi suoi arredi ci sta intera («belle curate e ricche di
// arredamento a tema»), che in una stanza da due restava ai soli leggii
export const LARGA_MINIMA = 3;

// LE STANZE IN ORDINE ALFABETICO: i Manga (scelta del lettore: «biblioteca
// giapponese», «per serie») e i Fumetti (la fumetteria), coi soli volumi del
// loro tipo, le serie lunghe con uno scaffale loro al loro posto
// nell'alfabeto e le corte fra l'una e l'altra; la porta riporta alla
// rotonda
function piantaAlfabetica(libri, stanza, nome) {
  const reparti = repartiDi(libri, "saga", { alfabetica: true });
  const riempiti = riempi(reparti);
  const perFaccia = tra(Math.ceil(Math.sqrt(riempiti.length / 2)), LARGA_MINIMA, 6);
  const perLato = Math.max(1, Math.ceil(riempiti.length / (2 * perFaccia)));
  return edificio({
    stanza,
    reparti,
    riempiti,
    perFaccia,
    perLato,
    assegna: (posti) => posti.map((_, i) => riempiti[i] || null),
    zonaDi: () => null,
    sezioni: [{ id: stanza, nome }],
    porte: [porta(STANZA.biblioteca, NOMI_DELLE_STANZE[STANZA.biblioteca], LATO_DELLA_PORTA[stanza])],
    alfabetica: true,
  });
}

// LA STANZA DI WARHAMMER: un piano solo, il 40K negli scaffali di sinistra
// e il Fantasy in quelli di destra, ognuno coi suoi moduli di fila. LA META'
// FANTASY C'E' ANCHE VUOTA (scelto dal lettore, che i libri Fantasy non li
// ha ancora: «la metà è pronta»), col suo tema e i suoi scaffali
function piantaWarhammer(libri) {
  const reparti = repartiWarhammer(libri);
  const riempiti = riempi(reparti);
  const sx = riempiti.filter((m) => m.tipo === LATI_WARHAMMER[0].id);
  const dx = riempiti.filter((m) => m.tipo === LATI_WARHAMMER[1].id);
  const piu = Math.max(1, sx.length, dx.length);
  const perFaccia = tra(Math.ceil(Math.sqrt(piu / 2)), LARGA_MINIMA, 6);
  const perLato = Math.max(1, Math.ceil(piu / (2 * perFaccia)));
  const corto = (id) => LATI_WARHAMMER.find((l) => l.id === id)?.corto;
  return edificio({
    stanza: STANZA.warhammer,
    reparti,
    riempiti,
    perFaccia,
    perLato,
    assegna: (posti) => {
      let i = 0;
      let j = 0;
      return posti.map((x) => (x.lato < 0 ? sx[i++] : dx[j++]));
    },
    zonaDi: (m) => (m?.tipo ? corto(m.tipo) : null),
    sezioni: LATI_WARHAMMER.map((l) => ({ id: l.id, nome: l.nome, dove: l.dove, vuota: !riempiti.some((m) => m.tipo === l.id) })),
    porte: [porta(STANZA.biblioteca, NOMI_DELLE_STANZE[STANZA.biblioteca], LATO_DELLA_PORTA[STANZA.warhammer])],
  });
}

// L'EDIFICIO: dati gli scaffali di una stanza, al loro posto, le file, dove
// si cammina, la sala di lettura coi suoi arredi, insegne, tabelle e
// l'indice. Lo stesso per la sala grande e per le stanze.
function edificio({ stanza, reparti, riempiti, perFaccia, perLato, assegna, zonaDi, sezioni, porte, alfabetica = false }) {
  const mezza = NAVATA / 2;
  const fuori = mezza + perFaccia;
  const posti = postiDelPiano(perFaccia, perLato, mezza);

  const moduli = [];
  const suoi = assegna(posti);
  posti.forEach((p, i) => {
    const m = { ...p, indice: moduli.length, ...(suoi[i] || { reparto: null, reparti: [], libri: [], targhe: [] }) };
    const zona = m.reparto ? zonaDi(m) : null;
    m.dove = zona && !m.reparti.every((r) => r.nome.startsWith(zona)) ? `${zona} · ${m.reparto}` : m.reparto;
    const davanti = nelMondo(m, SCAFFALE.largo / 2, 0, SCAFFALE.fondo + 0.95);
    // chi si ferma qui guarda lo scaffale: verso −z a giro 0, verso +z a mezzo giro
    m.sosta = { x: davanti.x, z: davanti.z, verso: m.giro ? Math.PI : 0 };
    moduli.push(m);
  });

  // GLI SCAFFALI NON SI ATTRAVERSANO: la prima fila ha solo la faccia verso
  // il fondo, l'ultima solo quella verso l'ingresso (dietro ha il muro)
  const zFondo = zFila(perLato);
  const ostacoli = [];
  for (let j = 0; j <= perLato; j++) {
    const z0 = zFila(j) - (j < perLato ? SCAFFALE.fondo : 0);
    const z1 = zFila(j) + (j > 0 ? SCAFFALE.fondo : 0);
    ostacoli.push({ x0: -fuori, x1: -mezza, z0, z1 }, { x0: mezza, x1: fuori, z0, z1 });
  }
  const confini = { x0: -fuori, x1: fuori, z0: zFondo, z1: SALA_LETTURA };

  // LA SALA DI LETTURA, all'ingresso (scelta dal lettore): tavoli, leggii con
  // le statistiche, mappamondi, poltrone; nella stanza di Warhammer bracieri
  // al posto dei mappamondi, in quella dei Manga la sala da tè (tavolini
  // bassi e cuscini, ciliegi in vaso), coi bonsai negli angoli e il portale
  // di legno con le lanterne di pietra alla porta (scelti dal lettore). Gli
  // arredi stanno nella pianta perche' non si attraversano.
  // GLI ARREDI DI OGNI STANZA (`ARREDI`): la biblioteca del vecchio mago
  // nella sala dei Libri (il lettore: «una libreria antica dove Gandalf si
  // metterebbe a leggere le sue opere preferite»: scrittoi, pile di tomi,
  // mappamondi, poltrone), l'angolo dei fumetti (il tavolo nero, le sedie,
  // le vetrine illuminate), la sala da tè dei Manga, i
  // bracieri di Warhammer
  const mg = stanza === STANZA.manga;
  const mezzo = (zFila(0) + 1.4 + SALA_LETTURA) / 2;
  const MEZZO_SEDUTA = { cuscino: 0.32, sedia: 0.3, sgabello: 0.3 };
  const seduta = (lato, verso, dz) => {
    const tipo = arrediDi(stanza, lato).seduta;
    return { tipo, x: lato * (mezza + 1.6), z: mezzo + dz, mezzo: MEZZO_SEDUTA[tipo] || 0.42, verso };
  };
  // l'accanto sta fra la poltrona e il muro dell'ingresso, senza toccarla
  // (preso dalla prova: a `SALA_LETTURA - 1.6` il braciere entrava nella poltrona)
  const arredi = [
    ...[-1, 1].map((lato) => ({ tipo: arrediDi(stanza, lato).tavolo, x: lato * (mezza + 1.6), z: mezzo, mezzo: 0.6, lungo: 1.2 })),
    { tipo: "leggio", x: -1.4, z: SALA_LETTURA - 2.4, mezzo: 0.35, stat: 0 },
    { tipo: "leggio", x: 1.4, z: SALA_LETTURA - 2.4, mezzo: 0.35, stat: 1 },
    { tipo: "leggio", x: -1.4, z: mezzo - 0.6, mezzo: 0.35, stat: 2 },
    ...[-1, 1].map((lato) => ({ tipo: arrediDi(stanza, lato).accanto, x: lato * (fuori - 0.65), z: SALA_LETTURA - 1.1, mezzo: 0.4 })),
    ...[-1, 1].flatMap((lato) => [seduta(lato, 0, 1.7), seduta(lato, Math.PI, -1.7)]),
    ...[-1, 1].filter((lato) => arrediDi(stanza, lato).angolo).map((lato) => ({ tipo: arrediDi(stanza, lato).angolo, x: lato * (fuori - 0.6), z: zFila(0) + 1.1, mezzo: 0.28 })),
    // accanto alla seduta lontana dalla porta, verso il muro
    ...[-1, 1].filter((lato) => arrediDi(stanza, lato).vicino).map((lato) => ({ tipo: arrediDi(stanza, lato).vicino, x: lato * (fuori - 0.55), z: mezzo - 1.7, mezzo: 0.3, lato })),
    ...(mg
      ? porte.flatMap((x) =>
          [-1, 1].flatMap((d) => [
            { tipo: "pilastro", x: x.x + d * (x.largo / 2 + 0.2), z: SALA_LETTURA - 0.12, mezzo: 0.1 },
            { tipo: "lanterna", x: x.x + d * (x.largo / 2 + 0.75), z: SALA_LETTURA - 0.35, mezzo: 0.2 },
          ])
        )
      : []),
  ].filter((a) => Math.abs(a.x) + a.mezzo < fuori - 0.2);
  for (const a of arredi) ostacoli.push({ x0: a.x - a.mezzo, x1: a.x + a.mezzo, z0: a.z - (a.lungo || a.mezzo), z1: a.z + (a.lungo || a.mezzo), arredo: a.tipo });

  // un'insegna per corsia, sulla navata: dice i reparti che ci trovi, o in
  // una stanza in ordine alfabetico il suo cartello (`cartelliDelleCorsie`),
  // dalla prima e dall'ultima serie che ci stanno davvero
  const repartoDi = new Map(reparti.map((r) => [r.nome, r]));
  const serieDel = (b) => (repartoDi.get(b.reparto)?.grande ? b.reparto : b.gruppo);
  const corsieQui = [];
  for (let c = 0; c < 2 * perLato; c++) {
    const libri = moduli
      .filter((m) => m.corsia === c)
      .sort((x, y) => x.indice - y.indice)
      .flatMap((m) => [...m.libri].sort((x, y) => x.ripiano - y.ripiano || x.x - y.x));
    if (libri.length) corsieQui.push({ c, prima: serieDel(libri[0]), ultima: serieDel(libri.at(-1)) });
  }
  const cartelli = alfabetica ? new Map(cartelliDelleCorsie(corsieQui).map((t, i) => [corsieQui[i].c, t])) : null;
  const insegne = [];
  for (let c = 0; c < 2 * perLato; c++) {
    const della = moduli.filter((m) => m.corsia === c);
    const nomi = alfabetica ? (cartelli.has(c) ? [cartelli.get(c)] : []) : [...new Set(della.flatMap((m) => m.reparti.map((r) => r.nome)))];
    if (!nomi.length) continue;
    const j = Math.floor(c / 2);
    insegne.push({ corsia: c, lato: della[0].lato, x: della[0].lato * (mezza - 0.55), y: 2.62, z: (zFila(j) + zFila(j + 1)) / 2, nomi, zona: zonaDi(della.find((m) => m.reparto)) });
  }

  // e sul retro della prima fila una tabella per parte (in ordine
  // alfabetico, i cartelli delle sue corsie)
  const tabelle = [];
  for (const lato of [-1, 1]) {
    const nomi = alfabetica
      ? insegne.filter((x) => x.lato === lato).map((x) => x.nomi[0])
      : [...new Set(moduli.filter((m) => m.lato === lato).flatMap((m) => m.reparti.map((r) => r.nome)))];
    if (nomi.length) tabelle.push({ lato, x: lato * (mezza + perFaccia / 2), y: 0, z: zFila(0) + 0.012, nomi });
  }

  // L'INDICE: ogni reparto porta al suo primo modulo, e una grande
  // saga (o un genere coi suoi sottogeneri) anche a ognuna delle sue targhe
  const indice = [];
  for (const m of moduli) {
    for (const e of m.reparti) {
      if (e.seguito) continue;
      const r = reparti[e.n];
      const voce = { nome: e.nome, modulo: m.indice, ripiano: e.ripiano, quanti: r.quanti, tipo: m.tipo, serie: [] };
      if (r.grande || r.conSotto || r.parti) {
        // in una serie a parti (l'Eresia, nella stanza di Warhammer) la mappa porta alle parti
        const nomeDi = (t) => (r.parti ? t.nome : t.serie);
        for (const n of moduli) {
          for (const t of n.targhe) if (t.n === e.n && !voce.serie.some((s) => s.nome === nomeDi(t))) voce.serie.push({ nome: nomeDi(t), modulo: n.indice });
        }
        if (voce.serie.length < 2) voce.serie = [];
      }
      indice.push(voce);
    }
  }

  const partenza = { x: 0, z: SALA_LETTURA - 1.1, verso: 0 };
  const soffitto = ALTEZZA_PIANO + VOLTA;
  const decori = decoriDeiMuri({ stanza, porte, soffitto, ingombri: ingombriDeiMuri({ moduli, confini }), file: [...Array(perLato + 1).keys()].map(zFila), confini });
  // il focolare del camino sporge dal muro: non si attraversa
  for (const d of decori) {
    if (d.cosa === "camino") ostacoli.push({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, z0: confini.z0, z1: confini.z0 + CAMINO.fondo, arredo: "camino", dalMuro: true });
  }
  return {
    stanza,
    decori,
    ingombri: ingombriDeiMuri({ moduli, confini }),
    sezioni,
    porte,
    // chi arriva da una stanza comincia davanti alla porta che ci porta, voltato verso la sala
    arrivi: Object.fromEntries(porte.map((x) => [x.verso, davantiAllaPorta(x)])),
    moduli,
    ostacoli,
    confini,
    insegne,
    tabelle,
    arredi,
    indice,
    soffitto,
    perFaccia,
    perLato,
    file: [...Array(perLato + 1).keys()].map(zFila),
    partenza,
    libri: riempiti.reduce((n, m) => n + m.libri.length, 0),
  };
}

// DOVE SI PUO' STARE: dentro i muri, lontano dagli scaffali e dagli arredi
function libero(x, z, p, raggio) {
  if (x < p.confini.x0 + raggio || x > p.confini.x1 - raggio || z < p.confini.z0 + raggio || z > p.confini.z1 - raggio) return false;
  if (p.cerchio && Math.hypot(x - p.cerchio.x, z - p.cerchio.z) > p.cerchio.r - raggio) return false;
  return !p.ostacoli.some((o) => x > o.x0 - raggio && x < o.x1 + raggio && z > o.z0 - raggio && z < o.z1 + raggio);
}

// UN PASSO. I due assi si provano uno alla volta: contro uno scaffale di
// sbieco si scivola lungo, invece di restare piantati.
export function muovi(pos, dx, dz, p, raggio = RAGGIO) {
  let { x, z } = pos;
  if (libero(x + dx, z, p, raggio)) x += dx;
  if (libero(x, z + dz, p, raggio)) z += dz;
  return { x, z };
}

// IL TITOLO SUL DORSO, scritto per il lungo. Si scende di corpo finché sta
// in una riga; se il dorso è largo abbastanza per due, si spezza a metà
// prima di rimpicciolire ancora; sotto il corpo minimo si tronca.
// `misura(testo, corpo)` dà la larghezza: la vera la sa solo il canvas.
export const CORPO_MIN_DORSO = 9;
export function scrittaDelDorso(titolo, largo, lungo, misura, tetto = 24) {
  const testo = String(titolo || "").replace(/\s+/g, " ").trim();
  if (!testo || largo < CORPO_MIN_DORSO || lungo <= 0) return { corpo: 0, righe: [] };
  const massimo = Math.max(CORPO_MIN_DORSO, Math.min(tetto, Math.floor(largo * 0.66)));
  for (let corpo = massimo; corpo >= CORPO_MIN_DORSO; corpo--) {
    if (misura(testo, corpo) <= lungo) return { corpo, righe: [testo] };
    if (corpo * 2.3 <= largo) {
      const due = inDue(testo);
      if (due && due.every((r) => misura(r, corpo) <= lungo)) return { corpo, righe: due };
    }
  }
  let corto = testo;
  while (corto.length > 1 && misura(`${corto}…`, CORPO_MIN_DORSO) > lungo) corto = corto.slice(0, -1).trimEnd();
  return { corpo: CORPO_MIN_DORSO, righe: [corto.length < testo.length ? `${corto}…` : testo] };
}

function inDue(testo) {
  const parole = testo.split(" ");
  if (parole.length < 2) return null;
  let meglio = null;
  for (let i = 1; i < parole.length; i++) {
    const a = parole.slice(0, i).join(" ");
    const b = parole.slice(i).join(" ");
    const scarto = Math.abs(a.length - b.length);
    if (!meglio || scarto < meglio.scarto) meglio = { scarto, righe: [a, b] };
  }
  return meglio.righe;
}


// IL CARTIGLIO in cima allo scaffale dice i suoi reparti, dall'alto: su una
// riga finche' il corpo resta grande, poi su due righe divise fra un nome e
// l'altro, poi piu' piccolo; e una riga che a `CORPO_MIN_CARTIGLIO` non entra
// ancora si accorcia coi puntini (prima si scendeva sotto il bordo).
export const CORPO_MIN_CARTIGLIO = 20;
const UNA_RIGA_MIN = 34;
export function righeDelCartiglio(nomi = [], largo, misura) {
  const una = nomi.join(" · ");
  if (!una) return { corpo: 60, righe: [] };
  for (let corpo = 60; corpo >= (nomi.length > 1 ? UNA_RIGA_MIN : CORPO_MIN_CARTIGLIO); corpo -= 2) if (misura(una, corpo) <= largo) return { corpo, righe: [una] };
  let righe = [una];
  if (nomi.length > 1) {
    let meglio = null;
    for (let i = 1; i < nomi.length; i++) {
      const due = [nomi.slice(0, i).join(" · "), nomi.slice(i).join(" · ")];
      const piu = Math.max(...due.map((r) => misura(r, 40)));
      if (!meglio || piu < meglio.piu) meglio = { piu, due };
    }
    righe = meglio.due;
  }
  for (let corpo = righe.length > 1 ? 52 : 60; corpo >= CORPO_MIN_CARTIGLIO; corpo -= 2) if (righe.every((r) => misura(r, corpo) <= largo)) return { corpo, righe };
  const corpo = CORPO_MIN_CARTIGLIO;
  return {
    corpo,
    righe: righe.map((r) => {
      let corto = r;
      while (corto.length > 1 && misura(`${corto}…`, corpo) > largo) corto = corto.slice(0, -1).trimEnd();
      return corto.length < r.length ? `${corto}…` : r;
    }),
  };
}

// LA TARGA DELLA SAGA (chiesta dal lettore, davanti a uno scaffale con
// quattro saghe: «specificami quali scaffali contengono le saghe, con una
// targa scritta figa»): una lastra d'ottone larga quanto lo scaffale, in
// cima al ripiano dove il reparto comincia, sotto l'asse di sopra; il libro
// piu' alto (un albo, `FORME`) ci passa sotto. Su uno scaffale che continua
// il reparto di quello prima la targa porta lo stesso nome, senza «segue»
// (il lettore: «non mettere il segue… mettici lo stesso nome»).
export const TARGA_SAGA = 0.046;
const SOTTO_L_ASSE = 0.002;
export function targheDelleSaghe(modulo) {
  return (modulo?.reparti || []).map((r) => {
    const y1 = quotaRipiano(r.ripiano) + SCAFFALE.passo - SCAFFALE.asse - SOTTO_L_ASSE;
    return { nome: r.nome, ripiano: r.ripiano, y0: y1 - TARGA_SAGA, y1 };
  });
}

// la scritta della targa: maiuscola, il corpo piu' grande che entra (al piu'
// due terzi dell'altezza), poi piu' piccola, poi coi puntini
export const CORPO_MIN_TARGA = 14;
export function scrittaDellaTarga(testo, largo, alto, misura) {
  const maiuscolo = String(testo || "").toUpperCase();
  if (!maiuscolo) return { corpo: 0, testo: "" };
  const tetto = Math.floor(alto * 0.62);
  for (let corpo = tetto; corpo >= CORPO_MIN_TARGA; corpo -= 1) if (misura(maiuscolo, corpo) <= largo) return { corpo, testo: maiuscolo };
  let corto = maiuscolo;
  while (corto.length > 1 && misura(`${corto}…`, CORPO_MIN_TARGA) > largo) corto = corto.slice(0, -1).trimEnd();
  return { corpo: CORPO_MIN_TARGA, testo: `${corto}…` };
}

// LA TARGHETTA DELLA SERIE (il lettore: «saga e serie, non dimenticare»):
// sotto i volumi di ogni gruppo del ripiano (la serie in una grande saga, la
// saga in «Saghe A–C», l'autore altrove), una lastrina d'ottone larga quanto
// loro, sul bordo dell'asse e un dito sopra, davanti al piede dei dorsi
// (`SU_DAI_DORSI`): sull'asse sola, tre centimetri, la scritta non si
// leggeva. Mai sotto l'asse, dove sta la targa della saga del ripiano di
// sotto. Un gruppo piu' stretto di `TARGHETTA_MIN` resta senza.
export const SU_DAI_DORSI = 0.008;
export const TARGHETTA_MIN = 0.07;
export function targhetteDi(modulo) {
  // NON DUE VOLTE LO STESSO NOME (il lettore, davanti a «DOROHEDORO» sopra e
  // sotto gli stessi volumi: «perché mettermi due volte il titolo se è lo
  // stesso?»): sul ripiano dove la targa della saga lo dice gia', la
  // targhetta col suo nome non si mette; sui ripiani dopo resta, ed e'
  // l'unica scritta
  const sopra = new Set((modulo?.reparti || []).map((r) => `${r.ripiano}|${nucleoSerie(r.nome)}`));
  return (modulo?.targhe || [])
    .filter((t) => t.largo >= TARGHETTA_MIN && !sopra.has(`${t.ripiano}|${nucleoSerie(t.nome)}`))
    .map((t) => {
      const y = quotaRipiano(t.ripiano);
      return { nome: t.nome, autore: !!t.autore, ripiano: t.ripiano, x0: SCAFFALE.fianco + t.x, x1: SCAFFALE.fianco + t.x + t.largo, y0: y - SCAFFALE.asse + 0.001, y1: y + SU_DAI_DORSI };
    });
}

// la scritta della targhetta, in maiuscolo: il nome intero su una riga
// finche' resta leggibile, poi su due righe divise fra una parola e l'altra,
// poi piu' piccolo; un autore che non entra si riduce al cognome. Una serie
// mai: «The Farseer Trilogy» diventava «TRILOGY» (visto dal lettore, con
// «Traders» e «Man»), e quel che non entra si accorcia coi puntini.
export const CORPO_MIN_TARGHETTA = 11;
const UNA_RIGA_LEGGIBILE = 15;
export function scrittaDellaTarghetta(nome, largo, alto, misura, { autore = false } = {}) {
  const intero = String(nome || "").trim().toUpperCase();
  const niente = { corpo: 0, righe: [] };
  if (!intero) return niente;
  const unaRiga = (testo, da, a) => {
    for (let corpo = da; corpo >= a; corpo -= 1) if (misura(testo, corpo) <= largo) return { corpo, righe: [testo] };
    return null;
  };
  const dueRighe = (testo) => {
    const parole = testo.split(" ");
    if (parole.length < 2) return null;
    let meglio = null;
    for (let i = 1; i < parole.length; i++) {
      const due = [parole.slice(0, i).join(" "), parole.slice(i).join(" ")];
      const piu = Math.max(...due.map((r) => misura(r, 10)));
      if (!meglio || piu < meglio.piu) meglio = { piu, due };
    }
    for (let corpo = Math.floor(alto * 0.38); corpo >= CORPO_MIN_TARGHETTA; corpo -= 1) if (meglio.due.every((r) => misura(r, corpo) <= largo)) return { corpo, righe: meglio.due };
    return null;
  };
  const tetto = Math.floor(alto * 0.62);
  const cognome = autore ? (intero.includes(",") ? intero.split(",")[0].trim() : intero.split(" ").pop()) : "";
  const pieno = unaRiga(intero, tetto, UNA_RIGA_LEGGIBILE) || dueRighe(intero) || unaRiga(intero, UNA_RIGA_LEGGIBILE - 1, CORPO_MIN_TARGHETTA);
  if (pieno) return pieno;
  if (cognome && cognome !== intero) return unaRiga(cognome, tetto, CORPO_MIN_TARGHETTA) || niente;
  let corto = intero;
  while (corto.length > 3 && misura(`${corto}…`, CORPO_MIN_TARGHETTA) > largo) corto = corto.slice(0, -1).trimEnd();
  return corto.length > 3 ? { corpo: CORPO_MIN_TARGHETTA, righe: [`${corto}…`] } : niente;
}

// L'ETICHETTA DI QUEL CHE SI PUNTA (il lettore: «come mai mi tagli i titoli?
// non c'è modo di mostrarli passandoci il mouse sopra?»): una targhetta
// stretta accorcia il nome, e puntandola si legge intero; un libro dice
// titolo, autore e il suo gruppo sul ripiano (la serie, la saga), se non e'
// l'autore stesso; una targa di saga dice il nome senza «segue».
export function etichettaDelPuntato(x) {
  if (!x) return null;
  if (x.targa) return { titolo: x.targa.nome, righe: [x.targa.cosa] };
  const b = x.libro || {};
  const pari = (a, c) => String(a || "").trim().toLowerCase() === String(c || "").trim().toLowerCase();
  const gruppo = String(b.gruppo || "").trim();
  const righe = [b.autore, gruppo && !pari(gruppo, b.autore) && !pari(gruppo, b.titolo) ? gruppo : ""].filter(Boolean);
  return { titolo: b.titolo || "Senza titolo", righe };
}
// cosa dice una targa sotto il suo nome, nell'etichetta
export const COSA_TARGA = { saga: "Saga", serie: "Serie", autore: "Autore" };

// Durante la visita restano stabili geometria, coordinate e ordine dei volumi.
// Restituisce true solo quando occorre ridisegnare la texture dei dorsi.
export function aggiornaDorsi(modulo, catalogo) {
  let ridisegna = false;
  for (const dorso of modulo.libri) {
    const libro = catalogo.get(dorso.id);
    dorso.assente = !libro;
    const titolo = libro ? String(libro.title || "").trim() : "";
    if (titolo !== dorso.titolo) ridisegna = true;
    dorso.titolo = titolo;
    dorso.autore = String(libro?.author || "").trim();
  }
  return ridisegna;
}
