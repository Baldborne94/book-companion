import { useEffect, useMemo, useRef, useState } from "react";
import { C, FONT_TITLE, F, R } from "../data/constants.js";
import { aggiornaDaHardcover, cosaManca, daChiedere, dalleGuide, leggiMemoria } from "../lib/cosaManca.js";
import { chiaveHardcover, domandaHardcover, ChiaveRifiutata } from "../lib/hardcover.js";
import { idTitolo, idNumero } from "../lib/daPrendere.js";

const FONTE = { guida: "dalla guida dell'app", hardcover: "da Hardcover", numeri: "dai tuoi numeri" };

const quandoFu = (t) => new Date(t).toLocaleDateString("it-IT", { day: "numeric", month: "long" });

// COSA MANCA ALLE TUE SAGHE (`lib/cosaManca.js`): si ricalcola sulla
// biblioteca di adesso, e Hardcover si chiede solo per le saghe senza guida,
// una alla volta, quando non lo si e' fatto da un mese.
export default function CosaManca({ books, lista, onTieni, onCeLho, onRimetti }) {
  const [memoria, setMemoria] = useState(leggiMemoria);
  const [giro, setGiro] = useState(null);
  const [aperta, setAperta] = useState(null);
  const vivo = useRef(true);
  const guide = useMemo(() => dalleGuide(books), [books]);
  // i volumi segnati «✓ Ce l'ho»: gli scarti della lista, che viaggiano
  const giaTuoi = useMemo(() => new Set((lista || []).filter((v) => v && v.scartata && !v.deleted).map((v) => v.id)), [lista]);
  const righe = useMemo(() => cosaManca(books, memoria, { guide, giaTuoi }), [books, memoria, guide, giaTuoi]);
  const chiave = chiaveHardcover();
  const inLista = useMemo(() => new Set((lista || []).filter((v) => v && !v.deleted && !v.scartata).map((v) => v.id)), [lista]);

  async function chiediTutte(forza = false) {
    const voci = daChiedere(books, forza ? {} : leggiMemoria(), { guide });
    if (!chiave || !voci.length) return;
    setGiro({ fatte: 0, di: voci.length });
    try {
      await aggiornaDaHardcover(voci, domandaHardcover(chiave), {
        memoria: leggiMemoria(),
        vivo: () => vivo.current,
        passo: (fatte, di, m) => {
          if (!vivo.current) return;
          setMemoria(m);
          setGiro({ fatte, di });
        },
      });
      if (vivo.current) setGiro(null);
    } catch (e) {
      if (vivo.current) setGiro({ guasto: e instanceof ChiaveRifiutata ? "Hardcover ha rifiutato la chiave: rimettila nelle Impostazioni." : "Hardcover non risponde: riprovo alla prossima apertura." });
    }
  }

  // all'apertura, le saghe nuove o non guardate da un mese
  useEffect(() => {
    vivo.current = true;
    chiediTutte();
    return () => {
      vivo.current = false;
    };
  }, []);

  const usciti = righe.reduce((t, r) => t + r.manca.length + r.buchi.length, 0);
  const daPrendere = righe.filter((r) => r.manca.length || r.buchi.length);
  const soloInArrivo = righe.filter((r) => !r.manca.length && !r.buchi.length && r.inArrivo.length);
  const segnati = righe.flatMap((r) => r.segnati || []);
  const ultima = Math.max(0, ...Object.values(memoria).map((m) => m?.quando || 0));

  return (
    <section style={{ marginBottom: 26 }}>
      <h3 style={{ fontFamily: FONT_TITLE, fontSize: F.titoletto, color: C.accent, marginBottom: 4 }}>📋 Cosa manca alle tue saghe</h3>
      <p style={{ fontSize: F.piccolo, color: C.muted, marginBottom: 6, lineHeight: 1.45 }}>
        {daPrendere.length
          ? `${daPrendere.length} ${daPrendere.length === 1 ? "saga ha" : "saghe hanno"} volumi già usciti che non hai (${usciti} in tutto). Si aggiorna da sola quando aggiungi o togli un libro.`
          : "Nessuna saga ha volumi già usciti che non hai."}
      </p>
      <p style={{ fontSize: F.minuscolo, color: giro?.guasto ? C.accent : C.muted, marginBottom: 10, lineHeight: 1.45 }}>
        {giro?.guasto
          ? giro.guasto
          : giro
            ? `Chiedo a Hardcover le saghe senza guida: ${giro.fatte} di ${giro.di}…`
            : !chiave && !ultima
              ? "Le saghe senza guida le guardo su Hardcover: metti la chiave nelle Impostazioni. Intanto ti dico i buchi nei tuoi numeri."
              : ultima
                ? `Hardcover guardato il ${quandoFu(ultima)}; ${chiave ? "si richiede da solo dopo un mese." : "per richiederlo serve la sua chiave nelle Impostazioni."}`
                : ""}
        {chiave && !giro && (
          <button onClick={() => chiediTutte(true)} style={{ marginLeft: 8, minHeight: 44, padding: "6px 12px", borderRadius: R.tondo, border: `1px solid ${C.arcane}66`, color: C.arcane, fontSize: F.minuscolo }}>
            ↻ Ricontrolla con Hardcover
          </button>
        )}
      </p>
      {daPrendere.map((r) => {
        const su = aperta === r.saga;
        const n = r.manca.length + r.buchi.length;
        return (
          <div key={r.saga} style={{ marginBottom: 6, borderRadius: R.piccolo, border: `1px solid ${C.border}` }}>
            <button
              onClick={() => setAperta(su ? null : r.saga)}
              aria-expanded={su}
              style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, minHeight: 44, padding: "8px 14px", textAlign: "left" }}
            >
              <span style={{ flex: 1, minWidth: 0, fontFamily: FONT_TITLE, fontSize: F.corpo, color: C.text }}>{r.saga}</span>
              <span style={{ fontSize: F.piccolo, color: C.accent, whiteSpace: "nowrap" }}>{n === 1 ? "ne manca 1" : `ne mancano ${n}`}</span>
              <span style={{ color: C.muted }}>{su ? "▴" : "▾"}</span>
            </button>
            {su && (
              <div style={{ padding: "0 14px 10px" }}>
                <div style={{ fontSize: F.minuscolo, color: C.muted, marginBottom: 6 }}>
                  {FONTE[r.fonte]}
                  {r.guide?.length ? ` · ${r.guide.join(", ")}` : r.serieHC ? ` · ${r.serieHC}` : ""}
                </div>
                {r.manca.map((v) => {
                  const voce = { id: idTitolo(v.titolo, v.autore), titolo: v.titolo, autore: v.autore, saga: r.saga, numero: v.numero };
                  const gia = inLista.has(voce.id);
                  return (
                    <div key={`${v.serie}|${v.numero}|${v.titolo}`} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: F.nota, color: C.text }}>
                          {v.numero != null && <span style={{ color: C.muted }}>{`n° ${v.numero} · `}</span>}
                          {v.titolo}
                        </span>
                        {(v.autore || v.senzaFile) && (
                          <span style={{ display: "block", fontSize: F.minuscolo, color: C.muted }}>
                            {[v.autore, v.senzaFile ? "hai la scheda, non il libro" : ""].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                      <button
                        onClick={() => !gia && onTieni(voce)}
                        disabled={gia}
                        style={{ minHeight: 44, padding: "6px 12px", borderRadius: R.tondo, border: `1px solid ${(gia ? C.green : C.accent)}66`, color: gia ? C.green : C.accent, fontSize: F.minuscolo, whiteSpace: "nowrap" }}
                      >
                        {gia ? "✓ in lista" : "＋ Tieni"}
                      </button>
                      {/* lo hai in un altro volume (la trilogia in uno solo): non manca */}
                      <button
                        onClick={() => onCeLho(voce.id)}
                        aria-label={`Ce l'ho già: ${v.titolo}`}
                        style={{ minHeight: 44, padding: "6px 10px", borderRadius: R.tondo, border: `1px solid ${C.green}55`, color: C.green, fontSize: F.minuscolo, whiteSpace: "nowrap" }}
                      >
                        ✓ Ce l'ho
                      </button>
                    </div>
                  );
                })}
                {r.buchi.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                    <span style={{ flex: 1, minWidth: 0, fontSize: F.nota, color: C.text }}>
                      <span style={{ color: C.muted }}>Numeri che mancano fra i tuoi: </span>
                      {r.buchi.join(", ")}
                    </span>
                    {r.buchi.length <= 3 &&
                      r.buchi.map((n) => {
                        const voce = { id: idNumero(r.saga, "", n), titolo: null, saga: r.saga, numero: n };
                        const gia = inLista.has(voce.id);
                        return (
                          <button key={n} onClick={() => !gia && onTieni(voce)} disabled={gia} style={{ minHeight: 44, padding: "6px 10px", borderRadius: R.tondo, border: `1px solid ${(gia ? C.green : C.accent)}66`, color: gia ? C.green : C.accent, fontSize: F.minuscolo }}>
                            {gia ? `✓ ${n}` : `＋ ${n}`}
                          </button>
                        );
                      })}
                  </div>
                )}
                {r.inArrivo.length > 0 && (
                  <div style={{ fontSize: F.minuscolo, color: C.muted, marginTop: 4 }}>
                    In arrivo: {r.inArrivo.map((v) => v.titolo).join(" · ")}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      {segnati.length > 0 && (
        <p style={{ fontSize: F.minuscolo, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
          {segnati.length === 1 ? "Un volume segnato «ce l'ho» non è nella lista. " : `${segnati.length} volumi segnati «ce l'ho» non sono nella lista. `}
          <button onClick={() => onRimetti(segnati)} style={{ minHeight: 44, padding: "6px 12px", borderRadius: R.tondo, border: `1px solid ${C.border}`, color: C.muted, fontSize: F.minuscolo }}>
            ↺ Rimettili
          </button>
        </p>
      )}
      {soloInArrivo.length > 0 && (
        <p style={{ fontSize: F.minuscolo, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
          {"In pari, aspettano solo un annunciato: "}
          {soloInArrivo.map((r) => `${r.saga} (${r.inArrivo.map((v) => v.titolo).join(", ")})`).join(" · ")}
        </p>
      )}
    </section>
  );
}
