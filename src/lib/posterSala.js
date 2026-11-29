// I POSTER DELLA STANZA DI WARHAMMER (chiesti dal lettore: «immagini prese
// da internet inerenti al tema, con tanto di araldi e ambientazione», e
// «poster con le tue copertine»). Niente immagini nel codice dell'app: le
// immagini del 40K sono quelle di Fandom che il lettore ha gia' scaricato
// per il dizionario dei wiki (`immagineDi`, nella memoria del dispositivo,
// si vedono anche senza rete), cercate per le sue serie e per le voci che
// fanno il mondo del 40K; poi le copertine dei suoi libri. Il Fantasy non ha
// un wiki scaricato: le sue sono le copertine.
//
// Una cornice per posto: il 40K sul muro di sinistra, il Fantasy su quello
// di destra (le stesse meta' degli scaffali); senza Fantasy, il 40K ovunque.
import { ROMANZI_A_SE } from "./sala.js";

// le voci di Fandom che dicono il 40K anche a chi non ha una serie col nome
export const VOCI_DEL_40K = [
  "Emperor of Mankind",
  "Imperium of Man",
  "Horus Lupercal",
  "Horus Heresy",
  "Space Marines",
  "Primarchs",
  "Chaos",
  "Terra",
  "Adeptus Custodes",
  "Inquisition",
  "Astra Militarum",
  "Adeptus Mechanicus",
];

export function vociPerPoster(serie = []) {
  const viste = new Set();
  const out = [];
  for (const v of [...serie.filter((n) => n && n !== ROMANZI_A_SE), ...VOCI_DEL_40K]) {
    const k = v.trim().toLowerCase();
    if (!k || viste.has(k)) continue;
    viste.add(k);
    out.push(v.trim());
  }
  return out;
}

// alterna due fonti, una e una, finche' ce n'e'
function alternate(a, b) {
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

// `lati`: per ogni cornice il suo muro (-1 sinistra, 1 destra); `immagine`
// (titolo) → url o null, `copertina`(libro) → url o null. Il risultato ha un
// url (o null) per cornice, e nessuna immagine due volte.
export async function posterDellaStanza({ lati = [], serie40k = [], libri40k = [], libriFantasy = [], immagine, copertina }) {
  const sx = lati.filter((l) => l < 0).length;
  const dx = lati.length - sx;
  const conFantasy = libriFantasy.length > 0;
  const quanti40k = conFantasy ? sx : lati.length;
  const prendi = async (fonte, voci, quanti) => {
    const out = [];
    for (const v of voci) {
      if (out.length >= quanti) break;
      const url = await Promise.resolve(fonte(v)).catch(() => null);
      if (url) out.push(url);
    }
    return out;
  };
  const dalWiki = immagine ? await prendi(immagine, vociPerPoster(serie40k), quanti40k) : [];
  const copertine40k = copertina ? await prendi(copertina, libri40k, quanti40k) : [];
  const copertineFantasy = copertina && conFantasy ? await prendi(copertina, libriFantasy, dx) : [];
  const quaranta = alternate(dalWiki, copertine40k);
  let i = 0;
  let j = 0;
  return lati.map((l) => (conFantasy && l > 0 ? copertineFantasy[j++] ?? null : quaranta[i++] ?? null));
}
