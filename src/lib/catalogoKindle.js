// LA BIBLIOTECA SUL KINDLE (chiesto dal lettore: «togliermi amazon dalle
// palle e leggere i miei libri sul kindle puntando al nas»). Sul Kindle
// sbloccato gira KOReader, che sfoglia un catalogo OPDS e scarica il libro
// toccato. Il catalogo lo scrive l'app, sul NAS, accanto ai libri
// (`_Kindle/`): e' lei che sa raccolte, serie, numeri, stato e copertine, e
// li dice nello stesso ordine della Libreria (`disponi`). Il NAS lo serve al
// Kindle dalla rete di casa, in sola lettura (`deploy/nas/nginx.conf`).
//
// Qui si decide, senza rete: le pagine (Atom, OPDS 1.2), quali copertine
// mandare, quali pagine riscrivere. La rete si passa da fuori (`elenca`, `carica`).
//
// Quel che KOReader vuole (letto nel suo `opds.koplugin`): un elenco e' un
// link `application/atom+xml` con `rel="subsection"`, un libro un link
// `http://opds-spec.org/acquisition`; il tipo del file lo dice la coda
// dell'indirizzo, e cosi' sceglie il tasto; gli indirizzi si risolvono da
// quello della pagina, quindi bastano i percorsi da `/` e il catalogo vale
// da Tailscale come dalla rete di casa. Niente commenti nell'XML: il suo
// lettore non li sa saltare dappertutto.
import { disponi, SOLI } from "./ripiani.js";
import { riconosci, capitoloDi } from "./sagaBooks.js";
import { tipiDi, tipoDi } from "./library.js";
import { senzaEtichetta } from "./sinossi.js";
import { urlNas } from "./nas.js";
import { KINDLE } from "./disco.js";

export const CARTELLA_KINDLE = KINDLE;
export const COPERTINE_KINDLE = "copertine";
export const INDICE = "index.xml";

// i formati che KOReader apre; il CBR no (la conversione in CBZ c'e' gia')
export const FORMATI_KINDLE = {
  epub: "application/epub+zip",
  pdf: "application/pdf",
  cbz: "application/vnd.comicbook+zip",
};
const estensione = (nome) => (/\.([a-z0-9]+)$/i.exec(String(nome || ""))?.[1] || "").toLowerCase();

const NAV = "application/atom+xml;profile=opds-catalog;kind=navigation";
const ACQ = "application/atom+xml;profile=opds-catalog;kind=acquisition";
const TIPI = [
  ["libri", "Libri"],
  ["fumetti", "Fumetti"],
  ["manga", "Manga"],
];
export const ARRIVATI_KINDLE = 40;

const xml = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    // i caratteri di controllo non stanno in un XML
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const testo = (v) => String(v ?? "").trim();
const perNome = (a, b) => a.localeCompare(b, "it", { sensitivity: "base", numeric: true });

// un nome di file per ogni elenco, sempre lo stesso per la stessa strada
// (raccolta, serie, parte): FNV-1a, che basta a distinguere qualche migliaio
export function impronta(s) {
  let h = 0x811c9dc5;
  for (const c of String(s)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

const numero = (n) => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? String(Math.round(v * 100) / 100).replace(".", ",") : "";
};

// QUALI LIBRI STANNO NEL CATALOGO: quelli col file sul NAS, in un formato
// che il Kindle apre. Una scheda senza file lassu' sul Kindle non si scarica,
// e un libro di una raccolta segnata «Non sul Kindle» (`fuori`, gli id che
// dice `libriFuori`) non c'e' da nessuna parte del catalogo.
export function libriPerKindle(libri, sulNas, fuori = new Set()) {
  const out = [];
  for (const b of libri || []) {
    if (fuori.has(b?.id)) continue;
    const v = b?.id && sulNas?.[b.id];
    if (!FORMATI_KINDLE[estensione(v?.pezzi?.at(-1))]) continue;
    out.push(b);
  }
  return out;
}

// LE COPERTINE LASSU': `<id>_<peso>.<est>`, dove il peso e' quello della
// copertina intera da cui la miniatura e' nata. Si decide sullo STATO del NAS,
// non su un registro di questo dispositivo: il tablet e il computer scrivono
// lo stesso catalogo, e uno che non ricordasse le copertine mandate
// dall'altro le toglierebbe dalle pagine. Una copertina cambiata ha un altro
// peso, quindi un altro nome, e si rimanda.
const tipoImmagine = (nome) => ({ png: "image/png", webp: "image/webp" })[estensione(nome)] || "image/jpeg";
export const nomeCopertina = (id, peso, tipo = "image/jpeg") => `${id}_${peso}.${/png/.test(tipo) ? "png" : /webp/.test(tipo) ? "webp" : "jpg"}`;
export function copertineLassu(elenco = []) {
  const m = new Map();
  for (const v of elenco) {
    const r = /^(.+)_(\d+)\.(?:jpg|png|webp)$/.exec(v?.name || "");
    if (v?.type === "file" && r) m.set(`${r[1]}_${r[2]}`, v.name);
  }
  return m;
}
// quelle da mandare: chi e' nel catalogo, ha una copertina qui, e lassu' non
// c'e' quella di questo peso. Al piu' `max` per giro: la prima volta sono
// tutte, e il giro del NAS non deve restare occupato un'ora.
export const COPERTINE_PER_GIRO = 200;
export function copertineDaMandare(libri, pesi, lassu, max = COPERTINE_PER_GIRO) {
  const out = [];
  for (const b of libri || []) {
    const peso = pesi?.get(b.id);
    if (!peso || lassu?.has(`${b.id}_${peso}`)) continue;
    out.push({ id: b.id, peso });
    if (out.length >= max) break;
  }
  return out;
}
// la copertina da mettere nelle pagine: quella del peso di adesso
export function copertinePerLePagine(libri, pesi, lassu) {
  const m = new Map();
  for (const b of libri || []) {
    const nome = lassu?.get(`${b.id}_${pesi?.get(b.id)}`);
    if (nome) m.set(b.id, nome);
  }
  return m;
}

const STATI = { reading: "In lettura", read: "Letto", abandoned: "Abbandonato" };

// LE PAGINE DEL CATALOGO: Map nome -> XML. L'indice porta ai tre tipi, a
// «Stai leggendo» e agli ultimi arrivati; ogni tipo alle sue raccolte (come
// lo scaffale), una raccolta divisa in serie alle sue serie, una serie divisa
// in parti alle sue parti; in fondo i volumi, in ordine di lettura.
export function pagineDelCatalogo(libri, sulNas, { base, casa = [], copertine = new Map(), stato = () => "unread", progresso = () => 0, fuori } = {}) {
  const dentro = libriPerKindle(libri, sulNas, fuori);
  const tipi = tipiDi(libri || []);
  const cartella = [...casa, CARTELLA_KINDLE];
  const via = (pezzi) => new URL(urlNas(base, pezzi)).pathname;
  const pagina = (nome) => via([...cartella, nome]);
  const pagine = new Map();

  const intesta = (id, titolo, tipo, figli) =>
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opds="http://opds-spec.org/2010/catalog">',
      `<id>urn:book-companion:${xml(id)}</id>`,
      `<title>${xml(titolo)}</title>`,
      `<link rel="start" href="${xml(pagina(INDICE))}" type="${NAV}" />`,
      `<link rel="self" href="${xml(pagina(id))}" type="${tipo}" />`,
      ...figli,
      "</feed>",
      "",
    ].join("\n");

  const voceElenco = (nome, titolo, sotto) =>
    [
      "<entry>",
      `<title>${xml(titolo)}</title>`,
      `<id>urn:book-companion:${xml(nome)}</id>`,
      sotto ? `<content type="text">${xml(sotto)}</content>` : "",
      `<link rel="subsection" href="${xml(pagina(nome))}" type="${NAV}" />`,
      "</entry>",
    ]
      .filter(Boolean)
      .join("\n");

  const voceLibro = (b, { conNumero = false } = {}) => {
    const v = sulNas[b.id];
    const nomeFile = v.pezzi.at(-1);
    const n = conNumero ? numero(b.sagaOrder) : "";
    const titolo = `${n ? `${n} · ` : ""}${testo(b.title) || nomeFile}`;
    const s = stato(b.id);
    const p = Math.round((Number(progresso(b.id)) || 0) * 100);
    const dove = [testo(b.saga), testo(b.series) && testo(b.series) !== testo(b.saga) ? testo(b.series) : "", numero(b.sagaOrder) ? `n. ${numero(b.sagaOrder)}` : ""].filter(Boolean).join(" · ");
    const righe = [dove, STATI[s] ? `${STATI[s]}${s === "reading" && p > 0 ? ` · ${p}%` : ""}` : "", typeof b.sinossi === "string" && b.sinossi ? senzaEtichetta(b.sinossi) : ""].filter(Boolean);
    const cop = copertine.get(b.id);
    const immagine = cop ? via([...cartella, COPERTINE_KINDLE, cop]) : null;
    const est = estensione(nomeFile);
    return [
      "<entry>",
      `<title>${xml(titolo)}</title>`,
      `<id>urn:book-companion:libro:${xml(b.id)}</id>`,
      testo(b.author) ? `<author><name>${xml(testo(b.author))}</name></author>` : "",
      righe.length ? `<content type="text">${xml(righe.join("\n"))}</content>` : "",
      immagine ? `<link rel="http://opds-spec.org/image" href="${xml(immagine)}" type="${tipoImmagine(cop)}" />` : "",
      immagine ? `<link rel="http://opds-spec.org/image/thumbnail" href="${xml(immagine)}" type="${tipoImmagine(cop)}" />` : "",
      `<link rel="http://opds-spec.org/acquisition" href="${xml(via(v.pezzi))}" type="${FORMATI_KINDLE[est]}"${v.byte ? ` length="${Number(v.byte)}"` : ""} />`,
      "</entry>",
    ]
      .filter(Boolean)
      .join("\n");
  };

  const quanti = (n) => (n === 1 ? "1 volume" : `${n} volumi`);
  // un elenco di volumi, o di sotto-elenchi quando la strada si divide
  const nodo = (nome, titolo, n) => {
    // una raccolta con una serie sola divisa in parti porta dritta alle parti
    if (n.figli?.length === 1 && n.figli[0].figli) return nodo(nome, titolo, n.figli[0]);
    if (n.figli?.length > 1) {
      pagine.set(
        nome,
        intesta(
          nome,
          titolo,
          NAV,
          n.figli.map((f, i) => {
            const sotto = `${nome.replace(/\.xml$/, "")}-${impronta(`${i}|${f.nome}`)}.xml`;
            nodo(sotto, f.nome, f);
            return voceElenco(sotto, f.nome, quanti(f.libri.length));
          })
        )
      );
    } else pagine.set(nome, intesta(nome, titolo, ACQ, n.libri.map((b) => voceLibro(b, { conNumero: n.numeri }))));
  };

  const indice = [];
  for (const [tipo, etichetta] of TIPI) {
    const suoi = dentro.filter((b) => tipoDi(b, tipi) === tipo);
    if (!suoi.length) continue;
    const ripiani = disponi(suoi, null, "auto", null, parteDellaGuida);
    const voci = [];
    for (const r of ripiani) {
      const soli = r.id === SOLI;
      const libriR = soli ? [...r.libri].sort((a, b) => perNome(testo(a.author), testo(b.author)) || perNome(testo(a.title), testo(b.title))) : r.libri;
      const figli = (r.cicli || []).map((c) => ({
        nome: c.nome ?? "Volumi a sé",
        libri: c.libri,
        numeri: true,
        figli: c.parti?.length > 1 ? c.parti.map((p) => ({ nome: p.nome ?? "Fuori dal percorso", libri: p.libri, numeri: true })) : null,
      }));
      const nome = `${tipo}-${impronta(`${r.tipo}|${r.id}`)}.xml`;
      nodo(nome, r.nome, { libri: libriR, figli, numeri: r.tipo === "saga" });
      voci.push(voceElenco(nome, r.nome, [r.autore, quanti(r.libri.length)].filter(Boolean).join(" · ")));
    }
    pagine.set(`${tipo}.xml`, intesta(`${tipo}.xml`, etichetta, NAV, voci));
    indice.push(voceElenco(`${tipo}.xml`, etichetta, quanti(suoi.length)));
  }

  const leggendo = dentro.filter((b) => stato(b.id) === "reading");
  if (leggendo.length) {
    pagine.set("leggendo.xml", intesta("leggendo.xml", "Stai leggendo", ACQ, leggendo.map((b) => voceLibro(b))));
    indice.unshift(voceElenco("leggendo.xml", "Stai leggendo", quanti(leggendo.length)));
  }
  const arrivati = dentro.filter((b) => Number(b.addedAt) > 0).sort((a, b) => Number(b.addedAt) - Number(a.addedAt)).slice(0, ARRIVATI_KINDLE);
  if (arrivati.length) {
    pagine.set("arrivati.xml", intesta("arrivati.xml", "Ultimi arrivati", ACQ, arrivati.map((b) => voceLibro(b))));
    indice.push(voceElenco("arrivati.xml", "Ultimi arrivati", quanti(arrivati.length)));
  }
  pagine.set(INDICE, intesta(INDICE, "Book Companion", NAV, indice));
  return pagine;
}

// il capitolo della guida, come lo scaffale e la sala
export const parteDellaGuida = (b) => capitoloDi(riconosci({ title: b.title, author: b.author, saga: b.saga }));

// QUALI PAGINE RISCRIVERE: quelle cambiate dall'ultima volta che questo
// dispositivo le ha scritte (`fatte`: nome -> impronta), nell'ordine in cui
// `pagineDelCatalogo` le ha fatte: l'indice per ultimo, cosi' non porta mai
// a una pagina che lassu' non c'e' ancora. Una
// pagina che non serve piu' resta lassu': il NAS non cancella, e nessuno ci
// porta.
export function pagineDaScrivere(pagine, fatte = {}) {
  return [...pagine.keys()].filter((n) => fatte[n] !== impronta(pagine.get(n)));
}

// LE COPERTINE DI UNA CARTELLA DEL NAS, mandate quelle che mancano: le
// prepara chi chiama (`prepara`), un intoppo e' di quella copertina, un NAS
// che non lascia scrivere ferma il giro. Torna quelle che lassu' ci sono.
export async function mandaLeCopertine(cartella, libri, { elenca, carica, pesi = new Map(), prepara, max = COPERTINE_PER_GIRO } = {}) {
  const esito = { lassu: new Map(), copertine: 0, mancate: 0, chiuso: false };
  try {
    esito.lassu = copertineLassu(await elenca(cartella));
  } catch (e) {
    if (e?.motivo !== "manca") throw e;
  }
  for (const { id, peso } of copertineDaMandare(libri, pesi, esito.lassu, max)) {
    try {
      const blob = await prepara(id);
      if (!blob) continue;
      const nome = nomeCopertina(id, peso, blob.type);
      await carica([...cartella, nome], blob);
      esito.lassu.set(`${id}_${peso}`, nome);
      esito.copertine++;
    } catch (e) {
      esito.mancate++;
      if (e?.motivo === "solaLettura") return { ...esito, chiuso: true };
    }
  }
  return esito;
}

// LA SCRITTURA: le copertine che mancano lassu', poi le pagine cambiate. Le
// copertine le prepara chi chiama (`miniatura`: la miniatura dello scaffale,
// dal browser); un intoppo e' di quella copertina o di quella pagina, un NAS
// che non lascia scrivere ferma il giro. Torna le impronte delle pagine
// scritte, da ricordare.
export async function scriviIlCatalogo(base, casa, libri, sulNas, { elenca, carica, pesi = new Map(), miniatura, fatte = {}, stato, progresso, fuori, max = COPERTINE_PER_GIRO } = {}) {
  const cartella = [...casa, CARTELLA_KINDLE];
  const dentro = libriPerKindle(libri, sulNas, fuori);
  const cop = await mandaLeCopertine([...cartella, COPERTINE_KINDLE], dentro, { elenca, carica, pesi, prepara: miniatura, max });
  const esito = { copertine: cop.copertine, pagine: 0, mancate: cop.mancate, chiuso: cop.chiuso, fatte: { ...fatte } };
  if (cop.chiuso) return esito;
  const lassu = cop.lassu;
  const pagine = pagineDelCatalogo(libri, sulNas, { base, casa, copertine: copertinePerLePagine(dentro, pesi, lassu), stato, progresso, fuori });
  for (const nome of pagineDaScrivere(pagine, fatte)) {
    const corpo = pagine.get(nome);
    try {
      await carica([...cartella, nome], new Blob([corpo], { type: "application/atom+xml" }));
      esito.fatte[nome] = impronta(corpo);
      esito.pagine++;
    } catch (e) {
      esito.mancate++;
      if (e?.motivo === "solaLettura") return { ...esito, chiuso: true };
      // senza l'indice nuovo il catalogo resta quello di prima: va bene
    }
  }
  return esito;
}

export const CHIAVE_KINDLE = "bc_kindle";
export function leggiFatte(st = globalThis.localStorage) {
  try {
    const j = JSON.parse(st?.getItem(CHIAVE_KINDLE) || "null");
    return j && typeof j === "object" ? j : {};
  } catch {
    return {};
  }
}
export function salvaFatte(fatte, st = globalThis.localStorage) {
  try {
    st?.setItem(CHIAVE_KINDLE, JSON.stringify(fatte || {}));
  } catch {
    /* senza memoria si riscrive tutto la prossima volta */
  }
}
