import { useEffect, useMemo, useState } from "react";
import { C, F, R } from "../data/constants.js";
import { getClient } from "../lib/supabase.js";
import { indirizzoNas, provaNas } from "../lib/nas.js";
import { statoApp } from "../lib/strumenti.js";

const campi = [["saga", "Saga"], ["author", "Autore"], ["fileType", "Formato"], ["offline", "Disponibilità"]];
export function Filtri({ books, filtri, cambia, azzera, quanti }) {
  const [aperto, apri] = useState(false);
  const opzioni = useMemo(() => aperto && campi.map(([campo]) => campo === "offline"
    ? [["si", "Disponibili offline"], ["no", "Non presenti qui"]]
    : [...new Set(books.map(b => b[campo]).filter(Boolean))].sort((a,b) => String(a).localeCompare(String(b), "it"))
      .map(v => [v, campo === "fileType" ? v.toUpperCase() : v])), [books, aperto]);
  const attivi = Object.values(filtri).filter(Boolean).length;
  return <details onToggle={e => apri(e.currentTarget.open)} style={{ marginBottom: 8, fontSize: F.nota }}>
    <summary style={{ cursor: "pointer", color: C.arcane, paddingBlock: 6 }}>
      Filtri avanzati{attivi ? " · " + attivi + " attivi · risultati " + quanti : ""}
    </summary>
    {aperto && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {campi.map(([k, nome], i) => <label key={k} style={{ flex: "1 1 148px", minWidth: 0 }}>{nome}
        <select aria-label={nome} style={{ display: "block", width: "100%", minHeight: 44, background: C.surface, color: C.text, borderRadius: R.piccolo }}
          value={filtri[k] || ""} onChange={e => cambia({ ...filtri, [k]: e.target.value })}>
          <option value="">Qualsiasi</option>
          {opzioni[i].map(([v, testo]) => <option key={v} value={v}>{testo}</option>)}
        </select>
      </label>)}
      <button style={{ color: C.accent, minHeight: 44 }} onClick={azzera}>Azzera tutti i filtri</button>
    </div>}
  </details>;
}

async function conferma() {
  const client = await getClient();
  const uid = (await client?.auth.getSession())?.data?.session?.user?.id;
  if (!uid) return "accesso richiesto";
  const { data, error } = await client.from("kosync_ricevute").select("ricevuto")
    .eq("user_id", uid).order("ricevuto", { ascending: false }).limit(1);
  if (error) return "verifica fallita";
  return data?.[0]?.ricevuto ? "ultima conferma " + new Date(data[0].ricevuto).toLocaleString("it-IT") : "nessuna conferma";
}

export function Collegamenti({ sync }) {
  const [nas, mostra] = useState("verifica…");
  const [kindle, aggiorna] = useState("");
  useEffect(() => {
    let vivo = true;
    const base = indirizzoNas();
    if (!base) mostra("da configurare");
    else provaNas(base).then(r => vivo && mostra(r.ok ? "raggiungibile" : "verifica fallita"));
    if (sync?.signedIn) conferma().catch(() => "verifica fallita").then(s => vivo && aggiorna(s));
    else aggiorna("");
    return () => { vivo = false; };
  }, [sync?.signedIn, sync?.at, sync?.fallita]);
  return <div style={{ color: sync?.fallita ? C.accent : C.muted, fontSize: F.piccolo, marginBottom: 8 }}>
    {statoApp(sync)} · NAS {nas} · Kindle {sync?.signedIn ? kindle || "verifica…" : "accesso richiesto"}
  </div>;
}
