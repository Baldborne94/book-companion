// I FOTOGRAMMI DELLA SALA (la sala a dito sul tablet del lettore: la sua
// scheda grafica e' piu' debole di quella del computer, e quanto va fluida
// lo dice solo il suo rapporto). Ogni visita a una stanza lascia una voce:
// quanti fotogrammi al secondo di solito, quanto e' lungo uno su venti,
// quanti oltre `LENTO`, e il dispositivo (a dito, misura, densita', luci).
// Solo numeri, mai titoli.
const KEY = "bc_sala_fps";
export const TENUTE = 40;
// meno di cosi' non e' una visita: entrati e usciti
export const QUADRI_MIN = 120;
// un fotogramma oltre questo si vede scattare
export const LENTO = 50;

const mediana = (xs) => {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.floor(o.length / 2)];
};
const quantile = (xs, q) => {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.floor(q * o.length))];
};

export function vocePerVisita({ stanza, tempi = [], dito = false, larga = 0, alta = 0, dpr = 1, luci = 0, ver = "?", ora = Date.now() }) {
  if (tempi.length < QUADRI_MIN) return null;
  return {
    q: ora,
    v: ver,
    s: stanza,
    n: tempi.length,
    fps: Math.round(1000 / mediana(tempi)),
    p95: Math.round(quantile(tempi, 0.95)),
    lenti: tempi.filter((t) => t > LENTO).length,
    d: dito ? 1 : 0,
    w: Math.round(larga),
    h: Math.round(alta),
    r: Math.round(dpr * 100) / 100,
    l: luci,
  };
}

const leggi = (st) => {
  try {
    const v = JSON.parse(st.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export function segnaVisita(voce, { st = globalThis.localStorage, tenute = TENUTE } = {}) {
  if (!voce) return;
  try {
    st.setItem(KEY, JSON.stringify([...leggi(st), voce].slice(-tenute)));
  } catch {
    /* una misura che non si scrive non deve fermare la visita */
  }
}

export const visiteAnnotate = (st = globalThis.localStorage) => {
  try {
    return leggi(st);
  } catch {
    return [];
  }
};

export function svuotaVisite(st = globalThis.localStorage) {
  try {
    st.removeItem(KEY);
  } catch {
    /* niente */
  }
}

// Le righe per il rapporto: per stanza e per modo (a dito o col mouse), le
// visite, i fotogrammi tipici, uno su venti e i lenti
export function righeSala(voci = []) {
  if (!voci.length) return [];
  const out = [`La sala, fotogrammi misurati: ${voci.length} ${voci.length === 1 ? "visita" : "visite"}`];
  const gruppi = new Map();
  for (const v of voci) {
    const k = `${v.s} · ${v.d ? "a dito" : "col mouse"}`;
    gruppi.set(k, [...(gruppi.get(k) || []), v]);
  }
  for (const [k, vv] of gruppi) {
    const quadri = vv.reduce((n, v) => n + v.n, 0);
    const lenti = vv.reduce((n, v) => n + v.lenti, 0);
    out.push(`${k}: ${vv.length} · ${mediana(vv.map((v) => v.fps))} al secondo · uno su venti oltre ${mediana(vv.map((v) => v.p95))} ms${lenti ? ` · oltre ${LENTO} ms: ${lenti} su ${quadri}` : ""}`);
  }
  const ultima = voci[voci.length - 1];
  out.push(`Lo schermo dell'ultima: ${ultima.w}×${ultima.h} a densità ${String(ultima.r).replace(".", ",")}, ${ultima.l} luci`);
  return out;
}
