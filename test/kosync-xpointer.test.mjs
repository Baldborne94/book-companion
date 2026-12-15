// GLI XPOINTER DI KOREADER (`src/lib/kosync.js`), contro le posizioni che
// KOReader vero ha dato sul libro delle prove (`kosync-libro.mjs`,
// `kosync-crengine.tsv`): ogni xpointer si ritrova sulla sua parola e torna
// uguale. Due volte: sui capitoli nudi (`nodoDaXpointer`, `xpointerDi`) e
// passando dai CFI di epub.js, come fa il reader (`cfiDaXpointer`,
// `xpointerDaCfi`). Vuole un browser: senza, si dichiara saltato.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apriChromium, Saltato } from "./aiuto.mjs";
import { spina, epub } from "./kosync-libro.mjs";

const qui = (f) => fileURLToPath(new URL(f, import.meta.url));

// il punto da cui leggere: il testo da li' in avanti, spazi raccolti
const PROVA = `
window.prova = async ({ righe, capitoli, conEpub, byte, cucito }) => {
  const docs = capitoli.map((s) => new DOMParser().parseFromString(s, "application/xhtml+xml"));
  const testoDa = (doc, nodo, offset) => {
    const w = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let s = "";
    if (nodo.nodeType === 3) { s = nodo.data.slice(offset); w.currentNode = nodo; }
    else {
      const dopo = nodo.childNodes[offset];
      if (!dopo) return "";
      if (dopo.nodeType === 1) return "<" + dopo.localName + ">";
      s = dopo.data; w.currentNode = dopo;
    }
    while (s.replace(/\\s+/g, " ").trim().length < 30 && w.nextNode()) if (w.currentNode.nodeType === 3) s += w.currentNode.data;
    return s.replace(/\\s+/g, " ").trim();
  };
  const male = [];
  let eb = null, mappa = null;
  if (conEpub) {
    let blob = new Blob([new Uint8Array(byte)]);
    if (cucito) {
      const r = await U.unisciPezzi(blob);
      if (!r?.blob) return ["il libro delle prove non si ricuce"];
      blob = r.blob;
      mappa = await U.cucitureDi(blob);
      if (!mappa) return ["le suture non si rileggono"];
    }
    eb = K.ePub(await blob.arrayBuffer());
    await eb.ready;
  }
  for (const [xp, parola] of righe) {
    const f = K.frammentoDi(xp);
    if (!conEpub) {
      const doc = docs[f - 1];
      const pt = K.nodoDaXpointer(doc, xp);
      if (!pt || pt.vicino) { male.push(xp + " non si trova"); continue; }
      const t = testoDa(doc, pt.nodo, pt.offset);
      if (parola && !t.startsWith(parola)) { male.push(xp + " porta a «" + t.slice(0, 20) + "», non a «" + parola + "»"); continue; }
      const torna = K.xpointerDi(pt.nodo, pt.offset, f, docs.length);
      if (torna !== xp) male.push(xp + " torna " + torna);
    } else {
      const r = await K.cfiDaXpointer(eb, xp, K.ePub.CFI, mappa);
      if (!r || r.vicino) { male.push(xp + " non ha un CFI"); continue; }
      if (cucito && parola) {
        // e il punto ricucito porta alla stessa parola
        const sez = eb.spine.get(r.cfi);
        const rg = new K.ePub.CFI(r.cfi).toRange(sez.document);
        const t = rg && testoDa(sez.document, rg.startContainer, rg.startOffset);
        if (!t || !t.startsWith(parola)) { male.push(xp + " ricucito porta a «" + String(t).slice(0, 20) + "»"); continue; }
      }
      const torna = K.xpointerDaCfi(eb, r.cfi, K.ePub.CFI, mappa);
      if (torna !== xp) male.push(xp + " -> " + r.cfi + " -> " + torna);
    }
  }
  return male;
};`;

export default async (t) => {
  let esbuild;
  try {
    esbuild = await import("esbuild");
  } catch {
    throw new Saltato("manca esbuild (arriva con vite: `npm ci`)");
  }
  const browser = await apriChromium();
  try {
    const pacco = await esbuild.build({
      stdin: {
        contents: `import ePub from "epubjs"; import * as K from "./src/lib/kosync.js"; import { unisciPezzi, cucitureDi } from "./src/lib/unisciEpub.js"; import { xpointerDelFile } from "./src/lib/puntiInCorso.js"; window.K = { ...K, ePub }; window.U = { unisciPezzi, cucitureDi, xpointerDelFile };`,
        resolveDir: qui(".."),
        loader: "js",
      },
      bundle: true,
      format: "iife",
      write: false,
      logLevel: "silent",
    });
    const p = await browser.newPage();
    await p.addScriptTag({ content: pacco.outputFiles[0].text });
    await p.addScriptTag({ content: PROVA });
    const righe = readFileSync(qui("kosync-crengine.tsv"), "utf8").trim().split(/\r?\n/).map((l) => l.split("\t"));
    // come in Fulgrim: un'immagine primo figlio del suo span, che KOReader
    // scrive coll'elemento e il suo «.0»
    righe.push(["/body/DocFragment[5]/body/p[3]/span/img.0", ""]);
    const capitoli = spina();
    t.c("le posizioni di KOReader ci sono", righe.length > 600, righe.length);
    t.c("e anche le difficili", ["text()[", "svg.0", "tbody", "/body/text()", "DocFragment[4]"].every((s) => righe.some(([x]) => x.includes(s))));

    const nudi = await p.evaluate((a) => window.prova(a), { righe, capitoli, conEpub: false });
    t.eq("sui capitoli, ogni xpointer di KOReader si ritrova e torna uguale", nudi.length, 0);
    for (const m of nudi.slice(0, 8)) t.c(m, false);

    const byte = [...(await epub())];
    const via = await p.evaluate((a) => window.prova(a), { righe, capitoli, conEpub: true, byte });
    t.eq("passando dai CFI di epub.js, uguale", via.length, 0);
    for (const m of via.slice(0, 8)) t.c(m, false);

    // IL LIBRO RICUCITO DALL'APP (`unisciPezzi`: la nota fuori linea entra
    // nel capitolo prima), mentre il Kindle legge quello di prima: con le
    // suture (`cucitureDi`) ogni xpointer va alla sua parola e torna uguale
    t.eq("un libro mai ricucito non ha suture", await p.evaluate(async (byte) => U.cucitureDi(new Blob([new Uint8Array(byte)])), byte), null);
    // un id che sembra una sutura ma non nomina un pezzo cucito via non e' una sutura
    const JSZip = (await import("jszip")).default;
    const z = await JSZip.loadAsync(await epub());
    const c1 = await z.file("OEBPS/testo/c1.xhtml").async("string");
    z.file("OEBPS/testo/c1.xhtml", c1.replace("</body>", '<div id="bc-OEBPS-testo-c3-xhtml">finto</div></body>'));
    const finto = [...(await z.generateAsync({ type: "uint8array" }))];
    t.eq("un id «bc-» di un capitolo della spina non e' una sutura", await p.evaluate(async (byte) => U.cucitureDi(new Blob([new Uint8Array(byte)])), finto), null);
    const cuc = await p.evaluate((a) => window.prova(a), { righe, capitoli, conEpub: true, byte, cucito: true });
    t.eq("ricucito, ogni xpointer del file di prima va alla sua parola e torna uguale", cuc.length, 0);
    for (const m of cuc.slice(0, 8)) t.c(m, false);

    // I PUNTI GIA' IN CORSO (`xpointerDelFile` in `puntiInCorso.js`): dal CFI
    // salvato e dal file, senza lettore aperto, lo stesso xpointer; e sul
    // libro ricucito anche la forma del file di prima
    const scelte = righe.filter(([, parola]) => parola).filter((_, i) => i % 97 === 0).map(([xp]) => xp);
    const dalFile = await p.evaluate(async ({ byte, scelte }) => {
      const fuori = [];
      for (const cucito of [false, true]) {
        let blob = new Blob([new Uint8Array(byte)]);
        let mappa = null;
        if (cucito) {
          blob = (await U.unisciPezzi(blob)).blob;
          mappa = await U.cucitureDi(blob);
        }
        const eb = K.ePub(await blob.arrayBuffer());
        await eb.ready;
        for (const xp of scelte) {
          const r = await K.cfiDaXpointer(eb, xp, K.ePub.CFI, mappa);
          const t = r && (await U.xpointerDelFile(blob, r.cfi));
          const qui = cucito ? t?.originale : t?.xp;
          if (qui !== xp) fuori.push(`${cucito ? "ricucito " : ""}${xp} -> ${qui}`);
          if (t && t.impronta !== (await K.improntaDelFile(blob))) fuori.push(`${xp}: un'altra impronta`);
          if (!cucito && t?.originale) fuori.push(`${xp}: una forma di prima senza ricucitura`);
        }
      }
      return fuori;
    }, { byte, scelte });
    t.c("le posizioni scelte sono abbastanza", scelte.length >= 5, scelte.length);
    t.eq("dal CFI salvato e dal file, senza lettore, lo stesso xpointer (e la forma di prima sul ricucito)", dalFile.length, 0);
    for (const m of dalFile.slice(0, 8)) t.c(m, false);
  } finally {
    await browser.close();
  }
};
