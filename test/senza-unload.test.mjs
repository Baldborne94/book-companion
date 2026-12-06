// epub.js non si aggancia a `unload` (`scripts/senzaUnload.mjs`): la riga
// rossa della console a ogni libro aperto. La prova passa sui file veri di
// epub.js, cosi' un aggiornamento che cambia la forma si vede.
import { readFileSync } from "node:fs";
import { senzaUnload, MAI } from "../scripts/senzaUnload.mjs";

export default async function (t) {
  const p = senzaUnload();
  for (const f of ["managers/default/index.js", "managers/continuous/index.js"]) {
    const id = `/x/node_modules/epubjs/src/${f}`;
    const prima = readFileSync(new URL(`../node_modules/epubjs/src/${f}`, import.meta.url), "utf8");
    const dopo = p.transform(prima, id)?.code || prima;
    t.c(`${f}: c'era un ascoltatore su unload, e non c'e' piu'`, /addEventListener\("unload"/.test(prima) && !/addEventListener\(\s*["']unload["']/.test(dopo) && dopo.includes(`addEventListener("${MAI}"`));
    t.eq(`${f}: due volte di fila, uguale`, p.transform(dopo, id), null);
  }
  t.eq("fuori da epub.js non si tocca niente", p.transform('window.addEventListener("unload", f)', "/x/src/App.jsx"), null);
  t.c("la build usa il passo", /plugins: \[[^\]]*senzaUnload\(\)/s.test(readFileSync(new URL("../vite.config.js", import.meta.url), "utf8")));
}
