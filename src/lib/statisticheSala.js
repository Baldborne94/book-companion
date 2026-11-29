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
