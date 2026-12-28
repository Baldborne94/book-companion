// I DIZIONARI DEL 40K SUL KINDLE (chiesto dal lettore: Lexicanum «e anche il
// fandom 40K»). Le voci scaricate nell'app (`lexicanum.js`) diventano due
// dizionari StarDict (`stardict.js`) che l'app scrive sul NAS
// (`_Kindle/dizionari/<cartella>/`), e il plugin per KOReader li mette in
// `data/dict`: toccando un nome sul Kindle, la voce.
//
// I VELI COME NELL'APP (scelto dal lettore): su Lexicanum un paragrafo che
// cita un libro che non hai letto non c'e', e al suo posto una riga dice da
// dove viene («nascosto: da «Horus Rising», che non hai letto»); Fandom non
// cita le fonti paragrafo per paragrafo, e la voce c'e' intera solo se hai
// letto tutti i libri delle sue fonti, se no una riga dice quali mancano. Il
// riquadro dei dati di Lexicanum non cita fonti, e nell'app sta velato: qui
// non c'e'. Un dizionario e' uno solo per tutti i libri, quindi il velo non
// guarda il libro che hai in mano ma cosa hai letto (`giudiceDelKindle`): un
// libro del 40K non letto, tuo o di una guida, vela; una fonte che non si
// riconosce si legge, come nell'app. Il dizionario si rifa' quando cambia
// cosa hai letto (`chiaveDelDizionario`).
import { dizionarioStarDict } from "./stardict.js";
import { LEXICANUM, FANDOM, velaVoce, avvisoVoce, pezzi, stessoTitolo, del40k, chiave as chiaveDi, QUARANTAK } from "./lexicanum.js";
import { riconosci } from "./sagaBooks.js";
import { impronta, CARTELLA_KINDLE } from "./catalogoKindle.js";

export const VERSIONE_DIZIONARI = 1;
export const CARTELLA_DIZIONARI = "dizionari";
export const MANIFESTO = "versione.json";
export const CHIAVE_FATTI = "bc_kindle_dizionari";
// le voci lette da IndexedDB per volta: una pagina si scrive fra due letture
const PER_PAGINA = 300;
export const DIZIONARI = [
  { wiki: LEXICANUM, cartella: "bookcompanion-lexicanum", nome: "Lexicanum (Book Companion)" },
  { wiki: FANDOM, cartella: "bookcompanion-fandom", nome: "Fandom 40K (Book Companion)" },
];

// CHI VELA. `null` se la fonte si legge, se no il perche'
export function giudiceDelKindle(libri, { statusOf, riconosci: ric = riconosci } = {}) {
  const miei = libri
    .filter((b) => b && del40k(b))
    .map((b) => ({ b, guida: ric({ title: b.title, author: b.author })?.titolo || null }));
  const visti = new Map();
  return (fonte) => {
    const t = fonte?.t;
    if (visti.has(t)) return visti.get(t);
    const guida = ric({ title: t });
    const mio = miei.find((m) => stessoTitolo(m.b.title, t) || (guida?.titolo && m.guida === guida.titolo));
    let perche = null;
    if (mio) perche = statusOf(mio.b.id) === "read" ? null : `da «${mio.b.title}», che non hai letto`;
    else if (guida && guida.sagaOrder != null && QUARANTAK.test(guida.saga || "")) perche = `da «${guida.titolo}», che non hai letto`;
    visti.set(t, perche);
    return perche;
  };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// il testo coi link e i corsivi del wiki: un link porta alla sua voce
// (`bword://`, che KOReader cerca nello stesso dizionario)
export function inLinea(x) {
  return pezzi(x)
    .map((p) => {
      let h = esc(p.s);
      if (p.l) h = `<a href="bword://${esc(p.l)}">${h}</a>`;
      return p.i ? `<i>${h}</i>` : h;
    })
    .join("");
}

const nascosto = (perche, n) => `<p><i>— ${n > 1 ? `${n} paragrafi nascosti` : "nascosto"}: ${esc(perche)}</i></p>`;

function blocco(b) {
  if (b.h) return `<h${b.l > 2 ? 5 : 4}>${esc(b.h)}</h${b.l > 2 ? 5 : 4}>`;
  if (b.q) return `<blockquote><i>${inLinea(b.q)}</i>${b.di ? `<br/>— ${inLinea(b.di)}` : ""}</blockquote>`;
  if (b.tab) {
    const righe = b.tab.map((r, i) => `<tr>${r.map((c) => (i === 0 && b.th ? `<th>${inLinea(c)}</th>` : `<td>${inLinea(c)}</td>`)).join("")}</tr>`);
    return `<table>${b.c ? `<caption>${inLinea(b.c)}</caption>` : ""}${righe.join("")}</table>`;
  }
  return `<p>${b.li ? "• " : ""}${inLinea(b.x)}</p>`;
}

const riquadro = (ib) => `<table>${ib.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${inLinea(v)}</td></tr>`).join("")}</table>`;

// LA VOCE IN HTML. Su Lexicanum i blocchi velati di seguito per lo stesso
// motivo stanno in una riga sola
export function htmlDellaVoce(voce, { wiki, giudice }) {
  if (wiki.id === FANDOM.id) {
    const { motivi, senzaFonti } = avvisoVoce(voce, giudice);
    if (motivi.length) return `<p><i>Voce nascosta, dalle sue fonti: ${esc(motivi.join("; "))}.</i></p>`;
    const corpo = (voce.p || []).map(blocco).join("");
    const dati = voce.ib?.length ? riquadro(voce.ib) : "";
    return `${senzaFonti ? "<p><i>Fandom non dice le fonti di questa voce: può anticipare libri che non hai letto.</i></p>" : ""}${dati}${corpo}`;
  }
  const fuori = [];
  let velo = null;
  let quanti = 0;
  const chiudi = () => {
    if (velo) fuori.push(nascosto(velo, quanti));
    velo = null;
    quanti = 0;
  };
  for (const b of velaVoce(voce, giudice)) {
    if (b.v) {
      if (b.v !== velo) chiudi();
      velo = b.v;
      quanti++;
      continue;
    }
    chiudi();
    fuori.push(blocco(b));
  }
  chiudi();
  return fuori.join("");
}

// IL DIZIONARIO DI UN WIKI. `pagine`: le pagine di record come stanno in
// `aux` (`[chiave, valore]`, `vociAuxPrefisso`), lette una alla volta: la
// voce si scrive e si dimentica. Un rinvio diventa un altro nome della voce a
// cui arriva, seguendo altri rinvii (al piu' quattro salti, come `voceLore`).
// Torna { file: { nome: Blob }, voci, sinonimi }
export async function scriviDizionario(d, pagine, { giudice, data = "" }) {
  const sd = dizionarioStarDict({
    nome: d.nome,
    base: d.cartella,
    descrizione: `Le voci di ${d.wiki.nome} scaricate in Book Companion, senza quel che viene dai libri che non hai letto.`,
    data,
  });
  const titoli = new Map();
  const rinvii = new Map();
  const n = d.wiki.prefisso.length;
  for await (const pagina of pagine) {
    for (const [k, v] of pagina) {
      const c = String(k).slice(n);
      if (v.r) {
        rinvii.set(c, v);
        continue;
      }
      const html = v.selezione ? "<p><i>Voce nascosta · consulta il profilo senza anticipazioni.</i></p>" : htmlDellaVoce(v, { wiki: d.wiki, giudice });
      if (html && sd.voce(v.t, html)) titoli.set(c, v.t);
    }
  }
  for (const v of rinvii.values()) {
    let c = chiaveDi(v.r);
    for (let salti = 0; salti < 4 && rinvii.has(c); salti++) c = chiaveDi(rinvii.get(c).r);
    const arrivo = titoli.get(c);
    if (arrivo) sd.sinonimo(v.t, arrivo);
  }
  return sd.fine();
}

// QUANDO RIFARLO: il wiki scaricato (il suo cartellino) e quel che hai letto
// fra i libri del 40K. Lo stesso stato da' la stessa chiave
export function chiaveDelDizionario(meta, libri, statusOf) {
  const letti = libri
    .filter((b) => b && del40k(b))
    .map((b) => `${b.id}|${b.title}|${statusOf(b.id) === "read" ? 1 : 0}`)
    .sort();
  return impronta(JSON.stringify([VERSIONE_DIZIONARI, meta?.quando || 0, meta?.voci || 0, letti]));
}

// IL MANIFESTO, scritto per ultimo accanto ai file: il plugin lo legge per
// sapere se il dizionario e' cambiato e quanto deve pesare ogni file
export const manifesto = (versione, file, selezione = false) =>
  JSON.stringify({ versione, ...(selezione ? { selezione } : {}), file: Object.entries(file).map(([nome, blob]) => ({ nome, peso: blob.size })) });

// LE PAGINE DI UN WIKI dal deposito (`vociAuxPrefisso`), una alla volta
export async function* pagineDelWiki(prefisso, leggiPagina, quanti = PER_PAGINA) {
  let dopo = null;
  for (;;) {
    const pagina = await leggiPagina(prefisso, { dopo, quanti });
    if (!pagina.length) return;
    yield pagina;
    if (pagina.length < quanti) return;
    dopo = pagina[pagina.length - 1][0];
  }
}

const leggiJson = (st, k) => {
  try {
    return JSON.parse(st?.getItem(k) || "null") || {};
  } catch {
    return {};
  }
};

// I termini degli articoli aiutano il PC a scegliere i passi già letti.
// Nessun paragrafo non filtrato entra in StarDict o nel manifesto del Kindle.
export function temiVoce(v) {
  const campi = (v.ib?.c || (Array.isArray(v.ib) ? v.ib : [])).flat().concat((v.p || []).slice(0, 20).map(b => b.x || b.h));
  const termini = new Set();
  for (const x of campi) {
    for (const p of pezzi(x)) {
      for (const w of p.s.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []) {
        if (w.length <= 32) termini.add(w);
        if (termini.size >= 100) return [...termini].sort();
      }
    }
  }
  return [...termini].sort();
}

async function indicePC(d, leggiPagina) {
  const parti = [];
  for await (const pagina of pagineDelWiki(d.wiki.prefisso, leggiPagina)) {
    const righe = [];
    for (const [, v] of pagina) {
      if (!v.t || v.r) continue;
      const temi = temiVoce(v);
      const dati = (v.ib?.c || []).filter(([k]) => /^(primarch|(?:old )?home ?world)$/i.test(k))
        .map(([k, x]) => [k, pezzi(x).map(p => p.s).join("").slice(0, 60)]);
      if (temi.length) righe.push(JSON.stringify([v.t, temi, dati]));
    }
    if (righe.length) parti.push(righe.join("\n") + "\n");
  }
  return new Blob(parti, { type: "application/x-ndjson" });
}

// IL GIRO, alla fine di ogni giro del NAS. Un dizionario si scrive solo per
// un wiki sceso intero su questo dispositivo (cartellino, nessuno
// scaricamento a meta') e solo se la sua chiave e' cambiata da quella che
// questo dispositivo ha visto; se lassu' c'e' gia' (l'ha scritto l'altro
// dispositivo) non si riscrive. I file prima, il manifesto per ultimo: il
// plugin non vede mai un dizionario a meta'. Un intoppo e' di quel
// dizionario. Torna quanti dizionari ha scritto.
export async function scriviIDizionari(casa, { libri, statusOf, leggiAux, leggiPagina, carica, leggiLassu, data = "", st = globalThis.localStorage }) {
  const fatti = leggiJson(st, CHIAVE_FATTI);
  let scritti = 0;
  let giudice = null;
  for (const d of DIZIONARI) {
    try {
      const meta = await leggiAux(d.wiki.meta);
      const giro = await leggiAux(d.wiki.giro);
      // Anche un download interrotto può aiutare il PC. Mai sostituire
      // l'indice completo o il dizionario con una copia parziale.
      const stato = giro || meta;
      if (stato?.voci) {
        const tipo = giro || meta?.selezione ? "parziale" : "completo";
        const id = "temi2-" + d.wiki.id + "-" + tipo;
        const versionePC = [stato.quando || stato.iniziato, stato.voci].join("-");
        if (fatti[id] !== versionePC) {
          try {
            const blob = await indicePC(d, leggiPagina);
            if (blob.size) {
              await carica([...casa, CARTELLA_KINDLE, CARTELLA_DIZIONARI, d.cartella, tipo + ".ndjson"], blob);
              fatti[id] = versionePC;
              st?.setItem(CHIAVE_FATTI, JSON.stringify(fatti));
            }
          } catch {
            // L'indice per il PC è indipendente dai file StarDict.
          }
        }
      }
      if (!meta?.voci || giro) continue;
      const versione = chiaveDelDizionario(meta, libri, statusOf);
      if (fatti[d.cartella] === versione) continue;
      const dove = [...casa, CARTELLA_KINDLE, CARTELLA_DIZIONARI, d.cartella];
      const lassu = await leggiLassu([...dove, MANIFESTO]).catch(() => null);
      if (meta.selezione && lassu && !lassu.selezione) continue;
      if (lassu?.versione !== versione) {
        giudice = giudice || giudiceDelKindle(libri, { statusOf });
        const { file } = await scriviDizionario(d, pagineDelWiki(d.wiki.prefisso, leggiPagina), { giudice, data });
        for (const [nome, blob] of Object.entries(file)) await carica([...dove, nome], blob);
        await carica([...dove, MANIFESTO], new Blob([manifesto(versione, file, meta.selezione)], { type: "application/json" }));
        scritti++;
      }
      fatti[d.cartella] = versione;
      try {
        st?.setItem(CHIAVE_FATTI, JSON.stringify(fatti));
      } catch {
        /* al giro dopo si guarda il manifesto lassu' */
      }
    } catch {
      /* quel dizionario al giro dopo */
    }
  }
  return scritti;
}
