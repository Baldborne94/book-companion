// RIORDINARE IL NAS DAL TABLET (chiesto dal lettore: «la mia libreria sul nas
// e quello che ho sull'app non sono allineati»; il riordino stava solo sul
// computer, e il giro del NAS porta lassu' solo cio' che cambia dopo il primo
// sguardo).
import { daRiordinareSulNas, riordinaSulNas, memoriaDopoIlRiordino, fraseRiordinoNas } from "../src/lib/nas.js";
import { controllaDisco } from "../src/lib/disco.js";
import { allineaDalNas } from "../src/lib/allineaNas.js";

const BASE = "https://nas.ts.net/libri/";
const CASA = ["book-companion"];

// un NAS finto: cartelle coi loro file (nome → peso), elenchi in JSON, MOVE
// che non copre mai (412), e un NAS che non lascia scrivere (405)
function nasFinto(albero, { soloLettura = false } = {}) {
  const viste = [];
  const chiedi = async (url, opz = {}) => {
    const via = decodeURIComponent(new URL(url).pathname).replace(/^\/libri\//, "");
    if (opz.method === "MOVE") {
      const a = decodeURIComponent(opz.headers.Destination).replace(/^\/libri\//, "");
      viste.push(`MOVE ${via} -> ${a}`);
      if (soloLettura) return { ok: false, status: 405 };
      const [dd, dn] = [a.slice(0, a.lastIndexOf("/")), a.slice(a.lastIndexOf("/") + 1)];
      if (albero[dd]?.[dn] != null) return { ok: false, status: 412 };
      const [sd, sn] = [via.slice(0, via.lastIndexOf("/")), via.slice(via.lastIndexOf("/") + 1)];
      const peso = albero[sd][sn];
      delete albero[sd][sn];
      albero[dd] = { ...(albero[dd] || {}), [dn]: peso };
      return { ok: true, status: 201 };
    }
    const dir = via.replace(/\/$/, "");
    viste.push(`GET ${dir}/`);
    if (!(dir in albero)) return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => Object.entries(albero[dir]).map(([name, size]) => ({ name, type: "file", size })) };
  };
  return { chiedi, viste, albero };
}

export default async (t) => {
  // ---- l'elenco, dal controllo del NAS ------------------------------------
  const libri = [
    { id: "m1", title: "The Final Empire", saga: "Cosmere", series: "Mistborn: Era One" },
    { id: "h1", title: "Horus Rising", saga: "Warhammer 40K", series: "The Horus Heresy" },
    { id: "ok", title: "Dune", saga: "Dune" },
  ];
  const file = [
    { cartelle: ["Libri", "Mistborn", "Era One"], nome: "The Final Empire.epub", byte: 10 },
    { cartelle: ["Libri", "The Horus Heresy"], nome: "Horus Rising.epub", byte: 20 },
    { cartelle: ["Libri", "Dune"], nome: "Dune.epub", byte: 30 },
  ];
  const esito = controllaDisco(libri, file);
  const voci = daRiordinareSulNas(esito, CASA);
  t.eq(
    "le voci di «Riordina», coi percorsi dall'indirizzo e la cartella che dice la scheda",
    voci.map((v) => `${v.id}: ${v.da.join("/")} -> ${v.a.join("/")}`).join(" | "),
    "m1: book-companion/Libri/Mistborn/Era One/The Final Empire.epub -> book-companion/Libri/Cosmere/Mistborn_ Era One/The Final Empire.epub | h1: book-companion/Libri/The Horus Heresy/Horus Rising.epub -> book-companion/Libri/Warhammer 40K/The Horus Heresy/Horus Rising.epub"
  );
  t.eq("chi il giro ha appena spostato non si ripete", daRiordinareSulNas(esito, CASA, { giaMossi: new Set(["m1"]) }).map((v) => v.id).join(), "h1");
  t.eq("niente da riordinare, niente voci", daRiordinareSulNas({}, CASA).length, 0);

  // ---- lo spostamento ------------------------------------------------------
  {
    const nas = nasFinto({
      "book-companion/Libri/Mistborn/Era One": { "The Final Empire.epub": 10 },
      "book-companion/Libri/The Horus Heresy": { "Horus Rising.epub": 20 },
    });
    const e = await riordinaSulNas(BASE, voci, { chiedi: nas.chiedi });
    t.eq("ogni volume nella sua cartella, anche dove la cartella non c'era", `${e.spostati.length} ${Object.keys(nas.albero).filter((k) => Object.keys(nas.albero[k]).length).sort().join(" | ")}`, "2 book-companion/Libri/Cosmere/Mistborn_ Era One | book-companion/Libri/Warhammer 40K/The Horus Heresy");
    t.c("mai sopra un file: lo spostamento dice di non coprire", nas.viste.filter((v) => v.startsWith("MOVE")).length === 2);
  }
  {
    const nas = nasFinto({
      "book-companion/Libri/The Horus Heresy": { "Horus Rising.epub": 20 },
      "book-companion/Libri/Warhammer 40K/The Horus Heresy": { "Horus Rising.epub": 20 },
    });
    const e = await riordinaSulNas(BASE, [voci[1]], { chiedi: nas.chiedi });
    t.c("lo stesso nome con lo stesso peso gia' la': e' lo stesso volume, non si tocca", e.doppioni.length === 1 && !e.spostati.length && !nas.viste.some((v) => v.startsWith("MOVE")));
  }
  {
    const nas = nasFinto({
      "book-companion/Libri/The Horus Heresy": { "Horus Rising.epub": 20 },
      "book-companion/Libri/Warhammer 40K/The Horus Heresy": { "Horus Rising.epub": 99 },
    });
    const e = await riordinaSulNas(BASE, [voci[1]], { chiedi: nas.chiedi });
    t.eq("con un altro peso e' un altro file: «(2)»", e.spostati[0]?.a.at(-1), "Horus Rising (2).epub");
    t.eq("…e l'altro resta com'era", nas.albero["book-companion/Libri/Warhammer 40K/The Horus Heresy"]["Horus Rising.epub"], 99);
  }
  {
    const nas = nasFinto(
      {
        "book-companion/Libri/Mistborn/Era One": { "The Final Empire.epub": 10 },
        "book-companion/Libri/The Horus Heresy": { "Horus Rising.epub": 20 },
      },
      { soloLettura: true }
    );
    const e = await riordinaSulNas(BASE, voci, { chiedi: nas.chiedi });
    t.c("un NAS che non lascia scrivere ferma il giro e lo dice", e.chiuso && e.mancati.length === 1 && nas.viste.filter((v) => v.startsWith("MOVE")).length === 1);
    t.c("…con la strada", /non lascia ancora scrivere/.test(fraseRiordinoNas(e)));
  }
  {
    const nas = nasFinto({ "book-companion/Libri/Mistborn/Era One": { "The Final Empire.epub": 10 } });
    const e = await riordinaSulNas(BASE, voci, { chiedi: nas.chiedi, vivo: () => false });
    t.c("fermato: niente si sposta", e.fermato && !e.spostati.length && !nas.viste.length);
  }
  {
    let guasti = 0;
    const nas = nasFinto({
      "book-companion/Libri/Mistborn/Era One": { "The Final Empire.epub": 10 },
      "book-companion/Libri/The Horus Heresy": { "Horus Rising.epub": 20 },
    });
    const chiedi = (url, opz = {}) => (opz.method === "MOVE" && !guasti++ ? Promise.resolve({ ok: false, status: 500 }) : nas.chiedi(url, opz));
    const e = await riordinaSulNas(BASE, voci, { chiedi });
    t.c("un intoppo e' di quel volume: l'altro si sposta", e.mancati.length === 1 && e.spostati.length === 1 && !e.chiuso);
  }

  {
    // due copie uguali in due cartelle vecchie, dirette nella stessa: la
    // seconda trova la prima appena arrivata e resta dov'e'
    const nas = nasFinto({ "book-companion/Libri/A": { "Dune.epub": 30 }, "book-companion/Libri/B": { "Dune.epub": 30 } });
    const due = ["A", "B"].map((c, i) => ({ id: `d${i}`, titolo: "Dune", da: ["book-companion", "Libri", c, "Dune.epub"], a: ["book-companion", "Libri", "Dune", "Dune.epub"], byte: 30 }));
    const e = await riordinaSulNas(BASE, due, { chiedi: nas.chiedi });
    t.c("la copia uguale arrivata nel giro conta: niente «Dune (2)»", e.spostati.length === 1 && e.doppioni.length === 1 && Object.keys(nas.albero["book-companion/Libri/Dune"]).join() === "Dune.epub");
  }

  // ---- la memoria del NAS dopo il riordino -------------------------------
  const prima = {
    quando: 5,
    casa: CASA,
    libri: { m1: { pezzi: voci[0].da, byte: 10, casa: ["Libri", "Cosmere", "Mistborn_ Era One"], titolo: "The Final Empire", n: null }, ok: { pezzi: ["book-companion", "Libri", "Dune", "Dune.epub"], byte: 30 } },
    file: [voci[0].da.join("/"), "book-companion/Libri/Dune/Dune.epub"],
  };
  const dopo = memoriaDopoIlRiordino(prima, [voci[0]]);
  t.eq("il volume spostato sta dove sta adesso, e il ricordo della scheda resta", `${dopo.libri.m1.pezzi.join("/")} ${dopo.libri.m1.titolo}`, `${voci[0].a.join("/")} The Final Empire`);
  t.c("…fra i file visti il percorso nuovo al posto del vecchio", dopo.file.includes(voci[0].a.join("/")) && !dopo.file.includes(voci[0].da.join("/")) && dopo.file.length === 2);
  t.c("…e la memoria di prima non si tocca", prima.libri.m1.pezzi === voci[0].da);

  // ---- l'altro dispositivo vede il file spostato --------------------------
  // la scheda non e' cambiata: il NAS vince, e la cartella dice la scheda com'e'
  // («Mistborn_ Era One» e' «Mistborn: Era One» scritta buona per il disco)
  const spostato = [{ cartelle: ["Libri", "Cosmere", "Mistborn_ Era One"], nome: "The Final Empire.epub", byte: 10 }];
  const giro = allineaDalNas({ libri: [libri[0]], esito: controllaDisco([libri[0]], spostato), file: spostato, casa: CASA, memoria: { quando: 5, libri: { m1: prima.libri.m1 }, file: prima.file }, schedaAt: () => 0 });
  t.eq("sull'altro dispositivo la serie con i due punti non si riscrive", JSON.stringify(giro.cambi), "[]");
  t.eq("…e niente da riportare lassu'", giro.daMuovere.length, 0);

  t.eq("la frase", fraseRiordinoNas({ spostati: [1, 2], doppioni: [1], mancati: [] }), "🗂 2 volumi sul NAS nella cartella della loro saga · uno era già là, con lo stesso peso: è rimasto anche dov'era");
};
