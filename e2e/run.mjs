// LE PROVE SULL'APP INTERA (chiesto dal lettore: «le prove nella CI»). I test
// di `test/` provano le decisioni una per una; qui si prova l'app costruita,
// in un browser vero, sulle strade dove un difetto e' gia' passato sotto i
// test di tutti i giorni: la saga scritta sul PC che non arrivava sul tablet
// (tre giri di fila, ognuno verde in `test/`), un libro che non si apre,
// l'Ingresso che perde un volume. Erano copioni fatti a mano e buttati via
// dopo ogni cura; qui restano, e la CI li rifa' a ogni PR.
//
//   npm run e2e   → costruisce l'app puntata sul Supabase finto, la serve,
//                   e fa girare le scene. Esce diverso da zero se una cade.
//
// Senza Playwright o senza un browser le scene si dichiarano SALTATE, come
// `test/tema.test.mjs`; nella CI (`CI=true`) saltare e' un fallimento.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { build, preview } from "vite";
import { avviaNas } from "./nasFinto.mjs";
import { avviaNavidrome } from "./navidromeFinto.mjs";
import { avviaSupabase, sessioneFinta } from "./supabaseFinto.mjs";
import { fumetto, fumettoGrosso, fumettoLungo, epub, epubACapitoli, epubConContorno, epubConPagine, pdf, pdfConFigura, wav, FRASE, mondoDisco, png, pngRighe, pngFasce, pngTrasparente } from "./libri.mjs";
import { rar4 } from "../test/rar-finto.mjs";
import { apriArchivio } from "../src/lib/fumetto.js";
import { epub as libroDelKindle } from "../test/kosync-libro.mjs";
import catalogoMonster from "../test/monster-catalogo.mjs";
import { perAutore as jojoPerAutore, giapponese1 as jojoGiapponese } from "../test/jojo-catalogo.mjs";
import { lexicanumFinto, fandomFinto } from "./lexicanumFinto.mjs";
import { DIZIONARI } from "../src/lib/fonteDizionari.js";

// le richieste del service worker passano dalle rotte del contesto solo
// cosi' (Chromium): servono alla scena della melodia che suona mentre scende
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";

const PORTA_DB = 4599;
const PORTA_APP = 4190;
const PORTA_NAS = 4610;
const PORTA_NAVIDROME = 4620;
// la raccolta «Notti» di BaldMusic: tre brani lunghi `sec` secondi
const notti = (sec) => ({
  playlist: [{ id: "p1", name: "Notti", comment: "Raccolta della cartella «Notti» · BaldMusic", songCount: 3 }],
  brani: { p1: ["Pioggia", "Camino", "Arpa"].map((title, i) => ({ id: `s${i + 1}`, title, duration: sec })) },
  audio: wav(sec),
});
// BaldMusic collegato dalla sala della musica, come la prima volta
async function collegaBaldMusic(p) {
  await p.goto(`${URL_APP}?apri=musica`);
  await p.getByRole("button", { name: "Collega Navidrome" }).click();
  await p.getByRole("textbox", { name: "Indirizzo di Navidrome" }).fill(`http://localhost:${PORTA_NAVIDROME}`);
  await p.getByRole("textbox", { name: "Utente di Navidrome" }).fill("lettore");
  await p.getByLabel("Password di Navidrome").fill("segreta");
  await p.getByRole("button", { name: "Collega", exact: true }).click();
  await p.getByRole("button", { name: "Suona Notti" }).waitFor({ timeout: 8000 });
}
const URL_APP = `http://localhost:${PORTA_APP}/`;
const aspetta = (ms) => new Promise((r) => setTimeout(r, ms));

// finche' `vero()` non risponde, al massimo `ms`: ogni attesa ha un tetto
async function finche(vero, ms, perche) {
  const fine = Date.now() + ms;
  let ultimo;
  while (Date.now() < fine) {
    try {
      ultimo = await vero();
      if (ultimo) return ultimo;
    } catch {
      /* la pagina puo' essere a meta' di un caricamento */
    }
    await aspetta(250);
  }
  throw new Error(`${perche} (dopo ${ms / 1000} s)`);
}

async function lanciaBrowser(args = []) {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    return { saltato: "manca playwright — `npm i -D --no-save playwright && npx playwright install chromium`" };
  }
  const casa = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const strade = [
    process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : null,
    {},
    casa && existsSync(`${casa}/chromium`) ? { executablePath: `${casa}/chromium` } : null,
    { channel: "chrome" },
  ].filter(Boolean);
  let ultimo = "";
  for (const opzioni of strade) {
    try {
      return { browser: await chromium.launch({ ...opzioni, args }) };
    } catch (e) {
      ultimo = String(e.message).split("\n")[0];
    }
  }
  return { saltato: `il browser non parte (${ultimo})` };
}

// un dispositivo: un contesto suo (il suo localStorage, il suo IndexedDB), a
// misura del tablet del lettore, coi guasti della pagina raccolti
// LA RETE ESTERNA E' CHIUSA: le scene non devono dipendere da Open Library
// o da Google (la prima volta in CI il catalogo vero ha dato a «Racconti» la
// saga di Moravia, e la scena cadeva per una ragione che qui non c'era). Chi
// vuole il catalogo se lo porta: `catalogo(url)` risponde al posto suo.
// I DIZIONARI OFFLINE invece sono file del repository (`dizionario/`), che
// GitHub serve dal ramo `main` (`lib/fonteDizionari.js`): qui li serve la
// cartella, con lo stesso CORS e lo stesso tipo di GitHub.
const dalRepository = (route, url) => {
  const file = new URL(`../dizionario/${url.slice(DIZIONARI.length + 1)}`, import.meta.url);
  const cors = { "access-control-allow-origin": "*" };
  if (!existsSync(file)) return route.fulfill({ status: 404, headers: cors, body: "" });
  return route.fulfill({ body: readFileSync(file), contentType: url.endsWith(".gz") ? "application/octet-stream" : "text/plain; charset=utf-8", headers: cors });
};
async function dispositivo(browser, { sessione = false, prima = null, catalogo = null, oracolo = null, misura = null, lexicanum = null, fandom = null, wikidata = null, copertine = null, hardcover = null } = {}) {
  const ctx = await browser.newContext(misura || { viewport: { width: 1280, height: 800 } });
  await ctx.route(
    (url) => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname),
    async (route) => {
      const url = route.request().url();
      if (url.startsWith(`${DIZIONARI}/`)) return dalRepository(route, url);
      if (oracolo && /api\.anthropic\.com/.test(url)) return route.fulfill({ json: await oracolo(JSON.parse(route.request().postData() || "{}")) });
      if (lexicanum && /wh40k\.lexicanum\.com/.test(url)) return lexicanum(route);
      if (fandom && /warhammer40k\.fandom\.com|static\.wikia\.nocookie\.net/.test(url)) return fandom(route);
      // le immagini di Hardcover: senza intestazioni CORS, come le vere
      if (hardcover && /assets\.hardcover\.app/.test(url)) return route.fulfill({ body: pngRighe(300, 450, 4, [40, 120, 200], [10, 10, 30]), contentType: "image/png" });
      if (hardcover && /api\.hardcover\.app/.test(url)) {
        const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "POST, OPTIONS" };
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors, body: "" });
        return route.fulfill({ json: await hardcover(JSON.parse(route.request().postData() || "{}"), route.request().headers().authorization || ""), headers: cors });
      }
      if (wikidata && /www\.wikidata\.org\/w\/api\.php/.test(url)) return route.fulfill({ json: await wikidata(new URL(url).searchParams), headers: { "access-control-allow-origin": "*" } });
      if (copertine && /covers\.openlibrary\.org/.test(url)) {
        const body = await copertine(url);
        return body ? route.fulfill({ body, contentType: "image/png", headers: { "access-control-allow-origin": "*" } }) : route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" });
      }
      if (catalogo && /openlibrary\.org/.test(url)) {
        const json = await catalogo(url);
        if (json) return route.fulfill({ json });
      }
      return route.abort();
    }
  );
  if (sessione) await ctx.addInitScript(sessioneFinta);
  if (prima) await ctx.addInitScript(prima);
  const p = await ctx.newPage();
  const guasti = [];
  p.on("pageerror", (e) => guasti.push(e.message));
  return { ctx, p, guasti };
}

// i caratteri dell'app arrivano dopo la pagina: una misura presa prima vede Georgia
const caratteriPronti = (p) => p.evaluate(() => document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))));
const libriDi = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("bc_books") || "[]"));
const testoAvviso = (p, re) =>
  p.evaluate((src) => {
    const r = new RegExp(src);
    return [...document.querySelectorAll("div,span,p")].map((e) => (e.childElementCount === 0 ? e.textContent : "")).find((t) => r.test(t || "")) || "";
  }, re.source);

async function importa(p, nome, buffer, mimeType) {
  await p.goto(`${URL_APP}?apri=libreria`);
  await p.setInputFiles('input[accept^=".epub"]', { name: nome, mimeType, buffer });
  const titolo = nome.replace(/\.[^.]+$/, "");
  await finche(async () => (await libriDi(p)).some((b) => b.title === titolo), 20000, `«${titolo}» non entra in biblioteca`);
}

// SELEZIONA UNA PAROLA NEL LIBRO e apre la scheda del dizionario. La pagina
// si rimonta dopo la prima misura (l'avanzo di riga) e una selezione fatta
// prima si perde: si riseleziona finche' il menu della selezione c'e'.
async function definisci(p, parola, evidenzia=false) {
  const tasto = () => p.getByRole("button", { name: /Definisci|Significato/ });
  await finche(
    async () => {
      for (const f of p.frames()) {
        const fatto = await f
          .evaluate((w) => {
            const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            for (let n = it.nextNode(); n; n = it.nextNode()) {
              const i = n.nodeValue.indexOf(w);
              if (i < 0) continue;
              const r = document.createRange();
              r.setStart(n, i);
              r.setEnd(n, i + w.length);
              document.getSelection().removeAllRanges();
              document.getSelection().addRange(r);
              return true;
            }
            return false;
          }, parola)
          .catch(() => false);
        if (!fatto) continue;
        for (let i = 0; i < 8; i++) {
          if (await tasto().count()) return true;
          await aspetta(250);
        }
      }
      return false;
    },
    25000,
    `«${parola}» non si lascia selezionare, o il menu non compare`
  );
  if(evidenzia)await p.getByRole("button",{name:/Evidenzia in/}).first().click({timeout:4000});
  else await tasto().first().click();
}

// il tablet del lettore (CLAUDE.md): Chrome Android, 902×1503 a densita' 1,33, col dito
const TABLET = {
  viewport: { width: 902, height: 1503 },
  deviceScaleFactor: 1.33,
  hasTouch: true,
  isMobile: true,
  userAgent: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36",
};

const SCENE = [
  {
    nome:"Carta V7.6 attraversa i capitoli senza carta vuota",
    async fai(){
      const {browser}=await lanciaBrowser(["--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]);
      if(!browser)throw Error("Chromium non disponibile");
      try{
        const misura={...TABLET,viewport:{width:1503,height:902},screen:{width:1503,height:902}};
        const {p,guasti}=await dispositivo(browser,{misura,prima:()=>localStorage.setItem("bc_reader",
          JSON.stringify({svolta:"carta",spread:"auto",cartaVersione:"7.6",theme:"night",brightness:.4,warmth:.45}))});
        await importa(p,"Otto capitoli.epub",await epubACapitoli({paragrafi:4}),"application/epub+zip");
        await p.getByText("Otto capitoli").first().tap();
        await p.getByRole("button",{name:/Apri il libro|Comincia/}).first().tap();
        const capitolo=n=>p.frameLocator(".epub-container iframe").first().getByText("Capitolo "+n,{exact:true}).waitFor({timeout:8000});
        await capitolo(1);
        await aspetta(2300);
        const tela=p.locator('canvas[data-carta="v76"]');
        const ponte=p.locator('canvas[data-carta-ponte]');
        const c=await p.context().newCDPSession(p);
        const dito=(type,x)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y:540}]:[]});
        await p.evaluate(()=>{
          window.ponti=[];
          new MutationObserver(records=>{
            for(const r of records)for(const el of r.addedNodes){
              if(!el.matches?.("canvas[data-carta-ponte]"))continue;
              const g=el.getContext("2d");
              const dati=g.getImageData(0,0,el.width,el.height).data;
              let inchiostro=0;
              for(let i=0;i<dati.length;i+=16)if(dati[i]>100)inchiostro++;
              window.ponti.push(inchiostro);
            }
          }).observe(document.body,{childList:true,subtree:true});
        });
        await p.mouse.click(1495,430);
        await tela.waitFor({state:"visible",timeout:5000});
        await capitolo(2);
        await ponte.waitFor({state:"detached",timeout:6000});
        await aspetta(850);
        await dito("touchStart",110);
        await dito("touchMove",420);
        await tela.waitFor({state:"visible",timeout:5000});
        await dito("touchCancel");
        await tela.waitFor({state:"hidden",timeout:3000});
        await capitolo(2);
        await dito("touchStart",110);
        await dito("touchMove",520);
        await dito("touchMove",1210);
        await dito("touchEnd");
        await capitolo(1);
        await ponte.waitFor({state:"detached",timeout:6000});
        const ponti=await p.evaluate(()=>window.ponti);
        if(ponti.length!==2 || ponti.some(n=>n<100))throw Error("Copertura senza testo "+ponti);
        return {guasti,nota:"Pixel di testo campionati "+ponti.join(", ")};
      }finally{await browser.close()}
    }
  },
  {
    nome: "Carta realistica EPUB sul tablet, trascinamento, annullamento e clic",
    async fai() {
      const { browser } = await lanciaBrowser(["--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]);
      if(!browser) throw Error("Chrome non disponibile");
      try {
        const misura = { ...TABLET, viewport:{ width:1503,height:902 }, screen:{ width:1503,height:902 } };
        const { p,guasti }=await dispositivo(browser,{ misura });
        await importa(p,"La nebbia.epub",await epub({quanti:80,
          paragrafo:'<span style="display:block;font-family:monospace;width:19.5ch;hyphens:manual">Una pagina con let&#173;tere leggibili e giu&#173;stificate</span>Il foglio continua con una riga di testo a larghezza naturale.'
        }),"application/epub+zip");
        await p.getByText("La nebbia").first().tap();
        await p.getByRole("button",{name:/Apri il libro|Comincia/}).first().tap();
        await p.locator(".epub-container iframe").first().waitFor();
        await aspetta(2300);
        await p.touchscreen.tap(755,430);
        const comando=name=>p.getByRole("button",{name,exact:true});
        await comando("Altro").tap({timeout:5000});
        await comando("Personalizza barra").tap();
        await comando("Sposta su Indice").tap();
        await p.getByRole("checkbox",{name:"Dove eravamo"}).check();
        const pref=await p.evaluate(()=>JSON.parse(localStorage.bc_menu_epub_2));
        if(pref.ids.join()!=="toc,search,mark,settings,recap")throw Error("Ordine della barra non salvato");
        await comando("Inferiore").tap();
        await comando("Sposta su Musica").tap();
        await comando("Opzioni").tap();
        await p.getByRole("checkbox",{name:"Segnalibro nell’angolo"}).check();
        await p.getByRole("checkbox",{name:"Modalità minimalista"}).check();
        await comando("Chiudi Personalizza barra").tap();
        if(await comando("Indice").isVisible())throw Error("La modalità minimalista mostra le scorciatoie");
        await comando("Nascondi le barre").tap();
        const angolo=comando("Segnalibro nell’angolo");
        await angolo.tap();
        if(await angolo.getAttribute("aria-pressed")!=="true")throw Error("Angolo non salvato");
        await angolo.tap();
        await comando("Rimuovi segnalibro").tap();
        await comando("Mostra le barre").tap();
        await comando("Altro").tap();
        await comando("Personalizza barra").tap();
        await comando("Opzioni").tap();
        await p.getByRole("checkbox",{name:"Modalità minimalista"}).uncheck();
        await comando("Chiudi Personalizza barra").tap();
        if((await p.locator(".rm-bassa .rm-azioni button").nth(1).getAttribute("aria-label"))!=="Musica")throw Error("Barra inferiore fuori ordine");
        await comando("Giorno").tap();
        await comando("Notte").tap();
        await comando("Altro").tap();
        await comando("Personalizza barra").tap();
        await comando("Ripristina barra").tap();
        await p.touchscreen.tap(200,120);
        const rapido=comando("Segnalibro");
        await rapido.tap();
        if(await rapido.getAttribute("aria-pressed")!=="true")throw Error("Segnalibro rapido non attivo");
        await rapido.click({delay:620});
        await comando("Pagina già salvata").waitFor({timeout:4000});
        await aspetta(600);
        if(await p.locator(".epub-container").evaluate(el=>el.scrollLeft))throw Error("La pressione lunga volta pagina");
        await p.touchscreen.tap(200,120);
        await rapido.tap();
        await comando("Rimuovi segnalibro").tap();
        if(await rapido.getAttribute("aria-pressed")!=="false")throw Error("Segnalibro non rimosso");
        await p.getByRole("button",{name:"Lettura",exact:true}).tap({timeout:5000});
        const aa=p.getByRole("dialog",{name:"Preferenze di lettura"});
        await aa.getByText("+ Nuovo").tap();
        await aa.getByLabel("Nome profilo").fill("Per la sera");
        await aa.getByText("Salva",{exact:true}).tap();
        await aspetta(1200);
        await aa.getByLabel("Aumenta Dimensione testo").tap();
        await aa.getByRole("button",{name:"Carta",exact:true}).tap();
        const personale=await aa.getByLabel("Profilo",{exact:true}).inputValue();
        const valori=()=>p.evaluate(id=>JSON.parse(localStorage["bc_lettura_"+id]),personale);
        if((await valori()).fontSize!==110 || (await valori()).theme!=="paper")throw Error("profilo personale");
        await aa.getByText("Strumenti",{exact:true}).tap();
        await aa.getByText("Gestione del profilo").tap();
        await aa.getByText("Ripristina profilo").tap();
        await aa.getByText("Conferma ripristino").tap();
        await aspetta(1100);
        if((await valori()).fontSize!==100 || (await valori()).theme!=="night")throw Error("ripristino profilo");
        await aa.getByLabel("Profilo",{exact:true}).selectOption("romanzo");
        await aspetta(1100);
        await p.getByRole("navigation",{name:"Sezioni di lettura"}).getByText("Voltata").tap();
        await p.getByRole("button",{name:"Carta realistica"}).tap({timeout:5000});
        await p.getByLabel("Consistenza della carta").selectOption("0.82");
        await p.getByLabel("Fruscio della carta").check();
        await p.getByLabel("Volume della carta").fill("20");
        const scelte=await p.evaluate(()=>JSON.parse(localStorage.bc_reader));
        if(scelte.cartaTipo!=="0.82" || !scelte.cartaSuono || scelte.cartaVolume!==20)throw Error("preferenze carta perse");
        await p.keyboard.press("Escape");
        const tela=p.locator('canvas[data-carta="v6"]');
        const x=()=>p.locator(".epub-container").evaluate(el=>el.scrollLeft);
        await aspetta(900);
        const c=await p.context().newCDPSession(p);
        const dito=(type,x)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y:540}]:[]});
        await definisci(p,"saliva",true);
        await p.locator('[ref="bc-hl"]').first().waitFor({state:"attached",timeout:3500});
        await aspetta(400);
        const libro=p.frames().at(-1);
        await libro.evaluate(()=>{
          window.righe=[];
          const proto=CanvasRenderingContext2D.prototype, originale=proto.fillText;
          proto.fillText=function(t,x,y,...args){
            window.righe.push([t,y]);
            return originale.call(this,t,x,y,...args);
          };
        });
        await dito("touchStart",1360);
        await dito("touchMove",1160);
        await dito("touchMove",850);
        await tela.waitFor({state:"visible",timeout:3500});
        const righe=await libro.evaluate(()=>window.righe);
        const quota=t=>righe.find(([testo])=>testo===t)?.[1];
        if(!(quota("let-")===quota("pagina") && quota("tere")===quota("leggibili") && quota("tere")>quota("let-")))
          throw Error("sillabe fuori riga "+JSON.stringify(righe.slice(0,22)));
        await dito("touchCancel");
        await aspetta(850);
        if(await x()!==0)throw Error("posizione cambiata dopo annullamento");
        await dito("touchStart",1360);
        await dito("touchMove",1040);
        await dito("touchMove",540);
        await dito("touchEnd");
        await finche(async()=>await x()>1000,4000,"non avanza col dito");
        await aspetta(500);
        await p.mouse.click(6,460);
        await tela.waitFor({state:"visible",timeout:3500});
        await finche(async()=>await x()===0,4000,"non torna indietro al clic");
        if(!await p.locator('[ref="bc-hl"]').count())throw Error("evidenziazione persa");

        // Confronto nello stesso EPUB senza ricaricarlo o perdere la posizione.
        async function versione(prima,dopo){
          await aspetta(600);
          const opzioni=p.getByRole("button",{name:"Lettura",exact:true});
          if(!await opzioni.isVisible())await p.touchscreen.tap(755,430);
          await opzioni.tap({timeout:5000});
          const menu=p.getByLabel("Versione della carta");
          if(await menu.inputValue()!==prima)throw Error("versione carta non conservata");
          await p.getByRole("navigation",{name:"Sezioni di lettura"}).getByText("Voltata").tap();
          if(prima==="7.2"){
            await p.getByText(/Clic · .* fps/).waitFor({timeout:3000});
            await p.getByText(/Dito · .* fps/).waitFor({timeout:3000});
          }
          await menu.selectOption(dopo);
          if(dopo==="7.2")await p.getByLabel("Diagnostica prestazioni").check();
          await p.keyboard.press("Escape");
          await aspetta(700);
          const s=await p.evaluate(()=>JSON.parse(localStorage.bc_reader));
          if(s.cartaVersione!==dopo || s.cartaTipo!=="0.82" || s.cartaVolume!==20 || !s.cartaSuono)
            throw Error("confronto carta non salvato");
        }
        await versione("6.2","7");
        const sette=p.locator('canvas[data-carta="v7"]');
        await libro.evaluate(()=>{window.righe=[]});
        await dito("touchStart",1360);
        await dito("touchMove",1160);
        await dito("touchMove",680);
        await sette.waitFor({state:"visible",timeout:3500});
        const disegno=await sette.evaluate(el=>{
          const gl=el.getContext("webgl2");
          return [gl.getError(),Number(getComputedStyle(el).zIndex)];
        });
        if(disegno[0] || disegno[1]<=4)throw Error("disegno V7 non valido "+disegno);
        if(!await libro.evaluate(()=>window.righe.some(([t])=>t==="tere")))throw Error("sillaba V7 mancante");
        await dito("touchCancel");
        await sette.waitFor({state:"hidden",timeout:1500});
        if(await x()!==0)throw Error("annullamento V7 ha mosso il libro");
        await dito("touchStart",1360);
        await dito("touchMove",1100);
        await dito("touchMove",460);
        await dito("touchEnd");
        await finche(async()=>await x()>1000,4000,"V7 non avanza col dito");
        await sette.waitFor({state:"hidden",timeout:2000});
        for(const lato of [6,1495,6]){
          await aspetta(350);
          await p.mouse.click(lato,460);
          await sette.waitFor({state:"visible",timeout:3500});
          await sette.waitFor({state:"hidden",timeout:3500});
          if(lato===6 ? await x()!==0 : await x()<1000)throw Error("clic V7 non riuscito");
        }
        await p.evaluate(()=>{
          window.lavoroCarta={drawElements:0,bufferSubData:0,generateMipmap:0,texImage2D:0,texSubImage2D:0};
          const proto=WebGL2RenderingContext.prototype;
          for(const k of Object.keys(window.lavoroCarta)){
            const originale=proto[k];
            proto[k]=function(...args){
              if(["v71","v75"].includes(this.canvas.dataset?.carta))window.lavoroCarta[k]++;
              return originale.apply(this,args);
            };
          }
        });
        await versione("7","7.1");
        const fluida=p.locator('canvas[data-carta="v71"]');
        await aspetta(600);
        await dito("touchStart",1360);
        await dito("touchMove",1080);
        await dito("touchMove",700);
        await fluida.waitFor({state:"visible",timeout:3500});
        if(await fluida.evaluate(el=>el.getContext("webgl2").getError()))throw Error("WebGL V7.1");
        await dito("touchCancel");
        await fluida.waitFor({state:"hidden",timeout:1500});
        if(await x()!==0)throw Error("annullamento V7.1");
        await dito("touchStart",1360);
        await dito("touchMove",1020);
        await dito("touchMove",460);
        await dito("touchEnd");
        await finche(async()=>await x()>1000,4000,"V7.1 dito");
        await fluida.waitFor({state:"hidden",timeout:2000});
        await aspetta(750);
        await p.mouse.click(6,460);
        await fluida.waitFor({state:"visible",timeout:3500});
        await finche(async()=>await x()===0,4000,"V7.1 clic");
        const lavoro=await p.evaluate(()=>window.lavoroCarta);
        if(!lavoro.drawElements || lavoro.bufferSubData || lavoro.generateMipmap!==lavoro.texImage2D)
          throw Error("lavoro per frame V7.1 "+JSON.stringify(lavoro));
        await versione("7.1","7.2");
        const stabile=p.locator('canvas[data-carta="v72"]');
        await dito("touchStart",1360);
        await dito("touchMove",1080);
        await dito("touchMove",460);
        await dito("touchEnd");
        await finche(async()=>await x()>1000,5000,"V7.2 dito");
        await stabile.waitFor({state:"hidden",timeout:2000});
        await aspetta(600);
        await p.mouse.click(6,460);
        await stabile.waitFor({state:"visible",timeout:3500});
        await finche(async()=>await x()===0,5000,"V7.2 clic");
        await versione("7.2","7.3");
        const uniforme=p.locator('canvas[data-carta="v73"]');
        await dito("touchStart",1360);
        await dito("touchMove",1080);
        await dito("touchMove",620);
        await uniforme.waitFor({state:"visible",timeout:3500});
        if(await uniforme.evaluate(el=>el.getContext("webgl2").getError()))throw Error("WebGL V7.3");
        await dito("touchCancel");
        await uniforme.waitFor({state:"hidden",timeout:1500});
        await p.mouse.click(1495,460);
        await finche(async()=>await x()>1000,5000,"V7.3 avanti");
        await aspetta(500);
        await p.mouse.click(6,460);
        await finche(async()=>await x()===0,5000,"V7.3 indietro");
        await versione("7.3","7.4");
        const morbida=p.locator('canvas[data-carta="v74"]');
        await dito("touchStart",1360);
        await dito("touchMove",1080);
        await dito("touchMove",460);
        await morbida.waitFor({state:"visible",timeout:3500});
        const luce=await morbida.evaluate(el=>{
          const gl=el.getContext("webgl2"), prog=gl.getParameter(gl.CURRENT_PROGRAM);
          return gl.getUniform(prog,gl.getUniformLocation(prog,"luceCarta"))?.[0];
        });
        if(!(luce>0 && luce<1))throw Error("V7.4 luce notturna assente");
        await dito("touchEnd");
        await finche(async()=>await x()>1000,5000,"V7.4 dito");
        await morbida.waitFor({state:"hidden",timeout:2500});
        await aspetta(600);
        await p.mouse.click(6,460);
        await morbida.waitFor({state:"visible",timeout:3500});
        await finche(async()=>await x()===0,5000,"V7.4 clic");
        await versione("7.4","7.5");
        const progressiva=p.locator('canvas[data-carta="v75"]');
        await dito("touchStart",1360);
        await dito("touchMove",1080);
        await dito("touchMove",460);
        await progressiva.waitFor({state:"visible",timeout:3500});
        const attiva=await progressiva.evaluate(el=>{
          const gl=el.getContext("webgl2"), prog=gl.getParameter(gl.CURRENT_PROGRAM);
          return gl.getUniform(prog,gl.getUniformLocation(prog,"progressiva")) && !gl.getError();
        });
        if(!attiva)throw Error("V7.5 piega progressiva assente");
        await dito("touchEnd");
        await finche(async()=>await x()>1000,5000,"V7.5 dito");
        await progressiva.waitFor({state:"hidden",timeout:2500});
        await aspetta(600);
        await p.mouse.click(6,460);
        await progressiva.waitFor({state:"visible",timeout:3500});
        await finche(async()=>await x()===0,5000,"V7.5 clic");
        const dopo=await p.evaluate(()=>window.lavoroCarta);
        if(dopo.drawElements<=lavoro.drawElements || dopo.bufferSubData || dopo.generateMipmap!==dopo.texImage2D+dopo.texSubImage2D)
          throw Error("lavoro per frame V7.5 "+JSON.stringify(dopo));
        await progressiva.waitFor({state:"hidden",timeout:2500});
        await aspetta(500);
        await dito("touchStart",1360);
        await dito("touchMove",1070);
        await progressiva.waitFor({state:"visible",timeout:3500});
        await dito("touchCancel");
        await progressiva.waitFor({state:"hidden",timeout:2500});
        if(await x()!==0)throw Error("V7.5 posizione cambiata dopo annullamento");
        await versione("7.5","7.6");
        await versione("7.6","7.5");
        await versione("7.5","6.2");
        if(await x()!==0 || !await p.locator('[ref="bc-hl"]').count())throw Error("ritorno alla V6.2");
        await p.mouse.click(1495,460);
        await tela.waitFor({state:"visible",timeout:3500});
        await finche(async()=>await x()>1000,4000,"V6.2 non disponibile dopo la V7");
        return {guasti};
      } finally {await browser.close()}
    },
  },
  {
    nome: "telecomando sul tablet, profilo scorrimento EPUB, PDF e fumetto",
    async fai({ browser }) {
      const guasti = [];
      async function apri(nome, buffer, tipo) {
        const d = await dispositivo(browser, { misura: TABLET });
        guasti.push(d.guasti);
        const { p } = d;
        await importa(p, nome, buffer, tipo);
        await p.getByText(nome.split(".")[0], { exact: true }).first().tap();
        await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
        return p;
      }
      const p = await apri("La nebbia.epub", await epub({ quanti: 240 }), "application/epub+zip");
      await p.locator(".epub-container iframe").first().waitFor();
      await aspetta(2000);
      await p.touchscreen.tap(450,750);
      await p.getByRole("button",{name:"Lettura",exact:true}).tap({ timeout:5000 });
      await p.getByLabel("Profilo", {exact:true}).selectOption("scorrimento", { timeout:5000 });
      await aspetta(1400);
      await p.keyboard.press("Escape");
      const y = () => p.locator(".epub-container").evaluate(el=>el.scrollTop);
      const prima = await y();
      await p.touchscreen.tap(890,750);
      await finche(async()=>await y() > prima + 200, 4000, "il bordo destro non scorre il testo");
      await aspetta(900);
      await p.mouse.click(10,750);
      await finche(async()=>await y() < prima + 100,4000,"il clic sinistro non risale");
      const doc = await apri("Prova dei tempi.pdf", pdf(), "application/pdf");
      await finche(() => testoAvviso(doc, /Pagina 1 della prova/), 20000, "PDF non pronto");
      await doc.touchscreen.tap(890,750);
      await finche(() => testoAvviso(doc, /Pagina 2 della prova/), 8000, "PDF non avanza di una pagina");
      const touch = await doc.context().newCDPSession(doc);
      for (const x of [180,280,400,550,720]) {
        await touch.send("Input.dispatchTouchEvent",{type:x === 180 ? "touchStart" : "touchMove", touchPoints:[{x,y:750}]});
      }
      await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await finche(() => testoAvviso(doc, /Pagina 1 della prova/), 8000, "il trascinamento non torna alla prima pagina");
      const c = await apri("Tavole.cbz", await fumetto(), "application/zip");
      const tavola = n => c.locator('img[alt="pagina 0'+n+'.png"]:not([data-dopo]):not([data-via])').first().waitFor({timeout:8000});
      await tavola(1);
      await c.touchscreen.tap(890,750);
      await aspetta(750);
      await tavola(2);
      await c.mouse.click(10,750);
      await tavola(1);
      return {guasti:guasti.flat()};
    },
  },
  {
    nome: "storico e diario: ritorno al PDF, aspetto persistente e mesi Kindle",
    async fai({ browser }) {
      const { p, guasti } = await dispositivo(browser, { misura: TABLET });
      await importa(p, "Carte.pdf", pdf(3), "application/pdf");
      const id = (await libriDi(p)).find(b => b.title === "Carte").id;
      await p.evaluate(id => {
        localStorage["bc_cfi_" + id] = "3";
        localStorage["bc_scambi_" + id] = JSON.stringify([{ ora: Date.now(), progresso:"2", percentuale:0.67, direzione:"Kindle → app" }]);
        const d = new Date();
        const g = [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
        localStorage.bc_tempo = JSON.stringify({ "kindle:k":{[g]:1200}, tablet:{[g]:600} });
      },id);
      await p.goto(URL_APP+"?apri=libreria");
      const click = testo => p.getByText(testo,{exact:true}).first().click({timeout:8000});
      await click("Aspetto della libreria");
      await p.getByLabel("Dimensione copertine").selectOption("grandi");
      await p.getByLabel("Spaziatura",{exact:true}).selectOption("fitta");
      await p.goto(URL_APP+"?apri=libreria");
      await click("Aspetto della libreria");
      if (await p.getByLabel("Dimensione copertine").inputValue() !== "grandi" ||
          await p.getByLabel("Spaziatura",{exact:true}).inputValue() !== "fitta") throw new Error("preferenze perse");
      await click("Carte");
      await click("Storico sincronizzazioni");
      await p.getByRole("button",{name:/Kindle → app.*Pagina 2/}).click();
      await finche(() => p.evaluate(id => localStorage["bc_cfi_"+id] === "2",id),10000,"pagina storica non ripristinata");
      await p.goto(URL_APP);
      await click("Il diario");
      await click("Andamento degli ultimi 12 mesi");
      await p.getByText("Kindle 20 min",{exact:true}).waitFor({timeout:5000});
      return {guasti};
    },
  },
  {
    nome: "strumenti biblioteca: filtri, scambi, novità e pulizia con verifica NAS",
    async fai({ browser }) {
      const file = pdf(3);
      const { p, guasti } = await dispositivo(browser, { misura: TABLET });
      let diverso = true, verifiche = 0;
      await p.route("https://nas.test/**", route => {
        const head = route.request().method() === "HEAD";
        if (!route.request().url().endsWith(".pdf")) return route.fulfill({ json: [], headers: { "Access-Control-Allow-Origin":"*" } });
        if (head) verifiche++;
        return route.fulfill({ body: file, contentType: "application/pdf", headers: {
          "Access-Control-Allow-Origin":"*", "Access-Control-Expose-Headers":"ETag",
          "Content-Length":String(file.length), ETag: head && diverso ? '"altro"' : '"originale"',
        } });
      });
      await p.goto(URL_APP);
      await p.evaluate(byte => {
        localStorage.bc_books = JSON.stringify(["Viaggio","Altro"].map((title,i) => ({
          title, id:"demo"+i, fileType:"pdf", author:i?"Berta":"Ada", saga:"Test", sagaOrder:i+1, addedAt:Date.now()
        })));
        localStorage.bc_status_demo0 = "reading";
        localStorage.bc_nas = "https://nas.test/";
        localStorage.bc_nas_libri = JSON.stringify({ quando: Date.now(), libri:{demo0:{pezzi:["test.pdf"],byte}} });
      }, file.length);
      await p.goto(URL_APP+"?apri=libreria");
      const click = testo => p.getByText(testo, { exact:true }).first().click();
      const manutenzione = () => p.getByRole("button", {name:/Manutenzione/}).first().click();
      await p.getByText(/NAS raggiungibile · Kindle/).first().waitFor();
      await click("Novità della versione");
      await click("Filtri avanzati");
      for (const [k,v] of Object.entries({Saga:"Test",Autore:"Ada",Formato:"pdf",Disponibilità:"no"}))
        await p.locator('select[aria-label="'+k+'"]').selectOption(v);
      await p.getByRole("button",{name:"In lettura",exact:true}).first().click();
      await p.getByText(/4 attivi · risultati 1/).waitFor();
      await click("Azzera tutti i filtri");
      await manutenzione();
      await click("Lettura offline");
      await p.getByRole("button",{name:/Scarica per la lettura offline/}).click();
      await p.getByText(/Terminato · Scaricati: 1/).waitFor();
      await p.evaluate(() => { localStorage.bc_status_demo0 = "read"; });
      await p.getByLabel(/Libera automaticamente/).check();
      const presente = () => p.evaluate(() => new Promise(resolve => {
        const r = indexedDB.open("bc_library");
        r.onsuccess = () => {
          const q = r.result.transaction("files").objectStore("files").get("demo0");
          q.onsuccess = () => { resolve(!!q.result); r.result.close(); };
        };
      }));
      await finche(() => verifiche > 0, 10000, "nessuna verifica del file");
      await p.waitForFunction(() => performance.getEntriesByType("resource").filter(e => e.name.endsWith("/test.pdf")).length >= 2);
      if (!await presente()) throw new Error("eliminata copia diversa");
      diverso = false;
      await p.goto(URL_APP+"?apri=libreria");
      await finche(async () => !(await presente()), 12000, "copia verificata non liberata");
      if ((await libriDi(p)).length !== 2 || await p.evaluate(() => localStorage.bc_status_demo0 !== "read"))
        throw new Error("schede o stato di lettura modificati");
      return {guasti};
    },
  },
  {
    nome: "preparazione viaggio: diagnostica e PDF offline dal NAS",
    async fai({ browser }) {
      const file = pdf(3);
      const { p, guasti } = await dispositivo(browser, { misura: TABLET });
      await p.route("https://nas.test/**", route => route.request().url().endsWith(".pdf")
        ? route.fulfill({ body: file, contentType: "application/pdf", headers: { "Access-Control-Allow-Origin": "*" } })
        : route.fulfill({ json: [], headers: { "Access-Control-Allow-Origin": "*" } }));
      await p.goto(URL_APP);
      await p.evaluate(byte => {
        localStorage.setItem("bc_books", JSON.stringify([{ id:"viaggio", title:"Prova viaggio", author:"Ada", fileType:"pdf", addedAt:Date.now() }]));
        localStorage.setItem("bc_status_viaggio", "reading");
        localStorage.setItem("bc_nas", "https://nas.test/");
        localStorage.setItem("bc_nas_libri", JSON.stringify({ quando: Date.now(), libri:{ viaggio:{ pezzi:["libro.pdf"], byte } } }));
      }, file.length);
      await p.goto(URL_APP + "?apri=libreria");
      await p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await p.getByText("Diagnostica connessioni", { exact:true }).click();
      await p.getByText("Verifica NAS e Kindle", { exact:true }).click();
      await p.getByText("NAS · raggiungibile", { exact:true }).waitFor();
      await p.getByText("Lettura offline", { exact:true }).click();
      await p.getByRole("button", { name:/Scarica per la lettura offline \(1\)/ }).click();
      await p.getByText(/Terminato · Scaricati: 1/).waitFor();
      await p.route("https://nas.test/**", route => route.abort());
      await p.reload();
      await p.getByText("Prova viaggio", { exact:true }).first().click();
      await finche(() => testoAvviso(p, /Pagina 1 della prova/), 25000, "PDF locale non disponibile");
      return { guasti };
    },
  },
  {
    nome: "backup NAS automatico dopo la sincronizzazione, una volta al giorno",
    async fai({ browser }) {
      const { p, guasti } = await dispositivo(browser, { sessione: true, misura: TABLET });
      await importa(p, "Carte.pdf", pdf(3), "application/pdf");
      let put = 0, bytes;
      await p.route("**/config.js", r => r.fulfill({ contentType: "application/javascript",
        body: 'window.__BC_CONFIG__ = { libri: "/libri/book-companion/" };' }));
      await p.route("**/libri/book-companion/_Copie/automatiche/*.zip", async r => {
        if (r.request().method() === "PUT") {
          put++;
          bytes = r.request().postDataBuffer();
          return r.fulfill({ status: 201, body: "" });
        }
        await r.fulfill({ status: 200, body: bytes });
      });
      const verifica = () => p.evaluate(() => JSON.parse(localStorage.getItem("bc_backup_nas") || "{}").libri);
      await p.goto(URL_APP);
      await finche(async () => await verifica() === 1, 20000, "backup mancante");
      const { default: JSZip } = await import("jszip");
      const zip = await JSZip.loadAsync(bytes);
      const indice = JSON.parse(await zip.file("biblioteca.json").async("text"));
      if (indice.books[0].title !== "Carte" || !indice.soloSchede) throw Error("indice incompleto");
      await p.reload();
      await p.getByRole("button", { name: "Libreria", exact: true }).waitFor();
      await aspetta(1500);
      if (put !== 1) throw Error("backup ripetuto");
      return { guasti };
    },
  },
  {
    nome: "invio automatico Kindle con EPUB aperto e primo tentativo fallito",
    async fai({ browser, db }) {
      const { p, guasti } = await dispositivo(browser, { sessione: true, misura: TABLET });
      await importa(p, "La nebbia.epub", await epub(), "application/epub+zip");
      const id = (await libriDi(p)).find(b => b.title === "La nebbia").id;
      const documento = "d60fb5fd8ee18b83111b5621d96cc5a1";
      db.tabella("kosync_documenti", [{ user_id: "u1", documento, libro: id }]);
      db.tabella("kosync_progressi", []);
      const invii = [];
      await p.route("**/rest/v1/kosync_progressi*", async r => {
        if (r.request().method() !== "POST") return r.continue();
        invii.push(r.request().postDataJSON());
        await r.fulfill({ status: invii.length === 1 ? 400 : 201, json: {} });
      });
      await p.goto(URL_APP + "?apri=libreria");
      await p.getByText("La nebbia").first().click();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(async () => {
        for (const f of p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
        return false;
      }, 20000, "EPUB non aperto");
      const punto = () => p.evaluate(id => JSON.parse(localStorage.getItem("bc_kosync_mandare") || "{}")[id], id);
      await finche(async () => {
        await p.keyboard.press("ArrowRight");
        await aspetta(1800);
        return punto();
      }, 15000, "posizione non salvata");
      const atteso = await punto();
      await finche(async () => invii.length >= 2 && !(await punto()), 24000, "invio automatico non riuscito");
      const [riga] = invii.at(-1);
      const storico = await p.evaluate(id => JSON.parse(localStorage["bc_scambi_" + id] || "[]"), id);
      if (storico.length !== 1 || storico[0].progresso !== atteso.progresso ||
          storico[0].direzione !== "App → NAS") throw Error("storico incoerente dopo il retry EPUB");
      if (riga.documento !== documento || riga.progresso !== atteso.progresso || riga.user_id !== "u1"
          || !riga.dispositivo_id.startsWith("bc:")) throw Error("posizione errata");
      return { guasti };
    },
  },
  {
    nome: "integrità e ricevute Kindle: EPUB e PDF, file danneggiati, cronologia",
    async fai({ browser, db }) {
      const { p, guasti } = await dispositivo(browser, { misura: TABLET, sessione: true });
      await importa(p, "La nebbia.epub", await epub(), "application/epub+zip");
      await importa(p, "Carte.pdf", pdf(3), "application/pdf");
      const libri = await libriDi(p);
      const id = libri.find(b => b.title === "Carte").id;
      db.tabella("kosync_ricevute", [{ user_id: "u1", libro: id, ricevuto: "2026-01-10", posizione: "2026-01-10", percentuale: 0.67 }]);
      await p.evaluate(id => {
        localStorage.setItem("bc_cfi_" + id, "3");
        localStorage.setItem("bc_posizioni_" + id, JSON.stringify([{ ora: Date.now(), cfi: "2", progresso: 0.67 }]));
      }, id);
      await p.goto(URL_APP + "?apri=libreria");
      await p.getByText("Carte", { exact: true }).first().click();
      await p.getByText("Conferme dal Kindle").click();
      await p.getByText(/Ultima posizione accettata: 67%/).waitFor({ timeout: 5000 });
      await p.getByText("Cronologia delle posizioni").click();
      await p.getByRole("button", { name: /Pagina 2/ }).click();
      await p.locator("canvas:visible").first().waitFor({ timeout: 10000 });
      await finche(() => p.evaluate(id => localStorage.getItem("bc_cfi_" + id) === "2", id), 10000, "pagina non recuperata");
      const controlla = async n => {
        await p.goto(URL_APP + "?apri=libreria");
        await p.getByRole("button", { name: /Manutenzione/ }).first().click();
        await p.getByText("Integrità della libreria").click();
        await p.getByRole("button", { name: "Verifica libreria" }).click();
        await p.getByText("Controllo completato · Verificati: " + n + " · Da controllare: " + (2-n)).waitFor({ timeout: 10000 });
      };
      await controlla(2);
      const altera = async rimuovi => p.evaluate(async ({ libri, rimuovi }) => {
        const db = await new Promise((ok, ko) => {
          const r = indexedDB.open("bc_library");
          r.onsuccess = () => ok(r.result);
          r.onerror = () => ko(r.error);
        });
        const tx = db.transaction("files", "readwrite");
        for (const b of libri) {
          if (rimuovi) tx.objectStore("files").delete(b.id);
          else tx.objectStore("files").put(new Blob(["guasto"]), b.id);
        }
        await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = ko; });
        db.close();
      }, { libri, rimuovi });
      await altera(false);
      await controlla(0);
      if (await p.getByText(/Errore di lettura:/).count() !== 2) throw Error("File non segnalati");
      await altera(true);
      await controlla(0);
      if (await p.getByText(/File assente qui/).count() !== 2) throw Error("Assenze non segnalate");
      return { guasti };
    },
  },
  {
    nome: "stato Kindle: un errore delle note conserva gli ultimi scambi e sparisce dopo il recupero",
    async fai({ browser, db }) {
      db.tabella("kosync_utenti", [{ user_id: "u1", utente: "lettore" }]);
      db.guasta("/rest/v1/kosync_note", { message: "Bad Gateway" }, 502);
      const { p, guasti } = await dispositivo(browser, {
        sessione: true, misura: TABLET,
        prima: `if (!localStorage.getItem("bc_giro_kindle_u1")) localStorage.setItem("bc_giro_kindle_u1", JSON.stringify({ ricezione: 1000, invio: 2000 }));`,
      });
      const apri = async () => {
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      };
      await apri();
      await p.getByText(/Errore durante la sincronizzazione di note e vocabolario/).waitFor();
      const stato = await p.evaluate(() => JSON.parse(localStorage.getItem("bc_giro_kindle_u1")));
      if (stato.ricezione !== 1000 || stato.invio !== 2000) throw new Error("orari persi");
      db.guasta("/rest/v1/kosync_note", [], 200);
      await apri();
      await p.getByText("Servizio Kindle sul NAS raggiungibile").waitFor();
      return { guasti };
    },
  },
  {
    nome: "un upload interrotto sul NAS riparte al giro successivo",
    async fai({ browser }) {
      const file = { "book-companion/Libri/La nebbia.epub": await epub() };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const iniziali = [{ id: "nb", title: "La nebbia", author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: 1 }];
        const { p, ctx, guasti } = await dispositivo(browser, {
          misura: TABLET,
          prima: `if (!localStorage.getItem("bc_books")) localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(iniziali))});`,
        });
        await ctx.route("**/config.js", (r) => r.fulfill({
          contentType: "application/javascript",
          body: `window.__BC_CONFIG__ = { libri: "http://localhost:${PORTA_NAS}/libri/" };`,
        }));
        const memoria = () => p.evaluate(() => JSON.parse(localStorage.getItem("bc_nas_libri")));
        const riallinea = async () => {
          await p.evaluate(() => {
            const m = JSON.parse(localStorage.getItem("bc_nas_libri"));
            localStorage.setItem("bc_nas_libri", JSON.stringify({ ...m, quando: 1 }));
          });
          await p.reload();
        };
        await p.goto(`${URL_APP}?apri=libreria`);
        await finche(async () => (await memoria())?.quando, 15000, "il NAS non è pronto");
        const volume = await epub({ titolo: "Il secondo" });
        await importa(p, "Il secondo.epub", volume, "application/epub+zip");
        const id = (await libriDi(p)).find((b) => b.title === "Il secondo").id;
        let tentativi = 0;
        await ctx.route("**/*.epub", (r) => {
          if (r.request().method() === "PUT" && ++tentativi === 1) return r.abort("connectionreset");
          return r.continue();
        });
        await riallinea();
        await finche(async () => (await memoria())?.daCaricare?.includes(id), 15000, "upload perso dopo il guasto");
        // Al secondo giro conta solo la coda, anche se il libro non è più nuovo.
        await p.evaluate((id) => {
          const libri = JSON.parse(localStorage.getItem("bc_books"));
          libri.find((b) => b.id === id).addedAt = 1;
          localStorage.setItem("bc_books", JSON.stringify(libri));
        }, id);
        await riallinea();
        await finche(async () => (await memoria())?.libri?.[id]?.pezzi, 15000, "upload non ripreso");
        const copie = Object.values(file).filter((bytes) => Buffer.from(bytes).equals(volume));
        if (tentativi !== 2 || copie.length !== 1 || (await memoria()).daCaricare.includes(id)) {
          throw new Error("il secondo tentativo deve salvare una sola copia e svuotare la coda");
        }
        return { guasti };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    nome: "un ePub con indice mancante non blocca il PDF successivo",
    async fai({ browser }) {
      const JSZip = (await import("jszip")).default;
      const zip = await JSZip.loadAsync(await epub());
      zip.remove("OEBPS/nav.xhtml");
      const d = await dispositivo(browser);
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.setInputFiles('input[multiple][accept^=".epub"]', [
        { name: "Primo.epub", mimeType: "application/epub+zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) },
        { name: "Secondo.pdf", mimeType: "application/pdf", buffer: pdf() },
      ]);
      await finche(async () => {
        const libri = await libriDi(d.p);
        return libri.some((b) => b.title === "La nebbia") && libri.some((b) => b.fileType === "pdf");
      }, 20000, "importazione multipla incompleta");
      return { guasti: d.guasti };
    },
  },
  {
    nome: "la saga scritta sul PC arriva sul tablet, e il tablet lo dice",
    async fai({ browser, db }) {
      // IL CATALOGO RISPONDE DOPO LA MANO (trovato in CI con la rete vera):
      // la risposta resta ferma finche' la saga non e' scritta nella scheda,
      // e poi propone un'altra saga — che non deve coprire quella scritta
      let lascia;
      const scritta = new Promise((ok) => (lascia = ok));
      const catalogo = async (url) => {
        await scritta;
        if (url.includes("search.json")) return { docs: [{ key: "/works/OL1W", title: "Racconti", author_name: ["Alberto Moravia"] }] };
        return { entries: [1, 2, 3].map(() => ({ title: "Racconti", series: ["Opere complete di Alberto Moravia ; 7"] })) };
      };
      const pc = await dispositivo(browser, { sessione: true, catalogo });
      const tab = await dispositivo(browser, { sessione: true });
      await importa(pc.p, "Racconti.cbz", await fumetto(), "application/zip");
      await finche(() => db.righe().some((r) => r.title === "Racconti"), 20000, "il libro non sale nel cloud");
      await tab.p.goto(URL_APP);
      await finche(async () => (await libriDi(tab.p)).some((b) => b.title === "Racconti"), 20000, "il libro non scende sul tablet");

      await pc.p.getByText("Racconti").first().click();
      await pc.p.locator('input[placeholder="es. The Realm of the Elderlings"]').fill("Miti di Cthulhu");
      await pc.p.getByRole("button", { name: "Chiudi", exact: true }).click();
      // la scheda si salva CHIUDENDOSI: se resta aperta la saga non e' scritta
      await finche(async () => !(await pc.p.locator('input[placeholder="es. The Realm of the Elderlings"]').count()), 10000, "la scheda non si chiude");
      lascia();
      await finche(() => db.righe().some((r) => r.title === "Racconti" && r.saga === "Miti di Cthulhu"), 30000, "la saga non sale nel cloud").catch(async (e) => {
        // quando cade, dice dove: la scheda sul PC, il suo timbro, la riga
        // lassu', l'ultimo giro e i guasti del PC
        const qui = await pc.p.evaluate(() => {
          const b = JSON.parse(localStorage.getItem("bc_books") || "[]").find((x) => x.title === "Racconti");
          return { saga: b?.saga, sch: b && localStorage.getItem(`bc_sch_${b.id}`), giro: localStorage.getItem("bc_sync_racconto"), errori: localStorage.getItem("bc_errori") };
        });
        const lassu = db.righe().find((r) => r.title === "Racconti");
        throw new Error(`${e.message} — PC: ${JSON.stringify(qui)} · cloud: saga=${lassu?.saga} scheda_at=${lassu?.scheda_at}`);
      });

      // il catalogo ha risposto: la saga scritta a mano resta, qui e lassu'
      await aspetta(4000);
      const sulPc = (await libriDi(pc.p)).find((b) => b.title === "Racconti")?.saga;
      if (sulPc !== "Miti di Cthulhu") throw new Error(`il catalogo ha coperto la saga scritta a mano: sul PC «${sulPc}»`);

      await tab.p.goto(URL_APP);
      await finche(async () => (await libriDi(tab.p)).find((b) => b.title === "Racconti")?.saga === "Miti di Cthulhu", 20000, "la saga non arriva sul tablet");
      const avviso = await finche(() => testoAvviso(tab.p, /Dall'altro dispositivo.*Miti di Cthulhu/), 10000, "il tablet non dice che la saga e' arrivata");
      return { guasti: [...pc.guasti, ...tab.guasti], nota: avviso };
    },
  },
  {
    // chiesto dal lettore, che la chiave di Hardcover non se la ricordava:
    // «falla sincronizzare sugli altri dispositivi», e lo stesso per Claude
    nome: "la chiave di Hardcover salvata sul PC arriva sul tablet, e tolta sul PC si toglie anche li'",
    async fai({ browser, db }) {
      const pc = await dispositivo(browser, { sessione: true });
      const tab = await dispositivo(browser, { sessione: true, misura: TABLET });
      const chiaveSu = () => (db.prefs()?.raccolte_fav || []).find((v) => v?.id === "chiave|hardcover");
      await pc.p.goto(URL_APP);
      await pc.p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await pc.p.getByRole("textbox", { name: "Chiave di Hardcover" }).fill("hc_pat_dal_pc");
      await pc.p.getByRole("button", { name: "Salva la chiave di Hardcover" }).click();
      await finche(() => chiaveSu()?.k === "hc_pat_dal_pc", 20000, "la chiave non sale nelle preferenze");
      await tab.p.goto(URL_APP);
      await finche(async () => (await tab.p.evaluate(() => localStorage.getItem("bc_hardcover_key"))) === "hc_pat_dal_pc", 20000, "la chiave non arriva sul tablet");
      await tab.p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await finche(() => tab.p.getByText(/✓ Chiave salvata/).count(), 8000, "le Impostazioni del tablet non la dicono salvata");
      // tolta sul PC: una lapide, che arriva e la toglie anche dal tablet
      await pc.p.getByRole("button", { name: "Togli la chiave" }).click();
      await finche(() => chiaveSu()?.deleted === true, 20000, "la chiave tolta non sale come lapide");
      await tab.p.goto(URL_APP);
      await finche(async () => (await tab.p.evaluate(() => localStorage.getItem("bc_hardcover_key"))) === null, 20000, "la chiave tolta sul PC resta sul tablet");
      return { guasti: [...pc.guasti, ...tab.guasti], nota: "salvata sul PC, arrivata sul tablet e detta nelle Impostazioni; tolta sul PC, tolta anche sul tablet" };
    },
  },
  {
    // la candela spenta del lettore, aprendo le Impostazioni col NAS che
    // ripartiva: PostgREST rispondeva male su `kosync_utenti`, e la sezione
    // del Kindle metteva a schermo la risposta di `spiegaSync` (un oggetto,
    // `{ frase, dettaglio }`) al posto della sua frase: React #31
    nome: "la sezione del Kindle con il NAS che risponde male dice la frase e non spegne la candela",
    async fai({ browser, db }) {
      // 502: nginx davanti a PostgREST che riparte (un 503 supabase-js lo riprova da solo)
      db.guasta("/rest/v1/kosync_utenti", { message: "Bad Gateway" }, 502);
      const { p, guasti } = await dispositivo(browser, { sessione: true, misura: TABLET });
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await finche(async () => (await p.getByText("La candela si è spenta").count()) || (await p.getByText(/Chiedo al NAS|NAS|rete/).count()), 8000, "le Impostazioni non si aprono");
      await p.waitForTimeout(1500);
      if (await p.getByText("La candela si è spenta").count()) throw new Error("la candela si spegne aprendo la sezione del Kindle");
      const frase = await p.getByRole("heading", { name: "Il Kindle" }).locator("xpath=following::p[1]").innerText();
      if (!/non ha risposto bene/.test(frase)) throw new Error(`la sezione del Kindle non dice cosa non va: «${frase}»`);
      return { guasti, nota: `«${frase}»` };
    },
  },
  {
    // chiesto dal lettore: «le immagini che carico nelle stanze sono
    // allineate poi su tutti i dispositivi?», e «falle viaggiare». Un poster
    // scelto sul PC prima di questo giro (una chiave numerata, senza voce)
    // sale nel secchio e scende sul tablet; tolto sul PC, se ne va anche dal
    // tablet e dal secchio. Le scelte si fanno nella sala; qui si scrivono
    // dove le scrive lei, per non camminare in 3D
    nome: "un poster scelto per una stanza della sala sul PC arriva sul tablet, e tolto sul PC si toglie anche li'",
    async fai({ browser, db }) {
      const pc = await dispositivo(browser, { sessione: true });
      const tab = await dispositivo(browser, { sessione: true, misura: TABLET });
      const CHIAVE = "stanza_img:p40k:0000";
      const NEL_SECCHIO = "books/u1/stanze/p40k--0000.img";
      const aux = (p, fare, ...arg) =>
        p.evaluate(
          ([fare, arg]) =>
            new Promise((ok, no) => {
              const r = indexedDB.open("bc_library", 3);
              r.onsuccess = () => {
                const tx = r.result.transaction("aux", "readwrite");
                const st = tx.objectStore("aux");
                let esito = null;
                if (fare === "metti") st.put(new Blob([new Uint8Array(arg[1]).fill(7)], { type: "image/jpeg" }), arg[0]);
                if (fare === "togli") st.delete(arg[0]);
                if (fare === "peso") {
                  const g = st.get(arg[0]);
                  g.onsuccess = () => (esito = g.result ? g.result.size : null);
                }
                tx.oncomplete = () => ok(esito);
                tx.onerror = () => no(tx.error);
              };
              r.onerror = () => no(r.error);
            }),
          [fare, arg]
        );
      await pc.p.goto(URL_APP);
      await finche(() => db.prefs(), 20000, "il PC non sincronizza");
      await aux(pc.p, "metti", CHIAVE, 3333);
      // la sincronizzazione riparte quando l'app torna davanti
      await pc.p.reload();
      await finche(() => db.oggetti().includes(NEL_SECCHIO), 30000, "il poster non sale nel secchio");
      await finche(() => (db.prefs()?.raccolte_fav || []).some((v) => v?.id === `stanza|${CHIAVE}` && !v.deleted), 20000, "la voce del poster non sale con le preferenze");
      await tab.p.goto(URL_APP);
      await finche(async () => (await aux(tab.p, "peso", CHIAVE)) === 3333, 30000, "il poster non arriva sul tablet");
      // tolto sul PC (come fa la sala: via i byte e la lapide)
      await aux(pc.p, "togli", CHIAVE);
      await pc.p.evaluate((k) => {
        const voci = JSON.parse(localStorage.getItem("bc_stanza_viaggio") || "[]").filter((v) => v.id !== `stanza|${k}`);
        localStorage.setItem("bc_stanza_viaggio", JSON.stringify([...voci, { id: `stanza|${k}`, updatedAt: Date.now(), deleted: true }]));
      }, CHIAVE);
      await pc.p.reload();
      await finche(() => !db.oggetti().includes(NEL_SECCHIO), 30000, "il poster tolto resta nel secchio");
      await tab.p.reload();
      await finche(async () => (await aux(tab.p, "peso", CHIAVE)) === null, 30000, "il poster tolto sul PC resta sul tablet");
      return { guasti: [...pc.guasti, ...tab.guasti], nota: "scelto sul PC: salito nel secchio e sceso sul tablet coi suoi byte; tolto sul PC: tolto dal secchio e dal tablet" };
    },
  },
  {
    // chiesto dal lettore, con Kingdom aperto sul tablet e «Da leggere» sul
    // PC: «fai solo in modo che quando apro l'app questa si sincronizzi
    // tutto». Il tablet il libro aperto lo manda su da solo; il PC, con la
    // finestra sempre davanti, non chiedeva niente finche' non si cambiava
    // scheda del browser
    nome: "il libro aperto sul tablet sale da solo, e il PC lo riceve quando torni sulla sua finestra",
    async fai({ browser, db }) {
      const tab = await dispositivo(browser, { sessione: true, misura: TABLET });
      const pc = await dispositivo(browser, { sessione: true });
      await importa(tab.p, "Racconti.cbz", await fumetto(), "application/zip");
      await finche(() => db.righe().some((r) => r.title === "Racconti"), 20000, "il libro non sale nel cloud");
      await pc.p.goto(URL_APP);
      await finche(async () => (await libriDi(pc.p)).some((b) => b.title === "Racconti"), 20000, "il libro non scende sul PC");
      const statoSulPc = () => pc.p.evaluate(() => {
        const b = JSON.parse(localStorage.getItem("bc_books") || "[]").find((x) => x.title === "Racconti");
        return b && localStorage.getItem(`bc_status_${b.id}`);
      });
      // il PC resta davanti, e il giro dell'avvio e' finito
      await aspetta(4000);

      await tab.p.getByText("Racconti").first().click();
      await tab.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(() => tab.p.locator("img").count(), 15000, "il fumetto non si apre");
      // il libro resta aperto e l'app va dietro (il tasto Home del tablet)
      await tab.p.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await finche(() => db.righe().find((r) => r.title === "Racconti")?.status === "reading", 15000, "il libro aperto sul tablet non sale nel cloud");

      // sul PC si torna sulla finestra: niente cambio di scheda del browser
      if ((await statoSulPc()) === "reading") throw new Error("il PC sapeva gia' del libro aperto: la scena non prova niente");
      await pc.p.evaluate(() => window.dispatchEvent(new Event("focus")));
      await finche(async () => (await statoSulPc()) === "reading", 15000, "tornando sulla finestra il PC non riceve il libro aperto sul tablet");
      return { guasti: [...tab.guasti, ...pc.guasti], nota: "aperto sul tablet, salito da solo, arrivato sul PC tornando sulla finestra" };
    },
  },
  {
    // E IL DIFETTO TROVATO CERCANDO QUELLO («sistema il difetto», chiesto dal
    // lettore): la lettura viaggiava con l'ora della riga, e una scheda
    // cambiata sul PC dopo la lettura sul tablet rimandava su «Da leggere»
    nome: "una scheda cambiata sul PC non copre il libro che il tablet sta leggendo",
    async fai({ browser, db }) {
      const tab = await dispositivo(browser, { sessione: true, misura: TABLET });
      const pc = await dispositivo(browser, { sessione: true });
      await importa(tab.p, "Racconti.cbz", await fumettoLungo(6), "application/zip");
      await finche(() => db.righe().some((r) => r.title === "Racconti"), 20000, "il libro non sale nel cloud");
      await pc.p.goto(`${URL_APP}?apri=libreria`);
      await finche(async () => (await libriDi(pc.p)).some((b) => b.title === "Racconti"), 20000, "il libro non scende sul PC");
      await aspetta(4000);

      await tab.p.getByText("Racconti").first().click();
      await tab.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      const lassu = () => db.righe().find((r) => r.title === "Racconti");
      await finche(() => lassu()?.status === "reading", 20000, "il libro aperto sul tablet non sale");
      const progresso = lassu().progress;

      // il PC non ha ricevuto niente, e cambia la saga
      const sulPc = () => pc.p.evaluate(() => {
        const b = JSON.parse(localStorage.getItem("bc_books") || "[]").find((x) => x.title === "Racconti");
        return b && { stato: localStorage.getItem(`bc_status_${b.id}`), saga: b.saga };
      });
      if ((await sulPc()).stato === "reading") throw new Error("il PC sapeva gia' del libro aperto: la scena non prova niente");
      await pc.p.getByText("Racconti").first().click();
      await pc.p.locator('input[placeholder="es. The Realm of the Elderlings"]').fill("Racconti brevi");
      await pc.p.getByRole("button", { name: "Chiudi", exact: true }).click();
      await finche(() => lassu()?.saga === "Racconti brevi", 20000, "la saga del PC non sale");
      const dopo = lassu();
      if (dopo.status !== "reading" || dopo.progress !== progresso) throw new Error(`la scheda del PC ha coperto la lettura del tablet: lassu' «${dopo.status}» al ${dopo.progress}`);
      await finche(async () => (await sulPc()).stato === "reading", 10000, "il PC non prende la lettura del tablet");
      // e chi riceve la lettura posa la SUA ora, non quella in cui l'ha
      // ricevuta: con l'ora del ricevimento, la lettura vecchia di qui
      // vincerebbe su quella fatta di la' nel frattempo
      const oraDi = (p) => p.evaluate(() => {
        const b = JSON.parse(localStorage.getItem("bc_books") || "[]").find((x) => x.title === "Racconti");
        return Number(localStorage.getItem(`bc_let_${b?.id}`) || 0);
      });
      const ora = lassu().lettura_at;
      if (!(ora > 0)) throw new Error(`lassu' la lettura non ha la sua ora: ${ora}`);
      if ((await oraDi(pc.p)) !== ora) throw new Error(`il PC ha posato la lettura con l'ora sbagliata: ${await oraDi(pc.p)} invece di ${ora}`);
      const tel = await dispositivo(browser, { sessione: true });
      await tel.p.goto(URL_APP);
      await finche(async () => (await libriDi(tel.p)).some((b) => b.title === "Racconti"), 20000, "il libro non scende sul terzo dispositivo");
      await finche(async () => (await oraDi(tel.p)) === ora, 10000, `il terzo dispositivo ha posato la lettura con l'ora sbagliata: ${await oraDi(tel.p)} invece di ${ora}`);
      return { guasti: [...tab.guasti, ...pc.guasti, ...tel.guasti], nota: `lassu' «${dopo.saga}», ${dopo.status} al ${Math.round(dopo.progress * 100)}%, e la sua ora su PC e telefono` };
    },
  },
  {
    // segnalato dal lettore: «a me sembra che alcune copertine siano
    // sgranate». Una copertina a righe di un pixel, ridotta bene, e' un
    // grigio uniforme; col filtro veloce del canvas fa bande
    nome: "una copertina grande si riduce senza grana: la miniatura dell'ePub, e la copertina del fumetto e la sua miniatura",
    async fai({ browser }) {
      // ridotta bene, una tela a righe di un pixel e' un grigio uniforme
      const righe = pngRighe(1666, 2500, 1, [255, 255, 255], [0, 0, 0]);
      const d = await dispositivo(browser);
      await importa(d.p, "La nebbia.epub", await epub({ copertina: righe }), "application/epub+zip");
      await importa(d.p, "Racconti.cbz", await fumetto({ prima: righe }), "application/zip");
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const oscilla = (titolo) =>
        d.p.evaluate(async (titolo) => {
          const libro = JSON.parse(localStorage.getItem("bc_books") || "[]").find((b) => b.title === titolo);
          const db = await new Promise((ok, ko) => {
            const r = indexedDB.open("bc_library");
            r.onsuccess = () => ok(r.result);
            r.onerror = () => ko(r.error);
          });
          const leggi = (store, k) => new Promise((ok) => {
            const r = db.transaction(store).objectStore(store).get(k);
            r.onsuccess = () => ok(r.result);
            r.onerror = () => ok(null);
          });
          const scarto = async (blob) => {
            if (!blob) return null;
            const img = await createImageBitmap(blob);
            const t = new OffscreenCanvas(img.width, img.height).getContext("2d");
            t.drawImage(img, 0, 0);
            const px = t.getImageData(0, 0, img.width, img.height).data;
            let somma = 0, quadri = 0, n = 0;
            for (let i = 0; i < px.length; i += 4) {
              somma += px[i];
              quadri += px[i] * px[i];
              n++;
            }
            const media = somma / n;
            return { lato: Math.max(img.width, img.height), scarto: Math.round(Math.sqrt(quadri / n - media * media) * 10) / 10 };
          };
          return { copertina: await scarto(await leggi("covers", libro.id)), miniatura: await scarto((await leggi("aux", `min_${libro.id}`))?.blob) };
        }, titolo);
      const misura = (titolo) => finche(async () => {
        const x = await oscilla(titolo);
        return x.copertina && x.miniatura && x;
      }, 15000, `la copertina o la miniatura di «${titolo}» non ci sono`);
      const libro = await misura("La nebbia");
      const comic = await misura("Racconti");
      // ridotta bene il grigio oscilla di pochi punti (il JPEG); a bande, di decine
      const guai = [
        libro.miniatura.scarto > 12 && `la miniatura dell'ePub e' a bande (${libro.miniatura.scarto})`,
        comic.copertina.scarto > 12 && `la copertina del fumetto e' a bande (${comic.copertina.scarto})`,
        comic.miniatura.scarto > 12 && `la miniatura del fumetto e' a bande (${comic.miniatura.scarto})`,
      ].filter(Boolean);
      if (guai.length) throw new Error(guai.join("; "));
      return { guasti: d.guasti, nota: `il grigio oscilla di ${libro.miniatura.scarto} nella miniatura dell'ePub (la copertina resta quella del file, da ${libro.copertina.lato}), di ${comic.copertina.scarto} nella copertina del fumetto (da ${comic.copertina.lato}) e di ${comic.miniatura.scarto} nella sua miniatura` };
    },
  },
  {
    // chiesto dal lettore: «sì, fai il tasto per rifare le copertine dei
    // fumetti». Una copertina salvata prima della cura (ridotta a bande,
    // senza il segno della nitida) si rifa' dal file, e il tasto se ne va
    nome: "le copertine dei fumetti salvate sgranate si rifanno dal file dalla Manutenzione, e il tasto se ne va",
    async fai({ browser }) {
      const d = await dispositivo(browser);
      await importa(d.p, "Racconti.cbz", await fumetto({ prima: pngRighe(1666, 2500, 1, [255, 255, 255], [0, 0, 0]) }), "application/zip");
      const tasto = () => d.p.getByRole("button", { name: /^🖼 Rifai / });
      const apri = async () => {
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
        await aspetta(1500);
      };
      await apri();
      if (await tasto().count()) throw new Error("una copertina nata dopo la cura e' gia' nitida, e il tasto non dovrebbe esserci");
      // la copertina di prima della cura: a bande, e senza il segno
      const stato = (azione) =>
        d.p.evaluate(async (azione) => {
          const libro = JSON.parse(localStorage.getItem("bc_books") || "[]").find((b) => b.title === "Racconti");
          const db = await new Promise((ok, ko) => {
            const r = indexedDB.open("bc_library");
            r.onsuccess = () => ok(r.result);
            r.onerror = () => ko(r.error);
          });
          const fai = (store, modo, f) => new Promise((ok, ko) => {
            const tx = db.transaction(store, modo);
            const r = f(tx.objectStore(store));
            tx.oncomplete = () => ok(r?.result);
            tx.onerror = () => ko(tx.error);
          });
          if (azione === "sgrana") {
            const tela = new OffscreenCanvas(533, 800);
            const g = tela.getContext("2d");
            for (let y = 0; y < 800; y += 6) {
              g.fillStyle = "#fff";
              g.fillRect(0, y, 533, 3);
            }
            const bande = await tela.convertToBlob({ type: "image/jpeg", quality: 0.85 });
            await fai("covers", "readwrite", (s) => s.put(bande, libro.id));
            await fai("aux", "readwrite", (s) => s.delete(IDBKeyRange.bound(`nitida_${libro.id}_`, `nitida_${libro.id}_\uffff`)));
            return null;
          }
          const cover = await fai("covers", "readonly", (s) => s.get(libro.id));
          const segni = await fai("aux", "readonly", (s) => s.getAllKeys(IDBKeyRange.bound(`nitida_${libro.id}_`, `nitida_${libro.id}_\uffff`)));
          const img = await createImageBitmap(cover);
          const t = new OffscreenCanvas(img.width, img.height).getContext("2d");
          t.drawImage(img, 0, 0);
          const px = t.getImageData(0, 0, img.width, img.height).data;
          let somma = 0, quadri = 0, n = 0;
          for (let i = 0; i < px.length; i += 4) {
            somma += px[i];
            quadri += px[i] * px[i];
            n++;
          }
          const media = somma / n;
          return { scarto: Math.round(Math.sqrt(quadri / n - media * media) * 10) / 10, segno: segni.includes(`nitida_${libro.id}_${cover.size}`) };
        }, azione);
      const prima = await stato();
      if (!prima.segno) throw new Error("la copertina nata all'import non ha il segno della nitida");
      await stato("sgrana");
      const sgranata = await stato();
      if (sgranata.scarto < 40 || sgranata.segno) throw new Error(`la copertina di prima della cura non e' quella voluta: ${JSON.stringify(sgranata)}`);
      await apri();
      await finche(() => tasto().count(), 8000, "la copertina sgranata non fa comparire «Rifai»");
      const scritta = await tasto().first().textContent();
      await tasto().first().click();
      await finche(() => testoAvviso(d.p, /una copertina rifatta/), 15000, "il giro non dice di aver rifatto la copertina");
      const dopo = await stato();
      if (dopo.scarto > 12 || !dopo.segno) throw new Error(`la copertina rifatta non e' nitida o non ha il segno: ${JSON.stringify(dopo)}`);
      await apri();
      if (await tasto().count()) throw new Error("rifatta la copertina, il tasto c'e' ancora");
      return { guasti: d.guasti, nota: `«${scritta.trim()}»: il grigio oscillava di ${sgranata.scarto}, rifatta di ${dopo.scarto}, col segno; poi il tasto non c'e' piu'` };
    },
  },
  {
    // chiesto dal lettore con la foto della raccolta di Monster: «per Monster
    // riesci a recuperarmi le copertine?». La raccolta aperta cerca su Open
    // Library (qui la risposta vera, salvata nei test) e le edizioni di ogni
    // volume («sì, qualunque edizione dove c'è l'immagine»), e mette solo
    // quel che si tocca
    nome: "le copertine di una raccolta dal catalogo, di qualunque edizione: tutte di un editore, una tenuta, una toccata, ricordate come scelte a mano",
    async fai({ browser }) {
      const domande = [];
      // le edizioni: Kana per l'1 e il 2, il 3 nessuna
      const EDIZIONI = {
        "/works/OL8694262W": [{ covers: [991984], publishers: ["Kana"] }, { covers: [863480], publishers: ["VIZ Media LLC"] }],
        "/works/OL8694263W": [{ covers: [991985], publishers: ["Kana"] }],
      };
      const catalogo = (url) => {
        const u = new URL(url);
        const q = u.searchParams;
        if (/editions\.json/.test(url)) return domande.push(u.pathname), { entries: EDIZIONI[u.pathname.replace("/editions.json", "")] || [] };
        if (/search\.json/.test(url)) domande.push(q.get("q") || q.get("title"));
        return q.get("q") === "Monster vol" ? { docs: catalogoMonster } : { docs: [] };
      };
      // Viz: l'1 blu, il 2 rosso, il 3 verde; Kana gialle
      const COLORI = { 863480: [30, 60, 200], 764859: [200, 30, 30], 764959: [30, 170, 60], 991984: [220, 200, 30], 991985: [220, 200, 30] };
      const copertine = (url) => {
        const n = Number(url.match(/\/id\/(\d+)-/)?.[1]);
        return COLORI[n] ? png(300, 450, COLORI[n]) : null;
      };
      const raccolte = () => localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${raccolte})();`, catalogo, copertine });
      // tre grigi appena diversi: tre file uguali sarebbero lo stesso libro
      for (const n of [1, 2, 3]) await importa(d.p, `Monster v0${n}.cbz`, await fumetto({ prima: png(300, 450, [126 + n, 128, 128]) }), "application/zip");
      const libri = await libriDi(d.p);
      const ids = Object.fromEntries(libri.map((b) => [b.sagaOrder, b.id]));
      if (libri.length !== 3 || libri.some((b) => b.saga !== "Monster") || !ids[1] || !ids[2] || !ids[3]) throw new Error(`i volumi non sono una raccolta numerata: ${JSON.stringify(libri.map((b) => [b.title, b.saga, b.sagaOrder]))}`);
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.getByRole("button", { name: /^Monster/ }).first().click();
      domande.length = 0;
      await d.p.getByRole("button", { name: "🖼 Copertine dal catalogo" }).click();
      // senza tocchi niente da mettere: si tiene la propria
      await finche(() => d.p.getByRole("button", { name: "Tutte Kana (2)" }).count(), 10000, "le edizioni non arrivano");
      if (await d.p.getByRole("button", { name: /^🖼 Metti/ }).count()) throw new Error("senza tocchi c'è già qualcosa da mettere");
      const tasti = await d.p.getByRole("button", { name: /^Volume \d: / }).evaluateAll((t) => t.map((x) => x.getAttribute("aria-label")));
      const attesi = "Volume 1: la tua,Volume 1: VIZ Media LLC,Volume 1: Kana,Volume 2: la tua,Volume 2: Kana,Volume 2: copertina 1,Volume 3: la tua,Volume 3: copertina 1";
      if (tasti.sort().join() !== attesi.split(",").sort().join()) throw new Error(`le scelte: ${tasti.join(" | ")}`);
      // alla misura del tablet l'elenco sta nello schermo
      const sborda = await d.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (sborda > 0) throw new Error(`l'elenco sborda di ${sborda}px`);
      await d.p.getByRole("button", { name: "Tutte Kana (2)" }).click();
      await d.p.getByRole("button", { name: "Volume 2: la tua" }).click();
      await d.p.getByRole("button", { name: "Volume 3: copertina 1" }).click();
      await d.p.getByRole("button", { name: "🖼 Metti le 2 copertine" }).click();
      await finche(() => testoAvviso(d.p, /^🖼 2 copertine dal catalogo$/), 10000, "non dice di aver messo le copertine");
      // e la raccolta resta quella: un tasto solo, lo scaffale sotto (con la
      // stessa chiave dello scaffale il tasto si moltiplicava e lo scaffale
      // spariva, segnalato dal lettore: «che è sta roba»)
      await aspetta(1500);
      const dopo = await d.p.evaluate(() => ({ tasti: [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "🖼 Copertine dal catalogo").length, volumi: document.querySelectorAll("img[src^='blob:']").length }));
      if (dopo.tasti !== 1 || dopo.volumi < 3) throw new Error(`dopo le copertine: ${dopo.tasti} tasti e ${dopo.volumi} copertine sullo scaffale`);
      const stato = await d.p.evaluate(async (ids) => {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
        const colore = async (id) => {
          const c = await new Promise((ok) => { const r = db.transaction("covers").objectStore("covers").get(id); r.onsuccess = () => ok(r.result); });
          const b = await createImageBitmap(c);
          const t = new OffscreenCanvas(b.width, b.height).getContext("2d");
          t.drawImage(b, 0, 0);
          const [r, g, bl] = t.getImageData(b.width >> 1, b.height >> 1, 1, 1).data;
          return r > 150 && g > 150 && bl < 80 ? "gialla" : r > 150 && g < 80 ? "rossa" : bl > 150 && r < 80 ? "blu" : g > 130 && r < 80 ? "verde" : "grigia";
        };
        return Promise.all([1, 2, 3].map(async (n) => `${n}:${await colore(ids[n])}${localStorage.getItem(`bc_cov_mano_${ids[n]}`) === "1" ? " a mano" : ""}`));
      }, ids);
      const atteso = "1:gialla a mano,2:grigia,3:verde a mano";
      if (stato.join() !== atteso) throw new Error(`copertine: ${stato.join()} (attese ${atteso})`);
      const chieste = [...domande].sort().join();
      if (chieste !== "/works/OL8694262W/editions.json,/works/OL8694263W/editions.json,/works/OL8694264W/editions.json,Monster vol") throw new Error(`domande al catalogo: ${chieste}`);
      return { guasti: d.guasti, nota: `${stato.join(", ")}; una ricerca e un'edizione per volume` };
    },
  },
  {
    // segnalato dal lettore con la sua raccolta di JoJo numerata come in
    // Giappone (108 volumi, tre copertine): «come mai alcune copertine non me
    // le trovi mai?». Il catalogo li tiene col titolo giapponese: il nome si
    // impara dalle edizioni e si cerca anche cosi' (risposte vere, nei test)
    nome: "le copertine di una raccolta col nome giapponese che il catalogo insegna: JoJo numerato come in Giappone",
    async fai({ browser }) {
      const domande = [];
      const catalogo = (url) => {
        const u = new URL(url);
        const q = u.searchParams;
        if (/editions\.json/.test(url)) return { entries: [] };
        domande.push(q.get("title") ? "nome del lettore" : q.get("q"));
        if (q.get("title")) return { docs: jojoPerAutore, numFound: jojoPerAutore.length };
        return q.get("q") === "ジョジョの奇妙な冒険" ? { docs: jojoGiapponese, numFound: jojoGiapponese.length } : { docs: [] };
      };
      const copertine = () => png(300, 450, [200, 30, 30]);
      const J = "JoJo's Bizarre Adventure";
      const semina = (J) => {
        if (localStorage.getItem("bc_books")) return;
        localStorage.setItem("bc_books", JSON.stringify([20, 21].map((n) => ({ id: `jj${n}`, title: `Jojo's Bizarre Adventure, Tome ${n}`, author: "Hirohiko Araki", saga: J, sagaOrder: n, fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: n }))));
        localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));
      };
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${semina})(${JSON.stringify(J)});`, catalogo, copertine });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.getByRole("button", { name: /^JoJo/ }).first().click();
      await d.p.getByRole("button", { name: "🖼 Copertine dal catalogo" }).click();
      await finche(() => d.p.getByRole("button", { name: "Volume 21: copertina 1" }).count(), 10000, "il volume 21 non ha la sua copertina");
      if (!(await d.p.getByRole("button", { name: "Volume 20: copertina 1" }).count())) throw new Error("il volume 20 non ha la sua copertina");
      if (domande.join(" | ") !== `nome del lettore | ${J} vol | ジョジョの奇妙な冒険`) throw new Error(`domande al catalogo: ${domande.join(" | ")}`);
      return { guasti: d.guasti, nota: `domande: ${domande.join(" → ")}; i volumi 20 e 21 coi loro titoli giapponesi` };
    },
  },
  {
    // dopo i JoJo in giapponese, il lettore: «puoi fare in modo che non
    // ricapiti anche con altri manga o fumetti?». Dal tablet entrano un
    // fumetto con la scheda ComicInfo in giapponese e un ePub col titolo in
    // giapponese: tengono il nome del file, senza l'autore illeggibile, e la
    // collana giapponese non diventa una raccolta
    nome: "un fumetto e un ePub coi dati in giapponese entrano col nome del file",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET });
      const info = `<?xml version="1.0"?><ComicInfo><Title>ワンピース 1 ROMANCE DAWN</Title><Series>ワンピース</Series><Number>1</Number><Writer>尾田栄一郎</Writer><Manga>YesAndRightToLeft</Manga></ComicInfo>`;
      await importa(d.p, "One Piece v01.cbz", await fumetto({ info }), "application/zip");
      await importa(d.p, "Il castello errante di Howl.epub", await epub({ titolo: "ハウルの動く城", autore: "宮崎駿" }), "application/epub+zip");
      const libri = (await libriDi(d.p)).map((b) => `${b.title}|${b.author}|${b.saga || ""}|${b.sagaOrder ?? ""}|${b.tipo || ""}`).sort();
      const attesi = ["Il castello errante di Howl|||", "One Piece v01||One Piece|1|manga"].map((x) => (x.split("|").length === 4 ? `${x}|` : x));
      if (libri.join(" / ") !== attesi.join(" / ")) throw new Error(`le schede: ${libri.join(" / ")}`);
      return { guasti: d.guasti, nota: libri.join(" / ") };
    },
  },
  {
    // segnalato dal lettore con la scheda del primo JoJo aggiunta da
    // Hardcover: «ジョジョの奇妙な冒険 1 侵略者ディオ», «come mai i titoli sono
    // cosi'?». Nella raccolta aperta l'elenco dei titoli leggibili (dati veri
    // di Hardcover del 14 novembre), e si cambia solo quel che resta spuntato
    nome: "i titoli giapponesi di una raccolta si propongono leggibili, e si cambia solo quel che resta spuntato",
    async fai({ browser }) {
      const semina = () => {
        if (localStorage.getItem("bc_books")) return;
        localStorage.setItem("bc_hardcover_key", "hc_pat_prova");
        const t = { 1: "ジョジョの奇妙な冒険 1 侵略者ディオ", 20: "ジョジョの奇妙な冒険 20 爆弾仕かけのオレンジ", 81: "スティール・ボール・ラン 1" };
        localStorage.setItem("bc_books", JSON.stringify(Object.entries(t).map(([n, title]) => ({ id: `jj${n}`, title, author: "Hirohiko Araki", saga: "JoJo's Bizarre Adventure", sagaOrder: Number(n), fileType: "nessuno", fileTolto: true, tipo: "manga", addedAt: Number(n) }))));
        localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));
      };
      const libro = (position, id, title, users_count, code3) => ({ position, book: { id, title, release_year: 2000, release_date: "2000-01-01", users_count, contributions: [{ author: { name: "Hirohiko Araki" } }], default_physical_edition: { language: { code3 } } } });
      const domande = [];
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: semina,
        hardcover: async ({ query, variables }) => {
          domande.push(/query_type: "Series"/.test(query) ? `serie ${variables.q}` : /query_type: "Book"/.test(query) ? "copertina" : `libri ${variables.id}`);
          if (/query_type: "Series"/.test(query)) return { data: { search: { results: { hits: [{ document: { id: "11127", name: "JoJo’s Bizarre Adventure", readers_count: 900 } }, { document: { id: "167760", name: "JoJo's Bizarre Adventure", readers_count: 2 } }] } } } };
          if (/series_by_pk/.test(query) && variables.id === 11127)
            return { data: { series_by_pk: { id: 11127, name: "JoJo’s Bizarre Adventure", book_series: [
              libro(1, 1, "Jojo's Bizarre Adventure, Tome 1: Dio, L'envahisseur", 7, "fre"),
              libro(1, 2, "ジョジョの奇妙な冒険 1 侵略者ディオ", 15, "jpn"),
              libro(20, 3, "ジョジョの奇妙な冒険 20 爆弾仕かけのオレンジ", 4, "jpn"),
              libro(81, 4, "スティール・ボール・ラン 1", 40, "eng"),
              libro(81, 5, "JoJo’s Bizarre Adventure: Part 7 — Steel Ball Run, Vol. 1", 6, "eng"),
            ] } } };
          return { data: {} };
        },
      });
      const { p } = d;
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: /^JoJo/ }).first().click();
      await p.getByRole("button", { name: "🔤 3 titoli in un altro alfabeto" }).click();
      const riga = (t) => p.locator("label", { hasText: t });
      await finche(() => riga("→ Jojo's Bizarre Adventure, Tome 1: Dio, L'envahisseur").count(), 8000, "il titolo francese del primo volume non si propone");
      if (!(await riga("→ JoJo’s Bizarre Adventure: Part 7 — Steel Ball Run, Vol. 1").count())) throw new Error("per lo Steel Ball Run non si propone il titolo inglese");
      if (!(await riga("→ JoJo's Bizarre Adventure, Vol. 20").count())) throw new Error("il volume che ha solo il giapponese non prende il nome della raccolta col numero");
      await riga("→ JoJo's Bizarre Adventure, Vol. 20").getByRole("checkbox").uncheck();
      await p.getByRole("button", { name: "🔤 Cambia 2 titoli" }).click();
      await finche(async () => (await libriDi(p)).some((b) => b.id === "jj1" && /Tome 1/.test(b.title)), 5000, "il titolo non cambia");
      const titoli = (await libriDi(p)).sort((a, b) => a.sagaOrder - b.sagaOrder).map((b) => b.title).join(" | ");
      if (titoli !== "Jojo's Bizarre Adventure, Tome 1: Dio, L'envahisseur | ジョジョの奇妙な冒険 20 爆弾仕かけのオレンジ | JoJo’s Bizarre Adventure: Part 7 — Steel Ball Run, Vol. 1") throw new Error(`i titoli: ${titoli}`);
      const timbrate = await p.evaluate(() => ["jj1", "jj20", "jj81"].map((id) => !!localStorage.getItem(`bc_sch_${id}`)).join());
      if (timbrate !== "true,false,true") throw new Error(`le schede timbrate: ${timbrate}`);
      await finche(() => p.getByRole("button", { name: "🔤 Un titolo in un altro alfabeto" }).count(), 5000, "il tasto non conta quel che resta");
      return { guasti: d.guasti, nota: `domande: ${domande.join(" → ")}; ${titoli}` };
    },
  },
  {
    // chiesto dal lettore dopo Monster: «nella manutenzione un tasto in cui
    // scelgo la raccolta o il libro e gli chiedo di mettermi la copertina
    // corretta». Un libro per titolo e autore, poi una raccolta
    nome: "dalla Manutenzione la copertina dal catalogo per un libro scelto e per una raccolta scelta",
    async fai({ browser }) {
      const catalogo = (url) => {
        const q = new URL(url).searchParams;
        const u = new URL(url).pathname;
        if (u === "/works/OL1W/editions.json") return { entries: [{ covers: [555], publishers: ["Mondadori"] }, { covers: [556], publishers: ["Einaudi"] }] };
        if (u === "/works/OL8694262W/editions.json") return { entries: [{ covers: [863480], publishers: ["VIZ Media LLC"] }] };
        if (u === "/works/OL8694263W/editions.json") return { entries: [{ covers: [764859], publishers: ["VIZ Media"] }] };
        if (/editions\.json/.test(u)) return { entries: [] };
        if (q.get("title") === "La nebbia") return { docs: [{ key: "/works/OL1W", title: "La nebbia", author_name: ["Autore di Prova"], cover_i: 555 }] };
        return q.get("q") === "Monster vol" ? { docs: catalogoMonster } : { docs: [] };
      };
      const COLORI = { 555: [30, 170, 60], 556: [220, 200, 30], 863480: [30, 60, 200], 764859: [200, 30, 30] };
      const copertine = (url) => {
        const n = Number(url.match(/\/id\/(\d+)-/)?.[1]);
        return COLORI[n] ? png(300, 450, COLORI[n]) : null;
      };
      const d = await dispositivo(browser, { misura: TABLET, catalogo, copertine });
      await importa(d.p, "La nebbia.epub", await epub(), "application/epub+zip");
      for (const n of [1, 2]) await importa(d.p, `Monster v0${n}.cbz`, await fumetto({ prima: png(300, 450, [126 + n, 128, 128]) }), "application/zip");
      const libri = await libriDi(d.p);
      const id = (t) => libri.find((b) => b.title === t)?.id;
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🖼 Copertina dal catalogo" }).click();
      const campo = d.p.getByRole("searchbox", { name: "Raccolta o libro di cui cercare la copertina" });
      await campo.fill("nebbia");
      await d.p.getByRole("button", { name: /^📖 La nebbia/ }).click();
      await finche(() => d.p.getByRole("button", { name: "La nebbia: Einaudi" }).count(), 10000, "le copertine del libro non arrivano");
      await d.p.getByRole("button", { name: "La nebbia: Einaudi" }).click();
      await d.p.getByRole("button", { name: "🖼 Metti la copertina" }).click();
      await finche(() => testoAvviso(d.p, /^🖼 Una copertina dal catalogo$/), 10000, "non dice di aver messo la copertina del libro");
      // chiuso il giro, di nuovo il campo: la raccolta
      await campo.fill("monster");
      await d.p.getByRole("button", { name: /^📚 Monster · 2 volumi/ }).click();
      await finche(() => d.p.getByRole("button", { name: "Tutte VIZ Media LLC (2)" }).count(), 10000, "le edizioni della raccolta non arrivano");
      await d.p.getByRole("button", { name: "Tutte VIZ Media LLC (2)" }).click();
      await d.p.getByRole("button", { name: "🖼 Metti le 2 copertine" }).click();
      await finche(() => testoAvviso(d.p, /^🖼 2 copertine dal catalogo$/), 10000, "non dice di aver messo le copertine della raccolta");
      const sborda = await d.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (sborda > 0) throw new Error(`la Manutenzione sborda di ${sborda}px`);
      const stato = await d.p.evaluate(async (ids) => {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
        return Promise.all(ids.map(async (id) => {
          const c = await new Promise((ok) => { const r = db.transaction("covers").objectStore("covers").get(id); r.onsuccess = () => ok(r.result); });
          const b = await createImageBitmap(c);
          const t = new OffscreenCanvas(b.width, b.height).getContext("2d");
          t.drawImage(b, 0, 0);
          const [r, g, bl] = t.getImageData(b.width >> 1, b.height >> 1, 1, 1).data;
          return (r > 150 && g > 150 && bl < 80 ? "gialla" : r > 150 && g < 80 ? "rossa" : bl > 150 && r < 80 ? "blu" : g > 130 && r < 80 ? "verde" : "grigia") + (localStorage.getItem(`bc_cov_mano_${id}`) === "1" ? " a mano" : "");
        }));
      }, [id("La nebbia"), id("Monster v01"), id("Monster v02")]);
      const atteso = "gialla a mano,blu a mano,rossa a mano";
      if (stato.join() !== atteso) throw new Error(`copertine: ${stato.join()} (attese ${atteso})`);
      return { guasti: d.guasti, nota: `La nebbia ${stato[0]}, Monster v01 ${stato[1]}, v02 ${stato[2]}` };
    },
  },
  {
    // chiesto dal lettore con «Malazan Book of the Fallen» aperta: «mi
    // permetti di rinominare una raccolta?». Il nome nuovo va su tutti i
    // volumi e la raccolta resta aperta; un nome gia' di un'altra le unisce
    nome: "una raccolta si rinomina dalla raccolta aperta, e un nome gia' usato la unisce all'altra",
    async fai({ browser }) {
      const raccolte = () => localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${raccolte})();` });
      for (const [nome, n] of [["Kingdom", 1], ["Kingdom", 2], ["Monster", 1]])
        await importa(d.p, `${nome} v0${n}.cbz`, await fumetto({ prima: png(60, 90, [100 + n, nome.charCodeAt(0), 50]) }), "application/zip");
      const rinomina = async (da, a) => {
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByRole("button", { name: new RegExp(`^${da}`) }).first().click();
        await d.p.getByRole("button", { name: "✏ Rinomina raccolta" }).click();
        await d.p.getByRole("textbox", { name: "Nome nuovo della raccolta" }).fill(a);
      };
      await rinomina("Kingdom", "Regno");
      await d.p.getByRole("button", { name: "Rinomina", exact: true }).click();
      await finche(() => testoAvviso(d.p, /^«Kingdom» ora si chiama «Regno»$/), 8000, "non dice il nome nuovo");
      const saghe = async () => (await libriDi(d.p)).map((b) => b.saga).sort().join();
      if ((await saghe()) !== "Monster,Regno,Regno") throw new Error(`dopo la rinomina: ${await saghe()}`);
      // un nome gia' di un'altra raccolta: il tasto lo dice, e le unisce
      await rinomina("Monster", "regno");
      await d.p.getByRole("button", { name: "Unisci a «Regno»" }).click();
      await finche(() => testoAvviso(d.p, /^«Monster» unita a «Regno»$/), 8000, "non dice dell'unione");
      if ((await saghe()) !== "Regno,Regno,Regno") throw new Error(`dopo l'unione: ${await saghe()}`);
      const sborda = await d.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (sborda > 0) throw new Error(`la raccolta sborda di ${sborda}px`);
      return { guasti: d.guasti, nota: "Kingdom → Regno, Monster unita a Regno" };
    },
  },
  {
    // chiesto dal lettore con due raccolte «JoJo's Bizarre Adventure» sullo
    // scaffale: «mi permetti di cancellare direttamente una raccolta?».
    // Sciolta, i volumi restano senza raccolta e non ci tornano da soli;
    // eliminata, le schede e i file se ne vanno, dopo due conferme
    nome: "una raccolta si scioglie (i volumi restano, e non ci tornano) o si elimina coi suoi volumi, dopo la conferma",
    async fai({ browser }) {
      const raccolte = () => localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${raccolte})();` });
      for (const [nome, n] of [["Kingdom", 1], ["Kingdom", 2], ["Monster", 1], ["Monster", 2], ["Monster", 3]])
        await importa(d.p, `${nome} v0${n}.cbz`, await fumetto({ prima: png(60, 90, [100 + n, nome.charCodeAt(0), 50]) }), "application/zip");
      const prima = await libriDi(d.p);
      const ids = (saga) => prima.filter((b) => b.saga === saga).map((b) => b.id);
      if (ids("Kingdom").length !== 2 || ids("Monster").length !== 3) throw new Error(`le raccolte non sono nate: ${JSON.stringify(prima.map((b) => [b.title, b.saga]))}`);
      const apri = async (nome) => {
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByRole("button", { name: new RegExp(`^${nome}`) }).first().click();
        await d.p.getByRole("button", { name: "🗑 Elimina raccolta" }).click();
      };
      // sciolta
      await apri("Kingdom");
      await d.p.getByRole("button", { name: "Sciogli: i volumi restano, senza raccolta" }).click();
      await finche(() => testoAvviso(d.p, /^«Kingdom» sciolta: i 2 volumi restano/), 8000, "non dice che la raccolta e' sciolta");
      // la ricarica rifa' il giro delle saghe: i volumi non ci tornano
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await aspetta(2500);
      const sciolti = (await libriDi(d.p)).filter((b) => ids("Kingdom").includes(b.id));
      if (sciolti.length !== 2 || sciolti.some((b) => b.saga || !b.sagaTolta)) throw new Error(`dopo la ricarica: ${JSON.stringify(sciolti.map((b) => [b.title, b.saga, b.sagaTolta]))}`);
      // eliminata: prima la scelta, poi la domanda che dice quanti
      await apri("Monster");
      await d.p.getByRole("button", { name: "🗑 Elimina i 3 volumi" }).click();
      const domanda = await finche(() => testoAvviso(d.p, /^Elimino 3 volumi di «Monster», e il file di 3 da questo dispositivo\?/), 5000, "la conferma non dice quanti volumi e quanti file");
      if (!(await libriDi(d.p)).some((b) => b.saga === "Monster")) throw new Error("prima del si' e' gia' sparito qualcosa");
      await d.p.getByRole("button", { name: "Sì, elimina" }).click();
      await finche(() => testoAvviso(d.p, /^«Monster» eliminata: 3 volumi/), 8000, "non dice di aver eliminato");
      const dopo = await d.p.evaluate(async (via) => {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
        const chiavi = await new Promise((ok) => { const r = db.transaction("files").objectStore("files").getAllKeys(); r.onsuccess = () => ok(r.result); });
        return { libri: JSON.parse(localStorage.getItem("bc_books") || "[]").length, file: chiavi.filter((k) => via.includes(k)).length, altri: chiavi.length };
      }, ids("Monster"));
      if (dopo.libri !== 2 || dopo.file !== 0 || dopo.altri !== 2) throw new Error(`dopo l'eliminazione: ${JSON.stringify(dopo)}`);
      const sborda = await d.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (sborda > 0) throw new Error(`la raccolta sborda di ${sborda}px`);
      return { guasti: d.guasti, nota: `Kingdom sciolta e rimasta sciolta dopo la ricarica; «${domanda.slice(0, 60)}…», poi Monster via coi suoi 3 file` };
    },
  },
  {
    // segnalato dal lettore con la foto dello scaffale di Kingdom: dal volume
    // 10 la prima pagina e' la sovraccoperta giapponese aperta, 800×543, e
    // sullo scaffale c'erano il dorso e il codice a barre. Manga e' segnato
    // il solo primo volume (senza file qui): gli altri lo sono per la saga
    nome: "la sovraccoperta aperta di un manga mostra il fronte a sinistra, quella di un fumetto a destra, sullo scaffale e nella scheda",
    async fai({ browser }) {
      const semina = () => {
        if (localStorage.getItem("bc_books")) return;
        localStorage.setItem("bc_books", JSON.stringify([{ id: "k1", title: "Kingdom v01", saga: "Kingdom", sagaOrder: 1, fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 1 }]));
      };
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${semina})();` });
      // fronte del manga rosso, dorso grigio, retro blu; il fumetto al contrario
      const ROSSO = [200, 30, 30], GRIGIO = [128, 128, 128], BLU = [30, 60, 200], VERDE = [30, 170, 60];
      await importa(d.p, "Kingdom v10.cbz", await fumetto({ prima: pngFasce(800, 543, [[348, ROSSO], [452, GRIGIO], [800, BLU]]) }), "application/zip");
      await importa(d.p, "Spawn v01.cbz", await fumetto({ prima: pngFasce(800, 543, [[348, BLU], [452, GRIGIO], [800, VERDE]]) }), "application/zip");
      const libri = await libriDi(d.p);
      const k10 = libri.find((b) => b.title === "Kingdom v10");
      if (k10?.saga !== "Kingdom" || k10.tipo) throw new Error(`Kingdom v10 non e' entrato nella saga senza tipo suo: ${JSON.stringify(k10)}`);
      // il colore al centro dell'immagine, e le sue proporzioni
      const guarda = (via = []) =>
        d.p.evaluate(async (via) => {
          const out = [];
          for (const img of document.querySelectorAll("img")) {
            if (!img.src.startsWith("blob:") || !img.naturalWidth || via.includes(img.src)) continue;
            const t = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext("2d");
            t.drawImage(img, 0, 0);
            const [r, g, b] = t.getImageData(img.naturalWidth >> 1, img.naturalHeight >> 1, 1, 1).data;
            const colore = r > 150 && g < 80 ? "rosso" : b > 150 && r < 80 ? "blu" : g > 130 && r < 80 ? "verde" : "grigio";
            out.push(`${colore} ${img.naturalWidth < img.naturalHeight ? "in piedi" : "sdraiata"}`);
          }
          return out.sort().join(", ");
        }, via);
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const scaffale = await finche(async () => { const v = await guarda(); return v.split(", ").length === 2 && v; }, 15000, "sullo scaffale non ci sono le due copertine");
      const miniature = await d.p.evaluate(() => [...document.querySelectorAll("img")].map((i) => i.src));
      if (scaffale !== "rosso in piedi, verde in piedi") throw new Error(`sullo scaffale: ${scaffale} (attesi il fronte rosso di Kingdom e quello verde di Spawn)`);
      // la scheda mostra la copertina intera (un indirizzo nuovo): anche li' il fronte
      await d.p.getByText("Kingdom v10").first().click();
      const scheda = await finche(() => guarda(miniature), 8000, "la scheda non mostra la copertina");
      if (scheda !== "rosso in piedi") throw new Error(`nella scheda di Kingdom v10: ${scheda}`);
      // la copertina salvata resta la pagina com'e' (si ritaglia quando si mostra)
      const salvata = await d.p.evaluate(async (id) => {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
        const c = await new Promise((ok) => { const r = db.transaction("covers").objectStore("covers").get(id); r.onsuccess = () => ok(r.result); });
        const b = await createImageBitmap(c);
        return `${b.width}×${b.height}`;
      }, k10.id);
      if (salvata !== "800×543") throw new Error(`la copertina salvata e' stata cambiata: ${salvata}`);
      return { guasti: d.guasti, nota: `scaffale: ${scaffale}; scheda: ${scheda}; salvata ${salvata}` };
    },
  },
  {
    // chiesto dal lettore, con la foto del pannello: «The World of Elan che
    // comprende diverse saghe scritta da Michael J. Sullivan come mai non le
    // riconosce ma le vede solo come saghe singole a parte?»
    nome: "«The World of Elan»: per nome il mondo intero nella raccolta «The World of Elan», e i libri gia' sullo scaffale ci tornano da «Saghe da sistemare» con le serie della guida",
    async fai({ browser }) {
      // la biblioteca della foto del lettore: le Leggende come raccolta, con
      // dentro The Rise and Fall e le Cronache; le Rivelazioni a parte
      const S = "Michael J. Sullivan";
      const r = (id, title, saga, series, sagaOrder) => ({ id, title, author: S, saga, series, sagaOrder, fileType: "nessuno", fileTolto: true, addedAt: 1 });
      const libri = [
        r("e1", "The Crown Conspiricy", "The Riyria Revelations", "", 1),
        r("e2", "Avempartha", "The Riyria Revelations", "", 2),
        r("l1", "Age of Myth", "The Legends of the First Empire", "", 1),
        r("l2", "Age of Swords", "The Legends of the First Empire", "", 2),
        r("n1", "Nolyn", "The Legends of the First Empire", "The Rise and Fall", 1),
        r("c1", "The Crown Tower", "The Legends of the First Empire", "The Riyria Chronicles", 1),
      ];
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});`,
      });
      const { p } = d;
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: "📥 Senza file" }).click();
      await p.getByRole("textbox", { name: "Nome della saga" }).fill("The World of Elan");
      await p.getByRole("button", { name: "🔍 Cerca i libri" }).click();
      await finche(() => p.getByText(/tutte le guide dell'app di questo mondo/).count(), 5000, "«The World of Elan» non e' un mondo dell'app");
      const raccolta = await p.getByRole("combobox", { name: "Raccolta" }).inputValue();
      if (raccolta !== "The World of Elan") throw new Error(`la raccolta proposta non e' «The World of Elan»: «${raccolta}»`);
      const gia = await p.getByText("✓ è già sullo scaffale").count();
      if (gia !== 6) throw new Error(`gia' sullo scaffale: ${gia} invece dei sei del lettore`);
      for (const t of ["Age of Myth", "The Crown Tower", "Nolyn", "Drumindor"]) if (!(await p.getByText(t, { exact: true }).count())) throw new Error(`nel mondo manca «${t}»`);
      await p.getByRole("button", { name: "Chiudi", exact: true }).click();

      // e quelli gia' sullo scaffale si propongono, riga per riga
      await p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await p.getByRole("button", { name: "📚 Saghe da sistemare" }).click();
      await finche(() => p.getByText("The World of Elan · Legends of the First Empire · n. 1").count(), 5000, "Age of Myth non si propone in «The World of Elan»");
      if ((await libriDi(p)).find((b) => b.id === "l1").saga !== "The Legends of the First Empire") throw new Error("la saga si e' riscritta prima del tocco");
      await p.getByRole("button", { name: "Sistema 6" }).click();
      const scaffale = async () =>
        (await libriDi(p))
          .map((b) => `${b.title}=${b.saga}/${b.series}/${b.sagaOrder}`)
          .sort()
          .join(" | ");
      const atteso = [
        "Age of Myth=The World of Elan/Legends of the First Empire/1",
        "Age of Swords=The World of Elan/Legends of the First Empire/2",
        "Avempartha=The World of Elan/The Riyria Revelations/2",
        "Nolyn=The World of Elan/The Rise and Fall/1",
        "The Crown Conspiricy=The World of Elan/The Riyria Revelations/1",
        "The Crown Tower=The World of Elan/The Riyria Chronicles/1",
      ].join(" | ");
      await finche(async () => (await scaffale()) === atteso, 5000, `lo scaffale non e' in «The World of Elan» con le serie della guida`).catch(async (e) => {
        throw new Error(`${e.message}: ${await scaffale()}`);
      });
      return { guasti: d.guasti, nota: `per nome in «${raccolta}»; sistemati sei libri nelle quattro serie` };
    },
  },
  {
    // chiesto dal lettore: «ho dei problemi con Covenant, Enderverse che ha
    // Ender Saga a parte». Le sue schede, sparse in cinque raccolte: «Saghe
    // da sistemare» le porta in «Thomas Covenant» ed «Enderverse», con la
    // serie e il numero del mondo
    nome: "Thomas Covenant e l'Enderverse: da «Saghe da sistemare» i volumi sparsi tornano nelle raccolte del lettore, con la serie e il numero del mondo",
    async fai({ browser }) {
      const r = (id, title, author, saga, series, sagaOrder) => ({ id, title, author, saga, series, sagaOrder, fileType: "epub", fileTolto: true, addedAt: 1 });
      const D = "Stephen R. Donaldson";
      const C = "Orson Scott Card";
      const libri = [
        r("lfb", "Lord Foul's Bane", D, "The Last Chronicles of Thomas Covenant", "", 1),
        r("ld", "The Last Dark", D, "The Complete Chronicles of Thomas Covenant", "", 4),
        r("wl", "The Wounded Land", D, "The 2nd Chronicles of Thomas Covenant", "", 1),
        r("eg", "Ender's Game", C, "Ender Saga", "The Ender Quintet", 1),
        r("eie", "Ender in Exile", C, "Ender Saga", "The Ender Quintet", 5),
        r("es", "Ender's Shadow", C, "Enderverse", "", 5),
      ];
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});`,
      });
      const { p } = d;
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await p.getByRole("button", { name: "📚 Saghe da sistemare" }).click();
      await finche(() => p.getByText("Enderverse · The Ender Quintet · n. 11").count(), 5000, "Ender in Exile non si propone all'undicesimo dell'Enderverse");
      await p.getByRole("button", { name: "Sistema 6" }).click();
      const scaffale = async () =>
        (await libriDi(p))
          .map((b) => `${b.title}=${b.saga}/${b.series}/${b.sagaOrder}`)
          .sort()
          .join(" | ");
      const atteso = [
        "Ender in Exile=Enderverse/The Ender Quintet/11",
        "Ender's Game=Enderverse/The Ender Quintet/1",
        "Ender's Shadow=Enderverse/The Shadow Series/5",
        "Lord Foul's Bane=Thomas Covenant/The Chronicles of Thomas Covenant the Unbeliever/1",
        "The Last Dark=Thomas Covenant/The Last Chronicles of Thomas Covenant/10",
        "The Wounded Land=Thomas Covenant/The Second Chronicles of Thomas Covenant/4",
      ].join(" | ");
      await finche(async () => (await scaffale()) === atteso, 5000, "le schede non tornano nelle due raccolte").catch(async (e) => {
        throw new Error(`${e.message}: ${await scaffale()}`);
      });
      return { guasti: d.guasti, nota: "sei schede da cinque raccolte a due, con la serie e il numero del mondo" };
    },
  },
  {
    // i ritocchi al tema (il lettore: «sì, fai i ritocchi al tema»): dopo
    // «Libera spazio» quasi ogni copertina portava il segno «senza ebook»,
    // e un segno su tutte non dice niente. Si segna l'eccezione: il libro
    // che il file ce l'ha qui. E il motto sta solo sull'Ingresso
    nome: "quasi tutti senza ebook: sul dorso si segna il libro che il file ce l'ha qui, e il motto sta solo sull'Ingresso",
    async fai({ browser }) {
      const libri = ["La nebbia", "Il bosco", "Il faro"].map((title, i) => ({ id: `s${i}`, title, author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: i + 1 }));
      const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});` });
      const { p } = d;
      await p.goto(URL_APP);
      await finche(() => p.locator("header p").count(), 8000, "sull'Ingresso il motto non c'e'");
      await importa(p, "Il ponte.epub", await epub({ titolo: "Il ponte" }), "application/epub+zip");
      const qui = p.locator('span[title="Il file è su questo dispositivo: si apre"]');
      await finche(async () => (await qui.count()) === 1, 10000, "il libro col file qui non porta il suo segno");
      const tolti = await p.locator(`span[title="Tieni la scheda, non l'ebook"]`).count();
      if (tolti) throw new Error(`${tolti} dorsi portano ancora il segno «senza ebook», che qui e' la norma`);
      const parola = (await qui.first().textContent()).trim();
      if (parola !== "qui") throw new Error(`il segno dice «${parola}»`);
      const motto = await p.locator("header p").count();
      if (motto) throw new Error("il motto sta anche in Libreria");
      return { guasti: d.guasti, nota: "tre schede senza ebook senza segno, «qui» su quella col file" };
    },
  },
  {
    // segnalato con la fotografia del tablet («Pirane / si», «Garde / ns
    // of»), e il lettore: «sì, sistema i dorsi disegnati». Alla sua misura la
    // scrittura è ×1,5 e la colonna no: ventidue dorsi su ventinove avevano
    // una parola spezzata, e la terza riga usciva dal fondo. Ora il titolo si
    // misura sul suo riquadro, col carattere vero
    nome: "sul tablet i dorsi disegnati non spezzano le parole, e il titolo sta nel suo riquadro",
    async fai({ browser }) {
      const titoli = ["Piranesi", "Gardens of the Moon", "Kagurabachi, Vol. 1", "Morty l'apprendista", "Il colore della magia", "Guida galattica per gli autostoppisti", "The Unremembered Empire", "Oathbringer"];
      const libri = titoli.map((title, i) => ({ id: `d${i}`, title, author: i % 2 ? "Takeru Hokazono" : "Terry Pratchett", saga: "Dorsi", sagaOrder: i + 1, fileType: "nessuno", fileTolto: true, addedAt: i + 1 }));
      const guasti = [];
      const guarda = (p) =>
        p.evaluate(() =>
          [...document.querySelectorAll("div")]
            .filter((x) => x.style.webkitLineClamp === "5" && x.firstChild)
            .map((t) => {
              const nodo = t.firstChild;
              const spezzate = [...nodo.textContent.matchAll(/\S+/g)].filter((m) => {
                const r = document.createRange();
                r.setStart(nodo, m.index);
                r.setEnd(nodo, m.index + m[0].length);
                return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1;
              });
              const autore = t.parentElement.lastElementChild;
              return { titolo: nodo.textContent, corpo: parseFloat(getComputedStyle(t).fontSize), autore: parseFloat(getComputedStyle(autore).fontSize), spezzate: spezzate.map((m) => m[0]), tagliato: t.scrollHeight > t.clientHeight + 1 };
            })
        );
      // `tardi`: il carattere dei titoli arriva dopo il primo disegno, e le
      // misure prese col carattere di ripiego si devono rifare
      const prova = async (quale, dove, tardi) => {
        const d = await dispositivo(quale, { misura: TABLET, prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});` });
        const { p } = d;
        if (tardi)
          await d.ctx.route(/cormorant/i, async (route) => {
            await new Promise((ok) => setTimeout(ok, 600));
            await route.continue();
          });
        await p.goto(`${URL_APP}?apri=libreria`);
        await finche(async () => (await guarda(p)).length === titoli.length, 10000, `${dove}: i dorsi disegnati non ci sono`);
        await caratteriPronti(p);
        const dorsi = await guarda(p);
        const guai = dorsi.filter((x) => x.spezzate.length || x.tagliato);
        if (guai.length) throw new Error(`${dove}: dorsi con una parola spezzata o tagliati: ${guai.map((x) => `«${x.titolo}» a ${x.corpo} px${x.spezzate.length ? ` (${x.spezzate})` : " (tagliato)"}`).join(", ")}`);
        const piccoli = dorsi.filter((x) => x.corpo < 11);
        if (piccoli.length) throw new Error(`${dove}: titoli troppo piccoli: ${piccoli.map((x) => `«${x.titolo}» ${x.corpo}`).join(", ")}`);
        const grossi = dorsi.filter((x) => x.autore > x.corpo);
        if (grossi.length) throw new Error(`${dove}: l'autore più grosso del titolo: ${grossi.map((x) => `«${x.titolo}» ${x.autore} su ${x.corpo}`).join(", ")}`);
        const corto = dorsi.find((x) => x.titolo === "Piranesi");
        if (corto.corpo < 21) throw new Error(`${dove}: «Piranesi» è rimpicciolito senza motivo: ${corto.corpo} px`);
        guasti.push(...d.guasti);
        return dorsi.map((x) => x.corpo).join(" ");
      };
      const lisce = await prova(browser, "lettere lisce", false);
      const tardive = await prova(browser, "carattere in ritardo", true);
      if (tardive !== lisce) throw new Error(`col carattere arrivato dopo i corpi non sono quelli di sempre: ${tardive} invece di ${lisce}`);
      // dove le lettere si aggiustano al pixel (il browser della CI) le parole
      // sono più larghe della tavola: lì comanda la misura del browser
      const altro = await lanciaBrowser(["--font-render-hinting=full"]);
      if (!altro.browser) throw new Error(`il browser con le lettere aggiustate non parte: ${altro.saltato}`);
      try {
        const aggiustate = await prova(altro.browser, "lettere aggiustate al pixel", false);
        return { guasti, nota: `lisce ${lisce} · aggiustate ${aggiustate}` };
      } finally {
        await altro.browser.close();
      }
    },
  },
  {
    // chiesto dal lettore: «il nas proprio come nas locale», «vorrei leggere
    // anche fuori casa». Il NAS su un'altra origine, come il nginx di
    // docs/NAS.md dietro Tailscale: l'indirizzo nelle Impostazioni, il
    // controllo, e «Apri» su un libro senza file qui lo prende da li'
    nome: "il NAS: l'indirizzo nelle Impostazioni, il controllo trova i libri, e un libro senza file qui si prende dal NAS e si apre",
    async fai({ browser }) {
      const nas = await avviaNas(PORTA_NAS, { file: { "book-companion/Libri/La nebbia.epub": await epub(), "book-companion/Fumetti/Racconti/Racconti 01.cbz": await fumetto() } });
      try {
        const libri = [{ id: "nb", title: "La nebbia", author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: 1 }];
        // il secondo volume e' in lettura: la sua serie si prepara per prima
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r2", "reading"));` });
        const { p } = d;
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("textbox", { name: "Indirizzo del NAS" }).fill(`http://localhost:${PORTA_NAS}/libri`);
        await p.getByRole("button", { name: "Salva e prova" }).click();
        const risponde = await finche(() => testoAvviso(p, /^Il NAS risponde/), 8000, "il NAS non risponde dalle Impostazioni");
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        const trovati = await finche(() => testoAvviso(p, /un libro della biblioteca ha il file sul NAS/), 8000, "il controllo del NAS non trova il libro");
        if (!/un file senza scheda/.test(trovati)) throw new Error(`il fumetto senza scheda non si dice: «${trovati}»`);
        // il libro senza file qui: la scheda dice «Apri dal NAS», non «Scegli il file», e lo prende dal NAS e lo apre
        await p.goto(`${URL_APP}?apri=libreria`);
        await p.getByText("La nebbia").first().click();
        await p.getByRole("button", { name: "📖 Apri dal NAS" }).click();
        await finche(
          async () => {
            for (const f of p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
            return false;
          },
          25000,
          "il libro preso dal NAS non si apre"
        );
        const scheda = (await libriDi(p)).filter((b) => b.title === "La nebbia");
        if (scheda.length !== 1 || scheda[0].fileTolto) throw new Error(`il file non e' tornato nella sua scheda: ${JSON.stringify(scheda)}`);
        return { guasti: d.guasti, nota: `«${risponde}» · ${nas.viste.filter((v) => v.endsWith(".epub")).length} richiesta del file` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // «Come mai non mi apre il fumetto?» (il lettore, con la foto di «⬇ Prendo
    // «Seed of Destruction» dal NAS…»): un volume grosso da un NAS lontano
    // scende per minuti, e l'avviso se ne andava dopo 4 secondi lasciando il
    // silenzio; un secondo tocco non faceva niente. Lo scaricamento si vede
    // finche' dura, col suo conto, e il secondo tocco lo dice.
    nome: "un fumetto grosso preso dal NAS lontano dice a che punto e' finche' scende, e poi si apre",
    async fai({ browser }) {
      const nas = await avviaNas(PORTA_NAS, { file: { "book-companion/Fumetti/Hellboy/Seed of Destruction.cbz": await fumettoGrosso(4) } });
      try {
        const libri = [{ id: "sod", title: "Seed of Destruction", author: "Mike Mignola", fileType: "cbz", fileTolto: true, addedAt: 1 }];
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_sod", "reading"), localStorage.setItem("bc_prog_sod", "0.3"));` });
        const { p } = d;
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("textbox", { name: "Indirizzo del NAS" }).fill(`http://localhost:${PORTA_NAS}/libri`);
        await p.getByRole("button", { name: "Salva e prova" }).click();
        await finche(() => testoAvviso(p, /^Il NAS risponde/), 8000, "il NAS non risponde dalle Impostazioni");
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => testoAvviso(p, /un libro della biblioteca ha il file sul NAS/), 8000, "il controllo del NAS non trova il libro");
        nas.goccia = { byte: 256 * 1024, ms: 400 };
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /Riprendi/ }).first().click();
        const stato = p.getByRole("status").filter({ hasText: "Seed of Destruction" });
        await stato.waitFor({ timeout: 5000 }).catch(() => {
          throw new Error("lo scaricamento dal NAS non si vede nella barra dei lavori");
        });
        await p.waitForTimeout(5500);
        const dopo = (await stato.innerText().catch(() => "")).replace(/\s+/g, " ");
        if (!/ [1-9][\d.]* (MB|GB) di /.test(dopo)) throw new Error(`a scaricamento in corso la barra non dice a che punto e': «${dopo}»`);
        await p.getByRole("button", { name: /Riprendi/ }).first().click();
        const ancora = await finche(() => testoAvviso(p, /Sto già prendendo/), 3000, "il secondo tocco non dice niente");
        await finche(() => p.locator("img[data-pagina]").count(), 40000, "il fumetto preso dal NAS non si apre");
        if (await stato.count()) throw new Error("la barra dello scaricamento resta dopo l'apertura");
        const richieste = nas.viste.filter((v) => v.startsWith("GET") && v.endsWith(".cbz")).length;
        if (richieste !== 1) throw new Error(`il secondo tocco ha chiesto di nuovo il file: ${richieste} richieste`);
        return { guasti: d.guasti, nota: `«${dopo}» · «${ancora}»` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // I FUMETTI ADATTI AL KINDLE (chiesto dal lettore): sul NAS un CBZ con
    // una tavola grande a colori coi bordi bianchi, una piccola e una rotta,
    // e un CBR. Dalle Impostazioni «Prepara i fumetti per il Kindle»: le
    // copie stanno in _Kindle/fumetti, una tavola per pagina e nello stesso
    // ordine, in grigio, senza bordi, alla misura del Paperwhite; quella rotta
    // resta com'era; il catalogo offre le copie, anche del CBR
    nome: "i fumetti adatti al Kindle: copie in grigio alla misura del Paperwhite, il catalogo le offre, anche il CBR",
    async fai({ browser }) {
      const JSZip = (await import("jszip")).default;
      const z = new JSZip();
      const grande = pngFasce(2000, 3000, [[200, [255, 255, 255]], [1800, [200, 40, 40]], [2000, [255, 255, 255]]]);
      z.file("pagina 01.png", grande);
      z.file("pagina 02.png", png(60, 90, [40, 120, 180]));
      z.file("pagina 03.jpg", Buffer.from("non e' un'immagine"));
      z.file("pagina 04.png", pngTrasparente(60, 90));
      const cbz = await z.generateAsync({ type: "nodebuffer" });
      const cbr = rar4([["pagina 01.png", png(60, 90, [200, 30, 30])], ["pagina 02.png", png(60, 90, [30, 200, 30])]]);
      // e una copia di prima, di quando l'originale pesava un'altra cosa
      const file = { "book-companion/Fumetti/Racconti/Racconti 01.cbz": cbz, "book-companion/Fumetti/Racconti/Racconti 02.cbr": cbr, "book-companion/_Kindle/fumetti/r1_1_k1.cbz": cbz };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const libri = [
          { id: "r1", title: "Racconti 01", saga: "Racconti", sagaOrder: 1, fileType: "cbz", fileTolto: true, addedAt: 1 },
          { id: "r2", title: "Racconti 02", saga: "Racconti", sagaOrder: 2, fileType: "cbr", fileTolto: true, addedAt: 2 },
        ];
        // il secondo volume e' in lettura: la sua serie si prepara per prima
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r2", "reading"));` });
        const { p } = d;
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("textbox", { name: "Indirizzo del NAS" }).fill(`http://localhost:${PORTA_NAS}/libri`);
        await p.getByRole("button", { name: "Salva e prova" }).click();
        await finche(() => testoAvviso(p, /^Il NAS risponde/), 8000, "il NAS non risponde dalle Impostazioni");
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("bc_nas_libri") || "null")?.libri || {}).sort().join()), 10000, "il NAS non trova i fumetti");
        const indice = "book-companion/_Kindle/index.xml";
        await finche(() => file[indice], 10000, "il catalogo non si scrive");
        const pagineCatalogo = () => Object.entries(file).filter(([k]) => /_Kindle\/[^/]+\.xml$/.test(k)).map(([, v]) => v.toString()).join("\n");
        if (pagineCatalogo().includes("Racconti 02.cbr")) throw new Error("il catalogo offre il CBR, che KOReader non apre");
        // riaperte le Impostazioni, il tasto conta i fumetti da preparare
        await p.keyboard.press("Escape");
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        // prima solo la serie che stai leggendo (chiesto dal lettore davanti
        // a 1042 fumetti): il volume in lettura, non quello prima di lui
        await p.getByText("Le serie che stai leggendo: Racconti (un volume).").waitFor({ timeout: 10000 });
        const soloLettura = p.getByRole("button", { name: "📚 Prepara il volume che stai leggendo" });
        // il NAS sta gia' guardando (lento, come all'apertura dell'app, che lo
        // guarda da sola e senza barra): il tasto aspetta il giro e lo dice
        // nella barra, mai «fermalo dalla barra» senza una barra (il lettore:
        // «non vedo nessuna barra»)
        nas.lento = 1500;
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await soloLettura.click();
        await p.getByRole("status").filter({ hasText: "aspetto che il NAS finisca di guardare" }).waitFor({ timeout: 5000 });
        nas.lento = 0;
        await finche(() => testoAvviso(p, /^📚 .*pront[oi] per il Kindle|copiare|Nessun fumetto|Sto già lavorando/), 30000, "la copia della serie in lettura non si fa");
        if (await testoAvviso(p, /Sto già lavorando/)) throw new Error("il tasto non aspetta il giro del NAS: «Sto già lavorando», e la barra non c'è");
        const copieDi = () => Object.keys(file).filter((k) => k.startsWith("book-companion/_Kindle/fumetti/")).sort();
        const atteso = [`book-companion/_Kindle/fumetti/r1_${cbz.length}_k1.cbz`, `book-companion/_Kindle/fumetti/r2_${cbr.length}_k1.cbz`];
        if (copieDi().join() !== atteso[1]) throw new Error(`le copie della serie in lettura: ${copieDi().join()}`);
        // se tutto quel che resta e' in lettura, il tasto piccolo non lo ripete
        await p.keyboard.press("Escape");
        await p.evaluate(() => localStorage.setItem("bc_status_r1", "reading"));
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("button", { name: "📚 Prepara il volume che stai leggendo" }).waitFor({ timeout: 10000 });
        if (await p.getByRole("button", { name: /^Prepara (il fumetto|tutti)/ }).count()) throw new Error("il tasto di tutti ripete quello della serie in lettura");
        // poi gli altri, dal tasto piccolo
        await p.keyboard.press("Escape");
        await p.evaluate(() => localStorage.setItem("bc_status_r1", "unread"));
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        const tasto = p.getByRole("button", { name: "Prepara il fumetto" });
        await tasto.waitFor({ timeout: 10000 });
        if (await p.getByRole("button", { name: /stai leggendo/ }).count()) throw new Error("il tasto della serie in lettura resta a serie pronta");
        await tasto.click();
        const fatto = await finche(() => testoAvviso(p, /^📚 .*pront[oi] per il Kindle|copiare|Nessun fumetto/), 30000, "le copie per il Kindle non si fanno");
        const copie = copieDi();
        if (copie.join() !== atteso.join()) throw new Error(`le copie lassu': ${copie.join()}`);
        if (!file["book-companion/_Eliminati/_Kindle/fumetti/r1_1_k1.cbz"]) throw new Error("la copia vecchia non va in _Eliminati");
        const copia = await JSZip.loadAsync(file[atteso[0]]);
        const nomi = Object.keys(copia.files).sort();
        if (nomi.join() !== "0001.jpg,0002.jpg,0003.jpg,0004.jpg") throw new Error(`le pagine della copia: ${nomi.join()}`);
        const rotta = await copia.file("0003.jpg").async("nodebuffer");
        if (rotta.toString() !== "non e' un'immagine") throw new Error("la tavola che non si decodifica non resta com'era");
        // le tavole si guardano nel browser: misura e colore
        const guarda = async (buf) =>
          p.evaluate(async (b64) => {
            const byte = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const im = await createImageBitmap(new Blob([byte], { type: "image/jpeg" }));
            const c = document.createElement("canvas");
            c.width = im.width;
            c.height = im.height;
            const g = c.getContext("2d");
            g.drawImage(im, 0, 0);
            const [r, gg, b] = g.getImageData(Math.floor(im.width / 2), Math.floor(im.height / 2), 1, 1).data;
            const [br, bg, bb] = g.getImageData(2, 2, 1, 1).data;
            return { w: im.width, h: im.height, centro: [r, gg, b], bordo: [br, bg, bb] };
          }, buf.toString("base64"));
        const prima = await guarda(await copia.file("0001.jpg").async("nodebuffer"));
        // 2000×3000 senza i 200 pixel bianchi per parte: 1600×3000, nello schermo 879×1648
        if (prima.h !== 1648 || Math.abs(prima.w - 879) > 2) throw new Error(`la tavola grande non e' alla misura del Paperwhite senza bordi: ${prima.w}×${prima.h}`);
        if (Math.max(...prima.centro) - Math.min(...prima.centro) > 6) throw new Error(`la tavola non e' in grigio: ${prima.centro}`);
        if (Math.max(...prima.bordo) > 200) throw new Error(`il bordo bianco e' rimasto: ${prima.bordo}`);
        const seconda = await guarda(await copia.file("0002.jpg").async("nodebuffer"));
        // i bordi sono del volume, come nel lettore: 60×90 meno un decimo per parte, e mai ingrandita
        if (seconda.w !== 48 || seconda.h !== 90) throw new Error(`la tavola piccola: ${seconda.w}×${seconda.h}, attesa 48×90`);
        const trasparente = await guarda(await copia.file("0004.jpg").async("nodebuffer"));
        if (Math.min(...trasparente.centro) < 240) throw new Error(`la tavola trasparente non e' su carta bianca: ${trasparente.centro}`);
        // il catalogo offre le copie, anche quella del CBR
        await finche(() => pagineCatalogo().includes(`r2_${cbr.length}_k1.cbz`), 10000, "il catalogo non offre la copia del CBR");
        if (!pagineCatalogo().includes(`/_Kindle/fumetti/r1_${cbz.length}_k1.cbz`)) throw new Error("il catalogo non offre la copia del CBZ");
        if (pagineCatalogo().includes("Racconti 01.cbz")) throw new Error("il catalogo offre ancora l'originale");
        // e il tasto se ne va; e il NAS riguardato non prende le copie per fumetti nuovi
        await p.keyboard.press("Escape");
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("heading", { name: "Il Kindle" }).waitFor({ timeout: 5000 });
        await p.waitForTimeout(800);
        if (await p.getByRole("button", { name: /^(📚 )?Prepara / }).count()) throw new Error("il tasto resta dopo le copie");
        const visti = nas.viste.length;
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => nas.viste.slice(visti).some((v) => v.includes("_Kindle/index.xml") || v.startsWith("GET /libri/book-companion/_Kindle/fumetti/")), 10000, "il NAS non si riguarda");
        await p.waitForTimeout(1500);
        const memoria = await p.evaluate(() => JSON.parse(localStorage.getItem("bc_nas_libri") || "null"));
        if (memoria?.file?.some((f) => f.includes("_Kindle/"))) throw new Error(`il controllo del NAS guarda le copie per il Kindle come volumi: ${memoria.file.join(", ")}`);
        const dopo = await libriDi(p);
        if (dopo.length !== 2) throw new Error(`le copie per il Kindle entrano in biblioteca: ${dopo.map((b) => b.title).join(", ")}`);
        return { guasti: d.guasti, nota: `«${fatto}» · ${(file[atteso[0]].length / 1024).toFixed(0)} KB contro ${(cbz.length / 1024).toFixed(0)} KB` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // chiesto dal lettore davanti alle graphic novel a colori, che sul
    // Paperwhite si vedono in grigio: una raccolta «Non sul Kindle» esce dal
    // catalogo del NAS (anche da «Stai leggendo»), la scelta viaggia, e il
    // tablet che riscrive il catalogo non la rimette
    nome: "una raccolta tolta dal Kindle esce dal catalogo sul NAS, e l'altro dispositivo non la rimette",
    async fai({ browser, db }) {
      const file = { "book-companion/Fumetti/Racconti/Racconti 01.cbz": Buffer.from("cbz"), "book-companion/Libri/Storie/Storie 01.epub": Buffer.from("epub") };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const libri = [
          { id: "r1", title: "Racconti 01", saga: "Racconti", sagaOrder: 1, fileType: "cbz", fileTolto: true, addedAt: 1 },
          { id: "s1", title: "Storie 01", saga: "Storie", sagaOrder: 1, fileType: "epub", fileTolto: true, addedAt: 2 },
        ];
        const raccolte = `localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));`;
        const semina = `${raccolte} localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r1", "reading"));`;
        // le pagine che KOReader raggiunge dall'indice: una pagina che non
        // serve piu' resta lassu' (il NAS non cancella), ma nessuno ci porta
        const catalogo = () => {
          const viste = new Set();
          const giro = (nome) => {
            const xml = file[`book-companion/_Kindle/${nome}`]?.toString();
            if (!xml || viste.has(nome)) return "";
            viste.add(nome);
            const sotto = [...xml.matchAll(/rel="subsection" href="[^"]*\/([^/"]+\.xml)"/g)].map((m) => giro(m[1]));
            return [xml, ...sotto].join("\n");
          };
          return giro("index.xml");
        };
        const colNas = async (p) => {
          await p.goto(URL_APP);
          await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
          await p.getByRole("textbox", { name: "Indirizzo del NAS" }).fill(`http://localhost:${PORTA_NAS}/libri`);
          await p.getByRole("button", { name: "Salva e prova" }).click();
          await finche(() => testoAvviso(p, /^Il NAS risponde/), 8000, "il NAS non risponde dalle Impostazioni");
        };
        const pc = await dispositivo(browser, { sessione: true, misura: TABLET, prima: semina });
        await colNas(pc.p);
        await pc.p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => catalogo().includes("Racconti%2001.cbz") && catalogo().includes("Stai leggendo"), 10000, "il catalogo non offre Racconti");
        await pc.p.keyboard.press("Escape");
        await pc.p.goto(`${URL_APP}?apri=libreria`);
        await pc.p.getByRole("button", { name: /^Racconti/ }).first().click();
        await pc.p.getByRole("button", { name: "Togli dal Kindle" }).click();
        await finche(() => testoAvviso(pc.p, /^«Racconti» esce dal catalogo del Kindle$/), 5000, "non dice che la raccolta esce dal Kindle");
        await finche(() => !catalogo().includes("Racconti"), 10000, `il catalogo dice ancora Racconti: ${catalogo().match(/[^\n]*Racconti[^\n]*/)?.[0]}`);
        if (!catalogo().includes("Storie%2001.epub")) throw new Error("con Racconti se ne va anche Storie");
        if (catalogo().includes("Stai leggendo")) throw new Error("il volume in lettura di una raccolta fuori resta in «Stai leggendo»");
        await pc.p.getByRole("button", { name: "⊘ Non va sul Kindle", pressed: true }).waitFor({ timeout: 3000 });
        const lassu = () => (db.prefs()?.raccolte_fav || []).find((v) => v?.id === "kindle|saga:racconti");
        await finche(() => lassu() && !lassu().deleted, 15000, `la scelta non sale (${JSON.stringify(db.prefs()?.raccolte_fav)})`);
        // il tablet: riceve la scelta e, guardando il NAS, riscrive il catalogo senza Racconti
        const tab = await dispositivo(browser, { sessione: true, misura: TABLET, prima: raccolte });
        await tab.p.goto(URL_APP);
        await finche(async () => (await libriDi(tab.p)).length === 2, 20000, "le schede non arrivano sul tablet");
        await finche(() => tab.p.evaluate(() => (localStorage.getItem("bc_fuori_kindle") || "").includes("saga:racconti")), 10000, "la scelta non arriva sul tablet");
        await colNas(tab.p);
        const scritte = nas.viste.length;
        await tab.p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => nas.viste.slice(scritte).some((v) => /^(PUT|MOVE) .*_Kindle\/index\.xml/.test(v)), 10000, `il tablet non riscrive il catalogo (${nas.viste.slice(scritte).join(" | ")})`);
        await tab.p.waitForTimeout(500);
        if (catalogo().includes("Racconti")) throw new Error("il tablet rimette Racconti nel catalogo");
        // rimessa dal tablet, torna
        await tab.p.keyboard.press("Escape");
        await tab.p.goto(`${URL_APP}?apri=libreria`);
        await tab.p.getByRole("button", { name: /^Racconti/ }).first().click();
        await tab.p.getByRole("button", { name: "⊘ Non va sul Kindle" }).click();
        await finche(() => catalogo().includes("Racconti%2001.cbz"), 10000, "rimessa, Racconti non torna nel catalogo");
        return { guasti: [...pc.guasti, ...tab.guasti], nota: "Racconti fuori dal PC, il tablet non la rimette, rimessa dal tablet torna" };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // chiesto dal lettore: Lexicanum «e anche il fandom 40K» come dizionari di
    // KOReader. I wiki scesi nell'app (qui seminati nel suo IndexedDB, piu'
    // di una pagina di voci) vanno sul NAS come StarDict alla fine del giro,
    // coi veli di quel che hai letto, e si rifanno quando finisci un libro
    nome: "Lexicanum e Fandom vanno sul NAS come dizionari del Kindle, coi veli, e si rifanno a libro finito",
    async fai({ browser }) {
      const file = { "book-companion/Libri/Warhammer 40K/Horus Rising.epub": Buffer.from("epub") };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const libri = [
          { id: "hr", title: "Horus Rising", author: "Dan Abnett", saga: "Warhammer 40K", fileType: "epub", fileTolto: true, addedAt: 1 },
          { id: "fg", title: "False Gods", author: "Graham McNeill", saga: "Warhammer 40K", fileType: "epub", fileTolto: true, addedAt: 2 },
        ];
        const semina = `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_hr", "read"), localStorage.setItem("bc_status_fg", "reading"));`;
        const d = await dispositivo(browser, { misura: TABLET, prima: semina });
        const { p } = d;
        await p.goto(URL_APP);
        const horus = { t: "Horus Lupercal", ib: [["Allegiance", "Chaos"]], f: { 1: { t: "Horus Rising" }, 2: { t: "False Gods" } }, p: [{ x: "Primarca dei [[Luna Wolves]].", f: ["1"] }, { x: "Su Davin cadde nel Caos.", f: ["2"] }] };
        const record = [
          ["lex:horus lupercal", horus],
          ["lex:horus", { t: "Horus", r: "Horus Lupercal" }],
          ...Array.from({ length: 700 }, (_, i) => [`lex:voce ${String(i).padStart(3, "0")}`, { t: `Voce ${i}`, p: [{ x: `Testo della voce ${i}.` }] }]),
          ["lex_meta", { voci: 702, rinvii: 1, quando: 1 }],
          ["fan:horus lupercal", { ...horus, fv: [{ t: "Horus Rising" }, { t: "False Gods" }] }],
          ["fan:garviel loken", { t: "Garviel Loken", fv: [{ t: "Horus Rising" }], p: [{ x: "Capitano della Decima." }] }],
          ["fan_meta", { voci: 2, rinvii: 0, quando: 1 }],
        ];
        await p.evaluate(
          (record) =>
            new Promise((ok, no) => {
              const r = indexedDB.open("bc_library", 3);
              r.onsuccess = () => {
                const tx = r.result.transaction("aux", "readwrite");
                for (const [k, v] of record) tx.objectStore("aux").put(v, k);
                tx.oncomplete = () => ok();
                tx.onerror = () => no(tx.error);
              };
              r.onerror = () => no(r.error);
            }),
          record
        );
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("textbox", { name: "Indirizzo del NAS" }).fill(`http://localhost:${PORTA_NAS}/libri`);
        await p.getByRole("button", { name: "Salva e prova" }).click();
        await finche(() => testoAvviso(p, /^Il NAS risponde/), 8000, "il NAS non risponde dalle Impostazioni");
        const dove = (c) => `book-companion/_Kindle/dizionari/bookcompanion-${c}/`;
        const manifesto = (c) => (file[`${dove(c)}versione.json`] ? JSON.parse(file[`${dove(c)}versione.json`].toString()) : null);
        // il dizionario come lo legge sdcv: indice, definizioni, altri nomi
        const leggi = (c) => {
          const b = `${dove(c)}bookcompanion-${c}`;
          const idx = file[`${b}.idx`];
          const dict = gunzipSync(file[`${b}.dict.dz`]);
          const voci = [];
          for (let i = 0; i < idx.length; ) {
            const f = idx.indexOf(0, i);
            voci.push([idx.subarray(i, f).toString(), dict.subarray(idx.readUInt32BE(f + 1), idx.readUInt32BE(f + 1) + idx.readUInt32BE(f + 5)).toString()]);
            i = f + 9;
          }
          const altri = {};
          const syn = file[`${b}.syn`];
          for (let i = 0; syn && i < syn.length; ) {
            const f = syn.indexOf(0, i);
            altri[syn.subarray(i, f).toString()] = voci[syn.readUInt32BE(f + 1)][0];
            i = f + 5;
          }
          return { voci: Object.fromEntries(voci), altri, quante: voci.length };
        };
        let scritte = nas.viste.length;
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => manifesto("lexicanum") && manifesto("fandom"), 20000, `i dizionari non arrivano sul NAS (${nas.viste.slice(scritte).filter((v) => v.includes("dizionari")).join(" | ")})`);
        const messi = nas.viste.slice(scritte).filter((v) => v.startsWith("PUT") && v.includes("bookcompanion-lexicanum"));
        if (!messi.at(-1)?.endsWith("versione.json")) throw new Error(`il manifesto non e' l'ultimo: ${messi.join(" | ")}`);
        for (const f of manifesto("lexicanum").file) if (file[dove("lexicanum") + f.nome]?.length !== f.peso) throw new Error(`${f.nome} non pesa quel che dice il manifesto`);
        const lex = leggi("lexicanum");
        if (lex.quante !== 701) throw new Error(`Lexicanum ha ${lex.quante} voci, e ne aspettavo 701: le pagine del deposito non sono arrivate tutte`);
        if (lex.voci["Voce 699"] !== "<p>Testo della voce 699.</p>") throw new Error(`l'ultima voce: ${lex.voci["Voce 699"]}`);
        if (lex.altri.Horus !== "Horus Lupercal") throw new Error("il rinvio non e' un altro nome");
        if (!lex.voci["Horus Lupercal"].includes("Primarca dei") || lex.voci["Horus Lupercal"].includes("Davin") || !lex.voci["Horus Lupercal"].includes("nascosto: da «False Gods», che non hai letto")) throw new Error(`Lexicanum senza i veli: ${lex.voci["Horus Lupercal"]}`);
        const fan = leggi("fandom");
        if (!fan.voci["Horus Lupercal"].startsWith("<p><i>Voce nascosta") || !fan.voci["Garviel Loken"].includes("Decima")) throw new Error(`Fandom senza l'avviso: ${JSON.stringify(fan.voci)}`);
        // un giro senza niente di nuovo non li riscrive
        const prima = manifesto("lexicanum").versione;
        scritte = nas.viste.length;
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => nas.viste.slice(scritte).some((v) => v.includes("_Kindle/bookcompanion.json") || v.includes("_Kindle/index.xml")) || nas.viste.length > scritte + 3, 10000, "il NAS non si riguarda");
        await p.waitForTimeout(1500);
        if (nas.viste.slice(scritte).some((v) => v.startsWith("PUT") && v.includes("/dizionari/"))) throw new Error("un giro senza niente di nuovo riscrive i dizionari");
        // False Gods finito: al giro dopo i dizionari si rifanno, senza veli
        await p.evaluate(() => localStorage.setItem("bc_status_fg", "read"));
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await finche(() => manifesto("lexicanum")?.versione !== prima, 20000, "finito un libro, i dizionari non si rifanno");
        await finche(() => manifesto("fandom") && leggi("fandom").voci["Horus Lupercal"]?.includes("Davin"), 10000, "Fandom resta velato");
        if (!leggi("lexicanum").voci["Horus Lupercal"].includes("Su Davin cadde nel Caos.")) throw new Error("Lexicanum resta velato");
        return { guasti: d.guasti, nota: `701 voci e 1 rinvio in Lexicanum, ${(file[dove("lexicanum") + "bookcompanion-lexicanum.dict.dz"].length / 1024).toFixed(1)} KB compressi` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // il lettore, su un telefono nuovo con l'app servita dal NAS: «qui io li
    // vedo vuoti». Il NAS del posto (`libri` in /config.js) e' gia'
    // l'indirizzo, e ci si guarda da soli: «Apri dal NAS» senza passare
    // dalle Impostazioni
    nome: "l'app servita dal NAS conosce il suo NAS e ci guarda da sola",
    async fai({ browser }) {
      const nas = await avviaNas(PORTA_NAS, { file: { "book-companion/Libri/La nebbia.epub": await epub() } });
      try {
        const libri = [{ id: "nb", title: "La nebbia", author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: 1 }];
        // il secondo volume e' in lettura: la sua serie si prepara per prima
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r2", "reading"));` });
        const { p } = d;
        // /config.js come lo scrive deploy/nas/config.sh
        await p.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body: `window.__BC_CONFIG__ = { libri: "http://localhost:${PORTA_NAS}/libri/" };` }));
        await p.goto(`${URL_APP}?apri=libreria`);
        await finche(() => p.evaluate(() => JSON.parse(localStorage.getItem("bc_nas_libri") || "null")?.libri?.nb || null), 10000, "il NAS del posto non si guarda da solo");
        await p.getByText("La nebbia").first().click();
        await p.getByRole("button", { name: "📖 Apri dal NAS" }).waitFor({ timeout: 5000 });
        await p.keyboard.press("Escape");
        await p.goto(URL_APP);
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        const scritto = await p.getByRole("textbox", { name: "Indirizzo del NAS" }).inputValue();
        if (scritto !== `http://localhost:${PORTA_NAS}/libri/`) throw new Error(`l'indirizzo nelle Impostazioni: «${scritto}»`);
        return { guasti: d.guasti, nota: `${nas.viste.length} richieste al NAS` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // IL NAS E L'APP IN PARI (il lettore: «se aggiungo o tolgo volumi o altro
    // ci sia aggiornamento tra nas e app»): sul NAS un volume va in una
    // sottocartella, uno nuovo arriva e uno se ne va; riaperta l'app, la
    // scheda segue la cartella, il nuovo entra (letto a pezzi) e si apre dal
    // NAS, e chi non c'è più resta, segnato
    nome: "il NAS e l'app in pari: spostato, nuovo e tolto sul NAS si vedono nell'app",
    async fai({ browser }) {
      const file = {
        "book-companion/Manga/Kingdom/Kingdom v12.cbz": await fumetto(),
        "book-companion/Libri/La nebbia.epub": await epub(),
      };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const libri = [
          { id: "k12", title: "Kingdom v12", saga: "Kingdom", sagaOrder: 12, fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 1 },
          { id: "nb", title: "La nebbia", author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: 2 },
        ];
        // il secondo volume e' in lettura: la sua serie si prepara per prima
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r2", "reading"));` });
        const { p } = d;
        await p.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body: `window.__BC_CONFIG__ = { libri: "http://localhost:${PORTA_NAS}/libri/" };` }));
        await p.goto(`${URL_APP}?apri=libreria`);
        const memoria = () => p.evaluate(() => JSON.parse(localStorage.getItem("bc_nas_libri") || "null"));
        await finche(async () => (await memoria())?.file?.length === 2, 10000, "il primo sguardo al NAS non ricorda i file");

        // sul NAS: Kingdom in «Parte 2», un libro nuovo, la nebbia via
        file["book-companion/Manga/Kingdom/Parte 2/Kingdom v12.cbz"] = file["book-companion/Manga/Kingdom/Kingdom v12.cbz"];
        delete file["book-companion/Manga/Kingdom/Kingdom v12.cbz"];
        delete file["book-companion/Libri/La nebbia.epub"];
        file["book-companion/Libri/Il secondo.epub"] = await epub({ titolo: "Il secondo" });
        // l'ultimo sguardo e' vecchio: riaperta, l'app riguarda da sola
        await p.evaluate(() => {
          const m = JSON.parse(localStorage.getItem("bc_nas_libri"));
          localStorage.setItem("bc_nas_libri", JSON.stringify({ ...m, quando: 1 }));
        });
        await p.reload();
        await finche(() => p.getByText(/Dal NAS: un volume nuovo, «Kingdom v12» spostato, «La nebbia» non è più sul NAS/).count(), 20000, "riaperta l'app, il giro non dice cosa è cambiato sul NAS").catch(async (e) => {
          throw new Error(`${e.message}: ${JSON.stringify(await memoria())?.slice(0, 400)}`);
        });
        const dopo = await libriDi(p);
        const k = dopo.find((b) => b.id === "k12");
        if (k?.series !== "Parte 2") throw new Error(`la scheda non segue la cartella: ${JSON.stringify(k)}`);
        if (!(await p.evaluate(() => Number(localStorage.getItem("bc_sch_k12")) > 0))) throw new Error("la scheda cambiata dal NAS non è timbrata: non viaggerebbe");
        const nuovo = dopo.find((b) => b.title === "Il secondo");
        if (!nuovo?.fileTolto) throw new Error(`il volume nuovo non è entrato come scheda col file sul NAS: ${JSON.stringify(nuovo)}`);
        const m = await memoria();
        if (!m.libri[nuovo.id]) throw new Error("il volume nuovo non si apre dal NAS: la memoria non lo sa");
        if (!m.spariti?.nb) throw new Error("la scheda del volume tolto non è ricordata come sparita");
        if (!dopo.some((b) => b.id === "nb")) throw new Error("la scheda del volume tolto dal NAS è sparita dall'app");
        // letto a pezzi: nessuna richiesta del file intero
        const interi = nas.viste.filter((v) => /Il%20secondo/.test(v));
        // la scheda del volume tolto dice dove stava
        await p.goto(`${URL_APP}?apri=libreria`);
        await p.getByText("La nebbia", { exact: true }).first().click();
        await p.getByText(/Non è più sul NAS: stava in «Libri»/).waitFor({ timeout: 5000 });
        return { guasti: d.guasti, nota: `${interi.length} richieste per il volume nuovo` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // E DALL'APP AL NAS (il lettore: «…e viceversa», «rinomina anche il
    // nas»): una serie e un titolo cambiati nell'app spostano e rinominano il
    // file lassù, un libro entrato nell'app ci sale, uno eliminato va in
    // _Eliminati, mai cancellato
    nome: "dall'app al NAS: serie, titolo, libro nuovo ed eliminato si vedono sul NAS",
    async fai({ browser }) {
      const file = {
        "book-companion/Manga/Kingdom/Kingdom v12.cbz": await fumetto(),
        "book-companion/Libri/La nebbia.epub": await epub(),
        "book-companion/Libri/Dune.epub": await epub({ titolo: "Dune" }),
      };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const libri = [
          { id: "k12", title: "Kingdom v12", saga: "Kingdom", sagaOrder: 12, fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 1 },
          { id: "nb", title: "La nebbia", author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: 2 },
          { id: "du", title: "Dune", author: "Autore di Prova", fileType: "epub", fileTolto: true, addedAt: 3 },
        ];
        // il secondo volume e' in lettura: la sua serie si prepara per prima
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r2", "reading"));` });
        const { p } = d;
        // dal contesto: il service worker, quando prende la pagina, chiede
        // config.js per conto suo, e la rotta della sola pagina non lo vede
        await d.ctx.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body: `window.__BC_CONFIG__ = { libri: "http://localhost:${PORTA_NAS}/libri/" };` }));
        await p.goto(`${URL_APP}?apri=libreria`);
        const memoria = () => p.evaluate(() => JSON.parse(localStorage.getItem("bc_nas_libri") || "null"));
        await finche(async () => (await memoria())?.libri?.k12?.casa, 10000, "il primo sguardo al NAS non ricorda la casa delle schede");

        // nell'app: Kingdom in «Parte 2», la nebbia col titolo nuovo, un libro nuovo
        await p.evaluate(() => {
          const ora = Date.now();
          const libri = JSON.parse(localStorage.getItem("bc_books")).map((b) => (b.id === "k12" ? { ...b, series: "Parte 2" } : b.id === "nb" ? { ...b, title: "La nebbia fitta" } : b));
          localStorage.setItem("bc_books", JSON.stringify(libri));
          localStorage.setItem("bc_sch_k12", String(ora));
          localStorage.setItem("bc_sch_nb", String(ora));
        });
        await p.reload();
        await p.setInputFiles('input[accept^=".epub"]', { name: "Il secondo.epub", mimeType: "application/epub+zip", buffer: await epub({ titolo: "Il secondo" }) });
        await finche(async () => (await libriDi(p)).some((b) => b.title === "Il secondo"), 20000, "il libro nuovo non entra nell'app");
        // l'ultimo sguardo è vecchio: riaperta, l'app riguarda e porta lassù
        await p.evaluate(() => {
          const m = JSON.parse(localStorage.getItem("bc_nas_libri"));
          localStorage.setItem("bc_nas_libri", JSON.stringify({ ...m, quando: 1 }));
        });
        await p.reload();
        await finche(() => p.getByText(/Sul NAS: 2 volumi spostati o rinominati, un volume aggiunto/).count(), 20000, "il giro non porta le modifiche sul NAS").catch(async (e) => {
          throw new Error(`${e.message}: ${Object.keys(file).join(" | ")}`);
        });
        const ci = (p) => p in file;
        if (!ci("book-companion/Manga/Kingdom/Parte 2/Kingdom v12.cbz") || ci("book-companion/Manga/Kingdom/Kingdom v12.cbz")) throw new Error(`Kingdom non è nella cartella della serie: ${Object.keys(file).join(" | ")}`);
        if (!ci("book-companion/Libri/La nebbia fitta.epub")) throw new Error(`la nebbia non è rinominata: ${Object.keys(file).join(" | ")}`);
        if (!ci("book-companion/Libri/Il secondo.epub")) throw new Error(`il libro nuovo non è salito: ${Object.keys(file).join(" | ")}`);
        const k = (await libriDi(p)).find((b) => b.id === "k12");
        if (k.series !== "Parte 2") throw new Error(`il giro ha riscritto la scheda cambiata nell'app: ${JSON.stringify(k)}`);
        // eliminato nell'app: il file va in _Eliminati
        await p.goto(`${URL_APP}?apri=libreria`);
        await p.getByText("Dune", { exact: true }).first().click();
        await p.getByRole("button", { name: "Elimina questo libro" }).click();
        await p.getByRole("button", { name: /il file sul NAS va in _Eliminati/ }).click();
        const prima = nas.viste.length;
        await finche(() => ci("book-companion/_Eliminati/Libri/Dune.epub"), 10000, "il file eliminato non è in _Eliminati").catch(async (e) => {
          throw new Error(`${e.message}: ${nas.viste.slice(prima).join(" ; ")} · ${JSON.stringify((await memoria())?.libri?.du)} · ${(await libriDi(p)).map((b) => b.id).join()}`);
        });
        if (ci("book-companion/Libri/Dune.epub")) throw new Error("il file eliminato è ancora al suo posto");
        const mosse = nas.viste.filter((v) => /^(MOVE|PUT)/.test(v)).length;
        return { guasti: d.guasti, nota: `${mosse} scritture sul NAS` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // RIORDINA DAL TABLET (il lettore: «la mia libreria sul nas e quello che
    // ho sull'app non sono allineati», «aggiungi il riordina dal tablet»):
    // le schede sistemate prima che il NAS si mettesse in pari stanno lassu'
    // nelle cartelle vecchie; dalle Impostazioni l'elenco, una casella tolta,
    // e il tasto sposta gli altri nella cartella della scheda
    nome: "riordina dal tablet: i volumi fuori posto sul NAS vanno nella cartella della scheda",
    async fai({ browser }) {
      const file = {
        "book-companion/Libri/Mistborn/Era One/The Final Empire.epub": await epub({ titolo: "The Final Empire" }),
        "book-companion/Libri/The Horus Heresy/Horus Rising.epub": await epub({ titolo: "Horus Rising" }),
      };
      const nas = await avviaNas(PORTA_NAS, { file });
      try {
        const libri = [
          { id: "fe", title: "The Final Empire", saga: "Cosmere", series: "Mistborn: Era One", fileType: "epub", fileTolto: true, addedAt: 1 },
          { id: "hr", title: "Horus Rising", saga: "Warhammer 40K", series: "The Horus Heresy", fileType: "epub", fileTolto: true, addedAt: 2 },
        ];
        // il secondo volume e' in lettura: la sua serie si prepara per prima
        const d = await dispositivo(browser, { misura: TABLET, prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_status_r2", "reading"));` });
        const { p } = d;
        await d.ctx.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body: `window.__BC_CONFIG__ = { libri: "http://localhost:${PORTA_NAS}/libri/" };` }));
        await p.goto(URL_APP);
        const memoria = () => p.evaluate(() => JSON.parse(localStorage.getItem("bc_nas_libri") || "null"));
        // il primo sguardo, da solo: prende nota e non sposta niente
        await finche(async () => (await memoria())?.libri?.fe?.casa, 10000, "il primo sguardo al NAS non ricorda le schede");
        if (!file["book-companion/Libri/Mistborn/Era One/The Final Empire.epub"]) throw new Error("il primo sguardo ha spostato da solo");
        await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        const tasto = p.getByRole("button", { name: "🗂 Riordina 2 sul NAS" });
        await tasto.waitFor({ timeout: 10000 });
        await tasto.scrollIntoViewIfNeeded();
        if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO });
        // la casella di Horus Rising si toglie: resta dov'era
        await p.getByRole("button", { name: /Horus Rising · Libri \/ The Horus Heresy → Libri \/ Warhammer 40K \/ The Horus Heresy/ }).click();
        // col NAS che si sta guardando, il riordino aspetta il giro e lo dice nella barra
        nas.lento = 1500;
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await p.getByRole("button", { name: "🗂 Riordina 1 sul NAS" }).click();
        await p.getByRole("status").filter({ hasText: "aspetto che il NAS finisca di guardare" }).waitFor({ timeout: 5000 });
        nas.lento = 0;
        await finche(() => "book-companion/Libri/Cosmere/Mistborn_ Era One/The Final Empire.epub" in file, 10000, "il volume non va nella cartella della scheda").catch((e) => {
          throw new Error(`${e.message}: ${Object.keys(file).join(" | ")}`);
        });
        if ("book-companion/Libri/Mistborn/Era One/The Final Empire.epub" in file) throw new Error("il file è ancora nella cartella vecchia");
        if (!("book-companion/Libri/The Horus Heresy/Horus Rising.epub" in file)) throw new Error("si è spostato anche il volume senza spunta");
        await finche(async () => (await memoria())?.libri?.fe?.pezzi?.join("/") === "book-companion/Libri/Cosmere/Mistborn_ Era One/The Final Empire.epub", 5000, "la memoria del NAS non sa dove sta adesso");
        await p.getByText(/🗂 Un volume sul NAS nella cartella della sua saga/).first().waitFor({ timeout: 5000 });
        // e la scheda non cambia, nemmeno guardando di nuovo
        await p.getByRole("button", { name: "🔍 Guarda cosa c'è sul NAS" }).click();
        await p.getByRole("button", { name: "🗂 Riordina 1 sul NAS" }).waitFor({ timeout: 10000 });
        const fe = (await libriDi(p)).find((b) => b.id === "fe");
        if (fe.saga !== "Cosmere" || fe.series !== "Mistborn: Era One") throw new Error(`la scheda è cambiata: ${JSON.stringify(fe)}`);
        return { guasti: d.guasti, nota: `${nas.viste.filter((v) => v.startsWith("MOVE")).length} spostamento` };
      } finally {
        await nas.chiudi();
      }
    },
  },
  {
    // prima che il NAS arrivi (il lettore: «siamo pronti per l'arrivo del
    // nas?»): da Chrome 142 un sito pubblico che parla con un indirizzo di
    // casa chiede un permesso, e Tailscale (100.x) per Chrome e' casa. Negato,
    // la richiesta cade come una rete muta: le Impostazioni dicono il
    // permesso e dove ridarlo, non Tailscale
    nome: "il NAS col permesso della rete locale negato: lo si dice, con la strada",
    async fai({ browser }) {
      const nega = () => {
        const q = navigator.permissions.query.bind(navigator.permissions);
        navigator.permissions.query = (d) => (d?.name === "local-network" ? Promise.resolve({ state: "denied" }) : q(d));
      };
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${nega})();` });
      const { p } = d;
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      // nessuno risponde a quell'indirizzo, come un NAS che Chrome non lascia raggiungere
      await p.getByRole("textbox", { name: "Indirizzo del NAS" }).fill("http://localhost:9/libri");
      await p.getByRole("button", { name: "Salva e prova" }).click();
      const frase = await finche(() => testoAvviso(p, /^Chrome non lascia parlare l'app/), 8000, "il permesso negato non si dice");
      if (/Tailscale acceso/.test(frase) || !/Impostazioni sito/.test(frase)) throw new Error(`la frase: «${frase}»`);
      return { guasti: d.guasti, nota: frase };
    },
  },
  {
    // segnalato dal lettore, col tablet in mano: «se metto nel reader lo
    // schermo intero questo non mi permette di tornare fuori», e poi l'indice
    // e il segno. Chrome dice `display-mode: fullscreen` anche a schermo intero
    // chiesto dalla pagina: toccato «Schermo» il tasto si credeva inutile e
    // spariva, e «Esci» con lui. Nell'APK che tiene la barra di Android era la
    // sola porta
    nome: "sul tablet dallo schermo intero del lettore si esce, e a tutto schermo l'indice porta al capitolo e il segno resta",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET });
      const { p } = d;
      const testo = async () => {
        let t = "";
        for (const f of p.frames()) t += await f.evaluate(() => document.body?.innerText || "").catch(() => "");
        return t;
      };
      const segno = () => p.evaluate(() => localStorage.getItem(`bc_cfi_${JSON.parse(localStorage.getItem("bc_books"))[0].id}`));
      const aTuttoSchermo = () => p.evaluate(() => !!document.fullscreenElement);
      const barre = async () => {
        if (!(await p.getByRole("button", { name: /Indice/ }).count())) await p.getByRole("button", { name: "Mostra le barre" }).tap();
      };
      await importa(p, "Otto capitoli.epub", await epubACapitoli(), "application/epub+zip");
      await p.getByText("Otto capitoli").first().tap();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo 1, paragrafo 1"), 25000, "il testo del libro non compare");
      await barre();
      await p.getByRole("button", { name: /Schermo/ }).first().tap();
      await finche(aTuttoSchermo, 5000, "«Schermo» non porta a tutto schermo");
      // a tutto schermo l'indice porta al capitolo, e il segno lo segue
      await barre();
      await p.getByRole("button", { name: /Indice/ }).first().tap();
      await p.getByRole("button", { name: "Capitolo 6", exact: true }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo 6, paragrafo 1"), 10000, "a tutto schermo l'indice non porta al capitolo");
      const alSesto = await finche(async () => ((await segno()) || "").includes("/6/12!") && (await segno()), 5000, `il segno non segue l'indice: ${await segno()}`);
      // e si esce: il tasto c'e' ancora, e dice «Esci»
      await barre();
      const esci = p.getByRole("button", { name: /Esci/ });
      if (!(await esci.count())) throw new Error("a tutto schermo il tasto per uscire non c'è");
      await esci.first().tap();
      await finche(async () => !(await aTuttoSchermo()), 5000, "«Esci» non fa uscire dallo schermo intero");
      await barre();
      await finche(async () => p.getByRole("button", { name: /Schermo/ }).first().isVisible(), 5000, "usciti, il tasto «Schermo» non torna");
      // riaperta l'app, il libro riparte dal capitolo dell'indice
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByText("Otto capitoli").first().tap();
      await p.getByRole("button", { name: /Apri il libro|Riprendi|Continua|Comincia/ }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo 6, paragrafo"), 25000, `riaperto, il libro non riparte dal capitolo 6 (segno ${await segno()})`);
      return { guasti: d.guasti, nota: `a tutto schermo e fuori; indice al capitolo 6, segno ${alSesto}, ritrovato alla riapertura` };
    },
  },
  {
    // il lettore, con «A Thousand Sons» e il rapporto dei guasti: «se provo a
    // cliccare nell'indice… non me lo fa fare», e cinque «No Section Found».
    // L'indice sta in una cartella a parte e parla da lì; epub.js cercava i
    // suoi indirizzi nella spina così com'erano scritti
    nome: "con l'indice in una cartella a parte, l'indice porta al capitolo e il lettore ne dice il nome",
    async fai({ browser }) {
      const note = [];
      const guasti = [];
      for (const indice of ["nav", "ncx"]) {
        const d = await dispositivo(browser, { misura: TABLET });
        const { p } = d;
        const testo = async () => {
          let t = "";
          for (const f of p.frames()) t += await f.evaluate(() => document.body?.innerText || "").catch(() => "");
          return t;
        };
        await importa(p, "Otto capitoli.epub", await epubACapitoli({ indice }), "application/epub+zip");
        await p.getByText("Otto capitoli").first().tap();
        await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
        await finche(async () => (await testo()).includes("Capitolo 1, paragrafo 1"), 25000, `${indice}: il testo del libro non compare`);
        await p.getByRole("button", { name: "Mostra le barre" }).tap();
        await p.getByRole("button", { name: /Indice/ }).first().tap();
        await p.getByRole("button", { name: "Capitolo 6", exact: true }).first().tap();
        await finche(async () => (await testo()).includes("Capitolo 6, paragrafo 1"), 10000, `${indice}: l'indice non porta al capitolo`).catch(async (e) => {
          throw new Error(`${e.message} (${(await p.evaluate(() => JSON.parse(localStorage.getItem("bc_errori") || "[]").map((x) => x.m))).join(", ") || "registro vuoto"})`);
        });
        // e il piede della pagina chiama il capitolo col nome dell'indice
        const piede = await finche(() => p.evaluate(() => (document.body.innerText.match(/Capitolo 6 · pag\. \d+/) || [])[0]), 8000, `${indice}: il lettore non dice il nome del capitolo`);
        const registro = await p.evaluate(() => JSON.parse(localStorage.getItem("bc_errori") || "[]").map((x) => x.m));
        if (registro.length) throw new Error(`${indice}: nel registro ${registro.join(", ")}`);
        guasti.push(...d.guasti);
        note.push(`${indice}: ${piede}`);
        await d.ctx.close();
      }
      return { guasti, nota: note.join(" · ") };
    },
  },
  {
    // il lettore, due volte: «mi aveva salvato l'ultimo segnalibro, ma quando
    // poi l'ho riaperto non c'era più», «mi cancella ancora l'ultimo
    // segnalibro». La sincronizzazione fotografava i segnalibri all'inizio del
    // giro, aspettava la rete, e in partenza riscriveva quelli del libro dalla
    // fotografia: il segnalibro messo nell'attesa spariva dal dispositivo
    nome: "un segnalibro messo mentre la sincronizzazione aspetta la rete resta, qui e nel cloud",
    async fai({ browser, db }) {
      const d = await dispositivo(browser, { sessione: true, misura: TABLET });
      const { p } = d;
      const testo = async () => {
        let t = "";
        for (const f of p.frames()) t += await f.evaluate(() => document.body?.innerText || "").catch(() => "");
        return t;
      };
      const segnalibri = () =>
        p.evaluate(() => {
          const id = JSON.parse(localStorage.getItem("bc_books"))[0].id;
          return JSON.parse(localStorage.getItem(`bc_marks_${id}`) || "[]").filter((m) => !m.deleted).length;
        });
      await importa(p, "Otto capitoli.epub", await epubACapitoli(), "application/epub+zip");
      await finche(() => db.righe().some((r) => r.title === "Otto capitoli"), 20000, "il libro non sale nel cloud");
      await p.getByText("Otto capitoli").first().tap();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo 1, paragrafo 1"), 25000, "il testo del libro non compare");
      // i giri dell'avvio e dell'apertura sono finiti
      await aspetta(4000);
      // da qui il cloud risponde piano alle letture, come con duemila libri
      let lenta = true;
      let inAttesa = 0;
      await d.ctx.route(
        (u) => u.port === String(PORTA_DB) && u.pathname === "/rest/v1/books",
        async (route) => {
          if (lenta && route.request().method() === "GET") {
            inAttesa += 1;
            await aspetta(2500);
          }
          await route.continue();
        }
      );
      // una voltata (la riga del libro deve salire), poi l'app torna davanti
      await p.touchscreen.tap(850, 800);
      await aspetta(1200);
      await p.evaluate(() => window.dispatchEvent(new Event("focus")));
      await finche(() => inAttesa > 0, 10000, "la sincronizzazione non parte");
      // il giro aspetta la rete: adesso si mette il segnalibro
      await p.getByRole("button", { name: "Mostra le barre" }).tap();
      await p.getByRole("button",{name:"Segnalibro",exact:true}).tap();
      await finche(async () => (await segnalibri()) === 1, 5000, "il segnalibro non si salva");
      // e un'evidenziazione, scritta dove la scrive il lettore: stessa strada
      await p.evaluate(() => {
        const id = JSON.parse(localStorage.getItem("bc_books"))[0].id;
        localStorage.setItem(`bc_hl_${id}`, JSON.stringify([{ id: "ev1", cfi: "epubcfi(/6/2!/4/4,/1:0,/1:20)", text: "la nebbia saliva dal fiume", color: "gold", createdAt: Date.now(), updatedAt: Date.now() }]));
      });
      lenta = false;
      // il giro finisce: il segnalibro e' ancora qui, e sale
      await finche(() => (db.righe().find((r) => r.title === "Otto capitoli")?.marks || []).filter((m) => !m.deleted).length === 1, 25000, `il segnalibro non arriva nel cloud (qui ne restano ${await segnalibri()})`).catch(async (e) => {
        throw new Error(`${e.message}; alla fine qui ${await segnalibri()}`);
      });
      if ((await segnalibri()) !== 1) throw new Error(`dopo il giro qui restano ${await segnalibri()} segnalibri`);
      const evidenziate = await p.evaluate(() => JSON.parse(localStorage.getItem(`bc_hl_${JSON.parse(localStorage.getItem("bc_books"))[0].id}`) || "[]").length);
      const lassu = (db.righe().find((r) => r.title === "Otto capitoli")?.highlights || []).length;
      if (evidenziate !== 1 || lassu !== 1) throw new Error(`l'evidenziazione messa nell'attesa: qui ${evidenziate}, nel cloud ${lassu}`);
      // e riaperto il libro c'e'
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByText("Otto capitoli").first().tap();
      await p.getByRole("button", { name: /Apri il libro|Riprendi|Continua|Comincia/ }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo"), 25000, "il libro non si riapre");
      await p.getByRole("button", { name: "Mostra le barre" }).tap();
      await p.getByRole("button",{name:"Altro",exact:true}).tap();
      await p.getByRole("button", { name: /Segnalibri/ }).first().tap();
      if (await p.getByText("Nessun segnalibro ancora.").count()) throw new Error("riaperto il libro, il segnalibro non c'è più");
      return { guasti: d.guasti, nota: `messo con ${inAttesa} letture del cloud in attesa, rimasto qui e salito` };
    },
  },
  {
    // e l'altra strada dello stesso guasto: a libro aperto la sincronizzazione
    // posa qui un segnalibro dell'altro dispositivo, il lettore ha in mano
    // l'elenco di quando si è aperto, e salvandone uno suo quello arrivato
    // diventava una lapide, cancellato ovunque
    nome: "un segnalibro arrivato dall'altro dispositivo a libro aperto si vede nel pannello, e aggiungerne uno non lo cancella",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET });
      const { p } = d;
      const testo = async () => {
        let t = "";
        for (const f of p.frames()) t += await f.evaluate(() => document.body?.innerText || "").catch(() => "");
        return t;
      };
      await importa(p, "Otto capitoli.epub", await epubACapitoli(), "application/epub+zip");
      await p.getByText("Otto capitoli").first().tap();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo 1, paragrafo 1"), 25000, "il testo del libro non compare");
      // quel che fa `posaSegnalibri` quando un giro riceve la riga del libro
      await p.evaluate(() => {
        const id = JSON.parse(localStorage.getItem("bc_books"))[0].id;
        localStorage.setItem(`bc_marks_${id}`, JSON.stringify([{ id: "dal-pc", cfi: "epubcfi(/6/8!/4/2/1:0)", label: "Dal computer · 40%", createdAt: Date.now() - 5000, updatedAt: Date.now() - 5000 }]));
      });
      await p.getByRole("button", { name: "Mostra le barre" }).tap();
      await p.getByRole("button",{name:"Altro",exact:true}).tap();
      await p.getByRole("button", { name: /Segnalibri/ }).first().tap();
      await finche(() => p.getByText("Dal computer · 40%").count(), 5000, "il segnalibro arrivato dall'altro dispositivo non si vede nel pannello");
      await p.getByRole("button", { name: "📑 Salva qui" }).tap();
      const stato = await finche(
        () =>
          p.evaluate(() => {
            const tutti = JSON.parse(localStorage.getItem(`bc_marks_${JSON.parse(localStorage.getItem("bc_books"))[0].id}`) || "[]");
            return tutti.length === 2 ? tutti.map((m) => (m.deleted ? "lapide" : "vivo")).join(" ") : null;
          }),
        5000,
        "il segnalibro nuovo non si salva"
      );
      if (stato !== "vivo vivo") throw new Error(`dopo «Salva qui» i due segnalibri sono: ${stato}`);
      if (!(await p.getByText("Dal computer · 40%").count())) throw new Error("dopo «Salva qui» quello arrivato sparisce dal pannello");
      return { guasti: d.guasti, nota: "arrivato a libro aperto, visto nel pannello, vivo dopo il mio" };
    },
  },
  {
    // UN LETTORE CHE NON SI E' MOSSO NON HA LETTO (`lib/puntoFermo.js`): il
    // Kindle aveva mandato il suo punto alle 00:10, e alle 00:11 l'app gli
    // scriveva sopra quello vecchio, perche' andare dietro col libro aperto
    // timbrava la lettura e metteva in fila il punto col tempo di adesso
    nome: "aprire un ePub o un PDF e andare dietro senza voltare non timbra la lettura né manda il punto al Kindle; voltare si'",
    async fai({ browser }) {
      const d = await dispositivo(browser);
      await d.p.goto(URL_APP);
      await importa(d.p, "La nebbia.epub", await epub({ quanti: 80 }), "application/epub+zip");
      const id = (await libriDi(d.p)).find((b) => b.title === "La nebbia").id;
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      // il libro si e' assestato, l'impronta del file e' fatta, il salvataggio
      // di `relocated` (un secondo e mezzo) e' passato
      await aspetta(4000);
      const stato = () =>
        d.p.evaluate((id) => ({
          lettura: Number(localStorage.getItem(`bc_let_${id}`)) || 0,
          kindle: JSON.parse(localStorage.getItem("bc_kosync_mandare") || "{}")[id] || null,
        }), id);
      const dietro = () =>
        d.p.evaluate(() => {
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
          document.dispatchEvent(new Event("visibilitychange"));
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
        });
      const prima = await stato();
      await aspetta(50);
      await dietro();
      const fermo = await stato();
      if (fermo.kindle) throw new Error(`senza voltare il punto e' in fila per il Kindle: ${JSON.stringify(fermo.kindle)}`);
      if (fermo.lettura !== prima.lettura) throw new Error(`senza voltare la lettura e' timbrata: ${prima.lettura} → ${fermo.lettura}`);
      await d.p.keyboard.press("ArrowRight");
      await aspetta(600);
      await dietro();
      const mosso = await finche(async () => {
        const v = await stato();
        return v.kindle && v;
      }, 8000, "dopo una voltata il punto non va in fila per il Kindle");
      if (!(mosso.lettura > prima.lettura)) throw new Error(`dopo una voltata la lettura non e' timbrata: ${prima.lettura} → ${mosso.lettura}`);
      // salvata la voltata, il punto fermo e' quello: tornare e andare di
      // nuovo dietro senza voltare (il Kindle legge intanto) non lo rinnova
      await aspetta(2500);
      const salvato = await stato();
      await aspetta(50);
      await dietro();
      const ancora = await stato();
      if (ancora.lettura !== salvato.lettura || ancora.kindle?.ora !== salvato.kindle?.ora)
        throw new Error(`dopo il salvataggio, andare dietro senza voltare rinnova il punto: ${JSON.stringify(salvato)} → ${JSON.stringify(ancora)}`);
      // e il PDF, con la sua pagina
      await d.p.goto(URL_APP);
      await importa(d.p, "Prova dei tempi.pdf", pdf(), "application/pdf");
      const idP = (await libriDi(d.p)).find((b) => b.title === "Prova dei tempi").id;
      await d.p.getByText("Prova dei tempi").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(() => testoAvviso(d.p, /Pagina 1 della prova/), 25000, "il PDF non si apre");
      await aspetta(1000);
      const statoP = () =>
        d.p.evaluate((id) => ({
          lettura: Number(localStorage.getItem(`bc_let_${id}`)) || 0,
          kindle: JSON.parse(localStorage.getItem("bc_kosync_mandare") || "{}")[id] || null,
        }), idP);
      const primaP = await statoP();
      await aspetta(50);
      await dietro();
      const fermoP = await statoP();
      if (fermoP.kindle || fermoP.lettura !== primaP.lettura) throw new Error(`il PDF senza voltare timbra o manda: ${JSON.stringify(primaP)} → ${JSON.stringify(fermoP)}`);
      await d.p.keyboard.press("ArrowRight");
      await aspetta(600);
      await dietro();
      const mossoP = await statoP();
      if (mossoP.kindle?.progresso !== "2" || !(mossoP.lettura > primaP.lettura)) throw new Error(`il PDF voltato non salva la pagina 2: ${JSON.stringify(mossoP)}`);
      return { guasti: d.guasti, nota: `ePub voltato: ${mosso.kindle.progresso}; PDF: pagina ${mossoP.kindle.progresso}` };
    },
  },
  {
    // LE EVIDENZIAZIONI E LE PAROLE DEL KINDLE (`noteKindle.js`, chiesto dal
    // lettore): quel che il plugin di KOReader manda al NAS, con gli xpointer
    // veri di KOReader sul libro delle prove (`kosync-evidenziazioni.tsv`).
    // Il Kindle legge il file com'e', l'app l'ha ricucito all'import: la nota
    // fuori linea passa dalle suture
    nome: "le evidenziazioni e le parole del Kindle arrivano nel libro, tradotte all'apertura, e nel Quaderno, e il tempo letto nel registro",
    async fai({ browser, db }) {
      const d = await dispositivo(browser, { sessione: true, misura: TABLET });
      await d.p.goto(URL_APP);
      await importa(d.p, "Prova.epub", Buffer.from(await libroDelKindle()), "application/epub+zip");
      const id = (await libriDi(d.p)).find((b) => b.title === "Prova").id;
      // l'impronta che KOReader ha dato al file (partialMD5), mai quella del ricucito
      const DOC = "d60fb5fd8ee18b83111b5621d96cc5a1";
      const veri = readFileSync(new URL("../test/kosync-evidenziazioni.tsv", import.meta.url), "utf8").trim().split(/\r?\n/).map((l) => l.split("\t"));
      const riga = (testo) => veri.find((r) => r[2] === testo);
      const [g0, g1] = riga("corsivo e grassetto annidato");
      const [n0, n1] = riga("Nota fuori linea");
      db.tabella("kosync_documenti", [{ user_id: "u1", documento: DOC, libro: id, peso: 1 }]);
      db.tabella("kosync_note", [
        {
          user_id: "u1",
          documento: DOC,
          ora: 100,
          note: [
            { datetime: "2026-12-06 18:00:00", text: "corsivo e grassetto annidato", color: "green", drawer: "lighten", chapter: "Uno", xp0: g0, xp1: g1 },
            { datetime: "2026-12-06 18:01:00", text: "Nota fuori linea", color: "red", drawer: "lighten", note: "da ricordare", xp0: n0, xp1: n1 },
          ],
        },
      ]);
      db.tabella("kosync_parole", [{ user_id: "u1", ora: 100, parole: [{ word: "grassetto", title: "Prova", time: 1765040400, prev: "Testo con corsivo e", next: "annidato in mezzo." }], titoli: { Prova: DOC } }]);
      // il tempo letto sul Kindle in quest'ora, dalla statistica di KOReader
      const oraDiAdesso = Math.floor(Date.now() / 3600000) * 3600;
      db.tabella("kosync_tempo", [{ user_id: "u1", dispositivo: "KINDLEPROVA", nome: "Kindle", ora: 100, ore: { [oraDiAdesso]: 1800 } }]);
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const evid = () => d.p.evaluate((id) => JSON.parse(localStorage.getItem(`bc_hl_${id}`) || "[]"), id);
      await finche(async () => (await evid()).length === 2, 25000, "le evidenziazioni del Kindle non arrivano nel libro");
      const prima = await evid();
      if (prima.some((h) => h.cfi)) throw new Error(`un'evidenziazione del Kindle ha un CFI prima di aprire il libro: ${JSON.stringify(prima)}`);
      if (prima.find((h) => h.text === "Nota fuori linea")?.note !== "da ricordare") throw new Error("la nota scritta sul Kindle non arriva");
      const parola = await finche(
        () => d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_quaderno") || "[]").find((v) => v.id === "grassetto") || null),
        15000,
        "la parola cercata sul Kindle non arriva nel Quaderno"
      );
      if (parola.incontri?.[0]?.libroId !== id) throw new Error(`la parola del Kindle non sa di che libro e': ${JSON.stringify(parola.incontri)}`);
      if (!/corsivo e grassetto annidato/.test(parola.incontri[0].frase)) throw new Error(`la parola del Kindle senza la sua frase: «${parola.incontri[0].frase}»`);
      const tempo = await finche(
        () => d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_tempo") || "{}")["kindle:KINDLEPROVA"] || null),
        15000,
        "il tempo letto sul Kindle non entra nel registro del tempo"
      );
      if (Object.values(tempo).reduce((a, b) => a + b, 0) !== 1800) throw new Error(`il tempo del Kindle non e' quello della statistica: ${JSON.stringify(tempo)}`);
      await d.p.getByRole("button",{name:"Ingresso",exact:true}).first().tap();
      await d.p.getByRole("button",{name:/^Dal Kindle/}).tap();
      const dalKindle=d.p.getByRole("dialog",{name:"Dal Kindle"});
      await dalKindle.getByText("Nota · da ricordare").waitFor();
      await dalKindle.getByRole("searchbox").fill("corsivo");
      if(await dalKindle.locator("article").count()!==1) throw Error("Filtro delle note Kindle");
      await dalKindle.getByRole("button",{name:"Pannello di controllo"}).tap();
      await dalKindle.getByText(/Ultima sincronizzazione delle note/).waitFor();
      await dalKindle.getByRole("button",{name:"Chiudi",exact:true}).tap();
      await d.p.getByRole("button",{name:"Libreria",exact:true}).first().tap();
      await d.p.getByText("Prova").first().tap();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
      const dopo = await finche(async () => {
        const v = await evid();
        return v.every((h) => h.cfi) && v;
      }, 25000, "le evidenziazioni del Kindle non si traducono aprendo il libro");
      // nell'elenco del libro, con la nota del Kindle; un tocco porta alla pagina
      await d.p.getByRole("button", { name: "Mostra le barre" }).tap();
      await d.p.getByRole("button",{name:"Altro",exact:true}).tap();
      await d.p.getByRole("button", { name: /Evidenziazioni/ }).first().tap();
      await finche(() => d.p.getByText("da ricordare").count(), 8000, "la nota del Kindle non si vede fra le evidenziazioni del libro");
      await d.p.getByText("corsivo e grassetto annidato").first().tap();
      await finche(() => d.p.locator("g.bc-hl").count(), 10000, "l'evidenziazione del Kindle non si vede sulla pagina");
      // il plugin si scarica dall'app
      const zip = await d.p.evaluate(async () => {
        const r = await fetch("kindle/bookcompanion.koplugin.zip");
        const b = new Uint8Array(await r.arrayBuffer());
        return { ok: r.ok, pk: b[0] === 0x50 && b[1] === 0x4b, nomi: new TextDecoder("latin1").decode(b) };
      });
      if (!zip.ok || !zip.pk) throw new Error("il plugin per KOReader non si scarica");
      for (const f of ["bookcompanion.koplugin/main.lua", "bookcompanion.koplugin/_meta.lua", "bookcompanion.koplugin/bookcompanion_dati.lua", "bookcompanion.koplugin/bookcompanion_scaffale.lua", "bookcompanion.koplugin/bookcompanion_dizionari.lua"])
        if (!zip.nomi.includes(f)) throw new Error(`nello zip del plugin manca ${f}`);
      return { guasti: d.guasti, nota: `${dopo.length} evidenziazioni tradotte all'apertura, «${parola.parola}» nel Quaderno col suo libro, mezz'ora letta sul Kindle nel registro` };
    },
  },
  {
    nome: "un ePub si importa e si apre",
    async fai({ browser }) {
      const d = await dispositivo(browser);
      await d.p.goto(URL_APP);
      await d.p.getByRole("button", { name: "Libreria" }).first().click();
      // la Libreria e' un pezzo a parte: la misura si scrive quando e' a schermo
      await finche(() => d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_tempi") || "[]").some((x) => x.c === "libreria")), 10000, "la Libreria aperta dal menu non e' misurata");
      await importa(d.p, "La nebbia.epub", await epub(), "application/epub+zip");
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      // e i tempi sono misurati (`lib/tempi.js`): l'avvio, la Libreria aperta
      // dal menu, l'ePub dal tocco alla pagina
      const tempi = await finche(
        async () => {
          const v = await d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_tempi") || "[]"));
          return ["avvio", "libreria", "epub"].every((c) => v.some((x) => x.c === c)) ? v : null;
        },
        10000,
        "i tempi dell'avvio, della Libreria e dell'ePub non sono annotati"
      );
      if (!tempi.every((x) => x.ver)) throw new Error(`una misura senza la versione della build: ${JSON.stringify(tempi.find((x) => !x.ver))}`);
      const ep = tempi.find((x) => x.c === "epub");
      if (!("pagina" in ep.f) || !("byte" in ep.f)) throw new Error(`apertura dell'ePub misurata male: ${JSON.stringify(ep)}`);
      const registro = await d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_errori") || "[]"));
      return { guasti: [...d.guasti, ...registro.map((e) => `registro: ${e.m}`)], nota: tempi.map((x) => `${x.c} ${Object.values(x.f).reduce((a, b) => a + b, 0)} ms`).join(" · ") };
    },
  },
  {
    // chiesto dal lettore: «mi fai un check su tutti i romanzi che ho e mi
    // dici se ci sono libri diversi dall'italiano o inglese?», poi «aggiungi
    // il controllo delle lingue in manutenzione», per la sua cartella
    // «Y:\\Libri». Sul computer una cartella qualunque, sottocartelle
    // comprese, e vince il testo sulla lingua che il file dichiara; sul
    // tablet i romanzi col file qui
    nome: "il controllo delle lingue trova i libri che non sono in italiano né in inglese, in una cartella del computer e sul tablet",
    async fai({ browser }) {
      const IT = "Quando arrivammo alla locanda, la pioggia cadeva ormai fitta da ore e i cavalli erano stremati. Il padrone, un omone dalla barba rossiccia, ci accolse senza troppe domande, versando vino caldo in boccali sbeccati mentre fuori il vento sbatteva le imposte.";
      const PL = "Kiedy dotarliśmy do gospody, deszcz padał gęsto od wielu godzin, a konie były wyczerpane. Gospodarz, wielki mężczyzna z rudawą brodą, przyjął nas bez zbędnych pytań, nalewając grzane wino do wyszczerbionych kubków, podczas gdy na zewnątrz wiatr szarpał okiennicami.";
      const FR = "Quand nous sommes arrivés à l'auberge, la pluie tombait dru depuis des heures et les chevaux étaient épuisés. Le patron, un grand homme à la barbe rousse, nous a accueillis sans poser de questions, et il nous a versé du vin chaud dans des chopes ébréchées pendant que le vent secouait les volets.";
      const libri = {
        "Libri/La locanda.epub": await epub({ titolo: "La locanda", lingua: "en", frase: IT, paragrafo: IT, quanti: 30 }),
        "Libri/Saghe/Gospoda.epub": await epub({ titolo: "Gospoda", lingua: "en", frase: PL, paragrafo: PL, quanti: 30 }),
        "Libri/Saghe/L'auberge.epub": await epub({ titolo: "L'auberge", lingua: "fr", frase: FR, paragrafo: FR, quanti: 30 }),
      };
      const prima = `window.showDirectoryPicker = async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Y", { create: true })).getDirectoryHandle("Libri", { create: true });`;
      const pc = await dispositivo(browser, { prima });
      // la Manutenzione sta con la biblioteca: un libro qualunque
      await importa(pc.p, "La nebbia.epub", await epub(), "application/epub+zip");
      await pc.p.evaluate(async (libri) => {
        const y = await (await navigator.storage.getDirectory()).getDirectoryHandle("Y", { create: true });
        for (const [via, byte] of Object.entries(libri)) {
          const pezzi = via.split("/");
          let d = y;
          for (const c of pezzi.slice(0, -1)) d = await d.getDirectoryHandle(c, { create: true });
          const w = await (await d.getFileHandle(pezzi.at(-1), { create: true })).createWritable();
          await w.write(new Uint8Array(byte));
          await w.close();
        }
      }, Object.fromEntries(Object.entries(libri).map(([k, v]) => [k, [...v]])));
      await pc.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await pc.p.getByRole("button", { name: "🌍 Lingue dei libri di una cartella" }).click();
      const frase = await finche(() => testoAvviso(pc.p, /^Guardati 3 libri/), 30000, "il rapporto delle lingue non si vede");
      if (frase !== "Guardati 3 libri: 2 sono in altre lingue (francese 1, polacco 1).") throw new Error(`il rapporto: ${frase}`);
      const righe = await pc.p.locator("li").allInnerTexts();
      const gospoda = righe.find((t) => /Gospoda/.test(t)) || "";
      if (!/Libri \/ Saghe/.test(gospoda) || !/il file si dichiara in inglese/.test(gospoda)) throw new Error(`la riga del polacco: ${gospoda}`);
      if (righe.some((t) => /La locanda/.test(t))) throw new Error("l'italiano dichiarato inglese è fra le altre lingue");

      // sul tablet: i romanzi col file qui, niente cartelle
      const tab = await dispositivo(browser, { misura: TABLET });
      await tab.p.goto(URL_APP);
      await tab.p.getByRole("button", { name: "Libreria" }).first().click();
      await importa(tab.p, "L'auberge.epub", libri["Libri/Saghe/L'auberge.epub"], "application/epub+zip");
      await importa(tab.p, "La locanda.epub", libri["Libri/La locanda.epub"], "application/epub+zip");
      await tab.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      if (await tab.p.getByRole("button", { name: "🌍 Lingue dei libri di una cartella" }).count()) throw new Error("sul tablet il controllo chiede una cartella");
      await tab.p.getByRole("button", { name: "🌍 Libri in altre lingue" }).click();
      const sulTablet = await finche(() => testoAvviso(tab.p, /^Guardati 2 libri/), 30000, "il rapporto delle lingue del tablet non si vede");
      if (sulTablet !== "Guardati 2 libri: uno è in altre lingue (francese 1).") throw new Error(`il rapporto del tablet: ${sulTablet}`);
      return { guasti: [...pc.guasti, ...tab.guasti], nota: `${frase} · tablet: ${sulTablet}` };
    },
  },
  {
    // chiesto dal lettore: «mi sembra di aver letto di più di quanto dici».
    // Il tempo di lettura butta i tratti oltre i 4 minuti fra due voltate, e
    // prima di cambiare la regola si misura quanto si butta: il rapporto dei
    // guasti lo dice, giorno per giorno e per lettore
    nome: "il rapporto dei guasti dice quanto tempo di lettura si è contato e quante pause si sono scartate",
    async fai({ browser }) {
      const d = await dispositivo(browser, {
        misura: TABLET,
        // l'orologio parte da mezzogiorno di oggi: i tratti si contano per
        // giorno, e la CI partita alle 23:56 coi cinque minuti di salto
        // finiva a domani («la pausa lunga non si annota» nel giorno di ieri)
        prima: () => {
          const vero = Date.now;
          const inizio = vero();
          const mezzogiorno = new Date(inizio).setHours(12, 0, 0, 0);
          Date.now = () => mezzogiorno + (vero() - inizio) + (window.__salto || 0);
        },
      });
      await d.p.goto(URL_APP);
      await importa(d.p, "La nebbia.epub", await epub({ quanti: 80 }), "application/epub+zip");
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      const tratti = () => d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_pause") || "[]")[0] || { v: 0, x: [] });
      await d.p.keyboard.press("ArrowRight");
      await finche(async () => (await tratti()).v >= 1, 8000, "la voltata non si conta");
      // cinque minuti sulla stessa pagina, poi la voltata
      await d.p.evaluate(() => (window.__salto = 5 * 60 * 1000 + 5000));
      await d.p.keyboard.press("ArrowRight");
      await finche(async () => (await tratti()).x.length >= 1, 8000, "la pausa lunga non si annota");
      await d.p.goto(URL_APP);
      await d.p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await d.p.getByRole("button", { name: "Vedi il rapporto" }).click();
      const testo = await finche(() => d.p.evaluate(() => [...document.querySelectorAll("pre")].map((e) => e.textContent).find((t) => t.includes("rapporto dei guasti")) || ""), 5000, "il rapporto non si vede");
      for (const atteso of ["Tempo di lettura su questo dispositivo (un giorno):", "scartate 1 pausa per 5 min", "Pause scartate per durata: 4–10 min 1", "per lettore: ePub 1"])
        if (!testo.includes(atteso)) throw new Error(`nel rapporto manca «${atteso}»:\n${testo.split("Tempo di lettura")[1] || testo.slice(-400)}`);
      return { guasti: d.guasti, nota: testo.split("\n").find((r) => r.includes("scartate")).trim() };
    },
  },
  {
    // chiesto dal lettore, fra le cose del Kindle: «fai il tempo che resta
    // nel capitolo e nel libro». Qui il passo si misura con l'orologio
    // spostato: trenta secondi a pagina, e un salto di dieci minuti che non
    // e' lettura
    nome: "il tempo che resta al capitolo e alla fine sta in fondo alla pagina, e il passo e' quello misurato su questo libro",
    async fai({ browser }) {
      const d = await dispositivo(browser, {
        prima: () => {
          const vero = Date.now;
          Date.now = () => vero() + (window.__salto || 0);
        },
      });
      await d.p.goto(URL_APP);
      await importa(d.p, "La nebbia.epub", await epub({ quanti: 80 }), "application/epub+zip");
      const id = (await libriDi(d.p)).find((b) => b.title === "La nebbia").id;
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      // alla prima pagina c'e' gia' un numero: il passo iniziale
      const riga = d.p.getByText(/^\d+% · .+ al capitolo · .+ alla fine$/);
      await finche(() => riga.count(), 15000, "il tempo che resta non si legge in fondo alla pagina");
      const prima = await riga.first().textContent();
      const passo = () => d.p.evaluate((id) => JSON.parse(localStorage.getItem(`bc_passo_${id}`) || "null"), id);
      if (await passo()) throw new Error("un libro appena aperto ha gia' un passo misurato");
      // tre pagine da trenta secondi: il passo e' misurato su questo libro
      for (let i = 0; i < 3; i++) {
        await d.p.evaluate(() => (window.__salto = (window.__salto || 0) + 30000));
        await d.p.keyboard.press("ArrowRight");
        await aspetta(600);
      }
      const p = await finche(async () => (await passo())?.u > 0 && (await passo()), 8000, "il passo non si e' misurato dopo tre pagine");
      if (!(p.s >= 60 && p.s <= 120)) throw new Error(`tre tratti da trenta secondi valgono ${p.s} s`);
      // dieci minuti sulla stessa pagina non sono lettura: il passo non cambia
      await d.p.evaluate(() => (window.__salto += 10 * 60 * 1000));
      await d.p.keyboard.press("ArrowRight");
      await aspetta(800);
      const dopo = await passo();
      if (dopo.s !== p.s) throw new Error(`una pausa di dieci minuti e' entrata nel passo: ${p.s} → ${dopo.s}`);
      const poi = await riga.first().textContent();
      if (poi === prima) throw new Error(`dopo quattro pagine la riga non e' cambiata: ${poi}`);
      // e un fumetto dice le pagine e il tempo, col passo suo
      await d.p.goto(URL_APP);
      await importa(d.p, "Il segreto di Arcadia.cbz", await fumettoLungo(30), "application/zip");
      const idF = (await libriDi(d.p)).find((b) => b.title === "Il segreto di Arcadia").id;
      await d.p.getByText("Il segreto di Arcadia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      const rigaF = d.p.getByText(/^\d+ pagine · ~.+ alla fine$/);
      await finche(() => rigaF.count(), 20000, "nel fumetto le pagine e il tempo che resta non si leggono");
      // la pagina e' nuova: l'orologio riparte da zero
      await d.p.evaluate(() => (window.__salto = (window.__salto || 0) + 20000));
      await d.p.keyboard.press("ArrowRight");
      const pf = await finche(async () => {
        const v = await d.p.evaluate((id) => JSON.parse(localStorage.getItem(`bc_passo_${id}`) || "null"), idF);
        return v?.u > 0 && v;
      }, 8000, "il passo del fumetto non si e' misurato");
      if (!(pf.s >= 19 && pf.s <= 22 && pf.u >= 1 && pf.u <= 2)) throw new Error(`una tavola da venti secondi vale ${JSON.stringify(pf)}`);
      return { guasti: d.guasti, nota: `ePub: «${prima}» → «${poi}»; fumetto: ${JSON.stringify(pf)}` };
    },
  },
  {
    // il rapporto del lettore: il 3/11 un minuto contato e 42 scartati, il
    // 4/11 77 secondi in media a pagina. Il tempo si contava solo fra due
    // voltate, e quello passato nella scheda del dizionario o in una voce
    // dei wiki non era lettura. Scelto da lui: «conta anche il tempo nel
    // dizionario e nei wiki»
    nome: "il tempo passato nella scheda del dizionario si conta come lettura, finche' la tocchi",
    async fai({ browser }) {
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: () => {
          const vero = Date.now;
          Date.now = () => vero() + (window.__salto || 0);
        },
      });
      await d.p.goto(URL_APP);
      await importa(d.p, "La nebbia.epub", await epub({ quanti: 80 }), "application/epub+zip");
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      const secondi = () => d.p.evaluate(() => Object.values(JSON.parse(localStorage.getItem("bc_tempo") || "{}")).reduce((a, g) => a + Object.values(g).reduce((x, y) => x + y, 0), 0));
      await d.p.keyboard.press("ArrowRight");
      await finche(async () => (await secondi()) >= 0 && (await d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_pause") || "[]")[0]?.v)) >= 1, 8000, "la voltata non si conta");
      const prima = await secondi();
      await definisci(d.p, "nebbia");
      const tocca = async () => {
        const r = await d.p.getByText("nebbia", { exact: true }).first().boundingBox();
        await d.p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
      };
      // sette minuti nella scheda, toccandola ogni tre: poi si chiude e si volta
      for (const min of [3, 6]) {
        await d.p.evaluate((m) => (window.__salto = m * 60 * 1000), min);
        await tocca();
        await aspetta(300);
      }
      await d.p.evaluate(() => (window.__salto = 6.5 * 60 * 1000));
      await d.p.mouse.click(450, 1450);
      await d.p.evaluate(() => (window.__salto = 7 * 60 * 1000));
      await d.p.keyboard.press("ArrowRight");
      const dopo = await finche(async () => {
        const s = await secondi();
        return s - prima >= 400 ? s : null;
      }, 8000, `i sette minuti nella scheda non si contano (contati ${(await secondi()) - prima} s)`);
      const scartate = await d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_pause") || "[]")[0]?.x?.length || 0);
      if (scartate) throw new Error(`${scartate} pause scartate: il tempo nella scheda e' stato buttato`);
      return { guasti: d.guasti, nota: `${Math.round((dopo - prima) / 60)} min contati fra le due voltate` };
    },
  },
  {
    // segnalato dal lettore: «fa questo sfarfallio tra l'entrare e l'uscire
    // [dallo schermo intero] che non mi piace». Misurato: a ogni cambio di
    // misura la pagina spariva e tornava tre volte in 2,7 secondi (epub.js
    // che reimpagina, noi che riancoriamo, il ritaglio dell'avanzo), e il
    // velo arrivava dopo. Lo schermo intero vero non cambia la finestra di
    // un browser senza testa: qui la finestra cambia altezza come quando le
    // barre di Chrome vanno e vengono
    nome: "cambiando misura a libro aperto la pagina si assesta sotto un velo solo, che c'e' dal primo fotogramma",
    async fai({ browser }) {
      const CON_LE_BARRE = 1435;
      const SENZA = TABLET.viewport.height;
      const d = await dispositivo(browser, { misura: { ...TABLET, viewport: { width: TABLET.viewport.width, height: CON_LE_BARRE } } });
      const { p } = d;
      const testo = async () => {
        let t = "";
        for (const f of p.frames()) t += await f.evaluate(() => document.body?.innerText || "").catch(() => "");
        return t;
      };
      await p.goto(URL_APP);
      await importa(p, "Otto capitoli.epub", await epubACapitoli(), "application/epub+zip");
      await p.getByText("Otto capitoli").first().tap();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().tap();
      await finche(async () => (await testo()).includes("Capitolo 1, paragrafo 1"), 25000, "il testo del libro non compare");
      await aspetta(2500);
      for (let i = 0; i < 3; i++) {
        await p.touchscreen.tap(850, 800);
        await aspetta(900);
      }
      await aspetta(1500);
      const DURATA = 5200;
      // il velo e il ritaglio del riquadro, fotogramma per fotogramma, da
      // quando `mossa` scatta; e a ogni pagina rifatta (un iframe nuovo, o
      // uno che cambia misura) quanto era su il velo in quel momento
      const segui = async (mossa, quanto = DURATA) => {
        await p.evaluate((quanto) => {
          const riquadro = document.querySelector(".epub-container").parentElement;
          const velo = [...riquadro.parentElement.querySelectorAll('div[aria-hidden="true"]')].find((x) => x.style.zIndex === "4" && x.style.pointerEvents === "none");
          window.__traccia = [];
          window.__rifatte = [];
          window.__zero = null;
          window.__occhio?.disconnect();
          window.__occhio = new MutationObserver((mosse) => {
            const rifatta = mosse.some((m) => (m.type === "attributes" ? m.target.tagName === "IFRAME" : [...m.addedNodes].some((n) => n.nodeType === 1 && (n.tagName === "IFRAME" || n.querySelector?.("iframe")))));
            if (rifatta) window.__rifatte.push([performance.now(), Number(getComputedStyle(velo).opacity)]);
          });
          window.__occhio.observe(riquadro, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
          window.__via = () => {
            const t0 = performance.now();
            window.__zero = t0;
            const g = () => {
              const t = performance.now() - t0;
              window.__traccia.push([Math.round(t), Number(getComputedStyle(velo).opacity), getComputedStyle(riquadro).paddingTop]);
              if (t < quanto) requestAnimationFrame(g);
            };
            requestAnimationFrame(g);
          };
        }, quanto);
        await mossa();
        await aspetta(quanto + 400);
        const tr = await p.evaluate(() => window.__traccia);
        const rifatte = await p.evaluate(() => (window.__occhio.disconnect(), window.__rifatte.map((r) => [Math.round(r[0] - window.__zero), r[1]])));
        if (tr.length < 20) throw new Error(`la traccia ha ${tr.length} fotogrammi: non si e' misurato niente`);
        let salite = tr[0][1] >= 0.5 ? 1 : 0;
        let discese = 0;
        for (let i = 1; i < tr.length; i++) {
          if (tr[i - 1][1] < 0.5 && tr[i][1] >= 0.5) salite++;
          if (tr[i - 1][1] >= 0.5 && tr[i][1] < 0.5) discese++;
        }
        const ritaglio = tr.at(-1)[2];
        return { tr, rifatte, salite, discese, primo: tr[0][1], fine: tr.at(-1)[1], coperta: tr.filter((r) => r[1] >= 0.99).at(-1)?.[0] ?? 0, ritaglio, pronto: tr.find((r) => r[2] === ritaglio)[0], daPrima: tr[0][2] };
      };
      const cambia = (alta) =>
        segui(async () => {
          await p.evaluate(() => addEventListener("resize", () => window.__via(), { once: true }));
          await p.setViewportSize({ width: TABLET.viewport.width, height: alta });
        });
      const giri = [
        ["a tutto schermo, misura mai vista", await cambia(SENZA)],
        ["di nuovo con le barre", await cambia(CON_LE_BARRE)],
        ["a tutto schermo, misura gia' vista", await cambia(SENZA)],
      ];
      // quel che vale per ogni assestamento: un velo solo, ogni pagina
      // rifatta sotto il velo pieno, e il velo ancora su per un po' dopo
      // l'ultima (il reimpaginamento finisce dopo che l'iframe e' nato)
      const DOPO_L_ULTIMA = 400;
      const sottoUnVeloSolo = (nome, g) => {
        if (!g.rifatte.length) throw new Error(`${nome}: la pagina non si e' rifatta, la scena non prova niente`);
        const scoperta = g.rifatte.find((r) => r[1] < 0.99);
        if (scoperta) throw new Error(`${nome}: a ${scoperta[0]} ms la pagina si rifa' col velo a ${scoperta[1]}, e si vede`);
        if (g.salite !== 1 || g.discese !== 1) throw new Error(`${nome}: il velo sale ${g.salite} volte e scende ${g.discese}: la pagina va e viene`);
        if (g.coperta - g.rifatte.at(-1)[0] < DOPO_L_ULTIMA) throw new Error(`${nome}: l'ultima pagina si rifa' a ${g.rifatte.at(-1)[0]} ms e il velo cade a ${g.coperta}: troppo presto`);
        if (g.fine > 0.01) throw new Error(`${nome}: dopo ${DURATA} ms il velo e' ancora a ${g.fine}`);
      };
      for (const [nome, g] of giri) {
        if (g.primo < 0.99) throw new Error(`${nome}: al primo fotogramma il velo e' a ${g.primo}, e la pagina si vede reimpaginare`);
        sottoUnVeloSolo(nome, g);
      }
      if (!(await testo()).includes("Capitolo")) throw new Error("dopo i cambi di misura il testo non c'e' piu'");
      // il ritaglio di una misura gia' vista si rimette SUBITO, prima della
      // misura dell'avanzo (700 ms dopo): se no la pagina si reimpagina due
      // volte, e il velo resta su 700 ms in piu'. Il confronto e' con la
      // misura mai vista dello stesso giro, non con un orologio
      const [mai, , vista] = giri.map((g) => g[1]);
      if (vista.ritaglio === vista.daPrima) throw new Error(`le due misure hanno lo stesso ritaglio (${vista.ritaglio}): la scena non prova il ritaglio ricordato`);
      if (!(vista.pronto < 800 || vista.pronto < mai.pronto - 300)) throw new Error(`il ritaglio della misura gia' vista arriva a ${vista.pronto} ms, quello della mai vista a ${mai.pronto}: non e' stato ricordato`);
      // il nostro ritaglio non e' un cambio di schermo: il margine del
      // riquadro che cambia da solo non rialza il velo
      const fermo = await segui(async () => {
        await p.evaluate(() => {
          const riquadro = document.querySelector(".epub-container").parentElement;
          riquadro.style.paddingBottom = `${parseFloat(getComputedStyle(riquadro).paddingBottom) + 6}px`;
          window.__via();
        });
      }, 1500);
      if (fermo.salite) throw new Error("il margine del riquadro cambia e il velo si alza: il ritaglio e' preso per un cambio di schermo");
      // e il riquadro che cambia senza che cambi la finestra (lo vede solo
      // l'osservatore) si assesta sotto il velo anche lui
      const stretto = await segui(async () => {
        await p.evaluate(() => {
          document.querySelector(".epub-container").parentElement.style.bottom = "60px";
          window.__via();
        });
      }, 3200);
      sottoUnVeloSolo("il riquadro che si stringe da solo", stretto);
      return { guasti: d.guasti, nota: `velo su ${giri.map((g) => g[1].coperta).join(", ")} ms · ritaglio pronto a ${mai.pronto} ms la prima volta, a ${vista.pronto} la seconda` };
    },
  },
  {
    // segnalato dal lettore con la foto del tablet sdraiato: «un gap in
    // fondo alla pagina più spesso della parte sopra… solo in orizzontale».
    // L'avanzo di riga si toglieva tutto da sotto: a scrittura ×1,5 puo'
    // valere quasi una riga intera
    nome: "sul tablet sdraiato lo spazio sopra e sotto il testo della pagina e' lo stesso",
    async fai({ browser }) {
      const SDRAIATO = { ...TABLET, viewport: { width: 1503, height: 902 }, screen: { width: 1503, height: 902 } };
      // come nella foto: paragrafi rientrati senza stacco, corpo al 130%
      const d = await dispositivo(browser, { misura: SDRAIATO, prima: () => localStorage.setItem("bc_reader", JSON.stringify({ fontSize: 130 })) });
      await d.p.goto(URL_APP);
      await importa(d.p, "La nebbia.epub", await epub({ quanti: 80, rientri: true }), "application/epub+zip");
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      await aspetta(2500);
      const spazi = async () => {
        const fr = d.p.frames().find((f) => f !== d.p.mainFrame());
        const righe = await fr.evaluate(() => {
          const out = [];
          for (const p of document.querySelectorAll("p")) {
            const r = document.createRange();
            r.selectNodeContents(p);
            for (const q of r.getClientRects()) out.push({ l: q.left, t: q.top, b: q.bottom });
          }
          return out;
        });
        return d.p.evaluate((righe) => {
          const ifr = document.querySelector("iframe");
          const box = ifr.getBoundingClientRect();
          const carta = ifr.closest(".epub-container").parentElement.parentElement.getBoundingClientRect();
          // la pagina di destra, tutta di prosa: le righe nella sua meta'
          const meta = carta.left + carta.width / 2;
          const viste = righe.map((r) => ({ l: r.l + box.left, t: r.t + box.top, b: r.b + box.top })).filter((r) => r.l >= meta && r.l < carta.right && r.b > carta.top && r.t < carta.bottom);
          if (!viste.length) return null;
          const sopra = Math.min(...viste.map((r) => r.t)) - carta.top;
          const sotto = carta.bottom - Math.max(...viste.map((r) => r.b));
          return { sopra: Math.round(sopra), sotto: Math.round(sotto) };
        }, righe);
      };
      const m = await finche(spazi, 8000, "le righe della pagina non si misurano");
      if (Math.abs(m.sotto - m.sopra) > 3) throw new Error(`sopra ${m.sopra}px, sotto ${m.sotto}px: la pagina non e' simmetrica`);
      return { guasti: d.guasti, nota: `sopra ${m.sopra}px, sotto ${m.sotto}px` };
    },
  },
  {
    // il rapporto del lettore: un'apertura con 5,3 s di «pagina pronta»
    // contro le solite 0,6. Alla prima apertura di un libro (e a ogni giro
    // del tablet) l'avanzo di riga non era ricordato, e il ritaglio
    // reimpaginava il capitolo sotto la candela. Adesso un libro nuovo nasce
    // col ritaglio misurato sullo stesso schermo da un altro libro
    nome: "un libro nuovo nasce col ritaglio dell'avanzo gia' misurato sullo stesso schermo",
    async fai({ browser }) {
      const SDRAIATO = { ...TABLET, viewport: { width: 1503, height: 902 }, screen: { width: 1503, height: 902 } };
      const d = await dispositivo(browser, { misura: SDRAIATO, prima: () => localStorage.getItem("bc_reader") || localStorage.setItem("bc_reader", JSON.stringify({ fontSize: 130 })) });
      await d.p.goto(URL_APP);
      await importa(d.p, "Primo.epub", await epub({ titolo: "Primo", quanti: 80, rientri: true }), "application/epub+zip");
      await importa(d.p, "Secondo.epub", await epub({ titolo: "Secondo", quanti: 80, rientri: true }), "application/epub+zip");
      const apri = async (titolo) => {
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByText(titolo, { exact: true }).first().click();
        await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
        // il riquadro appena nato, prima che la misura abbia fatto il suo giro
        return finche(() => d.p.evaluate(() => {
          const ifr = document.querySelector("iframe");
          const v = ifr?.closest(".epub-container")?.parentElement;
          return v ? getComputedStyle(v).paddingBottom : null;
        }), 15000, `«${titolo}» non si apre`);
      };
      const primoNato = await apri("Primo");
      await aspetta(3000);
      const ritaglio = await d.p.evaluate(() => getComputedStyle(document.querySelector("iframe").closest(".epub-container").parentElement).paddingBottom);
      if (primoNato === ritaglio) throw new Error(`la scena non ha un avanzo da ritagliare (${ritaglio})`);
      const secondoNato = await apri("Secondo");
      if (secondoNato !== ritaglio) throw new Error(`il libro nuovo nasce con ${secondoNato} sotto, e il ritaglio dello schermo e' ${ritaglio}`);
      return { guasti: d.guasti, nota: `primo nato con ${primoNato}, ritagliato a ${ritaglio}; il secondo nasce gia' a ${secondoNato}` };
    },
  },
  {
    // segnalato dal lettore con la foto di «A Thousand Sons»: titolo,
    // motto, introduzione e contenuti tutti attaccati sulla stessa pagina.
    // La ricucitura all'ingresso attaccava al precedente OGNI documento
    // che l'indice non apre, e il contorno in testa (frontespizio,
    // introduzione, contenuti) nell'indice della Black Library non c'e'
    nome: "la ricucitura all'ingresso non attacca il frontespizio, l'introduzione e i contenuti",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET });
      await d.p.goto(URL_APP);
      await importa(d.p, "Mille Figli.epub", await epubConContorno(), "application/epub+zip");
      await d.p.getByText("Mille Figli").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      const primo = await finche(
        async () => {
          for (const f of d.p.frames()) {
            const t = await f.evaluate(() => document.body?.innerText || "").catch(() => "");
            if (t.includes("A THOUSAND SONS")) return t;
          }
          return null;
        },
        25000,
        "il frontespizio non compare"
      );
      if (/time of legend|CONTENTS/.test(primo)) throw new Error(`il frontespizio e' cucito con quel che viene dopo: «${primo.replace(/\s+/g, " ").slice(0, 160)}…»`);
      return { guasti: d.guasti, nota: "frontespizio da solo, come nel libro" };
    },
  },
  {
    // segnalato dal lettore con due foto: «Questo libro è spezzato… 🪡
    // Ricucilo ora», e al tocco «La ricucitura non ha trovato pezzi da
    // unire: reimporta il file». Con l'indice in una cartella a parte la
    // diagnosi non riconosceva nessuna voce, e il contorno in testa contava
    // come pezzi; e un libro su cui la cura passa a vuoto non si offre piu'
    nome: "un libro sano con l'indice in una cartella a parte non e' «spezzato», e una ricucitura a vuoto non si offre due volte",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET });
      const salute = (titolo) =>
        d.p.evaluate(async (titolo) => {
          const id = JSON.parse(localStorage.getItem("bc_books")).find((b) => b.title === titolo).id;
          const db = await new Promise((r, e) => { const q = indexedDB.open("bc_library"); q.onsuccess = () => r(q.result); q.onerror = e; });
          return new Promise((r) => { const q = db.transaction("aux").objectStore("aux").get(`salute_${id}`); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); });
        }, titolo);
      const scriviSalute = (titolo, v) =>
        d.p.evaluate(async ([titolo, v]) => {
          const id = JSON.parse(localStorage.getItem("bc_books")).find((b) => b.title === titolo).id;
          const db = await new Promise((r, e) => { const q = indexedDB.open("bc_library"); q.onsuccess = () => r(q.result); q.onerror = e; });
          await new Promise((r, e) => { const tx = db.transaction("aux", "readwrite"); tx.objectStore("aux").put(v, `salute_${id}`); tx.oncomplete = r; tx.onerror = e; });
        }, [titolo, v]);
      // un segno: il libro e' in lettura, e il banner chiede invece di ricucire
      const inLettura = (titolo) => d.p.evaluate((t) => { const id = JSON.parse(localStorage.getItem("bc_books")).find((b) => b.title === t).id; localStorage.setItem(`bc_prog_${id}`, "0.1"); }, titolo);
      const apri = async (titolo) => {
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByText(titolo).first().click();
        await d.p.getByRole("button", { name: /Apri il libro|Comincia|Riprendi|Continua/ }).first().click({ timeout: 5000 }).catch(() => {});
      };
      const banner = () => d.p.getByText(/spezzato in più pezzi/).first().isVisible().catch(() => false);
      // il verdetto si scrive dietro la pagina: si aspetta lui, poi si guarda
      const verdetto = (titolo, ok, perche) => finche(async () => { const s = await salute(titolo); return s && s.v && ok(s) ? s : null; }, 20000, perche);

      await d.p.goto(URL_APP);
      await importa(d.p, "Mille Figli.epub", await epubConContorno({ cartella: "Text/" }), "application/epub+zip");
      await inLettura("Mille Figli");
      await apri("Mille Figli");
      const sano = await verdetto("Mille Figli", () => true, "il verdetto di «Mille Figli» non si scrive");
      if (sano.giunture || sano.monconi) throw new Error(`l'indice in Text/ non si legge: ${JSON.stringify(sano)}`);
      if (await banner()) throw new Error("il banner della ricucitura su un libro sano");

      // un «più tardi» detto alla diagnosi di prima resta detto
      await importa(d.p, "Le Pagine.epub", await epubConPagine(), "application/epub+zip");
      await inLettura("Le Pagine");
      const peso = await d.p.evaluate(async () => {
        const id = JSON.parse(localStorage.getItem("bc_books")).find((b) => b.title === "Le Pagine").id;
        const db = await new Promise((r, e) => { const q = indexedDB.open("bc_library"); q.onsuccess = () => r(q.result); q.onerror = e; });
        return new Promise((r) => { const q = db.transaction("files").objectStore("files").get(id); q.onsuccess = () => r(q.result?.size ?? q.result?.byteLength ?? null); });
      });
      await scriviSalute("Le Pagine", { size: peso, monconi: 0, giunture: 5, taciuto: true });
      await apri("Le Pagine");
      const taciuto = await verdetto("Le Pagine", (s) => s.v, "il verdetto vecchio non si riguarda");
      if (!taciuto.taciuto) throw new Error(`il «più tardi» si e' perso col verdetto nuovo: ${JSON.stringify(taciuto)}`);
      await new Promise((r) => setTimeout(r, 1500));
      if (await banner()) throw new Error("il banner torna dopo un «più tardi»");

      // senza «più tardi»: il banner, il tocco, la cura che non trova niente
      await scriviSalute("Le Pagine", { ...taciuto, taciuto: false });
      await apri("Le Pagine");
      await finche(banner, 15000, "il banner della ricucitura non compare su «Le Pagine»");
      await d.p.getByText(/Ricucilo ora/).first().click();
      const detto = await finche(() => testoAvviso(d.p, /pezzi da unire/), 15000, "la ricucitura a vuoto non si dice");
      if (/reimport/i.test(detto)) throw new Error(`manda a reimportare, che rifa' la stessa cura: «${detto}»`);
      await verdetto("Le Pagine", (s) => s.vano, "la cura a vuoto non si ricorda");
      await apri("Le Pagine");
      await new Promise((r) => setTimeout(r, 3000));
      if (await banner()) throw new Error("dopo una cura a vuoto il banner torna");
      return { guasti: d.guasti, nota: `indice in Text/: ${sano.giunture} giunture; «più tardi» tenuto; a vuoto: «${detto}», poi niente banner` };
    },
  },
  {
    nome: "un PDF si importa e si apre, e l'apertura e' misurata fino alla prima pagina",
    async fai({ browser }) {
      const d = await dispositivo(browser);
      await importa(d.p, "Prova dei tempi.pdf", pdf(), "application/pdf");
      await d.p.getByText("Prova dei tempi").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(() => testoAvviso(d.p, /Pagina 1 della prova/), 25000, "il testo della prima pagina non compare");
      const ap = await finche(
        async () => (await d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_tempi") || "[]"))).find((x) => x.c === "pdf"),
        10000,
        "l'apertura del PDF non e' annotata"
      );
      if (!["codice", "byte", "libro", "pagina"].every((k) => k in ap.f)) throw new Error(`apertura del PDF misurata male: ${JSON.stringify(ap)}`);
      const registro = await d.p.evaluate(() => JSON.parse(localStorage.getItem("bc_errori") || "[]"));
      return { guasti: [...d.guasti, ...registro.map((e) => `registro: ${e.m}`)], nota: Object.entries(ap.f).map(([k, ms]) => `${k} ${ms} ms`).join(" + ") };
    },
  },
  {
    // LA VERSIONE NUOVA E LA RICARICA (il lettore: «anche se ricarico la
    // pagina mi rimane l'aggiorna»): il browser non attiva un service worker
    // in attesa finche' la sua pagina e' aperta, e ricaricare non la chiude.
    // A meta' scena si pubblica un sw.js diverso (una revisione cambiata,
    // stessa lunghezza: il server delle prove ha i pesi dall'avvio); arriva
    // il banner, e alla ricarica la versione si mette da sola
    nome: "una versione nuova in attesa si mette alla ricarica, senza tornare a chiedere «Aggiorna»",
    async fai({ browser }) {
      const file = new URL("../dist-e2e/sw.js", import.meta.url);
      const originale = readFileSync(file, "utf8");
      const index = new URL("../dist-e2e/index.html", import.meta.url);
      const html = readFileSync(index, "utf8");
      const seconda = html.replace("<title>Book Companion</title>", "<title>Book Version 2</title>");
      if (seconda === html) throw new Error("titolo di prova assente");
      // Ogni modalità parte da una registrazione pulita. Nessun callback
      // o controller della prova precedente può anticipare il clic.
      async function verifica(manuale) {
        const d = await dispositivo(browser, { misura: TABLET });
        await d.p.goto(URL_APP);
        await d.p.evaluate(() => navigator.serviceWorker.ready);
        await d.p.reload({ waitUntil: "commit" });
        await finche(() => d.p.evaluate(() => !!navigator.serviceWorker.controller), 10000, "il service worker non prende la pagina");
        // la pagina si registra al suo «load», e controlla il sw.js in quel
        // momento: la versione nuova si pubblica dopo, a pagina gia' registrata
        await d.p.waitForLoadState("load");
        if (await d.p.title() !== "Book Companion") throw new Error("build iniziale inattesa");
        // una seconda pagina dell'app aperta (la privacy: il service worker
        // la tiene, ma non fa girare l'app, che in secondo piano metterebbe
        // la versione da sola): senza, il browser a volte la mette da solo
        // alla ricarica (dipende dai tempi), e la scena passerebbe anche
        // senza la regola; con lei solo SKIP_WAITING la mette
        const altra = await d.ctx.newPage();
        await altra.goto(`${URL_APP}privacy.html`);
        await finche(() => altra.evaluate(() => !!navigator.serviceWorker.controller), 10000, "la seconda scheda non e' del service worker");
        await aspetta(1500);
        const nuova = originale.replace(/(url:"index\.html",revision:")([0-9a-f])/, (_, a, c) => a + (c === "0" ? "1" : "0"));
        if (nuova === originale || nuova.length !== originale.length) throw new Error("non trovo la revisione di index.html in sw.js");
        writeFileSync(index, seconda);
        writeFileSync(file, nuova);
        const banner = () => d.p.getByText("Una nuova versione della biblioteca è pronta").count();
        await d.p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
        await finche(banner, 15000, "la versione nuova non arriva");
        await d.p.bringToFront();
        // La scheda privacy rimane stabile durante le due navigazioni dell'app.
        // Conserva l'identità del worker atteso, anche se l'URL è sempre sw.js.
        const atteso = await altra.evaluateHandle(async () =>
          (await navigator.serviceWorker.getRegistration()).waiting);
        if (!await atteso.evaluate(worker => !!worker)) throw new Error("nessun worker in attesa prima della ricarica");
        const precedente = await d.p.evaluate(() => performance.timeOrigin);
        // Il documento può già appartenere al nuovo worker. Il contenuto
        // distingue le due build anche se il browser accorpa le navigazioni.
        let navigazioni = 0;
        const conta = frame => { if (frame === d.p.mainFrame()) navigazioni++; };
        d.p.on("framenavigated", conta);
        try {
          if (manuale) await d.p.getByRole("button", { name: "Aggiorna" }).click();
          else await d.p.reload({ waitUntil: "commit" });
          await finche(() => atteso.evaluate(async worker => {
            const reg = await navigator.serviceWorker.getRegistration();
            return reg.active === worker && worker.state === "activated" && !reg.waiting && !reg.installing;
          }), 15000, "il worker in attesa non è diventato attivo");
          await d.p.waitForFunction(async prima => {
            if (performance.timeOrigin <= prima || document.readyState !== "complete" ||
                document.title !== "Book Version 2") return false;
            const reg = await navigator.serviceWorker.getRegistration();
            return !new URL(location.href).searchParams.has("_bc_update") &&
              !!reg?.active && navigator.serviceWorker.controller === reg.active &&
              document.body?.innerText.includes("Book Companion");
          }, precedente, { timeout: 20000 });
        } catch (e) {
          const stato = await entro(d.p.evaluate(() => ({
            pagina: document.readyState, titolo: document.title, controller: navigator.serviceWorker.controller?.state,
            testo: document.body?.innerText.slice(0, 300),
          })), 2000, "documento non raggiungibile").catch(err => err.message);
          throw new Error((manuale ? "pulsante" : "ricarica") + " " + e.message + " " + JSON.stringify({ navigazioni, stato, guasti: d.guasti }).slice(0, 1000));
        } finally {
          d.p.off("framenavigated", conta);
          await atteso.dispose();
        }
        await aspetta(1500);
        if (await banner()) throw new Error("ricaricata la pagina, il banner «Aggiorna» torna");
        await d.ctx.close();
        return d.guasti;
      }
      try {
        const guasti = await verifica(false);
        writeFileSync(index, html);
        writeFileSync(file, originale);
        return { guasti: guasti.concat(await verifica(true)) };
      } finally {
        writeFileSync(index, html);
        writeFileSync(file, originale);
      }
    },
  },
  {
    // chiesto dal lettore: «per me l'importante è che l'applicazione risulti
    // funzionante anche offline e che recuperi i libri che ho salvato in locale»
    nome: "senza rete l'app si riapre sul tablet e apre i libri salvati qui: ePub, PDF e fumetto, e quel che si fa offline sale quando torna la rete",
    async fai({ browser, db }) {
      const d = await dispositivo(browser, { sessione: true, misura: TABLET });
      await importa(d.p, "La nebbia.epub", await epub(), "application/epub+zip");
      await importa(d.p, "Prova dei tempi.pdf", pdf(), "application/pdf");
      await importa(d.p, "Racconti.cbz", await fumetto(), "application/zip");
      // il service worker non prende la pagina che l'ha installato
      // (`clientsClaim: false`): la prende quella dopo, come sul tablet
      await d.p.evaluate(() => navigator.serviceWorker.ready);
      await d.p.reload();
      await finche(() => d.p.evaluate(() => !!navigator.serviceWorker.controller), 10000, "il service worker non prende la pagina");

      await d.ctx.setOffline(true);
      await d.p.close();
      const p = await d.ctx.newPage();
      const guasti = [];
      p.on("pageerror", (e) => guasti.push(e.message));
      await p.goto(URL_APP);
      await finche(() => p.getByRole("button", { name: "Libreria" }).count(), 15000, "senza rete l'app non si riapre");

      const apri = async (titolo) => {
        await p.goto(`${URL_APP}?apri=libreria`);
        await p.getByText(titolo).first().click();
        await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      };
      await apri("La nebbia");
      await finche(
        async () => {
          for (const f of p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "senza rete l'ePub non si apre"
      );
      await apri("Prova dei tempi");
      await finche(() => testoAvviso(p, /Pagina 1 della prova/), 25000, "senza rete il PDF non si apre");
      await apri("Racconti");
      await finche(
        () => p.evaluate(() => [...document.querySelectorAll("img[data-pagina]")].some((im) => im.complete && im.naturalWidth === 60)),
        25000,
        "senza rete il fumetto non mostra la pagina"
      );
      // e quel che si fa senza rete parte quando la rete torna
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByText("Prova dei tempi").first().click();
      await p.getByRole("button", { name: "Letto", exact: true }).click();
      await finche(async () => (await libriDi(p)).length && p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("bc_status_") && localStorage.getItem(k) === "read")), 5000, "il libro non si segna letto senza rete");
      await d.ctx.setOffline(false);
      await p.goto(URL_APP);
      await finche(() => db.righe().some((r) => r.title === "Prova dei tempi" && r.status === "read"), 30000, "tornata la rete, il libro letto offline non sale nel cloud");
      // SENZA RETE IL GIRO NON ARRIVA AL CLOUD, e lo annota: e' il racconto
      // di quel che e' successo, non un guasto dell'app
      const rete = (e) => e.d === "sincronizzazione" && /Failed to fetch/.test(e.m);
      const registro = (await p.evaluate(() => JSON.parse(localStorage.getItem("bc_errori") || "[]"))).filter((e) => !rete(e));
      return { guasti: [...d.guasti, ...guasti, ...registro.map((e) => `registro: ${e.m}`)] };
    },
  },
  {
    // chiesto dal lettore: «agganciare la mia applicazione baldmusic già
    // presente sul nas al mio music player», «raccolte e playlist», «una volta
    // date le credenziali non me le chieda ogni volta sullo stesso dispositivo»
    nome: "BaldMusic: si collega Navidrome una volta, le sue raccolte e playlist suonano in streaming, e riaperta l'app non chiede la password",
    async fai({ browser }) {
      const nav = await avviaNavidrome(PORTA_NAVIDROME, {
        playlist: [
          { id: "p1", name: "Disney Italia", comment: "Raccolta della cartella «Disney Italia» · BaldMusic", songCount: 2 },
          { id: "p2", name: "Da correre", songCount: 1 },
        ],
        brani: { p1: [{ id: "s1", title: "Il cerchio della vita", artist: "Ivana Spagna", duration: 30 }, { id: "s2", title: "Hakuna Matata", duration: 30 }], p2: [{ id: "s3", title: "Corsa" }] },
        audio: wav(30),
      });
      try {
        const d = await dispositivo(browser, { misura: TABLET });
        const { p } = d;
        await p.goto(`${URL_APP}?apri=musica`);
        await p.getByRole("button", { name: "Collega Navidrome" }).click();
        await p.getByRole("textbox", { name: "Indirizzo di Navidrome" }).fill(`http://localhost:${PORTA_NAVIDROME}`);
        await p.getByRole("textbox", { name: "Utente di Navidrome" }).fill("lettore");
        await p.getByLabel("Password di Navidrome").fill("sbagliata");
        await p.getByRole("button", { name: "Collega", exact: true }).click();
        await finche(() => testoAvviso(p, /non riconosce utente e password/), 8000, "la password sbagliata non si dice");
        await p.getByLabel("Password di Navidrome").fill("segreta");
        await p.getByRole("button", { name: "Collega", exact: true }).click();
        await p.getByRole("button", { name: "Suona Disney Italia" }).waitFor({ timeout: 8000 });
        if (!(await p.getByText("Playlist", { exact: true }).count())) throw new Error("le playlist non si dicono a parte");
        const salvato = await p.evaluate(() => localStorage.getItem("bc_navidrome") || "");
        if (salvato.includes("segreta")) throw new Error("la password e' rimasta nella memoria del dispositivo");
        // la raccolta si apre come una pagina coi suoi brani (il lettore: «mi è
        // possibile vedere i brani della raccolta?»), e si suona il secondo
        await p.getByRole("button", { name: "Apri Disney Italia" }).click();
        await p.getByRole("heading", { name: "Disney Italia" }).waitFor({ timeout: 5000 });
        if (await p.getByRole("button", { name: "Suona Da correre" }).count()) throw new Error("aperta la raccolta, la griglia e' ancora li'");
        await p.getByRole("button", { name: /^2\s*Hakuna Matata/ }).click();
        await finche(
          () => p.evaluate(() => { const a = document.querySelector("audio"); return a && /\/rest\/stream\?.*id=s2/.test(a.src) && !a.paused && a.currentTime > 0.2; }),
          10000,
          "il brano di BaldMusic non suona"
        );
        // «‹ Le raccolte» chiude la pagina e torna alle raccolte
        await p.getByRole("button", { name: "‹ Le raccolte" }).click();
        await p.getByRole("button", { name: "Suona Disney Italia" }).waitFor({ timeout: 5000 });
        // riaperta l'app, niente password: le raccolte ci sono ancora
        await p.goto(`${URL_APP}?apri=musica`);
        await p.getByRole("button", { name: "Suona Disney Italia" }).waitFor({ timeout: 8000 });
        if (await p.getByRole("button", { name: "Collega Navidrome" }).count()) throw new Error("riaperta l'app richiede di collegare Navidrome");
        return { guasti: d.guasti, nota: `${nav.viste.filter((v) => v.includes("/stream")).length} streaming, ${nav.viste.length} richieste` };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // chiesto dal lettore: «selezionare cosa riprodurre nelle raccolte e
    // quando si ferma la melodia ripartire dal punto in cui si è interrotta»
    nome: "in una raccolta di BaldMusic si sceglie il brano, e la musica riprende da dove si era fermata anche ad app chiusa",
    async fai({ browser }) {
      const nav = await avviaNavidrome(PORTA_NAVIDROME, notti(60));
      try {
        const d = await dispositivo(browser);
        const audio = (p) => p.evaluate(() => ({ t: document.querySelector("audio")?.currentTime ?? -1, d: document.querySelector("audio")?.duration ?? 0 }));
        await collegaBaldMusic(d.p);
        await d.p.getByRole("button", { name: "Apri Notti" }).click();
        await d.p.getByRole("button", { name: /^2\s*Camino/ }).click();
        await finche(async () => (await audio(d.p)).t > 0.5, 10000, "il brano scelto non suona");
        await d.p.evaluate(() => (document.querySelector("audio").currentTime = 40));
        // il punto si scrive mentre suona: l'app chiusa dal sistema non avvisa
        await finche(async () => JSON.parse((await d.p.evaluate(() => localStorage.getItem("bc_melodia_punti"))) || "{}")["n:s2"]?.t >= 40, 10000, "il punto non si scrive");
        // l'app uccisa di colpo, come la chiude il sistema in secondo piano:
        // nessun «Spegni», nessun evento d'uscita. Si aspetta che il processo
        // sia morto davvero, poi si chiude la pagina: una pagina nuova dello
        // stesso sito aperta prima poteva finire nel processo moribondo
        const morta = new Promise((ok) => d.p.once("crash", ok));
        const cdp = await d.ctx.newCDPSession(d.p);
        cdp.send("Page.crash").catch(() => {});
        await Promise.race([morta, aspetta(10000)]);
        await d.p.close().catch(() => {});
        const p2 = await d.ctx.newPage();
        p2.on("pageerror", (e) => d.guasti.push(e.message));
        await p2.goto(`${URL_APP}?apri=musica`);
        await p2.getByRole("button", { name: "Apri Notti" }).click();
        const detto = await finche(() => testoAvviso(p2, /eri a «Camino», 0:4\d/), 10000, "la raccolta non dice dove si era");
        await p2.getByRole("button", { name: "▶ Riprendi" }).click();
        const t = await finche(async () => {
          const a = await audio(p2);
          return a.t > 0 ? a.t : 0;
        }, 10000, "riprendendo non suona niente");
        if (t < 40) throw new Error(`«▶ Riprendi» e' ripartito da ${t.toFixed(1)} s, non da 40`);
        return { guasti: d.guasti, nota: `${detto.trim()} → ripreso a ${t.toFixed(1)} s` };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // segnalato dal lettore: «il player riproduce sempre la stessa canzone…
    // sto ascoltando la raccolta di Warhammer». Il libro ricordava il brano
    // e non la raccolta: «▶ Riprendi» lo suonava da solo, in ripetizione
    nome: "la musica di un libro riprende la sua raccolta di BaldMusic, e la raccolta va al brano dopo",
    async fai({ browser }) {
      const nav = await avviaNavidrome(PORTA_NAVIDROME, notti(3));
      try {
        const d = await dispositivo(browser, { misura: TABLET });
        const dove = () => d.p.evaluate(() => (document.body.innerText.match(/Notti · (\d) di 3/) || [])[1] || null);
        // il libro prima: entrare in biblioteca ricarica la pagina
        await importa(d.p, "La nebbia.epub", await epub(), "application/epub+zip");
        await collegaBaldMusic(d.p);
        await d.p.getByRole("button", { name: "Suona Notti" }).click();
        await finche(async () => (await dove()) === "1", 8000, "la raccolta non parte");
        await finche(async () => (await dove()) === "2", 10000, "nella sala, finito il brano, la raccolta non va avanti");
        // aperto un libro con la raccolta che suona, il libro la ricorda
        await d.p.getByRole("button", { name: "Libreria" }).first().click();
        await d.p.getByText("La nebbia").first().click();
        await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
        await finche(() => d.p.evaluate(() => Object.keys(localStorage).some((k) => /^bc_music_/.test(k) && JSON.parse(localStorage.getItem(k))?.raccolta === "nd:p1")), 10000, "il libro non ricorda la raccolta");
        // l'app riaperta, musica spenta: il libro propone la sua raccolta
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByText("La nebbia").first().click();
        await d.p.getByRole("button", { name: /Apri il libro|Continua|Comincia/ }).first().click();
        await finche(() => d.p.getByText(/Questo libro suona con la raccolta «Notti»/).count(), 10000, "il libro non propone la sua raccolta");
        await d.p.getByRole("button", { name: "▶ Riprendi" }).click();
        const src = () => d.p.evaluate(() => document.querySelector("audio")?.src || "");
        const primo = await finche(() => src(), 8000, "«▶ Riprendi» non suona niente");
        if (!/id=s2/.test(primo)) throw new Error(`«▶ Riprendi» non riparte dal brano a cui era il libro: ${primo}`);
        if (await d.p.evaluate(() => document.querySelector("audio")?.loop)) throw new Error("il brano ripreso gira in ripetizione, da solo");
        // finito il brano (tre secondi), suona quello dopo della raccolta
        await finche(async () => /id=s3/.test(await src()), 10000, "finito il brano, non arriva quello dopo");
        return { guasti: d.guasti, nota: "ripresa la raccolta dal NAS dal suo brano, e finito il brano e' arrivato il prossimo" };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // segnalato dal lettore con la foto del libro aperto: «perche' sta
    // girando in un loop infinito lo stesso brano mentre leggo?». La
    // raccolta fatta partire a caso non ha la sua raccolta nella coda, e il
    // libro ricordava «nessuna raccolta»
    nome: "la musica di un libro partita a caso riprende la raccolta di BaldMusic a caso, non un brano in ripetizione",
    async fai({ browser }) {
      const nav = await avviaNavidrome(PORTA_NAVIDROME, notti(3));
      try {
        const d = await dispositivo(browser, { misura: TABLET });
        await importa(d.p, "La nebbia.epub", await epub(), "application/epub+zip");
        await collegaBaldMusic(d.p);
        await d.p.getByRole("button", { name: "Apri Notti" }).click();
        await d.p.getByRole("button", { name: "🔀 Casuale" }).click();
        const src = () => d.p.evaluate(() => document.querySelector("audio")?.src || "");
        await finche(() => src(), 8000, "la raccolta a caso non parte");
        await d.p.getByRole("button", { name: "Libreria" }).first().click();
        await d.p.getByText("La nebbia").first().click();
        await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
        const legame = () => d.p.evaluate(() => { const k = Object.keys(localStorage).find((k) => /^bc_music_/.test(k)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
        await finche(legame, 10000, "il libro non ricorda la sua musica");
        // l'app riaperta, musica spenta: il libro propone la raccolta, e la riprende in coda
        await d.p.goto(`${URL_APP}?apri=libreria`);
        await d.p.getByText("La nebbia").first().click();
        await d.p.getByRole("button", { name: /Apri il libro|Continua|Comincia/ }).first().click();
        await finche(() => d.p.getByText(/Questo libro suona con/).count(), 10000, "il libro non propone la sua musica");
        const detto = await d.p.getByText(/Questo libro suona con/).first().innerText();
        if (!/raccolta «Notti»/.test(detto)) throw new Error(`il libro dice «${detto}»: ha dimenticato la raccolta (legame ${JSON.stringify(await legame())})`);
        await d.p.getByRole("button", { name: "▶ Riprendi" }).click();
        const primo = await finche(() => src(), 8000, "«▶ Riprendi» non suona niente");
        if (await d.p.evaluate(() => document.querySelector("audio")?.loop)) throw new Error("il brano ripreso gira in ripetizione, da solo");
        await finche(async () => (await src()) && (await src()) !== primo, 10000, "finito il brano, non arriva un altro brano della raccolta");
        return { guasti: d.guasti, nota: `legame ${JSON.stringify(await legame())}: ripresa la raccolta, e finito il brano ne e' arrivato un altro` };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // chiesto dal lettore: «vorrei novità di tutto il mondo 40k… lo vedo
    // quando apro l'applicazione». Lexicanum e' passato dietro Cloudflare:
    // le edizioni della Black Library su Hardcover
    nome: "le uscite della Black Library da Hardcover stanno nell'Ingresso, si mettono in Da prendere e, viste, se ne vanno; senza chiave nessuna domanda",
    async fai({ browser }) {
      const libri = [{ id: "w1", title: "Horus Rising", author: "Dan Abnett", saga: "Warhammer 40K", fileType: "epub", addedAt: 1 }];
      const chieste = [];
      const lexicanum = [];
      const hardcover = async ({ query, variables }) => {
        if (!/editions\(where: \{publisher/.test(query)) return { data: {} };
        chieste.push(variables.dal);
        const libro = (id, title, autori, slug) => ({ id, title, slug, contributions: autori.map((name) => ({ contribution: "Author", author: { name } })), book_series: [] });
        return { data: { editions: [
          { release_date: "2026-12-05", book: libro(1, "Throne Questoris", ["Victoria Hayward"], "throne-questoris") },
          { release_date: "2026-11-21", book: { ...libro(2, "Cold Covenant: Warhammer 40,000", ["Peter Fehervari"], "cold-covenant"), book_series: [{ position: null, series: { name: "Warhammer 40,000" } }] } },
          { release_date: "2026-11-14", book: libro(2, "Cold Covenant: Warhammer 40,000", ["Peter Fehervari"], "cold-covenant") },
        ] } };
      };
      const d = await dispositivo(browser, {
        misura: TABLET,
        hardcover,
        lexicanum: (route) => (lexicanum.push(route.request().url()), route.abort()),
        prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_hardcover_key", "chiave-finta"));`,
      });
      const { p } = d;
      await p.goto(URL_APP);
      await finche(() => p.getByText("Uscite del 40K").count(), 10000, "nell'Ingresso non ci sono le uscite del 40K");
      await finche(() => p.getByText(/^2 libri nuovi della Black Library/).count(), 5000, "non dice quanti libri nuovi");
      if (!(await p.getByText("Cold Covenant", { exact: true }).count())) throw new Error("il titolo non e' ripulito dalla collana, o un libro a due edizioni non e' uno");
      const link = await p.getByRole("link", { name: "Hardcover ↗" }).first().getAttribute("href");
      if (link !== "https://hardcover.app/books/throne-questoris") throw new Error(`il collegamento porta a ${link}`);
      await p.getByRole("button", { name: "Metti «Throne Questoris» in Da prendere" }).click();
      await finche(() => p.getByText("✓ in Da prendere").count(), 3000, "il tocco non dice che il libro e' in Da prendere");
      await p.getByRole("button", { name: "✓ Viste" }).click();
      await finche(async () => !(await p.getByText("Uscite del 40K").count()), 3000, "viste, le uscite restano nell'Ingresso");
      await p.reload();
      await aspetta(2500);
      if (await p.getByText("Uscite del 40K").count()) throw new Error("riaperta l'app, le uscite viste tornano");
      if (chieste.length !== 1) throw new Error(`Hardcover e' stato chiesto ${chieste.length} volte in sei ore`);
      if (lexicanum.length) throw new Error(`l'Ingresso ha chiesto a Lexicanum: ${lexicanum[0]}`);
      // chi legge il 40K senza la chiave di Hardcover, e chi non lo legge, non chiedono niente
      const senza = await dispositivo(browser, { misura: TABLET, hardcover, prima: `localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});` });
      await senza.p.goto(URL_APP);
      const altro = await dispositivo(browser, { misura: TABLET, hardcover, prima: `localStorage.setItem("bc_hardcover_key", "chiave-finta"); localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify([{ id: "m1", title: "Mort", author: "Terry Pratchett", fileType: "epub", addedAt: 1 }]))});` });
      await altro.p.goto(URL_APP);
      await aspetta(2500);
      if (chieste.length !== 1 || (await altro.p.getByText("Uscite del 40K").count()) || (await senza.p.getByText("Uscite del 40K").count())) throw new Error("senza chiave, o senza il 40K, si e' chiesto a Hardcover");
      return { guasti: [...d.guasti, ...senza.guasti, ...altro.guasti], nota: "2 libri nuovi, «Throne Questoris» in Da prendere, viste e sparite, una domanda in sei ore, Lexicanum mai" };
    },
  },
  {
    // chiesto dal lettore dopo «I libri dei tuoi autori» tolta: le guide
    // scritte a mano, a partire da Gaunt's Ghosts. Sul suo tablet sta sotto
    // «Warhammer 40K» accanto all'Eresia, e di Gaunt's non ha niente
    nome: "Gaunt's Ghosts ed Eisenhorn: i loro cammini accanto all'Eresia, l'omnibus che contiene i romanzi, i mancanti in Da prendere, e la guida si apre anche senza volumi",
    async fai({ browser }) {
      const w = (id, title) => ({ id, title, author: "Dan Abnett", saga: "Warhammer 40K", fileType: "epub", addedAt: 1 });
      const libri = [
        w("h1", "Horus Rising"),
        w("h2", "Know No Fear"),
        w("h3", "Prospero Burns"),
        w("g1", "First and Only"),
        w("e1", "Eisenhorn Omnibus"),
        { id: "m1", title: "Mort", author: "Terry Pratchett", saga: "Discworld", fileType: "epub", addedAt: 1 },
      ];
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: `
          localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
          localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));`,
      });
      const { p } = d;
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: /^Warhammer 40K/ }).first().click();
      // due guide sullo stesso ripiano, un tasto per una
      await finche(() => p.getByRole("button", { name: "📜 Gaunt's Ghosts" }).count(), 8000, "sul ripiano del 40K non c'e' il cammino di Gaunt's Ghosts");
      if (!(await p.getByRole("button", { name: "📜 The Horus Heresy" }).count())) throw new Error("il cammino dell'Eresia e' sparito dal ripiano del 40K");
      // le tre del ripiano, e le guide del 40K da cominciare (Ravenor e le
      // saghe di `data/warhammer40k.js`) dietro un tasto solo
      if ((await p.getByRole("button", { name: /^📜 / }).count()) !== 4) throw new Error("sul ripiano del 40K non ci sono tre cammini e il tasto delle altre guide (Eresia, Gaunt's Ghosts, Eisenhorn, «Altre N guide»)");
      if (await p.getByRole("button", { name: "📜 Ravenor · 0/3" }).count()) throw new Error("le guide accanto non stanno dietro il loro tasto");
      await p.getByRole("button", { name: /^📜 Altre \d+ guide$/ }).click();
      // «dove vedo le saghe che mi mancano?»: la guida del 40K mai cominciata sta accanto, col conto
      await p.getByRole("button", { name: "📜 Ravenor · 0/3" }).click();
      await finche(() => p.getByText(/Hai 0 dei 3 volumi della guida/).count(), 5000, "la guida di Ravenor accanto non si apre");
      await p.getByRole("button", { name: "Chiudi" }).click();
      await p.getByRole("button", { name: "📜 Gaunt's Ghosts" }).click();
      await finche(() => p.getByText("Il cammino · Gaunt's Ghosts").count(), 5000, "il cammino di Gaunt's Ghosts non si apre");
      await finche(() => p.getByText(/Hai 1 dei 15 volumi della guida/).count(), 3000, "il cammino non dice 1 dei 15");
      // «altri N dei tuoi libri»: l'Eresia e l'omnibus di Eisenhorn stanno fuori da questa guida
      for (const ciclo of ["The Founding (1-3)", "The Victory (12-15)"]) if (!(await p.getByText(ciclo).count())) throw new Error(`nel cammino manca il ciclo «${ciclo}»`);
      if (await p.getByRole("button", { name: "Metti «First and Only» in Da prendere" }).count()) throw new Error("si propone di prendere un volume che hai");
      await p.getByRole("button", { name: "Metti «Ghostmaker» in Da prendere" }).click();
      await finche(() => p.getByText("✓ in Da prendere").count(), 3000, "il tocco non dice che «Ghostmaker» e' in Da prendere");
      const lista = await p.evaluate(() => JSON.parse(localStorage.getItem("bc_da_prendere") || "[]"));
      if (!lista.some((v) => v.titolo === "Ghostmaker" && v.autore === "Dan Abnett" && v.saga === "Gaunt's Ghosts" && v.numero === 2)) throw new Error(`«Ghostmaker» non e' in lista con saga e numero: ${JSON.stringify(lista)}`);
      await p.getByRole("button", { name: "Chiudi" }).click();
      // EISENHORN: il lettore ha l'omnibus, cioe' i primi tre romanzi
      await finche(() => p.getByRole("button", { name: "📜 Eisenhorn" }).count(), 5000, "sul ripiano del 40K non c'e' il cammino di Eisenhorn");
      await p.getByRole("button", { name: "📜 Eisenhorn" }).click();
      await finche(() => p.getByText(/Hai 3 dei 4 volumi della guida/).count(), 5000, "con l'omnibus il cammino di Eisenhorn non dice 3 dei 4");
      if (!(await p.getByText(/dentro «Eisenhorn Omnibus»/).count())) throw new Error("i romanzi dentro l'omnibus non dicono dove sono");
      if (await p.getByRole("button", { name: "Metti «Malleus» in Da prendere" }).count()) throw new Error("si propone di prendere Malleus, che sta nell'omnibus");
      await p.getByRole("button", { name: "Metti «The Magos» in Da prendere" }).click();
      await finche(() => p.getByText("✓ in Da prendere").count(), 3000, "il tocco non dice che «The Magos» e' in Da prendere");
      await p.getByRole("button", { name: "Chiudi" }).click();
      // il Mondo Disco ha il suo cammino anche se l'Eresia ha piu' volumi
      await p.getByRole("button", { name: /Tutte le raccolte/ }).click();
      await p.getByRole("button", { name: /^Discworld/ }).first().click();
      await finche(() => p.getByRole("button", { name: "📜 Il cammino" }).count(), 5000, "il ripiano del Mondo Disco non ha piu' il suo cammino");

      // UN ALTRO DISPOSITIVO, SENZA NESSUN GAUNT'S: la guida da «Da prendere»
      const altro = await dispositivo(browser, {
        misura: TABLET,
        prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify([w("h1", "Horus Rising")]))});`,
      });
      const q = altro.p;
      await q.goto(URL_APP);
      await q.getByRole("button", { name: /Da prendere/ }).first().click();
      await finche(() => q.getByText("📜 Le guide complete").count(), 8000, "in Da prendere non ci sono le guide");
      await q.getByRole("button", { name: /^Gaunt's Ghosts/ }).click();
      await finche(() => q.getByText(/Hai 0 dei 15 volumi della guida/).count(), 5000, "la guida senza volumi non si apre");
      await q.getByRole("button", { name: "Metti «First and Only» in Da prendere" }).click();
      await finche(() => q.getByText("✓ in Da prendere").count(), 3000, "il tocco non dice che e' in Da prendere");
      // l'indietro chiude prima il cammino, e la lista sotto si e' riletta
      await q.goBack();
      await finche(async () => !(await q.getByText("Il cammino · Gaunt's Ghosts").count()), 3000, "l'indietro non chiude il cammino");
      await finche(() => q.getByText("La tua lista").count(), 3000, "chiuso il cammino non si torna a Da prendere");
      // la lista era vuota quando il cammino si e' aperto: si rilegge o resta vuota
      await finche(async () => !(await q.getByText(/^Ancora vuota/).count()) && (await q.getByText("First and Only", { exact: true }).count()) > 0, 3000, "la lista sotto non mostra la voce messa dal cammino");
      return { guasti: [...d.guasti, ...altro.guasti], nota: "tre cammini sul ripiano del 40K e Ravenor accanto a 0/3, Ghostmaker e The Magos in lista, l'omnibus da' 3 dei 4 di Eisenhorn, il Disco ha il suo tasto, la guida si apre senza volumi da Da prendere" };
    },
  },
  {
    // chiesto dal lettore: «aggiungere libri o saghe senza dover per forza
    // caricare il libro… mi aggiungi la copertina», e «quando aggiungo il
    // nome di una saga in automatico mi aggiungi nell'ordine corretto i
    // libri con copertina». Poi il file si sceglie dalla scheda, e ci entra
    nome: "schede senza file: una saga dal suo nome o dal suo autore, in ordine e con le copertine, e il file scelto dalla scheda entra in quella scheda",
    async fai({ browser }) {
      const w = (id, title) => ({ id, title, author: "Dan Abnett", saga: "Warhammer 40K", series: "The Horus Heresy", fileType: "epub", addedAt: 1 });
      const libri = [w("h1", "Horus Rising"), w("h2", "Know No Fear")];
      const cercate = [];
      const immagine = pngRighe(300, 450, 4, [200, 40, 40], [20, 20, 20]);
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: `
          localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
          localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));`,
        catalogo: (url) => {
          if (!/search\.json/.test(url)) return null;
          const q = new URL(url).searchParams;
          cercate.push(q.get("title"));
          return { docs: [{ key: `/works/${cercate.length}`, title: q.get("title"), author_name: ["Dan Abnett"], cover_i: 1000 + cercate.length }] };
        },
        copertine: () => immagine,
      });
      const { p } = d;
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: "📥 Senza file" }).click();
      await p.getByRole("textbox", { name: "Nome della saga" }).fill("Gaunt's Ghosts");
      await p.getByRole("button", { name: "🔍 Cerca i libri" }).click();
      await finche(() => p.getByText(/«Gaunt's Ghosts»: l'elenco della guida dell'app/).count(), 5000, "la saga non si trova fra le guide");
      if ((await p.getByRole("combobox", { name: "Raccolta" }).inputValue()) !== "Warhammer 40K") throw new Error("la raccolta proposta non e' quella del 40K del lettore");
      // e la serie accanto, come l'Eresia nel 40K (il lettore: «anche il nome della serie»)
      if ((await p.getByRole("combobox", { name: "Serie", exact: true }).inputValue()) !== "Gaunt's Ghosts") throw new Error("la serie proposta non e' Gaunt's Ghosts");
      // si toglie l'ultimo: l'elenco si mostra prima di scriverlo
      await p.locator("label", { hasText: "The Anarch" }).getByRole("checkbox").uncheck();
      await p.getByRole("button", { name: "📥 Aggiungi 14 schede" }).click();
      await finche(() => testoAvviso(p, /14 schede senza file sullo scaffale/), 5000, "l'aggiunta non si dice");
      const nuove = (await libriDi(p)).filter((b) => b.fileType === "nessuno");
      if (nuove.length !== 14) throw new Error(`schede senza file: ${nuove.length}`);
      const ordine = nuove.sort((a, b) => a.sagaOrder - b.sagaOrder).map((b) => `${b.sagaOrder} ${b.title}`).join(" | ");
      if (!/^1 First and Only \| 2 Ghostmaker \| 3 Necropolis/.test(ordine) || /Anarch/.test(ordine)) throw new Error(`l'ordine non e' quello della guida: ${ordine}`);
      if (!nuove.every((b) => b.fileTolto && b.saga === "Warhammer 40K" && b.series === "Gaunt's Ghosts" && b.author === "Dan Abnett")) throw new Error(`saga, serie o autore sbagliati: ${JSON.stringify(nuove[0])}`);
      // IL PANNELLO RESTA APERTO («magari voglio rimanere lì e aggiungerne
      // altre»): lo dice accanto al tasto, e quel che e' entrato e' gia' sullo scaffale
      await finche(() => p.getByRole("status").filter({ hasText: "✓ 14 schede aggiunte in «Warhammer 40K». Puoi cercarne un'altra." }).count(), 5000, "aggiunta la saga, il pannello non resta aperto a dirlo");
      if ((await p.getByText("✓ è già sullo scaffale").count()) < 14) throw new Error("le schede appena aggiunte non risultano gia' sullo scaffale nell'elenco");
      if (!(await p.getByRole("button", { name: "Spunta quelli da aggiungere" }).count())) throw new Error("il tasto offre ancora di aggiungere quel che e' entrato");
      await p.getByRole("button", { name: "Chiudi", exact: true }).click();
      // le copertine scendono dopo, due alla volta
      const copertine = () =>
        p.evaluate(
          () =>
            new Promise((ok) => {
              const r = indexedDB.open("bc_library");
              r.onsuccess = () => {
                const q = r.result.transaction("covers").objectStore("covers").getAllKeys();
                q.onsuccess = () => ok(q.result.length);
              };
            })
        );
      await finche(async () => (await copertine()) >= 14, 15000, "le copertine delle schede non arrivano");
      // nella raccolta stanno coi loro titoli, e il cammino non le conta fra i tuoi
      await p.getByRole("button", { name: /^Warhammer 40K/ }).first().click();
      await finche(() => p.getByRole("button", { name: "📜 Gaunt's Ghosts" }).count(), 5000, "le schede non portano il cammino di Gaunt's Ghosts sul ripiano");
      await p.getByRole("button", { name: "📜 Gaunt's Ghosts" }).click();
      await finche(() => p.getByText(/Hai 0 dei 15 volumi della guida/).count(), 5000, "il cammino conta le schede senza file fra i libri che hai");
      if ((await p.getByText("📥 sullo scaffale, senza file").count()) < 14) throw new Error("le righe del cammino non dicono «senza file»");
      await p.getByRole("button", { name: "Chiudi" }).click();
      // IL FILE SCELTO DALLA SCHEDA ENTRA IN QUELLA SCHEDA, anche col titolo scritto diverso
      const ghost = nuove.find((b) => b.title === "Ghostmaker");
      await p.getByText("Ghostmaker", { exact: true }).first().evaluate((e) => e.closest("button").click());
      const scelta = p.waitForEvent("filechooser");
      await p.getByRole("button", { name: "📂 Scegli il file" }).click();
      await finche(() => testoAvviso(p, /Questa scheda non ha ancora il suo ebook/), 5000, "la scheda senza file non dice di scegliere l'ebook");
      await (await scelta).setFiles({ name: "Ghostmaker (Gaunt's Ghosts Book 2).epub", mimeType: "application/epub+zip", buffer: await epub({ titolo: "Ghostmaker (Gaunt's Ghosts Book 2)", autore: "Dan Abnett" }) });
      await finche(async () => (await libriDi(p)).find((b) => b.id === ghost.id)?.fileType === "epub", 15000, "il file non e' entrato nella scheda di Ghostmaker");
      const dopo = await libriDi(p);
      const sua = dopo.find((b) => b.id === ghost.id);
      if (sua.fileTolto || sua.title !== "Ghostmaker" || sua.sagaOrder !== 2) throw new Error(`la scheda di Ghostmaker dopo il file: ${JSON.stringify(sua)}`);
      if (dopo.length !== libri.length + 14) throw new Error(`il file ha fatto una scheda nuova accanto: ${dopo.length} libri`);
      // UN LIBRO SOLO: «a quale saga appartiene di quelle che ho già
      // creato?», e uno che c'e' gia' non si aggiunge di nuovo
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: "📥 Senza file" }).click();
      const titolo = p.getByRole("textbox", { name: "Titolo", exact: true });
      await titolo.fill("Ghostmaker");
      await p.getByRole("textbox", { name: "Autore", exact: true }).fill("Dan Abnett");
      await finche(() => p.getByText(/Questo libro è già sullo scaffale/).count(), 5000, "il libro che c'e' gia' non si dice");
      if (await p.getByRole("button", { name: "📥 Aggiungi", exact: true }).isEnabled()) throw new Error("il libro che c'e' gia' si puo' aggiungere di nuovo");
      if (!(await p.getByRole("button", { name: /^Warhammer 40K · \d+$/ }).count())) throw new Error("le raccolte dell'autore non si propongono");
      await titolo.fill("Malleus");
      await p.getByRole("button", { name: "🔍 Di che saga è?" }).click();
      await finche(() => p.getByText(/È nella guida di Eisenhorn: va in «Warhammer 40K», Eisenhorn, n° 2/).count(), 5000, "Malleus non si riconosce nella raccolta del 40K");
      const proposta = `${await p.getByRole("combobox", { name: "Saga", exact: true }).inputValue()} ${await p.getByRole("textbox", { name: "Numero", exact: true }).inputValue()}`;
      if ((await p.getByPlaceholder("Serie", { exact: true }).inputValue()) !== "Eisenhorn") throw new Error("la serie proposta per Malleus non si vede");
      if (proposta !== "Warhammer 40K 2") throw new Error(`la proposta scritta nei campi: ${proposta}`);
      await p.getByRole("button", { name: "📥 Aggiungi", exact: true }).click();
      await finche(async () => (await libriDi(p)).some((b) => b.title === "Malleus"), 5000, "Malleus non entra");
      const malleus = (await libriDi(p)).find((b) => b.title === "Malleus");
      if (`${malleus.saga}|${malleus.series}|${malleus.sagaOrder}` !== "Warhammer 40K|Eisenhorn|2") throw new Error(`Malleus sullo scaffale: ${JSON.stringify(malleus)}`);
      // LA RACCOLTA SI SCEGLIE («permettimi anche di metterlo in una raccolta
      // o saga se serve»): i campi propongono le raccolte che hai e, scelta
      // la raccolta, le sue serie (aggiunto Malleus, il pannello e' ancora li')
      const opzioni = (id) => p.evaluate((x) => [...document.querySelectorAll(`#${x} option`)].map((o) => o.value), id);
      const campoRaccolta = p.getByPlaceholder("Raccolta", { exact: true });
      if ((await campoRaccolta.getAttribute("list")) !== "bc-raccolte" || !(await opzioni("bc-raccolte")).includes("Warhammer 40K")) throw new Error(`il campo della raccolta non propone le raccolte: ${await opzioni("bc-raccolte")}`);
      await campoRaccolta.fill("warhammer 40k");
      await finche(async () => (await opzioni("bc-serie-libro")).includes("Eisenhorn") && (await opzioni("bc-serie-libro")).includes("Gaunt's Ghosts"), 5000, "scelta la raccolta, le sue serie non si propongono");
      if ((await p.getByPlaceholder("Serie", { exact: true }).getAttribute("list")) !== "bc-serie-libro") throw new Error("il campo della serie non ha l'elenco");
      // UN MANGA SENZA FILE («l'aggiungi senza file vale anche per manga e
      // fumetti?»): il tipo scelto nel pannello, e lo scaffale lo sa subito
      await p.getByRole("button", { name: "🏮 Manga", exact: true }).click();
      const unoSolo = async (titolo) => {
        await p.getByRole("textbox", { name: "Titolo", exact: true }).fill(titolo);
        await p.getByRole("textbox", { name: "Autore", exact: true }).fill("Eiichiro Oda");
        await campoRaccolta.fill("One Piece");
        await p.getByRole("button", { name: "📥 Aggiungi", exact: true }).click();
        await finche(async () => (await libriDi(p)).some((b) => b.title === titolo), 5000, `«${titolo}» non entra`);
      };
      await unoSolo("One Piece, Vol. 1");
      const op = (await libriDi(p)).find((b) => b.title === "One Piece, Vol. 1");
      if (op.tipo !== "manga" || op.fileType !== "nessuno") throw new Error(`il manga senza file: ${JSON.stringify(op)}`);
      // E UNO AGGIUNTO FRA I LIBRI SEGUE LA SUA SAGA («come lo cambio e lo
      // posso mettere sotto fumetti?»): segnarne uno basta
      await p.getByRole("button", { name: "📖 Libri", exact: true }).click();
      await unoSolo("One Piece, Vol. 2");
      if ((await libriDi(p)).find((b) => b.title === "One Piece, Vol. 2").tipo) throw new Error("il secondo volume e' nato con un tipo: la prova non prova niente");
      await p.getByRole("button", { name: "Chiudi", exact: true }).click();
      await p.getByRole("button", { name: "🏮 Manga", exact: true }).click();
      await finche(() => p.getByRole("button", { name: "One Piece: 2 volumi" }).count(), 5000, "fra i manga non ci sono tutt'e due i One Piece senza file");
      if (await p.getByText("Warhammer 40K", { exact: true }).count()) throw new Error("fra i manga ci sono i romanzi del 40K");
      // il secondo «Tutti» e' quello dei tipi
      await p.getByRole("button", { name: "Tutti", exact: true }).nth(1).click();
      // UN MONDO INTERO («fai le guide di Cosmoverso e Malazan»): tutte le
      // sue guide, una dopo l'altra, in una raccolta
      await p.getByRole("button", { name: "📥 Senza file" }).click();
      await p.getByRole("textbox", { name: "Nome della saga" }).fill("Cosmoverso");
      await p.getByRole("button", { name: "🔍 Cerca i libri" }).click();
      await finche(() => p.getByText(/«Cosmere»: tutte le guide dell'app di questo mondo/).count(), 5000, "il Cosmere non si trova come mondo");
      if (!(await p.getByRole("button", { name: "📥 Aggiungi 18 schede" }).count())) throw new Error("il Cosmere non ha i suoi diciotto romanzi");
      if ((await p.getByRole("combobox", { name: "Raccolta" }).inputValue()) !== "Cosmere") throw new Error("senza Cosmere sullo scaffale, la raccolta proposta non e' il mondo");
      // LE SAGHE DI UN AUTORE («permettimi la ricerca per autore»): la
      // guida dell'app e la serie di Wikidata, e un tocco porta i libri
      const tipo = (...q) => q.map((id) => ({ mainsnak: { datavalue: { value: { id } } } }));
      const libroW = (en, n) => ({ labels: { en: { value: en } }, claims: { P31: tipo("Q7725634"), P7937: tipo("Q8261"), P50: tipo("Q1"), P179: [{ mainsnak: { datavalue: { value: { id: "Q11" } } }, qualifiers: { P1545: [{ datavalue: { value: String(n) } }] } }] } });
      const W = { Q1: { labels: { en: { value: "Jonathan Stroud" } }, claims: { P106: tipo("Q6625963") } }, Q11: { labels: { en: { value: "Bartimaeus Sequence" } }, claims: { P31: tipo("Q1667921") } }, Q30: { labels: { en: { value: "Heroes of the Valley" } }, claims: { P31: tipo("Q7725634"), P7937: tipo("Q8261"), P50: tipo("Q1"), P179: [{ mainsnak: { datavalue: { value: { id: "Q12" } } }, qualifiers: { P1545: [{ datavalue: { value: "1" } }] } }] } }, Q12: { labels: { en: { value: "Valley Tales" } }, claims: { P31: tipo("Q1667921") } }, Q31: libroW("The Amulet of Samarkand", 1), Q32: { labels: { en: { value: "Buried Fire" } }, claims: { P31: tipo("Q7725634"), P7937: tipo("Q8261"), P50: tipo("Q1") } } };
      const altro = await dispositivo(browser, {
        misura: TABLET,
        wikidata: async (q) => {
          if (q.get("action") === "wbsearchentities") return { search: [{ id: "Q1" }] };
          if (q.get("action") === "query" && /P50=Q1/.test(q.get("srsearch"))) return { query: { search: [{ title: "Q30" }, { title: "Q31" }, { title: "Q32" }] } };
          if (q.get("action") === "query") return { query: { search: [{ title: "Q30" }] } };
          return { entities: Object.fromEntries(q.get("ids").split("|").filter((i) => W[i]).map((i) => [i, W[i]])) };
        },
      });
      const a = altro.p;
      await a.goto(`${URL_APP}?apri=libreria`);
      await a.getByRole("button", { name: "📥 Senza file" }).click();
      await a.getByRole("textbox", { name: "Autore delle saghe" }).fill("Jonathan Stroud");
      await a.getByRole("button", { name: "🔍 Le sue saghe" }).click();
      await finche(() => a.getByRole("button", { name: /📜 Lockwood & Co\. · 5 libri/ }).count(), 8000, "fra le saghe dell'autore manca la guida di Lockwood");
      if (!(await a.getByRole("button", { name: /📜 Bartimaeus · 4 libri/ }).count())) throw new Error("fra le saghe dell'autore manca la guida di Bartimaeus");
      if (await a.getByRole("button", { name: /^Bartimaeus Sequence/ }).count()) throw new Error("la serie di Wikidata che ha gia' la sua guida si ripete");
      await a.getByRole("button", { name: /^Valley Tales · 1 libro/ }).click();
      await finche(() => a.getByText("Heroes of the Valley").count(), 8000, "toccata la saga di Wikidata, i suoi libri non arrivano");
      // e i suoi libri che Wikidata non mette in nessuna serie («e le altre
      // saghe di questo autore non le consideri?»)
      await a.getByRole("button", { name: /📚 Altri libri · 1 libro/ }).click();
      await finche(() => a.getByText(/I suoi libri che su Wikidata non stanno in nessuna serie/).count(), 8000, "gli altri libri dell'autore non si aprono");
      if (!(await a.getByText("Buried Fire").count())) throw new Error("fra gli altri libri manca Buried Fire");
      await a.getByRole("button", { name: /📜 Lockwood & Co\./ }).click();
      await finche(() => a.getByText(/«Lockwood & Co\.»: l'elenco della guida/).count(), 5000, "toccata la guida, i suoi libri non arrivano");
      if (!(await a.getByRole("button", { name: "📥 Aggiungi 5 schede" }).count())) throw new Error("i cinque libri di Lockwood non si possono aggiungere");
      return { guasti: [...d.guasti, ...altro.guasti], nota: `14 schede in ordine sotto «Warhammer 40K», ${await copertine()} copertine, Ghostmaker col suo ePub nella sua scheda e non raddoppiato, Malleus riconosciuto nel 40K, il Cosmere come mondo; le saghe di Stroud: le guide, la serie di Wikidata e gli altri libri` };
    },
  },
  {
    // chiesto dal lettore: «siti affidabili dove vedere la lista completa
    // delle serie ce l'abbiamo?», poi «sì, aggiungi hardcover»
    nome: "con la chiave di Hardcover nelle Impostazioni, una saga si trova su Hardcover: un romanzo per numero, le storie di mezzo e l'annunciato senza spunta",
    async fai({ browser }) {
      const chiavi = [];
      const libriCercati = [];
      // il narratore davanti all'autore, come Hardcover lo da' per «Pile of Bones»
      const libro = (position, id, title, { anno = 2015, data = `${anno}-10-06`, lettori = 900, lingua = "eng" } = {}) => ({
        position,
        book: { id, title, release_year: anno, release_date: data, users_count: lettori, contributions: [{ contribution: "Narrator", author: { name: "Kieran Culkin" } }, { contribution: "Author", author: { name: "Rick  Riordan" } }], default_physical_edition: { language: { code3: lingua } } },
      });
      const d = await dispositivo(browser, {
        misura: TABLET,
        // il terzo volume c'e' gia', col nome del suo file: lo dice il posto, non il titolo
        prima: () => {
          if (!localStorage.getItem("bc_books"))
            localStorage.setItem("bc_books", JSON.stringify([{ id: "mc3", title: "Magnus Chase 03 (2017) (retail)", author: "", saga: "Rick Riordan", series: "Magnus Chase and the Gods of Asgard", sagaOrder: 3, fileType: "epub", fileTolto: true, addedAt: 1 }]));
        },
        hardcover: async ({ query, variables }, chiave) => {
          chiavi.push(chiave);
          if (/query_type: "Series"/.test(query)) return { data: { search: { results: { hits: [{ document: { id: "1585", name: "Magnus Chase and the Gods of Asgard", readers_count: 2729 } }, { document: { id: "260530", name: "Magnus Chase ve Asgard Tanrıları", readers_count: 0 } }] } } } };
          // le copertine che mancano: la ricerca di un libro col suo indirizzo
          if (/query_type: "Book"/.test(query)) {
            libriCercati.push(variables.q);
            return { data: { search: { results: { hits: /Hammer of Thor/.test(variables.q) ? [{ document: { title: "The Hammer of Thor", author_names: ["Rick Riordan"], users_count: 900, image: { url: "https://assets.hardcover.app/editions/2/thor.jpg" } } }] : [] } } } };
          }
          if (/series_by_pk/.test(query) && variables.id === 1585)
            return { data: { series_by_pk: { id: 1585, name: "Magnus Chase and the Gods of Asgard", book_series: [
              libro(1, 1, "Yaz Kılıcı", { lettori: 2000, lingua: "tur" }),
              libro(1, 2, "The Sword of Summer"),
              libro(1.5, 3, "Hotel Valhalla Guide to the Norse Worlds", { anno: 2016 }),
              libro(2, 4, "The Hammer of Thor", { anno: 2016 }),
              libro(3, 5, "The Ship of the Dead", { anno: 2017 }),
              libro(4, 6, "The Next Magnus", { anno: 2030, data: "2030-05-01", lettori: 3 }),
            ] } } };
          return { data: {} };
        },
      });
      const { p } = d;
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("textbox", { name: "Chiave di Hardcover" }).fill("Bearer hc_pat_prova");
      await p.getByRole("button", { name: "Salva la chiave di Hardcover" }).click();
      await finche(() => p.getByText(/✓ Chiave salvata: in «📥 Senza file»/).count(), 5000, "la chiave di Hardcover non si salva");
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: "📥 Senza file" }).click();
      await p.getByRole("textbox", { name: "Nome della saga" }).fill("Magnus Chase");
      await p.getByRole("button", { name: "🔍 Cerca i libri" }).click();
      await finche(() => p.getByText(/«Magnus Chase and the Gods of Asgard» su Hardcover/).count(), 8000, "la saga non si trova su Hardcover");
      if (!chiavi.length || !chiavi.every((c) => c === "Bearer hc_pat_prova")) throw new Error(`la chiave non arriva com'e' scritta da Hardcover: ${chiavi.join(" | ")}`);
      for (const t of ["The Sword of Summer", "The Hammer of Thor", "The Ship of the Dead", "The Next Magnus"]) if (!(await p.getByText(t, { exact: true }).count())) throw new Error(`nell'elenco manca «${t}»`);
      if (await p.getByText("Yaz Kılıcı", { exact: true }).count()) throw new Error("nell'elenco c'e' la traduzione turca");
      // la storia di mezzo (il lettore: «non mi consideri anche le storie di intramezzo?»): c'e', al suo numero, senza spunta
      const storia = p.locator("label", { hasText: "Hotel Valhalla Guide to the Norse Worlds" });
      if (!(await storia.getByText(/storia di mezzo/).count()) || !(await storia.getByText("n° 1.5").count())) throw new Error("la storia di mezzo non si vede al suo numero");
      if (await storia.getByRole("checkbox").isChecked()) throw new Error("la storia di mezzo parte spuntata");
      if (await p.locator("label", { hasText: "The Next Magnus" }).getByRole("checkbox").isChecked()) throw new Error("il libro annunciato parte spuntato");
      if (!(await p.locator("label", { hasText: "The Next Magnus" }).getByText(/annunciato/).count())) throw new Error("il libro annunciato non lo dice");
      await p.getByRole("combobox", { name: "Raccolta" }).fill("Rick Riordan");
      if ((await p.getByRole("combobox", { name: "Serie", exact: true }).inputValue()) !== "Magnus Chase and the Gods of Asgard") throw new Error("la serie proposta non e' quella di Hardcover");
      // nella raccolta e nella serie scelte il terzo c'e' gia' (il lettore: «non lo avevi già visto nella raccolta?»)
      await finche(() => p.locator("label", { hasText: "The Ship of the Dead" }).getByText(/già sullo scaffale/).count(), 5000, "il volume gia' nella raccolta col suo numero non si riconosce");
      await p.getByRole("button", { name: "📥 Aggiungi 2 schede" }).click();
      // (l'avviso dell'aggiunta lo copre subito quello delle copertine: qui il catalogo non risponde)
      await finche(async () => (await libriDi(p)).filter((b) => b.fileType === "nessuno").length === 2, 5000, "le due schede non entrano");
      const nuove = (await libriDi(p)).filter((b) => b.fileType === "nessuno").sort((a, b) => a.sagaOrder - b.sagaOrder);
      const scritte = nuove.map((b) => `${b.sagaOrder} ${b.title} · ${b.saga} / ${b.series} · ${b.author}`).join(" | ");
      if (scritte !== "1 The Sword of Summer · Rick Riordan / Magnus Chase and the Gods of Asgard · Rick Riordan | 2 The Hammer of Thor · Rick Riordan / Magnus Chase and the Gods of Asgard · Rick Riordan")
        throw new Error(`le schede: ${scritte}`);
      // LE COPERTINE CHE MANCANO (il lettore: «sì, mostra le copertine di
      // Hardcover quando mancano»): sullo scaffale la sua, dove la nostra non c'e'
      await p.keyboard.press("Escape");
      await p.goto(`${URL_APP}?apri=libreria`);
      await finche(() => p.locator('img[src="https://assets.hardcover.app/editions/2/thor.jpg"]').count(), 10000, "la copertina di Hardcover non si mostra");
      const senza = await p.evaluate(() => [...document.querySelectorAll("img")].filter((i) => /assets\.hardcover\.app/.test(i.src)).length);
      if (senza !== 1) throw new Error(`copertine di Hardcover sullo scaffale: ${senza} (attesa una: le altre Hardcover non le ha)`);
      if (!libriCercati.some((q) => /The Sword of Summer/.test(q))) throw new Error("i libri senza copertina non si cercano");
      return { guasti: d.guasti, nota: `${chiavi.length} domande a Hardcover; ${scritte.split(" | ").length} schede in «Rick Riordan», serie Magnus Chase, 1–2 (il 3 c'era gia' col nome del file); la traduzione turca fuori, la storia di mezzo 1.5 e l'annunciato senza spunta; la copertina di Hardcover dove manca (${libriCercati.length} libri cercati)` };
    },
  },
  {
    // chiesto dal lettore davanti alle raccolte dei manga: «permettimi di
    // mettere tutti i volumi all'interno di una raccolta come letti o meno e
    // di valutare l'intera saga con un suo voto»
    nome: "in una raccolta si segnano tutti i volumi letti e si vota la saga, e il tablet lo vede",
    async fai({ browser, db }) {
      const semina = () => {
        if (localStorage.getItem("bc_books")) return;
        const libri = [1, 2, 3, 4].map((i) => ({ id: `be${i}`, title: `Berserk ${i}`, author: "Kentaro Miura", saga: "Berserk", sagaOrder: i, fileType: "cbz", addedAt: i, rating: i === 1 ? 5 : 0 }));
        localStorage.setItem("bc_books", JSON.stringify(libri));
      };
      const raccolte = () => localStorage.setItem("bc_vista", JSON.stringify({ aspetto: "raccolte" }));
      const pc = await dispositivo(browser, { sessione: true, prima: `(${semina})(); (${raccolte})();` });
      await pc.p.goto(`${URL_APP}?apri=libreria`);
      await finche(() => db.righe().length >= 4, 20000, "i volumi non salgono");
      await pc.p.getByRole("button", { name: /^Berserk/ }).first().click();
      await finche(() => testoAvviso(pc.p, /media dei volumi ★ 5 \(1 votato su 4\)/), 8000, "la raccolta non dice la media dei volumi");
      // il voto parte da solo, prima di ogni altro cambio
      await pc.p.getByRole("button", { name: "4.5 stelle" }).first().click();
      const voto = () => (db.prefs()?.raccolte_fav || []).find((x) => x.id === "voto|saga:berserk")?.voto;
      await finche(() => voto() === 4.5, 15000, `il voto non sale (lassu': ${voto()})`);
      await pc.p.getByRole("button", { name: "✓ Tutti letti" }).click();
      await finche(() => testoAvviso(pc.p, /^Segno 4 volumi letti\?$/), 5000, "non chiede conferma");
      await pc.p.getByRole("button", { name: "Sì" }).click();
      await finche(() => db.righe().filter((r) => r.status === "read").length === 4, 15000, `i letti non salgono (${db.righe().filter((r) => r.status === "read").length})`);
      const tab = await dispositivo(browser, { sessione: true, prima: `(${raccolte})();` });
      await tab.p.goto(`${URL_APP}?apri=libreria`);
      await finche(() => testoAvviso(tab.p, /^tutti letti ✓$/), 20000, "sul tablet la raccolta non e' tutta letta");
      const visto = await finche(() => testoAvviso(tab.p, /★ 4,5/), 10000, "sul tablet il voto della saga non c'e'");
      return { guasti: [...pc.guasti, ...tab.guasti], nota: `4 volumi letti e «${visto.trim()}» sul tablet` };
    },
  },
  {
    // chiesto dal lettore, lasciato Drive: «fai sapere al PC quali libri sono
    // sul tablet». Il libro aggiunto sul tablet compariva sul PC col
    // triangolo «né qui né nel cloud», e aperto finiva sul guasto.
    nome: "il libro aggiunto sul tablet, sul PC sta «sul tablet» e non è perduto, e da «Apri» se ne sceglie il file",
    async fai({ browser, db }) {
      const tab = await dispositivo(browser, { sessione: true, misura: TABLET });
      const libro = await epub();
      await importa(tab.p, "La nebbia.epub", libro, "application/epub+zip");
      const id = (await libriDi(tab.p)).find((b) => b.title === "La nebbia").id;
      const voce = () => (db.prefs()?.raccolte_fav || []).find((x) => x.id.startsWith("qui|") && x.libri?.includes(id));
      await finche(() => voce()?.nome === "tablet", 20000, `il tablet non dice lassu' cosa tiene (${JSON.stringify(db.prefs()?.raccolte_fav)})`);
      await finche(() => db.righe().some((r) => r.id === id), 20000, "la scheda del tablet non sale");

      // il selettore dei file del computer: la prima volta il lettore annulla
      const prima = `window.showOpenFilePicker = async (o) => {
        window.__chiesto = o;
        if (!window.__scelta) throw new DOMException("annullato", "AbortError");
        const f = window.__scelta;
        return [{ getFile: async () => f }];
      };`;
      const pc = await dispositivo(browser, { sessione: true, prima });
      await pc.p.goto(`${URL_APP}?apri=libreria`);
      await finche(async () => (await libriDi(pc.p)).some((b) => b.id === id), 20000, "il libro non scende sul PC");
      const segno = await finche(() => pc.p.locator('span[title="Sta sul tablet: lì si legge"]').count(), 15000, "sul dorso non c'e' il segno del tablet");
      await aspetta(1500);
      const perso = await testoAvviso(pc.p, /né qui né nel cloud/);
      if (perso) throw new Error(`sul PC il libro del tablet e' detto perduto: «${perso}»`);
      if (await pc.p.locator('span[title^="Né qui né nel cloud"]').count()) throw new Error("sul dorso c'e' il triangolo dei perduti");

      await pc.p.getByText("La nebbia").first().click();
      await pc.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      const detto = await finche(() => testoAvviso(pc.p, /^Questo libro sta sul tablet 📱/), 8000, "aprendolo, il PC non dice che sta sul tablet");
      if (await pc.p.locator("iframe").count()) throw new Error("il reader si e' aperto su un libro che qui non c'e'");
      const chiesto = await pc.p.evaluate(() => window.__chiesto?.id);
      if (chiesto !== "bc-hdd") throw new Error(`«Apri» non porta alle cartelle del disco: ${chiesto}`);
      // la seconda volta sceglie il file, ed entra nella sua scheda
      await pc.p.evaluate((b) => { window.__scelta = new File([new Uint8Array(b)], "La nebbia.epub", { type: "application/epub+zip" }); }, [...libro]);
      await pc.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(async () => {
        const n = await pc.p.evaluate(async (id) => {
          const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = ko; });
          return await new Promise((ok) => { const g = db.transaction("files").objectStore("files").count(id); g.onsuccess = () => ok(g.result); g.onerror = () => ok(0); });
        }, id);
        return n === 1;
      }, 15000, "il file scelto non entra nella scheda del tablet");
      const schede = (await libriDi(pc.p)).filter((b) => b.title === "La nebbia");
      if (schede.length !== 1) throw new Error(`le schede della nebbia sul PC: ${schede.length}`);
      return { guasti: [...pc.guasti, ...tab.guasti], nota: `${segno} segno 📱 · «${detto}» · poi il file scelto entra nella sua scheda` };
    },
  },
  {
    // chiesto dal lettore, col tablet pieno: «su E ho tutto salvato quindi
    // non si perde il file originale». Il PC controlla il disco e lo dice
    // lassu'; il tablet propone di togliere gli ebook dei letti che il disco
    // ha, e solo quelli.
    nome: "il tablet libera spazio: via gli ebook letti che il disco del computer ha, e solo quelli",
    async fai({ browser, db }) {
      const tab = await dispositivo(browser, { sessione: true, misura: TABLET });
      await importa(tab.p, "La nebbia.epub", await epub(), "application/epub+zip");
      await importa(tab.p, "Il faro.epub", await epub({ titolo: "Il faro" }), "application/epub+zip");
      await importa(tab.p, "Il ponte.epub", await epub({ titolo: "Il ponte" }), "application/epub+zip");
      await importa(tab.p, "Il bosco.epub", await epub({ titolo: "Il bosco" }), "application/epub+zip");
      const ids = Object.fromEntries((await libriDi(tab.p)).map((b) => [b.title, b.id]));
      // letti la nebbia, il bosco e il faro; il ponte e' in lettura
      await tab.p.evaluate((ids) => {
        localStorage.setItem(`bc_status_${ids["La nebbia"]}`, "read");
        localStorage.setItem(`bc_status_${ids["Il bosco"]}`, "read");
        localStorage.setItem(`bc_status_${ids["Il faro"]}`, "read");
        localStorage.setItem(`bc_status_${ids["Il ponte"]}`, "reading");
      }, ids);

      await finche(() => Object.values(ids).every((id) => db.righe().some((r) => r.id === id)), 20000, "i libri del tablet non salgono");
      // sul disco del computer ci sono la nebbia, il bosco e il ponte, il faro no
      const prima = `window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });`;
      const pc = await dispositivo(browser, { sessione: true, prima });
      await pc.p.goto(`${URL_APP}?apri=libreria`);
      await finche(async () => (await libriDi(pc.p)).filter((b) => Object.values(ids).includes(b.id)).length === 4, 20000, "i libri del tablet non scendono sul PC");
      await pc.p.evaluate(async () => {
        const r = await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
        const libri = await (await r.getDirectoryHandle("book-companion", { create: true })).getDirectoryHandle("Libri", { create: true });
        for (const nome of ["La nebbia.epub", "Il bosco.epub", "Il ponte.epub"]) {
          const w = await (await libri.getFileHandle(nome, { create: true })).createWritable();
          await w.write(new Uint8Array(400).fill(1));
          await w.close();
        }
      });
      await pc.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await pc.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => pc.p.getByText(/Sul disco ci sono 3 volumi della biblioteca/).count(), 10000, "il rapporto del disco non si vede");

      await finche(() => (db.prefs()?.raccolte_fav || []).some((v) => v.disco && v.libri?.length === 3), 20000, "il PC non dice lassu' cosa ha il disco");
      // il tablet lo sa al giro dopo
      await tab.p.goto(`${URL_APP}?apri=libreria`);
      await tab.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      const tasto = tab.p.getByRole("button", { name: /🧹 Libera spazio: 2 libri letti sono anche sul disco del computer/ });
      await finche(() => tasto.count(), 20000, "sul tablet non c'e' «Libera spazio»");
      const faro = await finche(() => testoAvviso(tab.p, /Un libro letto non era sul disco del computer/), 5000, "il letto che il disco non ha non si dice");
      await tasto.click();
      const elenco = await tab.p.locator("li").allInnerTexts();
      if (!elenco.some((t) => /La nebbia/.test(t)) || !elenco.some((t) => /Il bosco/.test(t)) || elenco.some((t) => /Il faro|Il ponte/.test(t))) throw new Error(`nell'elenco: ${elenco.join(" | ")}`);
      await tab.p.getByRole("button", { name: "Togli i 2 ebook" }).click();
      await finche(() => testoAvviso(tab.p, /2 ebook tolti/), 8000, "il tablet non dice di aver tolto gli ebook");
      const libri = await libriDi(tab.p);
      const tolto = (t) => libri.find((b) => b.id === ids[t])?.fileTolto === true;
      if (!tolto("La nebbia") || !tolto("Il bosco") || tolto("Il faro") || tolto("Il ponte")) throw new Error(`segnati: ${libri.filter((b) => b.fileTolto).map((b) => b.title).join(", ")}`);
      const byte = await tab.p.evaluate(async (ids) => {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = ko; });
        const c = (id) => new Promise((ok) => { const g = db.transaction("files").objectStore("files").count(id); g.onsuccess = () => ok(g.result); g.onerror = () => ok(-1); });
        return [await c(ids["La nebbia"]), await c(ids["Il bosco"]), await c(ids["Il faro"]), await c(ids["Il ponte"])].join(",");
      }, ids);
      if (byte !== "0,0,1,1") throw new Error(`file sul tablet (nebbia, bosco, faro, ponte): ${byte}`);
      return { guasti: [...tab.guasti, ...pc.guasti], nota: `via la nebbia e il bosco; restano il faro («${faro.slice(0, 40)}…») e il ponte in lettura` };
    },
  },
  {
    // chiesto dal lettore sul PC, 1920 di larghezza: «far si' che occupi bene
    // lo spazio a schermo». La colonna stava a 960 e mezzo schermo restava vuoto
    nome: "sul computer largo la colonna usa tutto lo schermo, sul tablet resta com'era",
    async fai({ browser }) {
      const prima = () => {
        if (localStorage.getItem("bc_books")) return;
        localStorage.setItem("bc_books", JSON.stringify([{ id: "m", title: "Mort", author: "Terry Pratchett", fileType: "epub", addedAt: 1 }]));
        localStorage.setItem("bc_status_m", "reading");
      };
      const pc = await dispositivo(browser, { misura: { viewport: { width: 1920, height: 1040 } }, prima });
      await pc.p.goto(URL_APP);
      const larga = await finche(() => pc.p.evaluate(() => document.querySelector("main")?.getBoundingClientRect().width), 8000, "l'Ingresso non si vede");
      // tutta la finestra (il lettore: «affinché venga preso tutto lo schermo»): a 1440 restavano 214 pixel vuoti per parte
      if (larga < 1919) throw new Error(`sul PC la colonna e' larga ${larga} su 1920`);
      // le stanze accanto al libro in mano, sopra le file; sul tablet in fondo
      const sopra = (p) =>
        p.evaluate(() => {
          const stanza = [...document.querySelectorAll("button")].find((b) => /Il giardino/.test(b.textContent))?.getBoundingClientRect();
          const libro = [...document.querySelectorAll("button")].find((b) => /Comincia|Riprendi/.test(b.textContent))?.getBoundingClientRect();
          return stanza && libro ? stanza.top < libro.bottom && stanza.left > libro.right - 1 : null;
        });
      await finche(() => sopra(pc.p).then((x) => x !== null), 8000, "il libro in mano o le stanze non si vedono");
      if ((await sopra(pc.p)) !== true) throw new Error("sul PC le stanze non stanno accanto al libro in mano");
      // e nella stessa fascia, alte quanto lui: allineate in fondo
      // galleggiavano a meta' altezza sotto un vuoto (la foto del lettore)
      const fascia = await pc.p.evaluate(() => {
        const bottoni = [...document.querySelectorAll("button")];
        const libro = bottoni.find((b) => /Comincia|Riprendi/.test(b.textContent)).getBoundingClientRect();
        const stanze = bottoni.find((b) => /Il giardino/.test(b.textContent)).parentElement.getBoundingClientRect();
        return [libro.top, libro.bottom, stanze.top, stanze.bottom].map(Math.round);
      });
      if (Math.abs(fascia[0] - fascia[2]) > 1 || Math.abs(fascia[1] - fascia[3]) > 1)
        throw new Error(`sul PC il libro sta fra ${fascia[0]} e ${fascia[1]}, le stanze fra ${fascia[2]} e ${fascia[3]}`);
      // la finestra stretta: le stanze tornano in fondo senza riaprire l'app
      await pc.p.setViewportSize({ width: 1100, height: 1040 });
      await finche(() => sopra(pc.p).then((x) => x === false), 5000, "stringendo la finestra le stanze restano accanto al libro");
      const tab = await dispositivo(browser, { misura: TABLET, prima });
      await tab.p.goto(URL_APP);
      const t = await finche(() => tab.p.evaluate(() => [document.querySelector("main")?.getBoundingClientRect().width, document.documentElement.scrollWidth, innerWidth]), 8000, "l'Ingresso del tablet non si vede");
      if (t[0] !== t[2] || t[1] > t[2]) throw new Error(`sul tablet: colonna ${t[0]}, pagina ${t[1]}, schermo ${t[2]}`);
      await finche(() => sopra(tab.p).then((x) => x !== null), 8000, "sul tablet il libro in mano o le stanze non si vedono");
      if ((await sopra(tab.p)) !== false) throw new Error("sul tablet le stanze non stanno in fondo");
      // e sdraiato e' largo 1503, ma con la scrittura ×1,5 non e' un computer
      const sdr = await dispositivo(browser, { misura: { ...TABLET, viewport: { width: 1503, height: 902 } }, prima });
      await sdr.p.goto(URL_APP);
      await finche(() => sopra(sdr.p).then((x) => x !== null), 8000, "sul tablet sdraiato il libro in mano o le stanze non si vedono");
      if ((await sopra(sdr.p)) !== false) throw new Error("sul tablet sdraiato le stanze sono salite accanto al libro");
      return { guasti: [...pc.guasti, ...tab.guasti, ...sdr.guasti], nota: `PC: colonna ${Math.round(larga)} su 1920, stanze accanto al libro · tablet: colonna a tutta larghezza (${t[2]}), niente che sborda, stanze in fondo anche sdraiato` };
    },
  },
  {
    // chiesto dal lettore: «E le altre saghe?» diceva «correggi il numero
    // di uno dei due nella scheda» e non ci portava. Ogni riga apre la
    // scheda del volume di cui parla; due numeri uguali, un tasto ciascuno.
    nome: "«E le altre saghe?» apre la scheda del volume di cui parla",
    async fai({ browser }) {
      const prima = () => {
        if (localStorage.getItem("bc_books")) return;
        const v = (id, title, saga, n) => ({ id, title, author: "A", saga, sagaOrder: n, fileType: "epub", addedAt: 1 });
        localStorage.setItem(
          "bc_books",
          JSON.stringify([v("s9", "Spawn Nove", "Spawn", 9), v("s10a", "Spawn Dieci", "Spawn", 10), v("s10b", "Spawn Dieci bis", "Spawn", 10), v("m1", "Mort", "Discworld", 1)])
        );
        localStorage.setItem("bc_status_s9", "read");
        localStorage.setItem("bc_status_m1", "read");
      };
      const d = await dispositivo(browser, { misura: TABLET, prima });
      await d.p.goto(URL_APP);
      const apri = d.p.getByRole("button", { name: /E le altre saghe/ });
      await finche(() => apri.isVisible(), 8000, "«E le altre saghe?» non c'e'");
      await apri.click();
      const titoloInScheda = (t) => d.p.evaluate((t) => [...document.querySelectorAll("input")].some((i) => i.value === t), t);
      // due numeri uguali: un tasto per volume, e il secondo apre il secondo
      const bis = d.p.getByRole("button", { name: "Apri «Spawn Dieci bis» ›" });
      await finche(() => bis.isVisible(), 5000, "la riga dei due n° 10 non ha il tasto del secondo volume");
      if (!(await d.p.getByRole("button", { name: "Apri «Spawn Dieci» ›" }).isVisible())) throw new Error("manca il tasto del primo n° 10");
      await bis.click();
      await finche(() => titoloInScheda("Spawn Dieci bis"), 8000, "il tasto non apre la scheda di «Spawn Dieci bis»");
      // e una riga con un volume solo si tocca tutta
      await d.p.goto(URL_APP);
      await finche(() => apri.isVisible(), 8000, "tornati all'Ingresso, «E le altre saghe?» non c'e'");
      await apri.click();
      const mort = d.p.getByRole("button", { name: /Discworld: «Mort»/ });
      await finche(() => mort.isVisible(), 5000, "la riga di Mort non si tocca");
      const alta = (await mort.boundingBox()).height;
      if (alta < 44) throw new Error(`la riga di Mort e' alta ${alta}px, meno di un dito`);
      await mort.click();
      await finche(() => titoloInScheda("Mort"), 8000, "la riga di Mort non apre la sua scheda");
      return { guasti: d.guasti, nota: "i due n° 10 di Spawn hanno un tasto ciascuno, la riga di Mort (alta un dito) apre la sua scheda" };
    },
  },
  {
    // chiesto dal lettore: «fammi fare il login senza usare google», poi
    // «voglio cancellare l'accesso a google per la mia applicazione». Il
    // pannello d'ingresso ha email e password in vista, e niente Google.
    // Poi «fai come per Ciak»: «Password dimenticata?» manda l'email di
    // reimpostazione, e il ritorno (`type=recovery`) chiede la password.
    nome: "si entra con email e password, senza Google, e «Password dimenticata?» fa scegliere la password",
    async fai({ browser, db }) {
      const d = await dispositivo(browser, { misura: TABLET });
      await d.p.goto(URL_APP);
      await d.p.getByRole("button", { name: "Sincronizzazione" }).first().click();
      await d.p.getByRole("button", { name: /Sincronizzazione nel cloud/ }).first().click();
      const email = d.p.getByPlaceholder("la-tua@email.it");
      await finche(() => email.isVisible(), 8000, "il campo dell'email non si vede subito");
      if (!(await d.p.getByPlaceholder("password").isVisible())) throw new Error("il campo della password non si vede");
      if (!(await d.p.getByRole("button", { name: "Entra", exact: true }).isVisible())) throw new Error("il tasto «Entra» non si vede");
      const testo = await d.p.locator("body").innerText();
      if (/google/i.test(testo)) throw new Error(`nel pannello c'e' ancora Google: ${testo.match(/.{0,40}google.{0,40}/i)?.[0]}`);
      // «Password dimenticata?»: l'email di reimpostazione, che riporta alla radice
      await email.fill("prova@esempio.it");
      await d.p.getByRole("button", { name: /Password dimenticata/ }).click();
      await finche(() => testoAvviso(d.p, /scegli la password nuova/), 5000, "il pannello non dice di aprire l'email");
      const ritorno = await finche(() => db.link().at(-1), 5000, "l'email di reimpostazione non parte");
      if (ritorno !== new URL(URL_APP).origin) throw new Error(`il link riporta a ${ritorno}`);
      // aperto il link: Supabase torna con `type=recovery`, e si chiede subito la password
      const t = await dispositivo(browser, { misura: TABLET });
      const sessione = new URLSearchParams({ access_token: "a.b.c", refresh_token: "r", expires_in: "3600", expires_at: String(Math.floor(Date.now() / 1000) + 3600), token_type: "bearer", type: "recovery" });
      await t.p.goto(`${URL_APP}#${sessione}`);
      const campo = t.p.getByPlaceholder("Nuova password");
      await finche(() => campo.isVisible(), 10000, "tornati dal link, la password nuova non si chiede");
      if (!(await t.p.getByText("🔑 Scegli la nuova password").isVisible())) throw new Error("manca il titolo della password nuova");
      // scritta due volte: se non sono uguali non parte
      await campo.fill("segreta123");
      await t.p.getByPlaceholder("Ripetila").fill("segreta124");
      await t.p.getByRole("button", { name: "Salva" }).first().click();
      await finche(() => testoAvviso(t.p, /non sono uguali/), 5000, "due password diverse non si dicono");
      if (db.password().length) throw new Error("due password diverse sono partite lo stesso");
      await t.p.getByPlaceholder("Ripetila").fill("segreta123");
      await t.p.getByRole("button", { name: "Salva" }).first().click();
      await finche(() => db.password().includes("segreta123"), 5000, "la password nuova non arriva a Supabase");
      await finche(async () => !(await t.p.getByText("🔑 Scegli la nuova password").count()), 5000, "la richiesta della password resta lì dopo averla salvata");
      // un link scaduto torna con l'errore nel frammento: si dice, e l'indirizzo si pulisce
      const s = await dispositivo(browser, { misura: TABLET });
      await s.p.goto(`${URL_APP}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`);
      await finche(() => testoAvviso(s.p, /scaduto o è già stato usato/), 10000, "il link scaduto non si dice");
      if (!(await s.p.getByPlaceholder("la-tua@email.it").isVisible())) throw new Error("col link scaduto il pannello d'ingresso non e' aperto");
      const resta = await s.p.evaluate(() => location.hash);
      if (resta) throw new Error(`l'errore resta nell'indirizzo: ${resta}`);
      return { guasti: [...d.guasti, ...t.guasti, ...s.guasti], nota: "email e password in vista, nessun Google · «Password dimenticata?» manda la reimpostazione, al ritorno la password due volte · il link scaduto si dice" };
    },
  },
  {
    // chiesto dal lettore: «un mini player fatto come si deve, come se
    // avessi YouTube o Spotify»
    nome: "il lettore della musica va avanti, torna indietro, salta nel brano e suona il prossimo scelto",
    async fai({ browser }) {
      const nav = await avviaNavidrome(PORTA_NAVIDROME, notti(200));
      try {
      const d = await dispositivo(browser);
      const t = () => d.p.evaluate(() => document.querySelector("audio")?.currentTime ?? -1);
      const dove = (n) => finche(() => testoAvviso(d.p, new RegExp(`Notti · ${n} di 3`)), 8000, `non si arriva al brano ${n} di 3`);
      await collegaBaldMusic(d.p);
      await d.p.getByRole("button", { name: "Suona Notti" }).click();
      await finche(async () => (await t()) > 0.3, 10000, "non suona");

      // la barretta fuori dalla sala: ⏭, poi ⏮ subito (brano prima)
      await d.p.getByRole("button", { name: "Ingresso" }).first().click();
      await d.p.getByRole("button", { name: "Brano dopo" }).click();
      await dove(2);
      await d.p.getByRole("button", { name: "Brano prima" }).click();
      await dove(1);
      // ⏮ a brano avviato riavvolge e resta li'
      await d.p.evaluate(() => (document.querySelector("audio").currentTime = 30));
      await d.p.getByRole("button", { name: "Brano prima" }).click();
      await aspetta(400);
      const riavvolto = await t();
      if (riavvolto > 3) throw new Error(`«⏮» a brano avviato non riavvolge: ${riavvolto.toFixed(1)} s`);
      await dove(1);

      // nella sala: la barra si tocca a meta' brano, e «Prossimi» suona il brano scelto
      await d.p.getByRole("button", { name: "Musica" }).first().click();
      const barra = d.p.getByRole("slider", { name: "Punto del brano" });
      await finche(async () => Number(await barra.getAttribute("aria-valuemax")) > 100, 8000, "la barra non conosce la durata");
      const r = await barra.boundingBox();
      await d.p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
      await aspetta(400);
      const meta = await t();
      if (Math.abs(meta - 100) > 12) throw new Error(`toccata a meta' la barra, il brano e' a ${meta.toFixed(1)} s invece di ~100`);
      await d.p.getByRole("button", { name: "Arpa" }).first().click();
      await dove(3);
      // il timer e' un tasto solo: le durate si aprono da lui, e scelta una
      // il tasto dice quanto manca. La durata si cerca col nome ESATTO: il
      // tasto del timer diventa «🌙 15 min», e un nome cercato come pezzo
      // trovava lui, a menu gia' chiuso, ogni volta che il conto arrivava
      // prima del controllo
      const durata = () => d.p.getByRole("button", { name: "15 min", exact: true });
      if (await durata().count()) throw new Error("le durate del timer stanno in vista");
      await d.p.getByRole("button", { name: "🌙 Timer" }).click();
      await durata().click();
      await finche(async () => !(await durata().count()), 3000, "scelta la durata, le durate restano aperte");
      const orologio = await finche(() => d.p.getByRole("button", { name: /^🌙 \d/ }).textContent().catch(() => null), 3000, "il tasto del timer non dice quanto manca");
      return { guasti: d.guasti, nota: `⏭ ⏮ e il riavvolgimento (${riavvolto.toFixed(1)} s), barra a ${meta.toFixed(0)} s, «Arpa» dai prossimi, timer «${orologio.trim()}»` };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // chiesto dal lettore: l'Oracolo anche per fumetti e manga, «dalli tutti
    // e 3». L'API di Anthropic e' finta: risponde e annota cosa le arriva
    nome: "l'Oracolo guarda le tavole di un fumetto: la tavola a schermo, dove eravamo, chi e' il personaggio toccato",
    async fai({ browser }) {
      const chieste = [];
      const oracolo = async (corpo) => {
        chieste.push(corpo);
        return { content: [{ type: "text", text: `Risposta finta ${chieste.length}` }], usage: { input_tokens: 1000, output_tokens: 20 }, stop_reason: "end_turn" };
      };
      const d = await dispositivo(browser, { oracolo, prima: () => localStorage.setItem("bc_ai_key", "sk-finta") });
      await importa(d.p, "Il segreto di Arcadia.cbz", await fumettoLungo(30), "application/zip");
      await d.p.getByText("Il segreto di Arcadia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      const vista = () =>
        d.p.evaluate(() => {
          const ims = [...document.querySelectorAll("img[data-pagina]")].filter((x) => getComputedStyle(x.closest("[style]")).opacity !== "0.01" && !x.closest("[data-dopo]") && !x.hasAttribute("data-dopo") && !x.hasAttribute("data-via"));
          if (!ims.length || ims.some((im) => !im.complete || !im.naturalWidth)) return [];
          return ims.map((x) => Number(x.dataset.pagina));
        });
      await finche(async () => (await vista()).length, 20000, "il fumetto non si apre");
      for (let i = 0; i < 20 && !(await vista()).includes(14); i++) {
        const prima = (await vista()).join();
        await d.p.keyboard.press("ArrowRight");
        await finche(async () => (await vista()).join() !== prima && (await vista()).length, 8000, "la voltata non arriva");
      }
      const aSchermo = await vista();
      if (!aSchermo.includes(14)) throw new Error(`non si arriva a pagina 14 (${aSchermo})`);
      const fino = Math.max(...aSchermo);
      const immagini = (c) => c.messages[0].content.filter((b) => b.type === "image").length;
      const pagineDette = (c) => c.messages[0].content.filter((b) => b.type === "text").flatMap((b) => [...b.text.matchAll(/[Pp]agin[ae] (\d+)/g)].map((m) => Number(m[1])));
      const senzaTitolo = (c) => {
        if (/Arcadia/.test(JSON.stringify(c))) throw new Error("il titolo e' arrivato al modello");
      };

      // 1. la tavola a schermo
      // le tre domande stanno nel menu di un tasto solo
      const domanda = async (nome) => {
        await d.p.getByRole("button", { name: "Oracolo", exact: true }).click();
        await d.p.getByRole("menuitem", { name: nome }).click();
      };
      await domanda(/Cosa succede/);
      await finche(() => testoAvviso(d.p, /Risposta finta 1/), 10000, "la risposta sulla tavola non compare");
      if (immagini(chieste[0]) !== aSchermo.length) throw new Error(`la tavola manda ${immagini(chieste[0])} immagini, a schermo ${aSchermo.length}`);
      senzaTitolo(chieste[0]);

      // 2. dove eravamo: mai oltre la pagina a cui sei
      await d.p.getByRole("button", { name: "Chiudi il pannello" }).click();
      await domanda(/Dove eravamo/);
      await finche(() => testoAvviso(d.p, /Risposta finta 2/), 10000, "il riassunto non compare");
      const viste = pagineDette(chieste[1]);
      if (viste.some((n) => n > fino)) throw new Error(`il riassunto ha visto pagine dopo la ${fino}: ${viste}`);
      if (immagini(chieste[1]) > 10 || !viste.includes(fino)) throw new Error(`riassunto: ${immagini(chieste[1])} immagini, pagine ${viste}`);
      senzaTitolo(chieste[1]);

      // 3. chi e': si tocca il personaggio sulla tavola
      await d.p.getByRole("button", { name: "Chiudi il pannello" }).click();
      await domanda(/Chi è costui/);
      await finche(() => testoAvviso(d.p, /Tocca il personaggio/), 5000, "non chiede di toccare il personaggio");
      const tavola = d.p.locator(`img[data-pagina="${aSchermo[0]}"]`).first();
      const r = await tavola.boundingBox();
      await d.p.mouse.click(r.x + r.width / 2, r.y + r.height / 3);
      await finche(() => testoAvviso(d.p, /Risposta finta 3/), 10000, "la scheda del personaggio non compare");
      const chi = pagineDette(chieste[2]);
      if (chi.at(-1) !== aSchermo[0] || chi.slice(0, -1).some((n) => n >= aSchermo[0])) throw new Error(`chi e': pagine ${chi}, toccata la ${aSchermo[0]}`);
      senzaTitolo(chieste[2]);
      // la tavola cerchiata ha davvero il cerchio rosso (la pagina 14 e' azzurra)
      const ultima = chieste[2].messages[0].content.filter((b) => b.type === "image").at(-1).source.data;
      const rossi = await d.p.evaluate(async (b64) => {
        const im = new Image();
        im.src = `data:image/jpeg;base64,${b64}`;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const g = c.getContext("2d");
        g.drawImage(im, 0, 0);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i] > 200 && px[i + 1] < 80 && px[i + 2] < 80) n++;
        return n;
      }, ultima);
      if (rossi < 20) throw new Error(`nella tavola mandata non c'e' il cerchio rosso (${rossi} pixel rossi)`);
      // 4. tradurre e' una domanda a parte: «Cosa succede» non traduce
      await d.p.getByRole("button", { name: "Chiudi il pannello" }).click();
      await domanda(/Traduci i balloon/);
      await finche(() => testoAvviso(d.p, /Risposta finta 4/), 10000, "la traduzione non compare");
      if (!/Traduci in italiano balloon/.test(chieste[3].system) || /Traduci/.test(chieste[0].system)) throw new Error("racconto e traduzione non sono due domande");
      if (immagini(chieste[3]) !== aSchermo.length) throw new Error(`la traduzione manda ${immagini(chieste[3])} immagini, a schermo ${aSchermo.length}`);
      senzaTitolo(chieste[3]);
      return { guasti: d.guasti, nota: `a schermo ${aSchermo.join("+")}: tavola ${immagini(chieste[0])} img, traduzione a parte, riassunto ${immagini(chieste[1])} img (fino a ${fino}), chi e' ${immagini(chieste[2])} img, cerchio di ${rossi} pixel` };
    },
  },
  {
    // segnalato dal lettore con una foto di Hellboy: «la disposizione non mi
    // fa proprio impazzire». Il suo tablet e' 902×1503 a densita' 1,33, a
    // dito, aperto nel browser (dal suo rapporto: non 1280×800 a densita' 1,
    // come si credeva), e li' la scrittura e' ×1,5. Con la musica accesa la
    // barra andava su tre righe nei fumetti, e su piu' ancora in ePub e PDF:
    // la musica nella riga del titolo le riporta a due
    nome: "sul tablet del lettore in verticale, con la musica accesa, le barre dei tre lettori stanno su due righe",
    async fai({ browser }) {
      const ctx = await browser.newContext({ viewport: { width: 902, height: 1503 }, screen: { width: 902, height: 1503 }, deviceScaleFactor: 1.33, hasTouch: true, isMobile: true });
      await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort());
      const p = await ctx.newPage();
      const guasti = [];
      p.on("pageerror", (e) => guasti.push(e.message));
      await importa(p, "Il segreto di Arcadia.cbz", await fumettoLungo(6), "application/zip");
      await importa(p, "La nebbia.epub", await epub(), "application/epub+zip");
      await importa(p, "Carte.pdf", pdf(3), "application/pdf");
      // un brano dal nome lungo: e' la musica che allargava la barra
      const nav = await avviaNavidrome(PORTA_NAVIDROME, { ...notti(200), brani: { p1: [{ id: "s1", title: "D&D Dark Ambient Campaign Music", duration: 200 }, { id: "s2", title: "Camino", duration: 200 }] } });
      try {
      await collegaBaldMusic(p);
      await p.getByRole("button", { name: "Suona Notti" }).click();
      await finche(() => p.evaluate(() => (document.querySelector("audio")?.currentTime || 0) > 0.2), 10000, "non suona");
      // le righe della barra: i tasti si raggruppano per altezza del centro
      const misura = () =>
        p.evaluate(() => {
          const chiudi = document.querySelector('[aria-label="Chiudi il libro"]');
          if (!chiudi) return null;
          const barra = chiudi.closest("div[style*='position: absolute']");
          // la linguetta dell'ePub sporge sotto la barra: non e' una riga
          const fondo = barra.getBoundingClientRect().bottom;
          const centri = [...barra.querySelectorAll("button")].map((b) => b.getBoundingClientRect()).filter((r) => r.height && r.bottom <= fondo).map((r) => r.top + r.height / 2).sort((x, y) => x - y);
          const righe = centri.filter((c, i) => i === 0 || c - centri[i - 1] > 30).length;
          return { alta: Math.round(barra.getBoundingClientRect().height), righe, musica: !!barra.querySelector('[aria-label="Pausa musica"]') };
        });
      const note = [];
      for (const titolo of ["Il segreto di Arcadia", "La nebbia", "Carte"]) {
        await p.getByRole("button", { name: "Libreria" }).first().click();
        await p.getByText(titolo).first().click();
        await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
        // a dito il libro si apre senza barre: un tocco solo, a pagina pronta,
        // le chiama (due di fila sarebbero un doppio tocco)
        if (titolo === "Il segreto di Arcadia") await finche(() => p.locator("img[data-pagina]").count(), 20000, "il fumetto non si apre");
        await aspetta(2500);
        if (!(await misura())) await p.touchscreen.tap(451, 750);
        const m = await finche(async () => {
          const x = await misura();
          return x?.musica && x;
        }, 8000, `la barra di «${titolo}» non c'e', o senza la musica`);
        if (m.righe > 2) throw new Error(`la barra di «${titolo}» va su ${m.righe} righe (${m.alta} px)`);
        note.push(`${titolo.split(" ").pop()} ${m.alta} px`);
        if (titolo === "Il segreto di Arcadia") {
          await p.getByRole("button", { name: "Oracolo", exact: true }).click();
          await finche(() => p.getByRole("menuitem", { name: /Dove eravamo/ }).count(), 3000, "il menu dell'Oracolo non si apre");
          await p.keyboard.press("Escape");
        }
        // IL PANNELLO APPESO ALLA BARRA VA E VIENE CON LEI (chiesto dal
        // lettore: «appaia e scompaia assieme all'header e non rimanga
        // appesa da sola»): la luce del fumetto, la notte del PDF
        const pannelli = {
          "Il segreto di Arcadia": [["Pagina", () => p.getByText("Luminosità", { exact: true })], ["Oracolo", () => p.getByRole("menu", { name: "Chiedi all'Oracolo" })]],
          Carte: [["Pagina", () => p.getByText("Filtro notte caldo", { exact: true })]],
        }[titolo] || [];
        for (const [tasto, riga] of pannelli) {
          const aperto = () => riga().count();
          await p.getByRole("button", { name: tasto, exact: true }).click();
          await finche(aperto, 3000, `il pannello «${tasto}» non si apre`);
          await p.touchscreen.tap(300, 1100);
          await finche(async () => !(await misura()) && !(await aperto()), 3000, `nascosta la barra, il pannello «${tasto}» resta appeso da solo`);
          await p.touchscreen.tap(300, 1100);
          await finche(async () => (await misura()) && (await aperto()), 3000, `tornata la barra, il pannello «${tasto}» non torna con lei`);
          await p.getByRole("button", { name: tasto, exact: true }).click();
        }
        await p.getByRole("button", { name: "Chiudi il libro" }).click();
        await finche(async () => !(await p.locator('[aria-label="Chiudi il libro"]').count()), 5000, `«${titolo}» non si chiude`);
      }
      await ctx.close();
      return { guasti, nota: `due righe: ${note.join(", ")}` };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // segnalato dal lettore con «Batman - Hush (2019) (digital) (Son of
    // Ultron-Empire).cbr»: «archivio non leggibile», e basta. Un 7-Zip
    // rinominato si dice per nome, e un PDF rinominato entra come PDF.
    nome: "un .cbr che non e' un fumetto dice cos'e'",
    async fai({ browser }) {
      const d = await dispositivo(browser);
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const sette = Buffer.concat([Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0, 4]), Buffer.alloc(200)]);
      await d.p.setInputFiles('input[accept^=".epub"]', { name: "Batman - Hush (2019).cbr", mimeType: "application/octet-stream", buffer: sette });
      const detto = await finche(() => testoAvviso(d.p, /Batman - Hush \(2019\)\.cbr.*7-Zip/), 20000, "il 7-Zip rinominato non dice cos'e'");
      return { guasti: d.guasti, nota: detto.slice(0, 120) };
    },
  },
  {
    // segnalato da un amico del lettore: «per la parte di caricamento libri
    // da file, mi mostra anche formati che non sono libri». Sul computer il
    // selettore filtra per estensione, e i tipi larghi (zip, octet-stream)
    // gli facevano mostrare ogni archivio; sul tablet servono, o un ePub
    // scaricato dal browser resta in grigio (il caso di Tigana)
    nome: "il selettore dei libri mostra solo libri sul computer, e sul tablet anche gli ePub scaricati",
    async fai({ browser }) {
      const accetta = async (p) => {
        await p.goto(`${URL_APP}?apri=libreria`);
        return finche(() => p.evaluate(() => document.querySelector('input[type=file][multiple][accept*=".epub"]')?.accept || ""), 15000, "l'input dei libri non c'e'");
      };
      const d = await dispositivo(browser);
      const pc = (await accetta(d.p)).split(",");
      if (pc.includes("application/octet-stream") || pc.includes("application/zip")) throw new Error(`sul computer il selettore mostra ogni archivio: ${pc.join()}`);
      if (![".epub", ".pdf", ".cbz", ".cbr"].every((x) => pc.includes(x))) throw new Error(`sul computer mancano dei libri: ${pc.join()}`);
      const ctx = await browser.newContext({
        viewport: { width: 902, height: 1503 },
        deviceScaleFactor: 1.33,
        hasTouch: true,
        isMobile: true,
        userAgent: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36",
      });
      try {
        await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort());
        const tablet = (await accetta(await ctx.newPage())).split(",");
        if (!tablet.includes("application/octet-stream") || !tablet.includes("application/zip")) throw new Error(`sul tablet un ePub scaricato resterebbe in grigio: ${tablet.join()}`);
        return { guasti: d.guasti, nota: `computer ${pc.length} tipi, tablet ${tablet.length}` };
      } finally {
        await ctx.close();
      }
    },
  },
  {
    // segnalato dal lettore con la foto della Manutenzione del tablet: Chrome
    // per Android ora sa scegliere una cartella, e «Copia sul disco» copiava i
    // volumi nella memoria del tablet. L'HDD della biblioteca e' del computer
    nome: "i tasti del disco stanno sul computer, non sul tablet",
    async fai({ browser }) {
      const libri = [{ id: "s3", title: "Sandman 03", saga: "The Sandman", fileType: "cbz", tipo: "fumetti", addedAt: 1 }];
      const prima = `window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
        localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});`;
      const tasti = async (ctx) => {
        await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort());
        await ctx.addInitScript(prima);
        const p = await ctx.newPage();
        await p.goto(`${URL_APP}?apri=libreria`);
        await p.getByRole("button", { name: /Manutenzione/ }).first().click();
        await p.waitForTimeout(1500);
        return await p.getByRole("button", { name: /Controlla il disco/ }).count();
      };
      const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const tabCtx = await browser.newContext(TABLET);
      try {
        const pc = await tasti(pcCtx);
        if (!pc) throw new Error("sul computer manca «Controlla il disco»");
        const tab = await tasti(tabCtx);
        if (tab) throw new Error("sul tablet c'e' «Controlla il disco»");
        return { guasti: [], nota: `computer: controlla ${pc} · tablet: nessuno` };
      } finally {
        await pcCtx.close();
        await tabCtx.close();
      }
    },
  },
  {
    // chiesto dal lettore: «sistemami tutte le saghe che da solo non è
    // riuscito a sistemare, tipo JoJo» — i nomi sono quelli dei suoi file
    nome: "le saghe dei fumetti: JoJo con la parte, le saghe lette male si propongono e si sistemano",
    async fai({ browser }) {
      const libri = [
        { id: "s1", title: "The Sandman - The Deluxe Edition Book 02 (2021) (digital) (Son of Ultron-Empire)", saga: "The Deluxe Edition Book", fileType: "cbz", tipo: "fumetti", addedAt: 1 },
        { id: "j5", title: "JoJo's_Bizarre_Adventure_Part_5_v16_The_Requiem_Plays_Quietly", fileType: "cbz", tipo: "manga", addedAt: 2 },
        { id: "j7", title: "Volume 20 - Love Train - The World is One", fileType: "cbz", tipo: "manga", addedAt: 3 },
      ];
      const d = await dispositivo(browser, { prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});` });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      // il giro automatico legge il titolo: saga e parte
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "j5")?.series === "Parte 5", 10000, "JoJo parte 5 non riconosciuto dal giro");
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      // la tavola: il volume che il nome non dice
      await d.p.getByRole("button", { name: "🔖 Riconosci saghe e cicli" }).click();
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "j7")?.saga === "JoJo's Bizarre Adventure", 10000, "Love Train non è finito in JoJo");
      const j7 = (await libriDi(d.p)).find((b) => b.id === "j7");
      if (j7.series !== "Parte 7" || j7.sagaOrder !== 20) throw new Error(`Love Train: ${j7.series} n. ${j7.sagaOrder}`);
      // la saga letta male si propone, e si sistema solo spuntata
      await d.p.getByRole("button", { name: "📚 Saghe da sistemare" }).click();
      await finche(() => d.p.getByText("The Sandman · n. 2").count(), 5000, "la proposta per Sandman non si vede");
      if ((await libriDi(d.p)).find((b) => b.id === "s1").saga !== "The Deluxe Edition Book") throw new Error("la saga si è riscritta prima del tocco");
      await d.p.getByRole("button", { name: "Sistema 1" }).click();
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "s1")?.saga === "The Sandman", 5000, "Sandman non sistemato");
      return { guasti: d.guasti, nota: "JoJo 5 dal giro, JoJo 7 dalla tavola, Sandman dalla proposta" };
    },
  },
  {
    // chiesto dal lettore: la copertina di quel che sta leggendo sullo
    // schermo con l'app in secondo piano, «tipo stile Kindle». Fuori
    // dall'app il sistema mostra la scheda della musica: lì va la copertina
    nome: "con la musica accesa, la scheda del sistema mostra la copertina del libro che stai leggendo, intera",
    async fai({ browser }) {
      const libri = [{ id: "lc", title: "Il libro in mano", author: "Un'autrice", fileType: "epub", addedAt: 1 }];
      const d = await dispositivo(browser, {
        prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_lastopen", "lc"));`,
      });
      await d.p.goto(URL_APP);
      // una copertina vera, in piedi e rossa: la scheda la deve tenere intera
      await d.p.evaluate(
        () =>
          new Promise((ok, ko) => {
            const c = document.createElement("canvas");
            c.width = 300;
            c.height = 450;
            const g = c.getContext("2d");
            g.fillStyle = "#ff0000";
            g.fillRect(0, 0, 300, 450);
            c.toBlob((blob) => {
              const r = indexedDB.open("bc_library", 3);
              r.onsuccess = () => {
                const tx = r.result.transaction("covers", "readwrite");
                tx.objectStore("covers").put(blob, "lc");
                tx.oncomplete = ok;
                tx.onerror = () => ko(tx.error);
              };
              r.onerror = () => ko(r.error);
            }, "image/jpeg");
          })
      );
      const scheda = () =>
        d.p.evaluate(() => {
          const m = navigator.mediaSession?.metadata;
          return m ? { title: m.title, artist: m.artist, src: m.artwork?.[0]?.src || "" } : null;
        });
      if ((await scheda())?.src) throw new Error("a musica spenta la scheda ha già un'immagine");
      const nav = await avviaNavidrome(PORTA_NAVIDROME, notti(20));
      try {
      await collegaBaldMusic(d.p);
      await d.p.getByRole("button", { name: "Suona Notti" }).click();
      const s = await finche(async () => ((await scheda())?.src.startsWith("data:image/jpeg") ? scheda() : null), 10000, "la scheda della musica non ha la copertina");
      if (s.title !== "Pioggia") throw new Error(`il titolo della scheda è «${s.title}», non il brano`);
      if (s.artist !== "Il libro in mano — Un'autrice") throw new Error(`sotto il brano c'è «${s.artist}»`);
      // intera: rossa in mezzo, fondo scuro ai lati (una copertina ritagliata sarebbe rossa ovunque)
      const pixel = await d.p.evaluate(async (src) => {
        const img = await createImageBitmap(await (await fetch(src)).blob());
        const c = new OffscreenCanvas(img.width, img.height);
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const a = (x, y) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)];
        return { lato: [img.width, img.height], mezzo: a(256, 256), lato_sx: a(10, 256) };
      }, s.src);
      if (pixel.lato.join() !== "512,512") throw new Error(`l'immagine è ${pixel.lato.join("×")}, non quadrata`);
      if (!(pixel.mezzo[0] > 200 && pixel.mezzo[1] < 60)) throw new Error(`in mezzo non c'è la copertina: ${pixel.mezzo}`);
      if (pixel.lato_sx[0] > 60) throw new Error(`ai lati la copertina è stata allargata: ${pixel.lato_sx}`);
      return { guasti: d.guasti, nota: `${s.title} · ${s.artist} · copertina ${pixel.lato.join("×")} intera` };
      } finally {
        await nav.chiudi();
      }
    },
  },
  {
    // chiesto dal lettore: «molte copertine sono proprio artistiche, averle
    // tipo salvaschermo sarebbe figo» — e chi si addormenta col libro aperto
    // non deve ritrovare il tablet acceso al mattino
    nome: "il salvaschermo: senza tocchi la copertina prende lo schermo, poi la presa si lascia, e il tocco che lo chiude non volta la pagina",
    async fai({ browser }) {
      const d = await dispositivo(browser, {
        misura: TABLET,
        // una presa finta che dice quando la si chiede e quando la si lascia
        prima: () => {
          const log = [];
          window.__presa = log;
          Object.defineProperty(navigator, "wakeLock", {
            configurable: true,
            value: {
              request: async () => {
                log.push("chiesta");
                const t = new EventTarget();
                t.release = async () => {
                  log.push("lasciata");
                  t.dispatchEvent(new Event("release"));
                };
                return t;
              },
            },
          });
        },
      });
      await d.p.goto(URL_APP);
      await importa(d.p, "La nebbia.epub", await epub({ quanti: 80 }), "application/epub+zip");
      const id = (await libriDi(d.p)).find((b) => b.title === "La nebbia").id;
      // una copertina in piedi, rossa
      await d.p.evaluate(
        (id) =>
          new Promise((ok, ko) => {
            const c = document.createElement("canvas");
            c.width = 300;
            c.height = 450;
            const g = c.getContext("2d");
            g.fillStyle = "#c01010";
            g.fillRect(0, 0, 300, 450);
            c.toBlob((blob) => {
              const r = indexedDB.open("bc_library", 3);
              r.onsuccess = () => {
                const tx = r.result.transaction("covers", "readwrite");
                tx.objectStore("covers").put(blob, id);
                tx.oncomplete = ok;
                tx.onerror = () => ko(tx.error);
              };
              r.onerror = () => ko(r.error);
            }, "image/jpeg");
          }),
        id
      );
      await d.p.getByText("La nebbia").first().click();
      await d.p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await finche(
        async () => {
          for (const f of d.p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        },
        25000,
        "il testo del libro non compare"
      );
      const segno = () => d.p.evaluate((id) => localStorage.getItem(`bc_cfi_${id}`), id);
      // il segno lo scrive solo una voltata (`puntoFermo.js`), e prima che il
      // libro sia pronto la voltata non c'e': si riprova finche' non volta
      await finche(
        async () => {
          await d.p.keyboard.press("ArrowRight");
          await aspetta(1800);
          return segno();
        },
        15000,
        "la voltata non scrive il segno"
      );
      await aspetta(2500);
      const prima = await segno();
      const quadro = d.p.getByRole("button", { name: /^Salvaschermo: La nebbia/ });
      // UN TOCCO DENTRO IL TESTO E' UN SEGNO DI VITA anche se non volta
      // (il lettore: «la copertina mi appare molto prima dei 3 minuti»): il
      // testo sta in un iframe, e un dito li' dentro non fa alzare un solo
      // evento qui fuori. Sei secondi alla copertina, un tocco in mezzo
      // alla pagina ogni due: la copertina non deve arrivare
      await d.p.evaluate(() => {
        localStorage.setItem("bc_salvaschermo", JSON.stringify({ copertina: 0.1, spegni: 0.05 }));
        document.dispatchEvent(new PointerEvent("pointerdown"));
      });
      for (let i = 0; i < 5; i++) {
        await aspetta(2000);
        await d.p.touchscreen.tap(451, 750);
        // si guarda fra un tocco e l'altro: un tocco sul salvaschermo lo chiuderebbe, e non si vedrebbe
        await aspetta(1500);
        if (await quadro.count()) throw new Error(`la copertina è arrivata mentre toccavo la pagina del libro (tocco ${i + 1})`);
      }
      // tempi di secondi invece che di minuti; la scelta vale al primo segno di vita
      await d.p.evaluate(() => {
        localStorage.setItem("bc_salvaschermo", JSON.stringify({ copertina: 0.05, spegni: 0.05 }));
        document.dispatchEvent(new PointerEvent("pointerdown"));
      });
      await finche(() => quadro.isVisible(), 10000, "la copertina non prende lo schermo");
      const misure = await finche(
        () => d.p.evaluate(() => {
          const img = document.querySelector('img[alt^="Copertina di La nebbia"]');
          return img?.complete && img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight, r: img.getBoundingClientRect().height } : null;
        }),
        5000,
        "la copertina non si carica"
      );
      if (misure.r < 600) throw new Error(`la copertina è piccola: alta ${Math.round(misure.r)} px su 1503`);
      if ((await d.p.evaluate(() => window.__presa)).includes("lasciata")) throw new Error("la presa si è lasciata insieme alla copertina, non dopo");
      await finche(async () => (await d.p.evaluate(() => window.__presa)).includes("lasciata"), 10000, "la presa sullo schermo non si lascia");
      const chieste = (await d.p.evaluate(() => window.__presa)).filter((x) => x === "chiesta").length;
      // il tocco dove di solito si volta: chiude il salvaschermo, e basta
      await d.p.touchscreen.tap(Math.round(902 * 0.85), 750);
      await finche(async () => !(await quadro.count()), 3000, "il tocco non chiude il salvaschermo");
      await aspetta(1500);
      if ((await segno()) !== prima) throw new Error("il tocco che chiude il salvaschermo ha voltato la pagina");
      const dopo = (await d.p.evaluate(() => window.__presa)).filter((x) => x === "chiesta").length;
      if (dopo <= chieste) throw new Error("tornati dal salvaschermo, la presa sullo schermo non si richiede");
      return { guasti: d.guasti, nota: `copertina alta ${Math.round(misure.r)} px, presa lasciata e richiesta, pagina ferma` };
    },
  },
  {
    // «questa cosa la voglio per qualunque tipo di schermo android, tablet o
    // telefono»: la copertina intera e grande, e la riga sotto in vista, su
    // un telefono piccolo nei due versi e sul tablet del lettore nei due versi
    nome: "il salvaschermo su ogni schermo: telefono e tablet, in piedi e sdraiati, la copertina intera e la riga sotto in vista",
    async fai({ browser }) {
      const libri = [{ id: "sv", title: "Un titolo abbastanza lungo da andare a capo sul telefono", author: "Qualcuno", fileType: "epub", addedAt: 1 }];
      const d = await dispositivo(browser, {
        misura: { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
        prima: `localStorage.getItem("bc_books") || (localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}), localStorage.setItem("bc_lastopen", "sv"), localStorage.setItem("bc_salvaschermo", JSON.stringify({ copertina: 0.03, spegni: 0 })));`,
      });
      await d.p.goto(URL_APP);
      await d.p.evaluate(
        () =>
          new Promise((ok, ko) => {
            const c = document.createElement("canvas");
            c.width = 600;
            c.height = 900;
            c.getContext("2d").fillRect(0, 0, 600, 900);
            c.toBlob((blob) => {
              const r = indexedDB.open("bc_library", 3);
              r.onsuccess = () => {
                const tx = r.result.transaction("covers", "readwrite");
                tx.objectStore("covers").put(blob, "sv");
                tx.oncomplete = ok;
                tx.onerror = () => ko(tx.error);
              };
              r.onerror = () => ko(r.error);
            }, "image/jpeg");
          })
      );
      await d.p.goto(URL_APP);
      const quadro = d.p.getByRole("button", { name: /^Salvaschermo:/ });
      await finche(() => quadro.isVisible(), 10000, "la copertina non prende lo schermo");
      const viste = [];
      for (const [w, h] of [[360, 800], [800, 360], [902, 1503], [1503, 902]]) {
        await d.p.setViewportSize({ width: w, height: h });
        await aspetta(300);
        const m = await d.p.evaluate(() => {
          const img = document.querySelector('img[alt^="Copertina di"]');
          const riga = img?.nextElementSibling;
          if (!img?.naturalWidth || !riga) return null;
          const a = img.getBoundingClientRect();
          const b = riga.getBoundingClientRect();
          // quanto e' alta la copertina DISEGNATA dentro il riquadro (contain)
          const k = Math.min(a.width / img.naturalWidth, a.height / img.naturalHeight);
          return { img: [a.left, a.top, a.right, a.bottom], riga: [b.left, b.top, b.right, b.bottom], disegnata: [img.naturalWidth * k, img.naturalHeight * k] };
        });
        if (!m) throw new Error(`${w}×${h}: la copertina o la riga sotto non ci sono`);
        const fuori = (r) => r[0] < -1 || r[1] < -1 || r[2] > w + 1 || r[3] > h + 1;
        if (fuori(m.img)) throw new Error(`${w}×${h}: la copertina esce dallo schermo (${m.img.map(Math.round)})`);
        if (fuori(m.riga)) throw new Error(`${w}×${h}: la riga del titolo esce dallo schermo (${m.riga.map(Math.round)})`);
        // grande: tocca l'altezza o la larghezza disponibile, non un francobollo
        const [dw, dh] = m.disegnata;
        if (dh < h * 0.55 && dw < w * 0.8) throw new Error(`${w}×${h}: la copertina è piccola (${Math.round(dw)}×${Math.round(dh)})`);
        viste.push(`${w}×${h} → ${Math.round(dw)}×${Math.round(dh)}`);
      }
      return { guasti: d.guasti, nota: viste.join(", ") };
    },
  },
  {
    // chiesto dal lettore: «non mi toccare quelli già presenti ma solo i
    // libri che non sono già nelle raccolte», e poi «fai lasciare stare le
    // raccolte anche al giro automatico»
    nome: "le raccolte messe a posto a mano non si toccano, né dal giro automatico né dal tasto",
    async fai({ browser }) {
      const libri = [
        { id: "a1", title: "Golden Wind 1", saga: "JoJo's Bizarre Adventure", fileType: "cbz", tipo: "manga", addedAt: 1 },
        { id: "a2", title: "Stone Ocean 1", saga: "JoJo's Bizzare Adventure", fileType: "cbz", tipo: "manga", addedAt: 2 },
        { id: "p1", title: "Guards! Guards!", author: "Terry Pratchett", saga: "Il mio Mondo Disco", fileType: "epub", addedAt: 3 },
        { id: "s1", title: "JoJo's_Bizzare_Adventure_Part_6_v05_Stone_Ocean", fileType: "cbz", tipo: "manga", addedAt: 4 },
      ];
      const d = await dispositivo(browser, { prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});` });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      // il giro automatico serve lo sciolto…
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "s1")?.series === "Parte 6", 10000, "il volume sciolto non è stato riconosciuto dal giro");
      const intatte = async (quando) => {
        const ora = await libriDi(d.p);
        for (const x of libri.filter((b) => b.saga)) {
          const b = ora.find((y) => y.id === x.id);
          const fuori = ["saga", "series", "sagaOrder"].filter((k) => (b[k] ?? null) !== (x[k] ?? null));
          if (fuori.length) throw new Error(`${quando}: «${x.title}» cambiato in ${fuori.map((k) => `${k}=${JSON.stringify(b[k])}`).join(", ")}`);
        }
      };
      // …e le due grafie delle raccolte restano due
      await intatte("giro automatico");
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🔖 Riconosci saghe e cicli" }).click();
      // il giro del tasto finisce sempre con un resoconto
      await finche(() => d.p.getByText(/Erano già tutti a posto|sistemat|rinominat|dedott|lett[ei] dal|trovat/).count(), 15000, "il tasto non ha finito il giro");
      // il Mondo Disco del lettore non prende né numero né ciclo dalla tavola
      await intatte("tasto");
      const s1 = (await libriDi(d.p)).find((b) => b.id === "s1");
      return { guasti: d.guasti, nota: `raccolte intatte; sciolto in «${s1.saga}» · ${s1.series}` };
    },
  },
  {
    // chiesto dal lettore: «sistemami tutti i libri di Hellboy mettendoli
    // dentro la saga di Hellboy con l'ordine consigliato» — le schede sono
    // le sue, con le saghe e le serie che avevano
    nome: "Hellboy nell'ordine della Comics Beat: le schede si propongono e si mettono in fila",
    async fai({ browser }) {
      const libri = [
        { id: "h1", title: "v01 - Seed of Destruction", saga: "Hellboy", series: "Hellboy Omnibus", sagaOrder: 1, fileType: "cbz", tipo: "fumetti", addedAt: 1 },
        { id: "h2", title: "B.P.R.D. Omnibus v01 (2022) (digital) (Son of Ultron-Empire)", saga: "B.P.R.D", series: "B.P.R.D. Omnibus", sagaOrder: 1, fileType: "cbz", tipo: "fumetti", addedAt: 2 },
        { id: "h3", title: "Sir Edward Grey, Witchfinder Omnibus01", saga: "Hellboy", series: "Witchfinder Omnibus", sagaOrder: 1, fileType: "cbz", tipo: "fumetti", addedAt: 3 },
        { id: "h4", title: "Hellboy Omnibus - The Wild Hunt v3-522", saga: "Hellboy", sagaOrder: 3, fileType: "cbz", tipo: "fumetti", addedAt: 4 },
        // e una saga scritta che il titolo non dice resta com'e' (segnalato:
        // «Dragon Haven (trwc-2)» proposto «Trwc · n. 2»)
        { id: "dh", title: "Dragon Haven (trwc-2)", author: "Robin Hobb", saga: "The Realm of the Elderlings", series: "The Rain Wilds Chronicles", sagaOrder: 11, fileType: "epub", addedAt: 5 },
      ];
      const d = await dispositivo(browser, { prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});` });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "📚 Saghe da sistemare" }).click();
      // la serie che il lettore aveva scritto resta; chi non ne ha prende quella della guida
      await finche(() => d.p.getByText("Hellboy · Witchfinder Omnibus · n. 11").count(), 5000, "la proposta per Witchfinder non si vede");
      for (const f of ["Hellboy · B.P.R.D. Omnibus · n. 5", "Hellboy · Hellboy Omnibus · n. 9"]) if (!(await d.p.getByText(f, { exact: true }).count())) throw new Error(`manca la proposta «${f}»`);
      if ((await libriDi(d.p)).find((b) => b.id === "h2").saga !== "B.P.R.D") throw new Error("la saga si è riscritta prima del tocco");
      if (await d.p.getByText(/Trwc/).count()) throw new Error("Dragon Haven proposto: la sigla del file letta come saga");
      // tre righe: l'Omnibus 1, gia' a posto, non si propone
      await d.p.getByRole("button", { name: "Sistema 3" }).click();
      const fila = async () =>
        (await libriDi(d.p))
          .filter((b) => b.saga === "Hellboy")
          .sort((a, b) => a.sagaOrder - b.sagaOrder)
          .map((b) => `${b.id}:${b.sagaOrder}:${b.series}`)
          .join();
      await finche(async () => (await fila()) === "h1:1:Hellboy Omnibus,h2:5:B.P.R.D. Omnibus,h4:9:Hellboy Omnibus,h3:11:Witchfinder Omnibus", 5000, "Hellboy non è in fila");
      return { guasti: d.guasti, nota: await fila() };
    },
  },
  {
    // segnalato dal lettore: «vedo che mancano ancora copertine» e «ci sono
    // file CBR che non mi fa mettere in CBZ» — i volumi spostati sull'HDD non
    // sono ne' qui ne' su Drive, e i due tasti non avevano niente da leggere
    nome: "i fumetti che stanno solo sul disco: le copertine si leggono dal disco, e il CBR diventa CBZ lì",
    async fai({ browser }) {
      const nomeSpawn = "Spawn Origins Collection v29 (2024) (digital) (Son of Ultron-Empire)";
      const nomeLocke = "Locke & Key v01 - Welcome to Lovecraft (2008) (Digital) (Zone-Empire)";
      const libri = [
        { id: "sp", title: nomeSpawn, saga: "Spawn Origins Collection", sagaOrder: 29, fileType: "cbr", tipo: "fumetti", fileTolto: true, addedAt: 1 },
        { id: "lk", title: nomeLocke, saga: "Locke & Key", sagaOrder: 1, fileType: "cbz", tipo: "fumetti", fileTolto: true, addedAt: 2 },
        // senza copertina e senza file: «Ritrova» ne conta tre, il disco due
        { id: "via", title: "Un fumetto perso", fileType: "cbz", tipo: "fumetti", fileTolto: true, addedAt: 3 },
      ];
      // il disco si fa lento a comando, per vedere i conti a giro in corso
      const prima = `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
        window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
        const getFileVero = FileSystemFileHandle.prototype.getFile;
        FileSystemFileHandle.prototype.getFile = async function () { if (window.__lento) await new Promise((ok) => setTimeout(ok, 1500)); return getFileVero.call(this); };`;
      const d = await dispositivo(browser, { prima });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const cbr = rar4([["pagina 01.png", png(60, 90, [200, 30, 30])], ["pagina 02.png", png(60, 90, [30, 200, 30])]]);
      const cbz = await fumetto();
      await d.p.evaluate(
        async ([voci]) => {
          const r = await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
          for (const [via, byte] of voci) {
            const pezzi = via.split("/");
            let c = r;
            for (const n of pezzi.slice(0, -1)) c = await c.getDirectoryHandle(n, { create: true });
            const w = await (await c.getFileHandle(pezzi.at(-1), { create: true })).createWritable();
            await w.write(new Uint8Array(byte));
            await w.close();
          }
        },
        // e la cartella «CBR convertiti» di quel giorno, con un CBR che il suo CBZ ce l'ha
        [[[`book-companion/Fumetti/Spawn Origins Collection/${nomeSpawn}.cbr`, [...cbr]], [`book-companion/Fumetti/Locke & Key/${nomeLocke}.cbz`, [...cbz]], ["book-companion/CBR convertiti/Fumetti/Spawn Origins Collection/Spawn Origins Collection v28.cbr", [...cbr]], ["book-companion/Fumetti/Spawn Origins Collection/Spawn Origins Collection v28.cbz", [...cbz]]]]
      );
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      // ogni giro ha il suo conto sul suo tasto (segnalato: «perché i fermo
      // qui non corrispondono?»)
      // la cartella a parte di quel giorno si svuota (segnalato: «perché vedo
      // questa cartella in più? ogni saga ha il suo posto dove stare»)
      await d.p.getByRole("button", { name: /🗑 Svuota «CBR convertiti»: un CBR già CBZ/ }).click();
      await finche(() => testoAvviso(d.p, /Un CBR tolto da «CBR convertiti», e la cartella non c'è più/), 5000, "la cartella a parte non si svuota");
      await d.p.evaluate(() => (window.__lento = true));
      await d.p.getByRole("button", { name: "🖼 2 copertine dal disco" }).click();
      await finche(() => d.p.getByRole("button", { name: "Fermo qui (1 di 2)" }).count(), 5000, "il giro del disco non dice il suo conto");
      // e «Ritrova» non c'e': qui nessuno dei tre ha il file (segnalato sul
      // PC: «Ritrova 183 copertine» e poi «183 non sono su questo
      // dispositivo»); accanto si dice dove stanno, e il disco ha il suo tasto
      if (await d.p.getByRole("button", { name: /Ritrova/ }).count()) throw new Error("«Ritrova» promette copertine che qui non si leggono");
      await finche(() => d.p.getByText(/3 copertine che mancano non si ritrovano da qui: 2 hanno il file sul disco .*1 ha un file che non so dove sia/).count(), 5000, "la riga non dice dove stanno le copertine");
      await d.p.evaluate(() => (window.__lento = false));
      const copertine = () =>
        d.p.evaluate(
          () =>
            new Promise((ok) => {
              const q = indexedDB.open("bc_library");
              q.onsuccess = () => {
                const t = q.result.transaction("covers").objectStore("covers").getAllKeys();
                t.onsuccess = () => ok(t.result.sort().join());
              };
            })
        );
      await finche(async () => (await copertine()) === "lk,sp", 20000, "le copertine dal disco non sono arrivate");
      await d.p.evaluate(() => (window.__lento = true));
      await d.p.getByRole("button", { name: "🔁 Converti in CBZ il CBR del disco" }).click();
      await finche(() => d.p.getByText("🔁 CBR in CBZ sul disco: 1 di 1").count(), 5000, "la barra non dice il giro del disco");
      if (await d.p.getByText(/Fermo qui/).count()) throw new Error("un altro tasto ha preso il conto del disco");
      await d.p.evaluate(() => (window.__lento = false));
      const frase = await finche(() => testoAvviso(d.p, /Un CBR è diventato CBZ/), 30000, "la conversione sul disco non si dice");
      const sulDisco = await d.p.evaluate(async () => {
        const out = [];
        const giu = async (dir, via) => {
          for await (const [n, h] of dir.entries()) {
            if (h.kind === "directory") await giu(h, `${via}${n}/`);
            else out.push(`${via}${n}:${(await h.getFile()).size > 0}`);
          }
        };
        await giu(await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD"), "");
        // la copia della biblioteca la guarda la scena del riordino
        return out.filter((f) => !f.startsWith("book-companion/_Copie/")).sort();
      });
      // il CBZ nella cartella della saga, il CBR andato, nessuna cartella a parte
      const attesi = [`book-companion/Fumetti/Locke & Key/${nomeLocke}.cbz:true`, "book-companion/Fumetti/Spawn Origins Collection/Spawn Origins Collection v28.cbz:true", `book-companion/Fumetti/Spawn Origins Collection/${nomeSpawn}.cbz:true`];
      if (sulDisco.join(" | ") !== attesi.join(" | ")) throw new Error(`sul disco: ${sulDisco.join(" | ")}`);
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "sp")?.fileType === "cbz", 5000, "la scheda è ancora CBR");
      if (!(await libriDi(d.p)).find((b) => b.id === "sp").fileTolto) throw new Error("la scheda non sta più sul disco");
      return { guasti: d.guasti, nota: `2 copertine dal disco · ${frase.slice(0, 70)}…` };
    },
  },
  {
    // chiesto dal lettore coi volumi di Kingdom arrivati in PDF («sì,
    // aggiungi la conversione da PDF a CBZ»): le pagine che sono un JPG
    // escono com'erano, le altre le disegna pdf.js; il segno resta. Dalla
    // scheda, sul tablet, segnato manga a mano; e dal disco, quello della
    // saga di un manga, che sul disco sta a casa in Manga/<saga>
    nome: "un PDF di fumetti diventa CBZ: dalla scheda col tipo scelto, e sul disco quello della saga di un manga",
    async fai({ browser }) {
      const t = await dispositivo(browser, { misura: { viewport: { width: 902, height: 1503 }, screen: { width: 902, height: 1503 }, deviceScaleFactor: 1.33, hasTouch: true, isMobile: true } });
      await t.p.goto(`${URL_APP}?apri=libreria`);
      const jpg = Buffer.from(
        await t.p.evaluate(async () => {
          const c = Object.assign(document.createElement("canvas"), { width: 300, height: 450 });
          const x = c.getContext("2d");
          x.fillStyle = "#b33";
          x.fillRect(0, 0, 300, 450);
          x.fillStyle = "#fff";
          x.fillRect(40, 60, 120, 90);
          return [...new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.8))).arrayBuffer())];
        })
      );
      const scansione = pdfConFigura(jpg, { larghezza: 300, altezza: 450 });
      await importa(t.p, "Una scansione.pdf", scansione, "application/pdf");
      const id = (await libriDi(t.p)).find((b) => b.title === "Una scansione").id;
      // letto fino alla seconda tavola: il segno di un PDF e' la pagina
      await t.p.evaluate((id) => localStorage.setItem(`bc_cfi_${id}`, "2"), id);
      await t.p.goto(`${URL_APP}?apri=libreria`);
      await t.p.getByText("Una scansione").first().click();
      // un PDF qualunque e' un libro: il tasto non c'e' finche' non si segna
      await finche(() => t.p.getByRole("button", { name: "🏮 Manga" }).count(), 5000, "la scheda del PDF non fa scegliere il tipo");
      if (await t.p.getByRole("button", { name: "🔁 Converti in CBZ" }).count()) throw new Error("un PDF qualunque si propone come fumetto");
      await t.p.getByRole("button", { name: "🏮 Manga" }).click();
      await t.p.getByRole("button", { name: "🔁 Converti in CBZ" }).click();
      const detto = await finche(() => testoAvviso(t.p, /è un CBZ/), 30000, "la conversione dalla scheda non si dice");
      if (!/1 pagina com'era, 2 ridisegnate/.test(detto)) throw new Error(`la conversione dice: ${detto}`);
      const dopo = (await libriDi(t.p)).find((b) => b.id === id);
      if (dopo.fileType !== "cbz" || dopo.tipo !== "manga") throw new Error(`la scheda dopo: ${dopo.fileType} ${dopo.tipo}`);
      const byte = await t.p.evaluate(
        (id) =>
          new Promise((ok) => {
            const q = indexedDB.open("bc_library");
            q.onsuccess = () => {
              const g = q.result.transaction("files").objectStore("files").get(id);
              g.onsuccess = async () => ok([...new Uint8Array(await (g.result?.blob || g.result).arrayBuffer())]);
            };
          }),
        id
      );
      const a = await apriArchivio(new Uint8Array(byte));
      const prima = new Uint8Array(await a.leggi(0));
      if (a.pagine.length !== 3 || Buffer.compare(Buffer.from(prima), jpg) !== 0) throw new Error(`le pagine del CBZ: ${a.pagine.length}, la prima com'era: ${Buffer.compare(Buffer.from(prima), jpg) === 0}`);
      if (a.info?.verso !== "rtl") throw new Error("il CBZ di un manga non dice da destra");
      // e si apre col lettore dei fumetti, alla tavola a cui era
      await t.p.getByRole("button", { name: /Apri il libro|Riprendi|Comincia/ }).first().click();
      await finche(() => t.p.locator("img[data-pagina]").count(), 20000, "il CBZ non si apre col lettore dei fumetti");
      const segno = await t.p.evaluate((id) => localStorage.getItem(`bc_cfi_${id}`), id);
      if (segno !== "2") throw new Error(`il segno dopo la conversione: ${segno}`);
      await t.p.context().close();

      // ---- dal disco: il PDF di un volume di Kingdom, la saga di un manga ----
      const libri = [
        { id: "k57", title: "Kingdom v57", saga: "Kingdom", sagaOrder: 57, fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 1 },
        { id: "k58", title: "Kingdom v58", saga: "Kingdom", sagaOrder: 58, fileType: "pdf", fileTolto: true, addedAt: 2 },
      ];
      const prima_ = `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
        window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });`;
      const d = await dispositivo(browser, { prima: prima_ });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const cbz = await fumetto();
      await d.p.evaluate(
        async ([voci]) => {
          const r = await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
          for (const [via, byte] of voci) {
            let c = r;
            const pezzi = via.split("/");
            for (const n of pezzi.slice(0, -1)) c = await c.getDirectoryHandle(n, { create: true });
            const w = await (await c.getFileHandle(pezzi.at(-1), { create: true })).createWritable();
            await w.write(new Uint8Array(byte));
            await w.close();
          }
        },
        [[["book-companion/Manga/Kingdom/Kingdom v57.cbz", [...cbz]], ["book-companion/Manga/Kingdom/Kingdom v58.pdf", [...scansione]]]]
      );
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => d.p.getByRole("button", { name: "🔁 Converti in CBZ il PDF del disco" }).count(), 20000, "il disco non propone il PDF di Kingdom");
      // a casa: nessuno sposta il PDF di un manga in Libri
      if (await d.p.getByText(/Libri\/Kingdom/).count()) throw new Error("il disco vuole il PDF di Kingdom in Libri");
      await d.p.getByRole("button", { name: "🔁 Converti in CBZ il PDF del disco" }).click();
      const frase = await finche(() => testoAvviso(d.p, /Un PDF è diventato CBZ/), 30000, "la conversione sul disco non si dice");
      const sulDisco = await d.p.evaluate(async () => {
        const out = [];
        const giu = async (dir, via) => {
          for await (const [n, h] of dir.entries()) {
            if (h.kind === "directory") await giu(h, `${via}${n}/`);
            else out.push(`${via}${n}`);
          }
        };
        await giu(await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD"), "");
        return out.filter((f) => !f.startsWith("book-companion/_Copie/")).sort();
      });
      if (sulDisco.join(" | ") !== "book-companion/Manga/Kingdom/Kingdom v57.cbz | book-companion/Manga/Kingdom/Kingdom v58.cbz") throw new Error(`sul disco: ${sulDisco.join(" | ")}`);
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "k58")?.fileType === "cbz", 5000, "la scheda è ancora PDF");
      return { guasti: [...t.guasti, ...d.guasti], nota: `${detto.slice(0, 60)} · ${frase.slice(0, 60)}` };
    },
  },
  {
    // dal rapporto del disco del lettore: la scheda col nome della copia di
    // Drive («B.P.R.D. Omnibus v02-0053») non trovava il file col nome vero
    nome: "il disco abbina la scheda col nome della copia di Drive («v02-0053») al file col nome vero",
    async fai({ browser }) {
      // e dal rapporto dopo: la copia dopo un numero in lettere, e due «The
      // Truth» che il file divide con l'autore nel nome
      const libri = [
        { id: "b2", title: "B.P.R.D. Omnibus v02-0053", saga: "Hellboy", series: "B.P.R.D. Omnibus", sagaOrder: 6, fileType: "cbz", tipo: "fumetti", fileTolto: true, addedAt: 1 },
        { id: "s4", title: "The Deluxe Edition Book Four-020", saga: "The Sandman", sagaOrder: 4, fileType: "cbz", tipo: "fumetti", fileTolto: true, addedAt: 1 },
        { id: "tt", title: "The Truth", author: "Terry Pratchett", saga: "Discworld", series: "Industrial Revolution", sagaOrder: 25, fileType: "epub", fileTolto: true, addedAt: 1 },
        { id: "ttc", title: "The Truth", author: "Ryan Cahill", saga: "The Bound and the Broken", sagaOrder: 4.5, fileType: "nessuno", fileTolto: true, addedAt: 1 },
      ];
      const prima = `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
        window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD2", { create: true });`;
      const d = await dispositivo(browser, { prima });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.evaluate(async () => {
        let c = await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD2", { create: true });
        const metti = async (via, peso) => {
          const pezzi = ["book-companion", ...via.split("/")];
          let d = c;
          for (const n of pezzi.slice(0, -1)) d = await d.getDirectoryHandle(n, { create: true });
          const w = await (await d.getFileHandle(pezzi.at(-1), { create: true })).createWritable();
          await w.write(new Uint8Array(peso).fill(1));
          await w.close();
        };
        await metti("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v02 (2022) (digital) (Son of Ultron-Empire).cbz", 900);
        await metti("Fumetti/The Sandman/The Deluxe Edition Book Four-020.cbz", 800);
        await metti("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 04 (2021) (digital) (Son of Ultron-Empire).cbz", 810);
        await metti("Libri/Discworld/The Truth - Terry Pratchett.epub", 700);
      });
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => d.p.getByText(/Sul disco ci sono/).count(), 10000, "il rapporto del disco non si vede");
      const testo = await d.p.locator("body").innerText();
      const rapporto = testo.slice(testo.indexOf("Sul disco ci sono"), testo.indexOf("Sul disco ci sono") + 600);
      if (!/Sul disco ci sono 3 volumi della biblioteca/.test(rapporto) || /B\.P\.R\.D\. Omnibus v02 \(2022\)/.test(rapporto) || /nessuna scheda riconosce/.test(testo))
        throw new Error(`le schede e i file non si trovano: ${rapporto}`);
      if (!/altra edizione[^\n]*Book 04 \(2021\)[^\n]*→ The Deluxe Edition Book Four-020/.test(testo)) throw new Error(`il Book 04 (2021) non e' detto altra edizione del Book Four: ${rapporto}`);
      return { guasti: d.guasti, nota: "«v02-0053» e «v02 (2022) …» sono lo stesso volume; «Book Four-020» ha il suo file e il «Book 04 (2021)» e' un'altra edizione; The Truth va a Pratchett" };
    },
  },
  {
    // chiesto dal lettore: «ora su E:\book-companion abbiamo tutti i volumi?
    // mi hai sistemato anche dentro le cartelle i file nel modo giusto per saga?»
    nome: "il disco si controlla e si riordina: ogni volume nella cartella della sua saga, niente si copre",
    async fai({ browser }) {
      const libri = [
        { id: "j", title: "Volume 20 - Love Train", saga: "JoJo's Bizarre Adventure", series: "Parte 7", fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 1 },
        { id: "k", title: "Kagurabachi 100 (2025) (Digital) (LuCaZ)", saga: "Kagurabachi", fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 2 },
        { id: "m", title: "Mort", saga: "Discworld", fileType: "epub", addedAt: 3 },
        { id: "p", title: "Perso", fileType: "epub", addedAt: 4, fileTolto: true },
        // dal secondo rapporto del lettore: il resto del titolo sta nella
        // cartella (senza accento: l'OPFS del Chromium delle prove non crea
        // cartelle con le lettere accentate)
        { id: "e", title: "La Saga di Elric Di Melniboné", saga: "Elric Di Melnibone", fileType: "epub", addedAt: 5, fileTolto: true },
      ];
      const prima = `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
        window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
        window.showOpenFilePicker = async (o) => { window.__chiesto = o; throw new DOMException("annullato", "AbortError"); };`;
      const d = await dispositivo(browser, { prima });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      const cbzVero = await fumetto();
      await d.p.evaluate(async (cbz) => {
        const r = await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
        const metti = async (via, peso) => {
          const pezzi = via.split("/");
          let c = r;
          for (const n of pezzi.slice(0, -1)) c = await c.getDirectoryHandle(n, { create: true });
          const w = await (await c.getFileHandle(pezzi.at(-1), { create: true })).createWritable();
          await w.write(new Uint8Array(peso).fill(1));
          await w.close();
        };
        await metti("book-companion/Manga/JoJo's_Bizarre_Adventure/Parte 7/Volume 20 - Love Train.cbz", 7000);
        await metti("book-companion/Manga/Kagurabachi 100 (2025) (Digital) (LuCaZ).cbz", 1000);
        await metti("book-companion/Libri/Discworld/Mort.epub", 500);
        await metti("book-companion/Fumetti/Sconosciuto.cbz", 50);
        await metti("book-companion/Libri/Elric Di Melnibone/Elric. La saga (Michael Moorcock).epub", 300);
        // un'altra edizione di Mort: non e' «senza scheda»
        await metti("book-companion/Libri/Discworld/Mort - Terry Pratchett.epub", 600);
        // un fumetto vero che nessuna scheda conosce: si aggiunge dal disco
        const w = await (await (await (await r.getDirectoryHandle("book-companion")).getDirectoryHandle("Fumetti", { create: true })).getFileHandle("Locke & Key v01 - Welcome to Lovecraft (2008).cbz", { create: true })).createWritable();
        await w.write(new Uint8Array(cbz));
        await w.close();
      }, [...cbzVero]);
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => d.p.getByText(/Sul disco ci sono 4 volumi della biblioteca/).count(), 10000, "il rapporto del disco non si vede");
      const testo = await d.p.locator("body").innerText();
      for (const atteso of ["2 non stanno nella cartella della loro saga", "Manga / JoJo's_Bizarre_Adventure / Parte 7 → Manga / JoJo's Bizarre Adventure / Parte 7", "Manga → Manga / Kagurabachi", "senza il file da nessuna parte: Perso", "Fumetti / Sconosciuto.cbz", "Un file è un'altra edizione di volumi che hanno già il loro file (restano dove sono): Libri / Discworld / Mort - Terry Pratchett.epub → Mort"])
        if (!testo.includes(atteso)) throw new Error(`nel rapporto manca «${atteso}»`);
      if (/Elric\. La saga/.test(testo)) throw new Error("il file di Elric resta senza scheda");
      // Mort è sul disco ma la scheda non lo sapeva: si segna
      await d.p.getByRole("button", { name: "📦 Segna 1 come sul disco" }).click();
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "m")?.fileTolto === true, 5000, "Mort non è segnato come sul disco");
      // il rapporto intero si copia (il pannello taglia le liste lunghe)
      await d.ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: URL_APP });
      await d.p.getByRole("button", { name: "📋 Copia il rapporto" }).click();
      await finche(async () => /senza file da nessuna parte \(1\):\r?\n  - Perso/.test(await d.p.evaluate(() => navigator.clipboard.readText())), 5000, "il rapporto copiato non c'è");
      // una riga si toglie: quel file resta dov'è
      await d.p.locator("li button", { hasText: "Kagurabachi 100" }).click();
      await d.p.getByRole("button", { name: "🗂 Riordina 1" }).click();
      const frase = await finche(() => testoAvviso(d.p, /Un volume nella cartella della sua saga/), 10000, "il riordino non si dice");
      const sulDiscoTutto = await d.p.evaluate(async () => {
        const out = [];
        const giu = async (dir, via) => {
          for await (const [n, h] of dir.entries()) {
            if (h.kind === "directory") await giu(h, `${via}${n}/`);
            else out.push(`${via}${n}:${(await h.getFile()).size}`);
          }
        };
        await giu(await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD"), "");
        return out.sort().join(" ");
      });
      // la copia della biblioteca, accanto ai libri e detta nel rapporto
      const copia = sulDiscoTutto.split(" ").filter((f) => f.startsWith("book-companion/_Copie/"));
      if (copia.length !== 1 || !/^book-companion\/_Copie\/biblioteca-\d{4}-\d{2}-\d{2}\.zip:[1-9]\d+$/.test(copia[0])) throw new Error(`la copia della biblioteca sul disco: ${copia.join(" ") || "nessuna"}`);
      if (!testo.includes("📦 Copia della biblioteca scritta sul disco: «_Copie/biblioteca-")) throw new Error("il rapporto non dice della copia");
      // e vale per il promemoria «Non hai mai fatto un archivio»
      if (!(await d.p.evaluate(() => localStorage.getItem("bc_last_export")))) throw new Error("la copia sul disco non conta come archivio");
      const sulDisco = sulDiscoTutto.split(" ").filter((f) => !f.startsWith("book-companion/_Copie/")).join(" ");
      const atteso = `book-companion/Fumetti/Locke & Key v01 - Welcome to Lovecraft (2008).cbz:${cbzVero.length} book-companion/Fumetti/Sconosciuto.cbz:50 book-companion/Libri/Discworld/Mort - Terry Pratchett.epub:600 book-companion/Libri/Discworld/Mort.epub:500 book-companion/Libri/Elric Di Melnibone/Elric. La saga (Michael Moorcock).epub:300 book-companion/Manga/JoJo's Bizarre Adventure/Parte 7/Volume 20 - Love Train.cbz:7000 book-companion/Manga/Kagurabachi 100 (2025) (Digital) (LuCaZ).cbz:1000`;
      if (sulDisco !== atteso) throw new Error(`sul disco: ${sulDisco}`);
      // il fumetto che nessuna scheda conosce entra in biblioteca dal disco:
      // la scheda sola, già sul disco, niente byte nel browser
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await d.p.getByRole("button", { name: "📥 Aggiungili alla biblioteca (solo dal disco)" }).click();
      const locke = await finche(async () => (await libriDi(d.p)).find((b) => /^Locke & Key v01/.test(b.title)), 15000, "Locke & Key non entra in biblioteca");
      if (locke.fileTolto !== true || locke.tipo !== "fumetti" || locke.saga !== "Locke & Key") throw new Error(`la scheda dal disco: ${JSON.stringify({ fileTolto: locke.fileTolto, tipo: locke.tipo, saga: locke.saga })}`);
      const byteQui = await d.p.evaluate(async (id) => {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open("bc_library"); r.onsuccess = () => ok(r.result); r.onerror = ko; });
        if (!db.objectStoreNames.contains("files")) return false;
        return await new Promise((ok) => { const g = db.transaction("files").objectStore("files").get(id); g.onsuccess = () => ok(!!g.result); g.onerror = () => ok(false); });
      }, locke.id);
      if (byteQui) throw new Error("i byte del fumetto sono entrati nel browser");
      if ((await libriDi(d.p)).some((b) => /Terry Pratchett/.test(b.title))) throw new Error("l'altra edizione di Mort è entrata come doppione");
      // «Metti da parte» sposta solo le copie identiche: l'altra edizione di
      // Mort resta dov'e' («mi hai tolto libri che non dovevi togliere»)
      const leggi = () =>
        d.p.evaluate(async () => {
          const bc = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD")).getDirectoryHandle("book-companion");
          const c = async (via) => { let x = bc; for (const n of via.slice(0, -1)) x = await x.getDirectoryHandle(n); return (await (await x.getFileHandle(via.at(-1))).getFile()).size; };
          return [["_Doppioni", "Libri", "Mort.epub"], ["Libri", "Mort.epub"], ["Libri", "Discworld", "Mort - Terry Pratchett.epub"], ["_Doppioni", "Libri", "Discworld", "Mort - Terry Pratchett.epub"]].reduce(async (acc, via) => [...(await acc), await c(via).catch(() => -1)], []).then((x) => x.join(","));
        });
      await d.p.evaluate(async () => {
        const libri = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD")).getDirectoryHandle("book-companion")).getDirectoryHandle("Libri");
        const w = await (await libri.getFileHandle("Mort.epub", { create: true })).createWritable();
        await w.write(new Uint8Array(500));
        await w.close();
      });
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await d.p.getByRole("button", { name: /🗃 Metti da parte la copia in più/ }).click();
      await finche(() => testoAvviso(d.p, /Un file messo da parte in «_Doppioni»/), 10000, "la copia non va da parte");
      const daParte = await leggi();
      if (daParte !== "500,-1,600,-1") throw new Error(`da parte la copia, al suo posto l'altra edizione: ${daParte}`);
      // e quel che e' in _Doppioni torna da dove era venuto
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => d.p.getByText(/altre edizioni|un'altra edizione/).count(), 10000, "l'altra edizione non si dice piu'");
      await d.p.getByRole("button", { name: "↩ Rimetti a posto il file di «_Doppioni»" }).click();
      await finche(() => testoAvviso(d.p, /Un file rimesso al suo posto/), 10000, "il ritorno da _Doppioni non si dice");
      const rimesso = await leggi();
      if (rimesso !== "-1,500,600,-1") throw new Error(`rimesso a posto: ${rimesso}`);
      // Mort sta solo sul disco: dalla sua scheda se ne sceglie il file
      await d.p.getByText("Mort", { exact: true }).first().evaluate((e) => e.closest("button").click());
      await d.p.getByRole("button", { name: "📂 Scegli il file" }).click();
      await finche(() => testoAvviso(d.p, /scegli il file per rimetterlo/), 5000, "«Apri» su un libro senza ebook non dice di scegliere il file");
      const chiesto = await finche(() => d.p.evaluate(() => window.__chiesto?.id), 5000, "«Apri» su un libro senza ebook non apre il selettore");
      if (chiesto !== "bc-hdd") throw new Error(`il selettore non parte dal disco: ${chiesto}`);
      return { guasti: d.guasti, nota: `${frase.slice(0, 50)}… · JoJo nella sua saga, Kagurabachi tolto e fermo, Mort fermo` };
    },
  },
  {
    // dal rapporto del 5 dicembre, con le scelte del lettore: i capitoli di
    // Kagurabachi senza file da nessuna parte «Tasto per eliminarle», le
    // copie identiche con un altro nome «Metterle da parte», Elric «Rinomina
    // il file»
    nome: "il controllo del disco elimina le schede senza file, rinomina il file di Elric, mette da parte la copia con un altro nome",
    async fai({ browser }) {
      const libri = [
        { id: "k66", title: "Kagurabachi Chapter 66", saga: "Kagurabachi", fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 1 },
        { id: "k67", title: "Kagurabachi Chapter 67", saga: "Kagurabachi", fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 2 },
        { id: "seg", title: "Il libro che verrà", fileType: "nessuno", fileTolto: true, addedAt: 3 },
        { id: "cj", title: "Carpe Jugulum", author: "Terry Pratchett", saga: "Discworld", fileType: "epub", fileTolto: true, addedAt: 4 },
        // senza accento: l'OPFS del Chromium delle prove non lo scrive
        { id: "el", title: "La Saga di Elric Di Melnibone", author: "Michael Moorcock", fileType: "epub", fileTolto: true, addedAt: 5 },
      ];
      const prima = `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
        window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });`;
      const d = await dispositivo(browser, { prima });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.evaluate(async () => {
        const r = await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD", { create: true });
        const metti = async (via, peso, byte) => {
          const pezzi = via.split("/");
          let c = r;
          for (const n of pezzi.slice(0, -1)) c = await c.getDirectoryHandle(n, { create: true });
          const w = await (await c.getFileHandle(pezzi.at(-1), { create: true })).createWritable();
          await w.write(new Uint8Array(peso).fill(byte));
          await w.close();
        };
        await metti("book-companion/Libri/Discworld/Carpe Jugulum.epub", 400, 1);
        await metti("book-companion/Libri/Discworld/Carpe Jugulum - Terry Pratchett.epub", 457, 2);
        await metti("book-companion/Libri/Discworld/Pratchett, Terry - [Discworld 23] - Carpe Jugulum (2010, Corgi).epub", 457, 2);
        await metti("book-companion/Libri/Elric. La saga (Michael Moorcock).epub", 300, 3);
      });
      const disco = () =>
        d.p.evaluate(async () => {
          const out = [];
          const giu = async (dir, via) => {
            for await (const [n, h] of dir.entries()) {
              if (h.kind === "directory") await giu(h, `${via}${n}/`);
              else out.push(`${via}${n}`);
            }
          };
          await giu(await (await (await navigator.storage.getDirectory()).getDirectoryHandle("HDD")).getDirectoryHandle("book-companion"), "");
          return out.filter((f) => !f.startsWith("_Copie/")).sort();
        });
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => d.p.getByText(/Sul disco c'è un volume della biblioteca/).count(), 10000, "il rapporto del disco non si vede");
      const testo = await d.p.locator("body").innerText();
      for (const atteso of ["Una copia identica con un altro nome (stesso peso e stesso contenuto)", "La Saga di Elric Di Melnibone ← Libri / Elric. La saga (Michael Moorcock).epub · diventa «Libri / La Saga di Elric Di Melnibone.epub»"])
        if (!testo.includes(atteso)) throw new Error(`nel rapporto manca «${atteso}»`);
      // prima l'elenco, poi la conferma: il segnaposto fatto apposta resta
      await d.p.getByRole("button", { name: "🗑 Elimina le 2 schede senza file da nessuna parte…" }).click();
      const elenco = await d.p.locator("li", { hasText: /^Kagurabachi Chapter 6[67]/ }).count();
      if (elenco !== 2) throw new Error(`l'elenco prima della conferma: ${elenco}`);
      await d.p.getByRole("button", { name: "🗑 Sì, elimina le 2 schede" }).click();
      await finche(() => testoAvviso(d.p, /2 schede eliminate/), 10000, "l'eliminazione non si dice");
      const rimasti = (await libriDi(d.p)).map((b) => b.id).sort().join();
      if (rimasti !== "cj,el,seg") throw new Error(`le schede rimaste: ${rimasti}`);
      // Elric: il file prende il titolo della scheda
      await d.p.getByRole("button", { name: "✏ Rinomina il file col titolo della scheda" }).click();
      await finche(() => testoAvviso(d.p, /Un file rinominato col titolo della scheda/), 10000, "il rinomina non si dice");
      const dopoNome = await disco();
      if (!dopoNome.includes("Libri/La Saga di Elric Di Melnibone.epub") || dopoNome.some((f) => /Elric\. La saga/.test(f))) throw new Error(`sul disco: ${dopoNome.join(" ")}`);
      // la copia con un altro nome va da parte, una delle due resta
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await d.p.getByRole("button", { name: /🗃 Metti da parte la copia in più/ }).click();
      await finche(() => testoAvviso(d.p, /Un file messo da parte in «_Doppioni»/), 10000, "la copia non va da parte");
      const fine = await disco();
      const parte = fine.filter((f) => f.startsWith("_Doppioni/Libri/Discworld/") && /Carpe Jugulum/.test(f));
      const restano = fine.filter((f) => f.startsWith("Libri/Discworld/") && /Carpe Jugulum/.test(f));
      if (parte.length !== 1 || restano.length !== 2 || !restano.includes("Libri/Discworld/Carpe Jugulum.epub")) throw new Error(`sul disco: ${fine.join(" ")}`);
      // e al controllo dopo Elric ha il suo file
      await d.p.getByRole("button", { name: "🔍 Controlla il disco" }).click();
      await finche(() => d.p.getByText(/Sul disco ci sono 2 volumi della biblioteca/).count(), 10000, "Elric non ha il suo file");
      if (await d.p.getByRole("button", { name: /Rinomina/ }).count()) throw new Error("il rinomina si propone ancora");
      return { guasti: d.guasti, nota: `${parte[0]} · Elric rinominato · due schede eliminate` };
    },
  },
  {
    // la fotografia del lettore: il Mondo Disco proponeva un seguito per
    // ogni ciclo cominciato (Reaper Man 11, Men at Arms 15…) e lui ha scelto
    // «uno per saga, sempre»: il numero dopo il più alto letto o in lettura
    nome: "l'Ingresso propone un seguito per saga, il numero dopo, anche rimesso «Da leggere», e in un mondo il primo non letto",
    async fai({ browser }) {
      const d = await dispositivo(browser, { prima: mondoDisco });
      await d.p.goto(URL_APP);
      const nota = await finche(() => testoAvviso(d.p, /Discworld n° 10 · inizia Industrial Revolution · già al 12%/), 15000, "Moving Pictures non e' fra i seguiti");
      const note = await d.p.evaluate(() => [...document.querySelectorAll("div,span,p")].filter((e) => e.childElementCount === 0 && /^Discworld n° /.test(e.textContent || "")).map((e) => e.textContent));
      if (note.length !== 1) throw new Error(`il Mondo Disco propone piu' di un seguito: ${note.join(" | ")}`);
      // nel Cosmoverse numerato col mondo il seguito e' Elantris, il primo
      // non letto, e non Warbreaker, il numero dopo i Mistborn letti
      const cosmo = await finche(() => testoAvviso(d.p, /^Cosmoverse n° \d/), 10000, "il Cosmoverse non ha un seguito");
      if (!/^Cosmoverse n° 1\b/.test(cosmo)) throw new Error(`nel Cosmoverse il seguito non e' Elantris: «${cosmo}»`);
      return { guasti: d.guasti, nota: `${nota} · ${cosmo}` };
    },
  },
  {
    // «adattala a qualsiasi tipo di schermo», chiesto dal lettore pensando a
    // un tablet piu' piccolo. Misurata su dieci schermi (telefoni, 7", 8,7"
    // e 8,4" nei due versi, il suo tablet, il computer): niente sbordava, ma
    // sul telefono la Libreria era fatta di intestazione e filtri — il
    // titolo su due righe, i filtri su quattro, due copertine giganti per
    // riga — e il primo libro cominciava a meta' schermo
    nome: "sul telefono la Libreria comincia presto: titolo su una riga, filtri in una fila, tre copertine per riga; sul tablet resta com'era",
    async fai({ browser }) {
      const misura = async (vp) => {
        const ctx = await browser.newContext({ viewport: vp, screen: vp, deviceScaleFactor: vp.width < 500 ? 3 : 1.33, hasTouch: true, isMobile: true });
        await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort());
        const p = await ctx.newPage();
        for (const [nome, buf, tipo] of [["Uno.epub", await epub({ titolo: "Uno" }), "application/epub+zip"], ["Due.epub", await epub({ titolo: "Due" }), "application/epub+zip"], ["Tre.epub", await epub({ titolo: "Tre" }), "application/epub+zip"], ["Arcadia.cbz", await fumetto(), "application/zip"]])
          await importa(p, nome, buf, tipo);
        await p.goto(`${URL_APP}?apri=libreria`);
        await p.getByRole("button", { name: "Fumetti", exact: false }).first().waitFor({ timeout: 8000 });
        await aspetta(800);
        const m = await p.evaluate(() => {
          const titolo = [...document.querySelectorAll("header span, h1")].find((e) => e.textContent.trim() === "Book Companion");
          const filtri = [...document.querySelectorAll("button")].filter((b) => ["Tutti", "Da leggere", "In lettura", "Letti", "Abbandonati", "♥ Preferiti"].includes(b.textContent.trim()));
          const righeFiltri = new Set(filtri.map((b) => Math.round(b.getBoundingClientRect().top))).size;
          return {
            titoloAlto: titolo ? Math.round(titolo.getBoundingClientRect().height) : -1,
            righeFiltri,
            sborda: document.scrollingElement.scrollWidth - innerWidth,
          };
        });
        // le copertine della prima riga: quante stanno alla stessa altezza
        const tops = await p.evaluate(() => {
          const grid = [...document.querySelectorAll("div")].find((d) => getComputedStyle(d).display === "grid" && d.querySelectorAll("button").length >= 3);
          if (!grid) return [];
          return [...grid.children].map((c) => Math.round(c.getBoundingClientRect().top));
        });
        const primaRiga = tops.filter((t) => t === tops[0]).length;
        await ctx.close();
        return { ...m, primaRiga, primoLibro: tops[0] };
      };
      const tel = await misura({ width: 360, height: 740 });
      if (tel.sborda > 0) throw new Error(`a 360 la Libreria sborda di ${tel.sborda}px`);
      if (tel.titoloAlto > 40) throw new Error(`a 360 il titolo va a capo (${tel.titoloAlto}px)`);
      if (tel.righeFiltri !== 1) throw new Error(`a 360 i filtri stanno su ${tel.righeFiltri} righe`);
      if (tel.primaRiga !== 3) throw new Error(`a 360 la prima riga ha ${tel.primaRiga} copertine`);
      if (tel.primoLibro > 370) throw new Error(`a 360 il primo libro comincia a ${tel.primoLibro}px, oltre meta' schermo`);
      const tab = await misura(TABLET.viewport);
      if (tab.sborda > 0) throw new Error(`sul tablet la Libreria sborda di ${tab.sborda}px`);
      // sul tablet i filtri non scorrono di lato: la fila che scorre e' del telefono
      if (!tab.righeFiltri) throw new Error("sul tablet i filtri non si vedono");
      return { nota: `a 360: titolo ${tel.titoloAlto}px, filtri su 1 riga, ${tel.primaRiga} copertine, primo libro a ${tel.primoLibro}px · tablet: filtri su ${tab.righeFiltri} righe, ${tab.primaRiga} per riga` };
    },
  },
  {
    // segnalato dal lettore col telefono: «non è allineato con le cose che
    // ci sono su tablet e pc, si porta dietro cose in meno, la
    // sincronizzazione è molto lenta». La sua biblioteca passa i mille
    // libri, e Supabase da' al piu' mille righe per richiesta.
    nome: "una biblioteca di piu' di mille libri arriva intera sul telefono, e un giro senza novita' non rimanda niente",
    async fai({ browser, db }) {
      const N = 1100;
      // lo script entra nella pagina come testo: N ci va scritto dentro
      const semina = (n) => {
        if (localStorage.getItem("bc_books")) return;
        const libri = Array.from({ length: n }, (_, i) => ({ id: `l${String(i).padStart(4, "0")}`, title: `Volume ${i + 1}`, author: "Autore di prova", fileType: "epub", addedAt: 1000 + i }));
        localStorage.setItem("bc_books", JSON.stringify(libri));
      };
      const pc = await dispositivo(browser, { sessione: true, prima: `(${semina})(${N})` });
      await pc.p.goto(URL_APP);
      await finche(() => db.righe().length >= N, 60000, `i ${N} libri del PC non salgono tutti (${db.righe().length})`);
      const tel = await dispositivo(browser, { sessione: true });
      await tel.p.goto(URL_APP);
      const arrivati = await finche(
        async () => {
          const n = (await libriDi(tel.p)).length;
          return n >= N ? n : 0;
        },
        60000,
        `sul telefono non arrivano tutti i ${N} libri`
      ).catch(async (e) => {
        throw new Error(`${e.message}: ne arrivano ${(await libriDi(tel.p)).length}`);
      });
      const primaDelGiro = await pc.p.evaluate(() => localStorage.getItem("bc_lastsync"));
      const salitePrima = db.salite();
      await pc.p.reload();
      await finche(async () => (await pc.p.evaluate(() => localStorage.getItem("bc_lastsync"))) !== primaDelGiro, 60000, "il secondo giro del PC non finisce");
      const rimandate = db.salite() - salitePrima;
      if (rimandate) throw new Error(`un giro senza novita' ha rimandato ${rimandate} righe nel cloud`);
      return { guasti: [...pc.guasti, ...tel.guasti], nota: `${arrivati} libri sul telefono; il giro dopo non rimanda niente` };
    },
  },
  {
    // il primo giro del telefono dopo giorni (727 libri cambiati): le
    // schede c'erano dopo un secondo, ma si salvavano solo dopo le
    // copertine, scese una alla volta — sul banco 99 secondi a scaffale
    // vuoto. Adesso le schede si vedono subito e le copertine arrivano a
    // gruppi, dopo.
    nome: "il telefono mostra i libri scesi prima che finiscano le copertine",
    async fai({ browser, db }) {
      const N = 80;
      const semina = (n) => {
        if (localStorage.getItem("bc_books")) return;
        localStorage.setItem("bc_books", JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: `cop${String(i).padStart(3, "0")}`, title: `Copertina ${i + 1}`, author: "Autore", fileType: "epub", addedAt: 5000 + i }))));
      };
      const pc = await dispositivo(browser, { sessione: true, prima: `(${semina})(${N})` });
      await pc.p.goto(URL_APP);
      await finche(() => db.righe().filter((r) => r.id.startsWith("cop")).length >= N, 30000, "i libri del PC non salgono");
      for (let i = 0; i < N; i++) db.metti(`books/u1/cop${String(i).padStart(3, "0")}.cover`, Buffer.alloc(2000, i));
      await pc.ctx.close();
      db.rallenta(100);
      try {
        const scese = () => db.richieste()["GET /storage/v1/object/…"] || 0;
        const prima = scese();
        const tel = await dispositivo(browser, { sessione: true });
        await tel.p.goto(`${URL_APP}?apri=libreria`);
        const quando = await finche(async () => ((await testoAvviso(tel.p, /^Copertina 1$/)) ? scese() - prima : null), 60000, "i libri non compaiono sullo scaffale del telefono");
        if (quando >= N / 2) throw new Error(`i libri si vedono solo dopo ${quando} copertine su ${N}`);
        await finche(() => scese() - prima >= N, 60000, `le copertine non scendono tutte (${scese() - prima} di ${N})`);
        return { guasti: tel.guasti, nota: `scaffale pieno dopo ${quando} copertine su ${N}, poi le altre` };
      } finally {
        db.rallenta(0);
      }
    },
  },
  {
    // segnalato dal lettore davanti a «Mando su le copertine…» ferma: «non
    // capisco che sta facendo e perché ci mette tanto». Salivano una alla
    // volta, ognuna ad aspettare la sua risposta
    nome: "le copertine del PC salgono a gruppi, non una alla volta",
    async fai({ browser, db }) {
      const N = 60;
      const RETE = 100;
      const semina = (n) => {
        if (localStorage.getItem("bc_books")) return;
        localStorage.setItem("bc_books", JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: `su${String(i).padStart(3, "0")}`, title: `Sale ${i + 1}`, author: "Autore", fileType: "epub", addedAt: 7000 + i }))));
      };
      const pc = await dispositivo(browser, { sessione: true, prima: `(${semina})(${N})` });
      await pc.p.goto(URL_APP);
      await finche(() => db.righe().filter((r) => r.id.startsWith("su")).length >= N, 30000, "i libri del PC non salgono");
      // le copertine arrivano dopo (un «Ritrova copertine», un import da Drive)
      await pc.p.evaluate(
        (n) =>
          new Promise((ok, ko) => {
            const r = indexedDB.open("bc_library", 3);
            r.onsuccess = () => {
              const tx = r.result.transaction("covers", "readwrite");
              for (let i = 0; i < n; i++) tx.objectStore("covers").put(new Blob([new Uint8Array(3000).fill(i)], { type: "image/jpeg" }), `su${String(i).padStart(3, "0")}`);
              tx.oncomplete = ok;
              tx.onerror = () => ko(tx.error);
            };
            r.onerror = () => ko(r.error);
          }),
        N
      );
      const salite = () => db.richieste()["POST /storage/v1/object/…"] || 0;
      const prima = salite();
      db.rallenta(RETE);
      try {
        const t0 = Date.now();
        await pc.p.reload();
        // e dicono a che punto sono, nel pannello della sincronizzazione
        await pc.p.getByRole("button", { name: "Sincronizzazione" }).first().click();
        await pc.p.getByRole("button", { name: /Sincronizzazione nel cloud/ }).first().click();
        const detto = await finche(() => testoAvviso(pc.p, /^Mando su (60 copertine|le copertine: \d+ di 60)…$/), 15000, "il pannello non dice quante copertine salgono");
        await finche(() => salite() - prima >= N, 60000, `le copertine non salgono tutte (${salite() - prima} di ${N})`);
        const ms = Date.now() - t0;
        // una alla volta sarebbero almeno N viaggi uno dopo l'altro
        if (ms > (N * RETE) / 2) throw new Error(`${N} copertine salite in ${ms} ms: una alla volta ne vorrebbero ${N * RETE}`);
        return { guasti: pc.guasti, nota: `«${detto}», ${N} copertine in ${(ms / 1000).toFixed(1)} s con ${RETE} ms di rete (una alla volta: almeno ${(N * RETE) / 1000} s)` };
      } finally {
        db.rallenta(0);
      }
    },
  },
  {
    // dal rapporto delle voltate del lettore: pagine tutte in memoria, e
    // 108 ms su 111 a DISEGNARLE. La pagina dopo aspetta sotto quella a
    // schermo, e alla voltata dev'essere LO STESSO elemento: un <img> nuovo
    // si rilegge e si ridecodifica (misurato: nessun guadagno). E la pagina
    // che se ne va svanisce col suo elemento, non con una foto su canvas.
    nome: "alla voltata del fumetto la pagina dopo (e tornando, quella prima) era gia' li', e quella di prima esce di lato senza sovrapporsi",
    async fai({ browser }) {
      const bytes = await fumettoGrosso();
      {
        const d = await dispositivo(browser);
        await importa(d.p, "Tavole.cbz", bytes, "application/zip");
        await d.p.getByText("Tavole").first().click();
        await d.p.getByRole("button", { name: /Apri il libro/ }).first().click();
        const pronta = await finche(
          () =>
            d.p.evaluate(() => {
              const dopo = document.querySelector("img[data-dopo]");
              const vista = [...document.querySelectorAll("img:not([data-dopo]):not([data-via])")].find((x) => /pagina \d+\.png$/.test(x.alt));
              if (!dopo?.complete || !dopo.naturalWidth || !vista?.complete) return "";
              dopo.bcSegno = "dopo";
              vista.bcSegno = "prima";
              return vista.alt;
            }),
          20000,
          "la pagina dopo non si prepara sotto quella a schermo"
        );
        // LA VOLTATA SCORRE (il lettore, col video di Kingdom: «quel rimasuglio
        // di pixel tra una pagina e l'altra»): fotogramma per fotogramma, il
        // foglio di prima esce a sinistra, il nuovo entra da destra, e i due
        // non stanno mai uno sopra l'altro
        const film = d.p.evaluate(
          () =>
            new Promise((ok) => {
              const t0 = performance.now();
              const fot = [];
              const giro = () => {
                const imVia = document.querySelector("img[data-via]");
                const via = imVia?.parentElement?.getBoundingClientRect();
                const nuova = [...document.querySelectorAll("img[data-pagina]")].find((x) => !x.closest("[aria-hidden]"))?.parentElement?.getBoundingClientRect();
                if (via && nuova) fot.push({ t: Math.round(performance.now() - t0), segno: imVia.bcSegno || "nuova", via: [Math.round(via.left), Math.round(via.right)], nuova: [Math.round(nuova.left), Math.round(nuova.right)] });
                if (performance.now() - t0 < 2500) requestAnimationFrame(giro);
                else ok(fot);
              };
              requestAnimationFrame(giro);
            })
        );
        await d.p.keyboard.press("ArrowRight");
        const fotogrammi = await film;
        const mossi = fotogrammi.filter((f) => f.via[0] !== f.nuova[0]);
        if (mossi.length < 5) throw new Error(`la voltata non scorre: ${JSON.stringify(fotogrammi.slice(0, 6))}`);
        const sopra = mossi.filter((f) => f.via[1] > f.nuova[0] + 1);
        if (sopra.length) throw new Error(`le due pagine si sovrappongono: ${JSON.stringify(sopra.slice(0, 3))}`);
        if (!mossi.every((f, i) => i === 0 || f.via[0] <= mossi[i - 1].via[0])) throw new Error(`la pagina di prima non esce a sinistra: ${JSON.stringify(mossi.map((f) => f.via[0]))}`);
        const esito = await finche(
          () =>
            d.p.evaluate((prima) => {
              const vista = [...document.querySelectorAll("img:not([data-dopo]):not([data-via])")].find((x) => /pagina \d+\.png$/.test(x.alt));
              if (!vista || vista.alt === prima) return "";
              return JSON.stringify({ pagina: vista.alt, vista: vista.bcSegno || "nuova", via: [...document.querySelectorAll("img[data-via]")].map((x) => x.bcSegno || "nuova") });
            }, pronta),
          15000,
          "la voltata non arriva"
        );
        const e = JSON.parse(esito);
        if (e.vista !== "dopo") throw new Error(`a schermo c'e' un <img> nuovo, non quello preparato sotto (${esito})`);
        if (!fotogrammi.length || fotogrammi.some((f) => f.segno !== "prima")) throw new Error(`la pagina di prima non esce col suo elemento (${JSON.stringify(fotogrammi.slice(0, 2))})`);
        const num = (alt) => Number(alt.match(/(\d+)\.png$/)[1]);
        // E ALL'INDIETRO (chiesto dal lettore, «fai la 3»): finita la
        // dissolvenza, la pagina di prima aspetta sotto anche lei
        await finche(
          () =>
            d.p.evaluate(() => {
              const sotto = [...document.querySelectorAll("img[data-dopo]")];
              if (sotto.length < 2 || document.querySelector("img[data-via]") || sotto.some((im) => !im.complete)) return false;
              for (const im of sotto) im.bcSegno = "sotto";
              return true;
            }),
          15000,
          "la pagina di prima non si prepara sotto quella a schermo"
        );
        await d.p.keyboard.press("ArrowLeft");
        const indietro = await finche(
          () =>
            d.p.evaluate((ora) => {
              const vista = [...document.querySelectorAll("img:not([data-dopo]):not([data-via])")].find((x) => /pagina \d+\.png$/.test(x.alt));
              return vista && vista.alt !== ora ? JSON.stringify({ pagina: vista.alt, vista: vista.bcSegno || "nuova" }) : "";
            }, e.pagina),
          15000,
          "la voltata all'indietro non arriva"
        );
        const ind = JSON.parse(indietro);
        if (ind.vista !== "sotto") throw new Error(`tornando indietro a schermo c'e' un <img> nuovo (${indietro})`);
        return { guasti: d.guasti, nota: `pagina ${num(pronta)} → ${num(e.pagina)} → ${num(ind.pagina)}: ogni volta la <img> preparata sotto; la voltata in ${mossi.length} fotogrammi, mai sovrapposte` };
      }
    },
  },
  {
    // segnalato dal lettore coi Dragonriders of Pern: ogni volume due volte
    // sullo scaffale, una scheda col file e una col triangolo «né qui né nel
    // cloud», e la Manutenzione che non li vedeva («non dovrebbe
    // riconoscermi i doppioni? o anche solo quando reimporto i libri»)
    nome: "un libro reimportato torna nella scheda che l'aveva perso, e i doppioni dei libri si uniscono",
    async fai({ browser }) {
      const volo = await epub({ titolo: "Dragonflight", autore: "Anne McCaffrey" });
      const quest = await epub({ titolo: "Dragonquest", autore: "Anne McCaffrey" });
      const autore = "Anne McCaffrey";
      const libri = [
        // l'ebook tolto apposta: reimportandolo, il libro si riapre subito
        { id: "pern", title: "Dragonflight", author: autore, fileType: "epub", addedAt: 1, fileTolto: true },
        // una scheda gia' letta, senza file: il file nuovo non la adotta
        // (i segni sono ancorati ad altri byte), entra accanto, e sono due
        { id: "q1", title: "Dragonquest", author: autore, fileType: "epub", addedAt: 2 },
      ];
      const d = await dispositivo(browser, {
        prima: `if (!localStorage.getItem("bc_books")) { localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}); localStorage.setItem("bc_prog_q1", "0.3"); }`,
      });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.setInputFiles('input[accept^=".epub"]', { name: "Anne McCaffrey - Dragonflight.epub", mimeType: "application/epub+zip", buffer: volo });
      await finche(async () => (await libriDi(d.p)).find((b) => b.id === "pern")?.fileTolto === false, 20000, "il file non torna nella scheda di prima");
      const voli = (await libriDi(d.p)).filter((b) => b.title === "Dragonflight");
      if (voli.length !== 1) throw new Error(`«Dragonflight» sullo scaffale ${voli.length} volte`);
      await d.p.setInputFiles('input[accept^=".epub"]', { name: "Dragonquest.epub", mimeType: "application/epub+zip", buffer: quest });
      const conFile = await finche(async () => (await libriDi(d.p)).find((b) => b.title === "Dragonquest" && b.id !== "q1")?.id, 20000, "il secondo «Dragonquest» non entra");
      // la coppia: la Manutenzione la vede e la unisce
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: /Un volume ha una copia in più/ }).first().click({ timeout: 15000 });
      const copia = d.p.locator("select").filter({ hasText: "Conserva tutte" }).first();
      await copia.selectOption("");
      if (!await d.p.getByRole("button", { name: /Unisci i doppioni/ }).first().isDisabled()) throw new Error("Conserva tutte non protegge le copie");
      await copia.selectOption(conFile);
      await d.p.getByRole("button", { name: /Unisci i doppioni/ }).first().click();
      const quests = await finche(async () => {
        const q = (await libriDi(d.p)).filter((b) => b.title === "Dragonquest");
        return q.length === 1 && q;
      }, 10000, "i due «Dragonquest» non si uniscono");
      if (quests[0].id !== conFile) throw new Error(`dei due «Dragonquest» e' rimasto quello senza file (${quests[0].id})`);
      return { guasti: d.guasti, nota: "«Dragonflight» ha ritrovato il suo file; dei due «Dragonquest» resta quello col file" };
    },
  },
  {
    // dalla copia della biblioteca del lettore (12 novembre), coi suoi nomi:
    // schede senza ebook aggiunte da una lista accanto a libri che c'erano
    // gia', e la Manutenzione che non le vedeva. Il lettore: «sì fai i doppioni»
    nome: "le schede senza ebook nello stesso posto di un libro si uniscono dai doppioni, e resta il libro con l'autore vero",
    async fai({ browser }) {
      const senza = (id, title, author, saga, n, addedAt = 1) => ({ id, title, author, saga, sagaOrder: n, fileType: "nessuno", fileTolto: true, addedAt });
      const libri = [
        senza("cs-elmore", "The Crystal Shard", "Larry Elmore", "The Legend of Drizzt", 4, 1),
        senza("cs", "The Crystal Shard", "R. A. Salvatore", "The Legend of Drizzt", 4, 2),
        senza("hl", "Homeland", "R. A. Salvatore", "The Legend of Drizzt", 1, 3),
        senza("gk", "The Ghost King", "R. A. Salvatore", "The Legend of Drizzt", 22, 3),
        senza("es", "El Rey Fantasma", "R. A. Salvatore", "The Legend of Drizzt", 22, 4),
        { id: "kg1", title: "Kagurabachi v01", saga: "Kagurabachi", sagaOrder: 1, fileType: "cbz", tipo: "manga", fileTolto: true, addedAt: 9 },
        senza("kg1s", "Kagurabachi, Vol. 1", "Takeru Hokazono", "Kagurabachi", 1, 1),
        { id: "wn", title: "White Night", author: "Jim Butcher", saga: "Dresden Files", sagaOrder: 9, fileType: "epub", fileTolto: true, addedAt: 5 },
        senza("wn2", "White Night", "Chris McGrath", "The Dresden Files", 9, 1),
        // e la copia di Drive col titolo vero vuoto
        { id: "sp2", title: "Spawn Origins Collection v02", saga: "Spawn Origins Collection", sagaOrder: 2, fileType: "cbz", fileTolto: true, addedAt: 1 },
        { id: "sp2d", title: "Spawn Origins Collection Vol. 02-017", saga: "Spawn Origins Collection", sagaOrder: 2, fileType: "cbz", fileTolto: true, addedAt: 2 },
      ];
      const d = await dispositivo(browser, {
        misura: TABLET,
        prima: `if (!localStorage.getItem("bc_books")) localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});`,
      });
      await d.p.goto(`${URL_APP}?apri=libreria`);
      await d.p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await d.p.getByRole("button", { name: /4 volumi hanno una copia in più/ }).first().click({ timeout: 15000 });
      const elenco = await d.p.locator("li", { hasText: "via:" }).allTextContents();
      if (!elenco.some((r) => r.includes("The Crystal Shard (R. A. Salvatore) · via: «The Crystal Shard» (Larry Elmore, senza ebook)")))
        throw new Error(`l'elenco non dice quale «The Crystal Shard» se ne va: ${JSON.stringify(elenco)}`);
      if (!elenco.some((r) => r.includes("«White Night» (Chris McGrath, in «The Dresden Files», senza ebook)"))) throw new Error(`l'elenco non dice la raccolta della copia: ${JSON.stringify(elenco)}`);
      await d.p.getByRole("button", { name: /Unisci i doppioni/ }).first().click();
      const resta = await finche(async () => {
        const ids = (await libriDi(d.p)).map((b) => b.id).sort().join();
        return ids.split(",").length === 7 && ids;
      }, 10000, "i doppioni non se ne vanno");
      if (resta !== "cs,es,gk,hl,kg1,sp2,wn") throw new Error(`restano: ${resta}`);
      return { guasti: d.guasti, nota: "tre copie senza ebook tolte (l'illustratore, il segnaposto di Kagurabachi, la seconda raccolta di Dresden) e la copia di Drive di Spawn; la traduzione resta" };
    },
  },
  {
    nome: "Lexicanum scende dalle Impostazioni, i nomi si segnano nel testo, e nella scheda del dizionario la voce vela quel che viene da un volume dopo",
    async fai({ browser }) {
      const chieste = [];
      const d = await dispositivo(browser, { misura: TABLET, lexicanum: lexicanumFinto(chieste) });
      const { p } = d;
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: "⚔ Scarica Lexicanum" }).click();
      // il lavoro si vede da ogni sezione, nella sua riga
      await finche(() => p.getByText(/⚔ Lexicanum:/).count(), 8000, "la riga del lavoro non compare");
      await finche(() => p.getByText(/Lexicanum sul dispositivo: /).count(), 20000, "lo scaricamento non finisce");
      if (!chieste.every((u) => u.includes("origin=*"))) throw new Error("una richiesta a Lexicanum senza origin=*: il browser la rifiuterebbe");
      // Lexicanum non dichiara l'immagine principale: niente tasti di immagini, e si dice dove stanno
      await finche(() => p.getByText(/Lexicanum non segna le immagini delle sue voci/).count(), 8000, "Lexicanum non dice che le immagini vengono da Fandom");
      if (await p.getByRole("button", { name: /🖼 Misura le immagini|🖼 Scarica le immagini/ }).count()) throw new Error("un tasto promette immagini che Lexicanum non da'");
      // il riepilogo in cima dice cosa c'e' e cosa manca
      await finche(() => p.getByText(/^Da scaricare: Fandom, Immagini principali di Fandom, Altre illustrazioni di Fandom\.$/).count(), 5000, "il riepilogo non dice cosa manca");
      // a Lexicanum sceso la spiegazione si chiude, e si riapre a un tocco
      if (await p.getByText(/I paragrafi che Lexicanum cita da un volume/).count()) throw new Error("a Lexicanum sceso la spiegazione resta aperta");
      await p.getByRole("button", { name: "ℹ Cos'è Lexicanum e come funziona" }).click();
      await p.getByText(/I paragrafi che Lexicanum cita da un volume/).waitFor({ timeout: 3000 });
      await p.keyboard.press("Escape");

      const frase = "I was there, the day that Horus slew the Emperor. Garviel Loken watched the Warmaster from the deck. 'Two hundred and fifty,' came the answer. Kilometres away, the Titan stopped. Princeps Kasim's engine fired into the flanking Reavers, and their void shields soaked up the barrage.";
      await importa(p, "Horus Rising.epub", await epub({ titolo: "Horus Rising", autore: "Dan Abnett", frase, lingua: "en" }), "application/epub+zip");
      await p.getByText("Horus Rising").first().click();
      // l'interruttore del libro: acceso dalla saga riconosciuta
      await finche(() => p.getByRole("button", { name: /I wiki del 40K nella scheda del dizionario: accesi/ }).count(), 8000, "la scheda del libro non dice che i wiki sono accesi");
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      // i nomi del 40K segnati nel testo, come i termini del glossario
      await finche(() => p.locator('[data-bc-lore="Garviel Loken"]').count(), 15000, "«Garviel Loken» non e' segnato nel testo");
      await definisci(p, "Loken");
      // il rinvio «Loken» porta alla voce, e l'incipit (da un'altra opera) si legge
      await finche(() => p.getByText(/was a Captain of the Luna Wolves/).count(), 8000, "la scheda non mostra la voce di Lexicanum");
      await p.getByRole("button", { name: "Leggi la voce ▸" }).click();
      const veli = await finche(async () => {
        const v = await p.getByText(/Paragrafo velato/).allTextContents();
        return v.length ? v : null;
      }, 5000, "nessun paragrafo velato");
      const attesi = [/da questo libro/, /«False Gods», che viene dopo/, /«Galaxy in Flames», che viene dopo/];
      if (veli.length !== 3 || !attesi.every((re, i) => re.test(veli[i]))) throw new Error(`veli sbagliati: ${JSON.stringify(veli)}`);
      // la voce come sul wiki: la citazione, il riquadro dei dati velato
      // (non cita fonti), l'indice delle sezioni che porta al titoletto
      if (!(await p.locator("blockquote", { hasText: "I was never a Son of Horus." }).count())) throw new Error("la citazione non e' una citazione");
      if (await p.getByText("Captain", { exact: true }).count()) throw new Error("il riquadro dei dati non e' velato");
      await p.getByText(/Riquadro dei dati velato/).click();
      await finche(() => p.getByText("Captain", { exact: true }).count(), 5000, "il riquadro toccato non si apre");
      await p.getByText("In questa voce").waitFor({ timeout: 5000 });
      const sotto = await p.getByText("Personality", { exact: true }).last().boundingBox();
      if (!sotto || sotto.y < 1503) throw new Error("la voce di prova non e' abbastanza lunga da scorrere");
      await p.getByRole("button", { name: "Personality" }).click();

      await finche(async () => {
        const titolo = p.getByText("Personality", { exact: true }).last();
        const r = await titolo.boundingBox();
        return r && r.y >= 0 && r.y + r.height <= 1503;
      }, 5000, "l'indice non porta alla sezione");
      if (await p.getByText(/first signs of corruption/).count()) throw new Error("il testo velato e' gia' nella pagina");
      await p.getByText(/Paragrafo velato: da «False Gods»/).click();
      await finche(() => p.getByText(/first signs of corruption/).count(), 5000, "il velo toccato non si apre");
      // un link a un rinvio porta alla voce, e «indietro» torna
      await p.getByRole("button", { name: "Luna Wolves" }).last().click();
      await finche(() => p.getByText(/were the XVI Legion/).count(), 5000, "il link non porta alla voce");
      // la tabella del wiki scorre dentro la scheda, la pagina non sborda
      await p.locator("table", { hasText: "Tarik Torgaddon" }).waitFor({ timeout: 5000 });
      const largo = await p.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
      if (largo > 0) throw new Error(`con la tabella la pagina sborda di ${largo}px`);
      await p.getByRole("button", { name: /◂ Garviel Loken/ }).click();
      await finche(() => p.getByText(/Isstvan III/).count(), 5000, "indietro non torna alla voce di prima");
      // «Two hundred» in minuscolo e' la distanza: non si segna, e la voce
      // «Two Hundred» viene dopo la parola
      if (await p.locator('[data-bc-lore="Two Hundred"]').count()) throw new Error("«Two hundred», un numero, e' segnato come un nome");
      // «Kilometres» apre la frase: la maiuscola non dice che e' un nome
      if (await p.locator('[data-bc-lore="Kilometres"]').count()) throw new Error("«Kilometres» a inizio frase e' segnato come un nome del 40K");
      await p.getByRole("button", { name: "◂ La parola" }).click();
      await p.getByRole("button", { name: "✕" }).first().click();
      await p.route("**/api/rest_v1/page/definition/**", (r) =>
        r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { en: [{ partOfSpeech: "Numeral", language: "English", definitions: [{ definition: "The cardinal number two hundred." }] }] } })
      );
      await p.route("https://en.wiktionary.org/w/api.php?**", (r) =>
        r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { query: { pages: [{ ns: 0, title: "two hundred" }] } } })
      );
      await definisci(p, "Two hundred");
      const sopra = async (testo) => (await p.getByText(testo).first().boundingBox())?.y;
      const [parola, voce] = await finche(async () => {
        const a = await sopra(/The cardinal number two hundred/);
        const b = await sopra(/^Two Hundred$/);
        return a != null && b != null ? [a, b] : null;
      }, 10000, "nella scheda di «Two hundred» manca la parola o la voce «Two Hundred»");
      if (voce < parola) throw new Error("«Two hundred», un numero, mette la voce «Two Hundred» prima della parola");
      // UN NOME, PIU' VOCI: «Reavers» rinvia agli Eldar Oscuri, ma il
      // paragrafo parla di un Princeps, di un motore e di scudi: il Titano.
      // E sotto le altre voci col nome, per correggere la scelta
      // fuori dalla scheda: il velo sotto la chiude (il ✕ della barra chiuderebbe il libro)
      await p.mouse.click(450, 1450);
      await definisci(p, "Reavers");
      await finche(() => p.getByText(/Battle Titan of the Collegia Titanica/).count(), 8000, "«Reavers» nel paragrafo dei Titani non apre il Titano");
      await p.getByText("scelta dal paragrafo che leggi").waitFor({ timeout: 3000 });
      await p.getByText("Altre voci con questo nome").waitFor({ timeout: 3000 });
      await p.getByRole("button", { name: "Reaver Jetbike", exact: true }).click();
      await finche(() => p.getByText(/twisted Dark Eldar cousins/).count(), 5000, "la voce scelta fra le altre non si apre");
      if (await p.getByText("scelta dal paragrafo che leggi").count()) throw new Error("la voce scelta a mano si dice scelta dal paragrafo");
      await p.getByRole("button", { name: "Reaver Titan", exact: true }).waitFor({ timeout: 3000 });
      return { guasti: d.guasti, nota: `${chieste.length} richieste a Lexicanum, ${veli.length} veli` };
    },
  },
  {
    nome: "Lexicanum interrotto da un ricaricamento riparte da solo da dove era arrivato, e quello fermato dal lettore resta fermo",
    async fai({ browser }) {
      const chieste = [];
      // la seconda pagina tarda, perche' «Ferma» arrivi mentre e' in volo (se
      // arriva quando e' gia' partita l'ultima, il giro finisce prima di
      // fermarsi: su una macchina lenta la scena cadeva una volta su quattro);
      // e tarda l'ultima, perche' il ricaricamento la colga a meta'
      const d = await dispositivo(browser, { misura: TABLET, lexicanum: lexicanumFinto(chieste, { attesa: (i) => (i >= 1 ? 4000 : 600) }) });
      const { p } = d;
      const pagine = () => chieste.filter((u) => u.includes("generator=allpages"));
      const allaSeconda = () => pagine().some((u) => u.includes("gapcontinue=1"));
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: "⚔ Scarica Lexicanum" }).click();
      await finche(allaSeconda, 8000, "la seconda pagina non viene chiesta");
      // fermato a mano: dopo un ricaricamento non riparte
      // il Ferma delle Impostazioni: quello della riga del lavoro sta sotto il pannello
      await p.getByText("⚔ Lexicanum sta scendendo").locator("..").getByRole("button", { name: "Ferma" }).click({ timeout: 8000 });
      await finche(() => p.getByText(/Lexicanum fermato a/).count(), 8000, "il lavoro non si ferma");
      const ferme = pagine().length;
      await p.reload();
      await aspetta(7000);
      if (pagine().length !== ferme) throw new Error("lo scaricamento fermato dal lettore e' ripartito da solo");
      // ripreso a mano e interrotto da un ricaricamento: riparte da solo
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: "⚔ Riprendi lo scaricamento" }).click({ timeout: 8000 });
      await finche(() => pagine().length > ferme, 8000, "la ripresa a mano non chiede pagine");
      await p.reload();
      await finche(() => p.getByText(/⚔ Lexicanum:/).count(), 10000, "dopo il ricaricamento lo scaricamento non riparte");
      await finche(() => p.getByText(/Lexicanum sul dispositivo: /).count(), 20000, "lo scaricamento ripreso non finisce");
      const daCapo = pagine().filter((u) => !u.includes("gapcontinue")).length;
      if (daCapo !== 1) throw new Error(`la prima pagina chiesta ${daCapo} volte: e' ripartito da capo invece che da dove era arrivato`);
      return { guasti: d.guasti, nota: `${pagine().length} pagine chieste, la prima una volta sola` };
    },
  },
  {
    nome: "Wiktionary scende dalle Impostazioni, e senza rete la scheda spiega le parole in inglese con gli esempi, anche un modo di dire al passato",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET });
      const { p } = d;
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: /Scarica Wiktionary/ }).click();
      await finche(() => p.getByText(/📚 Wiktionary:/).count(), 8000, "la riga del lavoro non compare");
      await finche(() => p.getByText(/Wiktionary inglese sul dispositivo: /).count(), 120000, "Wiktionary non scende");
      await p.keyboard.press("Escape");
      const frase = "The captain stared with a grim face while old Vorn finally kicked the bucket on the deck.";
      await importa(p, "Grim.epub", await epub({ titolo: "Grim", autore: "Autore di Prova", frase, lingua: "en" }), "application/epub+zip");
      await p.getByText("Grim").first().click();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await definisci(p, "grim");
      await finche(() => p.getByText("Wiktionary · sul dispositivo").count(), 8000, "la scheda non risponde da Wiktionary sul dispositivo");
      // il senso principale per primo, con il suo esempio
      const primo = await p.getByText(/Dismal and gloomy/).count();
      const esempio = await p.getByText(/«Life was grim/).count();
      if (!primo || !esempio) throw new Error("«grim» non comincia dall'aggettivo col suo esempio");
      await p.mouse.click(450, 1450);
      await definisci(p, "kicked the bucket");
      await finche(() => p.getByText(/To die\./).count(), 8000, "il modo di dire al passato non si spiega alla sua forma base");
      return { guasti: d.guasti };
    },
  },
  {
    nome: "le immagini di Fandom interrotte da un ricaricamento ripartono da sole da dove erano arrivate",
    async fai({ browser }) {
      const chieste = [];
      const d = await dispositivo(browser, { misura: TABLET, lexicanum: lexicanumFinto([]), fandom: fandomFinto(chieste, { lento: 4000 }) });
      const { p } = d;
      const pagineImg = () => chieste.filter((u) => u.includes("prop=pageimages"));
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: "📜 Scarica Fandom" }).click();
      await finche(() => p.getByText(/📜 Fandom sul dispositivo: /).count(), 20000, "Fandom non scende");
      await p.getByRole("button", { name: "🖼 Misura le immagini" }).click();
      await p.getByRole("button", { name: /🖼 Scarica le immagini · circa/ }).click({ timeout: 8000 });
      await finche(() => pagineImg().some((u) => u.includes("gapcontinue=1")), 10000, "la seconda pagina delle immagini non viene chiesta");
      await p.reload();
      await finche(() => p.getByText(/🖼 Immagini di Fandom:/).count(), 10000, "dopo il ricaricamento le immagini non ripartono");
      await finche(() => p.getByText(/Immagini di Fandom sul dispositivo: 2 immagini/).count(), 20000, "le immagini riprese non finiscono");
      const daCapo = pagineImg().filter((u) => !u.includes("gapcontinue") && !u.includes("gapfrom")).length;
      if (daCapo !== 1) throw new Error(`la prima pagina delle immagini chiesta ${daCapo} volte: e' ripartito da capo`);
      return { guasti: d.guasti, nota: `${pagineImg().length} pagine di immagini chieste` };
    },
  },
  {
    nome: "le illustrazioni di Fandom interrotte da un ricaricamento ripartono da sole, senza rifare l'elenco",
    async fai({ browser }) {
      const chieste = [];
      const d = await dispositivo(browser, { misura: TABLET, lexicanum: lexicanumFinto([]), fandom: fandomFinto(chieste, { lentoIll: 4000 }) });
      const { p } = d;
      const elenchi = () => chieste.filter((u) => u.includes("prop=images%7Cpageimages") && !u.includes("gapfrom"));
      const miniature = () => chieste.filter((u) => u.includes("prop=imageinfo") && u.includes("iiurlwidth=250"));
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: "📜 Scarica Fandom" }).click();
      await finche(() => p.getByText(/📜 Fandom sul dispositivo: /).count(), 20000, "Fandom non scende");
      await p.getByRole("button", { name: "🖼 Misura le illustrazioni" }).click();
      await p.getByRole("button", { name: /🖼 Scarica a 250 px · circa/ }).click({ timeout: 8000 });
      await finche(() => miniature().length > 0, 10000, "dopo l'elenco le illustrazioni non vengono chieste");
      await p.reload();
      // ripartono da sole: la richiesta interrotta si rifà, e il giro finisce
      await finche(() => miniature().length >= 2, 15000, "dopo il ricaricamento le illustrazioni non ripartono");
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await finche(() => p.getByText(/Illustrazioni sul dispositivo · un'illustrazione · 250 px/).count(), 20000, "le illustrazioni riprese non finiscono");
      if (elenchi().length !== 1) throw new Error(`l'elenco dei file chiesto ${elenchi().length} volte: e' ripartito da capo`);
      // rimosse le illustrazioni, il riepilogo in cima lo dice subito
      await p.getByRole("button", { name: "Rimuovi le illustrazioni" }).click();
      await p.getByRole("button", { name: "Rimuovi le illustrazioni" }).click();
      await finche(() => p.getByText(/^Da scaricare: .*Altre illustrazioni di Fandom\.$/).count(), 5000, "rimosse le illustrazioni, il riepilogo non lo dice");
      return { guasti: d.guasti, nota: `${miniature().length} richieste di miniature, un elenco solo` };
    },
  },
  {
    nome: "Fandom scende accanto a Lexicanum, e nella scheda la sua voce si legge dietro l'avviso coi libri che vengono dopo",
    async fai({ browser }) {
      const d = await dispositivo(browser, { misura: TABLET, lexicanum: lexicanumFinto([]), fandom: fandomFinto([]) });
      const { p } = d;
      await p.goto(URL_APP);
      await p.getByRole("button", { name: /^Impostazioni/ }).first().click();
      await p.getByRole("button", { name: "⚔ Scarica Lexicanum" }).click();
      await p.getByRole("button", { name: "📜 Scarica Fandom" }).click();
      await finche(() => p.getByText(/📜 Fandom sul dispositivo: /).count(), 20000, "Fandom non scende");
      await finche(() => p.getByText(/⚔ Lexicanum sul dispositivo: /).count(), 20000, "Lexicanum non scende");
      // le immagini: prima si misurano e si dice il peso, poi si scaricano
      await p.getByRole("button", { name: "🖼 Misura le immagini" }).last().click();
      await p.getByRole("button", { name: /🖼 Scarica le immagini · circa/ }).click({ timeout: 8000 });
      await finche(() => p.getByText(/Immagini di Fandom sul dispositivo: un'immagine/).count(), 15000, "le immagini di Fandom non scendono");
      // le altre illustrazioni: misurate, poi scelta la misura col suo peso
      await p.getByRole("button", { name: "🖼 Misura le illustrazioni" }).click();
      await p.getByRole("button", { name: /🖼 Scarica a 400 px · circa/ }).waitFor({ timeout: 8000 });
      await p.getByRole("button", { name: /🖼 Scarica a 250 px · circa/ }).click();
      await finche(() => p.getByText(/Illustrazioni sul dispositivo · un'illustrazione · 250 px/).count(), 15000, "le illustrazioni di Fandom non scendono");
      await finche(() => p.getByText("Tutto è sul dispositivo: non c'è altro da scaricare.").count(), 5000, "con tutto sceso il riepilogo non dice che non c'e' altro");
      const chiesteIll = await p.evaluate(() => performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.includes("static.wikia")));
      if (chiesteIll.some((n) => /Aquila|Loken\.jpg/.test(decodeURIComponent(n)) && n.includes("scale-to-width-down"))) throw new Error(`scaricate anche l'icona o la principale: ${chiesteIll.join(" ")}`);
      await p.keyboard.press("Escape");
      const frase = "I was there, the day that Horus slew the Emperor. Garviel Loken watched the Warmaster from the deck.";
      await importa(p, "Horus Rising.epub", await epub({ titolo: "Horus Rising", autore: "Dan Abnett", frase, lingua: "en" }), "application/epub+zip");
      await p.getByText("Horus Rising").first().click();
      await p.getByRole("button", { name: /Apri il libro|Comincia/ }).first().click();
      await definisci(p, "Loken");
      // le due schede; la prima e' Lexicanum
      await finche(() => p.getByRole("tab", { name: /Fandom/ }).count(), 8000, "la scheda di Fandom non compare");
      // L'IMMAGINE ACCANTO ALLA DEFINIZIONE: su Lexicanum quella di Fandom,
      // velata finche' non la tocchi
      const ritratto = () => p.locator('img[alt="Garviel Loken"]').evaluate((img) => img.complete && img.naturalWidth === 30).catch(() => false);
      await p.getByRole("button", { name: "🖼 Immagine velata · mostrala" }).waitFor({ timeout: 5000 });
      if (await p.locator('img[alt="Garviel Loken"]').count()) throw new Error("accanto alla definizione di Lexicanum l'immagine non e' velata");
      await p.getByRole("button", { name: "🖼 Immagine velata · mostrala" }).click();
      await finche(ritratto, 5000, "toccato il velo, l'immagine non compare accanto alla definizione");
      await p.getByText("da Fandom", { exact: true }).waitFor({ timeout: 3000 });
      await p.getByRole("tab", { name: /Fandom/ }).click();
      const avviso = await finche(async () => (await p.getByText(/Questa voce può spoilerare/).count()) && p.getByText(/Questa voce può spoilerare/).first().locator("..").textContent(), 5000, "l'avviso di Fandom non compare");
      // su Fandom sta dietro l'avviso, come il testo: si guarda dopo che i
      // byte, dal dispositivo, hanno avuto il tempo di arrivare
      await aspetta(1000);
      if (await p.locator('img[alt="Garviel Loken"]').count()) throw new Error("l'immagine di Fandom sta in vista davanti all'avviso");
      if (!/False Gods/.test(avviso) || /left for dead/.test(await p.locator("body").textContent())) throw new Error(`avviso sbagliato o testo gia' in vista: ${avviso}`);
      await p.getByText(/Questa voce può spoilerare/).first().click();
      await finche(() => p.getByText(/originally the Captain/).count(), 5000, "toccato l'avviso, l'incipit non compare");
      await finche(ritratto, 5000, "toccato l'avviso, l'immagine di Fandom non compare accanto alla definizione");
      // piu' grande di prima, e un tocco la apre in grande con le altre illustrazioni della voce
      const tastoImmagini = p.getByRole("button", { name: "Guarda le immagini di Garviel Loken (2)" });
      const larga = (await tastoImmagini.boundingBox())?.width || 0;
      if (larga < 200) throw new Error(`l'immagine accanto alla definizione e' larga ${larga} px`);
      if (!(await tastoImmagini.textContent()).includes("+1")) throw new Error("l'immagine non dice che ce n'e' un'altra");
      await tastoImmagini.click();
      await finche(() => testoAvviso(p, /1 di 2/), 3000, "toccata l'immagine, non si apre in grande con le altre");
      await p.getByRole("button", { name: "Illustrazione dopo" }).click();
      await p.getByRole("dialog", { name: "Loken e Torgaddon" }).waitFor({ timeout: 3000 });
      // grande quanto lo schermo, anche se l'immagine scesa e' piccola
      const vista = await p.getByRole("dialog", { name: "Loken e Torgaddon" }).locator("img").boundingBox();
      if (!vista || vista.width < 450 || vista.height < 700) throw new Error(`in grande l'illustrazione e' ${Math.round(vista?.width)}×${Math.round(vista?.height)} px`);
      await p.getByRole("button", { name: "Chiudi l'illustrazione" }).click();
      if (!(await p.getByRole("button", { name: "Leggi la voce ▸" }).count())) throw new Error("chiusa l'illustrazione, la scheda non c'e' piu'");
      // la voce intera si apre gia' letta: l'avviso si accetta una volta
      await p.getByRole("button", { name: "Leggi la voce ▸" }).click();
      await finche(() => p.getByText(/left for dead/).count(), 5000, "la voce intera di Fandom non si apre");
      // il ritratto di Loken, dal dispositivo, in cima alla voce
      await finche(
        () => p.locator('img[alt="Garviel Loken"]').evaluate((img) => img.complete && img.naturalWidth === 30 && img.src.startsWith("blob:")).catch(() => false),
        5000,
        "l'immagine principale della voce non c'e'"
      );
      await finche(() => p.getByText("Fandom · sul dispositivo").count(), 5000, "la voce non dice da quale wiki viene");
      // in fondo alla voce, le altre illustrazioni: un tocco le apre in grande
      await p.getByRole("button", { name: "Apri in grande: Loken e Torgaddon" }).click({ timeout: 5000 });
      await p.getByRole("dialog", { name: "Loken e Torgaddon" }).waitFor({ timeout: 3000 });
      await p.getByRole("button", { name: "Chiudi l'illustrazione" }).click();
      // e la voce di Lexicanum, che l'immagine non la segna, prende quella di
      // Fandom: velata col riquadro, e detta da dove viene
      await p.getByRole("button", { name: "◂ La parola" }).click();
      await p.getByRole("tab", { name: /Lexicanum/ }).click();
      await p.getByRole("button", { name: "Leggi la voce ▸" }).click();
      if (await p.locator('img[alt="Garviel Loken"]').count()) throw new Error("l'immagine di Fandom non e' velata nella voce di Lexicanum");
      await p.getByText(/Riquadro dei dati e immagine velati/).click();
      await finche(() => p.locator('img[alt="Garviel Loken"]').evaluate((img) => img.complete && img.naturalWidth === 30).catch(() => false), 5000, "nella voce di Lexicanum l'immagine di Fandom non c'e'");
      await p.getByText("Immagine da Fandom").waitFor({ timeout: 3000 });
      // e le altre illustrazioni di Fandom, velate anche loro
      if (await p.getByRole("button", { name: /Apri in grande/ }).count()) throw new Error("le illustrazioni di Fandom non sono velate nella voce di Lexicanum");
      await p.getByText(/Un'illustrazione da Fandom velata/).click();
      await p.getByRole("button", { name: "Apri in grande: Loken e Torgaddon" }).waitFor({ timeout: 3000 });
      return { guasti: d.guasti };
    },
  },
  {
    // il giro di controllo alla misura del tablet: in verticale l'ultima
    // copertina di «Appena arrivati» finiva tagliata sul bordo senza un
    // segno che la fila continuasse, e la nuvola in alto era un glifo
    // muto accanto a «Impostazioni», che il suo nome lo dice
    nome: "sul tablet in verticale le file dell'Ingresso che scorrono sfumano dal bordo, e la nuvola dice il suo nome",
    async fai({ browser }) {
      const semina = () => {
        if (localStorage.getItem("bc_books")) return;
        const ora = Date.now();
        localStorage.setItem("bc_books", JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ id: `arr${i}`, title: `Arrivato ${i + 1}`, author: "Autore di prova", fileType: "epub", addedAt: ora - (i + 1) * 3600000 }))));
      };
      const fila = (p) =>
        p.evaluate(() => {
          const titolo = [...document.querySelectorAll("h2")].find((e) => e.textContent.trim() === "Appena arrivati");
          const f = titolo?.nextElementSibling;
          if (f && !f.hasAttribute("data-fila")) return { scorre: -1, maschera: "la fila non e' una Fila" };
          if (!f) return null;
          const m = f.style.webkitMaskImage || f.style.maskImage || "none";
          const trasparente = (x) => /^(transparent|rgba\(0, 0, 0, 0\))/.test(x.trim());
          const stops = m === "none" ? [] : m.replace(/^linear-gradient\(to right,\s*/, "").replace(/\)$/, "").split(/,\s*(?![^(]*\))/);
          return {
            scorre: f.scrollWidth - f.clientWidth,
            sinistra: stops.length > 0 && trasparente(stops[0]),
            destra: stops.length > 0 && trasparente(stops[stops.length - 1]),
            maschera: m,
          };
        });
      const nuvola = (p) =>
        p.evaluate(() => {
          const b = document.querySelector('button[aria-label="Sincronizzazione"]');
          if (!b) return null;
          const r = b.getBoundingClientRect();
          return { testo: b.innerText.trim(), dentro: r.left >= 0 && r.right <= innerWidth + 0.5, sborda: document.scrollingElement.scrollWidth - innerWidth };
        });

      // il tablet in verticale: la fila scorre e lo dice
      const d = await dispositivo(browser, { misura: TABLET, prima: `(${semina})()` });
      const { p } = d;
      await p.goto(URL_APP);
      const prima = await finche(() => fila(p), 15000, "sull'Ingresso non c'e' «Appena arrivati»");
      if (prima.scorre <= 0) throw new Error(`in verticale «Appena arrivati» non scorre (${prima.scorre}px in piu'): la scena non prova niente`);
      if (!prima.destra || prima.sinistra) throw new Error(`all'inizio la fila deve sfumare solo a destra: ${prima.maschera}`);
      await p.evaluate(() => {
        const f = [...document.querySelectorAll("[data-fila]")].find((x) => x.scrollWidth > x.clientWidth);
        f.scrollLeft = f.scrollWidth;
      });
      const fondo = await finche(async () => {
        const x = await fila(p);
        return x?.sinistra && x;
      }, 3000, "scorsa in fondo, la fila non sfuma a sinistra");
      if (fondo.destra) throw new Error(`in fondo la fila sfuma ancora a destra: ${fondo.maschera}`);
      const n = await nuvola(p);
      if (!n) throw new Error("la nuvola in alto non c'e'");
      if (n.testo !== "Sincronizza") throw new Error(`la nuvola non dice il suo nome: «${n.testo}»`);
      if (!n.dentro || n.sborda > 0) throw new Error(`col suo nome la nuvola esce dallo schermo (sborda di ${n.sborda}px)`);

      // sdraiato le file vanno a capo: niente da sfumare
      await p.setViewportSize({ width: 1503, height: 902 });
      await aspetta(600);
      const sdraiato = await fila(p);
      if (sdraiato.scorre > 0 || sdraiato.maschera !== "none") throw new Error(`sdraiato la fila non va a capo o sfuma per niente: ${sdraiato.scorre}px, ${sdraiato.maschera}`);
      const ns = await nuvola(p);
      if (ns.testo !== "Sincronizza" || !ns.dentro) throw new Error(`sdraiato la nuvola: «${ns.testo}», dentro ${ns.dentro}`);
      await d.ctx.close();

      // sul telefono, come «Impostazioni», il solo glifo, e niente sborda
      const tel = await dispositivo(browser, { misura: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, prima: `(${semina})()` });
      await tel.p.goto(URL_APP);
      const nt = await finche(() => nuvola(tel.p), 15000, "sul telefono la nuvola non c'e'");
      if (nt.testo) throw new Error(`a 360 la nuvola porta il nome: «${nt.testo}»`);
      if (!nt.dentro || nt.sborda > 0) throw new Error(`a 360 la nuvola esce dallo schermo (sborda di ${nt.sborda}px)`);
      return { guasti: [...d.guasti, ...tel.guasti], nota: `la fila scorre di ${prima.scorre}px: sfuma a destra, in fondo a sinistra; sdraiata va a capo; «Sincronizza» sul tablet, glifo a 360` };
    },
  },
  {
    // I SEGNI NON COPRONO IL DORSO DISEGNATO (il giro di controllo alla
    // misura del tablet: la sigla «CBZ» copriva il titolo, il pallino del
    // conto e la nuvola coprivano l'autore). Si misurano i rettangoli veri:
    // le righe di testo del titolo e dell'autore contro ogni segno sopra la
    // copertina, sullo scaffale e nelle raccolte.
    nome: "le copertine disegnate: sigla, conto e segni non coprono titolo e autore, alla misura del tablet",
    async fai({ browser }) {
      const libri = [
        ...[1, 2, 3].map((n) => ({ id: `hb${n}`, title: `Hellboy Vol. ${n}`, author: "Mike Mignola, John Byrne", saga: "Hellboy", sagaOrder: n, tipo: "fumetti", fileType: "cbz", addedAt: n })),
        ...[1, 2].map((n) => ({ id: `sm${n}`, title: `Sandman Vol. ${n}`, author: "Neil Gaiman", saga: "Sandman", sagaOrder: n, tipo: "fumetti", fileType: "cbz", addedAt: 10 + n })),
        { id: "gf", title: "Il guardiano del faro e la sua ultima notte", author: "Elena Marchi", saga: "", fileType: "epub", addedAt: 20 },
      ];
      // il guardiano in lettura: in alto a destra il suo 40%
      const d = await dispositivo(browser, { misura: TABLET, prima: `if (!localStorage.getItem("bc_books")) { localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))}); localStorage.setItem("bc_status_gf", "reading"); localStorage.setItem("bc_prog_gf", "0.4"); }` });
      const { p } = d;
      const tocchi = () =>
        p.evaluate(() => {
          const dentro = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
          const righe = (el) => {
            const r = document.createRange();
            r.selectNodeContents(el);
            return [...r.getClientRects()];
          };
          const out = [];
          let copertine = 0;
          // ogni copertina disegnata: le sue righe di testo, e i segni suoi e del suo contenitore
          for (const cop of document.querySelectorAll("div")) {
            if (cop.style.aspectRatio !== "2 / 3") continue;
            const testi = [...cop.querySelectorAll("div")].filter((x) => x.style.webkitLineClamp && x.textContent.trim());
            if (!testi.length) continue;
            copertine += 1;
            const segni = [...cop.querySelectorAll("div"), ...(cop.parentElement?.children || [])].filter((x) => x !== cop && getComputedStyle(x).position === "absolute" && x.textContent.trim() && !x.contains(testi[0]));
            for (const sg of segni) {
              const rs = sg.getBoundingClientRect();
              for (const t of testi) for (const rr of righe(t)) if (dentro(rs, rr)) out.push(`«${sg.textContent.trim()}» copre «${t.textContent.trim()}»`);
            }
          }
          return { out, copertine };
        });
      await p.goto(`${URL_APP}?apri=libreria`);
      await finche(() => p.locator("div").filter({ hasText: /^Il guardiano del faro/ }).count(), 15000, "la Libreria non si apre");
      await caratteriPronti(p);
      await aspetta(800);
      const scaffale = await tocchi();
      if (scaffale.copertine < 4) throw new Error(`sullo scaffale non si vedono le copertine disegnate: ${scaffale.copertine}`);
      if (scaffale.out.length) throw new Error(`sullo scaffale: ${scaffale.out.join("; ")}`);
      await p.getByRole("button", { name: "🗂 Raccolte" }).tap();
      await finche(() => p.getByRole("button", { name: /^Hellboy: 3 volumi/ }).count(), 10000, "le raccolte non si vedono");
      await aspetta(800);
      const raccolte = await tocchi();
      if (raccolte.out.length) throw new Error(`nelle raccolte: ${raccolte.out.join("; ")}`);
      return { guasti: d.guasti, nota: `${scaffale.copertine} copertine sullo scaffale, ${raccolte.copertine} nelle raccolte` };
    },
  },
  {
    // LA SALA (fase I). Due difetti trovati provando a mano: fermata per
    // aprire un libro, la sala restava convinta di avere il mouse e al
    // ritorno non offriva «Riprendi»; e dove il mouse non si blocca il
    // pannello d'ingresso non se ne andava mai. Il browser è suo: il 3D
    // senza scheda grafica vuole il disegno software dichiarato.
    nome: "la sala: si entra, si prende il libro dallo scaffale, si apre nel lettore e chiuso il libro si riprende; anche dove il mouse non si blocca",
    async fai() {
      const avvio = await lanciaBrowser(["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]);
      if (avvio.saltato) throw new Error(avvio.saltato);
      const guasti = [];
      try {
        for (const blocca of [true, false]) {
          const come = blocca ? "a mouse bloccato" : "senza blocco del mouse";
          const d = await dispositivo(avvio.browser, { misura: { viewport: { width: 900, height: 560 } }, prima: blocca ? null : "delete Element.prototype.requestPointerLock;" });
          const { p } = d;
          await importa(p, "La nebbia.epub", await epub(), "application/epub+zip");
          // si entra dalla Libreria e, la seconda volta, dalla porta
          // dell'Ingresso (chiesta dal lettore: «visita la biblioteca»)
          if (blocca) await p.getByRole("button", { name: /Entra nella sala/ }).click();
          else {
            await p.goto(URL_APP);
            await finche(() => p.getByRole("button", { name: /Visita la biblioteca/ }).count(), 10000, "nell'Ingresso la porta della sala non c'e'");
            const riga = await p.getByRole("button", { name: /Visita la biblioteca/ }).innerText();
            if (!riga.includes("Cammina fra gli scaffali: 1 libro")) throw new Error(`la porta della sala non conta i libri: ${riga}`);
            await p.getByRole("button", { name: /Visita la biblioteca/ }).click();
          }
          const sala = p.locator("canvas[aria-label='La sala della biblioteca']").locator("..");
          await finche(() => sala.getByRole("button", { name: "Entra", exact: true }).count(), 30000, `${come}: la sala non si apre`);
          // SI ENTRA NELLA ROTONDA (il lettore: «una grossa sala circolare
          // dove entrare… e poi 4 porte»): niente scaffali, e i libri stanno
          // nella sala dei Libri, che la mappa porta
          if (!/1 volume nella biblioteca/.test(await sala.innerText())) throw new Error(`${come}: la sala non comincia dalla rotonda: ${(await sala.innerText()).replace(/\s+/g, " ").slice(0, 200)}`);
          if (await sala.getByRole("button", { name: "Per autore", exact: true }).count()) throw new Error(`${come}: nella rotonda, senza scaffali, si sceglie come disporli`);
          await sala.getByRole("button", { name: /Vai nella sala dei Libri/ }).first().click();
          await finche(() => sala.getByRole("heading", { name: "La sala dei Libri" }).count(), 30000, `${come}: la mappa non porta nella sala dei Libri`);
          await finche(() => sala.getByRole("button", { name: /^(Entra|Riprendi)$/ }).count(), 30000, `${come}: la sala dei Libri non si apre`);
          // la seconda volta per autore (chiesto dal lettore: «scegli se vedere
          // gli scaffali per autore, saghe e libri singoli, o per genere»): la
          // sala si ricostruisce, e la scelta si ricorda
          const reparto = blocca ? /^Senza genere/ : /^Autori A/;
          if (!blocca) {
            await sala.getByRole("button", { name: "Per autore", exact: true }).click();
            await finche(() => sala.getByRole("button", { name: reparto }).count(), 30000, "scelto «Per autore», i reparti non sono per lettera").catch(async (e) => {
              throw new Error(`${e.message}: ${(await sala.innerText()).replace(/\s+/g, " ").slice(0, 300)}`);
            });
            if ((await p.evaluate(() => localStorage.getItem("bc_sala_vista"))) !== "autore") throw new Error("la disposizione scelta non si ricorda");
          }
          await sala.getByRole("button", { name: reparto }).click();
          await finche(async () => !(await sala.getByRole("button", { name: "Esci dalla sala" }).count()), 10000, `${come}: il pannello d'ingresso non se ne va`);
          const bloccato = await p.evaluate(() => !!document.pointerLockElement);
          if (bloccato !== blocca) throw new Error(`${come}: il mouse ${bloccato ? "si è bloccato" : "non si è bloccato"}`);
          if (!blocca) {
            // UNA SCHEDA CHE CAMBIA NON RICOSTRUISCE LA SALA (visto provando:
            // il riconoscimento delle saghe a riposo riportava all'ingresso):
            // un libro che entra a sala aperta si vedrà alla prossima entrata
            await p.evaluate(() => (document.querySelector("canvas[aria-label='La sala della biblioteca']").dataset.prima = "1"));
            await p.setInputFiles('input[accept^=".epub"]', { name: "Il secondo.epub", mimeType: "application/epub+zip", buffer: await epub({ titolo: "Il secondo" }) });
            await finche(async () => (await libriDi(p)).length === 2, 20000, "il secondo libro non entra");
            // la scheda nuova arriva ad App dopo il suo giro: si guarda per un po'
            await aspetta(3000);
            const stessa = await p.evaluate(() => document.querySelector("canvas[aria-label='La sala della biblioteca']")?.dataset.prima === "1");
            if (!stessa) throw new Error("un libro entrato a sala aperta ha ricostruito la sala, e si è tornati all'ingresso");
          }
          // l'unico libro è il primo in alto a sinistra dello scaffale che si
          // ha davanti, a 96 cm: 46 a sinistra e 11 sopra gli occhi. A mouse
          // bloccato si gira la testa, se no ci si porta il cursore.
          await p.evaluate(() => {
            const r = document.querySelector("canvas[aria-label='La sala della biblioteca']").getBoundingClientRect();
            const mezzaVista = Math.tan((31 * Math.PI) / 180);
            const x = -0.458 / 0.965 / (mezzaVista * (r.width / r.height));
            const y = 0.11 / 0.965 / mezzaVista;
            document.dispatchEvent(new MouseEvent("mousemove", { movementX: -201, movementY: -47, clientX: r.left + ((x + 1) / 2) * r.width, clientY: r.top + ((1 - y) / 2) * r.height }));
          });
          const prendi = async () => {
            await finche(() => sala.getByText("La nebbia", { exact: true }).count(), 15000, `${come}: il libro sullo scaffale non si punta`);
            await p.keyboard.press("e");
            await finche(() => sala.getByText(/rimetti a posto/i).count(), 10000, `${come}: il libro non viene in mano`);
          };
          await prendi();
          // in mano ci arriva volando: il tasto vale da quando è fermo
          await finche(async () => {
            if (await p.getByRole("button", { name: "Chiudi il libro" }).count()) return true;
            await p.keyboard.press("e");
            return false;
          }, 60000, `${come}: il libro preso non si apre nel lettore`);
          // si chiude da lettore, a pagina disegnata: chiuso mentre epub.js
          // impagina, epub.js lancia dalla sua coda (`_display`), e quello
          // non è della sala
          await finche(async () => {
            for (const f of p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
            return false;
          }, 20000, `${come}: il libro aperto dalla sala non mostra il testo`);
          await p.getByRole("button", { name: "Chiudi il libro" }).click();
          await finche(async () => !(await p.locator('[aria-label="Chiudi il libro"]').count()), 5000, `${come}: il libro non si chiude`);
          if (blocca) {
            await finche(() => sala.getByRole("button", { name: "Riprendi", exact: true }).count(), 8000, "chiuso il libro, la sala non offre di riprendere");
            await sala.getByRole("button", { name: "Riprendi", exact: true }).click();
          }
          // il libro è tornato al suo posto: si riprende, si gira (F: sul
          // retro la quarta di copertina) e si rimette
          await prendi();
          const girato = async () => (await sala.getByText(/rimettilo davanti/).count()) + (await sala.getByRole("button", { name: "↻ Davanti" }).count());
          // F scambia girato e davanti: si preme UNA volta, a libro fermo in
          // mano (i comandi compaiono solo allora). Premuta di continuo finché
          // la scritta non cambiava, in CI la seconda F arrivava prima che
          // React ridisegnasse la prima (un fotogramma della sala in disegno
          // software dura secondi) e rigirava il libro: avanti e indietro
          await finche(async () => (await sala.getByText(/giralo, sul retro/).count()) + (await sala.getByRole("button", { name: "↻ Gira" }).count()), 20000, `${come}: il libro preso non si ferma in mano`);
          await p.keyboard.press("f");
          await finche(girato, 20000, `${come}: F non gira il libro in mano`);
          await p.keyboard.press("f");
          await finche(async () => !(await girato()), 20000, `${come}: F non rimette il libro davanti`);
          await p.keyboard.press("q");
          await finche(async () => !(await sala.getByText(/rimetti a posto/i).count()), 10000, `${come}: il libro non torna sullo scaffale`);
          // LE FRECCE DI LATO GIRANO (il lettore: «trovo molta difficoltà a
          // muovermi»): girato, il libro non è più davanti
          await finche(() => sala.getByText("La nebbia", { exact: true }).count(), 8000, `${come}: rimesso a posto, il libro non si punta più`);
          await p.keyboard.down("ArrowRight");
          await aspetta(900);
          await p.keyboard.up("ArrowRight");
          await finche(async () => !(await sala.getByText("La nebbia", { exact: true }).count()), 5000, `${come}: con la freccia a destra non ci si gira`);
          // M: la mappa, da dove si è, e un tocco riporta davanti allo scaffale
          await p.keyboard.press("m");
          await finche(() => sala.getByText(/Dove vuoi andare/).count(), 8000, `${come}: M non apre la mappa`);
          if (await p.evaluate(() => !!document.pointerLockElement)) throw new Error(`${come}: con la mappa aperta il mouse resta bloccato`);
          await sala.getByRole("button", { name: reparto }).click();
          await finche(async () => !(await sala.getByText(/Dove vuoi andare/).count()), 8000, `${come}: scelto il reparto, la mappa non se ne va`);
          guasti.push(...d.guasti);
          await d.ctx.close();
        }
      } finally {
        await avvio.browser.close().catch(() => {});
      }
      return { guasti };
    },
  },
  {
    // LA SALA A DITO (il lettore: «su android si può fare la stessa cosa che
    // abbiamo su pc?», poi «vai con la levetta»), alla misura del suo tablet
    // e con le dita vere (eventi touch del protocollo di Chrome): la porta
    // dell'Ingresso c'e', la levetta porta dalla porta agli scaffali, il
    // trascinamento gira lo sguardo, e un tocco sul dorso prende il libro,
    // che si apre. Il
    // tocco porta le sue ore: a fotogrammi lenti (il disegno qui e'
    // software) il dito alzato arriva tardi, e senza le ore il tocco sembra
    // un dito tenuto.
    nome: "la sala a dito, alla misura del tablet: la levetta cammina, trascinare guarda, un tocco prende il libro e lo apre",
    async fai() {
      const avvio = await lanciaBrowser(["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]);
      if (avvio.saltato) throw new Error(avvio.saltato);
      try {
        const d = await dispositivo(avvio.browser, { misura: TABLET });
        const { p } = d;
        await importa(p, "La nebbia.epub", await epub(), "application/epub+zip");
        await p.goto(URL_APP);
        await finche(() => p.getByRole("button", { name: /Visita la biblioteca/ }).count(), 10000, "sul tablet l'Ingresso non offre la sala");
        await p.getByRole("button", { name: /Visita la biblioteca/ }).tap();
        const sala = p.locator("canvas[aria-label='La sala della biblioteca']").locator("..");
        await finche(() => sala.getByRole("button", { name: "Entra", exact: true }).count(), 60000, "a dito la sala non si apre");
        const pannello = (await sala.innerText()).replace(/\s+/g, " ");
        if (!/Levetta/.test(pannello) || /Maiusc/.test(pannello)) throw new Error(`a dito il pannello non dice i comandi a dito: ${pannello.slice(0, 300)}`);
        await sala.getByRole("button", { name: /Vai nella sala dei Libri/ }).first().tap();
        await finche(() => sala.getByRole("heading", { name: "La sala dei Libri" }).count(), 30000, "la mappa non porta nella sala dei Libri");
        await finche(() => sala.getByRole("button", { name: /^(Entra|Riprendi)$/ }).count(), 30000, "la sala dei Libri non si apre");
        await sala.getByRole("button", { name: /^(Entra|Riprendi)$/ }).first().tap();
        const cdp = await d.ctx.newCDPSession(p);
        const dita = (type, punti, timestamp) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: punti.map(([x, y], id) => ({ x, y, id })), ...(timestamp ? { timestamp } : {}) });
        await finche(() => p.getByRole("slider", { name: "Levetta: cammina" }).count(), 10000, "a dito la levetta che cammina non c'e'");
        // e quella che guarda, a destra (il lettore: «due levette»)
        const { due, innerW } = await p.evaluate(() => ({ innerW: innerWidth, due: [...document.querySelectorAll("[role=slider]")].filter((x) => /^Levetta/.test(x.getAttribute("aria-label"))).map((x) => [x.getAttribute("aria-label"), Math.round(x.getBoundingClientRect().left + x.getBoundingClientRect().width / 2)]) }));
        const guarda = due.find(([n]) => n === "Levetta: guarda");
        const cammina = due.find(([n]) => n === "Levetta: cammina");
        if (!guarda || !(guarda[1] > innerW / 2 && cammina[1] < innerW / 2)) throw new Error(`le levette non sono una per parte: ${JSON.stringify(due)}`);
        // si e' davanti alla porta, voltati verso la sala, lontani dagli
        // scaffali: la levetta spinta in su porta fino al primo, e il nome
        // del reparto compare (una sala sola, non quattro: costruirla alla
        // misura del tablet col disegno software costa)
        if (await sala.getByText(/^Senza genere/).count()) throw new Error("davanti alla porta si vede gia' il reparto: la levetta non si proverebbe");
        const lev = await p.getByRole("slider", { name: "Levetta: cammina" }).boundingBox();
        const cx = lev.x + lev.width / 2;
        const cy = lev.y + lev.height / 2;
        await dita("touchStart", [[cx, cy]]);
        await dita("touchMove", [[cx, cy - lev.height / 2]]);
        await finche(() => sala.getByText(/^Senza genere/).count(), 30000, "la levetta in su non porta agli scaffali").finally(() => dita("touchEnd", []));
        await sala.getByRole("button", { name: "Mappa" }).tap();
        await finche(() => sala.getByRole("button", { name: /^Senza genere/ }).count(), 10000, "la mappa della sala dei Libri non porta al libro");
        await sala.getByRole("button", { name: /^Senza genere/ }).tap();
        // l'unico libro e' il primo in alto a sinistra dello scaffale, a 96 cm:
        // 46 a sinistra e 11 sopra gli occhi (come nella scena col mouse). In
        // piedi lo schermo e' stretto e il libro sta fuori: ci si gira
        // trascinando il mondo verso destra, finche' non e' davanti
        const giro = Math.atan2(0.458, 0.965);
        const tira = Math.round(giro / (1.4 * 0.0022));
        // (in tre passi: a disegno software ogni evento aspetta un fotogramma)
        for (let k = 0; k <= 2; k++) await dita(k ? "touchMove" : "touchStart", [[300 + (tira * k) / 2, 1000]]);
        await dita("touchEnd", []);
        const dove = await p.evaluate((lontano) => {
          const r = document.querySelector("canvas[aria-label='La sala della biblioteca']").getBoundingClientRect();
          const y = 0.11 / lontano / Math.tan((31 * Math.PI) / 180);
          return [r.left + r.width / 2, r.top + ((1 - y) / 2) * r.height];
        }, Math.hypot(0.458, 0.965));
        // e «Apri e leggi» si tocca appena compare: compare a libro fermo in
        // mano (mentre volava un tocco andava perso)
        const apri = sala.getByRole("button", { name: "Apri e leggi" });
        await finche(
          async () => {
            const ora = Date.now() / 1000;
            await dita("touchStart", [dove], ora);
            await dita("touchEnd", [], ora + 0.08);
            for (let i = 0; i < 60; i++) {
              if (await apri.count()) return true;
              await aspetta(25);
            }
            return false;
          },
          40000,
          "a dito un tocco sul dorso non prende il libro"
        );
        await apri.tap();
        if (await p.getByRole("slider", { name: /Levetta/ }).count()) throw new Error("col libro in mano le levette restano sotto i suoi tasti");
        // sul tablet il lettore si apre a barre nascoste: si guarda il testo
        await finche(async () => {
          for (const f of p.frames()) if ((await f.evaluate(() => document.body?.innerText || "").catch(() => "")).includes(FRASE)) return true;
          return false;
        }, 60000, "a dito il libro preso non si apre nel lettore");
        await d.ctx.close();
        return { guasti: d.guasti };
      } finally {
        await avvio.browser.close().catch(() => {});
      }
    },
  },
  {
    // LA ROTONDA E LE QUATTRO STANZE (il lettore: «una grossa sala circolare
    // dove entrare con lo stile di adesso e poi 4 porte per warhammer, manga,
    // libri, fumetti»): ogni stanza ha i suoi libri, ci si va dalla mappa, e
    // la porta riporta a piedi nella rotonda. Prima la stanza di Warhammer
    // («una sua stanza che quando entri hai solo Warhammer»), poi quella dei
    // Manga, la sala dei Libri e la fumetteria, che senza fumetti lo dice
    nome: "la rotonda e le stanze: ognuna ha i suoi libri, ci si va dalla mappa e si torna a piedi dalla porta",
    async fai() {
      const avvio = await lanciaBrowser(["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]);
      if (avvio.saltato) throw new Error(avvio.saltato);
      try {
        const manga = JSON.stringify([{ id: "k1", title: "Kingdom, Vol. 1", author: "Yasuhisa Hara", saga: "Kingdom", sagaOrder: 1, fileType: "nessuno", fileTolto: true, tipo: "manga", addedAt: 1 }]);
        const d = await dispositivo(avvio.browser, {
          misura: { viewport: { width: 900, height: 560 } },
          prima: `delete Element.prototype.requestPointerLock; if (!localStorage.getItem("bc_books")) localStorage.setItem("bc_books", ${JSON.stringify(manga)});`,
        });
        const { p } = d;
        await importa(p, "La nebbia.epub", await epub(), "application/epub+zip");
        await importa(p, "Horus Rising.epub", await epub({ titolo: "Horus Rising", autore: "Dan Abnett" }), "application/epub+zip");
        await p.getByRole("button", { name: /Entra nella sala/ }).click();
        const sala = p.locator("canvas[aria-label='La sala della biblioteca']").locator("..");
        await finche(() => sala.getByRole("button", { name: "Entra", exact: true }).count(), 30000, "la sala non si apre");
        const testo = (await sala.innerText()).replace(/\s+/g, " ");
        if (!/3 volumi nella biblioteca/.test(testo)) throw new Error(`la rotonda non conta la biblioteca intera: ${testo.slice(0, 200)}`);
        if (!/a destra i Manga.*a sinistra Warhammer/.test(testo)) throw new Error("la rotonda non dice dove portano le porte");
        for (const vai of [/Vai nella sala dei Libri/, /Vai nella fumetteria/, /Vai nella stanza di Warhammer/, /Vai nella stanza dei Manga/]) if (!(await sala.getByRole("button", { name: vai }).count())) throw new Error(`la rotonda non porta dove dice: ${vai}`);
        // la fumetteria, senza fumetti: lo dice, senza zeri, e si torna nella rotonda
        await sala.getByRole("button", { name: /Vai nella fumetteria/ }).first().click();
        await finche(() => sala.getByRole("heading", { name: "La fumetteria" }).count(), 30000, "la mappa non porta nella fumetteria");
        await finche(() => sala.getByRole("button", { name: /^(Entra|Riprendi)$/ }).count(), 30000, "la fumetteria non si apre");
        const vuota = (await sala.innerText()).replace(/\s+/g, " ");
        if (!/Gli scaffali sono vuoti: i fumetti/.test(vuota) || /\b0 fumetti/.test(vuota)) throw new Error(`la fumetteria vuota non lo dice: ${vuota.slice(0, 200)}`);
        await sala.getByRole("button", { name: /Torna nella rotonda/ }).first().click();
        await finche(() => sala.getByRole("heading", { name: "La biblioteca" }).count(), 30000, "dalla fumetteria non si torna nella rotonda");
        await sala.getByRole("button", { name: /Vai nella stanza di Warhammer/ }).first().click();
        await finche(() => sala.getByRole("heading", { name: "La stanza di Warhammer" }).count(), 30000, "la mappa non porta nella stanza di Warhammer");
        await finche(async () => /1 libro di Warhammer/.test(await sala.innerText()), 10000, "la stanza non dice il suo libro");
        await sala.getByRole("button", { name: /^(Entra|Riprendi)$/ }).click();
        await finche(async () => !(await sala.getByRole("heading", { name: "La stanza di Warhammer" }).count()), 10000, "il pannello della stanza non se ne va");
        // si e' davanti alla porta, voltati verso la stanza: un passo indietro e si attraversa
        await p.keyboard.down("ArrowDown");
        await aspetta(1500);
        await p.keyboard.up("ArrowDown");
        await finche(() => sala.getByRole("button", { name: "Mappa" }).count(), 30000, "attraversata la porta, la sala non torna");
        await sala.getByRole("button", { name: "Mappa" }).click();
        await finche(() => sala.getByRole("button", { name: /Vai nella stanza di Warhammer/ }).count(), 10000, "a piedi dalla porta non si torna nella biblioteca");
        if (await sala.getByRole("heading", { name: "La stanza di Warhammer" }).count()) throw new Error("dopo la porta si è ancora nella stanza di Warhammer");
        // la stanza dei Manga, dalla mappa (gia' entrati: si e' subito dentro,
        // davanti alla porta); la sua mappa porta a Kingdom e alla biblioteca
        await sala.getByRole("button", { name: /Vai nella stanza dei Manga/ }).first().click();
        await finche(async () => (await sala.getByRole("button", { name: "Mappa" }).count()) && !(await sala.getByRole("button", { name: /Vai nella stanza dei Manga/ }).count()), 30000, "la mappa non porta nella stanza dei Manga");
        await sala.getByRole("button", { name: "Mappa" }).click();
        await finche(() => sala.getByRole("heading", { name: "La stanza dei Manga" }).count(), 10000, "la mappa non dice la stanza dei Manga");
        // la stanza va in ordine alfabetico: una serie corta da sola ha il suo nome
        if (!(await sala.getByRole("button", { name: /^Kingdom/ }).count())) throw new Error("la mappa della stanza dei Manga non porta a Kingdom");
        if (!(await sala.getByRole("button", { name: /Torna nella rotonda/ }).count())) throw new Error("dalla stanza dei Manga la mappa non riporta alla rotonda");
        await sala.getByRole("button", { name: "Resta dove sei" }).click();
        await finche(async () => !(await sala.getByRole("heading", { name: "La stanza dei Manga" }).count()), 10000, "il pannello della stanza dei Manga non se ne va");
        await p.keyboard.down("ArrowDown");
        await aspetta(1500);
        await p.keyboard.up("ArrowDown");
        await finche(() => sala.getByRole("button", { name: "Mappa" }).count(), 30000, "attraversata la porta dei Manga, la sala non torna");
        await sala.getByRole("button", { name: "Mappa" }).click();
        await finche(() => sala.getByRole("button", { name: /Vai nella stanza dei Manga/ }).count(), 10000, "a piedi dalla porta dei Manga non si torna nella biblioteca");
        // la sala dei Libri: il solo romanzo, senza il 40K e senza il manga
        await sala.getByRole("button", { name: /Vai nella sala dei Libri/ }).first().click();
        await finche(async () => (await sala.getByRole("button", { name: "Mappa" }).count()) && !(await sala.getByRole("button", { name: /Vai nella sala dei Libri/ }).count()), 30000, "la mappa non porta nella sala dei Libri");
        await sala.getByRole("button", { name: "Mappa" }).click();
        await finche(() => sala.getByRole("heading", { name: "La sala dei Libri" }).count(), 10000, "la mappa non dice la sala dei Libri");
        const reparti = await sala.getByRole("button", { name: /^Senza genere/ }).allInnerTexts();
        if (reparti.length !== 1 || !/\b1$/.test(reparti[0].replace(/\s+/g, " ").trim())) throw new Error(`nella sala dei Libri non c'è il solo romanzo: ${(await sala.innerText()).replace(/\s+/g, " ").slice(0, 200)}`);
        await d.ctx.close();
        return { guasti: d.guasti };
      } finally {
        await avvio.browser.close().catch(() => {});
      }
    },
  },
  {
    // COMPLETA LE SCHEDE (chiesto dal lettore: «puoi identificare tu
    // l'autore, il genere, la saga e distinguere tra serie e libri
    // singoli?»). Le risposte del finto Hardcover sono quelle vere del 28
    // novembre, ridotte. Il giro vive in App e si vede in fondo; le proposte
    // si spuntano in Manutenzione; quello che si lascia non si tocca.
    nome: "completa le schede: Hardcover propone autore, genere e saga, il lettore spunta, e solo quel che manca si scrive",
    async fai({ browser }) {
      const libri = [
        { id: "b1", title: "Berserk v01 (2019) (Digital) (aKraa)", author: "", genre: "", saga: "Berserk", sagaOrder: 1, fileType: "cbz", addedAt: 1 },
        { id: "b2", title: "Berserk v02", author: "", genre: "", saga: "Berserk", sagaOrder: 2, fileType: "cbz", addedAt: 2 },
        { id: "bs", title: "Blood Song", author: "Anthony Ryan", genre: "", saga: "", fileType: "epub", addedAt: 3 },
        { id: "du", title: "Dune", author: "Frank Herbert", genre: "Fantascienza", saga: "", fileType: "epub", addedAt: 4 },
        { id: "ro", title: "Il nome della rosa", author: "Umberto Eco", genre: "", saga: "", fileType: "epub", addedAt: 5 },
        // già completa: non si cerca. Di un altro autore, o l'app metterebbe
        // da sola Blood Song nella sua saga (la deduzione dai fratelli)
        { id: "tl", title: "Tower Lord", author: "Qualcun Altro", genre: "Fantasy · Epico", saga: "Altra saga", sagaOrder: 2, fileType: "epub", addedAt: 6 },
      ];
      const autore = (name, contribution = "Author") => ({ author: { name }, contribution });
      const RISPOSTE = {
        "Berserk 1": [{ title: "Berserk, Vol. 1", contributions: [autore("Kentaro Miura"), autore("Jason DeAngelis", "Translator")], author_names: ["Kentaro Miura", "Jason DeAngelis"], genres: ["Fantasy", "Manga", "Comics", "Horror"], featured_series: { series: { name: "Berserk", primary_books_count: 42 }, position: 1, collection: false }, users_count: 753 }],
        "Blood Song": [{ title: "Blood Song", contributions: [autore("Anthony Ryan")], author_names: ["Anthony Ryan"], genres: ["Fantasy", "Science Fiction", "Adventure"], featured_series: { series: { name: "Raven's Shadow", primary_books_count: 3 }, position: 1, collection: false }, users_count: 1325 }],
        Dune: [
          { title: "God Emperor of Dune", contributions: [autore("Frank Herbert")], author_names: ["Frank Herbert"], genres: ["Science Fiction"], featured_series: { series: { name: "Dune", primary_books_count: 6 }, position: 4, collection: false }, users_count: 2791 },
          { title: "Dune", contributions: [autore("Frank Herbert")], author_names: ["Frank Herbert"], genres: ["Science Fiction", "Space Opera"], featured_series: { series: { name: "Dune", primary_books_count: 6 }, position: 1, collection: false }, users_count: 9000 },
        ],
      };
      const cercate = [];
      const d = await dispositivo(browser, {
        misura: { viewport: { width: 1280, height: 860 } },
        prima: `localStorage.getItem("bc_books") || localStorage.setItem("bc_books", ${JSON.stringify(JSON.stringify(libri))});
          localStorage.setItem("bc_hardcover_key", "finta");`,
        hardcover: async ({ query, variables }) => {
          if (!/query_type: "Book", per_page: 10/.test(query)) return { data: { search: { results: { hits: [] } } } };
          cercate.push(variables.q);
          return { data: { search: { results: { hits: (RISPOSTE[variables.q] || []).map((document) => ({ document })) } } } };
        },
      });
      const { p } = d;
      const scheda = async (id) => (await libriDi(p)).find((b) => b.id === id);
      await p.goto(`${URL_APP}?apri=libreria`);
      await p.getByRole("button", { name: /Manutenzione/ }).first().click();
      await p.getByRole("button", { name: /^🪄 Completa le schede$/ }).click();
      await finche(() => p.getByRole("status").filter({ hasText: "🪄 Completo le schede" }).count(), 8000, "il giro non si vede in fondo");
      await finche(() => p.getByRole("button", { name: /🪄 Completa le schede · 3 da guardare/ }).count(), 30000, `alla fine del giro il tasto non dice le tre proposte (cercate: ${cercate.join(" | ")})`);
      if (cercate.filter((q) => /^Berserk/.test(q)).length !== 1) throw new Error(`i due Berserk andavano cercati una volta sola: ${cercate.join(" | ")}`);
      if (!cercate.includes("Il nome della rosa Umberto Eco")) throw new Error("un libro non trovato col titolo non si è riprovato col nome");
      if (cercate.some((q) => /Tower Lord/.test(q))) throw new Error("si è cercata una scheda già completa");

      await p.getByRole("button", { name: /🪄 Completa le schede · 3 da guardare/ }).click();
      const pannello = p.getByRole("heading", { name: "🪄 Completa le schede" }).locator("..");
      await finche(() => pannello.getByText("Kentaro Miura · Fantasy").count(), 5000, "il pannello non propone l'autore di Berserk");
      await finche(() => pannello.getByText("Fantasy · Raven's Shadow n. 1").count(), 5000, "il pannello non propone la saga di Blood Song").catch(async (e) => {
        throw new Error(`${e.message}: ${(await pannello.innerText()).replace(/\s+/g, " ").slice(0, 600)}`);
      });
      // e il genere scritto senza sottogenere si completa nella sua famiglia
      await finche(() => pannello.getByText("Fantascienza · Space opera · Dune n. 1", { exact: true }).count(), 5000, "Dune non è proposto come primo della sua serie, col sottogenere");
      // Dune si lascia stare
      await pannello.getByRole("button", { name: /^☑\s*Dune/ }).click();
      await pannello.getByRole("button", { name: /^Completa/ }).click();
      await finche(async () => (await scheda("b2"))?.author === "Kentaro Miura", 5000, "l'autore non è arrivato a tutti i volumi di Berserk");
      const ber = await scheda("b1");
      const bs = await scheda("bs");
      const du = await scheda("du");
      const ro = await scheda("ro");
      if (ber.genre !== "Fantasy" || ber.saga !== "Berserk") throw new Error(`Berserk: ${JSON.stringify(ber)}`);
      if (bs.author !== "Anthony Ryan" || bs.genre !== "Fantasy" || bs.saga !== "Raven's Shadow" || bs.sagaOrder !== 1) throw new Error(`Blood Song: ${JSON.stringify(bs)}`);
      if (du.saga) throw new Error("Dune era senza spunta e ha preso la saga");
      if (ro.author !== "Umberto Eco" || ro.genre) throw new Error(`Il nome della rosa, non trovato, è cambiato: ${JSON.stringify(ro)}`);
      if (!(await p.evaluate((id) => localStorage.getItem(`bc_sch_${id}`), "bs"))) throw new Error("una scheda completata non è timbrata: non viaggerebbe");

      // il tasto ripulito, e un secondo giro che non ricerca niente e lo dice
      await finche(() => p.getByRole("button", { name: /^🪄 Completa le schede$/ }).count(), 5000, "dopo aver completato il tasto dice ancora delle proposte");
      const prima = cercate.length;
      await p.getByRole("button", { name: /^🪄 Completa le schede$/ }).click();
      await finche(() => testoAvviso(p, /Niente di nuovo da cercare/), 8000, "il secondo giro non dice che non c'è niente di nuovo");
      if (cercate.length !== prima) throw new Error("il secondo giro ha richiesto Hardcover per schede già cercate");
      return { guasti: d.guasti, nota: `${prima} domande` };
    },
  },
];

// OGNI ATTESA HA UN TETTO, anche quelle delle prove: una scena che non
// finisce, o un server che non si chiude perche' il browser tiene ancora
// una connessione aperta, teneva la CI appesa per ore senza dire dove
// (successo sulla PR della conversione dei CBR: `npm run e2e` fermo da
// venti minuti, e il log arriva solo a corsa finita).
const TETTO_SCENA = 180_000;
const TETTO_CHIUSURA = 10_000;
// Con 111 scene il disegno software delle sale in CI può superare i 15 minuti complessivi.
// Resta invariato il limite per ciascuna scena.
const TETTO_TUTTO = 17 * 60_000;
const entro = (p, ms, perche) => {
  let t;
  return Promise.race([p, new Promise((_, ko) => (t = setTimeout(() => ko(new Error(`${perche} (dopo ${ms / 1000} s)`)), ms)))]).finally(() => clearTimeout(t));
};

async function principale() {
  setTimeout(() => {
    console.log(`✗ le prove non finiscono in ${TETTO_TUTTO / 60_000} minuti`);
    process.exit(1);
  }, TETTO_TUTTO).unref();
  const avvio = await lanciaBrowser();
  if (avvio.saltato) {
    console.log(`⚠ prove sull'app SALTATE — ${avvio.saltato}`);
    process.exit(process.env.CI ? 1 : 0);
  }
  const { browser } = avvio;
  process.env.VITE_SUPABASE_URL = `http://localhost:${PORTA_DB}`;
  process.env.VITE_SUPABASE_ANON_KEY = "finta";
  console.log("costruisco l'app per le prove…");
  await build({ logLevel: "warn", build: { outDir: "dist-e2e", emptyOutDir: true } });
  const server = await preview({ logLevel: "warn", preview: { port: PORTA_APP, strictPort: true }, build: { outDir: "dist-e2e" } });

  let cadute = 0;
  // `SCENA=parola npm run e2e` fa girare solo le scene che la contengono
  for (const scena of SCENE.filter((x) => !process.env.SCENA || x.nome.includes(process.env.SCENA))) {
    // ogni scena col suo cloud vuoto: una non eredita i libri dell'altra
    const db = await avviaSupabase(PORTA_DB);
    const t0 = Date.now();
    try {
      const { guasti = [], nota = "" } = await entro(scena.fai({ browser, db }), TETTO_SCENA, "la scena non finisce");
      if (guasti.length) throw new Error(`guasti nella pagina: ${guasti.join(" | ")}`);
      console.log(`✓ ${scena.nome} (${((Date.now() - t0) / 1000).toFixed(1)} s)${nota ? ` — ${nota}` : ""}`);
    } catch (e) {
      cadute += 1;
      console.log(`✗ ${scena.nome} — ${e.message.split("\n")[0]}`);
    } finally {
      // prima i browser, che tengono aperte le connessioni; poi il server
      for (const c of browser.contexts()) await entro(c.close(), TETTO_CHIUSURA, "un browser non si chiude").catch((e) => console.log(`  ${e.message}`));
      await entro(db.chiudi(), TETTO_CHIUSURA, "il Supabase finto non si chiude").catch((e) => console.log(`  ${e.message}`));
    }
  }
  await entro(browser.close(), TETTO_CHIUSURA, "il browser non si chiude").catch((e) => console.log(e.message));
  server.httpServer.closeAllConnections?.();
  await entro(new Promise((ok) => server.httpServer.close(ok)), TETTO_CHIUSURA, "il server dell'app non si chiude").catch((e) => console.log(e.message));
  console.log(cadute ? `\n${cadute} ${cadute === 1 ? "scena caduta" : "scene cadute"}` : `\n${SCENE.length} scene, tutte in piedi`);
  process.exit(cadute ? 1 : 0);
}

await principale();
