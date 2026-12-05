// LA MUSICA DELLE STANZE (`lib/musicaSala.js`): il lettore la voleva
// giapponese nei Manga, austera e cupa in Warhammer, «e così via». Le frasi
// si provano senza browser: le note nella scala della stanza, il registro, il
// passo, e il silenzio fra una frase e l'altra
import { fraseDi } from "../src/lib/musicaSala.js";

// le scale scritte qui, non lette dal modulo: una prova che legge la scala da
// chi la usa passa anche con la scala sbagliata
const SCALA_IN = [0, 1, 5, 7, 8]; // mi fa la si do
const FRIGIO = [0, 1, 3, 5, 7, 8, 10]; // re mib fa sol la sib do
const DORICO = [0, 2, 3, 5, 7, 9, 10]; // re mi fa sol la si do
const LIDIO = [0, 2, 4, 6, 7, 9, 11]; // fa sol la si do re mi
const STANZE_CON_MUSICA = ["camino", "dadi", "neon", "pagine", "pioggia"];
const ACCORDI_WARHAMMER = { i: [0, 3, 7], VI: [-4, 0, 3], VII: [-2, 1, 5], iv: [-7, -4, 0], II: [1, 5, 8] };
const ACCORDI_LIBRI = 5;
const GIRO_FUMETTI = [
  { basso: 38, accordo: [53, 57, 60, 64] },
  { basso: 43, accordo: [53, 59, 64] },
  { basso: 36, accordo: [52, 55, 59, 62] },
  { basso: 45, accordo: [55, 59, 60, 64] },
];

// un caso che si ripete, perche' una prova non dipenda dalla fortuna
const seme = (s) => () => {
  s = (s * 1664525 + 1013904223) % 4294967296;
  return s / 4294967296;
};
const molte = (voce, quante = 200) => {
  const caso = seme(7);
  const stato = {};
  return Array.from({ length: quante }, () => fraseDi(voce, caso, stato));
};
const note = (frasi, s) => frasi.flatMap((f) => f.eventi.filter((e) => !s || s.includes(e.s)).flatMap((e) => [].concat(e.n)));
const nellaScala = (n, radice, scala) => scala.includes((((n - radice) % 12) + 12) % 12);

export default async (t) => {
  t.c("ogni stanza con una voce ha la sua musica, ognuna diversa", new Set(STANZE_CON_MUSICA.map((v) => fraseDi(v, seme(3)).eventi.map((e) => e.s).sort().join())).size === STANZE_CON_MUSICA.length, "");

  // MANGA: il koto e lo shakuhachi nella scala in su mi, il velo su mi e si
  const manga = molte("pioggia");
  const giapponesi = note(manga);
  t.c("Manga: tutte le note nella scala in (mi fa la si do)", giapponesi.length > 500 && giapponesi.every((n) => nellaScala(n, 64, SCALA_IN)), giapponesi.filter((n) => !nellaScala(n, 64, SCALA_IN)).join());
  t.c("…col koto, e lo shakuhachi ogni tanto", manga.some((f) => f.eventi.some((e) => e.s === "shakuhachi")) && manga.filter((f) => f.eventi.some((e) => e.s === "shakuhachi")).length < manga.length * 0.7, "");
  t.c("…e fra una frase e l'altra almeno tre secondi di silenzio del koto", manga.every((f) => f.lungo - Math.max(...f.eventi.filter((e) => e.s === "koto").map((e) => e.t)) >= 3), "");

  // WARHAMMER: coro e organo gravi, accordi lunghi, nel frigio di re
  const wh = molte("dadi");
  const coro = note(wh, ["coro", "voce", "organo"]);
  t.c("Warhammer: coro, voce e organo nel frigio di re", coro.every((n) => nellaScala(n, 50, FRIGIO)), coro.filter((n) => !nellaScala(n, 50, FRIGIO)).join());
  t.c("…gravi: niente sopra il la4", coro.every((n) => n <= 69) && Math.min(...coro) <= 38, `${Math.min(...coro)}-${Math.max(...coro)}`);
  t.c("…lenti: un accordo dura almeno sette secondi", wh.every((f) => f.eventi.find((e) => e.s === "coro").d >= 7), "");
  t.c("…sopra un bordone fermo su re e la", wh.every((f) => f.eventi.some((e) => e.s === "organo" && [].concat(e.n).join() === "38,45")), "");
  const giri = wh.map((f) => [].concat(f.eventi.find((e) => e.s === "coro").n).slice(1).map((n) => n - 50).join());
  const nomi = Object.fromEntries(Object.entries(ACCORDI_WARHAMMER).map(([k, v]) => [v.join(), k]));
  t.c("…che passa per tutti i suoi accordi, il secondo bemolle compreso", new Set(giri.map((g) => nomi[g])).size === Object.keys(ACCORDI_WARHAMMER).length, [...new Set(giri)].join(" | "));
  t.c("…e la campana a morto è rara", wh.filter((f) => f.eventi.some((e) => e.s === "campana")).length < wh.length * 0.45, "");

  // LIBRI: l'arpa in dorico, a arpeggi, sopra gli archi
  const libri = molte("camino");
  const doriche = note(libri);
  t.c("Libri: l'arpa, gli archi e il flauto in re dorico", doriche.every((n) => nellaScala(n, 62, DORICO)), doriche.filter((n) => !nellaScala(n, 62, DORICO)).join());
  t.c("…otto note d'arpa per accordo, mai due insieme", libri.every((f) => {
    const arpa = f.eventi.filter((e) => e.s === "arpa").map((e) => e.t);
    return arpa.length === 8 && arpa.every((x, i) => i === 0 || x - arpa[i - 1] > 0.4);
  }), "");
  t.c("…e gli accordi cambiano", new Set(libri.map((f) => f.eventi.find((e) => e.s === "archi").n.join())).size === ACCORDI_LIBRI, "");

  // FUMETTERIA: il giro lo-fi, una battuta per accordo, sempre nello stesso ordine
  const fumetti = molte("neon", 8);
  t.eq("fumetteria: il giro lo-fi, in ordine e da capo", fumetti.map((f) => f.eventi[0].n.join()).join(" | "), [...GIRO_FUMETTI, ...GIRO_FUMETTI].map((g) => g.accordo.join()).join(" | "));
  t.c("…col basso sulla prima", fumetti.every((f, i) => f.eventi.some((e) => e.s === "basso" && e.t === 0 && e.n === GIRO_FUMETTI[i % 4].basso)), "");

  // ROTONDA: la celesta sale in fa lidio sopra il coro d'aria
  const rotonda = molte("pagine");
  const lidie = note(rotonda);
  t.c("rotonda: celesta e aria in fa lidio", lidie.every((n) => nellaScala(n, 65, LIDIO)), lidie.filter((n) => !nellaScala(n, 65, LIDIO)).join());
  t.c("…la celesta nell'acuto", note(rotonda, ["celesta"]).every((n) => n >= 77), "");
  t.c("…e l'aria alterna fa e sol sopra fa", rotonda.every((f, i) => i === 0 || f.eventi.find((e) => e.s === "aria").n.join() !== rotonda[i - 1].eventi.find((e) => e.s === "aria").n.join()), "");

  // e ogni frase lascia il posto alla dopo: niente di fermo, niente di infinito
  for (const voce of STANZE_CON_MUSICA) t.c(`${voce}: ogni frase dura fra tre e venti secondi`, molte(voce, 60).every((f) => f.lungo >= 3 && f.lungo <= 20), "");
};
