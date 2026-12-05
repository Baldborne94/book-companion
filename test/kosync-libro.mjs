// IL LIBRO DIFFICILE DELLE PROVE DI KOREADER (`test/kosync-xpointer.test.mjs`):
// un ePub fatto apposta con quel che rende difficile l'xpointer di crengine
// (blocchi e testo mescolati, spazi fra elementi in riga, tabelle con e
// senza tbody, entita' e spazi multipli, un capitolo fuori linea, la
// copertina in svg, un'immagine primo figlio). `kosync-crengine.tsv` sono le
// posizioni che KOReader vero ha dato su questo libro: una per parola,
// l'xpointer e la parola (`ks/parole.lua`), piu' gli inizi di pagina.
// Chi cambia il libro rifa' anche quelle, con KOReader.
import JSZip from "jszip";

const cap = (titolo, corpo) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="it">
<head><title>${titolo}</title><link rel="stylesheet" href="../css/s.css"/></head>
<body>
${corpo}
</body>
</html>`;
const lungo = (n, s) => Array.from({ length: n }, (_, i) => `Frase ${s} numero ${i + 1}, con parole abbastanza lunghe da riempire la riga.`).join(" ");
export const capitoli = [
  ["cop", "Copertina", `<div class="cop"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="100%" height="100%" viewBox="0 0 10 10" preserveAspectRatio="xMidYMid meet"><image width="10" height="10" xlink:href="../img/x.png"/></svg></div>`],
  ["c1", "Uno", `<section epub:type="chapter" id="uno">
  <header><h2>Capitolo <span class="n">uno</span></h2><p class="sub">Il <em>sottotitolo</em></p></header>
  <p>${lungo(20, "A")}</p>
  <p>Testo con <em>corsivo</em> e <strong>grassetto <em>annidato</em></strong> in mezzo, poi ${lungo(15, "B")}</p>
  <div class="blocco">Testo diretto nel div ${lungo(10, "C")}<p>Un paragrafo dentro il div misto ${lungo(10, "D")}</p>Ancora testo diretto dopo ${lungo(10, "E")}</div>
  <blockquote><p>Citazione ${lungo(12, "F")}</p><p>Seconda citazione ${lungo(12, "G")}</p></blockquote>
  <p>Righe<br/>spezzate<br/>${lungo(12, "H")}</p>
  <ul><li>Voce uno ${lungo(5, "I")}</li><li>Voce <b>due</b> ${lungo(5, "J")}</li></ul>
  <table><tr><td>Cella ${lungo(4, "K")}</td><td>Altra ${lungo(4, "L")}</td></tr></table>
  <p><em>uno</em> <em>due</em> tre ${lungo(3, "U")}</p>
  <p><span>a</span><span> b</span>  <i>c</i>
     d ${lungo(3, "V")}</p>
  <table><tbody><tr><td>Corpo ${lungo(3, "W")}</td></tr></tbody></table>
  <p>Prima<img src="x.png" alt="x"/>dopo l'immagine ${lungo(3, "X")}</p>
  <p id="q1">
  <em>lead</em> coda uno</p>
  <p id="q2"><em>a</em>
 <em>b</em> coda due</p>
  <div id="q3">
<p>x</p>
 testo tre</div>
  <div id="q4">testo <p>y</p> <span>s</span> fine quattro</div>
  <div id="q5"><span>in</span> <p>z</p> dopo cinque</div>
  <p id="q6"><span>   </span>sei</p>
  <p>   Spazi    multipli   e &#160; non separabili &amp; entità ${lungo(10, "M")}</p>
</section>`],
  ["c2", "Due", `<div class="cap"><h1 class="t">Due</h1>
<div><div><p class="x">Profondo ${lungo(25, "N")}</p></div></div>
<p>${lungo(30, "O")}</p><p>${lungo(30, "P")}</p>
</div>`],
  ["nota", "Nota", `<aside epub:type="footnote"><p>Nota fuori linea ${lungo(3, "Q")}</p></aside>`],
  ["c3", "Tre", `Testo direttamente nel body ${lungo(10, "R")}<p>${lungo(40, "S")}</p><p><a href="c1.xhtml#uno">rimando</a> ${lungo(20, "T")}</p><p><span><img src="../img/x.png" alt=""/> </span></p><p>Dopo la figura ${lungo(2, "Y")}</p>`],
];

// i capitoli nell'ordine della spina, come li legge crengine
export const spina = () => capitoli.map(([, t, corpo]) => cap(t, corpo));

// il file intero, per darlo a KOReader
export async function epub() {
  const z = new JSZip();
  z.file("mimetype", "application/epub+zip", { compression: "STORE" });
  z.file("META-INF/container.xml", `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  for (const [id, t, corpo] of capitoli) z.file(`OEBPS/testo/${id}.xhtml`, cap(t, corpo));
  z.file("OEBPS/css/s.css", "p{margin:0;text-indent:1em}");
  z.file("OEBPS/img/x.png", Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0)));
  z.file("OEBPS/content.opf", `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">prova-xp</dc:identifier><dc:title>Prova</dc:title><dc:language>it</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata>
<manifest>${capitoli.map(([id]) => `<item id="${id}" href="testo/${id}.xhtml" media-type="application/xhtml+xml"/>`).join("")}<item id="css" href="css/s.css" media-type="text/css"/><item id="png" href="img/x.png" media-type="image/png"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest>
<spine>${capitoli.map(([id]) => `<itemref idref="${id}"${id === "nota" ? ' linear="no"' : ""}/>`).join("")}</spine></package>`);
  z.file("OEBPS/nav.xhtml", `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>n</title></head><body><nav epub:type="toc"><ol><li><a href="testo/c1.xhtml">Uno</a></li><li><a href="testo/c2.xhtml">Due</a></li><li><a href="testo/c3.xhtml">Tre</a></li></ol></nav></body></html>`);
  return z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
