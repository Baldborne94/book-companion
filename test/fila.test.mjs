// UNA FILA CHE SCORRE DI LATO LO DICE (`lib/fila.js`, il giro di controllo:
// «Appena arrivati» finiva con una copertina tagliata sul bordo e niente
// diceva che la fila continuava).
import { bordiDellaFila, mascheraDellaFila, SFUMA } from "../src/lib/fila.js";

export default async function (t) {
  // il tablet in verticale: una fila da 1400 in una finestra da 860
  const B = (x) => JSON.stringify(bordiDellaFila(x));
  const fila = (scrollLeft) => B({ scrollLeft, scrollWidth: 1400, clientWidth: 860 });
  t.eq("all'inizio sfuma solo a destra", fila(0), JSON.stringify({ prima: false, dopo: true }));
  t.eq("a meta' sfuma da tutt'e due le parti", fila(300), JSON.stringify({ prima: true, dopo: true }));
  t.eq("in fondo sfuma solo a sinistra", fila(540), JSON.stringify({ prima: true, dopo: false }));
  // a densita' 1,33 lo scorrimento si ferma su frazioni di pixel
  t.eq("in fondo per un soffio e' in fondo", fila(539.4), JSON.stringify({ prima: true, dopo: false }));
  t.eq("all'inizio per un soffio e' all'inizio", fila(0.6), JSON.stringify({ prima: false, dopo: true }));
  t.eq("una fila che sta nello schermo non sfuma", B({ scrollLeft: 0, scrollWidth: 860, clientWidth: 860 }), JSON.stringify({ prima: false, dopo: false }));
  t.eq("… nemmeno se avanza mezzo pixel", B({ scrollLeft: 0, scrollWidth: 860.5, clientWidth: 860 }), JSON.stringify({ prima: false, dopo: false }));
  t.eq("un elemento che non c'e' ancora non sfuma", B({}), JSON.stringify({ prima: false, dopo: false }));

  t.eq("niente da dire, niente maschera", mascheraDellaFila({ prima: false, dopo: false }), "none");
  const dx = mascheraDellaFila({ prima: false, dopo: true });
  t.c("a destra la maschera finisce trasparente", /transparent 100%\)$/.test(dx), dx);
  t.c("… e a sinistra resta piena", /^linear-gradient\(to right, #000 0,/.test(dx), dx);
  const sx = mascheraDellaFila({ prima: true, dopo: false });
  t.c("a sinistra comincia trasparente", /^linear-gradient\(to right, transparent 0, #000 \d+px/.test(sx), sx);
  t.c("… e a destra resta piena", /#000 100%\)$/.test(sx), sx);
  t.c("la sfumatura e' larga quanto detto", mascheraDellaFila({ prima: true, dopo: true }).includes(`${SFUMA}px`) && mascheraDellaFila({ prima: true, dopo: true }, 20).includes("calc(100% - 20px)"));
}
