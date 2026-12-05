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
import { sagaDallaCartella, numeroDalNome, CARTELLE, casaDelVolume } from "./casa.js";
import { nomeSicuro } from "./hdd.js";
import { ELIMINATI } from "./disco.js";
import { sagaDalTitolo } from "./sagaDalTitolo.js";
import { nomeInBiblioteca, nucleoSerie } from "./sagaBooks.js";

const chiave = (pezzi) => (pezzi || []).join("/");
const percorso = (casa, f) => [...(casa || []), ...(f.cartelle || []), f.nome];
const testo = (v) => String(v || "").trim();
const TIPO_DELLA_CARTELLA = { [CARTELLE.fumetti.toLowerCase()]: "fumetti", [CARTELLE.manga.toLowerCase()]: "manga" };
const SEZIONI = new Set([CARTELLE.libri, CARTELLE.fumetti, CARTELLE.manga].map((c) => c.toLowerCase()));
const nascosta = (cartelle) => (cartelle || []).some((c) => String(c).startsWith("_"));

// DALL'APP AL NAS: la cartella che la scheda vuole (`casaDelVolume`, la
// regola di «Riordina»), il nome dal titolo, il numero cambiato nel nome
export const casaVoluta = (b, tipo) => casaDelVolume(b, tipo).map(nomeSicuro);
const estensione = (nome) => (/\.[a-z0-9]{2,5}$/i.exec(nome || "")?.[0] || "");
export const nomeDalTitolo = (titolo, vecchio) => `${nomeSicuro(testo(titolo))}${estensione(vecchio)}`;
// il numero nel nome si cambia solo dove il nome lo dice («Kingdom v12» →
// «Kingdom v13», «0012» → «0013»), mai dentro un altro numero («2012»)
export function conNumero(nome, prima, dopo) {
  if (numeroDelFile(nome) !== prima) return null;
  const est = estensione(nome);
  const base = est ? nome.slice(0, -est.length) : nome;
  const m = new RegExp(`(^|[^0-9])(0*)${prima}(?![0-9])`).exec(base);
  if (!m) return null;
  const cifre = String(dopo).padStart(m[2].length + String(prima).length, "0");
  return `${base.slice(0, m.index)}${m[1]}${cifre}${base.slice(m.index + m[0].length)}${est}`;
}
// dove va un volume tolto dall'app: nel cestino del lettore, con le sue cartelle
export const nelCestino = (pezzi, casa = []) => [...casa, ELIMINATI, ...pezzi.slice(casa.length)];
// un nome gia' preso non si copre: «nome (2)», «nome (3)»…
export function nomeLibero(pezzi, presi) {
  const nome = pezzi.at(-1);
  const est = estensione(nome);
  const base = est ? nome.slice(0, -est.length) : nome;
  for (let n = 1; n < 50; n++) {
    const prova = [...pezzi.slice(0, -1), n === 1 ? nome : `${base} (${n})${est}`];
    if (!presi.has(chiave(prova))) return prova;
  }
  return null;
}

// il numero che il nome di un file dice: «Kingdom v12 (2020)», «v12», «03»
export function numeroDelFile(nome) {
  const senza = String(nome || "").replace(/\.[a-z0-9]{2,5}$/i, "");
  return sagaDalTitolo({ title: senza, fileName: nome, fileType: /\.(cbz|cbr)$/i.test(nome) ? "cbz" : undefined })?.sagaOrder ?? numeroDalNome(nome);
}

// il file sta una cartella sotto la serie della sua scheda
function sottoLaSuaSerie(b, cartelle) {
  const c = sagaDallaCartella(cartelle);
  return !!c?.parte && nucleoSerie(c.saga) === nucleoSerie(b.saga) && nucleoSerie(c.ciclo) === nucleoSerie(b.series);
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
    // la cartella e' la serie scritta buona per il disco («Saga: Parte» →
    // «Saga_ Parte»): e' la stessa, e la scheda non si riscrive (un file
    // riordinato dal tablet riscriveva la serie sull'altro dispositivo)
    if (testo(b.series) !== serie && nomeSicuro(testo(b.series)) !== serie) campi.series = serie;
    // e la terza cartella e' la parte dentro la serie, con la stessa regola
    const parte = c.parte || "";
    if (testo(b.parte) !== parte && nomeSicuro(testo(b.parte)) !== parte) campi.parte = parte;
    if (b.sagaTolta) campi.sagaTolta = false;
  } else if (testo(b.saga)) {
    // nella cartella del tipo, fuori da ogni saga: un volume a se', tolto come a mano
    Object.assign(campi, { saga: "", series: "", parte: "", sagaTolta: true });
  }
  return campi;
}

// `esito` e' quello di `controllaDisco` sui file del NAS (`file`), `casa` i
// pezzi del percorso fino a «book-companion», `memoria` quella di
// `leggiLibriSulNas`. Torna i cambi da scrivere nelle schede, i file nuovi da
// far entrare, le schede sparite e la memoria da salvare.
//
// E DALL'APP AL NAS (`daMuovere`, `daCaricare`): quel che la scheda ha
// cambiato dopo l'ultimo sguardo (la memoria ricorda di ogni scheda la casa,
// il titolo e il numero di allora) si porta lassu'. La casa cambiata sposta il
// file nella cartella nuova, il titolo cambiato lo rinomina, il numero
// cambiato cambia il numero nel nome; un volume entrato nell'app dopo l'ultimo
// sguardo, coi byte qui (`qui`), sale nella sua casa. La prima volta niente:
// quel che era gia' fuori posto resta a «Riordina».
export function allineaDalNas({ libri = [], esito, file = [], casa = [], memoria = {}, tipoDi = () => "libri", schedaAt = () => 0, qui = null } = {}) {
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
    // allo stesso posto, con la scheda che non e' cambiata, e' un file che il
    // giro di prima le aveva dato per sbaglio (qui sotto): non e' suo. Il
    // file rinominato sta altrove, e una scheda rinominata nell'app lo dice
    // il titolo ricordato
    const fermo = f && chiave(percorso(casa, f)) === chiave(prima[id].pezzi);
    const cambiata = prima[id].titolo != null && prima[id].titolo !== testo(perId.get(id)?.title);
    if (f && (!fermo || cambiata)) {
      coppie.set(id, f);
      ritrovati.add(f);
    }
  }

  const cambi = [];
  const daMuovere = [];
  const ricordi = {};
  for (const [id, f] of coppie) {
    const b = perId.get(id);
    const ora = percorso(casa, f);
    const prec = prima[id]?.pezzi;
    let campi = {};
    let vinceApp = true;
    if (!prec || chiave(prec) === chiave(ora)) {
      // il NAS non e' cambiato (o non lo si era mai visto): solo la scheda
      // senza saga nella cartella di una saga (`daRaccogliere`), che non perde
      // niente di scritto. Il resto, se la scheda dice un'altra casa, e' un
      // cambio dell'app: tocca a lei portarlo sul NAS
      if (!testo(b.saga) && !b.sagaTolta) campi = campiDallaCartella(b, f.cartelle, tipoDi(b), libri);
      // E LA TERZA CARTELLA, dove la scheda una parte non ce l'ha: si
      // scrive solo se la scheda non e' cambiata dopo l'ultimo sguardo — una
      // parte tolta a mano e' un cambio dell'app, e il file sale di una
      // cartella invece di ridargliela
      else if (!testo(b.parte) && !(schedaAt(id) > quando) && sottoLaSuaSerie(b, f.cartelle)) campi = { parte: sagaDallaCartella(f.cartelle).parte };
    } else {
      // il NAS e' cambiato; anche la scheda, dopo l'ultimo sguardo? allora
      // vince il piu' recente, e senza la data della cartella la scheda
      const conteso = schedaAt(id) > quando;
      const vinceNas = !conteso || (Number(f.quando) > 0 && Number(f.quando) > schedaAt(id));
      vinceApp = !vinceNas;
      if (vinceNas) {
        const cartellePrima = prec.slice(casa.length, -1);
        if (chiave(cartellePrima) !== chiave(f.cartelle)) campi = campiDallaCartella(b, f.cartelle, tipoDi(b), libri);
        const nPrima = numeroDelFile(prec.at(-1));
        const nOra = prec.at(-1) !== f.nome ? numeroDelFile(f.nome) : null;
        if (nOra != null && nOra !== nPrima && nOra !== b.sagaOrder) campi.sagaOrder = nOra;
      }
    }
    if (Object.keys(campi).length) cambi.push({ id, titolo: b.title, campi, da: prec || null, a: ora });

    const dopo = { ...b, ...campi };
    const voluta = casaVoluta(dopo, campi.tipo || tipoDi(b));
    ricordi[id] = { casa: voluta, titolo: testo(dopo.title), n: dopo.sagaOrder ?? null };
    const ricordo = prima[id];
    if (vinceApp && ricordo?.casa) {
      const cartelle = chiave(ricordo.casa) !== chiave(voluta) && chiave(f.cartelle) !== chiave(voluta) ? voluta : f.cartelle;
      let nome = f.nome;
      if (ricordo.titolo != null && ricordo.titolo !== testo(dopo.title) && testo(dopo.title)) nome = nomeDalTitolo(dopo.title, f.nome);
      else if (ricordo.n != null && dopo.sagaOrder != null && dopo.sagaOrder !== ricordo.n) nome = conNumero(f.nome, ricordo.n, dopo.sagaOrder) || f.nome;
      if (chiave(cartelle) !== chiave(f.cartelle) || nome !== f.nome) daMuovere.push({ id, titolo: dopo.title, da: ora, a: [...casa, ...cartelle, nome], ricordo });
    }
  }

  // I NUOVI: file che l'ultima volta non c'erano, e che nessuna scheda tiene.
  // E QUELLI DATI A UNA SCHEDA SBAGLIATA (il «Legacies of Betrayal» di
  // Erikson preso dall'antologia dell'Eresia, che ha lo stesso titolo): il
  // giro di prima lo diceva di una scheda, come suo file o come sua altra
  // edizione (`edizioni`: l'antologia aveva gia' il suo file, e quello di
  // Erikson era «un'altra edizione»), la scheda c'e' ancora e non lo
  // riconosce piu'. Non e' sparito niente: il file entra come nuovo, e la
  // scheda resta com'era. Di una scheda eliminata no: non torna
  const diChiPrima = new Map();
  for (const [id, v] of Object.entries(prima)) if (perId.has(id)) diChiPrima.set(chiave(v.pezzi || []), id);
  for (const [p, id] of Object.entries(memoria?.edizioni || {})) if (perId.has(id)) diChiPrima.set(p, id);
  const presoPerSbaglio = (f) => diChiPrima.has(chiave(percorso(casa, f)));
  const nuovi = vistiPrima ? senza.filter((f) => !ritrovati.has(f) && (!vistiPrima.has(chiave(percorso(casa, f))) || presoPerSbaglio(f))) : [];
  const sbagliati = new Set(nuovi.filter(presoPerSbaglio).map((f) => diChiPrima.get(chiave(percorso(casa, f)))));

  // GLI SPARITI: c'erano l'ultima volta, adesso no. La scheda resta (scelto
  // dal lettore), e si ricorda dove stava finche' il file non torna
  const spariti = { ...(memoria?.spariti || {}) };
  for (const id of Object.keys(spariti)) if (coppie.has(id) || !perId.has(id)) delete spariti[id];
  // (una scheda gia' sparita non sta piu' fra i libri della memoria: si dice una volta)
  const appenaSpariti = persi.filter((id) => !coppie.has(id) && !sbagliati.has(id));
  for (const id of appenaSpariti) spariti[id] = prima[id].pezzi;

  // I VOLUMI ENTRATI NELL'APP dopo l'ultimo sguardo, coi byte qui e che il
  // NAS non ha: salgono nella loro casa, col nome dal titolo, mai sopra un file
  const presi = new Set((file || []).map((f) => chiave(percorso(casa, f))));
  const daCaricare = [];
  // (e quelli che l'ultima volta non sono saliti: un guasto, il NAS ancora chiuso)
  const inAttesa = new Set(memoria?.daCaricare || []);
  if (vistiPrima && qui) {
    for (const b of libri) {
      if (coppie.has(b.id) || b.fileTolto || !qui.has(b.id) || !(Number(b.addedAt) > quando || inAttesa.has(b.id))) continue;
      const a = nomeLibero([...casa, ...casaVoluta(b, tipoDi(b)), nomeDalTitolo(b.title || "Senza titolo", `x.${b.fileType}`)], presi);
      if (!a) continue;
      presi.add(chiave(a));
      daCaricare.push({ id: b.id, titolo: b.title, a });
      ricordi[b.id] = { casa: casaVoluta(b, tipoDi(b)), titolo: testo(b.title), n: b.sagaOrder ?? null };
    }
  }

  const libriSulNas = {};
  for (const [id, f] of coppie) libriSulNas[id] = { pezzi: percorso(casa, f), byte: f.byte || 0, ...ricordi[id] };
  return {
    cambi,
    nuovi,
    spariti: appenaSpariti.map((id) => ({ id, titolo: perId.get(id)?.title || "", pezzi: spariti[id] })),
    daMuovere,
    daCaricare: daCaricare.map((c) => ({ ...c, ricordo: ricordi[c.id] })),
    memoria: { casa, libri: libriSulNas, spariti, edizioni: Object.fromEntries((esito?.altreEdizioni || []).filter((x) => x?.libro?.id && x.file).map((x) => [chiave(percorso(casa, x.file)), x.libro.id])), daCaricare: [], file: [...presi].filter((p) => !daCaricare.some((c) => chiave(c.a) === p)) },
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
export function fraseAllineamento({ cambi = [], entrati = 0, spariti = [], mossi = 0, saliti = 0, chiuso = false } = {}) {
  const parti = [];
  const lassu = [];
  if (mossi) lassu.push(mossi === 1 ? "un volume spostato o rinominato" : `${mossi} volumi spostati o rinominati`);
  if (saliti) lassu.push(saliti === 1 ? "un volume aggiunto" : `${saliti} volumi aggiunti`);
  if (entrati) parti.push(entrati === 1 ? "un volume nuovo" : `${entrati} volumi nuovi`);
  if (cambi.length) parti.push(cambi.length === 1 ? `«${cambi[0].titolo}» spostato` : `${cambi.length} volumi spostati o rinominati`);
  if (spariti.length) parti.push(spariti.length === 1 ? `«${spariti[0].titolo}» non è più sul NAS` : `${spariti.length} volumi non sono più sul NAS`);
  const frasi = [];
  if (parti.length) frasi.push(`Dal NAS: ${parti.join(", ")}.`);
  if (lassu.length) frasi.push(`Sul NAS: ${lassu.join(", ")}.`);
  if (chiuso) frasi.push("Il NAS non lascia ancora scrivere: aggiornalo (docker compose pull e up -d) e le modifiche fatte qui ci arriveranno.");
  return frasi.join(" ");
}
