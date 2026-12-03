import { C, F } from "../data/constants.js";
import { fmtBytes } from "../lib/bytes.js";
import { cosaCeLassu, stretto } from "../lib/spazio.js";

// La voce della legenda: un quadretto del colore della sua regione e il
// testo accanto.
const voce = (colore, testo) => (
  <span>
    <span style={{ color: colore }}>■</span> {testo}
  </span>
);

// QUEL CHE STA SU QUESTO DISPOSITIVO.
//
// Era un numero nudo in mezzo alla riga di servizio, subito dopo «286 libri
// custoditi», e per posizione diceva «i tuoi libri pesano 978 MB»: falso, e
// non verificabile — dentro ci sono anche copertine, dizionario offline e
// cache. Segnalato: «queste diciture mi confondono sempre».
//
// SI DICE SOLO QUEL CHE SI È MISURATO. Il primo giro teneva anche la stima
// del browser come totale, con «altro» a nominare quel che avanzava: al
// banco è venuto fuori che togliendo una melodia da 5 MB «altro» CRESCE —
// da 4 a 9 — perché i Blob li pesiamo subito e la stima resta indietro. Un
// numero che si muove al contrario del gesto appena fatto è la confusione
// da curare, non un di più. La stima resta dov'è utile: la riga «ne restano
// X» quando il dispositivo si sta riempiendo davvero.
export function PesoQui({ parti, estimate }) {
  if (!parti) return null;
  const { libri } = parti;
  // niente da pesare, niente da dire: una riga «su questo dispositivo» sopra
  // il nulla sarebbe un'intestazione senza contenuto
  if (libri <= 0) return null;
  return (
    <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
      <span style={{ fontSize: F.piccolo, color: C.text }}>💾 Su questo dispositivo</span>
      <span style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: F.minuscolo, color: C.muted }}>
        {voce(C.accent, `libri e copertine ${fmtBytes(libri)}`)}
        {/* IL TETTO SOLO QUANDO STRINGE, come prima: «di 499,6 GB» era la
            domanda «cosa sarebbero sti 500 GB?», e sotto soglia un numero
            che non chiede niente si impara a ignorare. */}
        {stretto(estimate) && (
          <span style={{ color: C.accent }}>ne restano {fmtBytes(Math.max(0, estimate.quota - estimate.usage))}</span>
        )}
      </span>
    </div>
  );
}

// QUEL CHE STA LASSU'. Il secchio sta sul NAS di casa, dove un piano da
// riempire non c'e': una barra sarebbe sempre piena e non direbbe niente
// (segnalato dal lettore col tablet in mano). Si dice a parole cosa c'e'
// (`cosaCeLassu`). La barra «di 1 GB del piano gratuito» era di Supabase su
// Vercel, e se n'e' andata con lui; la mostrano la Libreria e il pannello
// della sincronizzazione, e sta qui perche' sia la stessa nei due posti.
export function BarraCloud({ dati, compatta }) {
  if (!dati) return null;
  const stile = compatta ? { marginTop: 10 } : { marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.border}` };
  const cosa = cosaCeLassu(dati);
  return (
    <div style={{ ...stile, display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <span style={{ fontSize: compatta ? F.piccolo : F.nota, color: C.text }}>☁ {fmtBytes(dati.totale)} sul NAS di casa</span>
      {cosa && <span style={{ fontSize: F.minuscolo, color: C.muted }}>{cosa}: i file dei libri stanno nelle sue cartelle</span>}
    </div>
  );
}
