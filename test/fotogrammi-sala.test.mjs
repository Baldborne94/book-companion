// I FOTOGRAMMI DELLA SALA (`lib/fotogrammiSala.js`) e il loro posto nel
// rapporto dei guasti. Sbagliano in silenzio se una visita di un attimo
// conta come una misura, se la media nasconde gli scatti (si guarda la
// mediana e uno su venti), se mescolano il dito col mouse, o se il conto
// supera il tetto.
import { vocePerVisita, segnaVisita, visiteAnnotate, svuotaVisite, righeSala, TENUTE, QUADRI_MIN, LENTO } from "../src/lib/fotogrammiSala.js";
import { rapporto } from "../src/lib/registro.js";

function memoria() {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)), removeItem: (k) => delete m[k] };
}

export default async (t) => {
  t.eq("entrati e usciti non e' una visita", vocePerVisita({ stanza: "libri", tempi: Array(QUADRI_MIN - 1).fill(16) }), null);
  // 95 fotogrammi da 20 ms e 5 da 100: la mediana dice 50 al secondo, uno su venti 100
  const tempi = [...Array(190).fill(20), ...Array(10).fill(100)];
  const v = vocePerVisita({ stanza: "warhammer", tempi, dito: true, larga: 902.4, alta: 1503, dpr: 1.3333, luci: 23, ver: "abc", ora: 7 });
  t.eq("la voce: solo numeri", JSON.stringify(v), JSON.stringify({ q: 7, v: "abc", s: "warhammer", n: 200, fps: 50, p95: 100, lenti: 10, d: 1, w: 902, h: 1503, r: 1.33, l: 23 }));
  const st = memoria();
  for (let i = 0; i < TENUTE + 5; i++) segnaVisita({ ...v, q: i }, { st });
  t.eq("si tengono le ultime", visiteAnnotate(st).length, TENUTE);
  t.eq("e la prima tenuta e' la piu' vecchia rimasta", visiteAnnotate(st)[0].q, 5);
  const vuota = memoria();
  segnaVisita(null, { st: vuota });
  t.eq("niente voce, niente scritto", visiteAnnotate(vuota).length, 0);
  svuotaVisite(st);
  t.eq("e si svuotano", visiteAnnotate(st).length, 0);

  const col = vocePerVisita({ stanza: "warhammer", tempi: Array(300).fill(10), dito: false, larga: 1500, alta: 860, dpr: 1, luci: 23 });
  const righe = righeSala([v, v, col]);
  t.eq("il rapporto conta le visite", righe[0], "La sala, fotogrammi misurati: 3 visite");
  t.eq("a dito a parte", righe[1], `warhammer · a dito: 2 · 50 al secondo · uno su venti oltre 100 ms · oltre ${LENTO} ms: 20 su 400`);
  t.eq("col mouse a parte, senza lenti da dire", righe[2], "warhammer · col mouse: 1 · 100 al secondo · uno su venti oltre 10 ms");
  t.eq("e lo schermo dell'ultima", righe[3], "Lo schermo dell'ultima: 1500×860 a densità 1, 23 luci");
  t.eq("niente visite, niente righe", righeSala([]).length, 0);
  t.c("nel rapporto dei guasti", rapporto({ sala: [v] }).includes("La sala, fotogrammi misurati: 1 visita"), "");
  t.c("e senza, niente", !rapporto({}).includes("La sala"), "");
};
