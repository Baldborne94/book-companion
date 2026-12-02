// LA PARTE DENTRO LA SERIE, scelta dal lettore (con Fabius Bile, che la
// guida dell'Eresia non conosce: «fai scegliere me dove metterle»), e la
// TERZA CARTELLA del disco e del NAS che la dice (`Libri/<raccolta>/<serie>/
// <parte>`: «sì, fai contare anche il terzo livello»).
import { disponi } from "../src/lib/ripiani.js";
import { partiDellaRaccolta } from "../src/lib/parti.js";
import { casaDelVolume, sagaDallaCartella } from "../src/lib/casa.js";
import { completaSaga } from "../src/lib/importBook.js";
import { controllaDisco } from "../src/lib/disco.js";
import { raccogliDallaCartella } from "../src/lib/raccolteDalDisco.js";
import { allineaDalNas } from "../src/lib/allineaNas.js";
import { rowFromLocal, localFromRow, CAMPI_SCHEDA } from "../src/lib/syncCore.js";
import { sciogliRaccolta } from "../src/lib/eliminaRaccolta.js";

const W = "Warhammer 40K";
const H = "The Horus Heresy";
const libro = (id, title, sagaOrder, extra = {}) => ({ id, title, saga: W, series: H, sagaOrder, fileType: "epub", ...extra });
// la guida finta: due capitoli e le letture di sfondo, coi loro posti
const GUIDA = {
  "Horus Rising": { nome: "Part 1 · The Fall of Horus", ordine: 1 },
  "Fulgrim": { nome: "Part 1 · The Fall of Horus", ordine: 1 },
  "Mechanicum": { nome: "Part 7 · Mars & Magnus", ordine: 7 },
  "Ahriman Omnibus": { nome: "Letture di sfondo", ordine: 99 },
};
const parteDi = (b) => GUIDA[b.title] || null;
const parti = (ripiani) => {
  const r = ripiani.find((x) => x.nome === W);
  const p = r.cicli?.[0]?.parti || r.cicli;
  return (p || []).map((g) => `${g.nome ?? "—"}: ${g.libri.map((b) => b.title).join(", ")}`).join(" | ");
};

export default async (t) => {
  const base = [
    libro("hr", "Horus Rising", 1),
    libro("fu", "Fulgrim", 5),
    libro("me", "Mechanicum", 15),
    libro("ah", "Ahriman Omnibus", null),
    libro("fb", "Fabius Bile: The Omnibus", null),
  ];

  // ---- lo scaffale ------------------------------------------------------
  {
    const p = parti(disponi(base, null, "saga", null, parteDi));
    t.eq("senza scelta, chi la guida non conosce resta senza capitolo", p, "Part 1 · The Fall of Horus: Horus Rising, Fulgrim | Part 7 · Mars & Magnus: Mechanicum | Letture di sfondo: Ahriman Omnibus | —: Fabius Bile: The Omnibus");
  }
  {
    const scelto = base.map((b) => (b.id === "fb" ? { ...b, parte: "letture di sfondo" } : b));
    const p = parti(disponi(scelto, null, "saga", null, parteDi));
    t.eq("la parte scelta col nome di un capitolo entra nel suo gruppo", p, "Part 1 · The Fall of Horus: Horus Rising, Fulgrim | Part 7 · Mars & Magnus: Mechanicum | Letture di sfondo: Ahriman Omnibus, Fabius Bile: The Omnibus");
  }
  {
    const scelto = base.map((b) => (b.id === "fu" ? { ...b, parte: "Part 7 · Mars & Magnus" } : b));
    const p = parti(disponi(scelto, null, "saga", null, parteDi));
    t.eq("e vince sul capitolo della guida", p, "Part 1 · The Fall of Horus: Horus Rising | Part 7 · Mars & Magnus: Fulgrim, Mechanicum | Letture di sfondo: Ahriman Omnibus | —: Fabius Bile: The Omnibus");
  }
  {
    const scelto = base.map((b) => (b.id === "fb" ? { ...b, parte: "I Figli dell'Imperatore" } : b));
    const p = parti(disponi(scelto, null, "saga", null, parteDi));
    t.eq("una parte nuova sta dopo i capitoli della guida", p, "Part 1 · The Fall of Horus: Horus Rising, Fulgrim | Part 7 · Mars & Magnus: Mechanicum | Letture di sfondo: Ahriman Omnibus | I Figli dell'Imperatore: Fabius Bile: The Omnibus");
  }
  {
    // senza guida, e in una raccolta senza serie
    const sciolti = [
      { id: "a", title: "Xenos", saga: W, sagaOrder: 1, parte: "Eisenhorn" },
      { id: "b", title: "Malleus", saga: W, sagaOrder: 2, parte: "Eisenhorn" },
      { id: "c", title: "Ravenor", saga: W, sagaOrder: 3, parte: "Ravenor" },
      { id: "d", title: "Storm of Iron", saga: W, sagaOrder: 4 },
    ];
    const r = disponi(sciolti, null, "saga", null, null).find((x) => x.nome === W);
    t.eq("senza guida e senza serie le parti scelte dividono lo stesso", (r.cicli || []).map((g) => `${g.nome ?? "—"}: ${g.libri.map((b) => b.title).join(", ")}`).join(" | "), "Eisenhorn: Xenos, Malleus | Ravenor: Ravenor | —: Storm of Iron");
    const a = disponi(sciolti.map((b) => ({ ...b, author: "Dan Abnett" })), null, "autore", null, null).find((x) => x.tipo === "autore");
    t.eq("dentro un autore no: i sotto-ripiani sono le sue saghe", (a?.cicli || []).map((g) => `${g.nome}${g.parti ? " (divisa)" : ""}`).join(" | "), W);
  }

  // ---- le parti da proporre nella scheda --------------------------------
  {
    const con = base.map((b) => (b.id === "me" ? { ...b, parte: "Marte" } : b));
    t.eq("la scheda propone i capitoli in ordine e le parti scelte", partiDellaRaccolta({ saga: W }, [...con, { id: "x", title: "Altro", saga: "Dune", parte: "Arrakis" }], parteDi).join(" | "), "Part 1 · The Fall of Horus | Part 7 · Mars & Magnus | Letture di sfondo | Marte");
    t.eq("e senza saga niente", partiDellaRaccolta({ saga: "" }, con, parteDi).length, 0);
  }

  // ---- la casa sul disco ------------------------------------------------
  t.eq("la casa ha la parte sotto la serie", casaDelVolume({ saga: W, series: H, parte: "Letture di sfondo" }, "libri").join("/"), `Libri/${W}/${H}/Letture di sfondo`);
  t.eq("ma non senza una serie con la sua cartella", casaDelVolume({ saga: W, series: W, parte: "Letture di sfondo" }, "libri").join("/"), `Libri/${W}`);
  t.eq("la terza cartella e' la parte", JSON.stringify(sagaDallaCartella(["Libri", W, H, "Letture di sfondo"])), JSON.stringify({ saga: W, ciclo: H, parte: "Letture di sfondo" }));
  t.eq("e una col trattino basso no", JSON.stringify(sagaDallaCartella(["Libri", W, H, "_Doppioni"])), JSON.stringify({ saga: W, ciclo: H }));

  // ---- l'importazione dal disco -----------------------------------------
  {
    const meta = { id: "n1", title: "Quel che resta", fileType: "epub" };
    completaSaga(meta, null, "Quel che resta.epub", [], { cartelle: ["Libri", W, H, "Letture di sfondo"] });
    t.eq("un libro entrato dalla terza cartella prende la parte", `${meta.saga} / ${meta.series} / ${meta.parte}`, `${W} / ${H} / Letture di sfondo`);
    const altra = { id: "n2", title: "Quel che resta", fileType: "epub", saga: "Dune", series: H };
    completaSaga(altra, null, "Quel che resta.epub", [], { cartelle: ["Libri", W, H, "Letture di sfondo"] });
    t.eq("ma non se la sua raccolta e' un'altra", altra.parte, undefined);
  }

  // ---- il controllo del disco -------------------------------------------
  {
    const fb = libro("fb", "Fabius Bile The Omnibus", null);
    const file = [{ nome: "Fabius Bile The Omnibus.epub", cartelle: ["Libri", W, H, "Letture di sfondo"], byte: 10 }];
    const r = controllaDisco([fb], file, { tipoDi: () => "libri" });
    t.eq("un volume nella terza cartella non e' fuori posto", `${r.aPosto.length} ${r.daSpostare.length}`, "1 0");
    t.eq("e si propone la sua parte", r.daRaccogliere.map((v) => v.parte).join(), "Letture di sfondo");
    t.eq("che il tocco scrive", raccogliDallaCartella([fb], r.daRaccogliere)[0].parte, "Letture di sfondo");
    t.eq("e mai sopra una parte gia' scelta", raccogliDallaCartella([{ ...fb, parte: "Mia" }], r.daRaccogliere)[0].parte, "Mia");
    const g = controllaDisco([{ ...fb, parte: "Letture di sfondo" }], file, { tipoDi: () => "libri" });
    t.eq("con la parte nella scheda e' a casa, senza proposte", `${g.aPosto.length} ${g.daRaccogliere.length}`, "1 0");
    const fuori = controllaDisco([{ ...fb, parte: "Altra" }], file, { tipoDi: () => "libri" });
    t.eq("con un'altra parte va spostato", fuori.daSpostare.map((v) => v.a.join("/")).join(), `Libri/${W}/${H}/Altra`);
  }

  // ---- il NAS -----------------------------------------------------------
  {
    const CASA = ["book-companion"];
    const fb = libro("fb", "Fabius Bile The Omnibus", null);
    const qui = (p) => ({ cartelle: p.split("/").slice(0, -1), nome: p.split("/").at(-1), byte: 10 });
    const giro = (libri, file, memoria, altro = {}) => allineaDalNas({ libri, esito: controllaDisco(libri, file, { tipoDi: () => "libri" }), file, casa: CASA, memoria, tipoDi: () => "libri", ...altro });
    const terzo = qui(`Libri/${W}/${H}/Letture di sfondo/Fabius Bile The Omnibus.epub`);
    const memoria = { quando: 1000, libri: { fb: { pezzi: [...CASA, ...terzo.cartelle, terzo.nome], byte: 10, casa: ["Libri", W, H] } }, file: [] };
    const r = giro([fb], [terzo], memoria);
    t.eq("dal NAS fermo la terza cartella scrive la parte che manca", JSON.stringify(r.cambi[0]?.campi), JSON.stringify({ parte: "Letture di sfondo" }));
    t.eq("e il file resta dov'e'", r.daMuovere.length, 0);
    const tolta = giro([fb], [terzo], memoria, { schedaAt: () => 2000 });
    t.eq("una parte tolta nella scheda dopo l'ultimo sguardo non torna", tolta.cambi.length, 0);
    const spostato = giro([fb], [terzo], { ...memoria, libri: { fb: { pezzi: [...CASA, "Libri", W, H, terzo.nome], byte: 10, casa: ["Libri", W, H] } } });
    t.eq("spostato lassu' nella terza cartella: la parte", JSON.stringify(spostato.cambi[0]?.campi), JSON.stringify({ parte: "Letture di sfondo" }));
    const su = qui(`Libri/${W}/${H}/Fabius Bile The Omnibus.epub`);
    const salito = giro([{ ...fb, parte: "Letture di sfondo" }], [su], { ...memoria, libri: { fb: { pezzi: [...CASA, ...terzo.cartelle, terzo.nome], byte: 10, casa: ["Libri", W, H, "Letture di sfondo"] } } });
    t.eq("riportato su lassu': la parte si toglie", JSON.stringify(salito.cambi[0]?.campi), JSON.stringify({ parte: "" }));
    const scelta = giro([{ ...fb, parte: "Letture di sfondo" }], [su], { ...memoria, libri: { fb: { pezzi: [...CASA, ...su.cartelle, su.nome], byte: 10, casa: ["Libri", W, H] } } }, { schedaAt: () => 2000 });
    t.eq("una parte scelta nell'app porta il file nella sua cartella", scelta.daMuovere.map((m) => m.a.slice(0, -1).join("/")).join(), `book-companion/Libri/${W}/${H}/Letture di sfondo`);
  }

  t.eq("una raccolta sciolta si porta via anche la parte", sciogliRaccolta([libro("fb", "x", null, { parte: "Letture di sfondo" })], ["fb"])[0].parte, "");

  // ---- la sincronizzazione ----------------------------------------------
  {
    const riga = rowFromLocal({ id: "fb", title: "x", parte: "Letture di sfondo" }, {}, 1);
    t.eq("la parte sale", riga.parte, "Letture di sfondo");
    t.eq("e scende", localFromRow(riga).book.parte, "Letture di sfondo");
    t.eq("vuota scende vuota, per spegnere una scelta tolta", localFromRow({ ...riga, parte: "" }).book.parte, "");
    t.c("senza la colonna lassu' non si inventa", !("parte" in localFromRow({ id: "fb", title: "x" }).book));
    t.c("ed e' un campo della scheda (va a chi l'ha cambiata per ultimo)", CAMPI_SCHEDA.includes("parte"));
  }
};
