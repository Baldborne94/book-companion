import { setCfi, cronologia, removeAnnotations } from "../src/lib/annotations.js";

export default async t => {
  const originale = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const dati = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: k => dati.get(k) ?? null,
    setItem: (k,v) => dati.set(k, String(v)),
    removeItem: k => dati.delete(k),
  } });
  try {
    const salva = p => setCfi("a", String(p), false);
    salva(1);
    salva(1);
    t.c("nessun doppione", cronologia("a").length === 0);
    for (let i = 2; i <= 25; i++) salva(i);
    t.c("ultime venti", cronologia("a").length === 20 && cronologia("a")[19].cfi === "5");
    salva(22);
    salva(23);
    t.c("riordina senza duplicati", cronologia("a")[0].cfi === "22" && cronologia("a").filter(p => p.cfi === "22").length === 1);
    t.c("per libro", !cronologia("b").length);
    removeAnnotations("a");
    t.c("rimozione", !cronologia("a").length);
  } finally {
    if (originale) Object.defineProperty(globalThis, "localStorage", originale);
    else delete globalThis.localStorage;
  }
};
