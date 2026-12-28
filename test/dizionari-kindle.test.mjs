// I DIZIONARI DEL 40K SUL KINDLE (`lib/dizionariKindle.js`): le voci di
// Lexicanum e di Fandom scaricate nell'app, coi veli come nell'app ma per
// quel che hai letto, scritte come StarDict.
import { gunzipSync } from "node:zlib";
import { giudiceDelKindle, htmlDellaVoce, inLinea, scriviDizionario, chiaveDelDizionario, manifesto, DIZIONARI, scriviIDizionari, pagineDelWiki, CHIAVE_FATTI } from "../src/lib/dizionariKindle.js";
import { LEXICANUM, FANDOM } from "../src/lib/lexicanum.js";

const dec = new TextDecoder();
const [LEX, FAN] = DIZIONARI;

// le voci di un dizionario lette dai file: nome -> definizione, altro nome -> nome
async function leggi(file, base) {
  const idx = new Uint8Array(await file[`${base}.idx`].arrayBuffer());
  const dict = gunzipSync(Buffer.from(await file[`${base}.dict.dz`].arrayBuffer()));
  const dv = new DataView(idx.buffer);
  const voci = [];
  for (let i = 0; i < idx.length; ) {
    const f = idx.indexOf(0, i);
    const posto = dv.getUint32(f + 1);
    voci.push([dec.decode(idx.subarray(i, f)), dec.decode(dict.subarray(posto, posto + dv.getUint32(f + 5)))]);
    i = f + 9;
  }
  const altri = {};
  if (file[`${base}.syn`]) {
    const syn = new Uint8Array(await file[`${base}.syn`].arrayBuffer());
    const ds = new DataView(syn.buffer);
    for (let i = 0; i < syn.length; ) {
      const f = syn.indexOf(0, i);
      altri[dec.decode(syn.subarray(i, f))] = voci[ds.getUint32(f + 1)][0];
      i = f + 5;
    }
  }
  return { voci: Object.fromEntries(voci), altri };
}

async function* aPagine(record, quanti = 2) {
  for (let i = 0; i < record.length; i += quanti) yield record.slice(i, i + quanti);
}

export default async (t) => {
  const libri = [
    { id: "hr", title: "Horus Rising", author: "Dan Abnett", saga: "Warhammer 40K" },
    { id: "fg", title: "The Horus Heresy 02 - False Gods", author: "Graham McNeill", saga: "Warhammer 40K" },
    { id: "xe", title: "Xenos", author: "Dan Abnett", saga: "Warhammer 40K" },
    { id: "cm", title: "The Colour of Magic", author: "Terry Pratchett", saga: "Discworld" },
  ];
  const stato = { hr: "read", fg: "reading", xe: "to-read", cm: "to-read" };
  const statusOf = (id) => stato[id];
  const giudice = giudiceDelKindle(libri, { statusOf });

  // CHI VELA
  t.eq("un libro del 40K letto si legge", giudice({ t: "Horus Rising" }), null);
  t.eq("uno in lettura no", giudice({ t: "False Gods" }), "da «The Horus Heresy 02 - False Gods», che non hai letto");
  t.eq("uno mai aperto no", giudice({ t: "Xenos" }), "da «Xenos», che non hai letto");
  t.eq("un volume di una guida del 40K che non hai si vela", giudice({ t: "The Solar War" }), "da «The Solar War», che non hai letto");
  t.eq("una fonte che non si riconosce si legge (un codex)", giudice({ t: "Codex: Space Marines" }), null);
  t.eq("un libro che non e' del 40K non vela", giudice({ t: "The Colour of Magic" }), null);
  t.eq("una fonte senza titolo si legge", giudice({}), null);
  t.eq("lo stesso volume detto come la guida", giudiceDelKindle([{ id: "a", title: "The Horus Heresy 02 - False Gods", author: "Graham McNeill" }], { statusOf: () => "read" })({ t: "False Gods" }), null);
  const tuttoLetto = giudiceDelKindle(libri, { statusOf: () => "read" });
  t.eq("finito, si legge", tuttoLetto({ t: "False Gods" }), null);
  t.eq("una raccolta della guida non e' un volume che non hai letto", giudice({ t: "Ravenor: The Omnibus" }), null);
  const finta = ({ title }) => (title === "Il mio titolo" || title === "Their Title" ? { titolo: "Their Title", sagaOrder: 3, saga: "Warhammer 40K" } : null);
  const tradotto = [{ id: "it", title: "Il mio titolo", saga: "Warhammer 40K" }];
  t.eq("il tuo volume col titolo tradotto, letto, si legge", giudiceDelKindle(tradotto, { statusOf: () => "read", riconosci: finta })({ t: "Their Title" }), null);
  t.eq("e non letto dice il tuo titolo", giudiceDelKindle(tradotto, { statusOf: () => "to-read", riconosci: finta })({ t: "Their Title" }), "da «Il mio titolo», che non hai letto");
  t.eq("un tuo libro del 40K che nessuna guida conosce vela anche lui", giudiceDelKindle([{ id: "s", title: "Un romanzo a se'", saga: "Warhammer 40K" }], { statusOf: () => "reading", riconosci: () => null })({ t: "Un romanzo a se'" }), "da «Un romanzo a se'», che non hai letto");

  // IL TESTO DEL WIKI IN HTML
  t.eq("link e corsivi", inLinea("Il [[Primarch|Primarca]] dei [[Luna Wolves]], ''Horus''"), 'Il <a href="bword://Primarch">Primarca</a> dei <a href="bword://Luna Wolves">Luna Wolves</a>, <i>Horus</i>');
  t.eq("l'HTML del wiki non passa", inLinea("<script>x</script> & [[A\"B]]"), '&lt;script&gt;x&lt;/script&gt; &amp; <a href="bword://A&quot;B">A&quot;B</a>');

  const horus = {
    t: "Horus Lupercal",
    ib: [["Allegiance", "Chaos"]],
    f: { 1: { t: "Horus Rising" }, 2: { t: "False Gods" }, 3: { t: "Xenos" } },
    p: [
      { x: "Primarca dei [[Luna Wolves]].", f: ["1"] },
      { h: "Storia", l: 2 },
      { x: "A Davin fu ferito.", f: ["2"] },
      { x: "Cadde nel Caos.", f: ["2"] },
      { x: "Un altro libro.", f: ["3"] },
      { x: "Senza fonte." },
      { q: "Io sono Horus.", di: "Horus", f: [] },
      { x: "Elenco", li: true },
      { tab: [["A", "B"], ["1", "2"]], th: true, c: "Tavola" },
      { h: "Dettagli", l: 3 },
    ],
  };
  const lex = htmlDellaVoce(horus, { wiki: LEXICANUM, giudice });
  t.c("Lexicanum: il paragrafo di un libro letto c'e'", lex.includes('Primarca dei <a href="bword://Luna Wolves">Luna Wolves</a>.'));
  t.c("quello di un libro non letto no", !lex.includes("Davin") && !lex.includes("Caos"));
  t.c("e al suo posto la riga che dice da dove viene, una per due paragrafi di seguito", lex.includes("<p><i>— 2 paragrafi nascosti: da «The Horus Heresy 02 - False Gods», che non hai letto</i></p>"));
  t.c("un velo per un altro libro e' un'altra riga", lex.includes("<p><i>— nascosto: da «Xenos», che non hai letto</i></p>"));
  t.c("il paragrafo senza fonte si legge", lex.includes("<p>Senza fonte.</p>"));
  t.c("titoli", lex.includes("<h4>Storia</h4>") && lex.includes("<h5>Dettagli</h5>"));
  t.c("citazioni con chi parla", lex.includes("<blockquote><i>Io sono Horus.</i><br/>— Horus</blockquote>"));
  t.c("elenchi", lex.includes("<p>• Elenco</p>"));
  t.c("tabelle con l'intestazione e la didascalia", lex.includes("<table><caption>Tavola</caption><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>"));
  t.c("una tabella senza intestazione ha solo celle", htmlDellaVoce({ t: "T", p: [{ tab: [["A", "B"]] }] }, { wiki: LEXICANUM, giudice }) === "<table><tr><td>A</td><td>B</td></tr></table>");
  t.eq("una voce che finisce velata lo dice in fondo", htmlDellaVoce({ t: "T", f: { 1: { t: "Xenos" } }, p: [{ x: "Si legge." }, { x: "No.", f: ["1"] }] }, { wiki: LEXICANUM, giudice }), "<p>Si legge.</p><p><i>— nascosto: da «Xenos», che non hai letto</i></p>");
  t.c("Lexicanum: il riquadro dei dati non c'e' (non cita fonti)", !lex.includes("Allegiance"));
  t.c("letto tutto, niente veli", !htmlDellaVoce(horus, { wiki: LEXICANUM, giudice: tuttoLetto }).includes("nascosto"));

  const fanVoce = { ...horus, fv: [{ t: "Horus Rising" }, { t: "False Gods" }, { t: "Xenos" }] };
  const fan = htmlDellaVoce(fanVoce, { wiki: FANDOM, giudice });
  t.eq("Fandom: una fonte non letta nasconde la voce intera, e dice quali", fan, "<p><i>Voce nascosta, dalle sue fonti: da «The Horus Heresy 02 - False Gods», che non hai letto; da «Xenos», che non hai letto.</i></p>");
  const fanLetta = htmlDellaVoce(fanVoce, { wiki: FANDOM, giudice: tuttoLetto });
  t.c("letto tutto, la voce intera, paragrafi compresi", fanLetta.includes("A Davin fu ferito.") && !fanLetta.includes("nascost"));
  t.c("e su Fandom anche il riquadro dei dati", fanLetta.includes("<tr><th>Allegiance</th><td>Chaos</td></tr>"));
  const senza = htmlDellaVoce({ ...horus, fv: [] }, { wiki: FANDOM, giudice });
  t.c("senza fonti la voce c'e', con l'avviso", senza.startsWith("<p><i>Fandom non dice le fonti") && senza.includes("A Davin"));

  // IL DIZIONARIO, pagina per pagina, coi rinvii
  const record = [
    ["lex:horus lupercal", horus],
    ["lex:horus", { t: "Horus", r: "Horus Lupercal" }],
    ["lex:warmaster", { t: "Warmaster", r: "Horus" }],
    ["lex:giro", { t: "Giro", r: "Giro" }],
    ["lex:nessuno", { t: "Nessuno", r: "Non esiste" }],
    ["lex:luna wolves", { t: "Luna Wolves", p: [{ x: "La Legione." }] }],
    ["lex:vuota", { t: "Vuota", p: [] }],
    ["lex:vuota2", { t: "Vuota2", r: "Vuota" }],
  ];
  const fatto = await scriviDizionario(LEX, aPagine(record), { giudice, data: "2026.12.07" });
  const { voci, altri } = await leggi(fatto.file, LEX.cartella);
  t.eq("le voci vere, mai i rinvii", Object.keys(voci).sort().join("|"), "Horus Lupercal|Luna Wolves");
  t.eq("col contenuto velato", voci["Horus Lupercal"], lex);
  t.eq("un rinvio e' un altro nome della voce", altri.Horus, "Horus Lupercal");
  t.eq("anche a due salti", altri.Warmaster, "Horus Lupercal");
  t.c("un rinvio che gira su se' stesso o porta a niente non entra", !("Giro" in altri) && !("Nessuno" in altri));
  t.c("una voce vuota non c'e', e i suoi rinvii nemmeno", !("Vuota" in voci) && !("Vuota2" in altri));
  t.eq("il conto", `${fatto.voci}/${fatto.sinonimi}`, "2/2");
  const ifo = dec.decode(new Uint8Array(await fatto.file[`${LEX.cartella}.ifo`].arrayBuffer()));
  t.c("col nome che KOReader mostra", ifo.includes("bookname=Lexicanum (Book Companion)\n") && ifo.includes("date=2026.12.07"));
  const fanFatto = await scriviDizionario(FAN, aPagine([["fan:horus lupercal", fanVoce]]), { giudice });
  t.eq("Fandom ha i suoi file", Object.keys(fanFatto.file).sort().join(" "), "bookcompanion-fandom.dict.dz bookcompanion-fandom.idx bookcompanion-fandom.ifo");

  // QUANDO RIFARLO
  const meta = { quando: 5, voci: 50000 };
  const k = chiaveDelDizionario(meta, libri, statusOf);
  t.eq("lo stesso stato, la stessa chiave", chiaveDelDizionario(meta, [...libri].reverse(), statusOf), k);
  t.c("un libro del 40K finito la cambia", chiaveDelDizionario(meta, libri, (id) => (id === "fg" ? "read" : statusOf(id))) !== k);
  t.eq("un libro che non e' del 40K no", chiaveDelDizionario(meta, libri, (id) => (id === "cm" ? "read" : statusOf(id))), k);
  t.c("un libro del 40K nuovo la cambia", chiaveDelDizionario(meta, [...libri, { id: "n", title: "Legion", saga: "Warhammer 40K" }], statusOf) !== k);
  t.c("il wiki riscaricato la cambia", chiaveDelDizionario({ ...meta, quando: 6 }, libri, statusOf) !== k);

  const m = JSON.parse(manifesto("abc", fatto.file));
  t.eq("il manifesto dice la versione", m.versione, "abc");
  t.c("e ogni file col suo peso", m.file.length === 4 && m.file.every((f) => f.peso === fatto.file[f.nome].size));

  // LE PAGINE DAL DEPOSITO: tutte, nessuna due volte, anche col conto pari
  const deposito = new Map([
    ...record.filter(([k]) => k !== "lex:"),
    ["lex_meta", { voci: 2, quando: 1 }],
    ["fan:horus lupercal", { ...fanVoce, ib: { c: [["Primarch", "[[Alar|Alar the Bold]]"]] } }],
    ["fan_meta", { voci: 1, quando: 1 }],
  ]);
  const chiavi = [...deposito.keys()].sort();
  const leggiPagina = async (prefisso, { dopo, quanti }) =>
    chiavi
      .filter((k) => k.startsWith(prefisso) && (dopo == null || k > dopo))
      .slice(0, quanti)
      .map((k) => [k, deposito.get(k)]);
  const viste = [];
  for await (const p of pagineDelWiki("lex:", leggiPagina, 3)) viste.push(...p.map(([k]) => k));
  t.eq("le pagine portano tutte le voci del wiki, una volta", viste.join(","), chiavi.filter((k) => k.startsWith("lex:")).join(","));
  const viste2 = [];
  for await (const p of pagineDelWiki("lex:", leggiPagina, 4)) viste2.push(...p.map(([k]) => k));
  t.eq("anche quando l'ultima pagina e' piena", viste2.length, viste.length);
  let letture = 0;
  for await (const _ of pagineDelWiki("lex:", async (...a) => (letture++, leggiPagina(...a)), 3));
  t.eq("un'ultima pagina corta non chiede un'altra pagina", letture, Math.ceil(viste.length / 3));

  // IL GIRO
  const memoria = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
  };
  let lassu = new Map();
  let caricati = [];
  const giro = (st, opz = {}) =>
    scriviIDizionari(["book-companion"], {
      libri,
      statusOf,
      leggiAux: async (k) => deposito.get(k) ?? null,
      leggiPagina,
      carica: async (pezzi, blob) => {
        caricati.push(pezzi.join("/"));
        lassu.set(pezzi.join("/"), blob);
      },
      leggiLassu: async (pezzi) => {
        const b = lassu.get(pezzi.join("/"));
        return b ? JSON.parse(await b.text()) : null;
      },
      st,
      ...opz,
    });
  const st = memoria();
  t.eq("il primo giro scrive i due dizionari", await giro(st), 2);
  const dir = "book-companion/_Kindle/dizionari/bookcompanion-lexicanum";
  t.eq("i file nella cartella del Kindle, il manifesto per ultimo", caricati.filter((c) => c.startsWith(dir)).at(-1), `${dir}/versione.json`);
  t.c("e i file di Fandom nella sua", caricati.includes("book-companion/_Kindle/dizionari/bookcompanion-fandom/bookcompanion-fandom.dict.dz"));
  const indice = await lassu.get(dir + "/completo.ndjson").text();
  t.c("il PC trova i temi degli articoli dietro il velo", indice.includes("davin") && !indice.includes("<p>"));
  const dati = JSON.parse(await lassu.get("book-companion/_Kindle/dizionari/bookcompanion-fandom/completo.ndjson").text());
  t.eq("il rinvio nel riquadro ha il nome visibile", dati[2][0][1], "Alar the Bold");
  const man = JSON.parse(await lassu.get(`${dir}/versione.json`).text());
  t.eq("il manifesto ha la chiave del dizionario", man.versione, chiaveDelDizionario({ voci: 2, quando: 1 }, libri, statusOf));
  caricati = [];
  t.eq("stessa chiave, niente da scrivere", await giro(st), 0);
  t.eq("e niente si carica", caricati.length, 0);
  let lette = 0;
  let chieste = 0;
  await giro(st, { leggiPagina: async (...a) => (lette++, leggiPagina(...a)), leggiLassu: async () => (chieste++, null) });
  t.eq("e il dizionario non si rifa' (sono secondi di lavoro), ne' si chiede al NAS", `${lette}/${chieste}`, "0/0");
  const altro = memoria();
  t.eq("l'altro dispositivo vede il manifesto lassu' e non lo riscrive", await giro(altro), 0);
  t.eq("e si ricorda la chiave", JSON.parse(altro.getItem(CHIAVE_FATTI))["bookcompanion-lexicanum"], man.versione);
  stato.fg = "read";
  t.eq("un libro del 40K finito rifa' i dizionari", await giro(st), 2);
  t.c("e la voce si scopre", (await leggi(Object.fromEntries([...lassu].filter(([k]) => k.startsWith(dir)).map(([k, b]) => [k.split("/").at(-1), b])), LEX.cartella)).voci["Horus Lupercal"].includes("Davin"));
  stato.fg = "reading";
  deposito.set("fan_giro", { da: "x" });
  caricati = [];
  t.eq("un wiki che sta scendendo aspetta", await giro(st), 1);
  t.c("e Fandom resta com'era", !caricati.some((c) => c.includes("fandom")));
  deposito.set("fan_giro", { voci: 1, iniziato: 1 });
  caricati = [];
  await giro(st);
  t.c("l'indice parziale non rimpiazza un download completo", caricati.length === 1 && caricati[0].endsWith("/parziale.ndjson"));
  deposito.delete("fan_giro");
  deposito.delete("lex_meta");
  stato.xe = "read";
  caricati = [];
  t.eq("un wiki che qui non c'e' non si scrive", await giro(st), 1);
  t.c("e Lexicanum resta com'era", !caricati.some((c) => c.includes("lexicanum")));
  deposito.set("lex_meta", { voci: 2, quando: 1 });
  stato.xe = "to-read";
  stato.fg = "reading";
  lassu = new Map();
  const st2 = memoria();
  t.eq("un intoppo e' di quel dizionario", await giro(st2, {
    carica: async (pezzi, blob) => {
      if (pezzi.join("/").includes("lexicanum")) throw new Error("NAS");
      lassu.set(pezzi.join("/"), blob);
    },
  }), 1);
  const ricordati = JSON.parse(st2.getItem(CHIAVE_FATTI));
  t.c("e non si ricorda come fatto, l'altro si'", !("bookcompanion-lexicanum" in ricordati) && "bookcompanion-fandom" in ricordati);
  t.c("e il manifesto di un dizionario a meta' non c'e'", ![...lassu.keys()].some((k) => k.includes("lexicanum")));
};
