// LE PARTI DI UNA RACCOLTA, da proporre nella scheda del libro.
//
// La parte e' il livello sotto la serie (il sotto-ripiano: «Letture di
// sfondo», «Part 1 · The Fall of Horus»), e la sceglie il lettore (il
// lettore, con Fabius Bile: «fai scegliere me dove metterle»). Il campo
// resta scrivibile; l'elenco dice le parti che la raccolta ha gia': quelle
// scelte sugli altri volumi e i capitoli della guida, coi nomi che lo
// scaffale scrive. Prima i capitoli nell'ordine della guida, poi le altre
// in ordine naturale.

const testo = (v) => String(v || "").trim();

export function partiDellaRaccolta(libro = {}, libri = [], parteDi = null) {
  const saga = testo(libro.saga).toLowerCase();
  if (!saga) return [];
  const viste = new Map();
  const metti = (nome, ordine) => {
    const n = testo(nome);
    if (!n) return;
    const k = n.toLowerCase();
    const c = viste.get(k);
    if (!c) viste.set(k, { nome: n, ordine });
    else if (c.ordine == null && ordine != null) c.ordine = ordine;
  };
  for (const b of libri) {
    if (testo(b.saga).toLowerCase() !== saga) continue;
    metti(b.parte, null);
    const p = parteDi ? parteDi(b) : null;
    if (p) metti(p.nome, p.ordine ?? null);
  }
  return [...viste.values()]
    .sort((a, b) => {
      if ((a.ordine == null) !== (b.ordine == null)) return a.ordine == null ? 1 : -1;
      if (a.ordine != null && a.ordine !== b.ordine) return a.ordine - b.ordine;
      return a.nome.localeCompare(b.nome, "it", { numeric: true, sensitivity: "base" });
    })
    .map((p) => p.nome);
}
