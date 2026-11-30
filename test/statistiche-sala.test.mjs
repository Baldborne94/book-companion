// LE STATISTICHE SUI LEGGII DELLA SALA (`lib/statisticheSala.js`), chieste
// dal lettore per la sua biblioteca gotica: i letti, i generi, le saghe.
import { statisticheSala, statisticheWarhammer } from "../src/lib/statisticheSala.js";
import { latoWarhammer } from "../src/lib/sala.js";

const L = (id, o = {}) => ({ id, title: `Titolo ${id}`, fileType: "epub", addedAt: Number(id.slice(1)) || 1, ...o });

export default async (t) => {
  const libri = [
    L("a1", { genre: "Fantasy · Grimdark", saga: "The First Law" }),
    L("a2", { genre: "Fantasy", saga: "First Law" }),
    L("a3", { genre: "Horror", saga: "Lovecraft" }),
    L("a4", { fileType: "cbz", saga: "Hellboy", tipo: "fumetti" }),
    L("a5", { fileType: "cbz", saga: "Hellboy", tipo: "fumetti" }),
    L("a6", { fileType: "nessuno", genre: "Fantasy", saga: "Lovecraft" }),
    L("a7", { genre: "Avventura", saga: "Un volume solo" }),
  ];
  const stato = { a1: "read", a2: "read", a3: "reading", a4: "read", a6: "read", a7: "read" };
  const [letti, generi, saghe] = statisticheSala(libri, {
    statoDi: (id) => stato[id] || "unread",
    finitoIl: (id) => (id === "a1" ? Date.parse("2026-03-01T12:00:00") : id === "a2" ? Date.parse("2025-03-01T12:00:00") : 0),
    oggi: Date.parse("2026-11-29T12:00:00"),
  });
  t.eq("i letti sui libri che hai: una scheda senza file non conta", letti.righe[0], "4 letti su 6");
  t.eq("i finiti quest'anno", letti.righe[1], "1 finito nel 2026");
  t.eq("in lettura", letti.righe[2], "1 in lettura");
  t.eq("e per tipo", letti.righe[3], "Libri 3 · Fumetti 1 · Manga 0");
  t.eq("i generi per famiglia, i più grandi prima, e chi non ne ha", generi.righe.join(" | "), "Fantasy: 2 di 2 | Avventura: 1 di 1 | Horror: 0 di 1 | Senza genere: 2");
  t.eq("una saga scritta in due modi è una: completa", saghe.righe.slice(0, 2).join(" | "), "1 saga completa | ✦ The First Law");
  t.c("una saga di un volume solo non è «completa»", !saghe.righe.includes("✦ Lovecraft"), saghe.righe.join(" | "));
  t.eq("e Hellboy, letto a metà, è iniziata", saghe.righe.find((r) => /iniziat/.test(r)), "1 iniziata");
  t.c("la più lunga e la più vecchia", saghe.righe.some((r) => r === "La più lunga: The First Law (2)") && saghe.righe.some((r) => r === "Da più tempo qui: Titolo a1"), saghe.righe.join(" | "));
  const vuota = statisticheSala([]);
  t.eq("una biblioteca vuota non si rompe", vuota.map((p) => p.righe[0]).join(" | "), "0 letti su 0 | Nessun genere scritto | 0 saghe complete");
  // LA STANZA DI WARHAMMER: solo i suoi libri, per metà e per serie
  const wh = [
    L("w1", { title: "Horus Rising", author: "Dan Abnett", saga: "Warhammer 40K", series: "The Horus Heresy" }),
    L("w2", { title: "False Gods", author: "Graham McNeill", saga: "Warhammer 40K", series: "Horus Heresy" }),
    L("w3", { title: "Xenos", author: "Dan Abnett", saga: "Warhammer 40K", series: "Eisenhorn" }),
    L("w4", { title: "Trollslayer", author: "William King", saga: "Gotrek & Felix", series: "Gotrek & Felix" }),
    L("w5", { title: "Brotherhood of the Snake", author: "Dan Abnett", saga: "Warhammer 40K" }),
    L("w6", { title: "Senza file", saga: "Warhammer 40K", series: "Eisenhorn", fileType: "nessuno" }),
    ...libri,
  ];
  const statoWh = { w1: "read", w2: "read", w3: "reading", w4: "read", a1: "read" };
  const [tuoi, serie, sue] = statisticheWarhammer(wh, {
    lato: latoWarhammer,
    statoDi: (id) => statoWh[id] || "unread",
    finitoIl: (id) => (id === "w4" ? Date.parse("2026-05-01T12:00:00") : id === "w1" ? Date.parse("2025-05-01T12:00:00") : 0),
    oggi: Date.parse("2026-11-29T12:00:00"),
  });
  t.eq("i letti sui soli Warhammer che hai", tuoi.righe.slice(0, 3).join(" | "), "3 letti su 5 | 1 finito nel 2026 | 1 in lettura");
  t.eq("per metà, non per tipo", tuoi.righe[3], "40K 2 di 4 · Fantasy 1 di 1");
  t.eq("le serie al posto dei generi (una serie scritta in due modi è una), i romanzi a sé a parte", serie.righe.join(" | "), "The Horus Heresy: 2 di 2 | Eisenhorn: 0 di 1 | Gotrek & Felix: 1 di 1 | Romanzi a sé: 1");
  t.c("nessun genere né libro di fuori", !serie.righe.concat(sue.righe).some((r) => /Fantasy:|The First Law|Lovecraft|Hellboy/.test(r)), sue.righe.join(" | "));
  t.eq("le serie complete, iniziate, la più lunga", sue.righe.slice(0, 4).join(" | "), "1 serie completa | ✦ The Horus Heresy | 0 iniziate | La più lunga: The Horus Heresy (2)");
  t.eq("senza Warhammer lo dice", statisticheWarhammer(libri, { lato: latoWarhammer })[1].righe.join(), "Nessun libro di Warhammer");
};
