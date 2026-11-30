// LA SALA SCEGLIE LA SUA RISOLUZIONE (il lettore sul tablet: «l'ingresso
// lagga parecchio»). Misurato nella rotonda col disegno software, alla
// misura del tablet: a densità 1,33 un fotogramma costava 511 ms, a 1 325,
// a 0,8 227. I pixel pesano più di ogni altra cosa (le luci, sette, ogni
// pixel le somma tutte). Si parte dalla densità dello schermo e, se la
// mediana degli ultimi fotogrammi è lenta, si scende di un gradino, fino al
// minimo; mai su durante una visita (un'immagine che si affina e si sgrana
// sotto gli occhi è peggio di una un po' morbida). Il gradino raggiunto si
// ricorda per stanza, sul dispositivo: la prossima visita parte da lì.

export const MINIMO = 0.75;
export const MASSIMO = 2;
// più lento di 40 fotogrammi al secondo
export const LENTO_MS = 25;
// la finestra su cui si guarda la mediana: quanti fotogrammi
export const FINESTRA = 30;
export const GRADINO = 0.85;
const CHIAVE = "bc_sala_risoluzione";

const tondo = (x) => Math.round(x * 100) / 100;

export function mediana(tempi = []) {
  if (!tempi.length) return 0;
  const v = [...tempi].sort((a, b) => a - b);
  return v[v.length >> 1];
}

// il gradino dopo questo, guardando gli ultimi `FINESTRA` fotogrammi
export function prossimaRisoluzione(tempi = [], attuale = 1, minimo = MINIMO) {
  if (tempi.length < FINESTRA || attuale <= minimo) return attuale;
  if (mediana(tempi.slice(-FINESTRA)) <= LENTO_MS) return attuale;
  return Math.max(minimo, tondo(attuale * GRADINO));
}

// da dove parte una visita: la densità dello schermo (al più `MASSIMO`), o
// il gradino che questa stanza aveva raggiunto, se è più basso
export function risoluzioneDiPartenza(densita = 1, ricordata = null) {
  const schermo = Math.min(Number(densita) || 1, MASSIMO);
  const r = Number(ricordata);
  return r >= MINIMO && r < schermo ? r : schermo;
}

export function risoluzioneRicordata(stanza, memoria = globalThis.localStorage) {
  try {
    return JSON.parse(memoria?.getItem(CHIAVE) || "{}")[stanza] ?? null;
  } catch {
    return null;
  }
}

export function ricordaRisoluzione(stanza, valore, memoria = globalThis.localStorage) {
  try {
    const tutte = JSON.parse(memoria?.getItem(CHIAVE) || "{}");
    tutte[stanza] = valore;
    memoria?.setItem(CHIAVE, JSON.stringify(tutte));
  } catch {
    // senza memoria si ricomincia dalla densità dello schermo: va bene lo stesso
  }
}
