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
export async function posterDellaStanza({ lati = [], scelte40k = [], scelteFantasy = [], libri40k = [], libriFantasy = [], tutta = null, copertina }) {
  const quanti = (l) => lati.filter((x) => Math.sign(x) === l).length;
  const prendi = async (scelte, libri, n) => {
    const out = scelte.filter(Boolean);
    for (const b of libri) {
      if (out.length >= n || !copertina) break;
      const url = await Promise.resolve(copertina(b)).catch(() => null);
      if (url && !out.includes(url)) out.push(url);
    }
    return out;
  };
  if (tutta) {
    const tutte = await prendi(tutta.scelte || [], tutta.libri || [], lati.length);
    return lati.map((_, i) => tutte[i] ?? null);
  }
  const sx = await prendi(scelte40k, libri40k, quanti(-1));
  const dx = await prendi(scelteFantasy, libriFantasy, quanti(1));
  let i = 0;
  let j = 0;
  return lati.map((l) => (l > 0 ? dx[j++] ?? null : sx[i++] ?? null));
}
