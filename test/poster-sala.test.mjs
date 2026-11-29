// I POSTER DELLA STANZA DI WARHAMMER: le immagini di Fandom scaricate e le
// copertine, il 40K a sinistra e il Fantasy a destra, nessuna due volte
import { posterDellaStanza, vociPerPoster, VOCI_DEL_40K } from "../src/lib/posterSala.js";
import { ROMANZI_A_SE } from "../src/lib/sala.js";

export default async (t) => {
  const voci = vociPerPoster(["The Horus Heresy", ROMANZI_A_SE, "Gaunt's Ghosts", "the horus heresy"]);
  t.eq("prima le serie del lettore, poi le voci del 40K", voci.slice(0, 2).join("|"), "The Horus Heresy|Gaunt's Ghosts");
  t.c("niente romanzi a sé, che non è una voce", !voci.includes(ROMANZI_A_SE), "");
  t.eq("e ogni voce una volta sola", voci.length, new Set(voci.map((v) => v.toLowerCase())).size);
  t.c("le voci del 40K ci sono tutte", VOCI_DEL_40K.every((v) => voci.includes(v)), "");

  const wiki = new Set(["The Horus Heresy", "Emperor of Mankind", "Space Marines"]);
  const immagine = async (titolo) => (wiki.has(titolo) ? `wiki:${titolo}` : null);
  const copertina = async (b) => (b.copertina ? `cop:${b.id}` : null);
  const libri40k = [{ id: "h1", copertina: true }, { id: "h2" }, { id: "h3", copertina: true }];
  const libriFantasy = [{ id: "f1", copertina: true }, { id: "f2", copertina: true }];
  const lati = [-1, 1, -1, 1, -1, 1];

  const poster = await posterDellaStanza({ lati, serie40k: ["The Horus Heresy"], libri40k, libriFantasy, immagine, copertina });
  t.eq("una per cornice", poster.length, lati.length);
  t.eq("a sinistra il 40K, le immagini del wiki alternate alle copertine", [poster[0], poster[2], poster[4]].join("|"), "wiki:The Horus Heresy|cop:h1|wiki:Emperor of Mankind");
  t.eq("a destra il Fantasy, le sue copertine", [poster[1], poster[3], poster[5]].join("|"), "cop:f1|cop:f2|");
  const veri = poster.filter(Boolean);
  t.eq("nessuna immagine due volte", veri.length, new Set(veri).size);
  t.c("un libro senza copertina non fa un poster", !veri.includes("cop:h2"), "");

  const senzaFantasy = await posterDellaStanza({ lati, serie40k: [], libri40k, libriFantasy: [], immagine, copertina });
  t.c("senza Fantasy il 40K su tutti e due i muri", senzaFantasy[1]?.startsWith("wiki:") || senzaFantasy[1]?.startsWith("cop:h"), JSON.stringify(senzaFantasy));
  const molte = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, copertina: true }));
  const tutteSinistra = await posterDellaStanza({ lati, serie40k: [], libri40k: molte, libriFantasy: [], immagine: async (v) => (v === "Space Marines" ? "wiki:sm" : null), copertina });
  t.eq("senza Fantasy si riempiono tutte le cornici, anche a destra", tutteSinistra.filter(Boolean).length, lati.length);
  const senzaWiki = await posterDellaStanza({ lati: [-1, -1], libri40k, libriFantasy: [], copertina });
  t.eq("senza immagini scaricate restano le copertine", senzaWiki.join("|"), "cop:h1|cop:h3");
  const rotto = await posterDellaStanza({ lati: [-1, -1], libri40k, immagine: async () => { throw new Error("x"); }, copertina });
  t.eq("un'immagine che non si legge non ferma le altre", rotto.join("|"), "cop:h1|cop:h3");
};
