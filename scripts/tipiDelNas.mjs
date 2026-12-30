import { readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";

// IL NAS SERVE L'APP COL SUO NGINX, E NGINX CONOSCE SOLO I TIPI DEL SUO
// `mime.types`: un file con un'estensione che non c'e' parte come
// `application/octet-stream`, e Chrome non esegue un modulo con quel tipo.
// Cosi' il motore dei PDF (`pdf.worker.min.mjs`) non partiva mai sull'app del
// NAS: niente copertine dei PDF, niente volumi dai capitoli (il lettore con
// Kingdom). Su Vercel e con `vite preview` il tipo era giusto, e nessuno se ne
// accorgeva. Le estensioni qui sotto sono quelle che `mime.types` di nginx
// mappa; la build cade se ne esce un'altra.
const TIPI_DI_NGINX = new Set(["css", "html", "jpg", "js", "json", "mp3", "png", "svg", "txt", "wasm", "woff2", "zip"]);

function fileDi(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? fileDi(p) : [p];
  });
}

export function tipiDelNas() {
  let fuori = "dist";
  return {
    name: "tipi-del-nas",
    apply: "build",
    configResolved(c) {
      fuori = c.build.outDir;
    },
    closeBundle() {
      const ignoti = fileDi(fuori).filter((f) => !TIPI_DI_NGINX.has(extname(f).slice(1).toLowerCase()));
      if (ignoti.length) throw new Error(`nginx del NAS li servirebbe come application/octet-stream: ${ignoti.join(", ")}`);
    },
  };
}
