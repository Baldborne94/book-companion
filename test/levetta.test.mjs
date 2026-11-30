// LA LEVETTA DELLA SALA A DITO (`lib/levetta.js`). Sbaglia in silenzio se il
// pollice appoggiato cammina, se di lato fa il passo invece di girare (il
// lettore ha voluto che le frecce girassero), se il verso e' rovesciato
// (lo schermo ha la y in giu'), o se un trascinamento prende un libro.
import { spintaDellaLevetta, pomello, toccoBreve, MORTO, OLTRE, TOCCO_STRADA, TOCCO_MS } from "../src/lib/levetta.js";

export default async (t) => {
  const R = 60;
  t.eq("il pollice appoggiato non cammina", spintaDellaLevetta(R * MORTO * 0.9, 0, R), null);
  t.eq("e senza raggio niente", spintaDellaLevetta(10, 10, 0), null);
  const su = spintaDellaLevetta(0, -R, R);
  t.c("in su si va avanti, tutta la forza, senza girare", su.avanti === 1 && Math.abs(su.gira) < 1e-12 && su.forza === 1 && !su.corsa, JSON.stringify(su));
  const giu = spintaDellaLevetta(0, R, R);
  t.c("in giu' si torna indietro", giu.avanti === -1, JSON.stringify(giu));
  const sx = spintaDellaLevetta(-R, 0, R);
  t.c("a sinistra si gira a sinistra (come la freccia), senza passo", sx.gira === 1 && Math.abs(sx.avanti) < 1e-12, JSON.stringify(sx));
  t.c("a destra a destra", spintaDellaLevetta(R, 0, R).gira === -1, "");
  const meta = spintaDellaLevetta(0, -R * (MORTO + (1 - MORTO) / 2), R);
  t.vicino("a meta' strada meta' forza, che parte da zero oltre la zona morta", meta.forza, 0.5, 1e-9);
  const obliquo = spintaDellaLevetta(R, -R, R);
  t.c("in diagonale si cammina e si gira insieme", obliquo.avanti > 0.6 && obliquo.gira < -0.6 && Math.abs(Math.hypot(obliquo.avanti, obliquo.gira) - 1) < 1e-9, JSON.stringify(obliquo));
  t.c("oltre il cerchio si corre", spintaDellaLevetta(0, -R * OLTRE, R).corsa && !spintaDellaLevetta(0, -R * (OLTRE - 0.05), R).corsa, "");
  t.eq("il pomello sta sotto il dito dentro il cerchio", JSON.stringify(pomello(20, -30, R)), JSON.stringify({ x: 20, y: -30 }));
  const fuori = pomello(0, -3 * R, R);
  t.c("e sul bordo quando il dito esce", fuori.x === 0 && fuori.y === -R, JSON.stringify(fuori));
  t.c("un tocco e' breve e fermo", toccoBreve(TOCCO_STRADA - 1, TOCCO_MS - 1), "");
  t.c("un trascinamento non e' un tocco", !toccoBreve(TOCCO_STRADA, 100), "");
  t.c("e nemmeno il dito tenuto a lungo", !toccoBreve(0, TOCCO_MS), "");
};
