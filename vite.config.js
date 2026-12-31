import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { senzaUnload } from "./scripts/senzaUnload.mjs";
import { pluginKindle } from "./scripts/pluginKindle.mjs";
import { tipiDelNas } from "./scripts/tipiDelNas.mjs";

export default defineConfig({
  resolve: {
    alias: {
      // `@xmldom/xmldom` è il ripiego di epub.js per Node e per Internet
      // Explorer, e in un browser di oggi non viene chiamato mai — il
      // perché, misurato, sta scritto in `src/lib/xmldomFinto.js`. Senza
      // questo alias sarebbero 60 kB di codice morto spediti a ogni
      // lettore, per giunta con due avvisi ALTI di `npm audit` addosso.
      "@xmldom/xmldom": fileURLToPath(new URL("./src/lib/xmldomFinto.js", import.meta.url)),
    },
  },
  // il timbro di versione visibile in app: senza, e' impossibile sapere
  // quale build gira davvero sul tablet (il service worker in modalita'
  // prompt puo' restare indietro di parecchi rilasci). Il timbro porta la
  // VERSIONE di `package.json` e la data della build.
  define: {
    __BC_VERSIONE__: JSON.stringify(
      `${JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version} · ${new Date().toLocaleString("it-IT", {
        timeZone: "Europe/Rome",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })}`
    ),
  },
  build: {
    rollupOptions: {
      output: {
        // Il timbro della build cambia a ogni rilascio. Il runtime React
        // resta nella cache offline anche quando cambia il codice dell'app.
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react-runtime";
        },
        // il motore dei PDF esce come «.mjs», che nginx del NAS non conosce
        // (`scripts/tipiDelNas.mjs`): come «.js» parte, e l'indirizzo nuovo
        // toglie dalla cache del service worker la copia col tipo sbagliato
        assetFileNames: (a) =>
          /\.mjs$/i.test(a.names?.[0] || a.name || "") ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]",
      },
    },
  },
  plugins: [
    react(),
    senzaUnload(),
    pluginKindle(),
    tipiDelNas(),
    VitePWA({
      registerType: "prompt",
      manifest: false,
      includeAssets: ["icon.svg", "manifest.json", "icons/*.png"],
      workbox: {
        // IL DIZIONARIO OFFLINE NON STA QUI DENTRO, ed e' voluto: il lettore
        // lo scarica quando lo chiede lui (Impostazioni › Il dizionario), e
        // nemmeno nella build c'e' piu': scende da GitHub
        // (`lib/fonteDizionari.js`), cosi' ogni deployment non porta 32 MB.
        // il wasm e' quello di unrar, 200 KB: precacharlo vuol dire aprire un CBR anche senza rete
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,wasm,woff2}", "sala/*.jpg", "carta-fruscio.mp3", "carta-v7.mp3"],
        // config.js lo riscrive il NAS all'avvio: dalla precache uscirebbe
        // quello vuoto della build, e l'app sul NAS non vedrebbe il suo Supabase
        globIgnores: ["config.js"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        skipWaiting: false,
        clientsClaim: false,
        navigateFallback: "index.html",
        // LE PAGINE FUORI DALL'APP NON PASSANO DAL RIPIEGO: la privacy, che
        // e' una pagina a se', e, con l'app ospitata sul NAS, `/libri/`: le
        // cartelle dei libri (deploy/nas)
        navigateFallbackDenylist: [/^\/carta(?:-v2|-v3|-v4|-v5|-v6)?\.html$/, /^\/privacy/, /^\/libri\//],
        runtimeCaching: [
          {
            // la rete prima (cambia col posto), la copia di prima senza rete
            urlPattern: ({ url }) => url.pathname === "/config.js",
            handler: "NetworkFirst",
            options: { cacheName: "config", networkTimeoutSeconds: 3 },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-css" },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-files",
              // quattro famiglie coi loro pesi e i sottoinsiemi di carattere
              // (latino, latino esteso) sono una trentina di file: con 20 la
              // cache buttava via un peso del carattere scelto, e senza rete il
              // corsivo tornava Georgia a meta' pagina
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
