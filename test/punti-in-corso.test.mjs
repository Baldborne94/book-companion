// I PUNTI GIA' IN CORSO, AL KINDLE UNA VOLTA (`src/lib/puntiInCorso.js`): i
// libri in lettura col loro punto vanno in fila per il Kindle con l'ora della
// lettura, una volta per libro. L'xpointer degli ePub vuole epub.js e un DOM:
// qui si inietta, e la scena e2e lo fa sul file vero.
import { mandaIPuntiInCorso, daPreparare, giaFatti } from "../src/lib/puntiInCorso.js";
import { daMandare, segnaPerKoreader } from "../src/lib/kosync.js";

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

export default async function (t) {
  const libri = [
    { id: "e", fileType: "epub" },
    { id: "p", fileType: "pdf" },
    { id: "c", fileType: "cbz" },
    { id: "u", fileType: "pdf" }, // da leggere
    { id: "s", fileType: "pdf" }, // senza punto
    { id: "l", fileType: "epub" }, // senza file qui
    { id: "n", fileType: "nessuno" }, // segnaposto
    { id: "x", fileType: "epub" }, // non si traduce
    { id: "q", fileType: "pdf" }, // un punto che non e' una pagina
  ];
  const stato = (id) => (id === "u" ? "unread" : "reading");
  const punti = { e: "epubcfi(/6/4!/4/2/1:0)", p: "12", c: "7", u: "3", l: "epubcfi(/6/2!/4)", n: "1", x: "epubcfi(/6/8!/4)", q: "epubcfi(/6/2!)" };
  const cfi = (id) => punti[id] || null;
  const qui = (id) => id !== "l";
  t.eq("in fila i soli libri in lettura, col punto, e gli ePub col file qui", daPreparare(libri, { stato, cfi, qui }).map((b) => b.id).join(), "e,p,c,x,q");
  const st = memoria();
  segnaPerKoreader("c", { progresso: "9", percentuale: 0.9 }, st, 5);
  const tradotti = [];
  const fatti = await mandaIPuntiInCorso({
    libri,
    stato,
    cfi,
    progresso: (id) => ({ e: 0.25, p: 0.5 })[id] || 0.1,
    letturaAt: (id) => ({ e: 1000, p: 2000 })[id] || 0,
    file: async (id) => ({ id }),
    qui,
    xpDi: async (blob, c) => {
      tradotti.push(`${blob.id}:${c}`);
      if (blob.id === "x") throw new Error("capitolo rotto");
      return { xp: "/body/DocFragment[3]/body/p[2]/text().0", originale: "/body/DocFragment[2]/body/p[2]/text().0", impronta: "abc" };
    },
    st,
  });
  const fila = daMandare(st);
  t.eq("due punti in fila: l'ePub tradotto sul suo file e il PDF", fatti, 2);
  t.eq("l'ePub con l'xpointer, la forma di prima e l'ora della lettura", JSON.stringify(fila.e), JSON.stringify({ progresso: "/body/DocFragment[3]/body/p[2]/text().0", percentuale: 0.25, ora: 1000, originale: "/body/DocFragment[2]/body/p[2]/text().0", impronta: "abc" }));
  t.eq("il PDF con la sua pagina e l'ora della lettura, mai quella di adesso", JSON.stringify(fila.p), JSON.stringify({ progresso: "12", percentuale: 0.5, ora: 2000 }));
  t.eq("un punto gia' in fila non si tocca", fila.c.progresso, "9");
  t.eq("l'ePub si traduce sul suo CFI", tradotti.join(" "), "e:epubcfi(/6/4!/4/2/1:0) x:epubcfi(/6/8!/4)");
  t.eq("fatti una volta: anche quello che non si traduce, mai quello in fila da prima", [...giaFatti(st)].sort().join(), "e,p,q,x");
  let ancora = 0;
  await mandaIPuntiInCorso({ libri, stato, cfi, progresso: () => 0.1, letturaAt: () => 0, file: async (id) => ({ id }), qui, xpDi: async () => (ancora++, { xp: "/body" }), st });
  t.eq("il giro dopo non rifa' niente", ancora, 0);
  // un ePub senza file qui resta da fare: quando il file arriva, si fa
  const s2 = memoria();
  await mandaIPuntiInCorso({ libri: [{ id: "e", fileType: "epub" }, { id: "p", fileType: "pdf" }], stato, cfi, progresso: () => 0.3, letturaAt: () => 7, file: async () => null, qui: () => true, xpDi: async () => ({ xp: "/body/DocFragment[1]" }), st: s2 });
  t.c("senza file non e' fatto", !giaFatti(s2).has("e") && !daMandare(s2).e && giaFatti(s2).has("p"));
  const fermo = memoria();
  t.eq("si ferma", await mandaIPuntiInCorso({ libri, stato, cfi, progresso: () => 0.1, letturaAt: () => 0, file: async (id) => ({ id }), qui, xpDi: async () => ({ xp: "/body" }), st: fermo, vivo: () => false }), 0);
}
