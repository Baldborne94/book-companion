// Prima le letture aperte, poi un volume ancora da leggere per saga.
export function perOffline(books, stato) {
  const letture = [], soglie = new Map(), prossimi = new Map();
  for (const b of books) {
    if (stato(b.id) !== "reading") continue;
    if (!b.fileTolto && b.fileType !== "nessuno") letture.push(b);
    if (b.saga && Number(b.sagaOrder) > 0)
      soglie.set(b.saga, Math.max(soglie.get(b.saga) || 0, Number(b.sagaOrder)));
  }
  for (const b of books) {
    if (!(Number(b.sagaOrder) > soglie.get(b.saga)) || b.fileTolto ||
        b.fileType === "nessuno" || stato(b.id) !== "unread") continue;
    const prima = prossimi.get(b.saga);
    if (!prima || Number(b.sagaOrder) < Number(prima.sagaOrder)) prossimi.set(b.saga, b);
  }
  return letture.concat([...prossimi.values()]);
}

export const firma = g => JSON.stringify([g.tieni, ...g.via]);
export function selezione(gruppi, scelte) {
  return gruppi.flatMap(g => {
    const id = scelte[firma(g)];
    if (id === undefined || id === g.tieni) return [g];
    if (!g.via.includes(id)) return [];
    return [{ ...g, tieni: id, via: [g.tieni, ...g.via.filter(x => x !== id)] }];
  });
}
