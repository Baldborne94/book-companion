// LE USCITE DELLA BLACK LIBRARY DA HARDCOVER (`lib/uscite40k.js`): le
// edizioni dell'editore nella finestra, un libro per id, i nuovi davanti,
// quel che si e' visto resta visto, un giro fallito aspetta come uno riuscito.
import {
  titoloPulito, autoriDi, libriDalleEdizioni, controllaUscite, leggiUscite, scriviUscite, daControllare, segnaFallito, nuove, segnaViste, fraseUscite, indirizzoLibro, quandoEsce,
  OGNI, FINESTRA, TENUTE, VISTI_MAX, CHIAVE, DOMANDA,
} from "../src/lib/uscite40k.js";

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};
const autore = (name, contribution = "Author") => ({ contribution, author: { name } });
const ed = (release_date, id, title, autori = ["Dan Abnett"], extra = {}) => ({ release_date, book: { id, title, slug: `s${id}`, contributions: autori.map((a) => autore(a)), book_series: [], ...extra } });

export default async function (t) {
  t.eq("il titolo senza la collana in coda", ["Cold Covenant: Warhammer 40,000", "Bjorn: The Fell-handed: Warhammer 40,000 Characters Series", "Hive (Warhammer 40,000)", "Wrath of Terra: The Scouring, Book 2", "Warhammer 40,000: Xenos"].map(titoloPulito).join("|"), "Cold Covenant|Bjorn: The Fell-handed|Hive|Wrath of Terra: The Scouring, Book 2|Warhammer 40,000: Xenos");
  t.eq("gli autori senza il narratore; da tre in su un'antologia", [autoriDi([autore("Mike Vincent", "Narrator"), autore("Justin D Hill")]), autoriDi([autore("A"), autore("B")]), autoriDi([autore("A"), autore("B"), autore("C")]), autoriDi([autore("A", null)])].join("|"), "Justin D Hill|A, B|Autori vari|A");
  const libri = libriDalleEdizioni([
    ed("2026-11-21", 2, "Cold Covenant: Warhammer 40,000", ["Peter Fehervari"], { book_series: [{ series: { name: "Warhammer 40,000" } }] }),
    ed("2026-11-14", 2, "Cold Covenant", ["Peter Fehervari"]),
    ed("2026-12-05", 1, "Throne Questoris"),
    { release_date: "2026-12-01", book: { id: 3 } },
  ]);
  t.eq("un libro per id, con la data della sua prima edizione, e la serie", JSON.stringify(libri.map((l) => [l.id, l.titolo, l.quando, l.serie])), JSON.stringify([[2, "Cold Covenant", "2026-11-14", "Warhammer 40,000"], [1, "Throne Questoris", "2026-12-05", ""]]));
  t.eq("la pagina del libro su Hardcover", indirizzoLibro("throne-questoris"), "https://hardcover.app/books/throne-questoris");
  t.c("la domanda chiede le edizioni dell'editore dalla data della finestra", /publisher: \{name: \{_eq: "Black Library"\}\}/.test(DOMANDA) && /release_date: \{_gte: \$dal\}/.test(DOMANDA));
  t.eq("uscito o in uscita", [quandoEsce("2026-12-05", "2026-12-06"), quandoEsce("2026-12-06", "2026-12-06"), quandoEsce("2026-12-12", "2026-12-06"), quandoEsce("", "2026-12-06")].join("|"), "uscito il 5 dicembre|uscito il 6 dicembre|esce il 12 dicembre|");

  // un giro su un Hardcover finto
  const ora = Date.UTC(2026, 11, 6, 9);
  const chieste = [];
  const chiedi = (edizioni) => async (query, variabili) => (chieste.push(variabili.dal), { editions: edizioni });
  const primo = await controllaUscite({ chiedi: chiedi([ed("2026-11-07", 5, "Raptors"), ed("2026-12-05", 1, "Throne Questoris")]), ora });
  t.eq("la finestra: trenta giorni indietro", chieste[0], new Date(ora - FINESTRA).toISOString().slice(0, 10));
  t.eq("i nuovi, il piu' recente davanti", primo.voci.map((v) => `${v.titolo}:${v.vista}`).join("|"), "Throne Questoris:false|Raptors:false");
  t.c("…e il giro si ricorda", primo.quando === ora && primo.visti.length === 2);
  t.eq("la riga: quanti libri nuovi", fraseUscite(primo), "2 libri nuovi della Black Library");
  const visti = segnaViste(primo);
  t.c("visti: niente di nuovo, e la riga lo dice", nuove(visti).length === 0 && fraseUscite(visti) === "Niente di nuovo dall'ultima volta" && fraseUscite({ voci: [] }) === "");
  const secondo = await controllaUscite({ chiedi: chiedi([ed("2026-12-06", 7, "Auxilia"), ed("2026-12-05", 1, "Throne Questoris"), ed("2026-11-07", 5, "Raptors")]), stato: visti, ora: ora + OGNI });
  t.eq("il giro dopo: il nuovo davanti, il gia' visto resta visto e non si ripete", secondo.voci.map((v) => `${v.titolo}:${v.vista}`).join("|"), "Auxilia:false|Throne Questoris:true|Raptors:true");
  // un libro visto e uscito dall'elenco (oltre le quaranta) non torna nuovo
  const lontano = { ...visti, voci: [], visti: [5] };
  t.eq("un libro gia' visto e non piu' in elenco non torna nuovo", (await controllaUscite({ chiedi: chiedi([ed("2026-11-07", 5, "Raptors")]), stato: lontano, ora })).voci.length, 0);
  const tante = { quando: 0, voci: Array.from({ length: 50 }, (_, i) => ({ id: 100 + i, titolo: `P${i}`, vista: true })), visti: Array.from({ length: 500 }, (_, i) => 1000 + i) };
  const dopoTante = await controllaUscite({ chiedi: chiedi([ed("2026-12-01", 9, "Nuovo")]), stato: tante, ora });
  t.c("si tengono le ultime quaranta, e un tetto agli id visti, i nuovi per primi", dopoTante.voci.length === TENUTE && dopoTante.visti.length === VISTI_MAX && dopoTante.visti[0] === 9);
  let rotto = false;
  try {
    await controllaUscite({ chiedi: async () => { throw new Error("401"); }, stato: visti, ora });
  } catch {
    rotto = true;
  }
  t.c("un intoppo sale a chi chiede (lo stato di prima resta)", rotto);

  t.c("non piu' di un giro ogni sei ore", daControllare({}, ora) && !daControllare({ quando: ora }, ora + OGNI - 1) && daControllare({ quando: ora }, ora + OGNI));
  t.c("…e un giro fallito aspetta anche lui sei ore", !daControllare(segnaFallito({ quando: 0 }, ora), ora + OGNI - 1) && daControllare(segnaFallito({ quando: 0 }, ora), ora + OGNI));
  const st = memoria();
  scriviUscite(secondo, st);
  t.eq("lo stato si rilegge", leggiUscite(st).voci.length, 3);
  st.setItem(CHIAVE, "{rotto");
  t.eq("uno stato rotto riparte da capo", JSON.stringify(leggiUscite(st)), JSON.stringify({ quando: 0, fallito: 0, voci: [], visti: [] }));
}
