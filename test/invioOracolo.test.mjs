import { apriChromium } from "./aiuto.mjs";
import { readFile } from "node:fs/promises";

export default async t => {
  const browser = await apriChromium();
  try {
    const page = await browser.newPage({ viewport:{width:902,height:1503}, deviceScaleFactor:1.33, hasTouch:true, isMobile:true });
    await page.route("**/*", async r => {
      const path = new URL(r.request().url()).pathname;
      if (path === "/") return r.fulfill({ contentType:"text/html", body:"<html></html>" });
      if (!/^[/]src[/]lib[/][a-zA-Z0-9]+[.]js$/.test(path)) return r.abort();
      await r.fulfill({contentType:"text/javascript",body:await readFile("."+path)});
    });
    await page.goto("https://prova.ts.net/");
    const esito = await page.evaluate(async () => {
      const { inviaSchede, riprovaSchede, fineFonti } = await import("/src/lib/oracoloKindle.js");
      const { putFile } = await import("/src/lib/bookStore.js");
      const { scriviSchede } = await import("/src/lib/schedeCache.js");
      const { improntaDelFile } = await import("/src/lib/kosync.js");
      const doc = new DOMParser().parseFromString("<p>Primo</p><p><i>Canis Vertex</i> era qui.</p>", "text/html");
      const punto = () => doc.querySelector("i").firstChild;
      const fine = fineFonti(doc,[{testo:"Canis Vertex era qui."}],punto);
      const errata = fineFonti(doc,[{testo:"altro testo"}],punto);
      const blob = new Blob(["libro di prova"]);
      const documento = await improntaDelFile(blob);
      const libro = { id:"x", documento, percorso:"/libri/prova.pdf" };
      await putFile("x",blob);
      const salva = () => scriviSchede("x",[{chiave:"chi:Canis Vertex",dato:{nome:"Canis Vertex",answer:"Ritratto",
        tappe:[{libro,fino:"9"}],passaggi:[{libro,cfi:"3",testo:"estratto"}]}}],()=>null);
      let put = 0, archivio;
      window.fetch = async (url,opt) => {
        if (url === "/libri/book-companion/_Kindle/bookcompanion.json") return Response.json({libri:[libro]});
        if (url !== "/libri/book-companion/_Kindle/schede-"+documento+".json") throw Error(url);
        if (opt.method==="PUT") { put++; archivio=JSON.parse(opt.body); }
        return archivio ? Response.json(archivio) : new Response(null,{status:404});
      };
      const rete = window.fetch;
      window.fetch = async () => { throw Error("offline"); };
      await salva();
      const inCoda = !!localStorage.getItem("bc.oracolo.invio.x");
      window.fetch = rete;
      await riprovaSchede(()=>null);
      const recuperata = put===1 && !localStorage.getItem("bc.oracolo.invio.x");
      await salva();
      await inviaSchede("x",()=>null);
      await inviaSchede("x",()=>null);
      return { put, archivio, inCoda, recuperata, fine, errata };
    });
    t.eq("paragrafo sorgente con corsivo",esito.fine,2);
    t.eq("testo non corrispondente",esito.errata,null);
    t.eq("cache offline in coda",esito.inCoda,true);
    t.eq("ritenta automaticamente",esito.recuperata,true);
    t.eq("invii ripetuti, una scrittura",esito.put,1);
    t.eq("una sola risposta",esito.archivio.schede.length,1);
    t.eq("nessun testo sorgente",JSON.stringify(esito.archivio).includes("estratto"),false);
  } finally { await browser.close(); }
}
