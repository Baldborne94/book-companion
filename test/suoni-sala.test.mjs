// I SUONI DELLA STANZA: bassi, piu' forti vicino al fuoco, giu' sotto la
// musica, zitti a sala ferma o dietro, e spegnibili
import { pianta, STANZA, CAMINO } from "../src/lib/sala.js";
import { sorgenteDelSuono, distanzaDalSuono, guadagni, volumeDelFuoco, VOLUME, SOTTO_LA_MUSICA, FONDO, RAGGIO_FUOCO, suoniAccesi, segnaSuoni } from "../src/lib/suoniSala.js";

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
};

export default async (t) => {
  t.eq("al fuoco tutto, alla sua distanza la metà", `${volumeDelFuoco(0)}|${volumeDelFuoco(RAGGIO_FUOCO)}`, "1|0.5");
  t.c("più lontano, più piano", volumeDelFuoco(8) < volumeDelFuoco(4) && volumeDelFuoco(4) < volumeDelFuoco(1) && guadagni({ distanza: 8 }).vicino < guadagni({ distanza: 1 }).vicino / 4, "");
  t.c("mai invadente: anche accanto al fuoco resta sotto un quinto", guadagni({ distanza: 0 }).vicino <= 0.2 && VOLUME <= 0.2, "");
  const vicino = guadagni({ distanza: 1 });
  const conMusica = guadagni({ distanza: 1, musica: true });
  t.eq("sotto la musica tutto giù di un quarto", `${(conMusica.vicino / vicino.vicino).toFixed(2)}|${(conMusica.fondo / vicino.fondo).toFixed(2)}`, `${SOTTO_LA_MUSICA.toFixed(2)}|${SOTTO_LA_MUSICA.toFixed(2)}`);
  t.eq("il fondo della stanza non dipende dal fuoco", guadagni({ distanza: 30 }).fondo, VOLUME * FONDO);
  t.eq("senza camino niente fuoco, il fondo sì", JSON.stringify(guadagni({})), JSON.stringify({ vicino: 0, fondo: VOLUME * FONDO }));
  for (const [chi, opz] of [["spenti", { acceso: false }], ["a sala ferma", { ferma: true }], ["con l'app dietro", { nascosta: true }]]) t.eq(`zitti ${chi}`, JSON.stringify(guadagni({ distanza: 0, ...opz })), JSON.stringify({ vicino: 0, fondo: 0 }));
  const st = memoria();
  t.c("accesi finché non li spegni", suoniAccesi(st), "");
  segnaSuoni(false, st);
  t.c("spenti si ricordano", !suoniAccesi(st), "");
  segnaSuoni(true, st);
  t.c("e si riaccendono", suoniAccesi(st), "");
  // dove suona ogni stanza: il camino dei Libri, la finestra tonda dei Manga,
  // il neon della fumetteria, i tavoli da gioco di Warhammer, l'albero della rotonda;
  // le altre stanze non hanno una voce loro
  const libri = pianta([], "saga", STANZA.libri);
  const manga = pianta([], "saga", STANZA.manga);
  const camino = libri.decori.find((d) => d.cosa === "camino");
  const finestra = manga.decori.find((d) => d.cosa === "finestra");
  t.eq("nei Libri il camino, davanti alla sua bocca", JSON.stringify(sorgenteDelSuono(libri)), JSON.stringify({ voce: "camino", x: camino.x, z: libri.confini.z0 + CAMINO.fondo }));
  t.eq("nei Manga la pioggia e il furin alla finestra tonda", JSON.stringify(sorgenteDelSuono(manga)), JSON.stringify({ voce: "pioggia", x: finestra.x, z: manga.confini.z0 + 0.3 }));
  const fumetti = pianta([], "saga", STANZA.fumetti);
  const neon = fumetti.decori.find((d) => d.cosa === "neon");
  t.eq("nella fumetteria l'insegna al neon (e il giradischi)", JSON.stringify(sorgenteDelSuono(fumetti)), JSON.stringify({ voce: "neon", x: neon.x, z: fumetti.confini.z0 + 0.3 }));
  // nel negozio di Warhammer i dadi ai due tavoli da gioco, e si sentono dal
  // piu' vicino
  const wh = pianta([], "saga", STANZA.warhammer);
  const tavoli = wh.arredi.filter((a) => /^campo/.test(a.tipo));
  const dadi = sorgenteDelSuono(wh);
  t.c("nel negozio di Warhammer i dadi, a tutti e due i tavoli da gioco", dadi?.voce === "dadi" && tavoli.length === 2 && dadi.punti.length === 2 && tavoli.every((a) => dadi.punti.some((q) => q.x === a.x && q.z === a.z)), JSON.stringify(dadi));
  const [a, b] = tavoli;
  t.eq("accanto a un tavolo si è vicini, qualunque sia", [distanzaDalSuono(dadi, a.x, a.z), distanzaDalSuono(dadi, b.x, b.z)].join(), "0,0");
  t.eq("e lontano si conta dal più vicino", distanzaDalSuono(dadi, a.x + 1, a.z), 1);
  t.eq("una voce sola si conta dal suo punto", distanzaDalSuono({ x: 0, z: 0 }, 3, 4), 5);
  t.eq("senza voce si è lontanissimi", distanzaDalSuono(null, 0, 0), Infinity);
  // e nella rotonda le pagine all'albero dei libri, al centro
  const ro = pianta([], "saga", STANZA.biblioteca);
  t.eq("nella rotonda le pagine, all'albero dei libri", JSON.stringify(sorgenteDelSuono(ro)), JSON.stringify({ voce: "pagine", x: ro.cerchio.x, z: ro.cerchio.z }));
  t.eq("e nessuna stanza senza voce", [STANZA.libri, STANZA.manga, STANZA.fumetti, STANZA.warhammer, STANZA.biblioteca].filter((s) => !sorgenteDelSuono(pianta([], "saga", s))).length, 0);
  t.eq("una pianta senza niente è zitta", sorgenteDelSuono({ decori: [], arredi: [] }), null);
};
