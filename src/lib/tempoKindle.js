// IL TEMPO LETTO SUL KINDLE (chiesto dal lettore: il tempo di lettura delle
// statistiche di KOReader nelle statistiche dell'app). Il plugin dell'app per
// KOReader somma le pagine della sua statistica (`page_stat_data`: ogni pagina
// col suo inizio e quanto ci sei stato) ora per ora e manda al NAS lo STATO
// intero, una riga per Kindle (`kosync_tempo`, dispositivo di KOReader).
//
// Nell'app il Kindle e' un CASSETTO del registro del tempo (`tempo.js`),
// `kindle:<dispositivo>`, come il tablet e il computer: la fusione e' la
// stessa (il piu' grande per giorno), il diario e la riga di oggi lo contano
// senza saperlo, e viaggia con il resto del registro. Il cassetto si rifa' da
// capo dallo stato del Kindle, quindi il tablet e il computer lo scrivono
// uguale. Le ore diventano giorni qui, nell'ora locale dell'app, come ogni
// altro tempo del registro.
import { giornoDi, fondiTempo } from "./tempo.js";

export const PREFISSO_KINDLE = "kindle:";
export const CHIAVE_VISTO = "bc_kindle_tempo_visto";
// un'ora non ha piu' di un'ora di lettura: oltre e' un dato storto
const ORA = 3600;

export const cassettoDelKindle = (dispositivo) => `${PREFISSO_KINDLE}${dispositivo}`;

// { "<inizio dell'ora, in secondi>": secondi } -> { giorno: secondi }
export function giorniDalleOre(ore) {
  const fuori = {};
  for (const [k, v] of Object.entries(ore && typeof ore === "object" ? ore : {})) {
    const inizio = Number(k);
    const s = Math.min(Number(v), ORA);
    if (!Number.isFinite(inizio) || !(inizio > 0) || !(s > 0)) continue;
    const g = giornoDi(inizio * 1000);
    fuori[g] = (fuori[g] || 0) + Math.round(s);
  }
  return fuori;
}

// Le righe del NAS ({ dispositivo, ore }) nel registro del tempo
export function registroDalKindle(righe) {
  const fuori = {};
  for (const r of Array.isArray(righe) ? righe : []) {
    if (!r?.dispositivo) continue;
    const giorni = giorniDalleOre(r.ore);
    if (Object.keys(giorni).length) fuori[cassettoDelKindle(r.dispositivo)] = giorni;
  }
  return fuori;
}

const leggiJson = (st, k, d) => {
  try {
    const v = JSON.parse(st?.getItem(k) || "null");
    return v ?? d;
  } catch {
    return d;
  }
};

// IL GIRO: si rileggono solo i Kindle con un'ora nuova (`leggiOre` da' le
// righe { dispositivo, ora }, `leggiRighe(dispositivi)` le loro ore), e il
// loro cassetto entra nel registro. Torna quanti Kindle sono entrati.
export async function giroTempoKindle({ leggiOre, leggiRighe, leggiTempo, scriviTempo, st = globalThis.localStorage }) {
  const visto = leggiJson(st, CHIAVE_VISTO, {});
  const nuovi = (await leggiOre()).filter((r) => r?.dispositivo && visto[r.dispositivo] !== r.ora);
  if (!nuovi.length) return 0;
  const righe = await leggiRighe(nuovi.map((r) => r.dispositivo));
  const arrivato = registroDalKindle(righe);
  scriviTempo(fondiTempo(leggiTempo(), arrivato));
  const ora = new Map(nuovi.map((r) => [r.dispositivo, r.ora]));
  for (const r of righe) if (r?.dispositivo && ora.has(r.dispositivo)) visto[r.dispositivo] = ora.get(r.dispositivo);
  try {
    st?.setItem(CHIAVE_VISTO, JSON.stringify(visto));
  } catch {
    /* si rilegge al giro dopo: il registro si fonde uguale */
  }
  return Object.keys(arrivato).length;
}

// quanto hai letto sul Kindle in un anno, in minuti (per la sezione del Kindle)
export function minutiDelKindle(registro, anno) {
  let s = 0;
  for (const [cassetto, giorni] of Object.entries(registro || {})) {
    if (!cassetto.startsWith(PREFISSO_KINDLE)) continue;
    for (const [g, v] of Object.entries(giorni || {})) if (g.startsWith(`${anno}-`)) s += Number(v) || 0;
  }
  return Math.round(s / 60);
}
