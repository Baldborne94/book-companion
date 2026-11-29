// IL NAS E L'APP SI TENGONO IN PARI (chiesto dal lettore: «se aggiungo o
// tolgo volumi o altro ci sia aggiornamento tra nas e app e viceversa», e il
// numero «dipende da dove viene l'ultima modifica»). Qui la prima meta': dal
// NAS all'app. Le decisioni stanno tutte qui, senza rete: si provano in Node.
//
// SI DECIDE SULLO STATO, confrontando il NAS di adesso con quello dell'ultima
// volta che questo dispositivo l'ha guardato (`bc_nas_libri`: il percorso di
// ogni scheda e i file visti). Un file che stava altrove e' stato spostato
// sul NAS; uno che c'e' adesso e prima no e' nuovo; una scheda che c'era e
// non c'e' piu' e' sparita. Un file non dice quando e' stato spostato (lo
// spostamento non cambia la sua data): dove anche la scheda e' cambiata dopo
// l'ultimo sguardo, decide la data della cartella in cui il file e' arrivato
// (`mtime`, che lo spostamento aggiorna) contro l'ora della scheda.
//
// La prima volta (nessun ricordo dei file) niente e' nuovo: i file senza
// scheda di prima restano dove li dice il controllo, col loro tasto.
import { sagaDallaCartella, numeroDalNome, CARTELLE } from "./casa.js";
import { sagaDalTitolo } from "./sagaDalTitolo.js";
import { nomeInBiblioteca } from "./sagaBooks.js";

const chiave = (pezzi) => (pezzi || []).join("/");
const percorso = (casa, f) => [...(casa || []), ...(f.cartelle || []), f.nome];
const testo = (v) => String(v || "").trim();
const TIPO_DELLA_CARTELLA = { [CARTELLE.fumetti.toLowerCase()]: "fumetti", [CARTELLE.manga.toLowerCase()]: "manga" };
const SEZIONI = new Set([CARTELLE.libri, CARTELLE.fumetti, CARTELLE.manga].map((c) => c.toLowerCase()));
const nascosta = (cartelle) => (cartelle || []).some((c) => String(c).startsWith("_"));

// il numero che il nome di un file dice: «Kingdom v12 (2020)», «v12», «03»
export function numeroDelFile(nome) {
  const senza = String(nome || "").replace(/\.[a-z0-9]{2,5}$/i, "");
  return sagaDalTitolo({ title: senza, fileName: nome, fileType: /\.(cbz|cbr)$/i.test(nome) ? "cbz" : undefined })?.sagaOrder ?? numeroDalNome(nome);
}

// COSA DICE LA CARTELLA DI UNA SCHEDA: il tipo (Fumetti, Manga), la saga e la
// serie, come `casaDelVolume` li scrive. Solo i campi che cambiano.
function campiDallaCartella(b, cartelle, tipo, libri) {
  const [sez] = cartelle || [];
  if (!SEZIONI.has(testo(sez).toLowerCase()) || nascosta(cartelle)) return {};
  const campi = {};
  const tipoNuovo = TIPO_DELLA_CARTELLA[testo(sez).toLowerCase()];
  if (tipoNuovo && tipoNuovo !== tipo) campi.tipo = tipoNuovo;
  const c = sagaDallaCartella(cartelle);
  if (c) {
    const saga = nomeInBiblioteca(c.saga, libri);
    if (testo(b.saga).toLowerCase() !== saga.toLowerCase()) campi.saga = saga;
    // la serie che si chiama come la saga non ha una cartella sua: resta
    const serie = c.ciclo || (testo(b.series).toLowerCase() === saga.toLowerCase() ? testo(b.series) : "");
    if (testo(b.series) !== serie) campi.series = serie;
    if (b.sagaTolta) campi.sagaTolta = false;
  } else if (testo(b.saga)) {
    // nella cartella del tipo, fuori da ogni saga: un volume a se', tolto come a mano
    Object.assign(campi, { saga: "", series: "", sagaTolta: true });
  }
  return campi;
}

// `esito` e' quello di `controllaDisco` sui file del NAS (`file`), `casa` i
// pezzi del percorso fino a «book-companion», `memoria` quella di
// `leggiLibriSulNas`. Torna i cambi da scrivere nelle schede, i file nuovi da
// far entrare, le schede sparite e la memoria da salvare.
export function allineaDalNas({ libri = [], esito, file = [], casa = [], memoria = {}, tipoDi = () => "libri", schedaAt = () => 0 } = {}) {
  const prima = memoria?.libri || {};
  const vistiPrima = Array.isArray(memoria?.file) ? new Set(memoria.file) : null;
  const quando = Number(memoria?.quando) || 0;
  const perId = new Map(libri.map((b) => [b.id, b]));

  const coppie = new Map();
  for (const v of [...(esito?.aPosto || []), ...(esito?.daSpostare || [])]) if (v?.libro?.id && v.file) coppie.set(v.libro.id, v.file);

  // UN FILE RINOMINATO SUL NAS: la sua scheda non lo trova piu' per nome, e
  // lui sembra senza scheda. Stesso peso dell'ultima volta, e uno solo fra i
  // senza scheda: e' lui (senza, diventerebbe una scheda nuova accanto alla
  // vecchia, segnata sparita)
  const senza = (esito?.senzaScheda || []).filter((f) => !nascosta(f.cartelle));
  const perPeso = new Map();
  for (const f of senza) perPeso.set(f.byte, perPeso.has(f.byte) ? null : f);
  const persi = Object.keys(prima).filter((id) => perId.has(id) && !coppie.has(id));
  const pesiPersi = new Map();
  for (const id of persi) pesiPersi.set(prima[id].byte, pesiPersi.has(prima[id].byte) ? null : id);
  const ritrovati = new Set();
  for (const [byte, id] of pesiPersi) {
    const f = byte > 0 && id ? perPeso.get(byte) : null;
    if (f) {
      coppie.set(id, f);
      ritrovati.add(f);
    }
  }

  const cambi = [];
  for (const [id, f] of coppie) {
    const b = perId.get(id);
    const ora = percorso(casa, f);
    const prec = prima[id]?.pezzi;
    let campi = {};
    if (!prec || chiave(prec) === chiave(ora)) {
      // il NAS non e' cambiato (o non lo si era mai visto): solo la scheda
      // senza saga nella cartella di una saga (`daRaccogliere`), che non perde
      // niente di scritto. Il resto, se la scheda dice un'altra casa, e' un
      // cambio dell'app: tocca a lei portarlo sul NAS
      if (!testo(b.saga) && !b.sagaTolta) campi = campiDallaCartella(b, f.cartelle, tipoDi(b), libri);
    } else {
      // il NAS e' cambiato; anche la scheda, dopo l'ultimo sguardo? allora
      // vince il piu' recente, e senza la data della cartella la scheda
      const conteso = schedaAt(id) > quando;
      const vinceNas = !conteso || (Number(f.quando) > 0 && Number(f.quando) > schedaAt(id));
      if (vinceNas) {
        const cartellePrima = prec.slice(casa.length, -1);
        if (chiave(cartellePrima) !== chiave(f.cartelle)) campi = campiDallaCartella(b, f.cartelle, tipoDi(b), libri);
        const nPrima = numeroDelFile(prec.at(-1));
        const nOra = prec.at(-1) !== f.nome ? numeroDelFile(f.nome) : null;
        if (nOra != null && nOra !== nPrima && nOra !== b.sagaOrder) campi.sagaOrder = nOra;
      }
    }
    if (Object.keys(campi).length) cambi.push({ id, titolo: b.title, campi, da: prec || null, a: ora });
  }

  // I NUOVI: file che l'ultima volta non c'erano, e che nessuna scheda tiene
  const nuovi = vistiPrima ? senza.filter((f) => !ritrovati.has(f) && !vistiPrima.has(chiave(percorso(casa, f)))) : [];

  // GLI SPARITI: c'erano l'ultima volta, adesso no. La scheda resta (scelto
  // dal lettore), e si ricorda dove stava finche' il file non torna
  const spariti = { ...(memoria?.spariti || {}) };
  for (const id of Object.keys(spariti)) if (coppie.has(id) || !perId.has(id)) delete spariti[id];
  // (una scheda gia' sparita non sta piu' fra i libri della memoria: si dice una volta)
  const appenaSpariti = persi.filter((id) => !coppie.has(id));
  for (const id of appenaSpariti) spariti[id] = prima[id].pezzi;

  const libriSulNas = {};
  for (const [id, f] of coppie) libriSulNas[id] = { pezzi: percorso(casa, f), byte: f.byte || 0 };
  return {
    cambi,
    nuovi,
    spariti: appenaSpariti.map((id) => ({ id, titolo: perId.get(id)?.title || "", pezzi: spariti[id] })),
    memoria: { libri: libriSulNas, spariti, file: (file || []).map((f) => chiave(percorso(casa, f))) },
  };
}

// i cambi sulle schede: solo i campi detti, la scheda di adesso
export function conICambi(libri, cambi) {
  const per = new Map((cambi || []).map((c) => [c.id, c.campi]));
  return (libri || []).map((b) => (per.has(b.id) ? { ...b, ...per.get(b.id) } : b));
}

// la memoria da salvare se i nuovi non sono entrati (un altro lavoro in
// corso, un guasto): restano «non visti», e al prossimo sguardo tornano nuovi
export function senzaINuovi(memoria, nuovi, casa = []) {
  const fuori = new Set((nuovi || []).map((f) => chiave(percorso(casa, f))));
  return { ...memoria, file: (memoria?.file || []).filter((p) => !fuori.has(p)) };
}

// LA FRASE DEL GIRO: cosa e' cambiato, in una riga. Niente da dire, niente frase
export function fraseAllineamento({ cambi = [], entrati = 0, spariti = [] } = {}) {
  const parti = [];
  if (entrati) parti.push(entrati === 1 ? "un volume nuovo" : `${entrati} volumi nuovi`);
  if (cambi.length) parti.push(cambi.length === 1 ? `«${cambi[0].titolo}» spostato` : `${cambi.length} volumi spostati o rinominati`);
  if (spariti.length) parti.push(spariti.length === 1 ? `«${spariti[0].titolo}» non è più sul NAS` : `${spariti.length} volumi non sono più sul NAS`);
  return parti.length ? `Dal NAS: ${parti.join(", ")}.` : "";
}
