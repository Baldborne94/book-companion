import { useState } from "react";
import { C, F, R, px } from "../data/constants.js";
import BaldMusicNas, { PaginaBaldMusic } from "./BaldMusicNas.jsx";
import { InAscolto } from "./Ascolto.jsx";
import { useViewport } from "../lib/viewport.js";

// LA SALA DELLA MUSICA E' BALDMUSIC (scelto dal lettore nel giro di
// potatura: «tieni solo BaldMusic»). I brani caricati sul dispositivo, le
// cartelle, YouTube, i doppioni e i brani che viaggiavano fra i dispositivi
// sono stati tolti: nella biblioteca del lettore non ce n'era nessuno. Resta
// la musica del NAS in streaming (`lib/navidrome.js`), con «In ascolto» e il
// timer. La raccolta aperta e' una pagina, e l'indietro la chiude prima di
// lasciare la sala: per questo sta in App, come quella della Libreria.
export default function MusicRoom({ music, playerRef, aperta: apertaDaApp, onApri }) {
  const [apertaQui, setApertaQui] = useState(null);
  const aperta = onApri ? apertaDaApp : apertaQui;
  const apri = onApri || setApertaQui;
  const [cerca, setCerca] = useState("");
  const { current, playing, queue } = music;
  const { wide } = useViewport();
  const cercato = cerca.trim();

  return (
    <div
      style={{
        animation: "bc-fade-in 0.4s ease-out",
        display: wide ? "grid" : "block",
        gridTemplateColumns: `${px(360)}px minmax(0, 1fr)`,
        gap: 28,
        alignItems: "start",
      }}
    >
      <div
        style={
          wide
            ? { position: "sticky", top: 8, maxHeight: "calc(100vh - 150px)", overflowY: "auto", borderRadius: R.grande }
            : { marginBottom: 16 }
        }
      >
        <InAscolto ripiegabile={!wide} music={music} playerRef={playerRef} nomeRaccolta={queue?.raccolta ? queue.nome || null : null} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ position: "relative", marginBottom: 10 }}>
          <input
            type="text"
            enterKeyHint="search"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            placeholder="Cerca nella musica"
            aria-label="Cerca nella musica"
            style={{
              width: "100%",
              minWidth: 0,
              minHeight: 44,
              padding: "10px 16px",
              paddingRight: cerca ? 48 : 16,
              borderRadius: R.tondo,
              border: `1px solid ${C.border}`,
              background: C.surface,
              color: C.text,
              fontSize: F.corpo,
              outline: "none",
            }}
          />
          {cerca && (
            <button
              onClick={() => setCerca("")}
              aria-label="Cancella la ricerca"
              style={{ position: "absolute", right: 0, top: "50%", transform: "translateY(-50%)", minWidth: 44, minHeight: 44, color: C.muted, fontSize: F.nota }}
            >
              ✕
            </button>
          )}
        </div>
        {String(aperta || "").startsWith("nd:") ? (
          <PaginaBaldMusic id={aperta} playerRef={playerRef} queue={queue} playing={playing} current={current} cerca={cercato} onChiudi={() => apri(null)} />
        ) : (
          <BaldMusicNas onApri={(id) => { setCerca(""); apri(id); }} playerRef={playerRef} queue={queue} playing={playing} cerca={cercato} />
        )}
      </div>
    </div>
  );
}
