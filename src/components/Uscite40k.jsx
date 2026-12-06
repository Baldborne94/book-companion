import { useEffect, useState } from "react";
import { aFette } from "../lib/riposo.js";
import { C, FONT_TITLE, F, R } from "../data/constants.js";
import { controllaUscite, daControllare, leggiUscite, scriviUscite, nuove, segnaViste, segnaFallito, fraseUscite, indirizzoLibro, quandoEsce } from "../lib/uscite40k.js";
import { del40k, scrittoDel40k } from "../lib/lexicanum.js";
import { chiaveHardcover, domandaHardcover } from "../lib/hardcover.js";
import { idTitolo, leggiDaPrendere, scriviDaPrendere, tieni } from "../lib/daPrendere.js";

const tasto = (colore) => ({
  minHeight: 44,
  padding: "8px 14px",
  borderRadius: R.tondo,
  border: `1px solid ${colore}66`,
  color: colore,
  fontSize: F.piccolo,
  whiteSpace: "nowrap",
});

// LE USCITE DELLA BLACK LIBRARY (`lib/uscite40k.js`): sull'Ingresso, solo a
// chi legge il 40K e ha la chiave di Hardcover, solo quando c'e' qualcosa di
// nuovo. Ogni libro: «＋ Da prendere» e la sua pagina su Hardcover; «✓ Viste»
// le toglie dall'Ingresso.
export default function Uscite40k({ books = [], notify }) {
  // CHI LEGGE IL 40K SI VEDE DAI NOMI, e solo se i nomi non lo dicono si
  // riconoscono i libri contro le guide, a fette: in un colpo solo era un
  // compito di 700 ms subito dopo il primo disegno, e le copertine
  // dell'Ingresso aspettavano dietro di lui
  const [legge40k, setLegge40k] = useState(() => books.some(scrittoDel40k));
  useEffect(() => {
    if (books.some(scrittoDel40k)) return setLegge40k(true);
    return aFette(books, del40k, { poi: setLegge40k });
  }, [books]);
  const [stato, setStato] = useState(leggiUscite);
  const [guasto, setGuasto] = useState(false);
  const [messi, setMessi] = useState(() => new Set(leggiDaPrendere().filter((v) => !v.deleted).map((v) => v.id)));
  const chiave = chiaveHardcover();
  useEffect(() => {
    if (!legge40k || !chiave || !daControllare(leggiUscite())) return undefined;
    let vivo = true;
    controllaUscite({ chiedi: domandaHardcover(chiave), stato: leggiUscite() })
      .then((s) => vivo && setStato(scriviUscite(s)))
      .catch(() => {
        scriviUscite(segnaFallito(leggiUscite()));
        if (vivo) setGuasto(true);
      });
    return () => {
      vivo = false;
    };
  }, [legge40k, chiave]);
  if (!legge40k || !chiave) return null;
  const elenco = nuove(stato);
  // il guasto si dice solo finche' il controllo non e' mai riuscito: dopo,
  // un giro saltato si rifa' alla prossima apertura
  if (!elenco.length) {
    return guasto && !stato.quando ? <p style={{ fontSize: F.piccolo, color: C.muted, margin: "16px 0 0" }}>Uscite del 40K: Hardcover non ha risposto, riprovo fra qualche ora.</p> : null;
  }
  const metti = (v) => {
    const voce = { id: idTitolo(v.titolo, v.autore === "Autori vari" ? "" : v.autore), titolo: v.titolo, autore: v.autore === "Autori vari" ? "" : v.autore, nota: `Black Library, ${quandoEsce(v.quando)}` };
    scriviDaPrendere(tieni(leggiDaPrendere(), voce));
    setMessi((m) => new Set([...m, voce.id]));
    notify?.(`🛒 «${v.titolo}» in Da prendere`);
  };
  return (
    <section style={{ marginTop: 16 }}>
      <h2 style={{ fontFamily: FONT_TITLE, fontWeight: 600, fontSize: F.titolo, color: C.text, margin: "16px 0 4px" }}>Uscite del 40K</h2>
      <p style={{ fontSize: F.piccolo, color: C.muted, margin: "0 0 10px" }}>{fraseUscite(stato)}, dal catalogo di Hardcover.</p>
      {elenco.map((v) => {
        const id = idTitolo(v.titolo, v.autore === "Autori vari" ? "" : v.autore);
        return (
          <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6, padding: "8px 12px", borderRadius: R.piccolo, border: `1px dashed ${C.border}` }}>
            <span style={{ flex: "1 1 200px", minWidth: 0 }}>
              <span style={{ display: "block", fontSize: F.nota, color: C.text, overflowWrap: "anywhere" }}>{v.titolo}</span>
              <span style={{ display: "block", fontSize: F.minuscolo, color: C.muted }}>{[v.autore, v.serie, quandoEsce(v.quando)].filter(Boolean).join(" · ")}</span>
            </span>
            <a href={indirizzoLibro(v.slug)} target="_blank" rel="noopener noreferrer" style={{ ...tasto(C.muted), display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              Hardcover ↗
            </a>
            {messi.has(id) ? (
              <span style={{ fontSize: F.piccolo, color: C.green, whiteSpace: "nowrap" }}>✓ in Da prendere</span>
            ) : (
              <button onClick={() => metti(v)} aria-label={`Metti «${v.titolo}» in Da prendere`} style={tasto(C.accent)}>
                ＋ Da prendere
              </button>
            )}
          </div>
        );
      })}
      <button onClick={() => setStato(scriviUscite(segnaViste(leggiUscite())))} style={{ ...tasto(C.muted), marginTop: 4 }}>
        ✓ Viste
      </button>
    </section>
  );
}
