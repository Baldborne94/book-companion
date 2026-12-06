// IL PLUGIN PER KOREADER DA SCARICARE (`kindle/bookcompanion.koplugin`, la
// sezione «Il Kindle» delle Impostazioni): uno zip con la cartella del plugin,
// fatto da ogni build di Vite (anche quella delle prove e2e, che non passa da
// `npm run build`) in `kindle/bookcompanion.koplugin.zip`, e servito anche da
// `npm run dev`: quel che si scarica e' sempre il plugin del codice. Le date
// sono fisse: la stessa cartella fa lo stesso zip.
import { readdirSync, readFileSync } from "node:fs";
import JSZip from "jszip";

const qui = new URL("../", import.meta.url);
const NOME = "bookcompanion.koplugin";
const DATA = new Date(Date.UTC(2026, 0, 1));
export const PERCORSO = `kindle/${NOME}.zip`;

export async function zipDelPlugin() {
  const zip = new JSZip();
  zip.file(`${NOME}/`, null, { dir: true, date: DATA });
  for (const f of readdirSync(new URL(`kindle/${NOME}/`, qui)).sort()) {
    zip.file(`${NOME}/${f}`, readFileSync(new URL(`kindle/${NOME}/${f}`, qui)), { date: DATA, createFolders: false });
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", platform: "UNIX" });
}

export function pluginKindle() {
  return {
    name: "plugin-kindle",
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: PERCORSO, source: await zipDelPlugin() });
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, avanti) => {
        if (!req.url?.split("?")[0].endsWith(`/${PERCORSO}`)) return avanti();
        res.setHeader("Content-Type", "application/zip");
        res.end(await zipDelPlugin());
      });
    },
  };
}
