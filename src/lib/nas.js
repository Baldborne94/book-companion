// IL NAS DI CASA, raggiungibile anche da fuori (chiesto dal lettore: «il
// nas proprio come nas locale», «vorrei leggere anche fuori casa», per un
// UGREEN NASync DXP2800 con Docker). L'app resta su Vercel: cambiare
// indirizzo vorrebbe dire un'altra memoria del browser e un APK che non la
// apre. Il NAS fa da server dei file: un nginx in Docker che elenca le
// cartelle in JSON (`autoindex_format json`), serve i file a pezzi (Range)
// e lascia entrare la nostra app (CORS, e la rete privata: `docs/NAS.md`),
// dietro Tailscale, che da' l'HTTPS e la strada da fuori casa.
//
// Le cartelle sono quelle del disco del computer (`casaDelVolume`): il NAS
// fa da cartella per `elencaDisco` e `controllaDisco`, che abbinano i file
// alle schede con le regole collaudate sui 1698 volumi del lettore. Un libro
// che qui non ha il file e sul NAS si', all'«Apri» scende e entra dalla
// porta di sempre (`daFuori`), nella sua scheda.
//
// La rete si passa da fuori (`chiedi`), come in `syncCore`: qui si decide.

export const CHIAVE_NAS = "bc_nas";
export const CHIAVE_LIBRI_NAS = "bc_nas_libri";

// l'indirizzo come lo scrive il lettore: senza schema e' https (Tailscale lo
// da' cosi'), e finisce con «/» perche' e' una cartella
export function normalizzaNas(scritto) {
  let s = String(scritto || "").trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  u.hash = "";
  u.search = "";
  if (!u.pathname.endsWith("/")) u.pathname += "/";
  return u.href;
}

const leggi = (st, k) => {
  try {
    return st?.getItem(k) ?? null;
  } catch {
    return null;
  }
};
const scrivi = (st, k, v) => {
  try {
    if (v == null) st?.removeItem(k);
    else st?.setItem(k, v);
  } catch {
    /* senza memoria vale per adesso */
  }
};

// L'APP SERVITA DAL NAS CONOSCE GIA' IL SUO NAS (il lettore, su un telefono
// nuovo: «qui io li vedo vuoti»): `/config.js` del NAS dice dove stanno i
// libri (`libri`, scritto da `deploy/nas/config.sh`), e l'indirizzo e' quello
// da cui l'app e' arrivata. Uno scritto a mano vince.
export function nasDelPosto(posto = globalThis.window?.__BC_CONFIG__, origine = globalThis.location?.origin) {
  if (!posto?.libri || !origine) return null;
  try {
    return normalizzaNas(new URL(posto.libri, origine).href);
  } catch {
    return null;
  }
}
export const indirizzoNas = (st = globalThis.localStorage, posto, origine) => normalizzaNas(leggi(st, CHIAVE_NAS)) || nasDelPosto(posto, origine);
export function salvaIndirizzoNas(scritto, st = globalThis.localStorage) {
  const url = normalizzaNas(scritto);
  scrivi(st, CHIAVE_NAS, url);
  return url;
}

// l'indirizzo di una cartella o di un file, dai pezzi del percorso
export const urlNas = (base, pezzi = [], cartella = false) => `${base}${pezzi.map(encodeURIComponent).join("/")}${cartella && pezzi.length ? "/" : ""}`;

// UNA CARTELLA DEL NAS CON LA FORMA DI UNA CARTELLA DEL DISCO: `entries()`
// da' [nome, maniglia], la maniglia di un file ha `getFile()` col peso. Il
// peso arriva gia' con l'elenco: nessuna richiesta in piu' per file (sul disco
// erano 1698 domande).
// E la cartella sa quando e' cambiata l'ultima volta (`quando`, dal suo
// `mtime`): uno spostamento sul NAS la aggiorna, e serve a decidere chi ha
// cambiato per ultimo, il NAS o la scheda (`allineaDalNas`).
export function cartellaNas(base, pezzi = [], { chiedi = globalThis.fetch, quando = 0 } = {}) {
  return {
    kind: "directory",
    name: pezzi.at(-1) || "",
    pezzi,
    quando,
    async *entries() {
      for (const v of await elencoNas(base, pezzi, { chiedi })) {
        if (v.type === "directory") yield [v.name, cartellaNas(base, [...pezzi, v.name], { chiedi, quando: Date.parse(v.mtime) || 0 })];
        else if (v.type === "file") yield [v.name, { kind: "file", name: v.name, pezzi: [...pezzi, v.name], getFile: async () => ({ size: Number(v.size) || 0 }) }];
      }
    },
  };
}

// IL PERMESSO DELLA RETE DI CASA (Chrome 142, «Local Network Access»): un
// sito pubblico che parla con un indirizzo di casa chiede il permesso, e per
// Chrome lo e' anche quello di Tailscale (100.64.0.0/10), anche fuori casa.
// Negato, la richiesta cade come una rete che non risponde: lo stato del
// permesso dice quale delle due. Il nome e' «local-network» da Chrome 145,
// «local-network-access» prima; un nome che il browser non conosce rifiuta
// la domanda, e si prova il prossimo.
const NOMI_PERMESSO = ["local-network", "local-network-access"];
export async function permessoReteLocale(permessi = globalThis.navigator?.permissions) {
  for (const name of NOMI_PERMESSO) {
    try {
      return (await permessi.query({ name }))?.state || null;
    } catch {
      /* nome sconosciuto a questo browser, o nessun `permissions` */
    }
  }
  return null;
}
const guastoDiRete = async (e, permessi) => new GuastoNas((await permessoReteLocale(permessi)) === "denied" ? "permesso" : "rete", e?.message);

export class GuastoNas extends Error {
  constructor(motivo, dettaglio = "") {
    super(`${motivo}${dettaglio ? `: ${dettaglio}` : ""}`);
    this.motivo = motivo;
  }
}

// l'elenco di una cartella, come lo da' nginx con `autoindex_format json`:
// [{ name, type: "directory" | "file", mtime, size }]
export async function elencoNas(base, pezzi = [], { chiedi = globalThis.fetch, permessi } = {}) {
  let r;
  try {
    r = await chiedi(urlNas(base, pezzi, true), { headers: { Accept: "application/json" } });
  } catch (e) {
    throw await guastoDiRete(e, permessi);
  }
  if (r.status === 401 || r.status === 403) throw new GuastoNas("rifiuta", String(r.status));
  if (r.status === 404) throw new GuastoNas("manca", urlNas(base, pezzi, true));
  if (!r.ok) throw new GuastoNas("server", String(r.status));
  let j;
  try {
    j = await r.json();
  } catch {
    throw new GuastoNas("formato");
  }
  if (!Array.isArray(j)) throw new GuastoNas("formato");
  return j.filter((v) => v && typeof v.name === "string" && !v.name.startsWith("."));
}

// COSA DIRE AL LETTORE: il guasto con la sua strada, mai il testo grezzo
export function fraseNas(guasto) {
  const m = guasto?.motivo || guasto;
  if (m === "permesso")
    return "Chrome non lascia parlare l'app coi dispositivi della rete di casa, e per Chrome il NAS lo è anche fuori casa (Tailscale). Ridai il permesso: in Chrome, Impostazioni → Impostazioni sito → la voce della rete locale, e lì consenti book-companion-ruddy.vercel.app; poi riprova.";
  if (m === "rete")
    return "Il NAS non risponde da qui. Se Chrome ti chiede di accedere ai dispositivi della rete locale, rispondi Consenti. Fuori casa serve Tailscale acceso su questo dispositivo; se è acceso, controlla l'indirizzo e che il NAS lasci entrare l'app (CORS, in docs/NAS.md).";
  if (m === "rifiuta") return "Il NAS risponde ma non lascia entrare: controlla i permessi della cartella condivisa.";
  if (m === "manca") return "Il NAS risponde, ma a questo indirizzo non c'è la cartella dei libri.";
  if (m === "formato") return "Il NAS risponde, ma non con l'elenco delle cartelle: nella sua configurazione serve «autoindex_format json» (docs/NAS.md).";
  if (m === "server") return "Il NAS ha risposto con un guasto: riprova fra poco.";
  if (m === "senzaCasa") return "Il NAS risponde, ma qui dentro non c'è la cartella «book-companion»: scrivi l'indirizzo di quella che la contiene, o il suo.";
  if (m === "tagliato") return "Il file è arrivato dal NAS a metà: riprova.";
  if (m === "fermo") return "Il NAS ha smesso di mandare il file: controlla la rete (fuori casa, Tailscale) e riprova.";
  if (m === "fermato") return "Fermato: il libro non è sceso dal NAS.";
  return "Il NAS non ha risposto come doveva.";
}

// la prova del collegamento: risponde, e cosa c'e' in cima
export async function provaNas(base, { chiedi = globalThis.fetch, permessi } = {}) {
  if (!base) return { ok: false, frase: "Scrivi l'indirizzo del NAS." };
  try {
    const voci = await elencoNas(base, [], { chiedi, permessi });
    const cartelle = voci.filter((v) => v.type === "directory").map((v) => v.name);
    return { ok: true, cartelle, frase: cartelle.length ? `Il NAS risponde: ${cartelle.join(", ")}.` : "Il NAS risponde, ma la cartella è vuota." };
  } catch (e) {
    return { ok: false, motivo: e?.motivo || "rete", frase: fraseNas(e) };
  }
}

// I LIBRI CHE IL NAS HA, per scheda: dal rapporto di `controllaDisco`, chi ha
// il suo file (a posto o fuori posto). Si tiene sul dispositivo col giorno
// del controllo, e si rifa' quando il lettore controlla di nuovo.
export function libriSulNas(esito) {
  const out = {};
  for (const v of [...(esito?.aPosto || []), ...(esito?.daSpostare || [])]) {
    const id = v?.libro?.id;
    const f = v?.file;
    if (!id || !f?.nome) continue;
    out[id] = { pezzi: [...(f.cartelle || []), f.nome], byte: f.byte || 0 };
  }
  return out;
}
// `altro`: i file visti e le schede sparite (`allineaDalNas`), per il giro dopo
export function salvaLibriSulNas(mappa, quando = Date.now(), st = globalThis.localStorage, altro = {}) {
  scrivi(st, CHIAVE_LIBRI_NAS, JSON.stringify({ ...altro, quando, libri: mappa || {} }));
}
export function leggiLibriSulNas(st = globalThis.localStorage) {
  try {
    const j = JSON.parse(leggi(st, CHIAVE_LIBRI_NAS) || "null");
    return j && typeof j.libri === "object" ? j : { quando: 0, libri: {} };
  } catch {
    return { quando: 0, libri: {} };
  }
}
// E CI GUARDA DA SOLO: il NAS del posto si guarda a riposo se non e' mai
// stato guardato su questo dispositivo, o da piu' di `GUARDA_OGNI` (i libri
// entrati sul NAS da un altro dispositivo). Un NAS scritto a mano no: lo si
// guarda col tasto, come prima.
// (il lettore vuole il NAS e l'app in pari: da un giorno a un quarto d'ora)
export const GUARDA_OGNI = 15 * 60 * 1000;
export function daGuardareDaSolo(st = globalThis.localStorage, ora = Date.now(), posto, origine) {
  if (normalizzaNas(leggi(st, CHIAVE_NAS))) return null;
  const base = nasDelPosto(posto, origine);
  if (!base) return null;
  const quando = leggiLibriSulNas(st).quando;
  return !quando || ora - quando >= GUARDA_OGNI ? base : null;
}
export const sulNas = (id, st = globalThis.localStorage) => leggiLibriSulNas(st).libri[id] || null;
// dove stava una scheda il cui file non e' piu' sul NAS (`allineaDalNas`)
export const sparitoDalNas = (id, st = globalThis.localStorage) => leggiLibriSulNas(st).spariti?.[id] || null;
// LE SCHEDE SPARITE DAL NAS CHE SI POSSONO ELIMINARE (chiesto dal lettore
// per i capitoli di Kagurabachi finiti nel cestino del NAS: «ho i volumi
// corretti»): la regola di `daEliminare` del disco, dal tablet. Solo chi il
// file non l'ha qui ne' sull'altro dispositivo: li' e' ancora un libro.
export function sparitiDaEliminare(libri = [], spariti = {}, { qui = () => false, sullAltro = () => false } = {}) {
  const perId = new Map(libri.map((b) => [b.id, b]));
  return Object.keys(spariti || {})
    .map((id) => perId.get(id))
    .filter((b) => b && !qui(b.id) && !sullAltro(b.id));
}

// UN LIBRO SI PRENDE DAL NAS se qui non ha il file, il NAS ce l'ha e
// l'indirizzo c'e': una regola sola per l'«Apri» (App) e per il tasto della
// scheda, che altrimenti diceva «📂 Scegli il file» a un libro che si apre
// col tocco (chiesto dal lettore: «non devo poterli aprire puntando al nas?»)
export function daPrendereSulNas(id, qui, st = globalThis.localStorage) {
  if (qui) return null;
  const base = indirizzoNas(st);
  const voce = base ? sulNas(id, st) : null;
  return voce ? { base, voce } : null;
}

const TIPI = { epub: "application/epub+zip", pdf: "application/pdf", cbz: "application/vnd.comicbook+zip", cbr: "application/vnd.comicbook-rar" };

// UN LIBRO SCENDE DAL NAS come un file scelto dal lettore: un `File` col suo
// nome, che entra dalla porta di sempre. Un peso diverso da quello del
// controllo vuol dire un file cambiato o tagliato a meta': non entra.
// Si legge a pezzi e si dice a che punto e' (`onByte`: un omnibus da un NAS
// lontano scende per minuti, e in silenzio sembrava che non si aprisse),
// con un tetto all'attesa di un pezzo (`FERMO_NAS`: un NAS che smette di
// mandare non tiene il libro in attesa per sempre) e il fermo del lettore
// (`segnale`). I pezzi si raccolgono in Blob (`RACCOLTA`): mai l'intero
// volume nella memoria di JavaScript.
export const FERMO_NAS = 30_000;
const RACCOLTA = 8 * 1024 * 1024;
export async function prendiDalNas(base, voce, { chiedi = globalThis.fetch, FileCtor = globalThis.File, permessi, onByte = () => {}, segnale, fermoDopo = FERMO_NAS } = {}) {
  let r;
  try {
    r = await chiedi(urlNas(base, voce.pezzi), segnale ? { signal: segnale } : undefined);
  } catch (e) {
    if (segnale?.aborted) throw new GuastoNas("fermato");
    throw await guastoDiRete(e, permessi);
  }
  if (r.status === 401 || r.status === 403) throw new GuastoNas("rifiuta", String(r.status));
  if (r.status === 404) throw new GuastoNas("manca", voce.pezzi.join("/"));
  if (!r.ok) throw new GuastoNas("server", String(r.status));
  const totale = voce.byte || Number(r.headers?.get?.("content-length")) || 0;
  const blob = await corpoAPezzi(r, { totale, onByte, segnale, fermoDopo });
  if (voce.byte && blob.size !== voce.byte) throw new GuastoNas("tagliato", `${blob.size} invece di ${voce.byte}`);
  const nome = voce.pezzi.at(-1);
  const est = (/\.([a-z0-9]+)$/i.exec(nome)?.[1] || "").toLowerCase();
  return new FileCtor([blob], nome, { type: TIPI[est] || blob.type || "application/octet-stream" });
}

async function corpoAPezzi(r, { totale, onByte, segnale, fermoDopo }) {
  const lettore = r.body?.getReader?.();
  if (!lettore) return r.blob();
  const blobs = [];
  let sciolti = [];
  let inSciolti = 0;
  let ricevuti = 0;
  const via = new Promise((_, no) => {
    if (!segnale) return;
    if (segnale.aborted) no(new GuastoNas("fermato"));
    segnale.addEventListener?.("abort", () => no(new GuastoNas("fermato")), { once: true });
  });
  via.catch(() => {});
  onByte(0, totale);
  for (;;) {
    let tetto;
    const fermo = new Promise((_, no) => {
      tetto = setTimeout(() => no(new GuastoNas("fermo")), fermoDopo);
    });
    let pezzo;
    try {
      pezzo = await Promise.race([lettore.read(), fermo, via]);
    } catch (e) {
      lettore.cancel?.().catch?.(() => {});
      if (e instanceof GuastoNas) throw e;
      throw new GuastoNas(segnale?.aborted ? "fermato" : "tagliato", String(e?.message || e));
    } finally {
      clearTimeout(tetto);
    }
    if (pezzo.done) break;
    sciolti.push(pezzo.value);
    inSciolti += pezzo.value.byteLength;
    ricevuti += pezzo.value.byteLength;
    if (inSciolti >= RACCOLTA) {
      blobs.push(new Blob(sciolti));
      sciolti = [];
      inSciolti = 0;
    }
    onByte(ricevuti, totale);
  }
  if (sciolti.length) blobs.push(new Blob(sciolti));
  return new Blob(blobs);
}

// LA CASA DEI LIBRI SUL NAS: la cartella «book-companion», come sul disco.
// L'indirizzo puo' essere lei o la cartella che la contiene.
export async function casaSulNas(base, { chiedi = globalThis.fetch, radice = "book-companion" } = {}) {
  if (decodeURIComponent(new URL(base).pathname).replace(/\/$/, "").split("/").pop().toLowerCase() === radice) return cartellaNas(base, [], { chiedi });
  const cima = await elencoNas(base, [], { chiedi });
  const dentro = cima.find((v) => v.type === "directory" && v.name.toLowerCase() === radice);
  if (!dentro) throw new GuastoNas("senzaCasa");
  return cartellaNas(base, [dentro.name], { chiedi });
}

// IL CONTROLLO DEL NAS: le stesse regole del disco (`elencaDisco`,
// `controllaDisco`, iniettati: qui niente si importa che tocchi la rete), e
// la mappa dei libri che il NAS ha, col percorso intero dall'indirizzo
export async function controllaNas(libri, base, { chiedi = globalThis.fetch, elenca, controlla, tipoDi, onFile } = {}) {
  const casa = await casaSulNas(base, { chiedi });
  const lista = await elenca(casa, [], { onFile });
  const esito = controlla(libri, lista, { tipoDi });
  const mappa = {};
  for (const [id, v] of Object.entries(libriSulNas(esito))) mappa[id] = { ...v, pezzi: [...casa.pezzi, ...v.pezzi] };
  return { esito, mappa, file: lista.length, lista, casa: casa.pezzi };
}

// IL CONTROLLO INTERO, dal tasto e dal giro da solo: guarda, e confronta con
// l'ultima volta (`allineaDalNas`). Non ricorda niente: la memoria si salva
// quando i cambi sono scritti e i nuovi entrati (`ricordaIlNas`), o un giro
// interrotto li perderebbe.
export async function guardaIlNas(libri, base, { onFile, st = globalThis.localStorage, schedaAt = () => 0, chiedi = globalThis.fetch, qui = null } = {}) {
  const [{ elencaDisco, controllaDisco }, { tipiDi, tipoDi }, { allineaDalNas }] = await Promise.all([import("./disco.js"), import("./library.js"), import("./allineaNas.js")]);
  const tipi = tipiDi(libri);
  const td = (b) => tipoDi(b, tipi);
  const { esito, lista, casa } = await controllaNas(libri, base, { chiedi, elenca: elencaDisco, controlla: controllaDisco, tipoDi: td, onFile });
  const allinea = allineaDalNas({ libri, esito, file: lista, casa, memoria: leggiLibriSulNas(st), tipoDi: td, schedaAt, qui });
  return { esito, allinea, casa, lista };
}
export function ricordaIlNas(memoria, quando = Date.now(), st = globalThis.localStorage) {
  const { libri, ...altro } = memoria || {};
  salvaLibriSulNas(libri, quando, st, altro);
}

// SCRIVERE SUL NAS (WebDAV di nginx, `deploy/nas/nginx.conf`): spostare e
// rinominare con MOVE, mai sopra un file («Overwrite: F», e nginx risponde
// 412), e aggiungere con PUT; le cartelle che mancano le crea nginx. La
// destinazione si manda come percorso: nginx rifiuta un indirizzo con un
// altro nome, e dietro Tailscale l'app non sa come nginx si chiama. Un NAS
// che non lascia scrivere (immagine di prima) lo dice con `solaLettura`.
const destinazione = (base, pezzi) => new URL(urlNas(base, pezzi)).pathname;
const rispostaDiScrittura = (r, cosa) => {
  if (r.status === 412) throw new GuastoNas("occupato", cosa);
  if (r.status === 405 || r.status === 403 || r.status === 501) throw new GuastoNas("solaLettura", String(r.status));
  if (r.status === 404 || r.status === 409) throw new GuastoNas("manca", cosa);
  if (!r.ok) throw new GuastoNas("server", String(r.status));
};
export async function muoviSulNas(base, da, a, { chiedi = globalThis.fetch } = {}) {
  let r;
  try {
    r = await chiedi(urlNas(base, da), { method: "MOVE", headers: { Destination: destinazione(base, a), Overwrite: "F" } });
  } catch (e) {
    throw await guastoDiRete(e);
  }
  rispostaDiScrittura(r, a.join("/"));
  return a;
}
// un nome gia' preso lassu' (412) si prova con «(2)», «(3)»: mai sopra un file
export async function muoviSenzaCoprire(base, da, a, { chiedi = globalThis.fetch, tentativi = 5 } = {}) {
  const nome = a.at(-1);
  const i = nome.lastIndexOf(".");
  for (let n = 1; n <= tentativi; n++) {
    const prova = n === 1 ? a : [...a.slice(0, -1), i > 0 ? `${nome.slice(0, i)} (${n})${nome.slice(i)}` : `${nome} (${n})`];
    try {
      return await muoviSulNas(base, da, prova, { chiedi });
    } catch (e) {
      if (e?.motivo !== "occupato" || n === tentativi) throw e;
    }
  }
  return null;
}
export async function caricaSulNas(base, a, blob, { chiedi = globalThis.fetch } = {}) {
  let r;
  try {
    r = await chiedi(urlNas(base, a), { method: "PUT", body: blob });
  } catch (e) {
    throw await guastoDiRete(e);
  }
  rispostaDiScrittura(r, a.join("/"));
  return a;
}

// UN FILE DEL NAS COME UN BLOB, letto a pezzi (`Range`): chi legge titolo e
// copertina di un volume nuovo (`importaDaFuori`) ne chiede solo le fette che
// gli servono, come fa col disco, invece di scaricarlo intero. Un server che
// i pezzi non li da' risponde col file intero, e la fetta si taglia qui.
export function blobDalNas(base, pezzi, size, { chiedi = globalThis.fetch, da = 0, a = size, type = "" } = {}) {
  const url = urlNas(base, pezzi);
  const prendi = async () => {
    if (a <= da) return new ArrayBuffer(0);
    let r;
    try {
      r = await chiedi(url, { headers: { Range: `bytes=${da}-${a - 1}` } });
    } catch (e) {
      throw await guastoDiRete(e);
    }
    if (r.status === 404) throw new GuastoNas("manca", pezzi.join("/"));
    if (!r.ok) throw new GuastoNas("server", String(r.status));
    const buf = await r.arrayBuffer();
    return r.status === 206 ? buf : buf.slice(da, a);
  };
  const taglia = (x, y, lungo) => {
    const giu = (v, d) => (v == null ? d : v < 0 ? Math.max(0, lungo + v) : Math.min(v, lungo));
    return [giu(x, 0), giu(y, lungo)];
  };
  return {
    size: a - da,
    type,
    slice(x, y) {
      const [i, j] = taglia(x, y, a - da);
      return blobDalNas(base, pezzi, size, { chiedi, da: da + i, a: da + Math.max(i, j), type });
    },
    arrayBuffer: prendi,
    text: async () => new TextDecoder().decode(await prendi()),
    stream() {
      return new ReadableStream({
        async start(c) {
          c.enqueue(new Uint8Array(await prendi()));
          c.close();
        },
      });
    },
  };
}

// RIORDINARE IL NAS DAL TABLET (chiesto dal lettore: «la mia libreria sul
// nas e quello che ho sull'app non sono allineati», e il riordino stava solo
// sul computer). Il giro del NAS porta lassu' quel che la scheda cambia DOPO
// l'ultimo sguardo; quel che era gia' fuori posto la prima volta resta a
// «Riordina». Qui le stesse voci del disco (`daSpostare` di `controllaDisco`,
// la casa dalla scheda), coi percorsi dall'indirizzo, meno quelle che il giro
// ha appena spostato. Si propone e basta: si sposta solo cio' che si spunta.
export function daRiordinareSulNas(esito, casa = [], { giaMossi = new Set() } = {}) {
  return (esito?.daSpostare || [])
    .filter((v) => v?.libro?.id && v.file?.nome && !giaMossi.has(v.libro.id))
    .map((v) => ({ id: v.libro.id, titolo: v.libro.title || "", da: [...casa, ...(v.file.cartelle || []), v.file.nome], a: [...casa, ...v.a, v.file.nome], byte: v.file.byte || 0 }));
}
// Lo spostamento, con le regole di «Riordina» sul disco: lo stesso nome con
// lo stesso peso gia' la' e' lo stesso volume (non si tocca, si dice); con un
// altro peso «nome (2)» (`muoviSenzaCoprire`); mai sopra un file. Un intoppo e'
// di quel volume; un NAS che non lascia scrivere ferma il giro.
export async function riordinaSulNas(base, voci, { chiedi = globalThis.fetch, vivo = () => true, onProgress } = {}) {
  const esito = { spostati: [], doppioni: [], mancati: [], fermato: false, chiuso: false };
  const elenchi = new Map();
  const elencoDi = async (pezzi) => {
    const k = pezzi.join("/");
    if (!elenchi.has(k)) elenchi.set(k, await elencoNas(base, pezzi, { chiedi }).catch((e) => (e?.motivo === "manca" ? [] : Promise.reject(e))));
    return elenchi.get(k);
  };
  for (let i = 0; i < (voci || []).length; i++) {
    if (!vivo()) {
      esito.fermato = true;
      break;
    }
    const v = voci[i];
    onProgress?.({ i, totale: voci.length, nome: v.da.at(-1) });
    try {
      const cartella = v.a.slice(0, -1);
      const la = await elencoDi(cartella);
      if (la.some((x) => x.type === "file" && x.name === v.a.at(-1) && Number(x.size) === v.byte)) {
        esito.doppioni.push(v);
        continue;
      }
      const fin = await muoviSenzaCoprire(base, v.da, v.a, { chiedi });
      la.push({ name: fin.at(-1), type: "file", size: v.byte });
      esito.spostati.push({ ...v, a: fin });
    } catch (e) {
      esito.mancati.push(v);
      if (e?.motivo === "solaLettura") {
        esito.chiuso = true;
        break;
      }
    }
  }
  return esito;
}
// la memoria del NAS dopo il riordino: i volumi spostati stanno dove sono
// adesso, o il giro dopo li crederebbe spariti o spostati a mano lassu'
export function memoriaDopoIlRiordino(memoria, spostati = []) {
  const m = { ...memoria, libri: { ...(memoria?.libri || {}) }, file: [...(memoria?.file || [])] };
  for (const v of spostati) {
    m.libri[v.id] = { ...m.libri[v.id], pezzi: v.a, byte: m.libri[v.id]?.byte || v.byte };
    m.file = [...m.file.filter((p) => p !== v.da.join("/")), v.a.join("/")];
  }
  return m;
}
export function fraseRiordinoNas(e) {
  const parti = [];
  const n = e?.spostati?.length || 0;
  if (n) parti.push(`🗂 ${n === 1 ? "Un volume" : `${n} volumi`} sul NAS nella cartella della ${n === 1 ? "sua" : "loro"} saga`);
  if (e?.doppioni?.length) parti.push(`${e.doppioni.length === 1 ? "uno era già là" : `${e.doppioni.length} erano già là`}, con lo stesso peso: ${e.doppioni.length === 1 ? "è rimasto" : "sono rimasti"} anche dov'${e.doppioni.length === 1 ? "era" : "erano"}`);
  if (e?.mancati?.length && !e.chiuso) parti.push(`${e.mancati.length === 1 ? "uno non si è spostato" : `${e.mancati.length} non si sono spostati`}`);
  if (e?.chiuso) parti.push("il NAS non lascia ancora scrivere: aggiornalo (docker compose pull e up -d) e riprova");
  if (e?.fermato) parti.push("fermato: il resto è dov'era");
  return parti.join(" · ") || "Niente da riordinare";
}

export function fraseRapportoNas(esito) {
  const loro = Object.keys(libriSulNas(esito)).length;
  const senza = esito?.senzaScheda?.length || 0;
  const parti = [`${loro === 1 ? "un libro" : `${loro} libri`} della biblioteca ${loro === 1 ? "ha" : "hanno"} il file sul NAS`];
  if (senza) parti.push(`${senza === 1 ? "un file" : `${senza} file`} senza scheda`);
  return `${parti.join(", ")}. Quelli che qui non hanno il file si prendono dal NAS toccando «Apri».`;
}
