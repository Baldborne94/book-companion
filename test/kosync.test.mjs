// IL PUNTO DI LETTURA CONDIVISO CON KOREADER (`src/lib/kosync.js`): l'impronta
// dei file contro quella che KOReader vero ha calcolato (`util.partialMD5`),
// la lettura dei campioni dal NAS, e le decisioni del giro. Gli xpointer
// vogliono un DOM: stanno in `kosync-xpointer.test.mjs`.
import { createHash } from "node:crypto";
import {
  md5, campioniDi, improntaDai, improntaDelFile, suturePer, improntaSulNas, partiDelMultipart, impronteDaFare, fattaDi, IMPRONTE_PER_GIRO, unaPerDocumento,
  aCrengine, daCrengine, frammentoDi, paginaDa, controllaUtenteKindle, chiaveKindle,
  segnaPerKoreader, daMandare, mandati, righeDaMandare, puntiDaPrendere, giroKoreader,
  posaPuntoKoreader, puntoKoreader, fattiKoreader, puntoDalKindle, ATTESA_MAX, PREFISSO_APP, DISPOSITIVO,
  statoGiroKindle, statoDalKindle, applicaDalKindle, ricordaDalKindle, ultimiDalKindle, ultimoDalKindle, quandoDalKindle, fraseDalKindle, fraseUltimoDalKindle, FINITO,
} from "../src/lib/kosync.js";

// i file delle prove: gli stessi byte dati a KOReader per le impronte qui sotto
const byte = (n) => Uint8Array.from({ length: n }, (_, i) => (i * 131 + (i >>> 9) * 7 + 3) & 255);
const DI_KOREADER = {
  0: "d41d8cd98f00b204e9800998ecf8427e",
  300: "92b37ec5b81d20142c26570a488c3727",
  1024: "c69f89fcd8a0666238eec14ca97a06c3",
  1025: "61cf28ed7f2d4ecbb4ec8a62bbb41b06",
  4096: "ec5308c7cdae1468d369a8f7006c0019",
  5000000: "9217fa9db784cdfda653b75c6fd515c0",
  20000000: "bb4522e6767a6ce9392d7349c630e85f",
};

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// nginx a piu' intervalli: un multipart/byteranges, con le parti nell'ordine che vuole
function multipart(b, pezzi, { confine = "00000000001", virgolette = false, ordine = (x) => x } = {}) {
  const parti = [];
  for (const [d, a] of ordine([...pezzi])) {
    parti.push(Buffer.from(`\r\n--${confine}\r\nContent-Type: application/epub+zip\r\nContent-Range: bytes ${d}-${a - 1}/${b.length}\r\n\r\n`, "latin1"), Buffer.from(b.subarray(d, a)));
  }
  parti.push(Buffer.from(`\r\n--${confine}--\r\n`, "latin1"));
  const corpo = Buffer.concat(parti);
  return { ok: true, status: 206, headers: new Headers({ "content-type": `multipart/byteranges; boundary=${virgolette ? `"${confine}"` : confine}` }), arrayBuffer: async () => corpo };
}

export default async (t0) => {
  // gli elenchi si confrontano per contenuto
  const t = { ...t0, eq: (n, a, b) => t0.eq(n, JSON.stringify(a), JSON.stringify(b)) };
  // --- md5 e impronta ---
  for (const n of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 1000, 4097]) {
    const b = byte(n);
    t.eq(`md5 di ${n} byte come quello di Node`, md5(b), createHash("md5").update(b).digest("hex"));
  }
  for (const [n, atteso] of Object.entries(DI_KOREADER)) {
    const b = byte(Number(n));
    t.eq(`impronta di ${n} byte come KOReader`, improntaDai(campioniDi(b.length).map(([d, a]) => b.subarray(d, a))), atteso);
  }
  t.eq("il primo campione e' al byte zero", campioniDi(5000)[0], [0, 1024]);
  t.eq("dopo la fine niente campioni", campioniDi(5000).length, 3);

  // --- dal NAS ---
  const grande = byte(5000000);
  t.eq("il file di qui, come KOReader", await improntaDelFile(new Blob([grande])), DI_KOREADER[5000000]);
  const mappa = [{ sezione: 0, ancora: null }, { sezione: 0, ancora: "bc-x" }];
  t.eq("le suture valgono per un altro file", suturePer({ impronta: "a", mappa }, "b"), mappa);
  t.eq("e non per lo stesso", suturePer({ impronta: "a", mappa }, "a"), null);
  t.eq("ne' senza sapere com'e' il file di qui", suturePer(null, "a"), null);
  const pezzi = campioniDi(grande.length);
  const domande = [];
  const nas = (risposta) => async (url, init) => {
    domande.push(init?.headers?.Range);
    return risposta;
  };
  t.eq("dal NAS, a parti rimescolate e confine fra virgolette", await improntaSulNas("u", grande.length, { chiedi: nas(multipart(grande, pezzi, { virgolette: true, ordine: (x) => x.reverse() })) }), DI_KOREADER[5000000]);
  t.eq("una domanda sola, con tutti gli intervalli", domande.at(-1), `bytes=${pezzi.map(([d, a]) => `${d}-${a - 1}`).join(",")}`);
  t.eq("dal NAS che manda il file intero", await improntaSulNas("u", grande.length, { chiedi: nas({ ok: true, status: 200, headers: new Headers({ "content-type": "application/epub+zip" }), arrayBuffer: async () => grande }) }), DI_KOREADER[5000000]);
  const piccolo = byte(300);
  t.eq("un intervallo solo torna com'e'", await improntaSulNas("u", 300, { chiedi: nas({ ok: true, status: 206, headers: new Headers({ "content-type": "application/epub+zip" }), arrayBuffer: async () => piccolo }) }), DI_KOREADER[300]);
  let caduto = "";
  await improntaSulNas("u", grande.length, { chiedi: nas(multipart(grande, pezzi.slice(1))) }).catch((e) => (caduto = e.message));
  t.c("una parte che manca non fa un'impronta", caduto !== "", caduto);
  caduto = "";
  await improntaSulNas("u", grande.length, { chiedi: nas({ ok: false, status: 404 }) }).catch((e) => (caduto = e.message));
  t.c("un file che non c'e' non fa un'impronta", /404/.test(caduto), caduto);
  t.eq("multipart senza confine", partiDelMultipart(new Uint8Array(4), "multipart/byteranges"), null);

  const sulNas = {
    a: { pezzi: ["Libri", "a.epub"], byte: 10 },
    b: { pezzi: ["Fumetti", "b.cbr"], byte: 10 },
    c: { pezzi: ["Fumetti", "c.CBZ"], byte: 20 },
    d: { pezzi: ["Libri", "d.pdf"], byte: 30 },
    e: { pezzi: ["Libri", "e.epub"], byte: 0 },
  };
  t.eq("le impronte da fare: solo cio' che KOReader apre", impronteDaFare(sulNas).map((f) => f.id), ["a", "c", "d"]);
  t.eq("un'impronta per un altro peso non conta", impronteDaFare(sulNas, new Set([fattaDi("a", 10), fattaDi("c", 99)])).map((f) => f.id), ["c", "d"]);
  t.eq("al piu' tante per giro", impronteDaFare(sulNas, new Set(), 2).length, 2);
  t.c("il tetto c'e'", IMPRONTE_PER_GIRO > 0);
  const letti = { d: 300, c: 100 };
  t.eq("prima i letti da poco: il loro punto aspetta l'impronta", impronteDaFare(sulNas, new Set(), 2, (id) => letti[id]).map((f) => f.id), ["d", "c"]);
  const stesse = [{ documento: "x", libro: "a" }, { documento: "y", libro: "b" }, { documento: "x", libro: "c" }, { documento: "z", libro: "d" }];
  t.eq("due schede con lo stesso file: una riga per documento", unaPerDocumento(stesse).map((r) => r.libro), ["a", "b", "d"]);
  t.eq("un documento gia' scritto resta del suo libro", unaPerDocumento(stesse, new Set(["y"])).map((r) => r.libro), ["a", "d"]);
  t.eq("la fila non porta l'ora della lettura", Object.keys(impronteDaFare(sulNas, new Set(), 1, (id) => letti[id])[0]).sort(), ["id", "peso", "pezzi"]);

  // --- il carattere di crengine ---
  t.eq("le corse di spazi contano uno", aCrengine("a  \n b", 5), 2);
  t.eq("lo spazio non separabile no", aCrengine("a  b", 3), 3);
  t.eq("per punti di codice", aCrengine("🐉 drago", 3), 2);
  for (const s of ["   Spazi    multipli   e   non", "a\tb\n\nc", "🐉🐉  d"]) {
    let giusto = true;
    for (let i = 0; i <= s.length; i++) {
      const c = aCrengine(s, i);
      if (aCrengine(s, daCrengine(s, c)) !== c) giusto = false;
    }
    t.c(`andata e ritorno su ${JSON.stringify(s)}`, giusto);
  }
  t.eq("il frammento", frammentoDi("/body/DocFragment[11]/body/p[3]/text().4"), 11);
  t.eq("il frammento di un libro di un capitolo", frammentoDi("/body/DocFragment/body/p"), 1);
  t.eq("non e' un xpointer", frammentoDi("epubcfi(/6/4!/4/2/1:0)"), null);
  t.eq("la pagina", paginaDa(" 12 "), 12);
  t.eq("niente pagina zero", paginaDa("0"), null);
  t.eq("niente pagina da un xpointer", paginaDa("/body/DocFragment[2]/body"), null);

  // --- l'utente ---
  t.eq("un nome buono", controllaUtenteKindle("lettore.1", "segreta"), null);
  t.c("un nome con lo spazio no", !!controllaUtenteKindle("il lettore", "segreta"));
  t.c("una password corta no", !!controllaUtenteKindle("lettore", "abc"));
  t.eq("la chiave e' l'md5 della password, come la manda KOReader", chiaveKindle("segreta"), createHash("md5").update("segreta").digest("hex"));

  // --- quel che si manda ---
  const st = memoria();
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[2]/body/p/text().3", percentuale: 0.4 }, st, 1000);
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[2]/body/p/text().9", percentuale: 0.41 }, st, 2000);
  segnaPerKoreader("l2", { progresso: 7, percentuale: 0.1 }, st, 2000);
  segnaPerKoreader("l3", { progresso: "", percentuale: 0.1 }, st, 2000);
  t.eq("un libro, un punto: l'ultimo", daMandare(st).l1.progresso, "/body/DocFragment[2]/body/p/text().9");
  t.eq("la pagina come testo", daMandare(st).l2.progresso, "7");
  t.c("senza punto niente", !daMandare(st).l3);
  const visti = daMandare(st);
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[3]/body", percentuale: 0.5 }, st, 3000);
  mandati(visti, ["l1", "l2"], st);
  t.eq("un punto segnato a giro in corso resta", daMandare(st).l1?.ora, 3000);
  t.c("quello mandato se ne va", !daMandare(st).l2);

  const documenti = [{ documento: "d1", libro: "l1", peso: 5 }, { documento: "d1b", libro: "l1", peso: 6 }, { documento: "d2", libro: "l2", peso: 9 }];
  const attesa = { l1: { progresso: "x", percentuale: 0.5, ora: 5000 }, l9: { progresso: "1", percentuale: 0, ora: 1 }, l8: { progresso: "1", percentuale: 0, ora: 10 } };
  const r = righeDaMandare(attesa, documenti, { dispositivo: "tab", ora: ATTESA_MAX + 5 });
  t.eq("a ogni impronta del libro", r.righe.map((x) => x.documento), ["d1", "d1b"]);
  t.eq("col nome e il segno dell'app", [r.righe[0].dispositivo, r.righe[0].dispositivo_id], [DISPOSITIVO, `${PREFISSO_APP}tab`]);
  t.eq("un libro che il Kindle non ha aspetta", r.fatti, ["l1"]);
  t.eq("ma non per sempre", r.scaduti, ["l9"]);
  const sopra = righeDaMandare(attesa, documenti, { remote: new Map([["d1", { documento: "d1", ora: 6, dispositivo_id: "kindle" }], ["d1b", { documento: "d1b", ora: 4, dispositivo_id: "kindle" }]]) });
  t.eq("mai sotto un punto del Kindle piu' nuovo, su qualunque impronta del libro", sopra.righe.map((x) => x.documento), []);
  const mio = righeDaMandare(attesa, documenti, { remote: new Map([["d1", { documento: "d1", ora: 99, dispositivo_id: `${PREFISSO_APP}pc` }]]) });
  t.eq("un punto più recente di un altro dispositivo resta", mio.righe.length, 0);
  const coda = righeDaMandare(attesa, documenti, { remote: new Map([["d1", { ora: 99, modifica_ms: 1, dispositivo_id: "bc:pc" }]]) });
  t.eq("il ritardo della coda offline non prevale", coda.righe.length, 2);

  // un ePub ricucito qui: il file di prima prende il punto di prima, lo
  // stesso file (il NAS l'ha preso dall'app) quello di qui
  const sr = memoria();
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[2]/body/div[1]", originale: "/body/DocFragment[3]/body", impronta: "d1b", percentuale: 0.5 }, sr, 10);
  const due = righeDaMandare(daMandare(sr), documenti, {}).righe.map((x) => [x.documento, x.progresso]);
  t.eq("ogni impronta il punto del suo file", due, [["d1", "/body/DocFragment[3]/body"], ["d1b", "/body/DocFragment[2]/body/div[1]"]]);
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[2]/body/p", originale: null, impronta: "d1b", percentuale: 0.5 }, sr, 11);
  t.eq("un libro mai ricucito ha una forma sola", righeDaMandare(daMandare(sr), documenti, {}).righe.map((x) => x.progresso), ["/body/DocFragment[2]/body/p", "/body/DocFragment[2]/body/p"]);

  // --- quel che si prende ---
  const righe = [
    { documento: "d1", progresso: "/body/DocFragment[2]/body", percentuale: 0.3, dispositivo_id: "k", ora: 50 },
    { documento: "d2", progresso: "4", percentuale: 0.3, dispositivo_id: "k", ora: 40 },
    { documento: "d3", progresso: "4", percentuale: 0.3, dispositivo_id: `${PREFISSO_APP}pc`, ora: 90 },
    { documento: "dx", progresso: "4", percentuale: 0.3, dispositivo_id: "k", ora: 90 },
  ];
  const docs = [...documenti, { documento: "d3", libro: "l3", peso: 1 }];
  const presi = (o) => puntiDaPrendere(righe, docs, o).map((p) => p.id);
  t.eq("i punti del Kindle dei libri di qui", presi({}), ["l1", "l2"]);
  t.eq("non piu' vecchi della lettura di qui", presi({ letturaAt: (id) => (id === "l1" ? 50001 : 0) }), ["l2"]);
  t.eq("pari si prende", presi({ letturaAt: () => 50000 }), ["l1"]);
  t.eq("una volta per punto", presi({ fatti: { d1: 50 } }), ["l2"]);
  t.eq("un punto nuovo dello stesso documento si', di nuovo", presi({ fatti: { d1: 49 } }), ["l1", "l2"]);
  t.eq("un libro che qui non c'e' no", presi({ esiste: (id) => id !== "l2" }), ["l1"]);

  // il punto di un ePub aspetta l'apertura
  const sp = memoria();
  posaPuntoKoreader("l1", { xp: "/body/DocFragment[2]/body/p/text().3", percentuale: 0.3, dispositivo: "Kindle", ora: 50 }, sp);
  t.eq("vale finche' la lettura di qui non va oltre", puntoKoreader("l1", 50000, sp)?.xp, "/body/DocFragment[2]/body/p/text().3");
  t.eq("poi no", puntoKoreader("l1", 50001, sp), null);
  posaPuntoKoreader("l1", { xp: "4", ora: 60 }, sp);
  t.eq("e non un punto che non e' un xpointer", puntoKoreader("l1", 0, sp), null);

  const ricevuto = statoGiroKindle({}, { presi: 1 }, 1000);
  const inviato = statoGiroKindle(ricevuto, { mandati: 2 }, 2000);
  const errore = statoGiroKindle(inviato, { errori: ["posizione di lettura"] }, 3000);
  t.eq("il guasto non sposta gli ultimi scambi", [errore.ricezione, errore.invio, errore.verifica], [1000, 2000, 3000]);
  t.eq("il problema è indicato", errore.errori, ["posizione di lettura"]);
  const recupero = statoGiroKindle(errore, { mandati: 0, presi: 0 }, 4000);
  t.eq("il giro senza novità risolve l'avviso e conserva gli orari", [recupero.errori, recupero.ricezione, recupero.invio], [[], 1000, 2000]);

  // --- il giro intero ---
  const sg = memoria();
  const applicati = [];
  let scritte = [];
  let lassu = [{ documento: "d1", progresso: "/body/DocFragment[2]/body", percentuale: 0.3, dispositivo: "Kindle", dispositivo_id: "k1", ora: 50 }];
  let rotto = new Set();
  let chieste = 0;
  const lettura = new Map();
  const giro = (ora = 100000) =>
    giroKoreader({
      leggiProgressi: async () => lassu,
      documentiPer: async ({ documenti: ds, libri }) => {
        chieste++;
        return docs.filter((d) => ds.includes(d.documento) || libri.includes(d.libro));
      },
      scrivi: async (rr) => {
        scritte = rr;
      },
      qui: {
        letturaAt: (id) => lettura.get(id) || 0,
        esiste: () => true,
        applica: (id, riga) => {
          if (rotto.has(id)) throw new Error("rotto");
          applicati.push([id, riga.ora]);
          lettura.set(id, riga.ora * 1000);
        },
      },
      dispositivo: "tab",
      st: sg,
      ora,
    });
  t.eq("il punto del Kindle si prende", (await giro()).presi, 1);
  t.eq("una volta sola", (await giro()).presi, 0);
  t.eq("e si ricorda per documento", fattiKoreader(sg), { d1: 50 });
  lassu = [{ ...lassu[0], ora: 70 }];
  rotto = new Set(["l1"]);
  t.eq("un libro che non si applica non si segna", (await giro()).presi, 0);
  rotto = new Set();
  t.eq("e si riprova al giro dopo", (await giro()).presi, 1);
  t.eq("applicati in ordine", applicati, [["l1", 50], ["l1", 70]]);
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[3]/body", percentuale: 0.6 }, sg, 60000);
  segnaPerKoreader("l2", { progresso: 5, percentuale: 0.2 }, sg, 60000);
  const g = await giro();
  t.eq("il punto dell'app non copre quello del Kindle, piu' nuovo", scritte.map((x) => x.documento), ["d2"]);
  t.eq("e se ne vanno entrambi", [g.mandati, Object.keys(daMandare(sg)).length], [1, 0]);
  segnaPerKoreader("l1", { progresso: "/body/DocFragment[3]/body", percentuale: 0.6 }, sg, 80000);
  scritte = [];
  await giro();
  t.eq("dopo il Kindle, il punto dell'app parte", scritte.map((x) => [x.documento, x.progresso]), [["d1", "/body/DocFragment[3]/body"], ["d1b", "/body/DocFragment[3]/body"]]);
  lassu = [{ ...scritte[0], ora: 81 }];
  t.eq("un punto dell'app lassu' non si riprende", (await giro()).presi, 0);
  // e senza niente di nuovo, ne' da prendere ne' da mandare, non si chiede
  // al NAS di chi sono i documenti: il giro e' a ogni sincronizzazione
  chieste = 0;
  lassu = [...lassu, { documento: "d1", progresso: "/body", percentuale: 0.1, dispositivo_id: "k1", ora: 70 }];
  await giro();
  t.eq("niente di nuovo, nessuna domanda", chieste, 0);

  // COSA SI FA DEL PUNTO, sul formato scritto nella scheda (`fileType`, come
  // la scrive l'importazione): «A Thousand Sons» col punto del Kindle del
  // 6 dicembre cadeva fra le pagine, perche' si leggeva `format`
  const xpVero = "/body/DocFragment[12]/body/div/p[5]/text().0";
  const rigaK = { documento: "db44", progresso: xpVero, percentuale: 0.5635, dispositivo: "KindlePaperWhite5SE", ora: 1796518179 };
  const dalK = puntoDalKindle({ id: "a", fileType: "epub" }, rigaK);
  t.eq("un ePub tiene l'xpointer del Kindle per l'apertura", dalK.xp?.xp, xpVero);
  t.eq("con l'ora e il nome del Kindle", `${dalK.xp?.ora} ${dalK.xp?.dispositivo}`, "1796518179 KindlePaperWhite5SE");
  t.eq("e la percentuale", dalK.percentuale, 0.5635);
  t.eq("un PDF prende la pagina", puntoDalKindle({ id: "b", fileType: "pdf" }, { ...rigaK, progresso: "42" }).pagina, 42);
  t.eq("un fumetto prende la pagina", puntoDalKindle({ id: "c", fileType: "cbz" }, { ...rigaK, progresso: "7" }).pagina, 7);
  let rifiuto = null;
  try {
    puntoDalKindle({ id: "a", fileType: "epub" }, { ...rigaK, progresso: "42" });
  } catch (e) {
    rifiuto = e.message;
  }
  t.eq("un ePub con una pagina al posto dell'xpointer non si applica", rifiuto, "xpointer");

  // FINITO SUL KINDLE E' FINITO (dal 97%, come nei lettori dell'app)
  t.eq("il Kindle al 97% chiude il libro, sotto lo apre", ["unread", "reading", "read", "abandoned"].map((st) => `${statoDalKindle(st, FINITO)}/${statoDalKindle(st, 0.96)}/${statoDalKindle(st, 0)}`).join(" "), "read/reading/null read/null/null null/null/null null/null/null");

  // L'ULTIMO PUNTO DEL KINDLE, per libro: il piu' nuovo, mai quello dell'app
  const su = memoria();
  const dd = [{ documento: "x1", libro: "L" }, { documento: "x2", libro: "L" }, { documento: "y", libro: "M" }];
  ricordaDalKindle([{ documento: "x1", percentuale: 0.4, ora: 100, dispositivo: "Kindle" }, { documento: "y", percentuale: 2, ora: 50, dispositivo: "" }, { documento: "zz", percentuale: 0.1, ora: 999 }], dd, su);
  ricordaDalKindle([{ documento: "x2", percentuale: 0.2, ora: 90, dispositivo: "Kindle" }, { documento: "x1", percentuale: 0.9, ora: 500, dispositivo: "Tab", dispositivo_id: `${PREFISSO_APP}tab` }], dd, su);
  t.eq("il piu' nuovo del Kindle, su qualunque impronta del libro; l'app e i documenti di nessuno no", JSON.stringify(ultimiDalKindle(su)), JSON.stringify({ L: { percentuale: 0.4, ora: 100, dispositivo: "Kindle" }, M: { percentuale: 1, ora: 50, dispositivo: "" } }));
  t.eq("il piu' recente, per le Impostazioni", ultimoDalKindle(ultimiDalKindle(su))?.[0], "L");
  t.eq("…dovunque stia", ultimoDalKindle({ A: { ora: 1 }, B: { ora: 5 }, C: { ora: 3 } })?.[0], "B");
  t.eq("…e niente senza punti", ultimoDalKindle({}), null);
  const adesso = new Date(2026, 11, 6, 9, 30).getTime();
  const sec = (...a) => new Date(...a).getTime() / 1000;
  t.eq("quando: oggi, ieri, un giorno, un altro anno", [quandoDalKindle(sec(2026, 11, 6, 0, 49), adesso), quandoDalKindle(sec(2026, 11, 5, 23, 5), adesso), quandoDalKindle(sec(2026, 11, 4, 8, 0), adesso), quandoDalKindle(sec(2025, 10, 4, 8, 0), adesso)].join(" | "), "oggi\u00a000:49 | ieri\u00a023:05 | 4 dic | 4 nov 2025");
  t.eq("la riga della scheda", fraseDalKindle({ percentuale: 0.5635, ora: sec(2026, 11, 5, 0, 49), dispositivo: "KindlePaperWhite5SE" }, adesso), "Sul Kindle: 56% · ieri\u00a000:49");
  t.eq("…e senza punto niente", `${fraseDalKindle({ percentuale: 1, ora: sec(2026, 11, 6, 8, 0), dispositivo: "" }, adesso)}|${fraseDalKindle(undefined)}`, "Sul Kindle: 100% · oggi\u00a008:00|");
  t.eq("e nelle Impostazioni, col nome del Kindle e il libro", [fraseUltimoDalKindle("A Thousand Sons", { percentuale: 0.5635, ora: sec(2026, 11, 6, 0, 49), dispositivo: "KindlePaperWhite5SE" }, adesso), fraseUltimoDalKindle("X", { percentuale: 0.1, ora: sec(2026, 11, 6, 1, 0), dispositivo: "" }, adesso), fraseUltimoDalKindle("", { ora: 1 })].join(" | "), "Ultimo punto arrivato da KindlePaperWhite5SE: «A Thousand Sons», 56% · oggi\u00a000:49 | Ultimo punto arrivato: «X», 10% · oggi\u00a001:00 | ");
  // e il giro li ricorda
  const sGiro = memoria();
  await giroKoreader({
    leggiProgressi: async () => [{ documento: "x2", progresso: "3", percentuale: 0.7, dispositivo: "KPW", dispositivo_id: "k", ora: 300 }],
    documentiPer: async () => dd,
    scrivi: async () => {},
    qui: { letturaAt: () => 999999999, esiste: () => true, applica: () => {} },
    dispositivo: "tab",
    st: sGiro,
  });
  t.eq("il giro ricorda il punto del Kindle anche quando la lettura di qui e' piu' nuova", ultimiDalKindle(sGiro).L?.ora, 300);

  // il punto applicato sul libro di qui, con la biblioteca finta
  const finta = (stato) => {
    const fatto = { stato, scritto: [] };
    const lib = {
      setCfi: (id, c) => fatto.scritto.push(`cfi:${c}`),
      setProgress: (id, p) => fatto.scritto.push(`prog:${p}`),
      getStatus: () => fatto.stato,
      setStatus: (id, s) => ((fatto.stato = s), fatto.scritto.push(`stato:${s}`)),
      setDates: (id, d) => fatto.scritto.push(`fine:${d.finished}`),
      posaLettura: (id, t) => fatto.scritto.push(`let:${t}`),
    };
    return { fatto, lib };
  };
  const fine = finta("reading");
  applicaDalKindle({ id: "b", fileType: "pdf" }, { documento: "d", progresso: "300", percentuale: 0.99, ora: 1796518179 }, fine.lib, memoria());
  t.eq("un PDF finito sul Kindle: la pagina, letto, finito all'ora del Kindle", fine.fatto.scritto.join(" "), "cfi:300 prog:0.99 stato:read fine:1796518179000 let:1796518179000");
  const meta = finta("unread");
  const sm = memoria();
  applicaDalKindle({ id: "a", fileType: "epub" }, rigaK, meta.lib, sm);
  t.eq("un ePub a meta': in lettura, nessuna data di fine, l'xpointer aspetta l'apertura", `${meta.fatto.scritto.join(" ")} ${puntoKoreader("a", 0, sm)?.xp}`, `prog:0.5635 stato:reading let:1796518179000 ${xpVero}`);
};
