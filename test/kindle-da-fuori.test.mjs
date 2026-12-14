// IL KINDLE ANCHE FUORI CASA (`kindleDaFuori` in `src/lib/kosync.js`,
// `deploy/nas/serve.json`): l'app servita dal NAS dice al lettore l'indirizzo
// Tailscale della porta del Kindle, e il NAS quella porta la pubblica davvero
// nella rete Tailscale, verso il server della 8099 di `nginx.conf`.
import { readFileSync } from "node:fs";
import { kindleDaFuori } from "../src/lib/kosync.js";

const serve = JSON.parse(readFileSync(new URL("../deploy/nas/serve.json", import.meta.url), "utf8"));
const nginx = readFileSync(new URL("../deploy/nas/nginx.conf", import.meta.url), "utf8");

export default async (t) => {
  t.eq("dall'app sul NAS: il suo nome .ts.net con la porta del Kindle", kindleDaFuori("https://book-companion.tail1234.ts.net"), "http://book-companion.tail1234.ts.net:8099");
  t.eq("il nome come lo scrive l'indirizzo, minuscolo", kindleDaFuori("https://Book-Companion.Tail1234.TS.net"), "http://book-companion.tail1234.ts.net:8099");
  t.eq("da un altro indirizzo niente: non c'e' un Tailscale da dire", kindleDaFuori("http://192.168.1.20:8080"), null);
  t.eq("un nome che finisce come .ts.net ma non lo e'", kindleDaFuori("https://book-companion.ts.network"), null);
  t.eq("senza indirizzo niente", kindleDaFuori(undefined), null);

  const porta = Number(new URL(kindleDaFuori("https://nas.tail1.ts.net")).port);
  t.c("Tailscale pubblica in chiaro la porta che l'app dice", serve.TCP?.[String(porta)]?.HTTP === true);
  const proxy = serve.Web?.[`\${TS_CERT_DOMAIN}:${porta}`]?.Handlers?.["/"]?.Proxy;
  t.c("e la manda al server del Kindle di nginx.conf, non all'app", typeof proxy === "string" && new RegExp(`^\\s*listen ${new URL(proxy).port};`, "m").test(nginx) && new URL(proxy).port !== "8080");
  t.c("l'app resta in HTTPS sulla 443", serve.TCP?.["443"]?.HTTPS === true && serve.Web?.["${TS_CERT_DOMAIN}:443"]?.Handlers?.["/"]?.Proxy === "http://127.0.0.1:8080");
};
