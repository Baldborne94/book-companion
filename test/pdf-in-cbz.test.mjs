// I PDF DI FUMETTI IN CBZ (`lib/pdfImmagini.js`; chiesto dal lettore per i
// volumi di Kingdom arrivati in PDF: «sì, aggiungi la conversione da PDF a
// CBZ»). Il giro sbaglia in silenzio in tre modi: tira fuori un JPG che non
// e' la pagina (c'era del testo sopra, un'altra immagine, una maschera, la
// pagina girata), mette le pagine in un altro ordine (e il segno di lettura
// finisce su un'altra pagina), o si perde un PDF scritto in un altro modo
// (l'indice in uno stream, gli oggetti in un pacco, l'immagine in una
// forma). I PDF qui li scrive il test, coi byte di JPG finti ma
// riconoscibili: cosi' si vede QUALE immagine e' uscita.
import { deflateSync } from "node:zlib";
import { jpegDellePagine, cbzDalPdf, nomePagina } from "../src/lib/pdfImmagini.js";
import { apriArchivio } from "../src/lib/fumetto.js";
import { pdfDiFumetti, tipiDi, tipoDi } from "../src/lib/library.js";
import { formatiDi, fraseLavoro } from "../src/lib/convertiCbr.js";
import { lavoriDalDisco, convertiSulDisco, fraseConvertitiDisco, controllaDisco } from "../src/lib/disco.js";

const testo = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const unisci = (parti) => {
  const out = new Uint8Array(parti.reduce((n, p) => n + p.length, 0));
  let q = 0;
  for (const p of parti) {
    out.set(p, q);
    q += p.length;
  }
  return out;
};
// un JPG finto: la testa e la coda di un JPG, quattro zeri (l'ASCII85 li
// scrive «z»), e in mezzo il suo nome
const jpg = (nome) => unisci([Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0), testo(` ${nome} `), Uint8Array.of(0xff, 0xd9)]);

// i predittori PNG: Sub, Up, Average, Paeth (sinistra, sopra, sopra a sinistra)
function prevedi(tipo, a, su, as) {
  if (tipo === 1) return a;
  if (tipo === 2) return su;
  if (tipo === 3) return (a + su) >> 1;
  if (tipo === 4) {
    const p = a + su - as;
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - su), Math.abs(p - as)];
    return pa <= pb && pa <= pc ? a : pb <= pc ? su : as;
  }
  return 0;
}

function a85(b) {
  let s = "";
  for (let i = 0; i < b.length; i += 4) {
    const g = [...b.subarray(i, i + 4)];
    const n = g.length;
    while (g.length < 4) g.push(0);
    let v = ((g[0] << 24) | (g[1] << 16) | (g[2] << 8) | g[3]) >>> 0;
    if (n === 4 && v === 0) {
      s += "z";
      continue;
    }
    const c = [];
    for (let k = 0; k < 5; k++) {
      c.unshift(String.fromCharCode((v % 85) + 33));
      v = Math.floor(v / 85);
    }
    s += c.slice(0, n + 1).join("");
  }
  return testo(s + "~>");
}

// UN PDF SCRITTO A MANO. `oggetti`: { dict, stream? } (il «%LEN%» del
// dizionario diventa la lunghezza dello stream). `pacco`: gli oggetti senza
// stream in un pacco compresso e l'indice in uno stream col predittore PNG,
// come li scrivono pikepdf e Acrobat.
// `ibrido`: anche la tabella classica, che dice «libero» chi sta nel pacco e
// rimanda all'indice in uno stream (`XRefStm`), come Word. `predittore`: il
// predittore dichiarato per l'indice (2 e' quello TIFF, che qui non si legge)
function scriviPdf(oggetti, { pacco = false, ibrido = false, predittore = 12, turno = (n) => n % 5 } = {}) {
  const parti = [testo("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")];
  let pos = parti[0].length;
  const posti = [];
  const metti = (b) => {
    parti.push(b);
    pos += b.length;
  };
  const scriviOggetto = (n, o) => {
    posti[n] = pos;
    const dict = o.stream ? o.dict.replace("%LEN%", String(o.stream.length)) : o.dict;
    metti(testo(`${n} 0 obj\n${dict}\n`));
    if (o.stream) metti(unisci([testo("stream\n"), o.stream, testo("\nendstream\n")]));
    metti(testo("endobj\n"));
  };
  if (!pacco) {
    oggetti.forEach((o, i) => scriviOggetto(i + 1, o));
    const xref = pos;
    let t = `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n`;
    for (let n = 1; n <= oggetti.length; n++) t += `${String(posti[n]).padStart(10, "0")} 00000 n \n`;
    t += `trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    metti(testo(t));
    return unisci(parti);
  }
  const sciolti = [];
  const nelPacco = [];
  oggetti.forEach((o, i) => (o.stream ? sciolti : nelPacco).push([i + 1, o]));
  const nPacco = oggetti.length + 1;
  const nIndice = oggetti.length + 2;
  let testa = "";
  let corpo = "";
  for (const [n, o] of nelPacco) {
    testa += `${n} ${corpo.length} `;
    corpo += `${o.dict}\n`;
  }
  const dati = deflateSync(testo(testa + corpo));
  const posto = new Map();
  for (const [n, o] of sciolti) scriviOggetto(n, o);
  scriviOggetto(nPacco, { dict: `<< /Type /ObjStm /N ${nelPacco.length} /First ${testa.length} /Filter /FlateDecode /Length %LEN% >>`, stream: dati });
  nelPacco.forEach(([n], i) => posto.set(n, [2, nPacco, i]));
  for (const [n] of sciolti) posto.set(n, [1, posti[n], 0]);
  posto.set(nPacco, [1, posti[nPacco], 0]);
  const xref = pos;
  posto.set(nIndice, [1, xref, 0]);
  // righe da 7 byte (W [1 4 2]), coi cinque predittori PNG a turno
  const righe = [];
  let prima = new Uint8Array(7);
  for (let n = 0; n <= nIndice; n++) {
    const [tipo, a, b] = posto.get(n) || [0, 0, 65535];
    const r = Uint8Array.of(tipo, (a >>> 24) & 255, (a >>> 16) & 255, (a >>> 8) & 255, a & 255, (b >>> 8) & 255, b & 255);
    if (predittore === 12)
      righe.push(
        Uint8Array.of(turno(n)),
        r.map((x, k) => (x - prevedi(turno(n), k ? r[k - 1] : 0, prima[k], k ? prima[k - 1] : 0)) & 255),
      );
    else righe.push(r);
    prima = r;
  }
  scriviOggetto(nIndice, {
    dict: `<< /Type /XRef /Size ${nIndice + 1} /W [1 4 2] /Root 1 0 R /Filter /FlateDecode /DecodeParms << /Columns 7 /Predictor ${predittore} >> /Length %LEN% >>`,
    stream: deflateSync(unisci(righe)),
  });
  if (!ibrido) {
    metti(testo(`startxref\n${xref}\n%%EOF\n`));
    return unisci(parti);
  }
  const tabella = pos;
  let t = `xref\n0 ${nIndice + 1}\n0000000000 65535 f \n`;
  // ogni posto libero rimanda al libero dopo (la catena dei PDF veri), non a zero
  const liberi = [...Array(nIndice).keys()].map((i) => i + 1).filter((n) => posto.get(n)[0] !== 1);
  for (let n = 1; n <= nIndice; n++)
    t += posto.get(n)[0] === 1 ? `${String(posto.get(n)[1]).padStart(10, "0")} 00000 n \n` : `${String(liberi[liberi.indexOf(n) + 1] || 0).padStart(10, "0")} 00001 f \n`;
  t += `trailer\n<< /Size ${nIndice + 1} /Root 1 0 R /XRefStm ${xref} >>\nstartxref\n${tabella}\n%%EOF\n`;
  metti(testo(t));
  return unisci(parti);
}

// Un fumetto: catalogo, albero (con le risorse ereditate dal nodo, se
// `ereditate`), e una pagina per voce. Ogni pagina: il suo contenuto, le sue
// immagini (nome → { byte, dict in piu', filtro }), la sua rotazione.
function fumetto(pagine, { ereditate = false, flate = false, ruotaAlbero = 0 } = {}) {
  const o = [{ dict: "<< /Type /Catalog /Pages 2 0 R >>" }, null];
  const add = (x) => o.push(x) && o.length;
  const kids = [];
  const comuni = [];
  for (const p of pagine) {
    const xo = [];
    for (const [nome, im] of Object.entries(p.immagini || {})) {
      if (im.forma) {
        const dentro = add({ dict: `<< /Type /XObject /Subtype /Image /Width 10 /Height 10 /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length %LEN% >>`, stream: im.forma });
        const f = add({
          dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 1 1] ${im.matrice ? `/Matrix ${im.matrice}` : ""} /Resources << /XObject << /Im0 ${dentro} 0 R >> >> /Length %LEN% >>`,
          stream: testo(im.contenutoForma || "q 1 0 0 1 0 0 cm /Im0 Do Q"),
        });
        xo.push(`/${nome} ${f} 0 R`);
        continue;
      }
      const filtro = im.filtro ?? "/DCTDecode";
      const cs = im.icc ? `/ColorSpace [/ICCBased ${add({ dict: `<< /N ${im.icc} /Length %LEN% >>`, stream: testo("profilo") })} 0 R]` : im.cs === null ? "" : `/ColorSpace ${im.cs || "/DeviceRGB"}`;
      const n = add({
        dict: `<< /Type /XObject /Subtype /Image /Width 10 /Height 10 /BitsPerComponent 8 ${cs} ${filtro ? `/Filter ${filtro}` : ""} ${im.extra || ""} /Length ${im.lung ?? "%LEN%"} >>`,
        stream: im.byte,
      });
      xo.push(`/${nome} ${n} 0 R`);
    }
    const cont = testo(p.contenuto);
    const c = add(flate ? { dict: "<< /Filter /FlateDecode /Length %LEN% >>", stream: deflateSync(cont) } : { dict: `<< ${p.filtro ? `/Filter ${p.filtro}` : ""} /Length %LEN% >>`, stream: cont });
    const risorse = `<< /XObject << ${xo.join(" ")} >> >>`;
    if (ereditate) comuni.push(...xo);
    kids.push(add({ dict: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] ${ereditate ? "" : `/Resources ${risorse}`} /Contents ${c} 0 R ${p.ruota ? `/Rotate ${p.ruota}` : ""} >>` }));
  }
  // un nodo in mezzo: l'albero non e' piatto
  const meta = Math.ceil(kids.length / 2);
  const ramo = add({
    dict: `<< /Type /Pages /Parent 2 0 R /Kids [${kids
      .slice(meta)
      .map((k) => `${k} 0 R`)
      .join(" ")}] /Count ${kids.length - meta} >>`,
  });
  o[1] = {
    dict: `<< /Type /Pages /Kids [${[...kids.slice(0, meta), ramo].map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} ${ruotaAlbero ? `/Rotate ${ruotaAlbero}` : ""} ${ereditate ? `/Resources << /XObject << ${comuni.join(" ")} >> >>` : ""} >>`,
  };
  return o;
}

const disegnoSolo = (nome) => ({ contenuto: `q 600 0 0 800 0 0 cm /${nome} Do Q`, immagini: { [nome]: { byte: jpg(nome) } } });
const comeUscite = (r) => (r || []).map((x) => (x ? new TextDecoder("latin1").decode(x.subarray(8, -2)).trim() : "·")).join(" ");

export default async (t) => {
  // ---- un JPG per pagina, scritto in tutti i modi ---------------------------------
  const tre = [disegnoSolo("Uno"), disegnoSolo("Due"), disegnoSolo("Tre")];
  t.eq("tabella classica: i tre JPG, nell'ordine", comeUscite(await jpegDellePagine(scriviPdf(fumetto(tre)))), "Uno Due Tre");
  t.eq("indice in uno stream, oggetti nel pacco", comeUscite(await jpegDellePagine(scriviPdf(fumetto(tre), { pacco: true }))), "Uno Due Tre");
  t.eq("contenuti compressi e risorse ereditate dall'albero", comeUscite(await jpegDellePagine(scriviPdf(fumetto(tre, { ereditate: true, flate: true }), { pacco: true }))), "Uno Due Tre");
  t.eq("righe dell'indice tutte col predittore Paeth", comeUscite(await jpegDellePagine(scriviPdf(fumetto(tre), { pacco: true, turno: () => 4 }))), "Uno Due Tre");
  t.eq("la rotazione scritta sull'albero vale per ogni pagina", comeUscite(await jpegDellePagine(scriviPdf(fumetto(tre, { ruotaAlbero: 180 })))), "· · ·");
  t.eq("PDF ibrido: la tabella dice «libero» chi sta nel pacco", comeUscite(await jpegDellePagine(scriviPdf(fumetto(tre), { pacco: true, ibrido: true }))), "Uno Due Tre");
  t.eq("un predittore che qui non si legge non si indovina", await jpegDellePagine(scriviPdf(fumetto(tre), { pacco: true, predittore: 2 })), null);
  const sbagliata = [{ contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Lunga"), lung: 3 } } }];
  t.eq("una lunghezza sbagliata: lo stream finisce a «endstream»", comeUscite(await jpegDellePagine(scriviPdf(fumetto(sbagliata)))), "Lunga");
  // un albero con un nodo che si contiene: le pagine si contano una volta
  const cerchio = fumetto([disegnoSolo("Sola")]);
  cerchio[1] = { dict: cerchio[1].dict.replace("/Kids [", "/Kids [2 0 R ") };
  t.eq("un albero in cerchio non gira per sempre", comeUscite(await jpegDellePagine(scriviPdf(cerchio))), "Sola");
  const intero = (await jpegDellePagine(scriviPdf(fumetto(tre))))[1];
  t.c("il JPG esce coi suoi byte, testa e coda comprese", intero.length === jpg("Due").length && intero.every((x, i) => x === jpg("Due")[i]));

  // ---- le pagine che non sono un JPG solo, dritto ----------------------------------
  const pagine = [
    disegnoSolo("Buona"),
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q BT /F1 12 Tf 10 10 Td (@MangaEstate) Tj ET", immagini: { A: { byte: jpg("ConFirma") } } },
    { contenuto: "BT /F1 12 Tf ET q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("TestoVuoto") } } },
    { contenuto: "q 300 0 0 800 0 0 cm /A Do Q q 300 0 0 800 300 0 cm /B Do Q", immagini: { A: { byte: jpg("Mezza1") }, B: { byte: jpg("Mezza2") } } },
    { contenuto: "q 600 0 0 -800 0 800 cm /A Do Q", immagini: { A: { byte: jpg("Capovolta") } } },
    { contenuto: "q 0 800 -600 0 600 0 cm /A Do Q", immagini: { A: { byte: jpg("Girata") } } },
    { ...disegnoSolo("Ruotata"), ruota: 90 },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Mascherata"), extra: "/SMask 1 0 R" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Cmyk"), cs: "/DeviceCMYK" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: deflateSync(testo("pixel")), filtro: "/FlateDecode" } } },
    { contenuto: "0 0 600 800 re f q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("ConSfondo") } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: a85(jpg("Ascii85")), filtro: "[/ASCII85Decode /DCTDecode]" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /F Do Q", immagini: { F: { forma: jpg("InForma") } } },
    { contenuto: "q 600 0 0 800 0 0 cm /F Do Q", immagini: { F: { forma: jpg("FormaSpecchio"), matrice: "[-1 0 0 1 1 0]" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q q 10 0 0 10 0 0 cm BI /W 1 /H 1 /CS /G /BPC 8 ID x EI Q", immagini: { A: { byte: jpg("ConInLinea") } } },
    { contenuto: "q -600 0 0 800 600 0 cm /A Do Q", immagini: { A: { byte: jpg("Specchio") } } },
    { contenuto: "q 600 50 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("StortaB") } } },
    { contenuto: "q 600 0 50 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("StortaC") } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Icc3"), icc: 3 } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Icc4"), icc: 4 } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("SenzaColori"), cs: null } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Grigia"), cs: "/DeviceGray" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Indicizzata"), cs: "[/Indexed /DeviceRGB 1 <000000ffffff>]" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("UnBit"), extra: "/BitsPerComponent 1" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Invertita"), extra: "/Decode [1 0 1 0 1 0]" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("ConMask"), extra: "/Mask [0 10 0 10 0 10]" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("Stampo"), extra: "/ImageMask true" } } },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: testo("non sono un JPG") } } },
    {
      contenuto: "q 600 0 0 800 0 0 cm /A Do Q",
      immagini: { A: { byte: unisci([testo("<"), testo([...jpg("Esadecimale")].map((x) => x.toString(16).padStart(2, "0")).join(" ")), testo(">")]), filtro: "[/ASCIIHexDecode /DCTDecode]" } },
    },
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", filtro: "/LZWDecode", immagini: { A: { byte: jpg("FiltroIgnoto") } } },
    // pixel scritti senza filtro, che per caso cominciano come un JPG
    { contenuto: "q 600 0 0 800 0 0 cm /A Do Q", immagini: { A: { byte: jpg("PixelGrezzi"), filtro: "" } } },
  ];
  t.eq(
    "un JPG solo, dritto: le altre si disegnano",
    comeUscite(await jpegDellePagine(scriviPdf(fumetto(pagine)))),
    "Buona · TestoVuoto · · · · · · · · Ascii85 InForma · · · · · Icc3 · SenzaColori Grigia · · · · · · Esadecimale · ·",
  );

  // ---- i cerchi: un rimando che rimanda a sé, una forma che disegna sé stessa ------
  const rimandi = fumetto(tre);
  const sePerSe = rimandi.length + 1;
  rimandi.push({ dict: `${sePerSe} 0 R` });
  const primaPagina = rimandi.findIndex((x) => x?.dict?.includes("/Type /Page /"));
  rimandi[primaPagina] = { dict: rimandi[primaPagina].dict.replace("/MediaBox", `/Rotate ${sePerSe} 0 R /MediaBox`) };
  t.eq("un rimando che rimanda a sé non gira per sempre", comeUscite(await jpegDellePagine(scriviPdf(rimandi))), "· Due Tre");
  const specchi = fumetto(tre);
  const forma = specchi.length + 1;
  specchi.push({ dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 1 1] /Resources << /XObject << /Uno ${forma} 0 R >> >> /Length %LEN% >>`, stream: testo("/Uno Do") });
  const conUno = specchi.findIndex((x) => /\/Uno \d+ 0 R/.test(x?.dict || ""));
  specchi[conUno] = { dict: specchi[conUno].dict.replace(/\/Uno \d+ 0 R/, `/Uno ${forma} 0 R`) };
  t.eq("una forma che disegna sé stessa si lascia a pdf.js", comeUscite(await jpegDellePagine(scriviPdf(specchi))), "· Due Tre");

  // ---- un PDF che qui non si legge: lo disegna tutto pdf.js ------------------------
  const rotto = scriviPdf(fumetto(tre));
  t.eq("senza «startxref» niente", await jpegDellePagine(rotto.subarray(0, rotto.length - 30)), null);
  t.eq("un PDF vuoto niente", await jpegDellePagine(new Uint8Array(0)), null);

  // ---- il CBZ: stesse pagine, stesso ordine, il JPG com'era o il disegno ----------
  const disegnate = [];
  const fatto = await cbzDalPdf({ totale: 3, grezze: [jpg("Uno"), null, jpg("Tre")], disegna: async (p) => (disegnate.push(p), jpg(`Disegno${p}`)), manga: true });
  t.eq("disegnata solo la pagina senza JPG", disegnate.join(), "2");
  t.eq("contate", `${fatto.intatte}+${fatto.disegnate}`, "2+1");
  const a = await apriArchivio(new Uint8Array(await fatto.cbz.arrayBuffer()));
  t.eq("le pagine del CBZ, in ordine", a.pagine.join(), [1, 2, 3].map((n) => nomePagina(n)).join());
  const lette = [];
  for (let i = 0; i < a.pagine.length; i++) lette.push(new Uint8Array(await a.leggi(i)));
  t.eq("ogni pagina al suo posto", comeUscite(lette), "Uno Disegno2 Tre");
  t.eq("un manga si porta dietro il verso", a.info?.verso, "rtl");
  const fumettoNostro = await apriArchivio(new Uint8Array(await (await cbzDalPdf({ totale: 1, grezze: [jpg("X")] })).cbz.arrayBuffer()));
  t.c("un fumetto no", !fumettoNostro.info && fumettoNostro.pagine.length === 1);
  let senzaPagine = null;
  await cbzDalPdf({ totale: 0 }).catch((e) => (senzaPagine = e));
  t.c("un PDF senza pagine non diventa un CBZ vuoto", /non ha pagine/.test(senzaPagine?.message || ""));
  let fermo = null;
  await cbzDalPdf({ totale: 3, grezze: [jpg("a"), jpg("b"), jpg("c")], vivo: () => false }).catch((e) => (fermo = e));
  t.c("fermato si ferma", fermo?.fermato === true);
  let vuoto = null;
  await cbzDalPdf({ totale: 2, grezze: [jpg("a"), null], disegna: async () => new Uint8Array(0) }).catch((e) => (vuoto = e));
  t.c("una pagina che non si disegna non diventa una pagina vuota", /pagina 2/.test(vuoto?.message || ""));

  // ---- quali PDF sono fumetti ------------------------------------------------------
  const libri = [
    { id: "k49", title: "Kingdom v49", saga: "Kingdom", fileType: "cbz", tipo: "manga" },
    { id: "k58", title: "[ME] Kingdom [Volume] [58] @MangaEstate", saga: "Kingdom", fileType: "pdf" },
    { id: "rom", title: "Il nome della rosa", saga: "", fileType: "pdf" },
    { id: "eco", title: "Kingdom, il romanzo", saga: "Kingdom", fileType: "epub" },
    { id: "scelto", title: "Una scansione", fileType: "pdf", tipo: "fumetti" },
    { id: "gen", title: "Un manga", fileType: "pdf", genre: "Fumetti · Manga" },
  ];
  const giudice = pdfDiFumetti(libri);
  const tipi = tipiDi(libri);
  // e la casa sul disco e' quella del tipo: Manga/Kingdom, non Libri/Kingdom
  t.eq("un PDF sta fra i fumetti se segnato, fra i manga se della saga di un manga, fra i libri se no; l'ePub della saga resta un libro", ["scelto", "k58", "rom", "eco"].map((id) => tipi.get(id)).join(), "fumetti,manga,libri,libri");
  const kingdom = libri.filter((b) => b.saga === "Kingdom" && b.fileType !== "epub").map((b) => ({ ...b, fileTolto: true }));
  const sulDisco = controllaDisco(kingdom, [{ nome: "Kingdom v49.cbz", cartelle: ["Manga", "Kingdom"], byte: 9 }, { nome: "[ME] Kingdom [Volume] [58] @MangaEstate.pdf", cartelle: ["Manga", "Kingdom"], byte: 9 }], { tipoDi: (b) => tipoDi(b, tipiDi(kingdom)) });
  t.eq("sul disco il PDF di Kingdom sta a casa in Manga/Kingdom", `${sulDisco.aPosto.map((v) => v.libro.id).sort()} / ${sulDisco.daSpostare.map((v) => v.a.join("/"))}`, "k49,k58 / ");
  t.eq(
    "PDF di fumetti: della saga di un manga, col tipo scelto, col genere",
    libri
      .filter(giudice)
      .map((b) => b.id)
      .join(),
    "k58,scelto,gen",
  );

  // ---- dal disco ------------------------------------------------------------------
  const voce = (id, nome) => ({ libro: { ...libri.find((b) => b.id === id), fileTolto: true }, file: { nome } });
  const rap = { aPosto: [voce("k58", "[ME] Kingdom [Volume] [58] @MangaEstate.pdf"), voce("rom", "Il nome della rosa.pdf")], daSpostare: [] };
  t.eq("senza giudice nessun PDF", lavoriDalDisco(rap).cbr.length, 0);
  t.eq(
    "col giudice il PDF di Kingdom, non il romanzo",
    lavoriDalDisco(rap, { pdfDiFumetti: giudice })
      .cbr.map((v) => v.libro.id)
      .join(),
    "k58",
  );
  t.eq("si dice PDF", formatiDi(lavoriDalDisco(rap, { pdfDiFumetti: giudice }).cbr), "PDF");
  t.eq("CBR e PDF insieme sono file", formatiDi([{ file: { nome: "a.cbr" } }, { file: { nome: "b.pdf" } }]), "file");
  t.eq("la riga del lavoro dice cosa", fraseLavoro({ i: 0, totale: 7, da: "disco", cosa: "PDF" }), "🔁 PDF in CBZ sul disco: 1 di 7");
  t.eq("…e coi due insieme", fraseLavoro({ i: 0, totale: 7, da: "disco", cosa: "file" }), "🔁 In CBZ sul disco: 1 di 7");

  // il PDF diventa CBZ col suo nome, accanto, e il PDF se ne va
  const file = new Map([["[ME] Kingdom [Volume] [58] @MangaEstate.pdf", new Blob([new Uint8Array(50)])]]);
  const dir = {
    async getFileHandle(nome, { create } = {}) {
      if (!file.has(nome) && !create) throw new Error("non c'è");
      return {
        getFile: async () => file.get(nome) || new Blob([]),
        createWritable: async () => {
          const pezzi = [];
          return new WritableStream({ write: (c) => pezzi.push(c), close: () => file.set(nome, new Blob(pezzi)) });
        },
      };
    },
    async removeEntry(nome) {
      file.delete(nome);
    },
  };
  const daFare = [
    {
      ...voce("k58", "[ME] Kingdom [Volume] [58] @MangaEstate.pdf"),
      file: { nome: "[ME] Kingdom [Volume] [58] @MangaEstate.pdf", dir, handle: { getFile: async () => file.get("[ME] Kingdom [Volume] [58] @MangaEstate.pdf") } },
    },
  ];
  const e = await convertiSulDisco(daFare, { radice: dir, converti: async () => ({ cbz: new Blob([new Uint8Array(30)]), intatte: 190, disegnate: 2 }) });
  t.eq("il CBZ col nome del PDF, e il PDF via", [...file.keys()].join(), "[ME] Kingdom [Volume] [58] @MangaEstate.cbz");
  t.eq("col peso del CBZ", file.get("[ME] Kingdom [Volume] [58] @MangaEstate.cbz").size, 30);
  t.eq("la frase dice PDF e le pagine", fraseConvertitiDisco(e), "🔁 Un PDF è diventato CBZ sul disco, nella cartella della sua saga · 190 pagine com'erano, 2 ridisegnate");
};
