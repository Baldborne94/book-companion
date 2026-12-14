// UN NAS FINTO, COME IL NGINX DI `docs/NAS.md`: le cartelle in JSON
// (`autoindex_format json`), i file interi o a pezzi (Range), e le
// intestazioni che lasciano entrare l'app da un'altra origine (CORS, e la
// rete privata nella risposta alla domanda preliminare).
import http from "node:http";

// `file`: { "book-companion/Libri/La nebbia.epub": Buffer }
// `sola`: un NAS di prima, che non lascia scrivere (405)
// `nas.lento`: i millisecondi che ogni elenco di cartella aspetta (un NAS
// occupato, che tiene lungo il giro che lo guarda)
// `nas.goccia`: { byte, ms }, un file intero mandato a pezzi lenti
export function avviaNas(porta, { file = {}, radice = "/libri/", sola = false } = {}) {
  const viste = [];
  const stato = { lento: 0, goccia: null };
  const cors = (req) => ({
    "access-control-allow-origin": req.headers.origin || "*",
    "access-control-allow-headers": "Range, Accept, Destination, Overwrite",
    "access-control-allow-methods": "GET, HEAD, MOVE, PUT",
    "access-control-expose-headers": "Content-Length, Content-Range, Accept-Ranges",
    "access-control-allow-private-network": "true",
    vary: "Origin",
  });
  const server = http.createServer((req, res) => {
    viste.push(`${req.method} ${req.url}`);
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors(req));
      return res.end();
    }
    const url = new URL(req.url, "http://nas");
    if (!url.pathname.startsWith(radice)) {
      res.writeHead(404, cors(req));
      return res.end();
    }
    const via = decodeURIComponent(url.pathname.slice(radice.length));
    // LA SCRITTURA, come il WebDAV di nginx: MOVE con la destinazione come
    // percorso e «Overwrite: F» (412 se c'e' gia'), PUT; le cartelle nascono da sole
    if (req.method === "MOVE") {
      if (sola) return res.writeHead(405, cors(req)).end();
      const a = decodeURIComponent(String(req.headers.destination || "").slice(radice.length));
      if (!(via in file)) return res.writeHead(404, cors(req)).end();
      if (a in file && req.headers.overwrite === "F") return res.writeHead(412, cors(req)).end();
      file[a] = file[via];
      delete file[via];
      return res.writeHead(201, cors(req)).end();
    }
    if (req.method === "PUT") {
      if (sola) return res.writeHead(405, cors(req)).end();
      const pezzi = [];
      req.on("data", (c) => pezzi.push(c));
      req.on("end", () => {
        file[via] = Buffer.concat(pezzi);
        res.writeHead(201, cors(req)).end();
      });
      return;
    }
    if (via === "" || via.endsWith("/")) {
      const dentro = new Map();
      for (const [p, b] of Object.entries(file)) {
        if (!p.startsWith(via)) continue;
        const resto = p.slice(via.length).split("/");
        if (resto.length > 1) dentro.set(resto[0], { name: resto[0], type: "directory", mtime: "Wed, 12 Nov 2026 08:00:00 GMT" });
        else dentro.set(resto[0], { name: resto[0], type: "file", mtime: "Wed, 12 Nov 2026 08:00:00 GMT", size: b.length });
      }
      if (!dentro.size && via) {
        res.writeHead(404, cors(req));
        return res.end();
      }
      const elenco = JSON.stringify([...dentro.values()]);
      return setTimeout(() => {
        res.writeHead(200, { ...cors(req), "content-type": "application/json" });
        res.end(elenco);
      }, stato.lento);
    }
    const b = file[via];
    if (!b) {
      res.writeHead(404, cors(req));
      return res.end();
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    if (range) {
      const da = Number(range[1]);
      const a = range[2] ? Math.min(Number(range[2]), b.length - 1) : b.length - 1;
      res.writeHead(206, { ...cors(req), "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-range": `bytes ${da}-${a}/${b.length}`, "content-length": a - da + 1 });
      return res.end(b.subarray(da, a + 1));
    }
    res.writeHead(200, { ...cors(req), "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-length": b.length });
    if (!stato.goccia) return res.end(b);
    // un NAS lontano (fuori casa, dietro Tailscale): il file intero arriva a gocce
    const { byte, ms } = stato.goccia;
    let da = 0;
    const manda = () => {
      if (res.destroyed) return;
      res.write(b.subarray(da, da + byte));
      da += byte;
      if (da >= b.length) res.end();
      else setTimeout(manda, ms);
    };
    manda();
  });
  return new Promise((ok) =>
    server.listen(porta, () =>
      ok({
        viste,
        set lento(ms) {
          stato.lento = ms;
        },
        set goccia(g) {
          stato.goccia = g;
        },
        chiudi: () => new Promise((fatto) => (server.closeAllConnections?.(), server.close(fatto))),
      })
    )
  );
}
