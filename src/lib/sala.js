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
import { famigliaDi } from "../data/generi.js";
import { tipiDi, tipoDi } from "./library.js";
import { chiaveAutore, chiaveSaga, riconosci, capitoloDi } from "./sagaBooks.js";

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

export const NAVATA = 3;
export const CORSIA = 1.9;
export const PASSO_FILA = CORSIA + 2 * SCAFFALE.fondo;
export const INGRESSO = 3.4;
export const SOFFITTO = 3.5;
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
function perSaga(libri, zona) {
  // l'ordine d'arrivo decide i pari, come l'ordinamento in Libreria: qui è il titolo
  const inFila = [...libri].sort((a, b) => perNome(String(a.title || ""), String(b.title || "")));
  const ripiani = disponi(inFila, null, "saga", null, parteDi);
  const saghe = ripiani.filter((r) => r.id !== SOLI).sort((a, b) => perNome(chiaveSaga(a.nome), chiaveSaga(b.nome)) || perNome(a.nome, b.nome));
  const grandi = saghe.filter((r) => r.libri.length >= SAGA_GRANDE);
  const piccole = saghe.filter((r) => r.libri.length < SAGA_GRANDE).map((r) => ({ nome: r.nome, libri: r.libri }));
  const soli = ripiani.find((r) => r.id === SOLI)?.libri || [];
  return [
    ...grandi.map((r) => ({ nome: r.nome, grande: true, gruppi: targheDelRipiano(r) })),
    ...inLettere(piccole, zona.saghe, (g) => chiaveSaga(g.nome)),
    ...(soli.length ? [{ nome: zona.soli, gruppi: autoriDi(soli) }] : []),
  ];
}

export function repartiDi(libri = [], modo = "genere") {
  const tipi = tipiDi(libri);
  const conMisure = (r) => ({
    nome: r.nome,
    tipo: r.tipo,
    grande: !!r.grande,
    quanti: r.gruppi.reduce((n, g) => n + g.libri.length, 0),
    gruppi: r.gruppi.map((g) => ({ nome: g.nome, serie: g.serie ?? g.nome, libri: g.libri.map((b) => ({ libro: b, ...misureDelLibro(b, tipoDi(b, tipi)) })) })),
  });
  if (modo === "autore" || modo === "saga") {
    const perTipo = { libri: [], fumetti: [], manga: [] };
    for (const b of libri) perTipo[tipoDi(b, tipi)].push(b);
    const reparti = [];
    for (const zona of ZONE) {
      const suoi = perTipo[zona.id];
      if (!suoi.length) continue;
      const dellaZona = [];
      if (modo === "saga") dellaZona.push(...perSaga(suoi, zona));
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
    .map((r) => conMisure({ nome: r.nome, tipo: r.tipo, gruppi: autoriDi(r.libri) }));
}

// SUI RIPIANI. Ogni reparto comincia da un modulo suo; un gruppo (un
// autore, una saga) non comincia in fondo a un ripiano dove non entrerebbe
// nemmeno il suo primo libro, e la sua targa si ripete a ogni ripiano su cui
// prosegue. Sul libro resta il suo autore vero, che l'etichetta dice quando
// lo punti: in una saga la targa dice la saga.
export function riempi(reparti = []) {
  const moduli = [];
  reparti.forEach((reparto, n) => {
    let modulo = null;
    let ripiano = 0;
    let x = 0;
    const nuovoModulo = () => {
      modulo = { reparto: reparto.nome, nReparto: n, tipo: reparto.tipo, seguito: !!modulo, libri: [], targhe: [] };
      moduli.push(modulo);
      ripiano = 0;
      x = 0;
    };
    const aCapo = () => {
      ripiano += 1;
      x = 0;
      if (ripiano >= SCAFFALE.ripiani) nuovoModulo();
    };
    nuovoModulo();
    for (const gruppo of reparto.gruppi) {
      if (x > 0) x += STACCO;
      let targa = null;
      for (const v of gruppo.libri) {
        if (x + v.spesso > UTILE + 1e-9) {
          aCapo();
          targa = null;
        }
        if (!targa) {
          targa = { ripiano, x, largo: 0, nome: gruppo.nome, serie: gruppo.serie ?? gruppo.nome };
          modulo.targhe.push(targa);
        }
        modulo.libri.push({
          id: v.libro.id,
          titolo: String(v.libro.title || "").trim(),
          autore: String(v.libro.author || "").trim(),
          gruppo: gruppo.nome,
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
  return moduli;
}

// l'altezza del piano su cui poggiano i libri; il ripiano 0 è quello in alto
export const quotaRipiano = (ripiano) => SCAFFALE.base + (SCAFFALE.ripiani - 1 - ripiano) * SCAFFALE.passo;

// Dal modulo al mondo: mezzo giro o niente.
export function nelMondo(modulo, lx, ly, lz) {
  const s = modulo.giro ? -1 : 1;
  return { x: modulo.x + s * lx, y: ly, z: modulo.z + s * lz };
}

// dove sta un libro, nel mondo: il centro e le sue tre misure
export function postoDelLibro(modulo, libro) {
  const lx = SCAFFALE.fianco + libro.x + libro.spesso / 2;
  const ly = quotaRipiano(libro.ripiano) + libro.alto / 2;
  const lz = SCAFFALE.fondo - SCAFFALE.rientro - libro.fondo / 2;
  return { ...nelMondo(modulo, lx, ly, lz), giro: modulo.giro };
}

const zFila = (j) => -j * PASSO_FILA;

// LA STANZA. Una navata, e ai due lati le corsie fra file di scaffali
// messe a pettine; i moduli si riempiono girando ogni corsia a ferro di
// cavallo, sempre da sinistra a destra per chi li guarda, una corsia a
// sinistra e una a destra man mano che si va in fondo.
export function pianta(libri = [], modo = "genere") {
  const reparti = repartiDi(libri, modo);
  const riempiti = riempi(reparti);
  const perFaccia = tra(Math.ceil(Math.sqrt(riempiti.length / 4)), 2, 6);
  // OGNI TIPO COMINCIA IN UNA CORSIA SUA: i fumetti non stanno di fronte ai
  // romanzi, e l'insegna della corsia dice un tipo solo. Quel che resta
  // della corsia di prima resta vuoto.
  const pieni = [];
  for (const m of riempiti) {
    const prima = pieni[pieni.length - 1];
    if (prima && prima.tipo !== m.tipo) while (pieni.length % (2 * perFaccia)) pieni.push(null);
    pieni.push(m);
  }
  const zone = new Set(riempiti.map((m) => m.tipo)).size;
  const corsie = Math.max(2, Math.ceil(pieni.length / (2 * perFaccia)));
  const perLato = Math.ceil(corsie / 2);
  const mezza = NAVATA / 2;

  const posti = [];
  for (let j = 0; j < perLato; j++) {
    for (const lato of [-1, 1]) {
      const corsia = posti.length / (2 * perFaccia);
      // la faccia che guarda in fondo alla sala (fila j) e quella che
      // guarda l'ingresso (fila j+1): a sinistra si parte dalla prima,
      // a destra dalla seconda, e si torna alla navata dall'altra
      const versoFondo = (k) => ({
        corsia,
        lato,
        giro: 1,
        x: lato < 0 ? -(mezza + k) : mezza + k + 1,
        z: zFila(j),
      });
      const versoIngresso = (k) => ({
        corsia,
        lato,
        giro: 0,
        x: lato < 0 ? -(mezza + k + 1) : mezza + k,
        z: zFila(j + 1),
      });
      const andata = [...Array(perFaccia).keys()];
      const ritorno = [...andata].reverse();
      if (lato < 0) posti.push(...andata.map(versoFondo), ...ritorno.map(versoIngresso));
      else posti.push(...andata.map(versoIngresso), ...ritorno.map(versoFondo));
    }
  }

  const moduli = posti.map((p, i) => {
    const m = { ...p, indice: i, ...(pieni[i] || { reparto: null, seguito: false, libri: [], targhe: [] }) };
    // con più tipi, la pastiglia in alto dice anche il tipo: «Warhammer 40K»
    // può essere un reparto di romanzi e uno di fumetti
    const zona = ZONE.find((z) => z.id === m.tipo);
    m.dove = m.reparto && zona && zone > 1 && !m.reparto.startsWith(zona.nome) ? `${zona.nome} · ${m.reparto}` : m.reparto;
    const davanti = nelMondo(m, SCAFFALE.largo / 2, 0, SCAFFALE.fondo + 0.95);
    // chi si ferma qui guarda lo scaffale: verso −z a giro 0, verso +z a mezzo giro
    m.sosta = { x: davanti.x, z: davanti.z, verso: m.giro ? Math.PI : 0 };
    return m;
  });

  // le file: la prima ha solo la faccia verso il fondo, l'ultima solo
  // quella verso l'ingresso, e sta contro il muro
  const fuori = mezza + perFaccia;
  const ostacoli = [];
  for (let j = 0; j <= perLato; j++) {
    const z0 = zFila(j) - (j < perLato ? SCAFFALE.fondo : 0);
    const z1 = zFila(j) + (j > 0 ? SCAFFALE.fondo : 0);
    ostacoli.push({ x0: -fuori, x1: -mezza, z0, z1 }, { x0: mezza, x1: fuori, z0, z1 });
  }
  const confini = { x0: -fuori, x1: fuori, z0: zFila(perLato), z1: INGRESSO };

  // GLI ARREDI DELL'INGRESSO, ai due lati di chi entra: un tavolo da
  // lettura e un leggio. Stanno nella pianta perché non si attraversano.
  const arredi = [
    { tipo: "tavolo", x: -(mezza + 1.2), z: INGRESSO - 1.65, mezzo: 0.6 },
    { tipo: "leggio", x: mezza + 1.2, z: INGRESSO - 1.65, mezzo: 0.4 },
  ];
  for (const a of arredi) ostacoli.push({ x0: a.x - a.mezzo, x1: a.x + a.mezzo, z0: a.z - a.mezzo, z1: a.z + a.mezzo, arredo: a.tipo });

  // un'insegna per corsia, sulla navata: dice i reparti che ci trovi
  const insegne = [];
  for (let c = 0; c < 2 * perLato; c++) {
    const suoi = moduli.filter((m) => m.corsia === c);
    const nomi = [...new Set(suoi.map((m) => m.reparto).filter(Boolean))];
    if (!nomi.length) continue;
    const j = Math.floor(c / 2);
    const tipo = suoi.find((m) => m.reparto)?.tipo;
    const zona = zone > 1 ? ZONE.find((z) => z.id === tipo)?.nome || null : null;
    insegne.push({ corsia: c, lato: suoi[0].lato, x: suoi[0].lato * (mezza - 0.55), y: 2.62, z: (zFila(j) + zFila(j + 1)) / 2, nomi, zona });
  }

  // e all'ingresso, sul retro della prima fila, una tabella per parte
  const tabelle = [];
  for (const lato of [-1, 1]) {
    const nomi = [...new Set(moduli.filter((m) => m.lato === lato).map((m) => m.reparto).filter(Boolean))];
    if (nomi.length) tabelle.push({ lato, x: lato * (mezza + perFaccia / 2), z: zFila(0) + 0.012, nomi });
  }

  // L'INDICE, per tipo: ogni reparto porta al suo primo modulo, e una grande
  // saga anche a ognuna delle sue serie (il modulo della sua prima targa)
  const indice = [];
  for (const m of moduli) {
    if (!m.reparto || m.seguito) continue;
    const r = reparti[m.nReparto];
    const voce = { nome: m.reparto, modulo: m.indice, quanti: r.quanti, tipo: m.tipo, serie: [] };
    if (r.grande) {
      for (const n of moduli) {
        if (n.nReparto !== m.nReparto) continue;
        for (const t of n.targhe) if (!voce.serie.some((s) => s.nome === t.serie)) voce.serie.push({ nome: t.serie, modulo: n.indice });
      }
      if (voce.serie.length < 2) voce.serie = [];
    }
    indice.push(voce);
  }

  return {
    moduli,
    ostacoli,
    confini,
    insegne,
    tabelle,
    arredi,
    indice,
    zone: ZONE.filter((z) => riempiti.some((m) => m.tipo === z.id)).map((z) => z.nome),
    perFaccia,
    perLato,
    file: [...Array(perLato + 1).keys()].map(zFila),
    partenza: { x: 0, z: INGRESSO - 1.1, verso: 0 },
    libri: riempiti.reduce((n, m) => n + m.libri.length, 0),
  };
}

const libero = (x, z, p, raggio) =>
  x >= p.confini.x0 + raggio &&
  x <= p.confini.x1 - raggio &&
  z >= p.confini.z0 + raggio &&
  z <= p.confini.z1 - raggio &&
  !p.ostacoli.some((o) => x > o.x0 - raggio && x < o.x1 + raggio && z > o.z0 - raggio && z < o.z1 + raggio);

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

// LA TARGA DELL'AUTORE sta sotto i suoi libri e non esce dal loro tratto:
// il nome intero se entra, se no il cognome, se no niente (lo dice
// l'etichetta quando punti un libro).
export function nomeSullaTarga(nome, largo, misura, corpo) {
  const intero = String(nome || "").trim();
  if (!intero) return "";
  if (misura(intero, corpo) <= largo) return intero;
  const cognome = intero.includes(",") ? intero.split(",")[0].trim() : intero.split(" ").pop();
  return cognome && cognome !== intero && misura(cognome, corpo) <= largo ? cognome : "";
}
