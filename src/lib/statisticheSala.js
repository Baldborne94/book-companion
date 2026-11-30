// LE STATISTICHE SUI LEGGII DELLA SALA (chieste dal lettore: «statistiche
// nascoste», per «una biblioteca per nerdoni amanti dei libri»). Tre pagine,
// una per leggio: i letti, i generi, le saghe. Solo conti della biblioteca
// del lettore, scritti in parole; lo stato e la data si leggono da fuori
// (`statoDi`, `finitoIl`), come altrove, cosi' la regola si prova in Node.
import { famigliaDi } from "../data/generi.js";
import { tipiDi, tipoDi } from "./library.js";
import { nucleoSerie } from "./sagaBooks.js";
import { SENZA } from "./segnaposto.js";

const quanti = (n, uno, molti) => (n === 1 ? `1 ${uno}` : `${n} ${molti}`);
// una scheda senza file non e' un libro che hai: non si conta
const posseduto = (b) => b?.fileType !== SENZA;

export function statisticheSala(libri = [], { statoDi = () => "unread", finitoIl = () => 0, oggi = Date.now() } = {}) {
  const tuoi = libri.filter(posseduto);
  const tipi = tipiDi(tuoi);
  const letti = tuoi.filter((b) => statoDi(b.id) === "read");
  const anno = new Date(oggi).getFullYear();
  const questAnno = letti.filter((b) => {
    const t = finitoIl(b.id);
    return t > 0 && new Date(t).getFullYear() === anno;
  }).length;
  const perTipo = { libri: 0, fumetti: 0, manga: 0 };
  for (const b of letti) perTipo[tipoDi(b, tipi)] += 1;
  const lettura = tuoi.filter((b) => statoDi(b.id) === "reading").length;
  const lasciati = tuoi.filter((b) => statoDi(b.id) === "abandoned").length;
  const primo = {
    titolo: "I tuoi letti",
    righe: [
      `${quanti(letti.length, "letto", "letti")} su ${tuoi.length}`,
      `${quanti(questAnno, "finito", "finiti")} nel ${anno}`,
      `${quanti(lettura, "in lettura", "in lettura")}`,
      `Libri ${perTipo.libri} · Fumetti ${perTipo.fumetti} · Manga ${perTipo.manga}`,
      ...(lasciati ? [`${quanti(lasciati, "abbandonato", "abbandonati")}`] : []),
    ],
  };

  // i generi: quanti ne hai e quanti ne hai letti, i piu' grandi prima
  const generi = new Map();
  for (const b of tuoi) {
    const f = famigliaDi(b.genre);
    if (!f) continue;
    const g = generi.get(f) || { nome: f, tutti: 0, letti: 0 };
    g.tutti += 1;
    if (statoDi(b.id) === "read") g.letti += 1;
    generi.set(f, g);
  }
  const ordinati = [...generi.values()].sort((a, b) => b.tutti - a.tutti || a.nome.localeCompare(b.nome, "it"));
  const senza = tuoi.filter((b) => !famigliaDi(b.genre)).length;
  const secondo = {
    titolo: "I generi",
    righe: ordinati.length
      ? [...ordinati.slice(0, 6).map((g) => `${g.nome}: ${g.letti} di ${g.tutti}`), ...(senza ? [`Senza genere: ${senza}`] : [])]
      : ["Nessun genere scritto", "Completa le schede, in Manutenzione"],
  };

  // le saghe: complete (tutti i volumi letti), iniziate, la piu' lunga, e il
  // volume che sta in biblioteca da piu' tempo
  const saghe = new Map();
  for (const b of tuoi) {
    const nome = String(b.saga || "").trim();
    if (!nome) continue;
    const k = nucleoSerie(nome) || nome.toLowerCase();
    const s = saghe.get(k) || { nome, volumi: 0, letti: 0 };
    s.volumi += 1;
    if (statoDi(b.id) === "read") s.letti += 1;
    saghe.set(k, s);
  }
  const tutte = [...saghe.values()];
  const complete = tutte.filter((s) => s.volumi > 1 && s.letti === s.volumi).sort((a, b) => b.volumi - a.volumi);
  const iniziate = tutte.filter((s) => s.letti > 0 && s.letti < s.volumi).length;
  const lunga = [...tutte].sort((a, b) => b.volumi - a.volumi)[0];
  const vecchio = tuoi.filter((b) => Number(b.addedAt) > 0).sort((a, b) => a.addedAt - b.addedAt)[0];
  const terzo = {
    titolo: "Le saghe",
    righe: [
      `${quanti(complete.length, "saga completa", "saghe complete")}`,
      ...complete.slice(0, 2).map((s) => `✦ ${s.nome}`),
      `${quanti(iniziate, "iniziata", "iniziate")}`,
      ...(lunga ? [`La più lunga: ${lunga.nome} (${lunga.volumi})`] : []),
      ...(vecchio ? [`Da più tempo qui: ${vecchio.title}`] : []),
    ],
  };
  return [primo, secondo, terzo];
}

// I LEGGII DELLE STANZE (il lettore, nella stanza di Warhammer: «mettici
// solo le info inerenti al Warhammer, non tutto»): gli stessi tre leggii sui
// soli libri della stanza, e dove la biblioteca ha generi e saghe la stanza
// ha le sue serie. `serieDi(libro)` dice la serie (nella stanza di Warhammer
// la serie scritta, la saga è per tutti «Warhammer 40K»; nella stanza dei
// Manga la saga, che di un manga è la serie), `altro` una riga in più per il
// primo leggio.
function statisticheDelleSerie(tuoi, { titolo, serieDi, senza, altro, statoDi, finitoIl, oggi }) {
  const letto = (b) => statoDi(b.id) === "read";
  const letti = tuoi.filter(letto);
  const anno = new Date(oggi).getFullYear();
  const questAnno = letti.filter((b) => {
    const t = finitoIl(b.id);
    return t > 0 && new Date(t).getFullYear() === anno;
  }).length;
  const lettura = tuoi.filter((b) => statoDi(b.id) === "reading").length;
  const primo = {
    titolo,
    righe: [
      `${quanti(letti.length, "letto", "letti")} su ${tuoi.length}`,
      `${quanti(questAnno, "finito", "finiti")} nel ${anno}`,
      `${quanti(lettura, "in lettura", "in lettura")}`,
      ...(altro ? [altro(letti)] : []),
    ],
  };

  const serie = new Map();
  for (const b of tuoi) {
    const nome = String(serieDi(b) || "").trim();
    if (!nome) continue;
    const k = nucleoSerie(nome) || nome.toLowerCase();
    const s = serie.get(k) || { nome, volumi: 0, letti: 0 };
    s.volumi += 1;
    if (letto(b)) s.letti += 1;
    serie.set(k, s);
  }
  const tutte = [...serie.values()].sort((a, b) => b.volumi - a.volumi || a.nome.localeCompare(b.nome, "it"));
  const soli = tuoi.filter((b) => !String(serieDi(b) || "").trim()).length;
  const secondo = {
    titolo: "Le serie",
    righe: tutte.length || soli
      ? [...tutte.slice(0, 6).map((s) => `${s.nome}: ${s.letti} di ${s.volumi}`), ...(soli ? [`${senza}: ${soli}`] : [])]
      : ["Nessun libro qui"],
  };

  const complete = tutte.filter((s) => s.volumi > 1 && s.letti === s.volumi);
  const iniziate = tutte.filter((s) => s.letti > 0 && s.letti < s.volumi).length;
  const vecchio = tuoi.filter((b) => Number(b.addedAt) > 0).sort((a, b) => a.addedAt - b.addedAt)[0];
  const terzo = {
    titolo: "Le tue serie",
    righe: [
      `${quanti(complete.length, "serie completa", "serie complete")}`,
      ...complete.slice(0, 2).map((s) => `✦ ${s.nome}`),
      `${quanti(iniziate, "iniziata", "iniziate")}`,
      ...(tutte[0] ? [`La più lunga: ${tutte[0].nome} (${tutte[0].volumi})`] : []),
      ...(vecchio ? [`Da più tempo qui: ${vecchio.title}`] : []),
    ],
  };
  return [primo, secondo, terzo];
}

// la stanza di Warhammer: per metà e per serie; `lato(libro)` dice la metà,
// come `latoWarhammer` (la pianta ne decide il posto)
export const SENZA_SERIE = "Romanzi a sé";
export function statisticheWarhammer(libri = [], { lato, statoDi = () => "unread", finitoIl = () => 0, oggi = Date.now() } = {}) {
  const tuoi = libri.filter((b) => posseduto(b) && lato(b));
  const meta = (letti, id) => `${letti.filter((b) => lato(b) === id).length} di ${tuoi.filter((b) => lato(b) === id).length}`;
  return statisticheDelleSerie(tuoi, {
    titolo: "I tuoi Warhammer",
    serieDi: (b) => b.series,
    senza: SENZA_SERIE,
    altro: (letti) => `40K ${meta(letti, "40k")} · Fantasy ${meta(letti, "fantasy")}`,
    statoDi,
    finitoIl,
    oggi,
  });
}

// la stanza dei Manga: per serie, che di un manga è la saga; `manga(libro)`
// dice chi sta nella stanza (la pianta lo decide col tipo)
export const MANGA_SINGOLI = "Volumi singoli";
// le stesse pagine nella fumetteria, coi soli fumetti
export const FUMETTI_SINGOLI = "Albi singoli";
export function statisticheManga(libri = [], { manga, statoDi = () => "unread", finitoIl = () => 0, oggi = Date.now(), titolo = "I tuoi manga", senza = MANGA_SINGOLI } = {}) {
  const tuoi = libri.filter((b) => posseduto(b) && manga(b));
  return statisticheDelleSerie(tuoi, {
    titolo,
    serieDi: (b) => b.saga || b.series,
    senza,
    statoDi,
    finitoIl,
    oggi,
  });
}
