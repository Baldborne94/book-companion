// LE RACCOLTE «NON SUL KINDLE» (`lib/fuoriDalKindle.js`): quali libri
// escono, il catalogo che non li dice da nessuna parte (nemmeno in «Stai
// leggendo»), e la scelta che viaggia nella colonna del cuore con la lapide.
import { segnaFuori, raccolteFuori, libriFuori, eFuori, fondiFuori } from "../src/lib/fuoriDalKindle.js";
import { inViaggio, dalViaggio } from "../src/lib/votiRaccolte.js";
import { pagineDelCatalogo, scriviIlCatalogo, INDICE } from "../src/lib/catalogoKindle.js";
import { mergePrefs } from "../src/lib/syncCore.js";
import { fumettiDaCopiare } from "../src/lib/fumettiKindle.js";

const libri = [
  { id: "h1", title: "Hellboy: Seed of Destruction", author: "Mike Mignola", saga: "Hellboy", sagaOrder: 1, fileType: "cbz" },
  { id: "h2", title: "Hellboy: Wake the Devil", author: "Mike Mignola", saga: "Hellboy", sagaOrder: 2, fileType: "cbz" },
  { id: "m1", title: "The Amazing Screw-On Head", author: "Mike Mignola", fileType: "cbz" },
  { id: "k1", title: "Kingdom v07", author: "Yasuhisa Hara", saga: "Kingdom", sagaOrder: 7, fileType: "cbz", tipo: "manga" },
  { id: "n1", title: "Neverwhere", author: "Neil Gaiman" },
];
const sulNas = {
  h1: { pezzi: ["book-companion", "Fumetti", "Hellboy", "Hellboy 01.cbz"] },
  h2: { pezzi: ["book-companion", "Fumetti", "Hellboy", "Hellboy 02.cbz"] },
  m1: { pezzi: ["book-companion", "Fumetti", "Screw-On Head.cbz"] },
  k1: { pezzi: ["book-companion", "Manga", "Kingdom", "v07.cbz"] },
  n1: { pezzi: ["book-companion", "Libri", "Neverwhere.epub"] },
};
const ids = (s) => [...s].sort().join();

export default async (t) => {
  // ---- la scelta ------------------------------------------------------------------
  let l = segnaFuori([], "saga:hellboy", true, { nome: "Hellboy", ora: 10 });
  t.c("una saga esce dal Kindle", raccolteFuori(l).has("saga:hellboy"));
  t.eq("un genere no: non e' una raccolta", segnaFuori([], "genere:horror", true, { ora: 1 }).length, 0);
  l = segnaFuori(l, "saga:hellboy", false, { ora: 20 });
  t.c("rimessa, non e' piu' fuori", !raccolteFuori(l).has("saga:hellboy"));
  t.c("e lascia la lapide, perche' non risorga dall'altro dispositivo", l[0].deleted === true);

  // ---- quali libri ----------------------------------------------------------------
  const saga = raccolteFuori(segnaFuori([], "saga:hellboy", true, { ora: 1 }));
  t.eq("fuori la saga: i suoi volumi, non gli altri dello stesso autore", ids(libriFuori(libri, saga)), "h1,h2");
  const autore = raccolteFuori(segnaFuori([], "autore:mignola mike", true, { ora: 1 }));
  t.eq("fuori l'autore dallo scaffale: i suoi libri senza saga (le saghe stanno nella loro raccolta)", ids(libriFuori(libri, autore)), "m1");
  const tutto = raccolteFuori(segnaFuori([], "autore:mignola mike", true, { tutti: true, ora: 1 }));
  t.eq("fuori l'autore guardando la Libreria per autore: anche le sue saghe", ids(libriFuori(libri, tutto)), "h1,h2,m1");
  t.c("a «Autore» la raccolta tolta dallo scaffale non e' fuori tutta", !eFuori(autore, "autore:mignola mike", true) && eFuori(autore, "autore:mignola mike", false));
  t.c("tolta da «Autore» e' fuori anche guardata dallo scaffale", eFuori(tutto, "autore:mignola mike", true) && eFuori(tutto, "autore:mignola mike", false));
  t.eq("niente di fuori, nessun libro fuori", libriFuori(libri, new Map()).size, 0);

  // ---- il catalogo ----------------------------------------------------------------
  const stato = (id) => (id === "h2" ? "reading" : "unread");
  const tutte = (p) => [...p.values()].join("\n");
  const prima = pagineDelCatalogo(libri, sulNas, { base: "https://nas/libri/", casa: ["book-companion"], stato });
  t.c("di base Hellboy sta nel catalogo", /Wake the Devil/.test(tutte(prima)) && /Seed of Destruction/.test(tutte(prima)));
  const dopo = pagineDelCatalogo(libri, sulNas, { base: "https://nas/libri/", casa: ["book-companion"], stato, fuori: libriFuori(libri, saga) });
  t.c("fuori, Hellboy non c'e' da nessuna parte del catalogo", !/Hellboy/.test(tutte(dopo)), tutte(dopo).slice(0, 300));
  t.c("nemmeno in «Stai leggendo», dove c'era il volume in lettura", prima.has("leggendo.xml") && !dopo.has("leggendo.xml"));
  t.c("gli altri restano", /Screw-On Head/.test(tutte(dopo)) && /Kingdom/.test(tutte(dopo)) && /Neverwhere/.test(tutte(dopo)));
  t.c("e l'indice conta senza di lui", /<content type="text">1 volume<\/content>/.test(dopo.get(INDICE).split("Fumetti")[1] || ""));

  // la scrittura sul NAS: niente copertina e niente pagina che dica Hellboy
  const scritti = [];
  await scriviIlCatalogo("https://nas/libri/", ["book-companion"], libri, sulNas, {
    elenca: async () => [],
    carica: async (pezzi, blob) => scritti.push({ dove: pezzi.at(-1), testo: blob.type.includes("xml") ? await blob.text() : "" }),
    pesi: new Map(libri.map((b) => [b.id, 100])),
    miniatura: async () => new Blob(["x"], { type: "image/jpeg" }),
    stato,
    fuori: libriFuori(libri, saga),
  });
  t.c("sul NAS non sale la copertina di un volume fuori", !scritti.some((s) => /^h\d_/.test(s.dove)) && scritti.some((s) => /^k1_/.test(s.dove)));
  t.c("e nessuna pagina scritta lo dice", scritti.length > 3 && !scritti.some((s) => /Hellboy/.test(s.testo)));

  // le copie per il Kindle: i fumetti di una raccolta fuori non si preparano
  const pesati = Object.fromEntries(Object.entries(sulNas).map(([id, v]) => [id, { ...v, byte: 10 }]));
  t.eq("i fumetti di Hellboy non si copiano per il Kindle", fumettiDaCopiare(pesati, new Map(), { tolti: libriFuori(libri, saga) }).map((f) => f.id).sort().join(), "k1,m1");

  // ---- il viaggio -----------------------------------------------------------------
  const fuori = segnaFuori([], "saga:hellboy", true, { nome: "Hellboy", ora: 7 });
  const viaggio = inViaggio([{ id: "saga:akira", updatedAt: 5 }], [], [], [], [], fuori);
  t.c("viaggia con la sua chiave, non come un cuore", viaggio.some((x) => x.id === "kindle|saga:hellboy") && !viaggio.some((x) => x.id === "saga:hellboy"));
  const tornati = dalViaggio(viaggio);
  t.eq("torna com'era", JSON.stringify(tornati.kindle), JSON.stringify(fuori));
  t.eq("e il cuore resta un cuore", tornati.preferite.map((x) => x.id).join(), "saga:akira");
  const tab = { raccolte_fav: inViaggio([], [], [], [], [], fuori), updated_at: 100 };
  const rimessa = { raccolte_fav: inViaggio([], [], [], [], [], segnaFuori(fuori, "saga:hellboy", false, { ora: 30 })), updated_at: 50 };
  const fusa = dalViaggio(mergePrefs(rimessa, tab).merged.raccolte_fav).kindle;
  t.c("rimessa dopo sul PC, non torna fuori per il tablet", !raccolteFuori(fusa).has("saga:hellboy"));
  t.eq("fondere due volte non cambia niente", JSON.stringify(fondiFuori(fuori, fuori)), JSON.stringify(fuori));
};
