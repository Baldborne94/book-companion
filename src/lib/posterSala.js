// I POSTER DELLA STANZA DI WARHAMMER (chiesti dal lettore: «poster con le
// tue copertine», e le immagini «le scelgo io»): una cornice per posto, il
// 40K sul muro di sinistra e il Fantasy su quello di destra, le stesse
// meta' degli scaffali. Per ogni meta' prima le immagini che il lettore ha
// scelto per lei (`immaginiStanza.js`), poi le copertine dei suoi libri; una
// meta' senza ne' l'une ne' le altre lascia le cornici vuote, mai l'altra
// meta' al suo posto. Niente immagini nel codice dell'app. Nella stanza dei
// Manga la stanza e' una sola: le sue scelte e le copertine dei suoi manga
// vanno nelle cornici in fila (`tutta`), da qualunque muro.

// `lati`: per ogni cornice il suo muro (-1 sinistra, 1 destra); `copertina`
// (libro) → url o null. Il risultato ha un url (o null) per cornice.
//
// `arrivato(i, url)` dice ogni immagine APPENA C'E', alla sua cornice: le
// miniature si fanno una alla volta, e la sala che aspettava tutte e
// quaranta restava coi muri e le vetrine vuote (sul banco, a disegno
// software, tre secondi a miniatura: oltre due minuti).
export async function posterDellaStanza({ lati = [], scelte40k = [], scelteFantasy = [], libri40k = [], libriFantasy = [], tutta = null, copertina, arrivato = null }) {
  // i posti di una meta' (o di tutta la stanza), nell'ordine delle cornici
  const posti = (l) => lati.map((x, i) => [x, i]).filter(([x]) => l === null || Math.sign(x) === l).map(([, i]) => i);
  const prendi = async (scelte, libri, dove) => {
    const out = [];
    const metti = (url) => {
      if (!url || out.includes(url) || out.length >= dove.length) return;
      arrivato?.(dove[out.length], url);
      out.push(url);
    };
    for (const u of scelte) metti(u);
    for (const b of libri) {
      if (out.length >= dove.length || !copertina) break;
      metti(await Promise.resolve(copertina(b)).catch(() => null));
    }
    return out;
  };
  const risultato = lati.map(() => null);
  const riempi = async (scelte, libri, l) => {
    const dove = posti(l);
    (await prendi(scelte, libri, dove)).forEach((url, k) => (risultato[dove[k]] = url));
  };
  if (tutta) await riempi(tutta.scelte || [], tutta.libri || [], null);
  else {
    await riempi(scelte40k, libri40k, -1);
    await riempi(scelteFantasy, libriFantasy, 1);
  }
  return risultato;
}

// NEL NEGOZIO DI MINIATURE le cornici sono di due tipi (`tipi`: «poster» sui
// muri, «scatola» in cima agli scaffali), e ognuno ha le sue scelte per
// meta' (`scelte[tipo][lato]`); dopo le scelte, le copertine: i poster dal
// primo libro, le scatole dall'ultimo, cosi' la stessa copertina non sta su
// un poster e su una scatola accanto. `arrivato` dice l'indice vero.
export async function immaginiPerTipo({ lati = [], tipi = [], scelte = {}, libri40k = [], libriFantasy = [], copertina, arrivato = null }) {
  const out = lati.map(() => null);
  const tipoDi = (i) => tipi[i] || "poster";
  for (const tipo of [...new Set(lati.map((_, i) => tipoDi(i)))]) {
    const idx = lati.map((_, i) => i).filter((i) => tipoDi(i) === tipo);
    const giro = tipo === "poster" ? (x) => x : (x) => [...x].reverse();
    const sc = scelte[tipo] || {};
    const r = await posterDellaStanza({
      lati: idx.map((i) => lati[i]),
      scelte40k: sc[-1] || [],
      scelteFantasy: sc[1] || [],
      libri40k: giro(libri40k),
      libriFantasy: giro(libriFantasy),
      copertina,
      arrivato: arrivato && ((k, url) => arrivato(idx[k], url)),
    });
    r.forEach((url, k) => (out[idx[k]] = url));
  }
  return out;
}
