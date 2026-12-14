// UN LIBRO GROSSO CHE SCENDE DAL NAS (`prendiDalNas`), dopo «Come mai non mi
// apre il fumetto?»: l'omnibus da un NAS lontano scendeva per minuti senza
// dire niente. Si legge a pezzi col suo conto, un NAS che smette di mandare
// ha un tetto, e il lettore lo puo' fermare.
import { prendiDalNas, fraseNas, GuastoNas } from "../src/lib/nas.js";

const BASE = "https://nas.tail1234.ts.net/libri/";
const voce = { pezzi: ["book-companion", "Fumetti", "Hellboy", "Seed of Destruction.cbz"], byte: 30 };

// una risposta che manda i suoi pezzi quando glieli chiedi; `ferma` dopo
// quanti pezzi non manda piu' niente (un NAS che tace)
function risposta(pezzi, { ferma = Infinity, peso = null } = {}) {
  let i = 0;
  const body = new ReadableStream({
    pull(c) {
      if (i >= ferma) return new Promise(() => {});
      if (i >= pezzi.length) return c.close();
      c.enqueue(new Uint8Array(pezzi[i++]));
    },
  });
  return { ok: true, status: 200, body, headers: new Headers(peso ? { "content-length": String(peso) } : {}), blob: async () => { throw new Error("letto in un colpo solo"); } };
}

export default async (t) => {
  const conti = [];
  const f = await prendiDalNas(BASE, voce, { chiedi: async () => risposta([10, 10, 10]), onByte: (r, tot) => conti.push(`${r}/${tot}`) });
  t.eq("il file scende a pezzi col suo nome, il tipo e il peso", `${f.name} ${f.type} ${f.size}`, "Seed of Destruction.cbz application/vnd.comicbook+zip 30");
  t.eq("…e dice a che punto e', sul peso del controllo", conti.join(" "), "0/30 10/30 20/30 30/30");

  const senzaPeso = [];
  await prendiDalNas(BASE, { pezzi: voce.pezzi }, { chiedi: async () => risposta([5, 5], { peso: 10 }), onByte: (r, tot) => senzaPeso.push(`${r}/${tot}`) });
  t.eq("senza il peso del controllo vale quello della risposta", senzaPeso.at(-1), "10/10");

  const tagliato = await prendiDalNas(BASE, voce, { chiedi: async () => risposta([10, 10]) }).then(() => "sceso", (e) => e.motivo);
  t.eq("un file arrivato a meta' non entra", tagliato, "tagliato");

  // un NAS che smette di mandare: il tetto, non l'attesa per sempre
  let attesa;
  const fermo = await Promise.race([
    prendiDalNas(BASE, voce, { chiedi: async () => risposta([10, 10, 10], { ferma: 1 }), fermoDopo: 30 }).then(() => "sceso", (e) => e.motivo),
    new Promise((fatto) => (attesa = setTimeout(() => fatto("ancora in attesa"), 2000))),
  ]);
  clearTimeout(attesa);
  t.eq("un NAS che tace ha un tetto", fermo, "fermo");
  t.c("…e la frase dice di riprovare", /smesso di mandare/.test(fraseNas("fermo")));

  // il lettore lo ferma, anche a meta'
  const ctl = new AbortController();
  const fermato = await prendiDalNas(BASE, voce, {
    chiedi: async () => risposta([10, 10, 10], { ferma: 1 }),
    segnale: ctl.signal,
    onByte: (r) => r === 10 && setTimeout(() => ctl.abort(), 5),
    fermoDopo: 5000,
  }).then(() => "sceso", (e) => e.motivo);
  t.eq("il lettore lo ferma a meta'", fermato, "fermato");
  const prima = new AbortController();
  prima.abort();
  const subito = await prendiDalNas(BASE, voce, { chiedi: async (_, o) => { if (o?.signal?.aborted) throw new DOMException("aborted", "AbortError"); return risposta([30]); }, segnale: prima.signal }).then(() => "sceso", (e) => e.motivo);
  t.eq("…e prima che la risposta arrivi", subito, "fermato");
  t.c("fermato non e' un guasto della rete", fraseNas(new GuastoNas("fermato")) !== fraseNas("rete"));
};
