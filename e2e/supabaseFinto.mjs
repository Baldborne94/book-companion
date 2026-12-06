// UN SUPABASE FINTO, CON MEMORIA: la tabella `books`, le preferenze e il
// secchio delle copertine, quel tanto che serve a far parlare due
// dispositivi fra loro come fa il servizio vero. La sessione si finge dal
// lato del browser (`sessioneFinta`): questo server non controlla chi entra.
import http from "node:http";

// COME IL SERVIZIO VERO, UNA RICHIESTA DA' AL PIU' MILLE RIGHE (il «Max rows»
// di PostgREST, mille di partenza in ogni progetto Supabase): chi ne vuole di
// piu' le chiede a pagine (`offset`, `limit`). Un finto che le dava tutte ha
// nascosto per mesi una biblioteca di 1070 libri che arrivava a meta'.
export const MAX_RIGHE = 1000;

// `latenza`: ms prima di ogni risposta, come una rete vera
export function avviaSupabase(porta = 4599, { latenza = 0 } = {}) {
  const books = new Map();
  let salite = 0;
  let attesa = latenza;
  // le richieste per tipo: «GET /rest/v1/books», «POST /storage/v1/object»…
  const viste = new Map();
  const oggetti = new Map();
  let prefs = null;
  // una tabella che risponde male, come PostgREST col database che riparte
  const guasti = new Map();
  // le altre tabelle che una scena riempie (il NAS del Kindle: `kosync_note`,
  // `kosync_parole`, `kosync_documenti`, `kosync_utenti`): si leggono con i
  // filtri che l'app usa (`in.(…)`, `eq.…`), le colonne scelte e le pagine
  const tabelle = new Map();
  // i link per email chiesti (dove riportano), e le password scritte
  const link = [];
  const password = [];
  const UTENTE = { id: "u1", aud: "authenticated", role: "authenticated", email: "prova@esempio.it", app_metadata: { provider: "email", providers: ["email"] } };
  const server = http.createServer((req, res) => {
    const pezzi = [];
    req.on("data", (c) => pezzi.push(c));
    req.on("end", async () => {
      if (attesa) await new Promise((r) => setTimeout(r, attesa));
      const tipo = `${req.method} ${req.url.split("?")[0].replace(/\/storage\/v1\/object\/(list\/)?.*/, "/storage/v1/object/$1…")}`;
      viste.set(tipo, (viste.get(tipo) || 0) + 1);
      const corpo = Buffer.concat(pezzi);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "*");
      res.setHeader("Access-Control-Allow-Methods", "*");
      res.setHeader("Access-Control-Expose-Headers", "*");
      if (req.method === "OPTIONS") return res.end();
      const u = new URL(req.url, "http://x");
      const json = (x, stato = 200) => {
        res.statusCode = stato;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(x));
      };
      if (u.pathname === "/auth/v1/otp" || u.pathname === "/auth/v1/recover") {
        link.push(u.searchParams.get("redirect_to") || JSON.parse(corpo.toString() || "{}").redirect_to || "");
        return json({});
      }
      if (u.pathname === "/auth/v1/user" && req.method === "PUT") password.push(JSON.parse(corpo.toString() || "{}").password);
      if (u.pathname === "/auth/v1/user") return json(UTENTE);
      if (guasti.has(u.pathname)) return json(...guasti.get(u.pathname));
      if (u.pathname === "/rest/v1/books") {
        if (req.method === "GET") {
          const colonne = (u.searchParams.get("select") || "*").split(",");
          let righe = [...books.values()];
          const ids = u.searchParams.get("id");
          if (ids?.startsWith("in.(")) {
            const voluti = new Set(ids.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")));
            righe = righe.filter((r) => voluti.has(r.id));
          }
          // senza `order` Postgres non promette nessun ordine, e due pagine
          // possono accavallarsi: qui l'ordine cambia a ogni richiesta
          if (/^id\./.test(u.searchParams.get("order") || "")) righe.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
          else righe.sort(() => Math.random() - 0.5);
          const da = Number(u.searchParams.get("offset") || 0);
          const quante = Math.min(MAX_RIGHE, Number(u.searchParams.get("limit") || MAX_RIGHE));
          righe = righe.slice(da, da + quante);
          if (colonne[0] !== "*") righe = righe.map((r) => Object.fromEntries(colonne.map((k) => [k, r[k] ?? null])));
          return json(righe);
        }
        const arr = JSON.parse(corpo.toString() || "[]");
        for (const r of Array.isArray(arr) ? arr : [arr]) {
          books.set(r.id, { ...(books.get(r.id) || {}), ...r });
          salite += 1;
        }
        return json([], 201);
      }
      if (u.pathname === "/rest/v1/prefs") {
        if (req.method === "GET") return json(prefs ? [prefs] : []);
        const arr = JSON.parse(corpo.toString() || "[]");
        prefs = Array.isArray(arr) ? arr[0] : arr;
        return json([], 201);
      }
      const tab = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
      if (tab && tabelle.has(tab[1]) && req.method === "GET") {
        let righe = [...tabelle.get(tab[1])];
        for (const [k, v] of u.searchParams) {
          if (["select", "order", "offset", "limit"].includes(k)) continue;
          if (v.startsWith("in.(")) {
            const voluti = new Set(v.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")));
            righe = righe.filter((r) => voluti.has(String(r[k])));
          } else if (v.startsWith("eq.")) righe = righe.filter((r) => String(r[k]) === v.slice(3));
        }
        const da = Number(u.searchParams.get("offset") || 0);
        righe = righe.slice(da, da + Math.min(MAX_RIGHE, Number(u.searchParams.get("limit") || MAX_RIGHE)));
        const colonne = (u.searchParams.get("select") || "*").split(",");
        if (colonne[0] !== "*") righe = righe.map((r) => Object.fromEntries(colonne.map((k) => [k, r[k] ?? null])));
        if (/vnd\.pgrst\.object/.test(String(req.headers.accept || ""))) return righe.length ? json(righe[0]) : json({ code: "PGRST116", message: "0 rows" }, 406);
        return json(righe);
      }
      // il secchio: elenco, caricamento, scaricamento, rimozione
      const lista = /^\/storage\/v1\/object\/list\/([^/]+)$/.exec(u.pathname);
      if (lista) {
        // come il servizio vero, a pagine: `limit` e `offset` (senza, l'app
        // che chiede a pagine di cento non vede mai una pagina corta e
        // chiede per sempre)
        const { prefix = "", limit = 100, offset = 0 } = JSON.parse(corpo.toString() || "{}");
        // e come lui una cartella sola: quel che sta in una sottocartella si
        // vede come la cartella, senza metadati (`stanze/` dentro quella del lettore)
        const base = `${lista[1]}/${prefix ? `${prefix}/` : ""}`;
        const voci = new Map();
        for (const [k, v] of oggetti.entries()) {
          if (!k.startsWith(base)) continue;
          const resto = k.slice(base.length);
          const cartella = resto.includes("/") ? resto.split("/")[0] : null;
          if (cartella) voci.set(cartella, { name: cartella, id: null, metadata: null });
          else voci.set(resto, { name: resto, id: k, metadata: { size: v.length } });
        }
        const dentro = [...voci.values()].sort((a, b) => (a.name < b.name ? -1 : 1)).slice(offset, offset + limit);
        return json(dentro);
      }
      const ogg = /^\/storage\/v1\/object\/(?:public\/|authenticated\/)?(.+)$/.exec(u.pathname);
      if (ogg) {
        const chiave = decodeURIComponent(ogg[1]);
        if (req.method === "GET") {
          if (!oggetti.has(chiave)) return json({ statusCode: "404", error: "not_found", message: "Object not found" }, 400);
          res.setHeader("Content-Type", "application/octet-stream");
          return res.end(oggetti.get(chiave));
        }
        if (req.method === "DELETE") {
          const { prefixes = [] } = JSON.parse(corpo.toString() || "{}");
          const secchio = chiave.split("/")[0];
          for (const p of prefixes) oggetti.delete(`${secchio}/${p}`);
          return json([]);
        }
        // supabase-js manda un Blob come multipart (il campo `cacheControl` e
        // il file): il servizio vero si tiene solo il file, e cosi' il finto
        const tipo = String(req.headers["content-type"] || "");
        const confine = /multipart\/form-data;\s*boundary=(.+)$/.exec(tipo)?.[1];
        oggetti.set(chiave, confine ? fileDelMultipart(corpo, confine) : corpo);
        return json({ Key: chiave });
      }
      return json([]);
    });
  });
  return new Promise((ok) =>
    server.listen(porta, () =>
      ok({
        righe: () => [...books.values()],
        prefs: () => prefs,
        salite: () => salite,
        richieste: () => Object.fromEntries(viste),
        // una scena che vuole una rete lenta se la mette, e la toglie
        rallenta: (ms) => {
          attesa = ms;
        },
        guasta: (percorso, corpo, stato) => guasti.set(percorso, [corpo, stato]),
        // una tabella com'e' lassu' (tutte le righe, con `user_id`)
        tabella: (nome, righe) => tabelle.set(nome, righe),
        // le copertine lassu', come le manda un altro dispositivo
        metti: (chiave, byte) => oggetti.set(chiave, byte),
        oggetti: () => [...oggetti.keys()],
        link: () => [...link],
        password: () => [...password],
        chiudi: () =>
          new Promise((c) => {
            server.closeAllConnections?.();
            server.close(c);
          }),
      })
    )
  );
}

// la sessione come la lascia la libreria di Supabase: un gettone che scade
// domani, e un utente
export function sessioneFinta() {
  if (localStorage.getItem("sb-localhost-auth-token")) return;
  const ora = Math.floor(Date.now() / 1000);
  localStorage.setItem(
    "sb-localhost-auth-token",
    JSON.stringify({
      access_token: "a.b.c",
      refresh_token: "r",
      token_type: "bearer",
      expires_in: 86400,
      expires_at: ora + 86400,
      user: { id: "u1", aud: "authenticated", role: "authenticated", email: "prova@esempio.it" },
    })
  );
}

// il file di un corpo multipart: la parte con `filename`, senza le sue righe
// d'intestazione e senza l'a capo prima del confine dopo
function fileDelMultipart(corpo, confine) {
  const sep = Buffer.from(`--${confine}`);
  let da = corpo.indexOf(sep);
  while (da >= 0) {
    const dopo = corpo.indexOf(sep, da + sep.length);
    if (dopo < 0) break;
    const parte = corpo.subarray(da + sep.length + 2, dopo - 2);
    const fine = parte.indexOf("\r\n\r\n");
    if (fine >= 0 && /filename=/.test(parte.subarray(0, fine).toString())) return Buffer.from(parte.subarray(fine + 4));
    da = dopo;
  }
  return corpo;
}
