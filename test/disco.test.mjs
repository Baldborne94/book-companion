// IL DISCO DEI LIBRI, CONTROLLATO E RIORDINATO (chiesto dal lettore: «ora su
// E:\book-companion abbiamo tutti i volumi? mi hai sistemato anche dentro le
// cartelle i file nel modo giusto per saga?»).
import { casaDi, elencaDisco, controllaDisco, riordinaDisco, fraseRiordino, rapportoDisco, vociDalDisco, schedeDalDisco, lavoriDalDisco, convertiSulDisco, fraseConvertitiDisco, CBR_CONVERTITI, cbrNeiConvertiti, svuotaConvertiti, DA_PARTE, daMettereDaParte, fraseDaParte, daRimettereAPosto, fraseRimessi, conCopieIdentiche, nomeDalTitolo } from "../src/lib/disco.js";
import { raccogliDallaCartella } from "../src/lib/raccolteDalDisco.js";
import { importaDaFuori } from "../src/lib/importBook.js";

// un disco finto: cartelle, file col loro peso, `move` facoltativo
function cartella(nome = "", { conMove = true } = {}) {
  const dentro = new Map();
  const d = {
    kind: "directory",
    name: nome,
    dentro,
    async getDirectoryHandle(n, { create = false } = {}) {
      if (!dentro.has(n)) {
        if (!create) throw Object.assign(new Error("no"), { name: "NotFoundError" });
        dentro.set(n, cartella(n, { conMove }));
      }
      return dentro.get(n);
    },
    async getFileHandle(n, { create = false } = {}) {
      if (!dentro.has(n)) {
        if (!create) throw Object.assign(new Error("no"), { name: "NotFoundError" });
        dentro.set(n, file(n, 0, d, { conMove }));
      }
      return dentro.get(n);
    },
    async removeEntry(n) {
      if (!dentro.delete(n)) throw new Error("non c'è");
    },
    async *entries() {
      for (const e of [...dentro.entries()]) yield e;
    },
  };
  return d;
}
let copie = 0;
function file(nome, peso, genitore, { conMove = true } = {}) {
  const f = {
    kind: "file",
    name: nome,
    peso,
    async getFile() {
      return { size: f.peso, stream: () => new Blob([new Uint8Array(f.peso)]).stream() };
    },
    async createWritable() {
      copie += 1;
      let n = 0;
      return new WritableStream({
        write(p) {
          n += p.length;
        },
        close() {
          f.peso = n;
        },
      });
    },
  };
  if (conMove)
    f.move = async (dir, nuovo) => {
      genitore.dentro.delete(f.name);
      f.name = nuovo;
      dir.dentro.set(nuovo, f);
      genitore = dir;
    };
  return f;
}
async function metti(radice, percorso, peso, op) {
  const pezzi = percorso.split("/");
  let c = radice;
  for (const p of pezzi.slice(0, -1)) c = await c.getDirectoryHandle(p, { create: true });
  c.dentro.set(pezzi.at(-1), file(pezzi.at(-1), peso, c, op));
}
async function voci(dir, via = "") {
  const out = [];
  for await (const [n, h] of dir.entries()) {
    if (h.kind === "directory") out.push(...(await voci(h, `${via}${n}/`)));
    else out.push(`${via}${n}:${h.peso}`);
  }
  return out;
}
const tutto = async (dir) => (await voci(dir)).sort().join(" ");

export default async (t) => {
  t.eq("la casa: tipo, saga, parte", casaDi({ saga: "JoJo's Bizarre Adventure", series: "Parte 7" }, "manga").join("/"), "Manga/JoJo's Bizarre Adventure/Parte 7");
  t.eq("un volume a sé sta nel suo tipo", casaDi({}, "libri").join("/"), "Libri");
  t.eq("la parte senza saga non fa una cartella", casaDi({ series: "Parte 7" }, "manga").join("/"), "Manga");
  t.eq("un ciclo che si chiama come la saga non si ripete", casaDi({ saga: "Hellboy", series: "hellboy" }, "fumetti").join("/"), "Fumetti/Hellboy");
  t.eq("nomi buoni per Windows", casaDi({ saga: "Batman: Year One" }, "fumetti").join("/"), "Fumetti/Batman_ Year One");

  const radice = cartella("book-companion");
  await metti(radice, "Manga/JoJo's_Bizarre_Adventure/Parte 7/Volume 20 - Love Train.cbz", 70);
  await metti(radice, "Manga/Kagurabachi 100.cbz", 10);
  await metti(radice, "Manga/Kagurabachi/Kagurabachi 101.cbz", 11);
  await metti(radice, "Fumetti/The Deluxe Edition Book/The Sandman Book 02.cbz", 20);
  await metti(radice, "Fumetti/The Sandman/The Sandman Book 02.cbz", 20);
  await metti(radice, "Fumetti/Locke & Key v06 - Alpha & Omega (2014).cbz", 30);
  await metti(radice, "Fumetti/Nessuno.cbz", 5);
  await metti(radice, "Libri/note.txt", 1);
  // il giro delle cartelle si dice mentre si fa: ogni cartella, coi file
  // trovati fin li' e il percorso (il NAS come unita' di rete e' lento)
  const giro = [];
  const file = await elencaDisco(radice, [], { onCartella: (n, trovati, dove) => giro.push(`${n}:${trovati}:${dove.join("/")}`) });
  t.eq("il giro dice ogni cartella, l'ultima e' la casa coi file tutti trovati", `${giro.length} ${giro.at(-1)}`, "9 9:7:");
  t.c("…e i conti crescono", giro.every((g, i) => i === 0 || Number(g.split(":")[0]) === i + 1));
  t.eq("si elencano i soli libri, col percorso", file.map((f) => `${f.cartelle.join("/")}|${f.nome}|${f.byte}`).sort().join(" "), "Fumetti/The Deluxe Edition Book|The Sandman Book 02.cbz|20 Fumetti/The Sandman|The Sandman Book 02.cbz|20 Fumetti|Locke & Key v06 - Alpha & Omega (2014).cbz|30 Fumetti|Nessuno.cbz|5 Manga/JoJo's_Bizarre_Adventure/Parte 7|Volume 20 - Love Train.cbz|70 Manga/Kagurabachi|Kagurabachi 101.cbz|11 Manga|Kagurabachi 100.cbz|10");

  const libri = [
    { id: "j", title: "Volume 20 - Love Train", saga: "JoJo's Bizarre Adventure", series: "Parte 7", tipo: "manga" },
    { id: "k100", title: "Kagurabachi 100", saga: "Kagurabachi", tipo: "manga" },
    { id: "k101", title: "Kagurabachi 101", saga: "Kagurabachi", tipo: "manga" },
    { id: "s", title: "The Sandman Book 02", saga: "The Sandman", tipo: "fumetti" },
    { id: "l", title: "Alpha & Omega", saga: "Locke & Key", tipo: "fumetti" },
    { id: "q", title: "Qui", tipo: "libri" },
    { id: "a", title: "Sul tablet", tipo: "libri" },
    { id: "n", title: "Perso", tipo: "libri", fileTolto: true },
  ];
  const r = controllaDisco(libri, file, { tipoDi: (b) => b.tipo, qui: (id) => id === "q" });
  const sp = Object.fromEntries(r.daSpostare.map((v) => [v.libro.id, `${v.file.cartelle.join("/")} → ${v.a.join("/")}`]));
  t.eq("JoJo dalle cartelle di Drive alla sua saga e parte", sp.j, "Manga/JoJo's_Bizarre_Adventure/Parte 7 → Manga/JoJo's Bizarre Adventure/Parte 7");
  t.eq("Kagurabachi sciolto va nella sua saga", sp.k100, "Manga → Manga/Kagurabachi");
  t.eq("il titolo ripulito si ritrova dentro il nome del file", sp.l, "Fumetti → Fumetti/Locke & Key");
  t.c("chi è già a posto non si sposta", r.aPosto.some((x) => x.libro.id === "k101") && !sp.k101);
  t.c("dei due Sandman si tiene quello a posto", r.aPosto.some((x) => x.libro.id === "s" && x.file.cartelle.join("/") === "Fumetti/The Sandman") && !sp.s);
  t.eq("e l'altro è un doppione sul disco", r.doppioni.map((f) => f.cartelle.join("/")).join(), "Fumetti/The Deluxe Edition Book");
  t.eq("dove sta chi manca", `${r.mancano.qui.map((b) => b.id)}|${r.mancano.altrove.map((b) => b.id)}|${r.mancano.nessuno.map((b) => b.id)}`, "q|a|n");
  t.eq("il file che nessuna scheda riconosce", r.senzaScheda.map((f) => f.nome).join(), "Nessuno.cbz");
  t.eq("il peso dei volumi sul disco, un doppione una volta", r.byte, 70 + 10 + 11 + 20 + 30);
  // un titolo corto o di due file non si abbina per contenimento
  const ambiguo = controllaDisco([{ id: "x", title: "Omega" }], [{ nome: "Omega Alpha.cbz", cartelle: [], byte: 1 }, { nome: "Omega Red.cbz", cartelle: [], byte: 2 }]);
  t.c("due candidati che lo coprono uguale: nessuno", ambiguo.mancano.altrove.length === 1 && ambiguo.senzaScheda.length === 2);
  const meglio = controllaDisco([{ id: "x", title: "Omega" }], [{ nome: "Alpha Omega 1.cbz", cartelle: [], byte: 1 }, { nome: "Omega Red.cbz", cartelle: [], byte: 2 }]);
  t.eq("uno lo copre meglio: quello", meglio.aPosto.concat(meglio.daSpostare).map((x) => x.file.nome).join(), "Omega Red.cbz");
  const dueSchede = controllaDisco([{ id: "x", title: "Alpha" }, { id: "y", title: "Omega" }], [{ nome: "Alpha Omega.cbz", cartelle: [], byte: 1 }]);
  t.c("un file per due schede: nessuna", dueSchede.senzaScheda.length === 1);
  // due schede dello stesso volume con case diverse: non si sposta
  const doppie = controllaDisco([{ id: "x", title: "Mort", saga: "Discworld" }, { id: "y", title: "Mort" }], [{ nome: "Mort.epub", cartelle: ["Libri", "Altro"], byte: 1 }]);
  t.c("due schede, due case: si lascia stare", !doppie.daSpostare.length && !doppie.senzaScheda.length);

  t.c("un titolo di tre lettere non si cerca dentro i nomi", controllaDisco([{ id: "x", title: "It" }], [{ nome: "It Follows.cbz", cartelle: [], byte: 1 }]).senzaScheda.length === 1);
  const unaDelleDue = controllaDisco([{ id: "x", title: "Mort", saga: "Discworld" }, { id: "y", title: "Mort" }], [{ nome: "Mort.epub", cartelle: ["Libri"], byte: 1 }]);
  t.c("nella casa di una delle due schede è a posto", unaDelleDue.aPosto.length === 1);

  // dieci volumi che su Drive si chiamavano tutti «0»: non sono copie
  const blame = controllaDisco(
    [{ id: "b1", title: "0", saga: "Blame!" }, { id: "b2", title: "0", saga: "Blame!" }],
    [
      { nome: "0.cbz", cartelle: ["Manga", "Blame!"], byte: 100 },
      { nome: "0 (2).cbz", cartelle: ["Manga", "Blame!"], byte: 200 },
      { nome: "0 (3).cbz", cartelle: ["Manga"], byte: 300 },
      { nome: "0 (4).cbz", cartelle: ["Manga"], byte: 100 },
    ],
    { tipoDi: () => "manga" }
  );
  t.eq("stesso nome, pesi diversi: volumi diversi", `${blame.aPosto.length} a posto, ${blame.daSpostare.length} da spostare`, "2 a posto, 1 da spostare");
  t.eq("stesso nome e stesso peso: quella è una copia, e resta quella fuori casa", blame.doppioni.map((f) => f.nome).join(), "0 (4).cbz");
  t.eq("il peso conta ogni volume una volta", blame.byte, 600);
  const testo = rapportoDisco(r);
  t.c("il rapporto da copiare dice tutto, coi percorsi", testo.includes("Manga / JoJo's_Bizarre_Adventure / Parte 7 -> Manga / JoJo's Bizarre Adventure / Parte 7") && testo.includes("senza file da nessuna parte (1):\n  - Perso") && testo.includes("Fumetti / Nessuno.cbz (5 byte)") && testo.includes("Copie in piu'"));

  // I NOMI VERI DEL PRIMO RAPPORTO DEL LETTORE: titolo e file scritti in due modi
  const zl = " (z-library.sk, 1lib.sk, z-lib.sk)";
  const veri = [
    { id: "h", title: "Abercrombie, Joe - The Heroes", saga: "Circle of the World" },
    { id: "s24", title: "Spawn Origins Collection Vol. 24", saga: "Spawn Origins Collection", tipo: "fumetti" },
    { id: "g", title: "Stroud, Jonathan - Bartimaeus 02 - The Golem's Eye", saga: "Bartimaeus" },
    { id: "c", title: "Belgariad 4 : Castle of Wizardry", saga: "The Belgariad" },
    { id: "law", title: "The Law: A Dresden Files Novella", saga: "Dresden Files" },
    { id: "nl", title: "Night Lords Omnibus", saga: "Warhammer 40K" },
    { id: "ty", title: "The Tyranny of Faith", saga: "Empire of the Wolf" },
    { id: "st1", title: "Shadows of Treachery", saga: "Warhammer 40K" },
    { id: "st2", title: "Shadows of Treachery", saga: "The Horus Heresy" },
  ];
  const fv = (via, byte) => {
    const p = via.split("/");
    return { cartelle: p.slice(0, -1), nome: p.at(-1), byte };
  };
  const fileVeri = [
    fv(`Libri/Circle of the World/The Heroes (Joe Abercrombie)${zl}.epub`, 10),
    fv("Fumetti/Spawn Origins Collection/Spawn Origins Collection v24 (2022) (digital) (DrVink-DCP).cbz", 24),
    fv("Fumetti/Spawn Origins Collection/Spawn Origins Collection v25 (2023) (digital) (DrVink-DCP).cbz", 25),
    fv(`Libri/Bartimaeus/The Golems Eye - Bartimaeus 02 (Stroud, Jonathan)${zl}.epub`, 11),
    fv(`Libri/The Belgariad/Castle of Wizardry (David Eddings)${zl}.epub`, 12),
    fv(`Libri/The Belgariad/Belgariad 3 Magicians Gambit (Eddings David)${zl}.epub`, 13),
    fv("Libri/Circle of the World/Abercrombie, Joe - The First Law 01 (Abercrombie, Joe).epub", 14),
    fv(`Libri/Dresden Files/The Law - Dresden Files 17.2 (Jim Butcher)${zl}.epub`, 15),
    fv("Libri/Warhammer 40K/Night Lords Omnibus (Aaron Dembski-Bowden).epub", 16),
    fv("Libri/Warhammer 40K/Night Lords Omnibus Aaron Dembski-Bowden Z-Library.epub", 16),
    fv("Libri/The Tyranny of Faith (Richard Swan).epub", 17),
    fv(`Libri/Empire of the Wolf/The Tyranny of Faith (Richard Swan)${zl}.epub`, 18),
    fv("Libri/The Horus Heresy/Shadows of Treachery (Christian Dunn [Dunn, Christian]).epub", 19),
    fv("Libri/Warhammer 40K/Shadows of Treachery (The Horus Heresy 22) (Dunn Christian Kyme Nick (Editor)).epub", 20),
    fv("Fumetti/The Sandman/The_Sandman_-_The_Deluxe_Edition_Book_03.cbz", 0),
  ];
  const rv = controllaDisco(veri, fileVeri, { tipoDi: (b) => b.tipo || "libri" });
  const di = Object.fromEntries([...rv.aPosto, ...rv.daSpostare].map((x) => [x.libro.id, x.file.nome]));
  t.eq("le parole in un altro ordine", di.h, `The Heroes (Joe Abercrombie)${zl}.epub`);
  t.eq("«Vol. 24» è «v24», e non il 25", di.s24, "Spawn Origins Collection v24 (2022) (digital) (DrVink-DCP).cbz");
  t.eq("l'apostrofo che il nome del file non ha", di.g, `The Golems Eye - Bartimaeus 02 (Stroud, Jonathan)${zl}.epub`);
  t.eq("un pezzo del titolo", di.c, `Castle of Wizardry (David Eddings)${zl}.epub`);
  t.eq("«The Law» dei Dresden, non «The First Law»", di.law, `The Law - Dresden Files 17.2 (Jim Butcher)${zl}.epub`);
  t.c("due file uguali non sono un dubbio: un volume e la sua copia", !!di.nl && rv.doppioni.some((f) => /Night Lords Omnibus Aaron/.test(f.nome)));
  t.eq("a pari parole vince il file già nella casa della scheda", di.ty, `The Tyranny of Faith (Richard Swan)${zl}.epub`);
  t.c("due schede dello stesso titolo: ognuna il file nella sua saga", /Horus Heresy 22/.test(di.st1) && /Dunn, Christian/.test(di.st2));
  const uno = (titolo, nomi) => {
    const r1 = controllaDisco([{ id: "x", title: titolo }], nomi.map((nome, i) => ({ nome, cartelle: [], byte: i + 1 })));
    return [...r1.aPosto, ...r1.daSpostare].map((x) => x.file.nome).join() || "niente";
  };
  t.eq("l'apostrofo da solo", uno("Shadow's Edge", ["Shadows Edge (Brent Weeks).epub"]), "Shadows Edge (Brent Weeks).epub");
  t.eq("«5» è «05», e non il 4", uno("Kill Six Billion Demons 5", ["Kill Six Billion Demons v04.cbz", "Kill Six Billion Demons v05.cbz"]), "Kill Six Billion Demons v05.cbz");
  t.eq("un pezzo corto («It») non basta", uno("Mort (It)", ["It (Stephen King).epub"]), "niente");
  t.eq("le targhe non contano: «digital», «ebook»", uno("Mort", ["Mort (digital) (ebook).epub", "Mort Cinder.epub"]), "Mort (digital) (ebook).epub");
  t.eq("un file da 0 byte è una copia rimasta a metà, a parte", rv.vuoti.map((f) => f.nome).join() + "|" + rv.senzaScheda.some((f) => f.byte === 0), "The_Sandman_-_The_Deluxe_Edition_Book_03.cbz|false");
  t.c("e il rapporto lo dice", /File vuoti, copie rimaste a meta' \(1\)/.test(rapportoDisco(rv)));

  // I NOMI VERI DEL RAPPORTO DOPO: 8 schede «senza file da nessuna parte» e
  // 22 file «senza scheda», in gran parte gli stessi
  const rd = controllaDisco(
    [
      { id: "el", title: "La Saga di Elric Di Melniboné", saga: "Elric Di Melniboné" },
      { id: "ka", title: "Kane. La saga", saga: "Kane" },
      { id: "pk", title: "Ma gli andoidi sognano pecore elettriche?" },
      { id: "ne", title: "Neuromancer", saga: "The Sprawl Trilogy" },
      { id: "ho", title: "The Hobbit", saga: "Tolkienverse" },
      { id: "hu", title: "The Children of Húrin with illustrations by Alan Lee", saga: "Tolkienverse" },
      { id: "ih", title: "Monsters Gonna Monster", saga: "I Hate Fairyland", sagaOrder: 10, tipo: "fumetti" },
      { id: "m1", title: "Manacled 1", saga: "Manacled" },
      { id: "m2", title: "Manacled 2", saga: "Manacled" },
      { id: "cj", title: "Carpe Jugulum", saga: "Discworld" },
      { id: "am", title: "The Amazing Maurice and His Educated Rodents", saga: "Discworld" },
      { id: "hb", title: "Hellboy Omnibus v01 - Seed of Destruction", saga: "Hellboy", tipo: "fumetti" },
      { id: "bt", title: "Batman Year One (Digital)", tipo: "fumetti" },
    ],
    [
      fv("Libri/Elric Di Melniboné/Elric. La saga (Michael Moorcock).epub", 2241901),
      fv(`Libri/Ma gli androidi sognano pecore elettriche (Philip K. Dick)${zl}.epub`, 409962),
      fv("Libri/The Sprawl Trilogy/Neuromancer (William Gibson) (2).epub", 821453),
      fv("Libri/The Sprawl Trilogy/Neuromancer (William Gibson).epub", 1878585),
      fv("Libri/Tolkienverse/The Hobbit (Tolkien, J R R).epub", 3337418),
      fv("Libri/Tolkienverse/The Hobbit (J. R. R. Tolkien).epub", 8140510),
      fv("Libri/Tolkienverse/The Children of Húrin (J. R. R. Tolkien, Christopher Tolkien).epub", 2460851),
      fv("Fumetti/I Hate Fairyland/I Hate Fairyland v10 (2026) (Collection) (Image) (Digital) (LeDuch-DCP).cbz", 149656006),
      fv("Libri/Manacled/Manacled 1.epub", 3000000),
      fv("Libri/Manacled/Manacled 1 (Senlinyu).epub", 3821653),
      fv("Libri/Discworld/Carpe Jugulum.epub", 400000),
      fv("Libri/Discworld/Carpe Jugulum - Terry Pratchett.epub", 457494),
      fv("Libri/Discworld/Pratchett, Terry - [Discworld 23] - Carpe Jugulum (2010, Corgi, 9780613277617).epub", 457494),
      fv("Libri/Discworld/The Amazing Maurice and His Educated Rodents.epub", 280000),
      fv("Libri/Discworld/The Amazing Maurice and His Educated Rod - Terry Pratchett.epub", 289587),
      fv("Fumetti/Hellboy/Hellboy Omnibus v01 - Seed of Destruction.cbr", 300000000),
      fv("Fumetti/Hellboy/Hellboy Omnibus v01 - Seed of Destruction (2018) (digital) (F) (Son of Ultron-Empire).cbz", 357537567),
      fv("Fumetti/Bone/Bone - One Volume Edition (2004 (phaze-DCP).cbz", 310253556),
    ],
    { tipoDi: (b) => b.tipo || "libri" }
  );
  const dd = Object.fromEntries([...rd.aPosto, ...rd.daSpostare].map((x) => [x.libro.id, x.file.nome]));
  t.eq("Elric: il resto del titolo sta nella cartella della saga", dd.el, "Elric. La saga (Michael Moorcock).epub");
  t.c("e «La saga» di Kane non gli ruba il file", !dd.ka && rd.mancano.altrove.some((b) => b.id === "ka"));
  const kane = controllaDisco([{ id: "ka", title: "Kane. La saga" }], [fv("Libri/Elric Di Melniboné/Elric. La saga (Michael Moorcock).epub", 1)]);
  t.c("nemmeno da solo: «La saga» non dice quale libro", kane.mancano.altrove.length === 1);
  const tutta = controllaDisco([{ id: "x", title: "Elric Di Melniboné" }], [fv("Libri/Elric Di Melniboné/Stormbringer (Michael Moorcock).epub", 1)]);
  t.c("la cartella della saga non basta: una parola piena sta nel nome", tutta.mancano.altrove.length === 1);
  const sezione = controllaDisco([{ id: "x", title: "Fumetti pazzi" }], [fv("Fumetti/Pazzi.cbz", 1)]);
  t.c("«Fumetti», «Libri», «Manga» non sono parole del file", sezione.mancano.altrove.length === 1);
  t.eq("una parola corta non si sfuma", uno("Mort Rising", ["Mart Rising.epub"]), "niente");
  t.eq("un pezzo di due lettere non è una parola tronca", uno("Rodents of Unusual Size", ["Ro of Unusual Size.epub"]), "niente");
  t.eq("i numeri non si sfumano", uno("Carpe Jugulum 9780613277617", ["Carpe Jugulum 9780613277618.epub"]), "niente");
  t.eq("due parole storte sono troppe", uno("Ma gli andoidi sognano pecore eletriche", ["Ma gli androidi sognano pecore elettriche.epub"]), "niente");
  t.eq("«andoidi» è «androidi»", dd.pk, `Ma gli androidi sognano pecore elettriche (Philip K. Dick)${zl}.epub`);
  t.eq("due edizioni con le stesse parole: il file più grande", dd.ne, "Neuromancer (William Gibson).epub");
  t.eq("anche con l'autore scritto in due modi", dd.ho, "The Hobbit (J. R. R. Tolkien).epub");
  t.eq("l'illustratore è un pezzo a sé", dd.hu, "The Children of Húrin (J. R. R. Tolkien, Christopher Tolkien).epub");
  t.eq("il volume che il nome non dice: saga e numero", dd.ih, "I Hate Fairyland v10 (2026) (Collection) (Image) (Digital) (LeDuch-DCP).cbz");
  t.c("«Manacled 2» non prende «Manacled 1»", !dd.m2);
  t.c("«(Digital)» non è un pezzo che trova un file", !dd.bt);
  const ad = Object.fromEntries(rd.altreEdizioni.map((x) => [x.file.nome, x.libro.id]));
  t.eq(
    "le altre edizioni, ognuna col suo volume",
    Object.entries(ad).map(([n, id]) => `${id}:${n.slice(0, 18)}`).sort().join(" | "),
    ["am:The Amazing Mauric", "cj:Carpe Jugulum - Te", "cj:Pratchett, Terry -", "hb:Hellboy Omnibus v0", "ho:The Hobbit (Tolkie", "m1:Manacled 1 (Senlin", "ne:Neuromancer (Willi"].join(" | ")
  );
  t.eq("e senza scheda resta solo quel che nessuna scheda copre", rd.senzaScheda.map((f) => f.nome).join(), "Bone - One Volume Edition (2004 (phaze-DCP).cbz");
  t.c("il rapporto le dice a parte, col volume", /Altre edizioni di volumi che hanno gia' il loro file \(7\):[\s\S]*Manacled 1 \(Senlinyu\)\.epub \(3821653 byte\) -> Manacled 1/.test(rapportoDisco(rd)));
  // dal terzo rapporto: il Book 01 non è un'altra edizione del Book 04
  const sandman = controllaDisco(
    [{ id: "s4", title: "The Sandman - The Deluxe Edition Book 04 (2021) (digital) (Son of Ultron-Empire)", saga: "The Sandman", tipo: "fumetti" }],
    [fv("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 04 (2021) (digital) (Son of Ultron-Empire).cbz", 4), fv("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 01 (2020) (digital) (Son of Ultron-Empire).cbz", 1)],
    { tipoDi: () => "fumetti" }
  );
  t.c("un altro numero è un altro volume, non un'altra edizione", !sandman.altreEdizioni.length && /Book 01/.test(sandman.senzaScheda.map((f) => f.nome).join()));
  // dal rapporto dopo: i numeri in lettere sono numeri
  const ksbd = controllaDisco(
    [{ id: "k3", title: "Kill Six Billion Demons - Book Three (2019) (Digital) (phillywilly-Empire)", saga: "Kill Six Billion Demons", tipo: "fumetti" }],
    [fv("Fumetti/Kill Six Billion Demons/Kill Six Billion Demons - Book Three (2019) (Digital) (phillywilly-Empire).cbz", 3), fv("Fumetti/Book Two/Kill Six Billion Demons - Book Two-027.cbz", 2)],
    { tipoDi: () => "fumetti" }
  );
  t.c("«Book Two» non è un'altra edizione del «Book Three»", !ksbd.altreEdizioni.length && /Book Two/.test(ksbd.senzaScheda.map((f) => f.nome).join()), rapportoDisco(ksbd));
  const due = controllaDisco([{ id: "s2", title: "v02 - The Deluxe Edition: Book Two", saga: "The Sandman" }], [fv("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 02 (2021).cbz", 2), fv("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 03 (2021).cbz", 3)]);
  t.eq("«Book Two» trova il «Book 02», e non il «Book 03»", [...due.aPosto, ...due.daSpostare].map((x) => x.file.nome).join(), "The Sandman - The Deluxe Edition Book 02 (2021).cbz");
  const trono = controllaDisco([{ id: "t3", title: "Il Trono di Spade - Libro Tre", saga: "Il Trono di Spade" }], [fv("Libri/Il Trono di Spade/Il Trono di Spade - Libro Tre.epub", 3), fv("Libri/Il Trono di Spade/Il Trono di Spade - Libro Due.epub", 2)]);
  t.c("anche in italiano: «Libro Due» non è un'altra edizione del «Libro Tre»", !trono.altreEdizioni.length && /Libro Due/.test(trono.senzaScheda.map((f) => f.nome).join()), rapportoDisco(trono));
  const op = controllaDisco([{ id: "op", title: "One Piece v105", saga: "One Piece", tipo: "manga" }], [fv("Manga/One Piece/One Piece v105.cbz", 105), fv("Manga/One Piece/One Piece v001.cbz", 1)], { tipoDi: () => "manga" });
  t.c("un numero in lettere dentro un nome resta un nome: «One Piece v001» non è il v105", !op.altreEdizioni.length && /v001/.test(op.senzaScheda.map((f) => f.nome).join()), rapportoDisco(op));
  // dal rapporto del 12 novembre: la firma di chi ha messo in giro il fumetto
  // («(Son of Ultron-Empire)», «GetComics.INFO») non e' un pezzo del titolo,
  // e «B.P.R.D.» e' una parola, non quattro lettere
  const bprd = controllaDisco(
    [
      { id: "wt", title: "Hellboy - Weird Tales (2022) (digital) (Son of Ultron-Empire)", saga: "Hellboy", tipo: "fumetti" },
      { id: "wt14", title: "Hellboy - Weird Tales (2014) GetComics.INFO", saga: "Hellboy", tipo: "fumetti" },
      { id: "gr5", title: "Grendel Omnibus v05 - Grendel Tales (2024, 2nd edition) (digital) (Son of Ultron-Empire)", saga: "Grendel", tipo: "fumetti" },
      { id: "b8", title: "B.P.R.D. Omnibus v08", saga: "Hellboy", tipo: "fumetti" },
      { id: "b46", title: "B.P.R.D. - 1946-1948", saga: "Hellboy", tipo: "fumetti" },
    ],
    [
      fv("Fumetti/Hellboy/Hellboy - Weird Tales (2022) (digital) (Son of Ultron-Empire).cbz", 10),
      fv("Fumetti/Hellboy/Hellboy - Weird Tales (2014) GetComics.INFO.cbz", 11),
      fv("Fumetti/Grendel/Grendel Omnibus v05 - Grendel Tales (2024, 2nd edition) (digital) (Son of Ultron-Empire).cbz", 12),
      fv("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v08 (2023) (digital) (Son of Ultron-Empire).cbz", 18),
      fv("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v01 (2022) (digital) (Son of Ultron-Empire).cbz", 13),
      fv("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v05 (2023) (digital) (F) (Son of Ultron-Empire).cbz", 15),
      fv("Fumetti/Hellboy/B.P.R.D/B.P.R.D. - 1946-1948 (2015) GetComics.INFO.cbz", 16),
    ],
    { tipoDi: () => "fumetti" }
  );
  const diB = Object.fromEntries([...bprd.aPosto, ...bprd.daSpostare].map((x) => [x.libro.id, x.file.byte]));
  t.c("la firma del gruppo non fa di un B.P.R.D. un'altra edizione di Weird Tales o di Grendel", !bprd.altreEdizioni.length, rapportoDisco(bprd));
  t.eq("B.P.R.D. Omnibus v08 trova il suo file", diB.b8, 18);
  t.eq("B.P.R.D. - 1946-1948 trova il suo file", diB.b46, 16);
  t.eq("i B.P.R.D. senza scheda restano senza scheda", bprd.senzaScheda.map((f) => f.byte).sort().join(), "13,15");
  // dal rapporto del 5 dicembre: i due «Sir Edward Grey, Witchfinder Omnibus»
  // detti altre edizioni dei «B.P.R.D. Omnibus» v01 e v02. Il punto della
  // sigla spezzava il titolo («B.P.R.D» e «Omnibus v01»), e il pezzo
  // «Omnibus v01» da solo copriva ogni omnibus col suo numero
  const witch = controllaDisco(
    [
      { id: "o1", title: "B.P.R.D. Omnibus v01", author: "Mike Mignola", saga: "Hellboy", series: "B.P.R.D. Omnibus", sagaOrder: 5, tipo: "fumetti" },
      { id: "o2", title: "B.P.R.D. Omnibus v02", author: "Mike Mignola", saga: "Hellboy", series: "B.P.R.D. Omnibus", sagaOrder: 6, tipo: "fumetti" },
    ],
    [
      fv("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v01 (2022) (digital) (Son of Ultron-Empire).cbz", 1),
      fv("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v02 (2022) (digital) (Son of Ultron-Empire).cbz", 2),
      fv("Fumetti/Hellboy/Witchfinder Omnibus/Sir Edward Grey, Witchfinder Omnibus v01 (2019) (digital) (Son of Ultron-Empire).cbz", 3),
      fv("Fumetti/Hellboy/Witchfinder Omnibus/Sir Edward Grey, Witchfinder Omnibus v02 (2021) (digital) (Son of Ultron-Empire).cbz", 4),
    ],
    { tipoDi: () => "fumetti" }
  );
  t.c("un Witchfinder Omnibus non e' un'altra edizione del B.P.R.D. Omnibus con lo stesso numero", !witch.altreEdizioni.length && witch.senzaScheda.map((f) => f.byte).sort().join() === "3,4", rapportoDisco(witch));
  t.eq("…e i B.P.R.D. Omnibus restano dei loro file", [...witch.aPosto, ...witch.daSpostare].map((x) => `${x.libro.id}:${x.file.byte}`).sort().join(), "o1:1,o2:2");
  // dal rapporto dopo: la scheda col nome della copia di Drive («v02-0053»)
  // e il file col nome vero («v02 (2022) …») sono lo stesso volume; un
  // intervallo di anni o di capitoli non e' una copia
  const drive = controllaDisco(
    [
      { id: "b2", title: "B.P.R.D. Omnibus v02-0053", saga: "Hellboy", series: "B.P.R.D. Omnibus", sagaOrder: 6, tipo: "fumetti" },
      { id: "b46", title: "B.P.R.D. - 1946-1948", saga: "Hellboy", sagaOrder: 15, tipo: "fumetti" },
      { id: "sl", title: "Solo Leveling 131-140", saga: "Solo Leveling", sagaOrder: 131, tipo: "manga" },
    ],
    [
      fv("Fumetti/Hellboy/B.P.R.D. Omnibus/B.P.R.D. Omnibus v02 (2022) (digital) (Son of Ultron-Empire).cbz", 20),
      fv("Fumetti/Hellboy/B.P.R.D/B.P.R.D. - 1946-1948 (2015) GetComics.INFO.cbz", 21),
      fv("Manga/Solo Leveling/Solo Leveling Chapters 131-140 (2024).cbz", 22),
      fv("Manga/Solo Leveling/Solo Leveling Chapters 131-135 (2024).cbz", 23),
    ],
    { tipoDi: (b) => b.tipo }
  );
  const diD = Object.fromEntries([...drive.aPosto, ...drive.daSpostare].map((x) => [x.libro.id, x.file.byte]));
  t.eq("«B.P.R.D. Omnibus v02-0053» trova «v02 (2022) …»", diD.b2, 20);
  t.eq("…e gli intervalli restano numeri: 1946-1948", diD.b46, 21);
  t.eq("…e 131-140 non e' il 131 copiato da Drive: non e' il pacchetto 131-135", diD.sl, 22);
  // dal rapporto del 13 novembre: la copia di Drive anche dopo un numero in
  // lettere, e due schede col titolo uguale che il file non sa dividere ma
  // l'autore nel nome e la cartella della saga si'
  const tredici = controllaDisco(
    [
      { id: "s4", title: "The Deluxe Edition Book Four-020", saga: "The Sandman", sagaOrder: 4, tipo: "fumetti" },
      { id: "tt", title: "The Truth", author: "Terry Pratchett", saga: "Discworld", series: "Industrial Revolution", sagaOrder: 25 },
      { id: "ttc", title: "The Truth", author: "Ryan Cahill", saga: "The Bound and the Broken", sagaOrder: 4.5, fileType: "nessuno" },
    ],
    [
      fv("Fumetti/The Sandman/The Deluxe Edition Book Four-020.cbz", 29),
      fv("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 04 (2021) (digital) (Son of Ultron-Empire).cbz", 30),
      fv("Libri/Discworld/The Truth - Terry Pratchett.epub", 31),
    ],
    { tipoDi: (b) => b.tipo || "libri" }
  );
  const diT = Object.fromEntries([...tredici.aPosto, ...tredici.daSpostare].map((x) => [x.libro.id, x.file.byte]));
  t.eq("«Book Four-020» ha il suo file col suo nome", diT.s4, 29);
  t.eq("…e il «Book 04 (2021)» e' un'altra edizione del Book Four, non un file senza scheda", tredici.altreEdizioni.map((x) => `${x.file.byte}>${x.libro.id}`).join(), "30>s4");
  t.eq("«The Truth - Terry Pratchett» nella cartella Discworld e' di Pratchett, non di Cahill", diT.tt, 31);
  t.c("…e Cahill resta senza", !diT.ttc);
  const truth = (via, altro = "Ryan Cahill") => {
    const r = controllaDisco(
      [
        { id: "tt", title: "The Truth", author: "Terry Pratchett", saga: "Discworld", series: "Industrial Revolution", sagaOrder: 25 },
        { id: "ttc", title: "The Truth", author: altro, saga: "The Bound and the Broken", sagaOrder: 4.5, fileType: "nessuno" },
      ],
      [fv(via, 31)]
    );
    return [...r.aPosto, ...r.daSpostare].map((x) => x.libro.id).join();
  };
  t.eq("…basta l'autore nel nome, anche fuori dalla cartella", truth("Libri/The Truth - Terry Pratchett.epub"), "tt");
  t.eq("…basta la cartella della saga, anche piu' in alto e senza l'autore", truth("Libri/Discworld/Vecchi/The Truth - edizione 2000.epub"), "tt");
  t.eq("…e senza ne' l'uno ne' l'altra, nel dubbio niente", truth("Libri/The Truth - edizione 2000.epub"), "");
  t.eq("…un «by» nel nome non e' l'autore «Edited by …»", truth("Libri/The Truth by Terry Pratchett.epub", "Edited by Ann Lee"), "tt");
  const soloUno = controllaDisco([{ id: "s4", title: "The Sandman - The Deluxe Edition Book 04", saga: "The Sandman" }], [fv("Fumetti/The Sandman/The Sandman - The Deluxe Edition Book 01.cbz", 1)]);
  t.c("e non prende il file del Book 01 quando il suo manca", soloUno.mancano.altrove.length === 1);
  // dal quarto rapporto: il numero della scheda è l'ordine di lettura
  const pern = controllaDisco(
    [{ id: "wd", title: "Dragonriders of Pern #03: Original 3 - The White Dragon", saga: "Dragonriders of Pern" }],
    [fv(`Libri/Dragonriders of Pern/The White Dragon (Dragonriders of Pern Book 5) (Anne McCaffrey)${zl}.epub`, 1), fv("Libri/Dragonriders of Pern/Dragonquest (Dragonriders of Pern Book 2).epub", 2)]
  );
  t.eq("il titolo vero del volume vale più del numero", [...pern.aPosto, ...pern.daSpostare].map((x) => x.file.nome).join(), `The White Dragon (Dragonriders of Pern Book 5) (Anne McCaffrey)${zl}.epub`);
  const fraDue = controllaDisco(
    [{ id: "a", title: "Alpha" }, { id: "o", title: "Omega" }],
    [fv("Fumetti/Alpha.cbz", 1), fv("Fumetti/Omega.cbz", 2), fv("Fumetti/Alpha Omega.cbz", 3)]
  );
  t.c("un'edizione che copre due volumi uguale: resta senza scheda", !fraDue.altreEdizioni.length && fraDue.senzaScheda.map((f) => f.nome).join() === "Alpha Omega.cbz");
  const saga = controllaDisco([{ id: "s", title: "Fuga", saga: "Saga", sagaOrder: 10, tipo: "fumetti" }], [fv("Fumetti/Saga/Volume 10 (2024) (digital).cbz", 1), fv("Fumetti/Saga/Volume 09 (2022) (digital).cbz", 2)], { tipoDi: () => "fumetti" });
  t.c("anche una saga che si chiama «Saga», scritta solo nella cartella", saga.aPosto.length === 1 && /Volume 10/.test(saga.aPosto[0].file.nome));
  const giaPreso = controllaDisco([{ id: "a", title: "Monsters Gonna Monster", saga: "I Hate Fairyland", sagaOrder: 10 }, { id: "b", title: "I Hate Fairyland 10" }], [fv("Fumetti/I Hate Fairyland/I Hate Fairyland v10 (2026).cbz", 1)]);
  t.c("il file già di un'altra scheda non si prende per saga e numero", giaPreso.mancano.altrove.map((b) => b.id).join() === "a");
  const suo = controllaDisco([{ id: "a", title: "Monsters Gonna Monster", saga: "I Hate Fairyland", sagaOrder: 10 }], [fv("Fumetti/I Hate Fairyland/Monsters Gonna Monster.cbz", 1), fv("Fumetti/I Hate Fairyland/I Hate Fairyland v10 (2026).cbz", 2)]);
  t.eq("chi ha già il suo file lo tiene", [...suo.aPosto, ...suo.daSpostare].map((x) => x.file.nome).join(), "Monsters Gonna Monster.cbz");
  const dueDieci = controllaDisco(
    [{ id: "x", title: "Monsters Gonna Monster", saga: "I Hate Fairyland", sagaOrder: 10 }],
    [fv("Fumetti/I Hate Fairyland/I Hate Fairyland v10 (2026).cbz", 1), fv("Fumetti/I Hate Fairyland/I Hate Fairyland #10 (2024).cbz", 2)]
  );
  t.c("due file col numero della scheda: nessuno", dueDieci.mancano.altrove.length === 1);
  const isbn = controllaDisco([{ id: "x", title: "Monsters", saga: "Discworld", sagaOrder: 23 }], [fv("Libri/Discworld/Pratchett, Terry - [Discworld 23] - Carpe Jugulum (2010, Corgi, 9780613277617).epub", 1)]);
  t.c("un altro numero nel nome (l'ISBN): nessuno", isbn.mancano.altrove.length === 1);

  // la scheda che crede perso un volume che è sul disco
  const persi = [
    { id: "p1", title: "A Time of Blood" },
    { id: "p2", title: "Morning Star", fileTolto: true },
    { id: "p3", title: "Sul tablet" },
    { id: "p4", title: "Qui" },
    { id: "p5", title: "In lettura" },
    { id: "p6", title: "Non sul disco" },
  ];
  const fp = ["A Time of Blood", "Morning Star", "Sul tablet", "Qui", "In lettura"].map((n, i) => ({ nome: `${n}.epub`, cartelle: ["Libri"], byte: i + 1 }));
  const rp = controllaDisco(persi, fp, { sullAltro: (id) => id === "p3", qui: (id) => id === "p4", leggendo: (id) => id === "p5" });
  t.eq("sul disco ma la scheda non lo sa: solo chi non ha il file qui né sul tablet e non è in lettura", rp.daSegnare.map((b) => b.id).join(), "p1");
  t.c("e il rapporto lo dice", /la scheda li crede persi \(1\):\n  - A Time of Blood/.test(rapportoDisco(rp)));

  // IMPORTARE DAL DISCO
  const sciolti = [
    { nome: "Locke & Key v01 - Welcome to Lovecraft (2008).epub", cartelle: ["Fumetti", "Locke & Key"], byte: 5 },
    { nome: "Kingdom v08v2.epub", cartelle: ["Manga", "Kingdom"], byte: 6 },
    { nome: "Elric. La saga.epub", cartelle: ["Libri", "Elric"], byte: 7 },
  ];
  const vd = vociDalDisco(sciolti);
  t.eq("dal disco: il tipo dalla sezione, un libro senza tipo", vd.map((v) => v.tipo || "-").join(), "fumetti,manga,-");
  t.eq("e un id che dice da dove", vd[0].id, "disco:Fumetti/Locke & Key/Locke & Key v01 - Welcome to Lovecraft (2008).epub");
  const preso = await importaDaFuori(vd, [{ id: "vecchia", title: "Elric. La saga", fileTolto: true }], {
    apri: () => new Blob([new Uint8Array(5)]),
    leggi: async () => ({ titolo: false, copertina: false }),
    senzaFile: (id) => id === "vecchia",
    segnato: () => false,
  });
  const dopoImport = schedeDalDisco([{ id: "vecchia", title: "Elric. La saga", fileTolto: false }, { id: "altra", title: "Altro" }], preso);
  const nuove = dopoImport.filter((b) => !["vecchia", "altra"].includes(b.id));
  t.eq("entrano le schede nuove, tutte già sul disco", nuove.map((b) => `${b.title}|${b.tipo || "-"}|${b.fileTolto}`).join(" "), "Locke & Key v01 - Welcome to Lovecraft (2008)|fumetti|true Kingdom v08v2|manga|true");
  t.c("con la saga letta dal titolo", nuove[0].saga === "Locke & Key" && nuove[0].sagaOrder === 1);
  t.c("il file che una scheda aveva perso torna a lei, e anche lei è sul disco", dopoImport.find((b) => b.id === "vecchia").fileTolto === true && !dopoImport.some((b) => b.id !== "vecchia" && b.title === "Elric. La saga"));
  t.c("le altre schede non si toccano", dopoImport.find((b) => b.id === "altra").fileTolto === undefined);

  // riordinare: con `move`, che sposta nel posto senza copiare
  copie = 0;
  const e = await riordinaDisco(r.daSpostare, { radice });
  t.eq("con move non si copia niente", copie, 0);
  t.eq("tutti spostati", e.spostati, 3);
  const dopo = await tutto(radice);
  t.c("JoJo nella sua parte", dopo.includes("Manga/JoJo's Bizarre Adventure/Parte 7/Volume 20 - Love Train.cbz:70"));
  t.c("e non più nella cartella di Drive", !dopo.includes("JoJo's_Bizarre_Adventure/Parte 7/Volume"));
  t.c("Kagurabachi 100 nella saga", dopo.includes("Manga/Kagurabachi/Kagurabachi 100.cbz:10") && !dopo.includes("Manga/Kagurabachi 100.cbz"));
  t.c("il doppione resta dov'era", dopo.includes("Fumetti/The Deluxe Edition Book/The Sandman Book 02.cbz:20"));
  t.c("e si dice", /3 volumi nella cartella della sua saga/.test(fraseRiordino(e)));

  // senza `move`: copia, peso, poi via l'originale
  const r2 = cartella("book-companion", { conMove: false });
  await metti(r2, "Manga/Kagurabachi 100.cbz", 10, { conMove: false });
  await metti(r2, "Manga/Kagurabachi/Kagurabachi 102.cbz", 12, { conMove: false });
  await metti(r2, "Manga/Kagurabachi 102.cbz", 12, { conMove: false });
  await metti(r2, "Manga/Kagurabachi/Kagurabachi 103.cbz", 99, { conMove: false });
  await metti(r2, "Manga/Kagurabachi 103.cbz", 13, { conMove: false });
  const lib2 = ["100", "102", "103"].map((n) => ({ id: n, title: `Kagurabachi ${n}`, saga: "Kagurabachi" }));
  const c2 = controllaDisco(lib2, await elencaDisco(r2), { tipoDi: () => "manga" });
  // 102: due file uguali, uno già a posto → doppione, niente da spostare
  // 103: lo stesso nome con un altro peso è un altro file, e si sposta anche lui
  t.eq("da spostare senza move", c2.daSpostare.map((v) => v.libro.id).sort().join(), "100,103");
  t.eq("e il 102 uguale a quello a posto è una copia", c2.doppioni.map((f) => f.cartelle.join("/")).join(), "Manga");
  const e2 = await riordinaDisco(c2.daSpostare, { radice: r2 });
  const dopo2 = await tutto(r2);
  t.c("copiato e tolto l'originale", dopo2.includes("Manga/Kagurabachi/Kagurabachi 100.cbz:10") && !/Manga\/Kagurabachi 100\.cbz/.test(dopo2));
  t.c("un altro file con lo stesso nome non si copre: «(2)»", dopo2.includes("Manga/Kagurabachi/Kagurabachi 103.cbz:99") && dopo2.includes("Manga/Kagurabachi/Kagurabachi 103 (2).cbz:13"));
  t.eq("e si contano", e2.spostati, 2);

  // un file con lo stesso nome e peso già nella casa: non si tocca
  const r3 = cartella("book-companion");
  await metti(r3, "Manga/Kagurabachi/Kagurabachi 104.cbz", 14);
  await metti(r3, "Manga/Altro/Kagurabachi 104.cbz", 14);
  const f3 = (await elencaDisco(r3)).find((f) => f.cartelle.includes("Altro"));
  const e3 = await riordinaDisco([{ libro: {}, file: f3, a: ["Manga", "Kagurabachi"] }], { radice: r3 });
  t.c("lo stesso volume già là: resta anche dov'era, e si dice", e3.doppioni.length === 1 && (await tutto(r3)).includes("Manga/Altro/Kagurabachi 104.cbz:14") && /era già là/.test(fraseRiordino(e3)));

  // una copia che non arriva intera non toglie l'originale
  const r4 = cartella("book-companion", { conMove: false });
  await metti(r4, "Manga/Kagurabachi 105.cbz", 15, { conMove: false });
  const f4 = (await elencaDisco(r4))[0];
  f4.handle.getFile = async () => ({ size: 15, stream: () => new Blob([new Uint8Array(3)]).stream() });
  const e4 = await riordinaDisco([{ libro: {}, file: f4, a: ["Manga", "Kagurabachi"] }], { radice: r4 });
  const dopo4 = await tutto(r4);
  t.c("copia corta: l'originale resta e la copia va via", e4.mancati.length === 1 && dopo4.includes("Manga/Kagurabachi 105.cbz:15") && !dopo4.includes("Kagurabachi/Kagurabachi 105"));
  // `move` che non riesce: si copia
  const r5 = cartella("book-companion");
  await metti(r5, "Manga/Kagurabachi 106.cbz", 16);
  const f5 = (await elencaDisco(r5))[0];
  f5.handle.move = async () => {
    throw new Error("NotSupported");
  };
  await riordinaDisco([{ libro: {}, file: f5, a: ["Manga", "Kagurabachi"] }], { radice: r5 });
  const dopo5 = await tutto(r5);
  t.c("move rifiutato: si copia", dopo5.includes("Manga/Kagurabachi/Kagurabachi 106.cbz:16") && !dopo5.includes("Manga/Kagurabachi 106.cbz"));
  // fermato
  const e6 = await riordinaDisco([{ libro: {}, file: f5, a: ["X"] }], { radice: r5, vivo: () => false });
  t.c("fermato prima: niente", e6.fermato && !e6.spostati);

  // L'ELENCO DEL DISCO CHIEDE I PESI A GRUPPI (segnalato: «ci sta mettendo
  // veramente tanto a controllare il disco», 1698 volumi): uno alla volta,
  // ogni richiesta aspetta la sua
  const rLento = cartella("book-companion");
  for (let i = 0; i < 40; i++) await metti(rLento, `Libri/Saga ${i % 4}/Volume ${String(i).padStart(2, "0")}.epub`, 10 + i);
  let inVolo = 0;
  let massimo = 0;
  const lenti = [];
  const segna = async (d) => {
    for (const h of d.dentro.values()) {
      if (h.kind === "directory") await segna(h);
      else {
        const vero = h.getFile;
        h.getFile = async () => {
          inVolo += 1;
          massimo = Math.max(massimo, inVolo);
          await new Promise((ok) => setTimeout(ok, 5));
          inVolo -= 1;
          return vero();
        };
        lenti.push(h);
      }
    }
  };
  await segna(rLento);
  const passi = [];
  const tL = Date.now();
  const elenco = await elencaDisco(rLento, [], { onFile: (n, tot) => passi.push(`${n}/${tot}`), insieme: 8 });
  const msL = Date.now() - tL;
  t.c("piu' pesi chiesti insieme, mai oltre il tetto", massimo > 1 && massimo <= 8, `massimo ${massimo}`);
  t.c("e il tempo scende: 40 richieste da 5 ms in meno di 40×5", msL < 150, `${msL} ms`);
  t.eq("ogni file col suo peso", elenco.map((f) => f.byte).join(), elenco.map((f) => 10 + Number(f.nome.slice(7, 9))).join());
  t.eq("nell'ordine delle cartelle, come prima", elenco.map((f) => `${f.cartelle.join("/")}/${f.nome}`).join("|"), [...elenco].map((f) => `${f.cartelle.join("/")}/${f.nome}`).sort((a, b) => a.localeCompare(b, "it", { numeric: true })).join("|"));
  t.eq("e dice a che punto e'", passi.at(-1), "40/40");
  t.eq("un disco vuoto: niente, e nessun giro a vuoto", (await elencaDisco(cartella("book-companion"))).length, 0);
  const rNome = cartella("book-companion");
  await metti(rNome, `Fumetti/${DA_PARTE}/Saga/Vol 1.cbz`, 5);
  await metti(rNome, `${DA_PARTE}/Fumetti/Vol 2.cbz`, 6);
  t.eq("si salta solo la cartella in cima, non una che si chiama uguale piu' giu'", (await elencaDisco(rNome)).map((f) => f.nome).join(), "Vol 1.cbz");

  // LE COPIE, MESSE DA PARTE (chiesto dal lettore col rapporto del disco: 29
  // altre edizioni e 16 copie). Si spostano, mai si cancellano, e il volume
  // collegato alla scheda non si tocca. Le altre edizioni NO: «mi hai tolto
  // libri che non dovevi togliere».
  const rDp = cartella("book-companion");
  await metti(rDp, "Fumetti/Hellboy/Hellboy Omnibus v03 - The Wild Hunt.cbz", 120);
  await metti(rDp, "Fumetti/Hellboy/Hellboy Omnibus  - The Wild Hunt v3-522.cbz", 150);
  await metti(rDp, "Libri/Discworld/Mort.epub", 5);
  await metti(rDp, "Libri/Discworld/Death/Mort.epub", 5);
  await metti(rDp, "Libri/Altro/Mort.epub", 7);
  const libP = [
    { id: "h3", title: "Hellboy Omnibus v03 - The Wild Hunt", saga: "Hellboy", fileType: "cbz", fileTolto: true },
    { id: "m", title: "Mort", saga: "Discworld", fileType: "epub", fileTolto: true },
  ];
  const rapP = controllaDisco(libP, await elencaDisco(rDp), { tipoDi: (b) => (b.fileType === "epub" ? "libri" : "fumetti") });
  const vociP = daMettereDaParte(rapP);
  const collegati = new Set([...rapP.aPosto, ...rapP.daSpostare].map((v) => v.file));
  t.c("ci sono un'altra edizione e una copia", rapP.altreEdizioni.length >= 1 && rapP.doppioni.length >= 1, rapportoDisco(rapP));
  t.eq("da parte vanno le sole copie identiche", vociP.map((v) => v.file.nome).join(), rapP.doppioni.map((f) => f.nome).join());
  t.c("mai un file collegato a una scheda", !vociP.some((v) => collegati.has(v.file)));
  t.c("con le loro cartelle sotto _Doppioni", vociP.every((v) => v.a[0] === DA_PARTE && v.a.slice(1).join("/") === v.file.cartelle.join("/")));
  const eP = await riordinaDisco(vociP, { radice: rDp });
  const dopoP = await tutto(rDp);
  const elencoP = await voci(rDp);
  t.c("l'altra edizione di Hellboy resta dov'e'", elencoP.includes("Fumetti/Hellboy/Hellboy Omnibus  - The Wild Hunt v3-522.cbz:150") && !elencoP.some((x) => x.startsWith(`${DA_PARTE}/Fumetti`)));
  t.c("la copia di Mort e' da parte", elencoP.some((x) => x.startsWith(`${DA_PARTE}/Libri/`) && x.endsWith("Mort.epub:5")));
  t.c("i volumi collegati restano dove sono", dopoP.includes("Fumetti/Hellboy/Hellboy Omnibus v03 - The Wild Hunt.cbz:120") && [...collegati].every((f) => dopoP.includes(`${[...f.cartelle, f.nome].join("/")}:${f.byte}`)));
  t.eq("niente si cancella: lo stesso numero di file", elencoP.length, 5);
  t.c("e si dice", eP.spostati === 1 && new RegExp(`Un file messo da parte in «${DA_PARTE}»`).test(fraseDaParte(eP)), fraseDaParte(eP));
  const ancora = controllaDisco(libP, await elencaDisco(rDp), { tipoDi: (b) => (b.fileType === "epub" ? "libri" : "fumetti") });
  t.eq("al controllo dopo, la copia da parte non si conta piu', l'altra edizione si'", `${ancora.doppioni.length + ancora.senzaScheda.length}|${ancora.altreEdizioni.length}`, "0|1");
  // E SI RIMETTE A POSTO quel che il «Metti da parte» di prima aveva spostato
  const rRi = cartella("book-companion");
  await metti(rRi, "Fumetti/Kill Six Billion Demons/Book Three.cbz", 30);
  await metti(rRi, `${DA_PARTE}/Fumetti/Book Two/Kill Six Billion Demons - Book Two-027.cbz`, 20);
  await metti(rRi, `${DA_PARTE}/Libri/Discworld/Mort.epub`, 5);
  await metti(rRi, "Libri/Discworld/Mort.epub", 5);
  const vociRi = await daRimettereAPosto(rRi);
  t.eq("ogni file torna nella cartella da cui era venuto", vociRi.map((v) => `${v.file.cartelle.join("/")} -> ${v.a.join("/")}`).sort().join(" | "), `${DA_PARTE}/Fumetti/Book Two -> Fumetti/Book Two | ${DA_PARTE}/Libri/Discworld -> Libri/Discworld`);
  const eRi = await riordinaDisco(vociRi, { radice: rRi });
  const dopoRi = await voci(rRi);
  t.c("il Book Two e' di nuovo fuori", dopoRi.includes("Fumetti/Book Two/Kill Six Billion Demons - Book Two-027.cbz:20") && !dopoRi.some((x) => x.includes("Book Two-027") && x.startsWith(DA_PARTE)));
  t.c("e non copre mai un file: la copia uguale resta da parte", dopoRi.includes(`${DA_PARTE}/Libri/Discworld/Mort.epub:5`) && dopoRi.includes("Libri/Discworld/Mort.epub:5"));
  t.eq("e si dice", fraseRimessi(eRi), `↩ Un file rimesso al suo posto · uno c'era già, uguale, ed è rimasto in «${DA_PARTE}»`);
  t.eq("niente in _Doppioni, niente da rimettere", (await daRimettereAPosto(cartella("book-companion"))).length, 0);
  t.c("fermato a meta' si dice", /fermato: il resto è dov'era/.test(fraseDaParte({ spostati: 1, doppioni: [], mancati: [], fermato: true })));
  t.eq("niente da parte, niente da dire", fraseDaParte({ spostati: 0, doppioni: [], mancati: [], fermato: false }), "Niente da mettere da parte");
  t.c("chi c'era gia', e chi non si e' spostato, si dice", /uno c'era già.*uno non si è spostato/.test(fraseDaParte({ spostati: 0, doppioni: [{}], mancati: [{}], fermato: false })));

  // LE COPERTINE E I CBR DAL DISCO (segnalato: «mancano ancora copertine» e
  // «ci sono file CBR che non mi fa mettere in CBZ» — i volumi spostati
  // sull'HDD non sono ne' qui ne' su Drive). I nomi sono quelli del lettore.
  // E il CBZ va nella cartella della sua saga, senza cartelle a parte
  // («ogni saga ha il suo posto dove stare»).
  const r7 = cartella("book-companion");
  await metti(r7, "Fumetti/Spawn Origins Collection/Spawn Origins Collection v29 (2024) (digital) (Son of Ultron-Empire).cbr", 40);
  await metti(r7, "Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025) (digital) (Son of Ultron-Empire).cbr", 50);
  await metti(r7, "Fumetti/Spawn Origins Collection v31 (2025) (digital) (Son of Ultron-Empire).cbr", 60);
  await metti(r7, "Fumetti/Spawn Origins Collection/Spawn Origins Collection v28 (2024) (digital) (DrVink-HD-DCP).cbz", 60);
  await metti(r7, "Fumetti/Locke & Key/Locke & Key v01 - Welcome to Lovecraft (2008) (Digital) (Zone-Empire).cbr", 30);
  const spw = (n, ext) => ({ id: `s${n}`, title: `Spawn Origins Collection v${n}`, saga: "Spawn Origins Collection", sagaOrder: n, fileType: ext, tipo: "fumetti", fileTolto: true });
  const libri7 = [spw(29, "cbr"), spw(30, "cbr"), spw(31, "cbr"), spw(28, "cbz"), { id: "lk", title: "Locke & Key v01 - Welcome to Lovecraft (2008) (Digital) (Zone-Empire)", saga: "Locke & Key", fileType: "cbr", tipo: "fumetti" }];
  const rap7 = controllaDisco(libri7, await elencaDisco(r7), { tipoDi: () => "fumetti" });
  const l7 = lavoriDalDisco(rap7, { haCopertina: (id) => id === "s28" });
  t.eq("copertine: chi non ce l'ha, col suo file", l7.copertine.map((v) => v.libro.id).sort().join(), "lk,s29,s30,s31");
  t.eq("CBR: solo le schede che stanno sul disco", l7.cbr.map((v) => v.libro.id).sort().join(), "s29,s30,s31");
  // e intanto, nella cartella del v30, un CBZ diverso con lo stesso nome
  await metti(r7, "Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025) (digital) (Son of Ultron-Empire).cbz", 7);
  const aperti = [];
  const e7 = await convertiSulDisco(l7.cbr, {
    radice: r7,
    converti: async (f) => new Blob([new Uint8Array(f.size / 10)]),
    apre: async (f) => aperti.push(f.size) > 0,
  });
  const v7 = await voci(r7);
  t.eq("tre convertiti", e7.convertiti.length, 3);
  t.c("il CBZ nella cartella della saga, col peso giusto", v7.includes("Fumetti/Spawn Origins Collection/Spawn Origins Collection v29 (2024) (digital) (Son of Ultron-Empire).cbz:4"));
  t.c("anche chi stava fuori posto: il CBZ va nella casa della scheda", v7.includes("Fumetti/Spawn Origins Collection/Spawn Origins Collection v31 (2025) (digital) (Son of Ultron-Empire).cbz:6"));
  t.c("un CBZ diverso con lo stesso nome non si copre", v7.includes("Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025) (digital) (Son of Ultron-Empire).cbz:7") && v7.includes("Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025) (digital) (Son of Ultron-Empire) (2).cbz:5"));
  t.c("i CBR convertiti se ne vanno", !v7.some((x) => /Spawn Origins Collection v(29|30|31) .*\.cbr:/.test(x)));
  t.c("nessuna cartella a parte", !v7.some((x) => x.startsWith(CBR_CONVERTITI)));
  t.eq("ogni CBZ scritto si è aperto, prima di togliere il CBR", aperti.sort().join(), "4,5,6");
  t.c("il Locke & Key fuori dal disco non si tocca", v7.includes("Fumetti/Locke & Key/Locke & Key v01 - Welcome to Lovecraft (2008) (Digital) (Zone-Empire).cbr:30"));
  t.c("la frase lo dice", /3 CBR sono diventati CBZ sul disco, nella cartella della sua saga/.test(fraseConvertitiDisco(e7)));
  // un CBZ che non si apre: via lui, il CBR resta
  const r8 = cartella("book-companion");
  await metti(r8, "Fumetti/Gamma Saga/Gamma Saga v01.cbr", 20);
  const rap8 = controllaDisco([{ id: "g", title: "Gamma Saga v01", saga: "Gamma Saga", fileType: "cbr", fileTolto: true }], await elencaDisco(r8), { tipoDi: () => "fumetti" });
  const e8 = await convertiSulDisco(lavoriDalDisco(rap8).cbr, { radice: r8, converti: async () => new Blob([new Uint8Array(2)]), apre: async () => false });
  t.c("il CBZ che non si apre si toglie, il CBR resta", e8.mancati.length === 1 && (await voci(r8)).join() === "Fumetti/Gamma Saga/Gamma Saga v01.cbr:20");
  // la conversione gia' fatta (stesso nome, stesso peso) non si rifa', e il CBR se ne va
  await metti(r8, "Fumetti/Gamma Saga/Gamma Saga v01.cbz", 2);
  const e8b = await convertiSulDisco(lavoriDalDisco(controllaDisco([{ id: "g", title: "Gamma Saga v01", saga: "Gamma Saga", fileType: "cbr", fileTolto: true }], (await elencaDisco(r8)).filter((f) => f.nome.endsWith(".cbr")), { tipoDi: () => "fumetti" })).cbr, { radice: r8, converti: async () => new Blob([new Uint8Array(2)]) });
  t.c("la conversione già fatta non si rifà", e8b.convertiti.length === 1 && (await voci(r8)).join() === "Fumetti/Gamma Saga/Gamma Saga v01.cbz:2");
  // un CBZ che c'era gia' e non si apre non e' nostro: non si cancella
  await metti(r8, "Fumetti/Gamma Saga/Gamma Saga v02.cbr", 20);
  await metti(r8, "Fumetti/Gamma Saga/Gamma Saga v02.cbz", 2);
  const g2 = lavoriDalDisco(controllaDisco([{ id: "g2", title: "Gamma Saga v02", saga: "Gamma Saga", fileType: "cbr", fileTolto: true }], (await elencaDisco(r8)).filter((f) => f.nome.endsWith(".cbr")), { tipoDi: () => "fumetti" })).cbr;
  await convertiSulDisco(g2, { radice: r8, converti: async () => new Blob([new Uint8Array(2)]), apre: async () => false });
  t.c("il CBZ che c'era già resta, anche se non si apre", (await voci(r8)).includes("Fumetti/Gamma Saga/Gamma Saga v02.cbz:2") && (await voci(r8)).includes("Fumetti/Gamma Saga/Gamma Saga v02.cbr:20"));
  // il CBR che il disco non lascia togliere resta accanto al suo CBZ, e si dice
  const fermo = g2.map((v) => ({ ...v, file: { ...v.file, dir: Object.assign(Object.create(v.file.dir), { removeEntry: async () => { throw new Error("no"); } }) } }));
  const e8c = await convertiSulDisco(fermo, { radice: r8, converti: async () => new Blob([new Uint8Array(2)]) });
  t.c("il CBR rimasto si dice", e8c.convertiti[0]?.cbrTenuto && /un CBR è rimasto accanto al suo CBZ/.test(fraseConvertitiDisco(e8c)));
  // un «.cbr» che dentro e' uno ZIP si copia col nome giusto, senza convertire
  const r9 = cartella("book-companion");
  await metti(r9, "Fumetti/Zeta Saga/Zeta Saga v01.cbr", 9);
  const rap9 = controllaDisco([{ id: "z", title: "Zeta Saga v01", saga: "Zeta Saga", fileType: "cbr", fileTolto: true }], await elencaDisco(r9), { tipoDi: () => "fumetti" });
  let chiamata = false;
  await convertiSulDisco(lavoriDalDisco(rap9).cbr, { radice: r9, eZip: async () => true, converti: async () => (chiamata = true) });
  t.c("uno ZIP non si converte", !chiamata && (await voci(r9)).join() === "Fumetti/Zeta Saga/Zeta Saga v01.cbz:9");
  // una conversione che fallisce e' di quel volume
  const r10 = cartella("book-companion");
  await metti(r10, "Fumetti/Alpha Saga/Alpha Saga v01.cbr", 9);
  await metti(r10, "Fumetti/Alpha Saga/Alpha Saga v02.cbr", 9);
  const rap10 = controllaDisco([{ id: "a1", title: "Alpha Saga v01", saga: "Alpha Saga", fileType: "cbr", fileTolto: true }, { id: "a2", title: "Alpha Saga v02", saga: "Alpha Saga", fileType: "cbr", fileTolto: true }], await elencaDisco(r10), { tipoDi: () => "fumetti" });
  const e10 = await convertiSulDisco(lavoriDalDisco(rap10).cbr, { radice: r10, converti: async (f) => { if (f.size === 9 && !e10ok.length) { e10ok.push(1); throw new Error("rotto"); } return new Blob([new Uint8Array(1)]); } });
  t.c("un intoppo è di quel volume, l'altro si converte", e10.mancati.length === 1 && e10.convertiti.length === 1);
  t.c("e il CBR rotto resta dov'era", (await voci(r10)).filter((x) => x.startsWith("Fumetti/Alpha Saga/") && x.endsWith(".cbr:9")).length === 1);
  const e11 = await convertiSulDisco(lavoriDalDisco(rap10).cbr, { radice: r10, vivo: () => false, converti: async () => new Blob([]) });
  t.c("fermato prima: niente", e11.fermato && !e11.convertiti.length);
  // fermato mentre convertiva: il CBZ non si scrive
  let giri = 0;
  const r12 = cartella("book-companion");
  await metti(r12, "Fumetti/Beta Saga/Beta Saga v01.cbr", 9);
  const rap12 = controllaDisco([{ id: "b1", title: "Beta Saga v01", saga: "Beta Saga", fileType: "cbr", fileTolto: true }], await elencaDisco(r12), { tipoDi: () => "fumetti" });
  const e12 = await convertiSulDisco(lavoriDalDisco(rap12).cbr, { radice: r12, vivo: () => giri++ < 1, converti: async () => new Blob([new Uint8Array(3)]) });
  t.c("fermato a conversione finita: niente scritto", e12.fermato && !(await voci(r12)).some((x) => x.endsWith(".cbz:3")));
  // il CBZ scritto corto non resta, e il CBR nemmeno se ne va
  const corto = { size: 10, stream: () => new Blob([new Uint8Array(1)]).stream() };
  const e13 = await convertiSulDisco(lavoriDalDisco(rap12).cbr, { radice: r12, converti: async () => corto });
  t.c("un CBZ col peso sbagliato si toglie", e13.mancati.length === 1 && (await voci(r12)).join() === "Fumetti/Beta Saga/Beta Saga v01.cbr:9");

  // LA CARTELLA «CBR CONVERTITI» DI QUEL GIORNO SI SVUOTA: via i CBR il cui
  // CBZ sta gia' sul disco; chi non ce l'ha resta, e la cartella solo vuota se ne va
  const r14 = cartella("book-companion");
  await metti(r14, `${CBR_CONVERTITI}/Fumetti/Spawn Origins Collection/Spawn Origins Collection v29 (2024).cbr`, 40);
  await metti(r14, `${CBR_CONVERTITI}/Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025).cbr`, 50);
  await metti(r14, "Fumetti/Spawn Origins Collection/Spawn Origins Collection v29 (2024).cbz", 4);
  const c14 = await cbrNeiConvertiti(r14, await elencaDisco(r14));
  t.eq("col suo CBZ uno, senza uno", `${c14.conCbz.map((f) => f.nome).join()}|${c14.senza.map((f) => f.nome).join()}|${c14.byte}`, "Spawn Origins Collection v29 (2024).cbr|Spawn Origins Collection v30 (2025).cbr|40");
  const s14 = await svuotaConvertiti(c14, r14);
  t.c("tolto il CBR col CBZ, l'altro resta, e la cartella pure", s14.tolti === 1 && s14.restano === 1 && (await voci(r14)).includes(`${CBR_CONVERTITI}/Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025).cbr:50`));
  await metti(r14, "Fumetti/Spawn Origins Collection/Spawn Origins Collection v30 (2025).cbz", 5);
  const s14b = await svuotaConvertiti(await cbrNeiConvertiti(r14, await elencaDisco(r14)), r14);
  t.c("vuota, la cartella se ne va", s14b.tolti === 1 && !s14b.restano && !(await voci(r14)).some((x) => x.startsWith(CBR_CONVERTITI)) && !r14.dentro.has(CBR_CONVERTITI));
  t.eq("senza la cartella, niente da dire", await cbrNeiConvertiti(cartella("book-companion"), []), null);

  // IL RAPPORTO DEL PRIMO DICEMBRE, coi nomi veri del lettore
  const r15 = cartella("book-companion");
  await metti(r15, "#recycle/Manga/Kagurabachi/Kagurabachi 066.cbz", 66);
  await metti(r15, "#recycle/Manga/Kagurabachi/Kagurabachi 999.cbz", 99);
  await metti(r15, "#recycle/Libri/Tolkienverse/The Hobbit (J.R.R. TOLKIEN) (z-library.sk, 1lib.sk, z-lib.sk).epub", 0);
  await metti(r15, "Manga/Kagurabachi/@eaDir/Kagurabachi 067.cbz", 67);
  await metti(r15, "Manga/Kagurabachi/Kagurabachi 065.cbz", 65);
  await metti(r15, "Libri/Circle of the World/The First Law Standalones/Abercrombie, Joe - The Heroes.epub", 101);
  await metti(r15, "Libri/Circle of the World/The First Law Trilogy/Abercrombie, Joe - The First Law 01.epub", 102);
  await metti(r15, "Libri/The Age of Madness/The First Law Trilogy/The Blade Itself (Joe Abercrombie) (z-library.sk, 1lib.sk, z-lib.sk).epub", 103);
  await metti(r15, "Fumetti/Hellboy/Hellboy Universe - The Secret Histories v01 (2025) (digital) (Son of Ultron-Empire).cbz", 201);
  await metti(r15, "Fumetti/Hellboy Universe - The Secret Histories v02 (2026) (digital) (Son of Ultron-Empire).cbz", 202);
  await metti(r15, "Fumetti/Kill Six Billion Demons/Kill Six Billion Demons - Book Three.cbz", 303);
  await metti(r15, "Fumetti/Kill Six Billion Demons/Kill Six Billion Demons - Book Four (2021) (Digital) (phillywilly-Empire).cbz", 304);
  await metti(r15, "Libri/The Horus Heresy/Shadows of Treachery (Christian Dunn [Dunn, Christian]).epub", 401);
  await metti(r15, "Libri/Warhammer 40K/The Horus Heresy/Shadows of Treachery (The Horus Heresy 22) (Dunn Christian Kyme Nick (Editor)).epub", 402);
  for (const n of [1, 2, 3, 10]) await metti(r15, `Manga/Blame!/0 (${n}).cbz`, 500 + n);
  const f15 = await elencaDisco(r15);
  t.c("il cestino del NAS e le miniature non si guardano", !f15.some((f) => f.cartelle.some((c) => c.startsWith("#") || c.startsWith("@"))));
  const l15 = [
    { id: "k65", title: "Kagurabachi 065", saga: "Kagurabachi", tipo: "manga" },
    { id: "k66", title: "Kagurabachi 066", saga: "Kagurabachi", tipo: "manga", fileTolto: true },
    { id: "her", title: "Abercrombie, Joe - The Heroes", author: "Joe Abercrombie", saga: "Circle of the World", series: "The First Law Standalones" },
    { id: "fl1", title: "Abercrombie, Joe - The First Law 01", author: "Joe Abercrombie", saga: "Circle of the World", series: "The First Law Trilogy" },
    { id: "sh", title: "Hellboy Universe - The Secret Histories", saga: "Hellboy", tipo: "fumetti" },
    { id: "k3", title: "Kill Six Billion Demons - Book Three", saga: "Kill Six Billion Demons", tipo: "fumetti" },
    { id: "k4", title: "Book Four", saga: "Kill Six Billion Demons", tipo: "fumetti", fileTolto: true },
    { id: "st1", title: "Shadows of Treachery", author: "Christian Dunn", saga: "Warhammer 40K", series: "The Horus Heresy", fileTolto: true },
    { id: "st2", title: "Shadows of Treachery", author: "Dunn Christian Kyme Nick", saga: "Warhammer 40K", series: "The Horus Heresy", fileTolto: true },
    ...[1, 2, 3, 10].map((n) => ({ id: `b${n}`, title: `Vol.${n}`, saga: "Blame!", tipo: "manga", fileTolto: true })),
  ];
  const r15r = controllaDisco(l15, f15, { tipoDi: (b) => b.tipo || "libri" });
  const fileDi = (id) => [...r15r.aPosto, ...r15r.daSpostare].filter((v) => v.libro.id === id).map((v) => v.file.nome).join();
  const nomi = (fs) => fs.map((f) => f.nome);
  t.c("Kagurabachi dal cestino non si riordina: manca, e si dice", !r15r.daSpostare.some((v) => v.libro.id === "k66") && r15r.mancano.nessuno.some((b) => b.id === "k66"));
  t.c("…e il file del cestino non e' «senza scheda», ne' il vuoto un vuoto", !nomi(r15r.senzaScheda).includes("Kagurabachi 999.cbz") && !r15r.vuoti.length);
  t.eq("The Heroes ha il suo file", fileDi("her"), "Abercrombie, Joe - The Heroes.epub");
  t.c("The Blade Itself non e' un'altra edizione di The Heroes", !r15r.altreEdizioni.some((x) => x.file.nome.startsWith("The Blade Itself")) && nomi(r15r.senzaScheda).some((n) => n.startsWith("The Blade Itself")));
  t.eq("la scheda delle Secret Histories ha il v01", fileDi("sh"), "Hellboy Universe - The Secret Histories v01 (2025) (digital) (Son of Ultron-Empire).cbz");
  t.c("…e il v02 e' un altro volume, senza scheda", nomi(r15r.senzaScheda).some((n) => n.includes("Secret Histories v02")) && !r15r.altreEdizioni.some((x) => x.file.nome.includes("v02")));
  t.eq("«Book Four» trova il suo file con la saga", fileDi("k4"), "Kill Six Billion Demons - Book Four (2021) (Digital) (phillywilly-Empire).cbz");
  t.eq("…e il Book Three resta il suo", fileDi("k3"), "Kill Six Billion Demons - Book Three.cbz");
  t.c("le due schede di Shadows of Treachery prendono lo stesso file", fileDi("st1").startsWith("Shadows of Treachery") && !r15r.mancano.nessuno.some((b) => b.id.startsWith("st")));
  t.c("…e l'altro e' un'altra edizione, non senza scheda", r15r.altreEdizioni.some((x) => x.libro.title === "Shadows of Treachery") && !nomi(r15r.senzaScheda).some((n) => n.startsWith("Shadows")));
  // com'e' davvero sul NAS: la scheda ha il file senza numero, il v02 e' un altro volume
  const r16 = controllaDisco(
    [{ id: "sh", title: "Hellboy Universe - The Secret Histories", saga: "Hellboy" }, { id: "thud", title: "Thud!", saga: "Discworld", series: "City Watch" }],
    [
      { cartelle: ["Fumetti", "Hellboy"], nome: "Hellboy Universe - The Secret Histories (2021) (digital) (Son of Ultron-Empire).cbz", byte: 418 },
      { cartelle: ["Fumetti", "Hellboy"], nome: "Hellboy Universe - The Secret Histories v02 (2026) (digital) (Son of Ultron-Empire).cbz", byte: 3477 },
      { cartelle: ["Libri", "Discworld", "City Watch"], nome: "Thud! - Terry Pratchett.epub", byte: 600 },
      { cartelle: ["Libri", "Discworld", "City Watch"], nome: "Pratchett, Terry - [Discworld 34] - Thud! (2006, HarperTorch, 9780060815318).epub", byte: 630 },
    ],
    { tipoDi: () => "fumetti" }
  );
  t.c("Secret Histories: il v02 accanto al file senza numero e' senza scheda", r16.senzaScheda.some((f) => f.nome.includes(" v02 ")) && !r16.altreEdizioni.some((x) => x.file.nome.includes(" v02 ")));
  t.c("…ma «[Discworld 34] - Thud!» resta un'altra edizione di Thud!", r16.altreEdizioni.some((x) => x.libro.id === "thud" && x.file.nome.includes("[Discworld 34]")));
  t.eq("i BLAME! «Vol.n» trovano «0 (n)»", [1, 2, 3, 10].map((n) => fileDi(`b${n}`)).join(" "), "0 (1).cbz 0 (2).cbz 0 (3).cbz 0 (10).cbz");
  t.c("…e stanno gia' a casa loro", [1, 2, 3, 10].every((n) => r15r.aPosto.some((v) => v.libro.id === `b${n}`)));

  // L'AUTORE DI UN ALTRO LIBRO NEL NOME DEL FILE (dal lettore, 4 dicembre):
  // il «Legacies of Betrayal» di Erikson non e' l'antologia dell'Eresia
  {
    const eresia = { id: "lob", title: "Legacies of Betrayal", author: "Various", saga: "Warhammer 40K", series: "The Horus Heresy", sagaOrder: 31, fileType: "epub" };
    const gardens = { id: "gm", title: "Gardens of the Moon", author: "Erikson, Steven", saga: "Malazan universe", fileType: "epub" };
    const witness = fv("Libri/Malazan universe/Witness/Malazan 28 - The Tales of Witness 03 - Legacies of Betrayal (UK) (Steven Erikson) (z-library.sk, 1lib.sk, z-lib.sk).epub", 3197);
    const suo = fv("Libri/Warhammer 40K/The Horus Heresy/Legacies of Betrayal.epub", 5000);
    const solo = controllaDisco([eresia, gardens], [witness]);
    t.c("un file che nomina un altro autore della biblioteca non e' il file della scheda omonima", solo.senzaScheda.includes(witness) && !solo.daSpostare.length, rapportoDisco(solo));
    const conSuo = controllaDisco([eresia, gardens], [suo, witness]);
    t.c("…ne' un'altra edizione di lei", conSuo.senzaScheda.includes(witness) && !conSuo.altreEdizioni.length, rapportoDisco(conSuo));
    const stesso = controllaDisco([{ ...eresia, author: "Steven Erikson" }, gardens], [witness]);
    t.c("con lo stesso autore (scritto in un altro ordine) e' suo", stesso.daSpostare.some((v) => v.libro.id === "lob" && v.file === witness), rapportoDisco(stesso));
    const senzaAutore = controllaDisco([{ ...eresia, author: "" }, gardens], [witness]);
    t.c("senza autore sulla scheda decide il titolo, come prima", senzaAutore.daSpostare.some((v) => v.file === witness), rapportoDisco(senzaAutore));
    // ma l'antologia nomina piu' autori, e resta dell'antologia (il rapporto
    // del 5 dicembre: «Legacies of Betrayal» e «War Without End» dell'Eresia
    // senza file, e i loro file senza scheda)
    const autori = ["Chris Wraight", "John French", "Guy Haley", "Nick Kyme", "David Annandale"].map((a, i) => ({ id: `a${i}`, title: `Romanzo ${i}`, author: a, fileType: "epub" }));
    const wwe = { ...eresia, id: "wwe", title: "War Without End", sagaOrder: 37 };
    const antologie = [fv("Libri/Warhammer 40K/The Horus Heresy/Legacies of Betrayal (SSC) (Chris Wraight, John French, Guy Haley etc.).epub", 4483281), fv("Libri/Warhammer 40K/The Horus Heresy/War Without End (Haley Guy Annandale David Kyme Nick).epub", 5671219)];
    const ra = controllaDisco([eresia, wwe, gardens, ...autori], [...antologie, witness]);
    t.eq("un file che nomina piu' autori della biblioteca e' l'antologia", ra.aPosto.filter((v) => ["lob", "wwe"].includes(v.libro.id)).map((v) => `${v.libro.id}:${v.file.byte}`).sort().join(), "lob:4483281,wwe:5671219");
    t.c("…e quello di Erikson resta senza scheda", ra.senzaScheda.includes(witness) && !ra.altreEdizioni.length, rapportoDisco(ra));
  }

  // IL VOLUME DELLA GUIDA E IL NUMERO DELLA SCHEDA (dal rapporto del 5
  // dicembre: «The Blade Itself» e «Malazan Empire Book 03 - Memories of
  // Ice» senza scheda, e le schede c'erano)
  {
    const prima = { id: "fl", title: "Abercrombie, Joe - The First Law 01", author: "Abercrombie, Joe", saga: "Circle of the World", series: "The First Law Trilogy", sagaOrder: 1, fileType: "epub" };
    const blade = fv(`Libri/The Age of Madness/The First Law Trilogy/The Blade Itself (Joe Abercrombie)${zl}.epub`, 1855069);
    const suo = fv("Libri/Circle of the World/The First Law Trilogy/Abercrombie, Joe - The First Law 01.epub", 900000);
    const di = (r, id) => [...r.aPosto, ...r.daSpostare].filter((x) => x.libro.id === id).map((x) => x.file.nome).join();
    t.eq("la scheda col titolo storto prende il file del suo volume della guida", di(controllaDisco([prima], [blade]), "fl"), blade.nome);
    const due = controllaDisco([prima], [suo, blade]);
    t.c("…e col suo file e' un'altra edizione", due.altreEdizioni.some((x) => x.libro.id === "fl" && x.file === blade) && !due.senzaScheda.length, rapportoDisco(due));
    const senzaAutore = fv("Libri/The First Law Trilogy/The Blade Itself.epub", 5);
    t.c("senza una parola dell'autore nel nome no", controllaDisco([prima], [senzaAutore]).senzaScheda.includes(senzaAutore));
    t.c("un altro numero no", controllaDisco([{ ...prima, sagaOrder: 2 }], [blade]).senzaScheda.includes(blade));
    t.c("un'altra serie no", controllaDisco([{ ...prima, series: "The Age of Madness" }], [blade]).senzaScheda.includes(blade));
    const gemelle = controllaDisco([prima, { ...prima, id: "fl2" }], [blade]);
    t.c("due gemelle prendono lo stesso file", di(gemelle, "fl") === blade.nome && !Object.values(gemelle.mancano).flat().length, rapportoDisco(gemelle));
    const altraCopia = fv(`Libri/The First Law Trilogy/The Blade Itself (Joe Abercrombie).epub`, 1700000);
    const dueFile = controllaDisco([prima], [blade, altraCopia]);
    t.c("due file per la scheda senza il suo: nel dubbio niente", !di(dueFile, "fl") && dueFile.senzaScheda.length === 2, rapportoDisco(dueFile));
    const giusta = { id: "bi", title: "The Blade Itself", saga: "Circle of the World", fileType: "epub" };
    const preso = controllaDisco([giusta, prima], [blade]);
    t.c("un file gia' preso dal titolo non va anche alla scheda storta", di(preso, "bi") === blade.nome && !di(preso, "fl"), rapportoDisco(preso));
    t.c("una scheda in dubbio fra due no", controllaDisco([prima, { ...prima, id: "fl2", title: "First Law, Book One" }], [blade]).senzaScheda.includes(blade));

    const ghiaccio = { id: "mi", title: "Memories Of Ice", author: "Steven Erikson", saga: "Malazan Universe", series: "Malazan Book of the Fallen", sagaOrder: 3, fileType: "epub" };
    const suoGhiaccio = fv("Libri/Malazan Universe/Malazan Book of the Fallen/Malazan 03 - Memories of Ice (Steven Erikson).epub", 1);
    const empire = fv("Libri/Malazan Book of the Fallen/Malazan Empire Book 03 - Memories of Ice (Erikson, Steven).epub", 1846488);
    const rg = controllaDisco([ghiaccio], [suoGhiaccio, empire]);
    t.c("«Book 03» accanto a un file senza numero, scheda numero 3: altra edizione", rg.altreEdizioni.some((x) => x.file === empire), rapportoDisco(rg));
    const quarto = fv("Libri/Malazan Book of the Fallen/Malazan Empire Book 04 - Memories of Ice (Erikson, Steven).epub", 7);
    t.c("…«Book 04» resta un altro volume", controllaDisco([ghiaccio], [suoGhiaccio, quarto]).senzaScheda.includes(quarto));
    const inferno = { id: "hh", title: "Hellboy in Hell", saga: "Hellboy", sagaOrder: 28, fileType: "cbz" };
    const v01 = fv("Fumetti/Hellboy/Hellboy in Hell v01 (2014) (digital).cbz", 4);
    t.c("le forme di Hellboy dicono l'ordine di lettura, non il volume", controllaDisco([inferno], [fv("Fumetti/Hellboy/Hellboy in Hell.cbz", 3), v01]).altreEdizioni.some((x) => x.file === v01));
    const muta = { id: "th", title: "Toll The Hounds", author: "Steven Erikson", saga: "Malazan Universe", series: "Malazan Book of the Fallen", sagaOrder: 10, fileType: "epub" };
    const otto = fv("Libri/Malazan Book of the Fallen/Malazan Empire Book 08 - Toll the Hounds (Erikson, Steven).epub", 9);
    const rt = controllaDisco([muta], [fv("Libri/Malazan Universe/Malazan Book of the Fallen/Toll the Hounds.epub", 8), otto]);
    t.c("col posto nel mondo sulla scheda conta il numero della guida", rt.altreEdizioni.some((x) => x.file === otto), rapportoDisco(rt));
  }

  // LA SERIE DENTRO UN GRUPPO (il lettore, 5 dicembre: «a me sembra giusto
  // che i libri vadano sotto Inquisition»): «Warhammer 40K / The Inquisition
  // / Bequin» non e' fuori posto per una scheda della serie «Bequin»
  {
    const pariah = { id: "par", title: "Pariah", author: "Dan Abnett", saga: "Warhammer 40K", series: "Bequin", sagaOrder: 1, fileType: "epub" };
    const sotto = fv("Libri/Warhammer 40K/The Inquisition/Bequin/Pariah.epub", 900);
    const r = controllaDisco([pariah], [sotto]);
    t.eq("la serie un livello sotto un gruppo non si sposta", `${r.aPosto.length} ${r.daSpostare.length}`, "1 0");
    t.eq("…e si propone gruppo e parte", r.daRaccogliere.map((v) => `${v.ciclo} · ${v.parte}`).join(), "The Inquisition · Bequin");
    const dopo = raccogliDallaCartella([pariah], r.daRaccogliere)[0];
    t.eq("che il tocco scrive: il gruppo e' la serie, la serie la parte", `${dopo.series} / ${dopo.parte}`, "The Inquisition / Bequin");
    const casa = controllaDisco([dopo], [sotto]);
    t.eq("…e allora e' a casa, senza proposte", `${casa.aPosto.length} ${casa.daSpostare.length} ${casa.daRaccogliere.length}`, "1 0 0");
    const altrove = controllaDisco([pariah], [fv("Libri/Warhammer 40K/The Inquisition/Ravenor/Pariah.epub", 900)]);
    t.eq("un'altra serie sotto il gruppo resta fuori posto", altrove.daSpostare.map((v) => v.a.join("/")).join(), "Libri/Warhammer 40K/Bequin");
    const altraSaga = controllaDisco([pariah], [fv("Libri/Altro/The Inquisition/Bequin/Pariah.epub", 900)]);
    t.eq("…e cosi' sotto un'altra raccolta", altraSaga.daSpostare.length, 1);
    const altroTipo = controllaDisco([pariah], [fv("Fumetti/Warhammer 40K/The Inquisition/Bequin/Pariah.epub", 900)]);
    t.eq("…o fra i fumetti", altroTipo.daSpostare.length, 1);
    const aParte = controllaDisco([pariah], [fv("Libri/Warhammer 40K/_Vecchi/Bequin/Pariah.epub", 900)]);
    t.eq("…o in una cartella col «_» davanti, che non e' una serie", aParte.daSpostare.length, 1);
  }
  // IL RAPPORTO DEL 5 DICEMBRE, SISTEMATO (il lettore: «sistemiamo i messaggi
  // del controllo»): l'abbinamento proposto, le schede da eliminare, le
  // copie identiche con un altro nome
  {
    const elric = { id: "el", title: "La Saga di Elric Di Melniboné", author: "Michael Moorcock", fileType: "epub", fileTolto: true };
    const kane = { id: "ka", title: "Kane. La saga", author: "Karl Edward Wagner", fileType: "epub", fileTolto: true };
    const fe = fv("Libri/Elric. La saga (Michael Moorcock).epub", 2241901);
    const r = controllaDisco([elric, kane], [fe, fv("Libri/Kane. La saga.epub", 5)]);
    t.eq("Elric: la scheda e il file si propongono insieme, col nome dal titolo e la casa della scheda", r.daAbbinare.map((x) => `${x.libro.id}:${x.file.byte}:${x.nome}:${x.a.join("/")}`).join(), "el:2241901:La Saga di Elric Di Melniboné.epub:Libri");
    t.c("…e non stanno piu' fra i mancanti e i file senza scheda", !r.mancano.nessuno.includes(elric) && !r.senzaScheda.includes(fe) && !r.daEliminare.includes(elric), rapportoDisco(r));
    t.c("…e il rapporto lo dice", /Forse e' il suo file.*\n.*Elric\. La saga.*-> La Saga di Elric/.test(rapportoDisco(r)));
    t.eq("senza autore sulla scheda niente", controllaDisco([{ ...elric, author: "" }], [fe]).daAbbinare.length, 0);
    t.eq("le parole del titolo stanno nel nome, non nelle cartelle", controllaDisco([elric], [fv("Libri/Elric/La saga (Michael Moorcock).epub", 3)]).daAbbinare.length, 0);
    t.eq("con un autore che il nome del file non dice, niente", controllaDisco([{ ...elric, author: "Neil Gaiman" }], [fe]).daAbbinare.length, 0);
    t.eq("due file possibili: nel dubbio niente", controllaDisco([elric], [fe, fv("Libri/Elric, il negromante (Michael Moorcock).epub", 7)]).daAbbinare.length, 0);
    t.eq("due schede per un file: nel dubbio niente", controllaDisco([elric, { ...elric, id: "el2", title: "Elric il ladro di anime" }], [fe]).daAbbinare.length, 0);
    t.eq("un numero diverso e' un altro volume", controllaDisco([{ id: "k66", title: "La spada di Kagurabachi 066", author: "Takeru Hokazono", fileType: "cbz", fileTolto: true }], [fv("Manga/Kagurabachi/Kagurabachi v05 (Takeru Hokazono).cbz", 9)]).daAbbinare.length, 0);
    t.eq("…e lo stesso numero si propone", controllaDisco([{ id: "k5", title: "La spada di Kagurabachi 5", author: "Takeru Hokazono", fileType: "cbz", fileTolto: true }], [fv("Manga/Kagurabachi/Kagurabachi v05 (Takeru Hokazono).cbz", 9)]).daAbbinare.length, 1);
    t.eq("un autore di parole corte non basta", controllaDisco([{ id: "my", title: "Sorgo rosso", author: "Mo Yan", fileType: "epub", fileTolto: true }], [fv("Libri/Il sorgo di Mo.epub", 9)]).daAbbinare.length, 0);
    t.eq("il nome dal titolo e' buono per Windows e tiene l'estensione", nomeDalTitolo("Batman: Year One", "x (2).CBZ"), "Batman_ Year One.CBZ");

    const capitoli = ["066", "067"].map((n) => ({ id: `k${n}`, title: `Kagurabachi ${n}`, saga: "Kagurabachi", fileType: "cbz", fileTolto: true }));
    const voluto = { id: "jj17", title: "Volume 17", saga: "JoJo's Bizarre Adventure", fileType: "nessuno", fileTolto: true };
    const altrove = { id: "alt", title: "Mort", fileType: "epub", fileTolto: true };
    const d = controllaDisco([...capitoli, voluto, altrove], [], { sullAltro: (id) => id === "alt" });
    t.eq("da eliminare: le schede che un file l'avevano e non l'hanno piu' da nessuna parte", d.daEliminare.map((b) => b.id).join(), "k066,k067");
    t.c("…mai un segnaposto fatto apposta, mai una che l'altro dispositivo ha", d.mancano.nessuno.includes(voluto) && d.mancano.nessuno.includes(altrove));

    // le copie identiche con un altro nome: stesso peso e stessa impronta
    const carpe = { id: "cj", title: "Carpe Jugulum", author: "Terry Pratchett", saga: "Discworld", fileType: "epub" };
    // come nel rapporto: il suo file col nome della scheda, e due copie con altri nomi
    const suo = fv("Libri/Discworld/Carpe Jugulum.epub", 400000);
    const sciolto = fv("Libri/Discworld/Carpe Jugulum - Terry Pratchett.epub", 457494);
    const corgi = fv("Libri/Discworld/Witches/Pratchett, Terry - [Discworld 23] - Carpe Jugulum (2010, Corgi, 9780613277617).epub", 457494);
    const c = controllaDisco([carpe], [suo, sciolto, corgi]);
    t.c("prima sono due altre edizioni", c.altreEdizioni.length === 2 && c.aPosto[0]?.file === suo, rapportoDisco(c));
    const contenuto = new Map([[suo, "S"], [sciolto, "A"], [corgi, "A"]]);
    const impronta = async (f) => {
      if (f.rotto) throw new Error("non si legge");
      return contenuto.get(f);
    };
    const ci = await conCopieIdentiche(c, { impronta });
    const copia = ci.identiche[0];
    t.c("stessa impronta: una e' la copia dell'altra, e l'altra resta un'altra edizione", ci.identiche.length === 1 && ci.altreEdizioni.length === 1 && copia.di === ci.altreEdizioni[0].file && copia.file !== copia.di);
    t.c("…e va da parte con le sue cartelle", daMettereDaParte(ci).some((v) => v.file === copia.file && v.a.join("/") === [DA_PARTE, ...copia.file.cartelle].join("/")));
    t.c("…e il rapporto la dice a parte", /Copie identiche con un altro nome, stesso peso e stesso contenuto \(1\)/.test(rapportoDisco(ci)) && /Altre edizioni di volumi che hanno gia' il loro file \(1\)/.test(rapportoDisco(ci)));
    // il file della scheda, se pesa uguale, e' quello che resta
    const suoUguale = fv("Libri/Discworld/Carpe Jugulum.epub", 457494);
    const conSuo = await conCopieIdentiche({ aPosto: [{ libro: carpe, file: suoUguale }], daSpostare: [], doppioni: [], altreEdizioni: [{ file: sciolto, libro: carpe }] }, { impronta: async (f) => (f === suoUguale ? "A" : contenuto.get(f)) });
    t.c("pesa come il file della scheda: va da parte la copia, mai il file della scheda", conSuo.identiche.length === 1 && conSuo.identiche[0].file === sciolto && conSuo.identiche[0].di === suoUguale);
    contenuto.set(corgi, "B");
    t.eq("un'altra impronta resta un'altra edizione", (await conCopieIdentiche(c, { impronta })).identiche.length, 0);
    contenuto.set(corgi, "A");
    corgi.rotto = true;
    t.eq("un file che non si legge resta un'altra edizione", (await conCopieIdentiche(c, { impronta })).altreEdizioni.length, 2);
    sciolto.rotto = true;
    t.eq("…anche quando non si legge nessuno dei due", (await conCopieIdentiche(c, { impronta })).altreEdizioni.length, 2);
    delete corgi.rotto;
    delete sciolto.rotto;
    const altroPeso = fv("Libri/Discworld/Witches/Pratchett, Terry - [Discworld 23] - Carpe Jugulum (2010, Corgi, 9780613277617).epub", 999);
    const pesoDiverso = controllaDisco([carpe], [suo, sciolto, altroPeso]);
    let lette = 0;
    t.eq("un altro peso non si legge nemmeno", (await conCopieIdentiche(pesoDiverso, { impronta: async () => (lette++, "A") })).identiche.length + lette, 0);

    // il tasto: rinomina il file col titolo della scheda (e lo porta nella sua casa)
    const rd = cartella("book-companion");
    await metti(rd, "Libri/Elric. La saga (Michael Moorcock).epub", 21);
    const re = controllaDisco([elric], await elencaDisco(rd));
    const fatto = await riordinaDisco(re.daAbbinare, { radice: rd });
    t.c("il file prende il nome della scheda", fatto.spostati === 1 && (await tutto(rd)) === "Libri/La Saga di Elric Di Melniboné.epub:21", await tutto(rd));
    const dopo = controllaDisco([elric], await elencaDisco(rd));
    t.c("…e al controllo dopo scheda e file stanno insieme", dopo.aPosto.length === 1 && !dopo.daAbbinare.length && !dopo.senzaScheda.length);
  }
};
const e10ok = [];
