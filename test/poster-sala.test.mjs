// I POSTER DELLA STANZA DI WARHAMMER: le immagini scelte dal lettore, poi le
// copertine, il 40K a sinistra e il Fantasy a destra, mai mischiati
import { posterDellaStanza, immaginiPerTipo } from "../src/lib/posterSala.js";

export default async (t) => {
  const copertina = async (b) => (b.copertina ? `cop:${b.id}` : null);
  const libri40k = [{ id: "h1", copertina: true }, { id: "h2" }, { id: "h3", copertina: true }];
  const libriFantasy = [{ id: "f1", copertina: true }];
  const lati = [-1, 1, -1, 1, -1, 1];

  const p = await posterDellaStanza({ lati, scelte40k: ["mia:aquila"], scelteFantasy: [], libri40k, libriFantasy, copertina });
  t.eq("una per cornice", p.length, lati.length);
  t.eq("a sinistra prima la scelta del lettore, poi le copertine del 40K", [p[0], p[2], p[4]].join("|"), "mia:aquila|cop:h1|cop:h3");
  t.eq("a destra le copertine del Fantasy, e le cornici vuote restano vuote", [p[1], p[3], p[5]].join("|"), "cop:f1||");
  t.c("un libro senza copertina non fa un poster", !p.includes("cop:h2"), "");

  const vuota = await posterDellaStanza({ lati, scelte40k: [], libri40k, libriFantasy: [], copertina });
  t.eq("una metà vuota non prende le immagini dell'altra", [vuota[1], vuota[3], vuota[5]].filter(Boolean).length, 0);
  const tante = await posterDellaStanza({ lati: [-1, -1], scelte40k: ["a", "b", "c"], libri40k, copertina });
  t.eq("più scelte che cornici: le prime", tante.join("|"), "a|b");
  const rotto = await posterDellaStanza({ lati: [-1, -1], libri40k: [{ id: "x" }, ...libri40k], copertina: async (b) => { if (b.id === "x") throw new Error("x"); return copertina(b); } });
  t.eq("una copertina che non si legge non ferma le altre", rotto.join("|"), "cop:h1|cop:h3");
  const stessa = await posterDellaStanza({ lati: [-1, -1, -1], libri40k: [{ id: "a", copertina: true }, { id: "a", copertina: true }], copertina });
  t.eq("e la stessa immagine non due volte", stessa.filter(Boolean).length, 1);
  // nella stanza dei Manga un pool solo, in fila, da qualunque muro
  const tutta = await posterDellaStanza({ lati, tutta: { scelte: ["mio:1"], libri: libri40k }, copertina });
  t.eq("nella stanza dei Manga le scelte e poi le copertine, in fila su tutti i muri", tutta.join("|"), "mio:1|cop:h1|cop:h3|||");

  // OGNI IMMAGINE APPENA C'E', alla sua cornice: la sala non aspetta tutte
  // le miniature (sul banco tre secondi l'una, oltre due minuti di muri vuoti)
  const arrivate = [];
  let lascia;
  const ferma = new Promise((ok) => (lascia = ok));
  const lenta = async (b) => {
    if (b.id === "h3") await ferma;
    return copertina(b);
  };
  const corsa = posterDellaStanza({ lati, scelte40k: ["mia:aquila"], libri40k, libriFantasy, copertina: lenta, arrivato: (i, url) => arrivate.push(`${i}:${url}`) });
  for (let k = 0; k < 5; k++) await Promise.resolve();
  t.eq("la scelta e la prima copertina si mostrano prima che arrivi la terza", arrivate.join("|"), "0:mia:aquila|2:cop:h1");
  lascia();
  const fatta = await corsa;
  t.eq("… poi la terza, al suo posto, e il Fantasy a destra", arrivate.join("|"), "0:mia:aquila|2:cop:h1|4:cop:h3|1:cop:f1");
  t.eq("e il risultato resta quello di sempre", fatta.join("|"), "mia:aquila|cop:f1|cop:h1||cop:h3|");

  // NEL NEGOZIO poster e scatole hanno le loro scelte, e le copertine
  // vengono da capi opposti: la stessa non sta su un poster e su una scatola
  {
    const libri = [{ id: "a", copertina: true }, { id: "b", copertina: true }, { id: "c", copertina: true }, { id: "d", copertina: true }];
    const lati = [-1, -1, -1, -1, 1];
    const tipi = ["poster", "scatola", "poster", "scatola", "scatola"];
    const visti = [];
    const r = await immaginiPerTipo({ lati, tipi, scelte: { poster: { [-1]: ["mio:poster"] }, scatola: { [-1]: ["mio:scatola"], [1]: ["mia:fan"] } }, libri40k: libri, libriFantasy: [], copertina, arrivato: (i, url) => visti.push(`${i}:${url}`) });
    t.eq("i poster: la scelta dei poster, poi le copertine dal primo libro", [r[0], r[2]].join("|"), "mio:poster|cop:a");
    t.eq("le scatole: la scelta delle scatole, poi le copertine dall'ultimo", [r[1], r[3]].join("|"), "mio:scatola|cop:d");
    t.eq("e il Fantasy la sua", r[4], "mia:fan");
    t.eq("ogni immagine detta al suo posto vero", visti.sort().join("|"), ["0:mio:poster", "1:mio:scatola", "2:cop:a", "3:cop:d", "4:mia:fan"].sort().join("|"));
    t.eq("senza tipi sono tutti poster", (await immaginiPerTipo({ lati: [-1, -1], scelte: { poster: { [-1]: ["x"] } }, libri40k: libri, copertina })).join("|"), "x|cop:a");
  }
};
