export function scambi(id, st = globalThis.localStorage) {
  try {
    const lista = JSON.parse(st.getItem("bc_scambi_" + id));
    return Array.isArray(lista) ? lista.filter(p => p?.progresso && Number.isFinite(p.ora)) : [];
  } catch { return []; }
}

export function registraScambio(id, direzione, r, st = globalThis.localStorage, ora = Date.now()) {
  if (!id || !r?.progresso) return;
  try {
    const lista = scambi(id, st);
    const progresso = String(r.progresso);
    if (lista[0]?.direzione === direzione && lista[0].progresso === progresso) return;
    const percentuale = Math.min(1, Math.max(0, Number(r.percentuale) || 0));
    const voce = { ora, direzione, progresso, percentuale, documento: r.documento };
    st.setItem("bc_scambi_" + id, JSON.stringify([voce, ...lista].slice(0, 20)));
  } catch { /* La cronologia locale non deve interrompere la sincronizzazione. */ }
}

export function registraInvii(righe, documenti, st, ora) {
  const perDocumento = new Map(documenti.map(d => [d.documento, d.libro]));
  const visti = new Set();
  for (const r of righe) {
    const id = perDocumento.get(r.documento);
    if (visti.has(id)) continue;
    registraScambio(id, "App → NAS", r, st, ora);
    visti.add(id);
  }
}
