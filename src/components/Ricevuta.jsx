import { useState } from "react";
import { getClient } from "../lib/supabase.js";

export default function Ricevuta({ id }) {
  const [stato, cambia] = useState(null);
  async function aggiorna() {
    cambia("Verifica in corso…");
    try {
      const client = await getClient();
      if (!client) return cambia("Collega il NAS per verificare le ricevute.");
      const { data: { session } } = await client.auth.getSession();
      if (!session) return cambia("Accedi per verificare le ricevute.");
      const { data, error } = await client.from("kosync_ricevute").select("ricevuto,posizione,percentuale")
        .eq("user_id", session.user.id).eq("libro", id).maybeSingle();
      if (error) throw error;
      cambia(data || "Nessuna conferma. Verifica che il plugin Book Companion sia aggiornato.");
    } catch {
      cambia("Ricevute non disponibili. Verifica la connessione e la versione del NAS.");
    }
  }
  return <details onToggle={e => { if (e.currentTarget.open) aggiorna(); }}>
    <summary style={{ cursor: "pointer", padding: "10px 0" }}>Conferme dal Kindle</summary>
    <div role="status">{typeof stato === "string" ? stato : stato && <>
      Libro confermato il {new Date(stato.ricevuto).toLocaleString("it-IT")}<br />
      {stato.posizione ? "Ultima posizione accettata: " + Math.round(stato.percentuale * 100) + "% · " + new Date(stato.posizione).toLocaleString("it-IT") : "Posizione non ancora confermata"}
    </>}</div>
  </details>;
}
