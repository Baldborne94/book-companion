// I SUONI DELLA STANZA: bassi, piu' forti vicino al fuoco, giu' sotto la
// musica, zitti a sala ferma o dietro, e spegnibili
import { guadagni, volumeDelFuoco, VOLUME, SOTTO_LA_MUSICA, FONDO, RAGGIO_FUOCO, suoniAccesi, segnaSuoni } from "../src/lib/suoniSala.js";

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
};

export default async (t) => {
  t.eq("al fuoco tutto, alla sua distanza la metà", `${volumeDelFuoco(0)}|${volumeDelFuoco(RAGGIO_FUOCO)}`, "1|0.5");
  t.c("più lontano, più piano", volumeDelFuoco(8) < volumeDelFuoco(4) && volumeDelFuoco(4) < volumeDelFuoco(1) && guadagni({ distanza: 8 }).fuoco < guadagni({ distanza: 1 }).fuoco / 4, "");
  t.c("mai invadente: anche accanto al fuoco resta sotto un quinto", guadagni({ distanza: 0 }).fuoco <= 0.2 && VOLUME <= 0.2, "");
  const vicino = guadagni({ distanza: 1 });
  const conMusica = guadagni({ distanza: 1, musica: true });
  t.eq("sotto la musica tutto giù di un quarto", `${(conMusica.fuoco / vicino.fuoco).toFixed(2)}|${(conMusica.fondo / vicino.fondo).toFixed(2)}`, `${SOTTO_LA_MUSICA.toFixed(2)}|${SOTTO_LA_MUSICA.toFixed(2)}`);
  t.eq("il fondo della stanza non dipende dal fuoco", guadagni({ distanza: 30 }).fondo, VOLUME * FONDO);
  t.eq("senza camino niente fuoco, il fondo sì", JSON.stringify(guadagni({})), JSON.stringify({ fuoco: 0, fondo: VOLUME * FONDO }));
  for (const [chi, opz] of [["spenti", { acceso: false }], ["a sala ferma", { ferma: true }], ["con l'app dietro", { nascosta: true }]]) t.eq(`zitti ${chi}`, JSON.stringify(guadagni({ distanza: 0, ...opz })), JSON.stringify({ fuoco: 0, fondo: 0 }));
  const st = memoria();
  t.c("accesi finché non li spegni", suoniAccesi(st), "");
  segnaSuoni(false, st);
  t.c("spenti si ricordano", !suoniAccesi(st), "");
  segnaSuoni(true, st);
  t.c("e si riaccendono", suoniAccesi(st), "");
};
