// LE EVIDENZIAZIONI DEL KINDLE NEL LIBRO (`cfiDiUnPasso` in
// `src/lib/kosync.js`), contro quelle che KOReader vero ha fatto sul libro
// delle prove col plugin (`kindle/bookcompanion.koplugin`) e mandato al NAS
// (`kosync-evidenziazioni.tsv`: inizio, fine, testo): dai due xpointer un CFI
// di epub.js che copre lo stesso testo. Sul file nudo e sul libro ricucito
// dall'app (le suture). Vuole un browser: senza, si dichiara saltato.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apriChromium, Saltato } from "./aiuto.mjs";
import { epub } from "./kosync-libro.mjs";

const qui = (f) => fileURLToPath(new URL(f, import.meta.url));

const PROVA = `
window.prova = async ({ righe, byte, cucito }) => {
  let blob = new Blob([new Uint8Array(byte)]);
  let mappa = null;
  if (cucito) {
    blob = (await U.unisciPezzi(blob)).blob;
    mappa = await U.cucitureDi(blob);
    if (!mappa) return ["le suture non si rileggono"];
  }
  const eb = K.ePub(await blob.arrayBuffer());
  await eb.ready;
  const senzaSpazi = (s) => String(s).replace(/\\s+/g, "");
  const male = [];
  for (const [xp0, xp1, testo] of righe) {
    const cfi = await K.cfiDiUnPasso(eb, xp0, xp1, K.ePub.CFI, mappa);
    if (!cfi) { male.push(xp0 + " non ha un CFI"); continue; }
    const sez = eb.spine.get(cfi);
    const rg = new K.ePub.CFI(cfi).toRange(sez.document);
    const visto = rg ? rg.toString() : "";
    if (senzaSpazi(visto) !== senzaSpazi(testo.replace(/\\\\n/g, " "))) male.push(xp0 + " copre «" + visto.slice(0, 40) + "», non «" + testo.slice(0, 40) + "»");
  }
  return male;
};
window.altre = async ({ byte }) => {
  const eb = K.ePub(new Uint8Array(byte).buffer);
  await eb.ready;
  const cucito = (await U.unisciPezzi(new Blob([new Uint8Array(byte)]))).blob;
  const mappa = await U.cucitureDi(cucito);
  const ebc = K.ePub(await cucito.arrayBuffer());
  await ebc.ready;
  const testoIn = async (libro, cfi) => {
    const sez = libro.spine.get(cfi);
    return new K.ePub.CFI(cfi).toRange(sez.document).toString().replace(/\\s+/g, " ").trim();
  };
  const NELLA_NOTA = ["/body/DocFragment[3]/body/div/div/div/p/text().0", "/body/DocFragment[4]/body/aside/p/text().4"];
  const nudoNota = await K.cfiDiUnPasso(eb, ...NELLA_NOTA, K.ePub.CFI);
  const cucitoNota = await K.cfiDiUnPasso(ebc, ...NELLA_NOTA, K.ePub.CFI, mappa);

  // una sutura che il file non ha piu': niente punto, ne' evidenziazione
  const storta = mappa.map((v) => (v.ancora ? { ...v, ancora: "bc-non-ce" } : v));
  const k = mappa.findIndex((v) => v.ancora) + 1;
  const xpStorto = "/body/DocFragment[" + k + "]/body/aside/p/text().0";
  const suturaPersa = [await K.cfiDaXpointer(ebc, xpStorto, K.ePub.CFI, storta), await K.cfiDiUnPasso(ebc, xpStorto, xpStorto.replace(".0", ".4"), K.ePub.CFI, storta)];
  const fra = await K.cfiDiUnPasso(eb, "/body/DocFragment[2]/body/section/p[9]/text().0", "/body/DocFragment[3]/body/div/div/div/p/text().8", K.ePub.CFI);
  return {
    k,
    suturaPersa,
    nudoNota: nudoNota && (await testoIn(eb, nudoNota)),
    cucitoNota: cucitoNota && (await testoIn(ebc, cucitoNota)),
    fraCapitoli: fra && (await testoIn(eb, fra)),
    inizioVicino: await K.cfiDiUnPasso(eb, "/body/DocFragment[2]/body/section/p[9]/text()[4].0", "/body/DocFragment[2]/body/section/p[10]/text().8", K.ePub.CFI),
    fineVicina: await K.cfiDiUnPasso(eb, "/body/DocFragment[2]/body/section/p[9]/text().0", "/body/DocFragment[2]/body/section/p[10]/text()[4].2", K.ePub.CFI),
    vuoto: await K.cfiDiUnPasso(eb, "/body/DocFragment[5]/body/p[4]/text().3", "/body/DocFragment[5]/body/p[4]/text().3", K.ePub.CFI),
    senzaCapitolo: await K.cfiDiUnPasso(eb, "/body/DocFragment[40]/body/p/text().0", "/body/DocFragment[40]/body/p/text().3", K.ePub.CFI),
  };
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
        contents: `import ePub from "epubjs"; import * as K from "./src/lib/kosync.js"; import { unisciPezzi, cucitureDi } from "./src/lib/unisciEpub.js"; window.K = { ...K, ePub }; window.U = { unisciPezzi, cucitureDi };`,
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
    const righe = readFileSync(qui("kosync-evidenziazioni.tsv"), "utf8").trim().split(/\r?\n/).map((l) => l.split("\t"));
    t.c("le evidenziazioni di KOReader ci sono", righe.length >= 20, righe.length);
    t.c("e anche le difficili", ["text()[", "/body/text()", "strong/em", "p[8]", "DocFragment[4]", "td[2]"].every((s) => righe.some(([a, b]) => (a + b).includes(s))));

    const byte = [...(await epub())];
    const nudo = await p.evaluate((a) => window.prova(a), { righe, byte });
    t.eq("ogni evidenziazione di KOReader copre lo stesso testo nel libro", nudo.length, 0);
    for (const m of nudo.slice(0, 8)) t.c(m, false);

    const cuc = await p.evaluate((a) => window.prova(a), { righe, byte, cucito: true });
    t.eq("e nel libro ricucito dall'app, con le suture", cuc.length, 0);
    for (const m of cuc.slice(0, 8)) t.c(m, false);

    const a = await p.evaluate((a) => window.altre(a), { byte });
    t.c("un'evidenziazione che passa nel capitolo dopo finisce in fondo al suo", /^sei Spazi multipli .*Frase M numero 10, con parole abbastanza lunghe da riempire la riga\.$/.test(a.fraCapitoli || ""), a.fraCapitoli);
    t.c("nel file di prima, un'evidenziazione che entra nella nota fuori linea si ferma in fondo al capitolo", /^Profondo Frase N numero 1,.*riga\.$/.test(a.nudoNota || "") && !a.nudoNota.includes("Nota"), a.nudoNota);
    t.c("nel ricucito, dove la nota sta nello stesso file, arriva fino alla sua fine", /^Profondo Frase N numero 1,.* Nota$/.test(a.cucitoNota || ""), a.cucitoNota);
    t.eq("la nota e' la sutura del libro delle prove", a.k, 4);
    t.eq("una sutura che il file non ha piu' non da' un punto ne' un'evidenziazione", JSON.stringify(a.suturaPersa), "[null,null]");
    t.eq("un inizio che non si ritrova non fa un'evidenziazione altrove", a.inizioVicino, null);
    t.eq("e nemmeno una fine", a.fineVicina, null);
    t.eq("un'evidenziazione vuota non si mette", a.vuoto, null);
    t.eq("un capitolo che il libro non ha non fa niente", a.senzaCapitolo, null);
  } finally {
    await browser.close();
  }
};
