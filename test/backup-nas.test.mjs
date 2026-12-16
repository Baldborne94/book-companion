import { scriviBackup } from "../src/lib/backupNas.js";
import { preferenzeArchivio } from "../src/lib/readerSettings.js";
import { aggiornamentoKindle } from "../scripts/pluginKindle.mjs";
import { createHash } from "node:crypto";
import JSZip from "jszip";

export default async t => {
  const indice = { app: "book-companion", version: 5, soloSchede: true,
    books: [{ id: "libro", progress: 0.74, rating: 5, notes: "test" }],
    preferenze: preferenzeArchivio({ theme: "paper", token: "segreto", fontSize: 110 }) };
  let dati, rotto = false;
  const chiedi = async (url, opts) => {
    if (opts.method === "PUT") {
      dati = await opts.body.arrayBuffer();
      return new Response(null, { status: 201 });
    }
    const copia = dati.slice(0);
    if (rotto) new Uint8Array(copia)[4] ^= 1;
    return new Response(copia);
  };
  const copia = () => scriviBackup({ indice, nome: "prova.zip", base: "https://nas/libri/book-companion/", chiedi });
  t.eq("percorso separato dalle copie manuali", await copia(), "_Copie/automatiche/prova.zip");
  const zip = await JSZip.loadAsync(dati);
  const x = JSON.parse(await zip.file("biblioteca.json").async("text"));
  t.eq("progressi, note, valutazioni e preferenze", JSON.stringify(x), JSON.stringify(indice));
  t.c("solo impostazioni del lettore", !x.preferenze.token && x.preferenze.fontSize === 110);
  rotto = true;
  t.c("rileva alterazione anche a parità di peso", await copia().then(() => false, () => true));
  const pkg = aggiornamentoKindle();
  t.eq("digest del plugin", pkg.sha256, createHash("sha256").update(pkg.codice).digest("hex"));
  t.c("moduli inclusi nel file unico", !pkg.codice.includes('require("bookcompanion_') && pkg.codice.includes("/bookcompanion/ricevute"));
};
