// I FUMETTI ADATTI AL KINDLE (`src/lib/fumettiKindle.js`): quali fumetti
// del NAS hanno bisogno della copia, quali copie lassu' sono vecchie, come
// il Kindle vede i libri con le copie, la misura di una tavola, il giro.
// Il disegno delle tavole vuole un canvas: lo prova la scena e2e.
import { copieLassu, fumettiDaCopiare, serieInLettura, inOrdineDiLettura, fraseInLettura, copieVecchie, conLeCopie, misuraDellaPagina, nomePagina, nomeCopia, copiaTutti, fraseCopie, fraseDaCopiare, PAPERWHITE, VERSIONE_COPIE } from "../src/lib/fumettiKindle.js";

export default async function (t) {
  const eq = (nome, a, b) => t.eq(nome, JSON.stringify(a), JSON.stringify(b));
  const casa = ["book-companion"];
  const sulNas = {
    a: { pezzi: [...casa, "Fumetti", "Hellboy", "Hellboy 02.cbz"], byte: 500 },
    b: { pezzi: [...casa, "Fumetti", "Hellboy", "Hellboy 01.cbr"], byte: 700 },
    c: { pezzi: [...casa, "Manga", "Kingdom", "Kingdom v10.cbz"], byte: 900 },
    e: { pezzi: [...casa, "Libri", "La nebbia.epub"], byte: 300 },
    p: { pezzi: [...casa, "Libri", "Mappe.pdf"], byte: 300 },
    z: { pezzi: [...casa, "Fumetti", "Vuoto.cbz"], byte: 0 },
  };
  const v = VERSIONE_COPIE;
  const elenco = [
    { type: "file", name: `c_900_k${v}.cbz`, size: 120 },
    { type: "file", name: `a_400_k${v}.cbz`, size: 90 }, // l'originale e' cambiato
    { type: "file", name: `b_700_k${v + 1}.cbz`, size: 80 }, // un'altra ricetta
    { type: "file", name: `x_100_k${v}.cbz`, size: 80 }, // un libro che il NAS non ha piu'
    { type: "directory", name: `d_1_k${v}.cbz` },
    { type: "file", name: "leggimi.txt", size: 3 },
  ];
  const lassu = copieLassu(elenco);
  eq("le copie lassu': solo file, solo della ricetta di adesso", [...lassu.keys()].sort().join(), "a_400,c_900,x_100");
  eq("la copia ricorda il suo peso", lassu.get("c_900").byte, 120);
  eq("il nome di una copia dice libro, peso e ricetta", nomeCopia("c", 900), `c_900_k${v}.cbz`);

  const letto = (id) => ({ b: 0, a: 0 })[id] ?? 0;
  eq(
    "da copiare: i CBZ e i CBR senza la copia del loro peso, nell'ordine delle cartelle; niente ePub, PDF, file vuoti",
    fumettiDaCopiare(sulNas, lassu, { letto }).map((f) => f.id).join(),
    "b,a"
  );
  eq("prima quelli letti da poco", fumettiDaCopiare(sulNas, new Map(), { letto: (id) => (id === "c" ? 5 : 0) }).map((f) => f.id).join(), "c,b,a");
  eq("un fumetto ha percorso e peso dell'originale", fumettiDaCopiare(sulNas, lassu)[0], { id: "b", pezzi: sulNas.b.pezzi, byte: 700 });

  eq("le copie vecchie: peso cambiato, altra ricetta, libro sparito", copieVecchie(elenco, sulNas).sort().join(), [`a_400_k${v}.cbz`, `b_700_k${v + 1}.cbz`, `x_100_k${v}.cbz`].sort().join());

  const kindle = conLeCopie(sulNas, lassu, casa, "_Kindle");
  eq("il Kindle vede la copia al posto del fumetto, col suo peso", kindle.c, { pezzi: [...casa, "_Kindle", "fumetti", `c_900_k${v}.cbz`], byte: 120 });
  eq("e il resto com'e' (una copia di un altro peso non conta)", [kindle.a, kindle.b, kindle.e], [sulNas.a, sulNas.b, sulNas.e]);

  eq("una tavola grande si riduce allo schermo, in proporzione", misuraDellaPagina(2472, 3296), { sx: 0, sy: 0, sw: 2472, sh: 3296, dw: 1236, dh: 1648 });
  eq("una tavola larga sta nella larghezza", misuraDellaPagina(3000, 2000), { sx: 0, sy: 0, sw: 3000, sh: 2000, dw: 1236, dh: 824 });
  eq("una tavola alta sta nell'altezza", misuraDellaPagina(1000, 3296), { sx: 0, sy: 0, sw: 1000, sh: 3296, dw: 500, dh: 1648 });
  eq("una tavola piccola non si ingrandisce", misuraDellaPagina(600, 900), { sx: 0, sy: 0, sw: 600, sh: 900, dw: 600, dh: 900 });
  eq("i bordi si tolgono prima di misurare", misuraDellaPagina(2000, 3000, { l: 0.1, t: 0.05, r: 0.9, b: 0.95 }), { sx: 200, sy: 150, sw: 1600, sh: 2700, dw: 977, dh: 1648 });
  eq("bordi storti valgono come niente", misuraDellaPagina(600, 900, { l: 0.5, t: 0, r: 0.4, b: 1 }).sw, 600);
  eq("lo schermo e' quello del Paperwhite", PAPERWHITE, { larghezza: 1236, altezza: 1648 });
  eq("le pagine della copia in ordine per nome", [nomePagina(0), nomePagina(9), nomePagina(119, "png")], ["0001.jpg", "0010.jpg", "0120.png"]);

  // IL GIRO
  const daFare = fumettiDaCopiare(sulNas, new Map());
  const caricati = [];
  const passi = [];
  const esito = await copiaTutti(daFare, {
    apri: async (f) => `byte di ${f.id}`,
    copia: async (blob, { onPagina }) => {
      if (blob === "byte di b") throw new Error("pagina rotta");
      onPagina(1, 2);
      return { size: 10, da: blob };
    },
    carica: async (pezzi, blob) => caricati.push([pezzi.join("/"), blob.da]),
    cartella: [...casa, "_Kindle", "fumetti"],
    onProgress: (p) => passi.push(`${p.i}${p.pagina ? `:${p.pagina}/${p.pagine}` : ""}`),
  });
  eq("il giro scrive ogni copia col suo nome nella cartella delle copie", caricati, [
    [`book-companion/_Kindle/fumetti/a_500_k${v}.cbz`, "byte di a"],
    [`book-companion/_Kindle/fumetti/c_900_k${v}.cbz`, "byte di c"],
  ]);
  eq("un intoppo e' di quel fumetto", esito.falliti, [{ id: "b", nome: "Hellboy 01.cbr", perche: "pagina rotta" }]);
  eq("e si conta il resto", [esito.fatte, esito.fermato, esito.chiuso], [2, false, false]);
  eq("il giro dice volume e pagina", passi.join(" "), "0 1 1:1/2 2 2:1/2");

  let vivo = true;
  const fermato = await copiaTutti(daFare, {
    apri: async () => "x",
    copia: async () => {
      vivo = false;
      return { size: 1 };
    },
    carica: async () => t.c("fermato a meta' volume non scrive la copia", false),
    cartella: [],
    vivo: () => vivo,
  });
  eq("fermato: niente scritto, e lo si dice", [fermato.fatte, fermato.fermato], [0, true]);

  let aperti = 0;
  const subito = await copiaTutti(daFare, { apri: async () => aperti++, copia: async () => ({}), carica: async () => {}, cartella: [], vivo: () => false });
  eq("fermato prima di cominciare: niente si apre", [aperti, subito.fermato, subito.fatte], [0, true, 0]);

  let chiamate = 0;
  const chiuso = await copiaTutti(daFare, {
    apri: async () => "x",
    copia: async () => ({ size: 1 }),
    carica: async () => {
      chiamate++;
      throw Object.assign(new Error("405"), { motivo: "solaLettura" });
    },
    cartella: [],
  });
  eq("un NAS che non lascia scrivere ferma il giro", [chiuso.chiuso, chiamate, chiuso.falliti.length], [true, 1, 0]);

  eq("la frase: pronti, intoppi, fermato", fraseCopie({ fatte: 2, falliti: [{ nome: "Hellboy 01.cbr" }], fermato: true }), "📚 2 fumetti pronti per il Kindle · «Hellboy 01.cbr» non si è lasciato copiare · fermato: il resto riparte dal tasto.");
  eq("uno solo", fraseCopie({ fatte: 1, falliti: [{}, {}] }), "📚 Un fumetto pronto per il Kindle · 2 non si sono lasciati copiare.");
  eq("niente da fare", fraseCopie({}), "Nessun fumetto da preparare.");
  t.c("il NAS chiuso si dice per quel che e'", /non lascia scrivere/.test(fraseCopie({ chiuso: true, fatte: 1 })));
  eq("quanti ne mancano", [fraseDaCopiare(1), fraseDaCopiare(3)], ["Un fumetto del NAS non è ancora pronto per il Kindle.", "3 fumetti del NAS non sono ancora pronti per il Kindle."]);

  // SOLO LE SERIE CHE STAI LEGGENDO
  const libri = [
    { id: "op1", title: "One Piece 1", saga: "One Piece", sagaOrder: 1 },
    { id: "op2", title: "One Piece 2", saga: "One Piece", sagaOrder: 2 },
    { id: "op3", title: "One Piece 3", saga: "one piece ", sagaOrder: 3 },
    { id: "op4", title: "One Piece 4", saga: "One Piece", sagaOrder: 4 },
    { id: "op5", title: "One Piece 5", saga: "One Piece", sagaOrder: 5 },
    { id: "op9", title: "One Piece speciale", saga: "One Piece" },
    { id: "jj1", title: "Phantom Blood 1", saga: "JoJo", series: "Phantom Blood", sagaOrder: 1 },
    { id: "jj2", title: "Stardust 1", saga: "JoJo", series: "Stardust Crusaders", sagaOrder: 1 },
    { id: "jj3", title: "Stardust 2", saga: "JoJo", series: "Stardust Crusaders", sagaOrder: 2 },
    { id: "so", title: "Solo" },
    { id: "al", title: "Altro solo" },
    { id: "hb", title: "Hellboy 1", saga: "Hellboy", sagaOrder: 1 },
  ];
  const stati = { op1: "read", op2: "reading", op4: "abandoned", jj2: "reading", so: "reading", hb: "unread" };
  const gruppi = serieInLettura(libri, (id) => stati[id] || "unread");
  const per = Object.fromEntries(gruppi.map((g) => [g.nome, [...g.ids].sort().join()]));
  eq(
    "in lettura: il volume, e i non letti della sua raccolta dal suo numero in poi (anche senza numero); la serie se ce l'ha; un volume senza raccolta da solo",
    per,
    { "One Piece": "op2,op3,op5,op9", "JoJo · Stardust Crusaders": "jj2,jj3", Solo: "so" }
  );
  eq("niente in lettura, niente serie", serieInLettura(libri, () => "unread"), []);
  eq(
    "due volumi in lettura della stessa serie: dal numero piu' basso",
    [...serieInLettura([...libri].reverse(), (id) => ({ op5: "reading", op3: "reading" })[id] || "unread")[0].ids].sort().join(),
    "op3,op4,op5,op9"
  );
  // HELLBOY IN FILA (8 dicembre: «passarmi i volumi per l'ordine che ho
  // messo nell'app»): la raccolta che lo scaffale tiene in fila e' un filo
  // solo, le serie mescolate nell'ordine di lettura
  const hb = [
    { id: "o1", title: "Seed of Destruction", saga: "Hellboy", series: "Hellboy Omnibus", sagaOrder: 1 },
    { id: "b2", title: "Hollow Earth", saga: "Hellboy", series: "B.P.R.D.", sagaOrder: 2 },
    { id: "o3", title: "Strange Places", saga: "Hellboy", series: "Hellboy Omnibus", sagaOrder: 3 },
    { id: "a4", title: "The Drowning", saga: "Hellboy", series: "Abe Sapien", sagaOrder: 4 },
    { id: "o5", title: "The Wild Hunt", saga: "Hellboy", series: "Hellboy Omnibus", sagaOrder: 5 },
    { id: "b6", title: "Plague of Frogs", saga: "Hellboy", series: "B.P.R.D.", sagaOrder: 6 },
  ];
  const statiHb = { o1: "read", o3: "reading", a4: "read" };
  const inFila = (s) => s === "Hellboy";
  const fila = serieInLettura([...hb].reverse(), (id) => statiHb[id] || "unread", { inFila });
  eq("in fila: il filo e' la raccolta, dal volume in lettura, nell'ordine di lettura", fila.map((g) => [g.nome, g.ordine.join()]), [["Hellboy", "o3,o5,b6"]]);
  eq("senza la fila, la serie come prima", serieInLettura(hb, (id) => statiHb[id] || "unread").map((g) => [g.nome, g.ordine.join()]), [["Hellboy · Hellboy Omnibus", "o3,o5"]]);
  eq(
    "si preparano nell'ordine di lettura, non delle cartelle",
    inOrdineDiLettura([{ id: "b6" }, { id: "o5" }, { id: "o3" }], fila).map((f) => f.id).join(),
    "o3,o5,b6"
  );
  t.eq("la frase dice le serie e i volumi", fraseInLettura([{ nome: "One Piece", n: 3 }, { nome: "Solo", n: 1 }]), "Le serie che stai leggendo: One Piece (3 volumi), Solo (un volume).");
}
