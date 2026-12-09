// I CAPITOLI SCIOLTI NEI LORO VOLUMI (chiesto dal lettore con Kingdom: «io lo
// farei a volume, basandoti sui capitoli che ogni volume ha»). La tavola e'
// un estratto vero di «List of Kingdom chapters» (`kingdom-capitoli.wiki`),
// data alla funzione che l'app usa attraverso un `fetch` finto.
import { readFileSync } from "node:fs";
import { capitoloDalNome, tavolaDaWikipedia, pianoDeiVolumi, daFareDiSolito, intervalli, nomeDelVolume, comicInfo, volumiChaiGia } from "../src/lib/capitoliInVolumi.js";
import { sagaDalTitolo } from "../src/lib/sagaDalTitolo.js";
import { leggiComicInfo } from "../src/lib/fumetto.js";

const WIKI = readFileSync(new URL("./kingdom-capitoli.wiki", import.meta.url), "utf8");

function finto(pagine) {
  const chiesti = [];
  const fetch = async (u) => {
    chiesti.push(u);
    const url = new URL(u);
    const risposta = (j) => ({ ok: true, status: 200, json: async () => j });
    if (url.searchParams.get("action") === "parse") {
      const p = pagine[url.searchParams.get("page")];
      return risposta(p ? { parse: { title: url.searchParams.get("page"), wikitext: p } } : { error: { code: "missingtitle" } });
    }
    return risposta({ query: { search: Object.keys(pagine).map((title) => ({ title })) } });
  };
  return { fetch, chiesti };
}

export default async (t) => {
  // --- i nomi dei file
  const k = capitoloDalNome("[ME] Kingdom [760] @MangaEstate.pdf");
  t.eq("la firma in testa e il canale in coda non sono il nome", k?.serie, "Kingdom");
  t.eq("il numero fra quadre e' il capitolo", k?.capitolo, 760);
  t.eq("un capitolo coi suoi anni e il gruppo", JSON.stringify(capitoloDalNome("Kagurabachi 100 (2025) (Digital) (Oak).cbz")), JSON.stringify({ serie: "Kagurabachi", capitolo: 100 }));
  t.eq("un mezzo capitolo", capitoloDalNome("Kagurabachi 112.1.cbz")?.capitolo, 112.1);
  t.eq("«Chapter»", JSON.stringify(capitoloDalNome("Kingdom - Chapter 761.pdf")), JSON.stringify({ serie: "Kingdom", capitolo: 761 }));
  t.eq("«c» attaccata", capitoloDalNome("Kingdom c762.cbz")?.capitolo, 762);
  t.eq("un volume non e' un capitolo", capitoloDalNome("Kingdom v69.cbz"), null);
  t.eq("nemmeno con «Vol.»", capitoloDalNome("Kingdom Vol. 69.cbz"), null);
  t.eq("un pacchetto non e' un capitolo", capitoloDalNome("Chainsaw Man c150-151.cbz"), null);
  t.eq("un numero da solo non ha serie", capitoloDalNome("760.pdf"), null);
  t.eq("il numero nel nome della serie resta suo", JSON.stringify(capitoloDalNome("Kaiju No. 8 100.cbz")), JSON.stringify({ serie: "Kaiju No. 8", capitolo: 100 }));

  // e la stessa regola vale per l'import: la raccolta e' «Kingdom»
  const s = sagaDalTitolo({ title: "[ME] Kingdom [760] @MangaEstate", fileName: "[ME] Kingdom [760] @MangaEstate.pdf", fileType: "pdf" });
  t.eq("all'import la raccolta e' Kingdom", s?.saga, "Kingdom");
  t.eq("all'import il posto e' il capitolo", s?.sagaOrder, 760);
  // i volumi dello stesso gruppo: «[Volume] [61]» e' il volume 61, non un capitolo
  t.eq("«[Volume] [61]» non e' un capitolo", capitoloDalNome("[ME] Kingdom [Volume] [61] @MangaEstate.pdf"), null);
  t.eq("all'import «[Volume] [61]» e' Kingdom 61", JSON.stringify(sagaDalTitolo({ title: "[ME] Kingdom [Volume] [61] @MangaEstate", fileName: "[ME] Kingdom [Volume] [61] @MangaEstate.pdf", fileType: "pdf" })), JSON.stringify({ saga: "Kingdom", sagaOrder: 61, resto: null }));
  t.eq("una saga fra quadre col numero resta una saga", sagaDalTitolo({ title: "[Wheel of Time 03] The Dragon Reborn" })?.saga, "Wheel of Time");

  // --- la tavola da Wikipedia
  const { fetch, chiesti } = finto({ "List of Kingdom chapters": WIKI });
  const tavola = await tavolaDaWikipedia("Kingdom", { fetch });
  t.eq("la pagina e' quella della serie", tavola?.pagina, "List of Kingdom chapters");
  t.eq("tre volumi nell'estratto", tavola?.volumi.map((v) => v.volume).join(","), "69,70,81");
  const v69 = tavola?.volumi.find((v) => v.volume === 69);
  t.eq("il 69 va dal 747", v69?.da, 747);
  t.eq("al 757 (due liste: 747–752 e 753–757)", v69?.a, 757);
  t.eq("la data dell'uscita, senza la fonte e in italiano", v69?.data, "19 luglio 2023");
  const v81 = tavola?.volumi.find((v) => v.volume === 81);
  t.eq("l'ultimo volume finisce al suo ultimo capitolo, non a quelli dopo la tavola", v81?.a, 889);
  t.eq("i capitoli non ancora in un volume", JSON.stringify(tavola?.senzaVolume), JSON.stringify({ da: 890, a: 896 }));
  t.c("si chiede al browser con origin=*", chiesti.every((u) => u.includes("origin=*")));

  // senza la pagina col nome giusto, la ricerca trova quella della serie e non un'altra
  const cercata = finto({ "List of Kingdom Hearts chapters": "", "List of Kingdom chapters (manga)": WIKI });
  const fetch2 = async (u) => {
    const url = new URL(u);
    if (url.searchParams.get("page") === "List of Kingdom chapters") return { ok: true, status: 200, json: async () => ({ error: { code: "missingtitle" } }) };
    return cercata.fetch(u);
  };
  t.eq("dalla ricerca, la lista della serie e non quella di Kingdom Hearts", (await tavolaDaWikipedia("Kingdom", { fetch: fetch2 }))?.pagina, "List of Kingdom chapters (manga)");
  t.eq("una serie senza lista non ha tavola", await tavolaDaWikipedia("Nessuna", { fetch: finto({}).fetch }), null);

  // «troppe domande»: si aspetta quanto dice Wikipedia, al piu' trenta secondi, e si riprova
  let volte = 0;
  const attese = [];
  const occupata = async (u) => (++volte <= 2 ? { ok: false, status: 429, headers: { get: (h) => (h === "retry-after" ? (volte === 1 ? "17" : "600") : null) } } : finto({ "List of Kingdom chapters": WIKI }).fetch(u));
  const dopoLattesa = await tavolaDaWikipedia("Kingdom", { fetch: occupata, aspetta: async (ms) => attese.push(ms) });
  t.eq("dopo due «troppe domande» la tavola arriva", dopoLattesa?.volumi.length, 3);
  t.eq("si aspetta quanto dice Wikipedia, al piu' trenta secondi", attese.join(","), "17000,30000");
  let sempre = 0;
  const giu = async () => (sempre++, { ok: false, status: 503, headers: { get: () => null } });
  const errore = await tavolaDaWikipedia("Kingdom", { fetch: giu, aspetta: async () => {} }).catch((e) => e.message);
  t.eq("un guasto che resta si dice", errore, "Wikipedia risponde 503");
  t.eq("dopo tre riprove", sempre, 4);
  let nonCe = 0;
  await tavolaDaWikipedia("Kingdom", { fetch: async () => (nonCe++, { ok: false, status: 404, headers: { get: () => null } }), aspetta: async () => {} }).catch(() => {});
  t.eq("un «non c'e'» non si riprova", nonCe, 1);

  // una lista senza «start» comincia dall'uno, come in MediaWiki
  const primo = "{{Graphic novel list\n| VolumeNumber = 1\n| ChapterList =\n{{#invoke:list|ordered\n|Uno\n|Due\n|Tre\n}}\n}}\n{{Graphic novel list/footer}}";
  const t1 = await tavolaDaWikipedia("Kingdom", { fetch: finto({ "List of Kingdom chapters": primo }).fetch });
  t.eq("una lista senza «start» comincia dall'uno", `${t1?.volumi[0]?.da}–${t1?.volumi[0]?.a}`, "1–3");

  // una lista divisa in pagine si legge tutta
  const [testa, coda] = [WIKI.slice(0, WIKI.indexOf("{{Graphic novel list\n| VolumeNumber  = 81")), WIKI.slice(WIKI.indexOf("{{Graphic novel list\n| VolumeNumber  = 81"))];
  const divisa = await tavolaDaWikipedia("Kingdom", { fetch: finto({ "List of Kingdom chapters": `${testa}\n{{:List of Kingdom chapters (81–)}}`, "List of Kingdom chapters (81–)": coda }).fetch });
  t.eq("una lista divisa in pagine si legge tutta", divisa?.volumi.map((v) => v.volume).join(","), "69,70,81");

  // --- il piano
  const cap = (n) => ({ capitolo: n, nome: `[ME] Kingdom [${n}] @MangaEstate.pdf` });
  const scelti = [...Array.from({ length: 20 }, (_, i) => cap(741 + i)), cap(890), cap(891), cap(760)];
  const piano = pianoDeiVolumi(scelti, tavola);
  const p69 = piano.volumi.find((v) => v.volume === 69);
  t.c("il 69 e' completo coi capitoli 747–757", p69?.completo && p69.capitoli.length === 11 && p69.capitoli[0].capitolo === 747 && p69.capitoli.at(-1).capitolo === 757);
  const p70 = piano.volumi.find((v) => v.volume === 70);
  t.eq("al 70 mancano 761–768", intervalli(p70?.mancano || []), "761–768");
  t.eq("il 760 scelto due volte si conta una", p70?.capitoli.length, 3);
  t.eq("i capitoli dopo l'ultimo volume restano sciolti", piano.senzaVolume.map((c) => c.capitolo).join(","), "890,891");
  t.eq("i capitoli prima della tavola si dicono a parte", piano.fuoriLista.map((c) => c.capitolo).join(","), "741,742,743,744,745,746");
  t.eq("di solito si fa solo il completo", [...daFareDiSolito(piano)].join(","), "69");
  t.eq("un volume che hai gia' non si rifa'", [...daFareDiSolito(pianoDeiVolumi(scelti, tavola, { hai: new Set([69]) }))].join(","), "");
  t.c("e lo si dice", pianoDeiVolumi(scelti, tavola, { hai: new Set([69]) }).volumi.find((v) => v.volume === 69)?.giaTuo === true);
  t.eq("i numeri sciolti scritti corti", intervalli([744, 736, 737, 738, 739, 740]), "736–740, 744");

  const mezzo = pianoDeiVolumi([cap(747), { capitolo: 750.5, nome: "Kingdom 750.5.pdf" }, { capitolo: 757.5, nome: "Kingdom 757.5.pdf" }], tavola).volumi.find((v) => v.volume === 69);
  t.eq("un mezzo capitolo sta nel volume del suo capitolo, anche l'ultimo", mezzo?.capitoli.map((c) => c.capitolo).join(","), "747,750.5,757.5");
  t.eq("e non riempie un buco", mezzo?.mancano.includes(750), true);

  // una lista divisa in troppe pagine non diventa cento domande
  const molte = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`List of Kingdom chapters (${i})`, ""]));
  const tante = finto({ "List of Kingdom chapters": `${WIKI}\n${Object.keys(molte).map((k) => `{{:${k}}}`).join("\n")}`, ...molte });
  await tavolaDaWikipedia("Kingdom", { fetch: tante.fetch });
  t.eq("al piu' dodici pagine in piu'", tante.chiesti.length, 13);

  // --- i volumi che hai gia'
  const libri = [
    { id: "a", saga: "Kingdom", sagaOrder: 68, title: "Kingdom v68", fileType: "cbz" },
    { id: "b", saga: "Kingdom", sagaOrder: 69, title: "Kingdom v69", fileType: "nessuno" },
    { id: "c", saga: "Kingdom", sagaOrder: 760, title: "[ME] Kingdom [760] @MangaEstate", fileType: "pdf" },
    { id: "d", saga: "The Kingdom", sagaOrder: 67, title: "Kingdom 67", fileType: "cbz" },
    { id: "e", saga: "Kingdom Hearts", sagaOrder: 70, title: "Kingdom Hearts 70", fileType: "cbz" },
    { id: "f", saga: "Manga vari", series: "Kingdom", sagaOrder: 66, title: "Kingdom, Vol. 66", fileType: "cbz" },
  ];
  t.eq("i volumi col file della stessa raccolta o serie, non i capitoli", [...volumiChaiGia(libri, "Kingdom", { senzaFile: (b) => b.fileType === "nessuno", ultimo: 81 })].sort().join(","), "66,67,68");

  // --- il volume che si scrive
  t.eq("il nome del volume", nomeDelVolume("Kingdom", 69), "Kingdom v69");
  t.eq("e l'import lo riconosce come volume della raccolta", JSON.stringify(sagaDalTitolo({ title: "Kingdom v69", fileName: "Kingdom v69.cbz", fileType: "cbz" })), JSON.stringify({ saga: "Kingdom", sagaOrder: 69, resto: null }));
  const info = leggiComicInfo(comicInfo({ serie: "Kingdom & Co <1>", volume: 69, da: 747, a: 757, pagine: 220 }));
  t.eq("la scheda dentro dice la serie", info?.serie, "Kingdom & Co <1>");
  t.eq("e il numero", info?.numero, 69);
  t.eq("e il verso dei manga", info?.verso, "rtl");
  const scritto = comicInfo({ serie: "Kingdom & Co <1>", volume: 69, da: 747, a: 757 });
  t.c("la scheda dentro e' XML valido: niente «&» o «<» nudi", !/&(?!amp;|lt;|gt;)/.test(scritto) && /<Series>[^<]*<\/Series>/.test(scritto));
  t.eq("un fumetto non manga non dice il verso", leggiComicInfo(comicInfo({ serie: "Saga", volume: 1, da: 1, a: 6, manga: false }))?.verso, null);
};
