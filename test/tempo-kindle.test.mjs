// IL TEMPO LETTO SUL KINDLE (`lib/tempoKindle.js`): le ore della statistica di
// KOReader, mandate dal plugin, come cassetto del registro del tempo.
// `kosync-tempo.json` e' quel che il NAS ha ricevuto da KOReader vero.
import { readFileSync } from "node:fs";
import { giorniDalleOre, registroDalKindle, giroTempoKindle, minutiDelKindle, cassettoDelKindle, CHIAVE_VISTO } from "../src/lib/tempoKindle.js";
import { giornoDi, perGiorno } from "../src/lib/tempo.js";

const vero = JSON.parse(readFileSync(new URL("./kosync-tempo.json", import.meta.url), "utf8"));
const secondi = (d) => Math.round(new Date(...d).getTime() / 1000);
const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

export default async (t) => {
  // quel che KOReader ha scritto e il plugin ha mandato
  const totPagine = vero.pagine.reduce((s, [, d]) => s + d, 0);
  const totOre = Object.values(vero.riga.ore).reduce((s, v) => s + v, 0);
  t.eq("il plugin manda tutto il tempo della statistica, ora per ora", totOre, totPagine);
  for (const [inizio] of vero.pagine) t.c(`la pagina delle ${inizio} sta nella sua ora`, String(inizio - (inizio % 3600)) in vero.riga.ore);
  const reg = registroDalKindle([vero.riga]);
  const cassetto = reg[cassettoDelKindle("KINDLEPROVA")];
  t.c("il Kindle e' un cassetto del registro", !!cassetto);
  t.eq("coi suoi secondi", Object.values(cassetto).reduce((s, v) => s + v, 0), totPagine);
  for (const [ora, s] of Object.entries(vero.riga.ore)) t.c(`l'ora ${ora} va nel suo giorno`, cassetto[giornoDi(Number(ora) * 1000)] >= s);

  // le ore diventano giorni nell'ora locale
  const sera = secondi([2026, 11, 6, 23, 0]);
  const notte = secondi([2026, 11, 7, 0, 0]);
  const giorni = giorniDalleOre({ [sera]: 1200, [notte]: 600, [secondi([2026, 11, 7, 9, 0])]: 900 });
  t.eq("le undici di sera sono di quel giorno", giorni["2026-12-06"], 1200);
  t.eq("mezzanotte e' del giorno dopo, e le ore dello stesso giorno si sommano", giorni["2026-12-07"], 1500);
  t.eq("un'ora non ha piu' di un'ora", giorniDalleOre({ [sera]: 99999 })["2026-12-06"], 3600);
  t.eq("niente di storto", JSON.stringify(giorniDalleOre({ x: 10, 0: 10, [sera]: -5, [notte]: "a" })), "{}");
  t.eq("niente senza ore", JSON.stringify(registroDalKindle([{ dispositivo: "A", ore: null }, { ore: { [sera]: 10 } }])), "{}");
  const due = registroDalKindle([{ dispositivo: "A", ore: { [sera]: 60 } }, { dispositivo: "B", ore: { [sera]: 120 } }]);
  t.eq("due Kindle, due cassetti, che si sommano nel giorno", perGiorno(due)["2026-12-06"], 180);

  // il giro: si legge solo quel che e' cambiato, e si fonde col registro
  let registro = { tablet: { "2026-12-06": 300 } };
  const st = memoria();
  let ore = { [sera]: 600 };
  let ora = 10;
  let letti = 0;
  const giro = () =>
    giroTempoKindle({
      leggiOre: async () => [{ dispositivo: "K1", ora }],
      leggiRighe: async (d) => {
        letti++;
        return d.includes("K1") ? [{ dispositivo: "K1", ore }] : [];
      },
      leggiTempo: () => registro,
      scriviTempo: (r) => (registro = r),
      st,
    });
  t.eq("il primo giro porta il Kindle", await giro(), 1);
  t.eq("il tempo del Kindle nel giorno", perGiorno(registro)["2026-12-06"], 900);
  t.eq("e quello del tablet resta suo", registro.tablet["2026-12-06"], 300);
  t.c("l'ora vista si ricorda", JSON.parse(st.getItem(CHIAVE_VISTO)).K1 === 10);
  t.eq("stessa ora, niente da rileggere", await giro(), 0);
  t.eq("e non si chiede", letti, 1);
  ore = { [sera]: 900, [notte]: 300 };
  ora = 11;
  t.eq("ora nuova, si rilegge", await giro(), 1);
  t.eq("il giorno cresce", registro[cassettoDelKindle("K1")]["2026-12-06"], 900);
  t.eq("e arriva il giorno dopo", registro[cassettoDelKindle("K1")]["2026-12-07"], 300);
  // uno stato del Kindle con meno tempo (statistica azzerata) non toglie il tempo gia' contato
  ore = { [sera]: 60 };
  ora = 12;
  await giro();
  t.eq("il tempo contato non scende", registro[cassettoDelKindle("K1")]["2026-12-06"], 900);
  // il tablet e il computer scrivono lo stesso cassetto
  let altro = {};
  await giroTempoKindle({
    leggiOre: async () => [{ dispositivo: "K1", ora: 11 }],
    leggiRighe: async () => [{ dispositivo: "K1", ore: { [sera]: 900, [notte]: 300 } }],
    leggiTempo: () => altro,
    scriviTempo: (r) => (altro = r),
    st: memoria(),
  });
  t.eq("lo stesso stato da' lo stesso cassetto su un altro dispositivo", JSON.stringify(altro[cassettoDelKindle("K1")]), JSON.stringify(registro[cassettoDelKindle("K1")]));
  // un giro con la rete giu' non segna l'ora come vista
  const st2 = memoria();
  await giroTempoKindle({
    leggiOre: async () => [{ dispositivo: "K2", ora: 5 }],
    leggiRighe: async () => [],
    leggiTempo: () => ({}),
    scriviTempo: () => {},
    st: st2,
  }).catch(() => {});
  t.c("un Kindle che non e' arrivato non si segna visto", !JSON.parse(st2.getItem(CHIAVE_VISTO) || "{}").K2);

  // quanto sul Kindle quest'anno, per la sezione del Kindle
  t.eq("i minuti del Kindle dell'anno, solo i suoi cassetti", minutiDelKindle({ ...registro, tablet: { "2026-12-06": 6000 } }, 2026), 20);
  t.eq("e solo quell'anno", minutiDelKindle(registro, 2025), 0);
};
