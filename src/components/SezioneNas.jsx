import { useState } from "react";
import { leggiDispositivi, altroveDa } from "../lib/dispositivi.js";
import { dispositivo } from "../lib/tempo.js";
import { C, F, R } from "../data/constants.js";
import { indirizzoNas, salvaIndirizzoNas, provaNas, salvaLibriSulNas, leggiLibriSulNas, fraseNas, fraseRapportoNas, nasDelPosto, fraseRiordinoNas, sparitiDaEliminare } from "../lib/nas.js";

// IL NAS NELLE IMPOSTAZIONI (`lib/nas.js`): l'indirizzo, sul dispositivo
// come le chiavi, la prova del collegamento e il controllo, che dice quali
// libri il NAS ha. Da li' in poi «Apri» su un libro senza file qui lo
// prende dal NAS (App, `prendiDalNasEApri`).
export default function SezioneNas({ libri = [], fileQui = null, onGuarda, onRiordina, onEliminaSchede }) {
  const [scritto, setScritto] = useState(() => indirizzoNas() || "");
  const delPosto = nasDelPosto();
  const [stato, setStato] = useState(null); // { frase, ok }
  const [guardo, setGuardo] = useState(null); // { letti, totale }
  const [noti, setNoti] = useState(() => leggiLibriSulNas());
  // RIORDINA DAL TABLET (`daRiordinareSulNas`): l'elenco dell'ultimo sguardo
  // dato col tasto, ogni riga si toglie, come «Riordina» del disco
  const [riordino, setRiordino] = useState(null); // { voci, tolti }
  // le schede sparite da eliminare: prima l'elenco intero, poi la conferma
  const [elimino, setElimino] = useState(false);

  async function salvaEProva() {
    const url = salvaIndirizzoNas(scritto);
    if (!url) {
      setStato({ ok: false, frase: scritto.trim() ? "Questo non è un indirizzo: scrivilo come «nas.tuarete.ts.net/libri»." : delPosto ? "Torna il NAS da cui è arrivata l'app." : "Indirizzo tolto: i libri non si prendono più dal NAS." });
      if (delPosto && !scritto.trim()) setScritto(delPosto);
      if (!scritto.trim()) salvaLibriSulNas({}, 0);
      setNoti(leggiLibriSulNas());
      return;
    }
    setScritto(url);
    setStato({ ok: null, frase: "Busso al NAS…" });
    setStato(await provaNas(url));
  }

  async function guarda() {
    const url = indirizzoNas();
    if (!url || guardo) return;
    setGuardo({ letti: 0, totale: 0 });
    try {
      // il giro e' quello di App (`allineaColNas`): guarda e mette in pari
      const r = await onGuarda?.(url, { onFile: (letti, totale) => (letti % 25 === 0 || letti === totale) && setGuardo({ letti, totale }) });
      setNoti(leggiLibriSulNas());
      if (r) setRiordino(r.daRiordinare?.length ? { voci: r.daRiordinare, tolti: new Set() } : null);
      setStato(r ? { ok: true, frase: [r.frase, fraseRapportoNas(r.esito)].filter(Boolean).join(" ") } : { ok: null, frase: "Sto già guardando il NAS: riprova fra poco." });
    } catch (e) {
      setStato({ ok: false, frase: fraseNas(e) });
    } finally {
      setGuardo(null);
    }
  }

  async function riordina() {
    const voci = riordino.voci.filter((_, i) => !riordino.tolti.has(i));
    setRiordino(null);
    const e = await onRiordina?.(voci);
    if (!e) return;
    setNoti(leggiLibriSulNas());
    const resto = e.mancati.length || e.fermato || e.chiuso;
    setStato({ ok: resto ? null : true, frase: `${fraseRiordinoNas(e)}.${resto ? " Quel che resta lo ridice «Guarda cosa c'è sul NAS»." : ""}` });
  }

  const dove = (pezzi) => pezzi.slice(0, -1).filter((p, i) => !(i === 0 && p.toLowerCase() === "book-companion")).join(" / ") || "book-companion";
  const quanti = Object.keys(noti.libri || {}).length;
  const perId = new Map(libri.map((b) => [b.id, b]));
  const spariti = Object.entries(noti.spariti || {}).filter(([id]) => perId.has(id));
  // solo coi file di qui contati: senza, ogni scheda sembrerebbe senza file
  const daEliminare = fileQui ? sparitiDaEliminare(libri, noti.spariti, { qui: (id) => fileQui.has(id), sullAltro: (id) => altroveDa(leggiDispositivi(), dispositivo()).has(id) }) : [];
  const tasto = { minHeight: 44, padding: "0 14px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, color: C.text, fontSize: F.nota };
  return (
    <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 10 }}>
      <p style={{ fontSize: F.piccolo, color: C.muted, lineHeight: 1.45 }}>
        {delPosto
          ? "L'app arriva dal NAS: l'indirizzo è già il suo, e quando la apri (al più ogni quarto d'ora) guarda da sola il NAS e si mette in pari: i volumi nuovi entrano, quelli spostati o rinominati cambiano raccolta, serie e numero, e chi non c'è più resta, segnato. Fuori casa serve Tailscale acceso su questo dispositivo."
          : "L'indirizzo della cartella dei libri sul NAS (quella che contiene «book-companion»). Fuori casa serve Tailscale acceso su questo dispositivo. Come preparare il NAS: docs/NAS.md."}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          aria-label="Indirizzo del NAS"
          value={scritto}
          onChange={(e) => setScritto(e.target.value)}
          placeholder="nas.tuarete.ts.net/libri"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          style={{ flex: 1, minWidth: 220, minHeight: 44, padding: "0 12px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: F.nota }}
        />
        <button onClick={salvaEProva} style={tasto}>
          Salva e prova
        </button>
      </div>
      {stato && (
        <p role="status" style={{ fontSize: F.piccolo, color: stato.ok === false ? C.accent : C.muted, lineHeight: 1.45 }}>
          {stato.frase}
        </p>
      )}
      {indirizzoNas() && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button onClick={guarda} disabled={!!guardo} style={tasto}>
            {guardo ? `Guardo il NAS… ${guardo.totale ? `${guardo.letti} di ${guardo.totale}` : ""}` : "🔍 Guarda cosa c'è sul NAS"}
          </button>
          {quanti > 0 && !guardo && (
            <span style={{ fontSize: F.minuscolo, color: C.muted }}>
              {quanti === 1 ? "un libro" : `${quanti} libri`} sul NAS, guardati il {new Date(noti.quando).toLocaleDateString("it-IT")}
            </span>
          )}
        </div>
      )}
      {riordino && onRiordina && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: F.piccolo, color: C.muted, lineHeight: 1.45 }}>
          <div style={{ color: C.text }}>
            {riordino.voci.length === 1 ? "Un volume sul NAS non sta" : `${riordino.voci.length} volumi sul NAS non stanno`} nella cartella che dice la {riordino.voci.length === 1 ? "sua scheda" : "loro scheda"}: li avevi sistemati nell'app prima che il NAS si mettesse in pari da solo. Togli la spunta a quel che non ti convince: le schede non cambiano, si spostano solo i file.
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: "40vh", overflowY: "auto", border: `1px solid ${C.border}`, borderRadius: R.piccolo }}>
            {riordino.voci.map((v, i) => {
              const via = riordino.tolti.has(i);
              return (
                <li key={v.da.join("/")}>
                  <button
                    onClick={() =>
                      setRiordino((r) => {
                        const tolti = new Set(r.tolti);
                        if (tolti.has(i)) tolti.delete(i);
                        else tolti.add(i);
                        return { ...r, tolti };
                      })
                    }
                    aria-pressed={!via}
                    style={{ display: "flex", gap: 8, alignItems: "flex-start", width: "100%", minHeight: 44, padding: "6px 10px", textAlign: "left", color: C.muted, fontSize: F.piccolo }}
                  >
                    <span style={{ color: via ? C.muted : C.accent }}>{via ? "☐" : "☑"}</span>
                    <span style={{ minWidth: 0, overflowWrap: "anywhere", textDecoration: via ? "line-through" : "none" }}>
                      <span style={{ color: via ? C.muted : C.text }}>{v.titolo}</span> · {dove(v.da)} → {dove(v.a)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {riordino.voci.length - riordino.tolti.size > 0 && (
            <button onClick={riordina} style={{ ...tasto, alignSelf: "flex-start", border: `1px solid ${C.accent}88`, color: C.accent }}>
              {`🗂 Riordina ${riordino.voci.length - riordino.tolti.size} sul NAS`}
            </button>
          )}
        </div>
      )}
      {spariti.length > 0 && (
        <div style={{ fontSize: F.piccolo, color: C.muted, lineHeight: 1.45 }}>
          <div style={{ color: C.text }}>{spariti.length === 1 ? "Un volume non è più sul NAS" : `${spariti.length} volumi non sono più sul NAS`}: la scheda resta, con letture e segnalibri.</div>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {spariti.slice(0, 20).map(([id, pezzi]) => (
              <li key={id}>
                {perId.get(id).title} <span style={{ color: C.muted }}>· stava in {pezzi.slice(0, -1).filter((p) => p.toLowerCase() !== "book-companion").join(" / ") || "book-companion"}</span>
              </li>
            ))}
            {spariti.length > 20 && <li>e altri {spariti.length - 20}</li>}
          </ul>
          {onEliminaSchede && daEliminare.length > 0 && (
            <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              {elimino ? (
                <>
                  <span style={{ flexBasis: "100%", color: C.text }}>{`Elimino ${daEliminare.length === 1 ? "questa scheda" : `queste ${daEliminare.length} schede`}, come «Elimina» nella scheda: se ne vanno anche segni e lettura. Il file non c'è né qui, né sul NAS, né sull'altro dispositivo.`}</span>
                  <ul style={{ flexBasis: "100%", margin: 0, paddingLeft: 18, maxHeight: 280, overflowY: "auto" }}>
                    {daEliminare.map((b) => (
                      <li key={b.id}>
                        <span style={{ color: C.text }}>{b.title}</span>
                        {b.saga ? ` · ${b.saga}` : ""}
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => {
                      setElimino(false);
                      onEliminaSchede(daEliminare.map((b) => b.id));
                    }}
                    style={{ ...tasto, border: `1px solid ${C.accent}88`, color: C.accent }}
                  >
                    {`🗑 Sì, elimina ${daEliminare.length === 1 ? "la scheda" : `le ${daEliminare.length} schede`}`}
                  </button>
                  <button onClick={() => setElimino(false)} style={tasto}>
                    Annulla
                  </button>
                </>
              ) : (
                <button onClick={() => setElimino(true)} style={tasto}>
                  {`🗑 Elimina ${daEliminare.length === 1 ? "la scheda" : `le ${daEliminare.length} schede`} senza file da nessuna parte…`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
