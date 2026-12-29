import { forwardRef, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { registerSW } from "virtual:pwa-register";
import {
  C,
  FONT_TITLE,
  SECTIONS,
  THEMES,
  DEFAULT_THEME,
  applyAppTheme,
  SCALE_UI,
  leggiScalaUI,
  applicaScalaUI,
  risolviScala,
  scalaDi,
  AUTO,
  corpoAlFattore,
  px,
  F,
  R,
} from "./data/constants.js";
import Foliage from "./components/Foliage.jsx";
import Scrolls from "./components/Scrolls.jsx";
import { CandleIcon, BooksIcon, MusicIcon, LeafIcon, ScrollIcon, CloudIcon } from "./components/Icons.jsx";
import { SezioneOracolo } from "./components/TettoOracolo.jsx";
import SezioneDizionario from "./components/SezioneDizionario.jsx";
import SezioneLexicanum from "./components/SezioneLexicanum.jsx";

import { loadReaderSettings, saveReaderSettings } from "./lib/readerSettings.js";
import { loadBooks, saveBooks, removeBookMeta, setLastOpened, getLastOpened, getStatus, setStatus, timbraScheda, getSchedaAt, getLetturaAt, getProgress, touchBook, versoDelLibro, tipiDi, tipoDi } from "./lib/library.js";
import { segnaposto } from "./lib/segnaposto.js";
import { libroDellaScheda } from "./lib/schedaMusica.js";
import { leggiSalvaschermo, fase, prossimoCambio } from "./lib/salvaschermo.js";
import Salvaschermo, { SezioneSalvaschermo } from "./components/Salvaschermo.jsx";
import { ascoltaCopertine, chiaveMin, minBuona, LATO_MIN } from "./lib/miniature.js";
import { dimenticaGrande } from "./lib/copertinaGrande.js";
import { removeBookData, removeFileOnly, requestPersistence, listCoverIds, putCover, getFile, getCover, getAux, vociAuxPrefisso, misureCopertine } from "./lib/bookStore.js";
import { cercaNuovaVersione, cercaInSilenzio, siAggiornaNascosta, siAggiornaAllAvvio, attesaPrimaDiRicaricare } from "./lib/aggiornamenti.js";
import Guasto from "./components/Guasto.jsx";
import Home from "./components/Home.jsx";
import MusicPlayer from "./components/MusicPlayer.jsx";
import { getBookMusic, setBookMusic, legameMusica, comeRiprendere } from "./lib/music.js";
import { getJump, clearJump, getMarks, getCfi } from "./lib/annotations.js";
import { doppioniInBiblioteca } from "./lib/doppioni.js";
import { aRiposo } from "./lib/riposo.js";
import { daAvvisare } from "./lib/oracle.js";
import { creaIndietro } from "./lib/indietro.js";
import { salaPossibile } from "./lib/salaPossibile.js";
import { nextInSaga } from "./lib/saga.js";
import { isSyncConfigured } from "./lib/supabase.js";
import { fraseGiro, ricordaGiro, avvisoArrivi } from "./lib/resoconto.js";
import { annotaErrore } from "./lib/registro.js";
import SezioneGuasti from "./components/SezioneGuasti.jsx";
import { leggiDispositivi, altroveDa, percheNonSiApre } from "./lib/dispositivi.js";
import { scegliDalDisco } from "./lib/sceltaFile.js";
import { erroreDelLink } from "./lib/accesso.js";
import { tipiDaScegliere } from "./lib/importBook.js";
import { PUNTO_PRONTO } from "./lib/kosync.js";
import { inviaPuntoKindle, getSession, syncNow, localFileIds, onAuthChange, togliFileDalCloud, convertiLibroInCbz, caricaCopertina, impronteDelNas } from "./lib/sync.js";
import { schedaSenzaFile, giaSulloScaffale, copertinaDalCatalogo, fraseAggiunte } from "./lib/senzaFile.js";
import { preparaCopertina } from "./lib/copertina.js";
import { rifaiCammino } from "./lib/cammino.js";
import { riordinaDisco, fraseRiordino, fraseDaParte, fraseRimessi, fraseAbbinati, vociDalDisco, schedeDalDisco, controllaDisco, ELIMINATI } from "./lib/disco.js";
import { conICambi, senzaINuovi, fraseAllineamento, nelCestino } from "./lib/allineaNas.js";
import { importaDaFuori, resoconto, importFiles } from "./lib/importBook.js";
import SezioneNas from "./components/SezioneNas.jsx";
import SezioneKindle from "./components/SezioneKindle.jsx";
import { leggiFuori, raccolteFuori, libriFuori } from "./lib/fuoriDalKindle.js";
import { copieLassu, conLeCopie, copieVecchie, fumettiDaCopiare, copiaTutti, fraseCopie, serieInLettura, inOrdineDiLettura, CARTELLA_COPIE } from "./lib/fumettiKindle.js";
// quanto aspetta un libro preso dal NAS di essere entrato, prima di non aprirsi piu' da solo
const APRI_DAL_NAS_ENTRO = 120_000;
// quanto un lavoro sul NAS aspetta il giro che lo guarda (`aspettaIlGiroDelNas`)
const ATTESA_NAS = 10 * 60_000;
// la versione nuova: i tentativi di questa apertura (per non ricaricare in
// tondo), e per quanto valgono
const SW_PROVATO = "bc_sw_provato";
const PROVATO_DA = 60_000;
import { urlNas, daPrendereSulNas, prendiDalNas, fraseNas, daGuardareDaSolo, guardaIlNas, ricordaIlNas, blobDalNas, elencoNas, libriSulNas, fraseRapportoNas, GUARDA_OGNI, muoviSenzaCoprire, caricaSulNas, indirizzoNas, leggiLibriSulNas, casaSulNas, daRiordinareSulNas, riordinaSulNas, memoriaDopoIlRiordino, fraseRiordinoNas } from "./lib/nas.js";
import SezioneHardcover from "./components/SezioneHardcover.jsx";
import { EVENTO as EVENTO_CHIAVI } from "./lib/chiaviInViaggio.js";
import { CAMBIATE as IMMAGINI_STANZA_CAMBIATE } from "./lib/immaginiStanza.js";
import { cbrDaConvertire, convertiTutti, resocontoConversioni, ricordaLavoro, lavoroSospeso, dimenticaLavoro, restantiDelLavoro, formatiDi } from "./lib/convertiCbr.js";
import BarraLavoro from "./components/BarraLavoro.jsx";
import { spiegaSync, schedaDiversa, eDiRete } from "./lib/syncCore.js";
import { useViewport } from "./lib/viewport.js";
import { sezioneDaUrl, fileDaLancio, pulisciUrl } from "./lib/lancio.js";
import { comincia, segnaVita, segnaAttivita, smetti, dispositivo } from "./lib/tempo.js";
import { sincronizzaPresto, DAVANTI } from "./lib/presto.js";
import { parti, segnaAvvio } from "./lib/tempi.js";

// L'ingresso porta l'insegna dell'atmosfera scelta: candela di notte,
// foglia nel boschetto, pergamena nell'archivio.
const THEME_ICON = { night: CandleIcon, grove: LeafIcon, citadel: ScrollIcon };
const themeIcon = (id) => THEME_ICON[id] || CandleIcon;
const navIcon = (sectionId, themeId) =>
  sectionId === "home" ? themeIcon(themeId) : sectionId === "library" ? BooksIcon : MusicIcon;

// LE STANZE CHE SI APRONO DI RADO NON STANNO NEL PACCHETTO DELL'AVVIO: il
// cammino, «Da prendere» coi suoi consigli, il quaderno, la mappa, il
// diario, il giardino, la sala della musica e il pannello della nuvola.
// Misurato: tolte, il pacchetto che il tablet legge e compila a ogni avvio
// scende di un quarto. Per non pagarle al primo tocco si scaricano DOPO,
// quando l'app e' ferma (`precaricaStanze`): chi apre il quaderno un minuto
// dopo l'avvio lo trova gia' pronto, e senza rete le serve il service
// worker, che le tiene tutte.
const STANZE = {
  // la Libreria e la scheda del libro per prime: sono le stanze che si
  // aprono di piu', e all'avvio l'Ingresso non le usa
  Library: () => import("./components/Library.jsx"),
  BookSheet: () => import("./components/BookSheet.jsx"),
  QuoteGarden: () => import("./components/QuoteGarden.jsx"),
  ReadingDiary: () => import("./components/ReadingDiary.jsx"),
  Quaderno: () => import("./components/Quaderno.jsx"),
  DaPrendere: () => import("./components/DaPrendere.jsx"),
  AggiungiSenzaFile: () => import("./components/AggiungiSenzaFile.jsx"),
  Mappa: () => import("./components/Mappa.jsx"),
  Cammino: () => import("./components/Cammino.jsx"),
  MusicRoom: () => import("./components/MusicRoom.jsx"),
  SyncPanel: () => import("./components/SyncPanel.jsx"),
};
const Library = lazy(STANZE.Library);
const BookSheet = lazy(STANZE.BookSheet);
const QuoteGarden = lazy(STANZE.QuoteGarden);
const ReadingDiary = lazy(STANZE.ReadingDiary);
const DalKindle = lazy(() => import("./components/DalKindle.jsx"));
const Quaderno = lazy(STANZE.Quaderno);
const DaPrendere = lazy(STANZE.DaPrendere);
const AggiungiSenzaFile = lazy(STANZE.AggiungiSenzaFile);
const Mappa = lazy(STANZE.Mappa);
const Cammino = lazy(STANZE.Cammino);
const MusicRoom = lazy(STANZE.MusicRoom);
const SyncPanel = lazy(STANZE.SyncPanel);
// la sala NON si precarica a riposo: porta con sé three.js, mezzo mega da
// compilare, e chi non ci entra non lo paga
const Sala = lazy(() => import("./components/Sala.jsx"));
function precaricaStanze() {
  // una alla volta e a riposo: scaricarle tutte insieme appena partiti
  // toglierebbe al primo disegno proprio il tempo che si voleva liberare
  if (navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || "")) return;
  // Il service worker conserva anche le altre sezioni per l'uso offline.
  const coda = [STANZE.Library, STANZE.BookSheet];
  const prossima = () => {
    const f = coda.shift();
    if (!f) return;
    f().catch(() => {}).finally(() => aRiposo(prossima));
  };
  aRiposo(prossima);
}
const Reader = lazy(() => import("./components/Reader.jsx"));
const PdfReader = lazy(() => import("./components/PdfReader.jsx"));
const ComicReader = lazy(() => import("./components/ComicReader.jsx"));

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Stardust({ theme }) {
  const m = theme.motes;
  const stars = useMemo(() => {
    if (reducedMotion()) return [];
    return Array.from({ length: 20 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      size: m.size[0] + Math.random() * (m.size[1] - m.size[0]),
      duration: 20 + Math.random() * 16,
      delay: -Math.random() * 30,
      gold: i % 3 === 0,
    }));
  }, [theme.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stars.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: 1,
      }}
    >
      {stars.map((s) => (
        <span
          key={s.id}
          style={{
            position: "absolute",
            left: `${s.left}%`,
            [m.from === "top" ? "top" : "bottom"]: "-6vh",
            fontSize: s.size,
            color: s.gold ? C.accent : C.arcane,
            opacity: 0,
            animation: `${m.anim} ${s.duration}s linear ${s.delay}s infinite`,
            willChange: "transform, opacity",
          }}
        >
          {m.char}
        </span>
      ))}
    </div>
  );
}

// LA NUVOLA HA UN NOME COME «IMPOSTAZIONI» (il giro di controllo alla misura
// del tablet: dall'altra parte il tasto diceva cos'era, la nuvola era un
// glifo muto). Stessa pillola, stesso bordo; sul telefono, come l'altro,
// solo il glifo, e il nome resta nell'etichetta. Collegata si accende d'oro.
const TastoNuvola = forwardRef(function TastoNuvola({ onSync, syncing, signedIn, alto, glifo, conNome }, ref) {
  return (
    <button
      ref={ref}
      onClick={onSync}
      aria-label="Sincronizzazione"
      style={{
        height: alto,
        padding: "0 12px",
        borderRadius: R.tondo,
        border: `1px solid ${signedIn ? `${C.accent}88` : C.border}`,
        display: "flex",
        alignItems: "center",
        gap: 6,
        flexShrink: 0,
        color: signedIn ? C.accent : C.muted,
        fontSize: F.piccolo,
        opacity: syncing ? 0.6 : 1,
        animation: syncing ? "bc-flicker 1.6s ease-in-out infinite" : "none",
      }}
    >
      <CloudIcon size={glifo} active={signedIn} />
      {conNome && "Sincronizza"}
    </button>
  );
});

function CompactHeader({ onSync, signedIn, syncing, theme, onTheme, stretto }) {
  const I = themeIcon(theme.id);
  return (
    <header
      style={{
        position: "relative",
        zIndex: 2,
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 16px 6px",
      }}
    >
      <span
        style={{
          color: C.accent,
          flexShrink: 0,
          animation: "bc-flicker 6s ease-in-out infinite",
          filter: `drop-shadow(0 0 10px ${C.accent}66)`,
        }}
      >
        <I size={px(26)} active />
      </span>
      {/* SU UNA RIGA: a 360 px «Book / Companion» andava a capo e
          l'intestazione si mangiava due righe di pagina */}
      <span style={{ flex: 1, minWidth: 0, fontFamily: FONT_TITLE, fontSize: F.titolo, fontWeight: 600, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        Book Companion
      </span>
      {/* stessa cura dell'intestazione grande: la parola scritta accanto al
          glifo. Qui il titolo ha gia' `minWidth: 0`, quindi si stringe lui
          se lo schermo e' corto. */}
      <button
        onClick={onTheme}
        aria-label="Impostazioni: aspetto, Oracolo, sincronizzazione"
        style={{
          height: px(40),
          padding: "0 12px",
          borderRadius: R.tondo,
          border: `1px solid ${C.border}`,
          display: "flex",
          alignItems: "center",
          gap: 6,
          flexShrink: 0,
          color: C.muted,
          fontSize: F.piccolo,
        }}
      >
        <I size={px(19)} />
        {/* sul telefono il glifo basta: il nome resta nell'etichetta */}
        {!stretto && "Impostazioni"}
      </button>
      <TastoNuvola onSync={onSync} syncing={syncing} signedIn={signedIn} alto={px(40)} glifo={px(19)} conNome={!stretto} />
    </header>
  );
}

const GIOCO = 8;

function Header({ onSync, syncing, signedIn, theme, onTheme, motto = true }) {
  // IL TITOLO STA FRA I TASTI SOLO SE CI STA. I due tasti stavano in
  // `position: absolute` in cima, e il titolo nel flusso, largo quanto lo
  // schermo: sul tablet non si toccavano per caso, sul telefono la candela
  // del titolo — che ha un `filter`, quindi un suo contesto di
  // sovrapposizione dipinto DOPO i tasti — copriva «Impostazioni» e si
  // prendeva il tocco (misurato a 412: il centro del tasto restituiva lo svg
  // dell'h1). Adesso e' una griglia a tre colonne con le laterali uguali,
  // cosi' il titolo resta al centro dello schermo; se non ci sta fra i due
  // tasti scende sotto, a tutta riga. Si misura, non si indovina una soglia:
  // la scala della scrittura cambia la larghezza del titolo e dei tasti.
  const testaRef = useRef(null);
  const impRef = useRef(null);
  const nuvolaRef = useRef(null);
  const titoloRef = useRef(null);
  const [affiancato, setAffiancato] = useState(true);
  useLayoutEffect(() => {
    const misura = () => {
      const testa = testaRef.current;
      if (!testa || !titoloRef.current || !impRef.current || !nuvolaRef.current) return;
      const cs = getComputedStyle(testa);
      const dentro = testa.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const lato = Math.max(impRef.current.offsetWidth, nuvolaRef.current.offsetWidth);
      // la copia nascosta sta su una riga sola: e' la larghezza che il
      // titolo vorrebbe, qualunque sia la riga su cui sta adesso
      setAffiancato(dentro - 2 * (lato + GIOCO) >= titoloRef.current.offsetWidth);
    };
    misura();
    const ro = new ResizeObserver(misura);
    ro.observe(testaRef.current);
    return () => ro.disconnect();
  }, [theme.id]);
  return (
    <header
      ref={testaRef}
      style={{
        position: "relative",
        zIndex: 2,
        padding: "16px 14px 14px",
        textAlign: "center",
        display: "grid",
        gridTemplateColumns: "1fr auto 1fr",
        alignItems: "center",
        columnGap: GIOCO,
      }}
    >
      {/* UN'ICONA SPENTA IN MEZZO ALLE FOGLIE NON SI TROVA. Era una foglia
          grigia nell'angolo, e sul Rifugio Silvano lo sfondo E' fatto di
          foglie: il lettore cercava dove regolare la misura e non trovava
          niente da toccare («dove regolo le dimensioni?»). Adesso porta la
          parola scritta — un bersaglio con un nome sopra si trova sempre,
          un glifo muto no. */}
      <div style={{ gridColumn: "1", gridRow: "1", justifySelf: "start" }}>
      <button
        ref={impRef}
        onClick={onTheme}
        aria-label="Impostazioni: aspetto, Oracolo, sincronizzazione"
        style={{
          height: px(42),
          padding: "0 13px",
          borderRadius: R.tondo,
          border: `1px solid ${C.border}`,
          display: "flex",
          alignItems: "center",
          gap: 7,
          color: C.muted,
          fontSize: F.piccolo,
        }}
      >
        {(() => {
          const I = themeIcon(theme.id);
          return <I size={px(20)} />;
        })()}
        Impostazioni
      </button>
      </div>
      <div style={{ gridColumn: "3", gridRow: "1", justifySelf: "end" }}>
      <TastoNuvola ref={nuvolaRef} onSync={onSync} syncing={syncing} signedIn={signedIn} alto={px(42)} glifo={px(20)} conNome />
      </div>
      {/* dentro un riquadro nullo che taglia: a scala doppia la copia su
          una riga e' piu' larga del telefono, e senza il taglio farebbe
          scorrere la pagina di lato */}
      <div aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: 0, height: 0, overflow: "hidden" }}>
      <span
        ref={titoloRef}
        style={{
          display: "inline-block",
          visibility: "hidden",
          whiteSpace: "nowrap",
          fontFamily: FONT_TITLE,
          fontWeight: 700,
          fontSize: px(30),
          letterSpacing: "0.04em",
          // la candela davanti al titolo: il glifo piu' il suo margine
          paddingLeft: px(26) + 8,
        }}
      >
        Book Companion
      </span>
      </div>
      <h1
        style={{
          gridColumn: affiancato ? "2" : "1 / -1",
          gridRow: affiancato ? "1" : "2",
          marginTop: affiancato ? 0 : 10,
          minWidth: 0,
          fontFamily: FONT_TITLE,
          fontWeight: 700,
          // TESTO, non illustrazione. Sopra i 28px la scala lascia
          // passare i numeri a mano perche' li' ci sono le emoji grosse
          // delle schermate vuote — ma questo e' il titolo dell'app, e
          // restava fermo mentre tutto il resto raddoppiava.
          fontSize: px(30),
          letterSpacing: "0.04em",
          color: C.text,
          textShadow: `0 0 18px ${C.accent}55, 0 0 42px ${C.accent}22`,
        }}
      >
        <span
          style={{
            display: "inline-block",
            verticalAlign: "-3px",
            marginRight: 8,
            color: C.accent,
            animation: "bc-flicker 6s ease-in-out infinite",
            filter: `drop-shadow(0 0 10px ${C.accent}66)`,
          }}
        >
          {(() => {
            const I = themeIcon(theme.id);
            return <I size={px(26)} active />;
          })()}
        </span>
        Book Companion
      </h1>
      {/* IL MOTTO È UN BENVENUTO, e sta sull'Ingresso: nelle altre sezioni
          era una riga in più sopra i libri (i ritocchi al tema) */}
      {motto && (
        <p
          style={{
            gridColumn: "1 / -1",
            marginTop: 2,
            fontSize: F.corpo,
            fontStyle: "italic",
            color: C.muted,
          }}
        >
          {theme.tagline}
        </p>
      )}
    </header>
  );
}

function BottomNav({ section, goTo, themeId }) {
  return (
    <nav
      style={{
        position: "relative",
        zIndex: 10,
        display: "flex",
        justifyContent: "space-around",
        alignItems: "stretch",
        // LA BARRA CRESCE CON LA SUA SCRITTA. Ferma a 40 con la levetta al
        // massimo, la scritta da 26px ci stava dentro per il rotto della
        // cuffia e i glifi restavano quelli di prima: testo gigante e icone
        // minuscole in una barra che non si muoveva.
        height: px(40),
        flexShrink: 0,
        boxSizing: "content-box",
        background: `${C.surface}f2`,
        backdropFilter: "blur(8px)",
        borderTop: `1px solid ${C.border}`,
        // il margine di sistema su Android arriva a decine di px e
        // raddoppiava la barra: se ne prende quel tanto che basta
        paddingBottom: "min(env(safe-area-inset-bottom, 0px), 8px)",
      }}
    >
      {SECTIONS.map((s) => {
        const active = s.id === section;
        return (
          <button
            key={s.id}
            onClick={() => goTo(s.id)}
            aria-current={active ? "page" : undefined}
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: px(7),
              color: active ? C.accent : C.muted,
              transition: "color 0.2s ease-out",
            }}
          >
            <span
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: px(32),
                height: px(27),
                borderRadius: R.piccolo,
                background: active ? `${C.accent}1c` : "transparent",
                filter: active ? `drop-shadow(0 0 7px ${C.accent}66)` : "none",
                transition: "background 0.2s ease-out, filter 0.2s ease-out",
              }}
            >
              {(() => {
                const I = navIcon(s.id, themeId);
                return <I size={px(20)} active={active} />;
              })()}
            </span>
            <span style={{ fontSize: F.piccolo, fontWeight: active ? 600 : 400 }}>{s.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  return (
    <div
      style={{
        position: "fixed",
        // sta sopra la barra in basso, che adesso cresce con la levetta
        bottom: px(86),
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 60,
        maxWidth: `min(92vw, ${px(480)}px)`,
        padding: "11px 18px",
        borderRadius: R.piccolo,
        border: `1px solid ${C.border}`,
        background: `${C.card}f5`,
        color: C.text,
        fontSize: F.nota,
        textAlign: "center",
        boxShadow: `0 0 30px ${C.arcane}22, 0 8px 24px #00000066`,
        animation: "bc-fade-in 0.25s ease-out",
      }}
    >
      {toast.message}
      {toast.action && (
        <button
          onClick={() => {
            toast.action.onClick();
            onDismiss();
          }}
          style={{
            marginLeft: 12,
            padding: "5px 14px",
            borderRadius: R.tondo,
            border: `1px solid ${C.accent}`,
            color: C.accent,
            fontSize: F.nota,
            fontWeight: 600,
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}

// QUANTO E' GRANDE LA SCRITTURA, e sta qui dentro perche' e' la stessa
// domanda del tema: com'e' fatta l'app da guardare. Un pannello a parte
// vorrebbe dire un'altra voce nel menu, un altro livello per il tasto
// indietro, e due posti dove cercare la stessa cosa.
//
// Si sceglie a tasti, come i generi e il tetto dell'Oracolo: su un tablet
// un cursore da trascinare e' il comando piu' difficile che ci sia, e qui
// i gradini sono quattro.
function MisuraPicker({ current, onPick, consigliata }) {
  return (
    <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
      <h3
        style={{
          fontFamily: FONT_TITLE,
          fontSize: F.titoletto,
          fontWeight: 600,
          color: C.text,
          marginBottom: 4,
        }}
      >
        Quanto grande?
      </h3>
      <p style={{ fontSize: F.piccolo, color: C.muted, marginBottom: 10, lineHeight: 1.45 }}>
        La scrittura di tutta l'app. Vale per questo dispositivo: il testo dei libri ha la sua
        misura, nelle impostazioni del lettore.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {/* L'AUTOMATICA DICE COSA HA DECISO. Un automatismo muto è un
            automatismo su cui non si può essere d'accordo: se sbaglia, chi
            guarda non sa nemmeno che c'è stata una scelta. E si scrive nella
            misura che ha scelto, come tutti gli altri tasti. */}
        <button
          onClick={() => onPick(AUTO)}
          style={{
            minHeight: 44,
            padding: "8px 14px",
            borderRadius: R.tondo,
            border: `1px solid ${current === AUTO ? C.accent : C.border}`,
            background: current === AUTO ? `${C.accent}22` : "transparent",
            color: current === AUTO ? C.accent : C.muted,
            fontSize: corpoAlFattore(scalaDi(consigliata).fattore),
          }}
        >
          Automatica
          <span style={{ opacity: 0.75, fontSize: F.minuscolo }}>
            {" "}· {scalaDi(consigliata).label.toLowerCase()}
          </span>
        </button>
        {SCALE_UI.map((s) => {
          const attivo = s.id === current;
          return (
            <button
              key={s.id}
              onClick={() => onPick(s.id)}
              style={{
                // il bersaglio non scala con la levetta: 44px e' il dito,
                // e il dito non cambia misura
                minHeight: 44,
                padding: "8px 14px",
                borderRadius: R.tondo,
                border: `1px solid ${attivo ? C.accent : C.border}`,
                background: attivo ? `${C.accent}22` : "transparent",
                color: attivo ? C.accent : C.muted,
                // OGNI TASTO SI SCRIVE NELLA MISURA CHE OFFRE: e' il solo
                // modo di scegliere guardando invece che indovinando
                fontSize: corpoAlFattore(s.fattore),
              }}
            >
              {s.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Impostazioni({ current, onPick, onClose, misura, onMisura, consigliata, onSync, onMappa, lex, onLex, onFermaLex, fan, onFan, onFermaFan, imm, onImm, onFermaImm, ill, onIll, onFermaIll, wikt, onWikt, onFermaWikt, libri = [], fileQui = null, onGuardaNas, onRiordinaNas, onEliminaSchede, onCopieKindle, contaCopieKindle }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 55,
        background: "#08061199",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        animation: "bc-fade-in 0.25s ease-out",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: px(440),
          // IL PANNELLO DEVE STARE DENTRO LO SCHERMO, SEMPRE. A due volte
          // la scala questa scheda arriva a 1084px in un'area alta 730 e
          // sbordava sopra E sotto: i tasti per tornare a una misura più
          // piccola finivano fuori, cioè scegliere «Massima» era una porta
          // che si chiudeva alle spalle. Misurato, non temuto.
          maxHeight: "100%",
          overflowY: "auto",
          borderRadius: R.grande,
          border: `1px solid ${C.border}`,
          background: `linear-gradient(180deg, ${C.card}, ${C.surface})`,
          boxShadow: `0 0 60px ${C.arcane}22, 0 20px 50px #00000088`,
          padding: 22,
        }}
      >
        {/* UNA STANZA SOLA PER LE COSE DELL'APP. Il pannello era «Aspetto»
            e teneva tema e misura; la chiave dell'Oracolo, la sua scadenza e
            il tetto del mese vivevano invece dentro le schede dell'Oracolo,
            cioe' raggiungibili solo mentre l'Oracolo lo stavi usando — e la
            chiave si cambia PRIMA che smetta di funzionare, quando l'Oracolo
            non lo stai aprendo affatto. Adesso c'e' un posto dove andare a
            cercarle, ed e' quello che il lettore ha chiesto. */}
        <h2 style={{ fontFamily: FONT_TITLE, fontSize: F.titolo, fontWeight: 600, color: C.text }}>
          Impostazioni
        </h2>
        <h3
          style={{
            fontFamily: FONT_TITLE,
            fontSize: F.titoletto,
            fontWeight: 600,
            color: C.text,
            margin: "12px 0 10px",
          }}
        >
          Dove vuoi leggere?
        </h3>
        {Object.values(THEMES).map((t) => {
          const active = t.id === current;
          return (
            <button
              key={t.id}
              onClick={() => onPick(t.id)}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 14,
                textAlign: "left",
                padding: "13px 15px",
                marginBottom: 10,
                borderRadius: R.medio,
                border: `1px solid ${active ? t.colors.accent : C.border}`,
                background: t.gradient,
              }}
            >
              <span style={{ color: t.colors.accent, flexShrink: 0 }}>
                {(() => {
                  const I = themeIcon(t.id);
                  return <I size={px(26)} active={active} />;
                })()}
              </span>
              <span style={{ flex: 1 }}>
                <span
                  style={{
                    display: "block",
                    fontFamily: FONT_TITLE,
                    fontWeight: 600,
                    fontSize: F.rilievo,
                    color: t.colors.text,
                  }}
                >
                  {t.label}
                </span>
                <span style={{ display: "block", fontSize: F.piccolo, color: t.colors.muted }}>{t.hint}</span>
              </span>
              {active && <span style={{ color: t.colors.accent, fontSize: F.rilievo }}>✓</span>}
            </button>
          );
        })}
        <MisuraPicker current={misura} onPick={onMisura} consigliata={consigliata} />

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            Il salvaschermo
          </h3>
          <SezioneSalvaschermo />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            Il NAS
          </h3>
          <SezioneNas libri={libri} fileQui={fileQui} onGuarda={onGuardaNas} onRiordina={onRiordinaNas} onEliminaSchede={onEliminaSchede} />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            Il Kindle
          </h3>
          <SezioneKindle onCopie={onCopieKindle} contaCopie={contaCopieKindle} />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            L'Oracolo
          </h3>
          <SezioneOracolo />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            Le serie da Hardcover
          </h3>
          <SezioneHardcover />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            Il dizionario
          </h3>
          <SezioneDizionario wikt={wikt} onScaricaWikt={onWikt} onFermaWikt={onFermaWikt} />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            I wiki del 40K
          </h3>
          <SezioneLexicanum
            lavoro={lex}
            onScarica={onLex}
            onFerma={onFermaLex}
            lavoroFan={fan}
            onScaricaFan={onFan}
            onFermaFan={onFermaFan}
            immagini={imm}
            onImmagini={onImm}
            onFermaImmagini={onFermaImm}
            illustrazioni={ill}
            onIllustrazioni={onIll}
            onFermaIllustrazioni={onFermaIll}
          />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            Se qualcosa non va
          </h3>
          <SezioneGuasti />
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          {/* COSA SA FARE L'APP, e sta qui perché è la stanza dove uno
              viene quando si chiede qualcosa sull'app invece che sui suoi
              libri. Non compare mai da sé e non si mette in mezzo: una
              mappa serve il giorno che la cerchi, e un tutorial che si
              apre da solo lo si impara a chiudere senza leggerlo. */}
          <button
            onClick={onMappa}
            style={{
              width: "100%",
              minHeight: 44,
              padding: "10px 14px",
              textAlign: "left",
              borderRadius: R.medio,
              border: `1px solid ${C.border}`,
              background: C.surface,
              color: C.text,
              fontSize: F.corpo,
            }}
          >
            📖 Cosa sa fare l'app
            <span style={{ display: "block", color: C.muted, fontSize: F.piccolo, marginTop: 2 }}>
              Le funzioni raccolte per dove stanno, con accanto da dove si aprono
            </span>
          </button>
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <h3
            style={{
              fontFamily: FONT_TITLE,
              fontSize: F.titoletto,
              fontWeight: 600,
              color: C.text,
              marginBottom: 8,
            }}
          >
            La sincronizzazione
          </h3>
          {/* NON si ricopia qui dentro: e' un pannello suo, con l'accesso, lo
              spazio e i tomi da portare a casa. Qui ci sta la porta, perche'
              questa e' la stanza dove uno viene a cercare le impostazioni —
              non trovarci nemmeno un rimando vorrebbe dire mandarlo via. */}
          <button
            onClick={onSync}
            style={{
              minHeight: 44,
              padding: "8px 14px",
              borderRadius: R.tondo,
              border: `1px solid ${C.border}`,
              color: C.muted,
              fontSize: F.corpo,
            }}
          >
            ☁ Sincronizzazione nel cloud
          </button>
        </div>
        <div style={{ marginTop: 8, textAlign: "right" }}>
          <button onClick={onClose} style={{ color: C.muted, fontSize: F.nota }}>
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}

import { riprovaSchede } from "./lib/oracoloKindle.js";

export default function App() {
  useEffect(() => {
    const riprova = () => {
      if (!document.hidden) riprovaSchede(getStatus).catch(() => {});
    };
    riprova();
    const timer = setInterval(riprova, 300000);
    window.addEventListener("online", riprova);
    document.addEventListener("visibilitychange", riprova);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", riprova);
      document.removeEventListener("visibilitychange", riprova);
    };
  }, []);

  // la sezione la puo' dire l'URL: sono le scorciatoie dell'icona
  // («Libreria», «Musica»), e si legge prima del primo render
  const [section, setSection] = useState(() => sezioneDaUrl(window.location.search, SECTIONS) || "home");
  const [focusSaga, setFocusSaga] = useState(null);
  // «Apri con»: i file che il sistema ci passa entrano in Libreria dalla
  // stessa porta dell'input, e la Libreria dice quando ha finito
  const [daImportare, setDaImportare] = useState(null);
  const sceltaRef = useRef(null);
  // I BYTE SONO APPENA CAMBIATI, e lo dice chi li ha cambiati.
  //
  // Segnalato dal lettore: «ho tolto un po' di ebook e tenuto solo la
  // scheda, non dovrei vedere aggiornarsi lo spazio di archiviazione?».
  // La Libreria le sue due misure le chiede una volta sola — il peso sul
  // dispositivo quando cambia la biblioteca, il secchio all'apertura dello
  // scaffale — e togliere un ebook non e' ne' l'una ne' l'altra cosa: la
  // scheda resta, quindi lassu' un file in meno e qui una riga identica.
  // Peggio: `updateBooks` cambia `books` PRIMA che il file sia sparito,
  // quindi quella misura si rileggeva anche troppo presto, sui byte ancora
  // al loro posto. Questo numero cresce quando i byte sono andati via
  // davvero, e la Libreria rilegge tutt'e due.
  const [spazioCambiato, setSpazioCambiato] = useState(0);
  const { tall, stretto, largo } = useViewport();
  // la saga vale solo per il salto dalla home: tornando dal menu la
  // libreria deve ritrovarsi intera
  const navigate = (id) => {
    setFocusSaga(null);
    // uscendo dalla Libreria la raccolta aperta si chiude: rientrando si
    // riparte da tutte le raccolte
    if (id !== "library") setRaccolta(null);
    if (id === "library" && section !== "library") parti("libreria");
    setSection(id);
  };
  const [books, setBooks] = useState(() => loadBooks());
  // l'avvio si misura al primo disegno (`lib/tempi.js`)
  useEffect(() => segnaAvvio({ n: books.length }), []);
  const [openId, setOpenId] = useState(null);
  const [readingId, setReadingId] = useState(null);
  const [readingStart, setReadingStart] = useState(null);
  const [gardenOpen, setGardenOpen] = useState(false);
  const [diaryOpen, setDiaryOpen] = useState(false);
  const [dalKindleOpen, setDalKindleOpen] = useState(false);
  const [quadernoOpen, setQuadernoOpen] = useState(false);
  const [prendereOpen, setPrendereOpen] = useState(false);
  // quante voci il cammino ha messo in «Da prendere»: aperta sotto, la
  // lista si rilegge quando il cammino si chiude
  const [giroPrendere, setGiroPrendere] = useState(0);
  // il pannello delle schede senza file (`lib/senzaFile.js`)
  const [senzaFileOpen, setSenzaFileOpen] = useState(false);
  const [mappaOpen, setMappaOpen] = useState(false);
  const [ricercaSala, setRicercaSala] = useState("");
  const [salaOpen, setSalaOpen] = useState(false);
  const [puoLaSala] = useState(() =>
    salaPossibile({
      webgl: !!window.WebGLRenderingContext,
    })
  );
  // il cammino di una saga: la guida intera con dentro i tuoi volumi
  const [cammino, setCammino] = useState(null);
  // la raccolta aperta in Libreria (vedi `Grouped`): qui perche' e' un
  // livello del tasto indietro
  const [raccolta, setRaccolta] = useState(null);
  // la raccolta musicale aperta nella sala: un livello dell'indietro come
  // quella della Libreria
  const [raccoltaMusica, setRaccoltaMusica] = useState(null);
  const [toast, setToast] = useState(null);
  const [music, setMusic] = useState({ current: null, playing: false, timerEnd: null });
  const [syncOpen, setSyncOpen] = useState(false);
  // tornati dal link di «Password dimenticata?» (`PASSWORD_RECOVERY`, sotto):
  // il pannello si apre sulla password nuova
  const [chiediPassword, setChiediPassword] = useState(false);
  const [sync, setSync] = useState({ busy: false, message: null, at: 0, signedIn: false });
  // un link per email andato storto torna con l'errore nel frammento: si
  // dice, nel pannello dove se ne chiede un altro, e l'indirizzo si pulisce
  const [guaioLink] = useState(() => erroreDelLink(globalThis.location?.hash));
  useEffect(() => {
    if (!guaioLink) return;
    setSyncOpen(true);
    try {
      history.replaceState(history.state, "", location.pathname + location.search);
    } catch {
      /* l'indirizzo resta sporco: non rompe niente */
    }
  }, [guaioLink]);
  const [localIds, setLocalIds] = useState(null);
  const [themeId, setThemeId] = useState(() => {
    const saved = loadReaderSettings(Math.min(window.innerWidth, window.innerHeight)).appTheme;
    const id = THEMES[saved] ? saved : DEFAULT_THEME;
    applyAppTheme(id);
    return id;
  });
  const [themeOpen, setThemeOpen] = useState(false);
  const theme = THEMES[themeId];

  // La misura si applica PRIMA del primo render, come il tema: `F` e `R`
  // sono oggetti vivi, e chi legge dopo trova gia' i numeri giusti. Non
  // serve lo script in testa a `index.html` che il colore di fondo si porta
  // dietro — li' il body e' gia' dipinto prima che il bundle parta, qui non
  // c'e' una sola parola sullo schermo finche' React non disegna.
  const [misura, setMisura] = useState(() => {
    const id = leggiScalaUI();
    applicaScalaUI(id);
    return id;
  });

  function pickMisura(id) {
    applicaScalaUI(id);
    setMisura(id);
  }

  function pickTheme(id) {
    applyAppTheme(id);
    setThemeId(id);
    setThemeOpen(false);
    const s = loadReaderSettings(Math.min(window.innerWidth, window.innerHeight));
    saveReaderSettings({ ...s, appTheme: id });
  }
  const toastTimer = useRef(null);
  const playerRef = useRef(null);
  const svegliaRef = useRef(() => {});
  const segnoRef = useRef(() => {});
  const [salva, setSalva] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const flags = useRef({ reading: false, updateReady: false, lavoroLungo: false, registrata: false, lancio: false, aggiornando: false });
  const swReg = useRef(null);

  useEffect(() => {
    pulisciUrl();
    // «Apri con» e la condivisione: il sistema apre l'app (o richiama
    // quella aperta, `focus-existing` nel manifest) e passa i file di qui.
    // Il consumatore resta registrato per tutta la vita dell'app: il
    // secondo file condiviso arriva sulla stessa finestra.
    try {
      window.launchQueue?.setConsumer?.((params) => {
        fileDaLancio(params).then((files) => {
          if (!files.length) return;
          flags.current.lancio = true;
          daFuori(files);
        });
      });
    } catch {
      /* senza launchQueue si importa dal tasto, come sempre */
    }
  }, []);

  // METTERE LA VERSIONE NUOVA: SKIP_WAITING e poi ricaricare (perche' non
  // basta aspettare il cambio di controllo: `siAggiornaAllAvvio`). I
  // tentativi di questa apertura si contano, per non ricaricare in tondo.
  // Workbox e controllerchange possono chiedere la stessa navigazione.
  // Una seconda reload interromperebbe quella già avviata dal timer.
  function ricarica() {
    if (flags.current.ricaricaAvviata) return;
    flags.current.ricaricaAvviata = true;
    // Una navigazione avviata col vecchio worker può restare sospesa
    // se cambia controller mentre il documento è ancora aperto.
    const recupero = setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.set("_bc_update", String(Date.now()));
      window.location.replace(url.href);
    }, 3500);
    window.addEventListener("pagehide", () => clearTimeout(recupero), { once: true });
    window.location.reload();
  }
  function mettiLaVersioneNuova(worker) {
    flags.current.aggiornando = true;
    const prima = tentativiSw();
    const n = prima.n + 1;
    try {
      sessionStorage.setItem(SW_PROVATO, JSON.stringify({ n, t: Date.now() }));
    } catch {
      /* senza sessionStorage si prova lo stesso, una volta */
    }
    navigator.serviceWorker?.addEventListener("controllerchange", ricarica, { once: true });
    worker?.postMessage({ type: "SKIP_WAITING" });
    setTimeout(ricarica, attesaPrimaDiRicaricare(n));
  }
  const tentativiSw = () => {
    try {
      const v = JSON.parse(sessionStorage.getItem(SW_PROVATO) || "null");
      return v && Date.now() - v.t < PROVATO_DA ? v : { n: 0, t: 0 };
    } catch {
      return { n: 0, t: 0 };
    }
  };

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("_bc_update")) {
      url.searchParams.delete("_bc_update");
      history.replaceState(history.state, "", url.href);
    }
    requestPersistence();
    precaricaStanze();
    try {
      registerSW({
        onNeedReload: ricarica,
        onNeedRefresh: () => {
          const f = flags.current;
          f.updateReady = true;
          // prima che la registrazione si chiuda decide lei (sotto); e una
          // versione che si sta gia' mettendo non chiede niente
          if (!f.registrata || f.aggiornando) return;
          setUpdateReady(true);
        },
        onRegisteredSW: (_url, reg) => {
          const f = flags.current;
          f.registrata = true;
          swReg.current = reg || null;
          // una versione gia' in attesa quando la pagina si apre si mette
          // subito: si guarda la registrazione, non l'ordine delle notizie
          if (siAggiornaAllAvvio({ daPrima: !!reg?.waiting, leggendo: f.reading, lavoroLungo: f.lavoroLungo, lancio: f.lancio, tentativi: tentativiSw().n })) {
            mettiLaVersioneNuova(reg.waiting);
            return;
          }
          if (f.updateReady) setUpdateReady(true);
        },
      });
    } catch {
      /* service worker non disponibile (dev / browser antico): l'app funziona uguale */
    }
    const onVis = () => {
      const f = flags.current;
      if (siAggiornaNascosta({ nascosta: document.visibilityState === "hidden", pronta: f.updateReady, leggendo: f.reading, lavoroLungo: f.lavoroLungo })) {
        mettiLaVersioneNuova(swReg.current?.waiting);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    // La caccia all'aggiornamento non si ferma al primo controllo: aperta
    // l'app e infilatosi subito nel libro, il banner non compare (mai a
    // lettore aperto) e il passaggio in background non aggiorna (si sta
    // leggendo) — si puo' restare indietro di rilasci per giorni senza
    // accorgersene. Un giro d'orologio ogni mezz'ora rimette in pari senza
    // disturbare: se la novita' c'e', il banner aspetta il momento buono.
    // Si CERCA soltanto: update() sulla registrazione scopre se c'e' una
    // versione nuova, e semmai fa scattare onNeedRefresh. Chiamare invece
    // la funzione di registerSW ricaricherebbe la pagina — un reload a
    // lettore aperto, proprio cio' che non si deve fare mai.
    const ronda = setInterval(() => {
      cercaInSilenzio(swReg.current);
    }, 30 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(ronda);
    };
  }, []);

  function notify(message, action = null) {
    setToast({ message, action });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 8000 : 4500);
  }

  useEffect(() => {
    if (!isSyncConfigured()) return;
    const timer = new Map();
    let attivo = true;
    function programma(id, attesa = 3000, tentativo = 0) {
      clearTimeout(timer.get(id));
      timer.set(id, setTimeout(async () => {
        timer.delete(id);
        try {
          await inviaPuntoKindle(id);
        } catch {
          // Il giro ordinario recupera la coda anche dopo un riavvio.
          if (attivo && !timer.has(id) && tentativo < 2)
            programma(id, attesa * 3, tentativo + 1);
        }
      }, attesa));
    }
    const pronto = e => programma(e.detail);
    window.addEventListener(PUNTO_PRONTO, pronto);
    return () => {
      attivo = false;
      window.removeEventListener(PUNTO_PRONTO, pronto);
      timer.forEach(t => clearTimeout(t));
    };
  }, []);

  // Anche se la finestra resta aperta per giorni: solo dopo un giro riuscito.
  const utenteBackup = useRef(null);
  useEffect(() => {
    const timer = setInterval(async () => {
      if (!utenteBackup.current || document.hidden || occupato.current) return;
      try {
        const uid = (await getSession())?.user.id;
        if (uid === utenteBackup.current) await (await import("./lib/backupNas.js")).backupNas(uid);
      } catch { /* riprova al prossimo giro */ }
    }, 3600000);
    return () => clearInterval(timer);
  }, []);

  // una scheda cambiata parte da sola dopo un attimo (`lib/presto.js`)
  const occupato = useRef(false);
  occupato.current = sync.busy;
  const presto = useRef(null);
  if (!presto.current) presto.current = sincronizzaPresto(() => runSync.current(true), { occupato: () => occupato.current });
  useEffect(() => () => presto.current?.ferma(), []);
  // una chiave salvata o tolta parte da sola verso gli altri dispositivi (`chiaviInViaggio.js`)
  useEffect(() => {
    const via = () => presto.current?.();
    // e cosi' un'immagine scelta o tolta per una stanza della sala (`immaginiStanza.js`)
    window.addEventListener(EVENTO_CHIAVI, via);
    window.addEventListener(IMMAGINI_STANZA_CAMBIATE, via);
    return () => {
      window.removeEventListener(EVENTO_CHIAVI, via);
      window.removeEventListener(IMMAGINI_STANZA_CAMBIATE, via);
    };
  }, []);

  function updateBooks(next) {
    saveBooks(next);
    setBooks(next);
    presto.current?.();
  }

  // LE SCHEDE SENZA FILE (`lib/senzaFile.js`): entrano subito, col dorso
  // disegnato, e le copertine scendono dopo, due alla volta — una saga da
  // quindici volumi non aspetta quindici immagini per farsi vedere. Quel che
  // e' gia' sullo scaffale (anche solo come scheda) non si raddoppia.
  function aggiungiSenzaFile(voci = []) {
    const ora = Date.now();
    const nuove = [];
    let gia = 0;
    for (const [i, v] of voci.entries()) {
      if (giaSulloScaffale(v, [...books, ...nuove])) {
        gia += 1;
        continue;
      }
      const s = schedaSenzaFile(v, { ora: ora + i });
      if (s) nuove.push(s);
    }
    if (nuove.length) {
      const tutti = [...books, ...nuove];
      updateBooks(tutti);
      for (const b of nuove) timbraScheda(b.id);
      copertineDelleNuove(nuove);
    }
    notify(fraseAggiunte({ aggiunte: nuove.length, gia }));
    return nuove;
  }

  async function copertineDelleNuove(nuove) {
    let fatte = 0;
    for (let i = 0; i < nuove.length; i += 2) {
      await Promise.all(
        nuove.slice(i, i + 2).map(async (b) => {
          const blob = await copertinaDalCatalogo({ titolo: b.title, autore: b.author }).catch(() => null);
          const pronta = blob ? await preparaCopertina(blob).catch(() => null) : null;
          if (!pronta) return;
          await putCover(b.id, pronta).catch(() => {});
          touchBook(b.id);
          caricaCopertina(b.id);
          fatte += 1;
        })
      );
    }
    if (fatte < nuove.length) notify(fatte ? `🖼 Copertine trovate: ${fatte} di ${nuove.length}` : "🖼 Nel catalogo non ho trovato le copertine: restano i dorsi disegnati");
  }

  // dal cammino: i volumi che mancano entrano, e il cammino si rifà con loro
  function mettiInBiblioteca(voci) {
    const nuove = aggiungiSenzaFile(voci);
    const rifatto = nuove.length ? rifaiCammino(cammino, [...books, ...nuove]) : null;
    if (rifatto) setCammino(rifatto);
  }

  // I NUMERI DELLA GUIDA, scritti dal pannello del cammino. Si scrive la
  // biblioteca di ADESSO e non la copia che il pannello aveva davanti: nel
  // frattempo puo' essere entrato un libro. E ogni volume toccato si
  // timbra, o il numero nuovo resterebbe su questo dispositivo.
  function scriviNumeriCammino(campi) {
    if (!campi?.size) return;
    updateBooks(books.map((b) => (campi.has(b.id) ? { ...b, ...campi.get(b.id) } : b)));
    for (const id of campi.keys()) timbraScheda(id);
    setCammino(null);
    notify(`${campi.size} ${campi.size === 1 ? "volume messo" : "volumi messi"} nell'ordine della guida`);
    runSync.current?.(true);
  }

  const runSync = useRef(() => {});
  runSync.current = async (quiet = false) => {
    if (sync.busy) return;
    if (!isSyncConfigured() || !(await getSession())) return;
    setSync((s) => ({ ...s, busy: true, message: quiet ? s.message : "Sincronizzo…" }));
    try {
      const res = await syncNow({
        // le schede scese si vedono subito: le copertine arrivano dopo
        onLibri: (libri) => setBooks(libri),
        // il dettaglio si azzera insieme al messaggio: senza, il testo
        // tecnico del guasto di prima resterebbe ripiegato sotto la riga
        // di avanzamento del giro nuovo — un «dettagli» che racconta
        // un'altra storia
        onProgress: (message) => setSync((s) => ({ ...s, message, dettaglio: null })),
      });
      if (res.books) setBooks(res.books);
      if (res.uid) {
        utenteBackup.current = res.uid;
        import("./lib/backupNas.js").then(m => m.backupNas(res.uid)).catch(() => {});
      }
      setLocalIds(await localFileIds());
      // DETTO LIBRO PER LIBRO (`raccontaGiro`): «Aggiornati 12 elementi»
      // non diceva se la saga scritta sul PC fosse arrivata
      const racconto = res.racconto || [];
      ricordaGiro(racconto);
      setSync({
        busy: false,
        message: fraseGiro(racconto),
        racconto,
        at: Date.now(),
        signedIn: true,
      });
      // quel che e' arrivato si dice anche dal giro silenzioso dell'avvio
      const arrivi = avvisoArrivi(racconto);
      if (!quiet && res.kindle?.errori?.length) {
        notify("Sincronizzazione Kindle incompleta. Controlla Impostazioni → Il Kindle.");
      } else if (arrivi) notify(arrivi);
      else if (!quiet && racconto.length) notify(`Biblioteca sincronizzata ✨ ${fraseGiro(racconto)}`);
    } catch (e) {
      // IL TESTO GREZZO DI POSTGRES NON ARRIVA PIÙ SULLO SCHERMO: qui
      // c'era `e.message` incollato com'era, e il lettore si è ritrovato
      // davanti «null value in column "fav" … violates not-null
      // constraint». Ora `spiegaSync` dice cos'è successo e cosa farci, e
      // il testo tecnico resta sotto «dettagli» per quando arriva la
      // fotografia a chi deve ripararlo.
      const guaio = spiegaSync(e);
      if (!eDiRete(e)) annotaErrore(e, { dove: "sincronizzazione" });
      setSync((s) => ({ ...s, busy: false, fallita: true, message: guaio.frase, dettaglio: guaio.dettaglio }));
      if (!quiet) notify("Sincronizzazione fallita — riprovo più tardi");
    }
  };

  // LA CHIAVE DELL'ORACOLO SCADE, E LO SI DICE PRIMA che smetta di
  // rispondere. La riga dentro la scheda dell'Oracolo la vede solo chi
  // l'Oracolo lo sta aprendo — e chi deve sostituire una chiave che ancora
  // funziona sta leggendo, non interrogando. Una volta al giorno: un avviso
  // che torna a ogni avvio si impara a chiudere senza leggerlo.
  useEffect(() => {
    const frase = daAvvisare();
    if (frase) notify(`🔑 ${frase} La cambi da Impostazioni, in alto.`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isSyncConfigured()) return;
    let alive = true;
    // «dentro» vive fuori dallo stato apposta: serve a distinguere la
    // sessione CADUTA da quella che non c'e' mai stata, e un updater di
    // React non deve fare toast (StrictMode lo chiamerebbe due volte)
    let dentro = false;
    getSession().then((s) => {
      if (!alive || !s) return;
      dentro = true;
      setSync((v) => ({ ...v, signedIn: true }));
      runSync.current(true);
    });
    // LA SESSIONE CHE CADE SI DICE: la libreria di Supabase la butta via da
    // sola quando il server rifiuta il refresh token, e fin qui la nuvoletta
    // restava accesa e il pannello riproponeva l'accesso senza una riga di
    // spiegazione. L'uscita premuta col dito ha gia' il suo toast nel
    // pannello, e qui si tace.
    const viaAuth = onAuthChange((evento, sessione, voluta) => {
      if (!alive) return;
      if (evento === "SIGNED_OUT") {
        const era = dentro;
        dentro = false;
        setSync((v) => (v.signedIn ? { ...v, signedIn: false } : v));
        if (era && !voluta) notify("☁ La sessione nel cloud è scaduta: rientra dal pannello della nuvola. I libri restano qui.");
      } else if (sessione) {
        dentro = true;
        setSync((v) => (v.signedIn ? v : { ...v, signedIn: true }));
      }
      // come in Ciak: il link dell'email di reimpostazione fa entrare, e
      // senza chiedere subito la password nuova si resterebbe dentro senza
      // saperla
      if (evento === "PASSWORD_RECOVERY") {
        setChiediPassword(true);
        setSyncOpen(true);
      }
    });
    localFileIds().then((ids) => alive && setLocalIds(ids));
    // QUANDO L'APP TORNA DAVANTI SI SINCRONIZZA, e sul PC «davanti» e' anche
    // tornare sulla sua finestra (chiesto dal lettore: «quando apro l'app
    // questa si sincronizzi tutto»): la finestra resta visibile per ore e
    // `visibilitychange` non scatta mai, cosi' il libro aperto sul tablet
    // restava «Da leggere» sul PC. Finestra e visibilita' arrivano insieme
    // e fanno un giro solo, e un giro chiesto mentre un altro gira non si
    // perde: riparte dopo (`sincronizzaPresto`)
    const davanti = sincronizzaPresto(() => runSync.current(true), { attesa: DAVANTI, occupato: () => occupato.current });
    const onVis = () => document.visibilityState === "visible" && davanti();
    window.addEventListener("online", davanti);
    window.addEventListener("focus", davanti);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      viaAuth();
      davanti.ferma();
      window.removeEventListener("online", davanti);
      window.removeEventListener("focus", davanti);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // SENZA SUPABASE l'effetto qui sopra si ferma subito, e con lui il conto
  // dei byte di casa: qui si fa quel poco.
  useEffect(() => {
    if (isSyncConfigured()) return;
    let alive = true;
    localFileIds().then((ids) => alive && setLocalIds(ids));
    return () => { alive = false; };
  }, []);

  // si timbra solo quel che viaggia: la quarta di copertina scaricata
  // aprendo la scheda non e' una scheda cambiata, e timbrarla farebbe
  // vincere questa copia (saga vecchia compresa) su quella cambiata altrove
  function handleSaveMeta(patch) {
    const prima = books.find((b) => b.id === patch.id);
    if (schedaDiversa(prima, { ...prima, ...patch })) timbraScheda(patch.id);
    updateBooks(books.map((b) => (b.id === patch.id ? { ...b, ...patch } : b)));
  }

  // IL CBR DIVENTATO CBZ (`convertiLibroInCbz`): la scheda si legge da
  // disco e non dallo stato, perche' il giro della Manutenzione dura minuti
  // e nel frattempo la biblioteca puo' essere cambiata
  function applicaConversione(id, patch) {
    const ora = loadBooks();
    const prima = ora.find((b) => b.id === id);
    if (!prima) return;
    if (schedaDiversa(prima, { ...prima, ...patch })) timbraScheda(id);
    updateBooks(ora.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  async function handleConvertiCbr(id, onProgress) {
    const b = loadBooks().find((x) => x.id === id);
    if (!b) return false;
    let ultimo = null;
    try {
      applicaConversione(id, await convertiLibroInCbz(b, { onProgress: (p) => onProgress?.((ultimo = p)) }));
      setLocalIds(await localFileIds());
      // un PDF dice quante pagine sono uscite com'erano (`intatte`)
      const d = ultimo?.intatte != null ? ultimo.misura - ultimo.intatte : null;
      notify(
        d == null
          ? `«${b.title}» è un CBZ: da adesso si apre a pezzi, senza scaricarlo intero ✓`
          : `«${b.title}» è un CBZ: ${ultimo.intatte} ${ultimo.intatte === 1 ? "pagina com'era" : "pagine com'erano"}${d ? `, ${d} ridisegnate` : ""} ✓`
      );
      return true;
    } catch (e) {
      notify(`La conversione non è riuscita: ${e?.message || e}`);
      return false;
    }
  }

  // IL GIRO DEI CBR VIVE QUI, SOPRA LE SEZIONI (chiesto dal lettore: «tutti
  // caricamenti e lavorazioni in generale possono sempre tenersi in
  // background…?»). Stava nella Libreria: uscendo il giro continuava di
  // nascosto, il tasto tornava «Converti», e un secondo tocco faceva partire
  // due giri insieme sugli stessi volumi. Qui ce n'e' uno solo, lo si vede
  // da ogni sezione (`BarraLavoro`), e i libri chiesti si ricordano
  // (`ricordaLavoro`) perche' un'app chiusa a meta' possa riprendere.
  const [lavoro, setLavoro] = useState(null);
  const filoLavoro = useRef(null);
  // i doppioni dei fumetti (vedi sotto, «I DOPPIONI DEI FUMETTI»): le copie
  // da togliere non si convertono
  const [doppi, setDoppi] = useState([]);
  const copieDaTogliere = new Set(doppi.flatMap((g) => g.via));
  const [sospeso, setSospeso] = useState(() => lavoroSospeso());
  const cbrDaFare = cbrDaConvertire(books, { qui: localIds || new Set() }).filter((b) => !copieDaTogliere.has(b.id));
  const restanti = sospeso && !lavoro && localIds ? restantiDelLavoro(sospeso, cbrDaFare) : [];
  useEffect(() => {
    // ricordati tutti convertiti (o tolti): non c'e' niente da riprendere
    if (sospeso && !lavoro && localIds && !restanti.length) {
      dimenticaLavoro();
      setSospeso(null);
    }
  }, [sospeso, lavoro, localIds, restanti.length]);

  // COMPLETA LE SCHEDE (`lib/completaSchede.js`): autore, genere e saga da
  // Hardcover, un gruppo alla volta. È un lavoro lungo (una domanda al
  // secondo), quindi vive qui e si vede da ogni sezione; le proposte si
  // ricordano sul dispositivo e si guardano in Manutenzione.
  const [completa, setCompleta] = useState(null);
  const filoCompleta = useRef(null);
  async function completaLeSchede() {
    if (filoCompleta.current) return;
    const H = await import("./lib/hardcover.js");
    const chiave = H.chiaveHardcover();
    if (!chiave) {
      notify("Per completare le schede serve la chiave di Hardcover: Impostazioni › «Le serie da Hardcover»");
      return;
    }
    const L = await import("./lib/completaSchede.js");
    const mio = {};
    filoCompleta.current = mio;
    const memoria = L.leggiMemoria();
    setCompleta({ i: 0, totale: 0, titolo: "", proposte: memoria.proposte.length });
    try {
      const esito = await L.completaSchede(loadBooks(), {
        chiedi: H.domandaHardcover(chiave),
        memoria,
        salva: L.scriviMemoria,
        aspetta: () => new Promise((ok) => setTimeout(ok, H.PASSO_MS)),
        vivo: () => filoCompleta.current === mio,
        onProgress: (p) => filoCompleta.current === mio && setCompleta(p),
      });
      const da = L.proposteVive(L.leggiMemoria().proposte, loadBooks()).length;
      notify(`🪄 ${L.fraseGiro(esito)}${da ? ` · ${da} ${da === 1 ? "proposta" : "proposte"} da guardare: Libreria › Manutenzione` : ""}`);
    } catch (e) {
      notify(e instanceof H.ChiaveRifiutata ? H.fraseHardcover("chiave").split(". Intanto")[0] : "Hardcover non risponde adesso: riprova più tardi, riparte da dove era arrivato");
    } finally {
      if (filoCompleta.current === mio) filoCompleta.current = null;
      setCompleta(null);
    }
  }

  async function convertiICbr(lista) {
    if (filoLavoro.current || !lista.length) return;
    const mio = {};
    filoLavoro.current = mio;
    ricordaLavoro(lista.map((b) => b.id));
    setSospeso(null);
    setLavoro({ i: 0, totale: lista.length, titolo: lista[0].title, passo: null });
    try {
      const esito = await convertiTutti(lista, {
        converti: (b, onProgress) => convertiLibroInCbz(b, { onProgress }),
        applica: applicaConversione,
        vivo: () => filoLavoro.current === mio,
        onProgress: (p) => filoLavoro.current === mio && setLavoro(p),
      });
      // fermato resta da riprendere; finito, si dimentica
      if (esito.fermato) setSospeso(lavoroSospeso());
      else dimenticaLavoro();
      notify(resocontoConversioni(esito));
    } catch (e) {
      setSospeso(lavoroSospeso());
      notify(e?.message || "La conversione non è partita");
    } finally {
      if (filoLavoro.current === mio) filoLavoro.current = null;
      setLavoro(null);
      setLocalIds(await localFileIds().catch(() => null));
    }
  }
  const fermaLavoro = () => {
    filoLavoro.current = null;
  };

  // LEXICANUM SCENDE QUI, come gli altri lavori lunghi: dalle Impostazioni
  // si chiede, da ogni sezione si vede e si ferma (`BarraLavoro`). Dove era
  // arrivato lo ricorda il modulo (`lex_giro`), quindi un'app chiusa a meta'
  // riprende dalla pagina dopo. E' solo rete: puo' scendere mentre un altro
  // lavoro gira.
  // E FANDOM ALLO STESSO MODO, con la sua riga: sono due wiki, due host,
  // due lavori che possono scendere insieme.
  const [lex, setLex] = useState(null);
  const [fan, setFan] = useState(null);
  const filoLex = useRef(null);
  const filoFan = useRef(null);
  // un wiki che ha risposto con un guasto vero non si riprova da solo a ogni
  // ritorno davanti: l'avviso si e' gia' visto, si riprende a mano
  const wikiGuasti = useRef(new Set());
  async function scaricaWikiQui(quale, { aggiorna = false, daSolo = false } = {}) {
    const filo = quale === "fan" ? filoFan : filoLex;
    const metti = quale === "fan" ? setFan : setLex;
    if (filo.current) return;
    const mio = {};
    filo.current = mio;
    metti({ voci: 0, totale: null, byte: 0 });
    const nome = quale === "fan" ? "Fandom" : "Lexicanum";
    try {
      const { scaricaLexicanum, fraseLexicanum, segnaFermato, LEXICANUM, FANDOM } = await import("./lib/lexicanum.js");
      const wiki = quale === "fan" ? FANDOM : LEXICANUM;
      if (!daSolo) {
        segnaFermato(wiki, false);
        wikiGuasti.current.delete(quale);
      }
      const esito = await scaricaLexicanum({
        aggiorna,
        wiki,
        fermo: () => filo.current !== mio,
        onProgress: (p) => filo.current === mio && metti(p),
      });
      notify(
        esito.fermato
          ? `${nome} fermato a ${fraseLexicanum(esito)}: si riprende dalle Impostazioni.`
          : `${quale === "fan" ? "📜" : "⚔"} ${nome} sul dispositivo: ${fraseLexicanum(esito)} ✓`
      );
    } catch (e) {
      wikiGuasti.current.add(quale);
      const errore = e?.message || "Il sito non ha restituito le voci.";
      notify(`${errore} Quel che è già qui resta. Puoi riprovare dalle Impostazioni.`);
      return { errore };
    } finally {
      if (filo.current === mio) filo.current = null;
      metti(null);
    }
  }
  const scaricaLex = (o) => scaricaWikiQui("lex", o);
  const scaricaFan = (o) => scaricaWikiQui("fan", o);
  const fermaWiki = (quale) => {
    (quale === "fan" ? filoFan : filoLex).current = null;
    import("./lib/lexicanum.js").then((m) => m.segnaFermato(quale === "fan" ? m.FANDOM : m.LEXICANUM, true));
  };
  const fermaLex = () => fermaWiki("lex");
  const fermaFan = () => fermaWiki("fan");

  // LE IMMAGINI PRINCIPALI DEI WIKI scendono allo stesso modo, a parte e
  // solo a richiesta: un giro per volta (sono centinaia di mega), con la sua
  // riga, che si ferma e riparte come quello del testo.
  const [imm, setImm] = useState(null);
  const filoImm = useRef(null);
  const immGuaste = useRef(false);
  // solo Fandom: Lexicanum non segna l'immagine principale, e le sue voci
  // prendono quelle di Fandom. `quale` resta nello stato per la riga del
  // lavoro e per il blocco del wiki
  async function scaricaImmaginiQui(quale = "fan", { daSolo = false } = {}) {
    if (filoImm.current) return;
    const mio = { quale };
    filoImm.current = mio;
    setImm({ quale, immagini: 0, byte: 0 });
    try {
      const m = await import("./lib/lexicanum.js");
      if (!daSolo) {
        m.segnaFermato(m.immaginiDi(m.FANDOM), false);
        immGuaste.current = false;
      }
      const esito = await m.scaricaImmagini({
        wiki: m.FANDOM,
        fermo: () => filoImm.current !== mio,
        onProgress: (p) => filoImm.current === mio && setImm({ quale, ...p }),
      });
      notify(
        esito.fermato
          ? `Immagini di Fandom fermate a ${m.fraseImmagini(esito)}: si riprendono dalle Impostazioni.`
          : `🖼 Immagini di Fandom sul dispositivo: ${m.fraseImmagini(esito)} ✓`
      );
    } catch (e) {
      immGuaste.current = true;
      notify(`${e?.message || "Le immagini di Fandom non sono scese."} Quelle già qui restano.`);
    } finally {
      if (filoImm.current === mio) filoImm.current = null;
      setImm(null);
    }
  }
  const fermaImm = () => {
    filoImm.current = null;
    import("./lib/lexicanum.js").then((m) => m.segnaFermato(m.immaginiDi(m.FANDOM), true));
  };
  // LE ALTRE ILLUSTRAZIONI DI FANDOM: lo stesso giro, piu' lungo (prima
  // l'elenco dei file di ogni voce, poi i file), alla misura scelta
  const [ill, setIll] = useState(null);
  const filoIll = useRef(null);
  const illGuasto = useRef(false);
  async function scaricaIllustrazioniQui(lato, { daSolo = false } = {}) {
    if (filoIll.current) return;
    const mio = {};
    filoIll.current = mio;
    setIll({ fase: "elenco", voci: 0 });
    try {
      const m = await import("./lib/lexicanum.js");
      if (!daSolo) {
        m.segnaFermato(m.illustrazioniDi(m.FANDOM), false);
        illGuasto.current = false;
      }
      const esito = await m.scaricaIllustrazioni({
        wiki: m.FANDOM,
        ...(lato ? { lato } : {}),
        fermo: () => filoIll.current !== mio,
        onProgress: (p) => filoIll.current === mio && setIll(p),
      });
      notify(
        esito.fermato
          ? `Illustrazioni di Fandom fermate a ${m.fraseIllustrazioni(esito)}: si riprendono dalle Impostazioni.`
          : `🖼 Illustrazioni di Fandom sul dispositivo: ${m.fraseIllustrazioni(esito)} ✓`
      );
    } catch (e) {
      illGuasto.current = true;
      notify(`${e?.message || "Le illustrazioni di Fandom non sono scese."} Quelle già qui restano.`);
    } finally {
      if (filoIll.current === mio) filoIll.current = null;
      setIll(null);
    }
  }
  const fermaIll = () => {
    filoIll.current = null;
    import("./lib/lexicanum.js").then((m) => m.segnaFermato(m.illustrazioniDi(m.FANDOM), true));
  };
  // IL GIRO LASCIATO A META' RIPARTE DA SOLO: all'avvio (il sistema chiude
  // l'app in secondo piano), al ritorno davanti e quando torna la rete.
  // Quello fermato dal lettore resta fermo finche' non lo riprende lui.
  useEffect(() => {
    const riprendi = async () => {
      if (document.visibilityState !== "visible") return;
      const { giroDaRiprendere, immaginiDi, illustrazioniDi, LEXICANUM, FANDOM } = await import("./lib/lexicanum.js");
      for (const [quale, filo, wiki] of [["lex", filoLex, LEXICANUM], ["fan", filoFan, FANDOM]]) {
        if (filo.current || wikiGuasti.current.has(quale)) continue;
        if (await giroDaRiprendere(undefined, wiki)) scaricaWikiQui(quale, { daSolo: true });
      }
      if (!filoImm.current && !immGuaste.current && (await giroDaRiprendere(undefined, immaginiDi(FANDOM)))) scaricaImmaginiQui("fan", { daSolo: true });
      if (!filoIll.current && !illGuasto.current && (await giroDaRiprendere(undefined, illustrazioniDi(FANDOM)))) scaricaIllustrazioniQui(null, { daSolo: true });
    };
    const t = setTimeout(riprendi, 4000);
    document.addEventListener("visibilitychange", riprendi);
    window.addEventListener("online", riprendi);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", riprendi);
      window.removeEventListener("online", riprendi);
    };
  }, []);

  // WIKTIONARY SUL DISPOSITIVO scende allo stesso modo: qualche decina di
  // mega in una trentina di file, che sul tablet sono minuti — un lavoro
  // lungo, visibile da ogni sezione, che si riprende dal file dopo.
  const [wikt, setWikt] = useState(null);
  const filoWikt = useRef(null);
  async function scaricaWikt() {
    if (filoWikt.current) return;
    const mio = {};
    filoWikt.current = mio;
    setWikt({ fatti: 0, file: 0, scaricati: 0, totale: 0 });
    try {
      const { scaricaWiktionary } = await import("./lib/wiktionaryOffline.js");
      const esito = await scaricaWiktionary({
        fermo: () => filoWikt.current !== mio,
        onProgress: (p) => filoWikt.current === mio && setWikt(p),
      });
      notify(
        esito.fermato
          ? "Wiktionary fermato a metà: si riprende dalle Impostazioni, dal punto dove era arrivato."
          : `📚 Wiktionary inglese sul dispositivo: ${esito.voci.toLocaleString("it-IT")} voci ✓`
      );
    } catch (e) {
      notify(`${e?.message || "Wiktionary non è sceso."} Quel che è già qui resta: si riprende dalle Impostazioni.`);
    } finally {
      if (filoWikt.current === mio) filoWikt.current = null;
      setWikt(null);
    }
  }
  const fermaWikt = () => {
    filoWikt.current = null;
  };

  // I CBR CHE STANNO SOLO SUL DISCO (segnalato dal lettore: «ci sono file
  // CBR che non mi fa mettere in CBZ»): non sono qui, e il
  // giro di sopra non aveva niente da leggere. Si convertono sul disco
  // (`convertiSulDisco`), sulla stessa riga del giro dei CBR: uno solo alla
  // volta, si vede e si ferma da ogni sezione.
  async function convertiDalDiscoQui(voci, radice) {
    if (filoLavoro.current || !voci.length) return;
    const mio = {};
    filoLavoro.current = mio;
    const cosa = formatiDi(voci);
    setLavoro({ i: 0, totale: voci.length, titolo: voci[0].libro.title, passo: null, da: "disco", cosa });
    try {
      const { convertiSulDisco, fraseConvertitiDisco } = await import("./lib/disco.js");
      const { convertiInCbz, apriFumetto } = await import("./lib/archivioFumetto.js");
      const { formatoDaByte, cheArchivio } = await import("./lib/fumetto.js");
      const { copertinaOriginale } = await import("./lib/copertina.js");
      const { improntaDi } = await import("./lib/importBook.js");
      const { getCover, putCover } = await import("./lib/bookStore.js");
      const esito = await convertiSulDisco(voci, {
        radice,
        eZip: async (f) => formatoDaByte(new Uint8Array(await f.slice(0, 8).arrayBuffer())) === "cbz",
        // un PDF di fumetti (`pdfInCbz`): i JPG com'erano, e un manga col suo verso
        converti: async (f, onProgress, v) => {
          if (cheArchivio(new Uint8Array(await f.slice(0, 8).arrayBuffer())).formato !== "pdf") return convertiInCbz({ blob: f }, { onProgress });
          const { pdfInCbz } = await import("./lib/pdfInCbz.js");
          return pdfInCbz(f, { manga: versoDelLibro({ ...v.libro, fileType: "cbz" }, loadBooks()) === "rtl", onProgress, vivo: () => filoLavoro.current === mio });
        },
        // il CBR si toglie solo se il CBZ scritto sul disco si apre davvero
        apre: async (f) => ((await apriFumetto(f))?.pagine?.length || 0) > 0,
        vivo: () => filoLavoro.current === mio,
        onProgress: (p) => filoLavoro.current === mio && setLavoro({ ...p, da: "disco", cosa }),
      });
      for (const c of esito.convertiti) {
        const impronta = await improntaDi(c.cbz).catch(() => undefined);
        applicaConversione(c.libro.id, { fileType: "cbz", ...(impronta ? { impronta } : {}) });
        if (!(await getCover(c.libro.id).catch(() => null))) {
          const cover = await copertinaOriginale({ ...c.libro, fileType: "cbz" }, c.cbz).catch(() => null);
          if (cover) await putCover(c.libro.id, cover).catch(() => {});
        }
      }
      notify(fraseConvertitiDisco(esito));
    } catch (e) {
      notify(e?.message || "La conversione non è partita");
    } finally {
      if (filoLavoro.current === mio) filoLavoro.current = null;
      setLavoro(null);
    }
  }

  // I CAPITOLI SCIOLTI RIUNITI NEI LORO VOLUMI (`CapitoliInVolumi` nella
  // Manutenzione, `volumeDaCapitoli`): un volume alla volta, sulla riga del
  // giro dei CBR (uno solo alla volta, si vede e si ferma da ogni sezione).
  // Un intoppo e' di quel volume. Alla fine i volumi fatti entrano dalla
  // porta di sempre (`daFuori`), anche se il giro e' stato fermato.
  async function riunisciCapitoli(voci = []) {
    if (filoLavoro.current || !voci.length) return;
    const mio = {};
    filoLavoro.current = mio;
    const fatti = [];
    const guasti = [];
    const titolo = (v) => `${v.serie} · volume ${v.volume}`;
    try {
      const { volumeDaCapitoli } = await import("./lib/volumeDaCapitoli.js");
      for (const [i, v] of voci.entries()) {
        if (filoLavoro.current !== mio) break;
        setLavoro({ i, totale: voci.length, titolo: titolo(v), passo: null, da: "capitoli" });
        try {
          fatti.push(
            await volumeDaCapitoli(v, {
              manga: v.manga,
              vivo: () => filoLavoro.current === mio,
              onCapitolo: (k, n) => filoLavoro.current === mio && setLavoro({ i, totale: voci.length, titolo: titolo(v), passo: { capitolo: k, capitoli: n }, da: "capitoli" }),
            })
          );
        } catch (e) {
          if (e?.fermato) break;
          guasti.push(`volume ${v.volume}: ${e?.message || e}`);
        }
      }
    } catch (e) {
      guasti.push(e?.message || String(e));
    } finally {
      if (filoLavoro.current === mio) filoLavoro.current = null;
      setLavoro(null);
    }
    if (fatti.length) daFuori(fatti);
    const detto = [
      fatti.length ? `📦 ${fatti.length === 1 ? "Un volume fatto" : `${fatti.length} volumi fatti`}: ${fatti.length === 1 ? "entra" : "entrano"} in Libreria` : "Nessun volume fatto",
      fatti.length < voci.length && !guasti.length ? `fermato prima di ${voci.length - fatti.length}` : "",
      guasti.length ? `non riusciti: ${guasti.join("; ")}` : "",
    ];
    notify(detto.filter(Boolean).join(" · "));
  }

  // L'IMPORTAZIONE DA DRIVE VIVE QUI, come il giro dei CBR (segnalato dal
  // lettore: «stavo importando i miei fumetti di Walking Dead, ho navigato
  // un po' ed è sparito il caricamento»). Stava nella Libreria: uscendo
  // continuava di nascosto, e alla fine scriveva la biblioteca di QUANDO
  // ERA PARTITA — quel che era cambiato nel frattempo (un libro adottato,
  // una saga scritta) tornava indietro. Qui si vede da ogni sezione, si
  // ferma dalla barra, e alla fine si aggiunge alla biblioteca di adesso.
  const [importo, setImporto] = useState(null);
  const filoImport = useRef(null);
  // IMPORTARE DAL DISCO (`vociDalDisco`, `schedeDalDisco`, `importaDaFuori`):
  // nessun byte nel browser, e ogni scheda nasce gia' sul disco
  // e dal NAS (`apri`: il file letto a pezzi, `blobDalNas`), coi volumi
  // nuovi trovati dal giro (`allineaColNas`), che dice lui cosa e' cambiato
  async function importaDalDiscoQui(file, { apri: apriDa = null, da = "📥 Dal disco", zitto = false } = {}) {
    if (filoImport.current || !file.length) return null;
    const mio = {};
    filoImport.current = mio;
    const vivo = () => filoImport.current === mio;
    setImporto({ da, fatti: 0, totale: file.length, nome: file[0].nome });
    try {
      const voci = vociDalDisco(file);
      const aperti = new Map();
      if (!apriDa) for (const v of voci) aperti.set(v.id, await v.handle.getFile());
      const qui = await localFileIds().catch(() => null);
      const esito = await importaDaFuori(voci, loadBooks(), {
        senzaFile: (id) => !!qui && !qui.has(id),
        apri: (v) => (apriDa ? apriDa(v) : aperti.get(v.id)),
        onProgress: (p) => vivo() && setImporto({ ...p, da }),
        vivo,
      });
      for (const r of esito.ritrovati || []) timbraScheda(r.id);
      if (esito.added.length || esito.ritrovati?.length) {
        updateBooks(schedeDalDisco(loadBooks(), esito));
        runSync.current(true);
      }
      if (!zitto) notify([resoconto(esito), esito.fermato ? "fermato: il resto lo aggiungi riprovando" : ""].filter((x) => x && x !== "Nessun file importato").join(" · ") || "Nessun tomo aggiunto");
      return esito;
    } catch (e) {
      if (!zitto) notify(e?.message || "Il disco non ha risposto");
      return null;
    } finally {
      if (filoImport.current === mio) filoImport.current = null;
      setImporto(null);
    }
  }
  const fermaImport = () => {
    filoImport.current = null;
  };


  // I LAVORI SUL DISCO (riordinare, convertire): lunghi, vivono qui, si
  // vedono e si fermano da ogni sezione, uno alla volta.
  const [hdd, setHdd] = useState(null);
  const filoHdd = useRef(null);
  // RIORDINARE IL DISCO (`riordinaDisco`): ogni file nella casa della sua
  // scheda, dentro lo stesso disco.
  // anche «Metti da parte» (`daMettereDaParte`): lo stesso spostamento,
  // verso `_Doppioni`
  async function riordinaQui(voci, casa, { cosa = "🗂 Riordino il disco", frase = fraseRiordino } = {}) {
    if (!voci.length) return;
    if (filoHdd.current) return notify("Sto già lavorando sul disco: aspetta che finisca, o fermalo dalla barra in basso");
    const mio = {};
    filoHdd.current = mio;
    const vivo = () => filoHdd.current === mio;
    setHdd({ cosa, i: 0, totale: voci.length, nome: voci[0].file.nome, presi: 0, byte: 0 });
    try {
      const esito = await riordinaDisco(voci, { radice: casa, vivo, onProgress: (p) => vivo() && setHdd({ ...p, cosa }) });
      notify(frase(esito));
    } catch (e) {
      notify(e?.message || "Il disco non ha risposto");
    } finally {
      if (filoHdd.current === mio) filoHdd.current = null;
      setHdd(null);
    }
  }

  // I DOPPIONI (`doppioniInBiblioteca`): lo stesso volume in due o tre
  // schede — fumetti nati prima che l'importazione saltasse i gemelli di
  // Colab, libri reimportati da Drive accanto alla scheda rimasta senza file.
  // Si contano qui (servono le copertine, che stanno nel database) e si
  // uniscono dalla Manutenzione: di ogni gruppo resta la scheda che conta di
  // piu', le altre se ne vanno.

  //
  // A RIPOSO: servono alla Manutenzione, e all'avvio l'elenco delle
  // copertine e il conto (due volte: l'effetto riparte quando arrivano i
  // file di qui) passavano davanti alle copertine dell'Ingresso
  useEffect(() => {
    let vivo = true;
    const annulla = aRiposo(() =>
      listCoverIds()
        .then((ids) => new Set(ids))
        .catch(() => new Set())
        .then((cop) => {
          if (!vivo) return;
          // finche' non si sa quali file stanno qui, nessuno e' «senza file»
          const conFile = (id) => !localIds || localIds.has(id);
          setDoppi(doppioniInBiblioteca(books, { progresso: getProgress, stato: getStatus, segni: (id) => getMarks(id).length, copertina: (id) => cop.has(id), conFile }));
        })
    );
    return () => {
      vivo = false;
      annulla();
    };
  }, [books, localIds]);
  // IL NAS E L'APP IN PARI (`allineaDalNas`, chiesto dal lettore: «se
  // aggiungo o tolgo volumi ci sia aggiornamento tra nas e app»). Il giro
  // guarda il NAS, scrive nelle schede quel che lassu' e' stato spostato o
  // rinominato, fa entrare i volumi nuovi (letti a pezzi, `blobDalNas`) e
  // dice chi non c'e' piu'. La memoria si salva solo a lavoro fatto: i nuovi
  // che non sono entrati restano nuovi per il giro dopo.
  const nasInGiro = useRef(false);
  async function allineaColNas(base, { onFile } = {}) {
    if (nasInGiro.current) return null;
    nasInGiro.current = true;
    try {
      const qui = await localFileIds().catch(() => null);
      const { esito, allinea, casa, lista } = await guardaIlNas(loadBooks(), base, { onFile, schedaAt: getSchedaAt, qui });
      let memoria = allinea.memoria;
      if (allinea.cambi.length) {
        for (const c of allinea.cambi) timbraScheda(c.id);
        updateBooks(conICambi(loadBooks(), allinea.cambi));
      }
      let entrati = 0;
      if (allinea.nuovi.length) {
        const fatto = await importaDalDiscoQui(allinea.nuovi, {
          da: "📥 Dal NAS",
          zitto: true,
          apri: (v) => blobDalNas(base, [...casa, ...v.cartelle, v.name], v.size),
        });
        entrati = (fatto?.added?.length || 0) + (fatto?.ritrovati?.length || 0);
        if (!fatto || fatto.fermato || fatto.errors?.length) memoria = senzaINuovi(memoria, allinea.nuovi, casa);
        if (entrati) {
          // le schede appena entrate si aprono dal NAS: il controllo le ritrova
          const libri = loadBooks();
          const tipi = tipiDi(libri);
          const di = libriSulNas(controllaDisco(libri, lista, { tipoDi: (b) => tipoDi(b, tipi) }));
          for (const [id, v] of Object.entries(di)) memoria.libri[id] = { ...v, pezzi: [...casa, ...v.pezzi] };
        }
      }
      // DALL'APP AL NAS: quel che le schede hanno cambiato si porta lassu'.
      // Un intoppo e' di quel volume, che resta da fare al giro dopo (la
      // memoria tiene quel che c'era); un NAS che non lascia scrivere ferma
      // il giro, e tutto resta da fare.
      let mossi = 0;
      let saliti = 0;
      let chiuso = false;
      const giaMossi = new Set();
      for (const m of allinea.daMuovere) {
        if (chiuso) {
          memoria.libri[m.id] = { ...memoria.libri[m.id], ...m.ricordo };
          continue;
        }
        try {
          const fin = await muoviSenzaCoprire(base, m.da, m.a);
          memoria.libri[m.id] = { ...memoria.libri[m.id], pezzi: fin };
          memoria.file = [...memoria.file.filter((p) => p !== m.da.join("/")), fin.join("/")];
          giaMossi.add(m.id);
          mossi++;
        } catch (e) {
          memoria.libri[m.id] = { ...memoria.libri[m.id], ...m.ricordo };
          if (e?.motivo === "solaLettura") chiuso = true;
        }
      }
      for (const c of allinea.daCaricare) {
        try {
          if (chiuso) throw new Error("chiuso");
          const blob = await getFile(c.id);
          if (!blob) continue;
          const fin = await caricaSulNas(base, c.a, blob);
          memoria.libri[c.id] = { pezzi: fin, byte: blob.size, ...c.ricordo };
          memoria.file = [...memoria.file, fin.join("/")];
          saliti++;
        } catch (e) {
          memoria.daCaricare = [...memoria.daCaricare, c.id];
          if (e?.motivo === "solaLettura") chiuso = true;
        }
      }
      ricordaIlNas(memoria);
      if (allinea.cambi.length) runSync.current(true);
      if (!chiuso) await aggiornaIlKindle(base, casa, memoria.libri);
      const frase = fraseAllineamento({ cambi: allinea.cambi, entrati, spariti: allinea.spariti, mossi, saliti, chiuso });
      return { esito, frase, daRiordinare: daRiordinareSulNas(esito, casa, { giaMossi }) };
    } finally {
      nasInGiro.current = false;
    }
  }
  // UN LAVORO CHIESTO MENTRE IL NAS SI GUARDA (`allineaColNas`, che all'avvio
  // parte da solo e senza barra): aspetta che il giro finisca, e intanto lo
  // dice nella barra, da dove si ferma (il lettore: «non vedo nessuna barra»,
  // davanti a «Sto già lavorando sul NAS… fermalo dalla barra in basso»).
  // Un'attesa ha un tetto: oltre `ATTESA_NAS` il NAS resta al suo giro.
  async function aspettaIlGiroDelNas(cosa, vivo) {
    if (!nasInGiro.current) return true;
    setHdd({ cosa, attesa: "aspetto che il NAS finisca di guardare cosa c'è" });
    const fine = Date.now() + ATTESA_NAS;
    while (nasInGiro.current && vivo() && Date.now() < fine) await new Promise((ok) => setTimeout(ok, 500));
    if (!vivo()) return false;
    if (nasInGiro.current) {
      notify("Il NAS sta ancora guardando cosa c'è: riprova fra qualche minuto");
      return false;
    }
    return true;
  }
  // IL CATALOGO DEL KINDLE (`catalogoKindle.js`): a ogni giro del NAS le
  // pagine che KOReader sfoglia si rifanno sulla biblioteca di adesso, e si
  // scrivono lassu' solo quelle cambiate, con le copertine che mancano. Un
  // intoppo tace: il Kindle trova il catalogo di prima, e il giro dopo riprova.
  async function conLeCopieLassu(base, casa, sulNas) {
    const { CARTELLA_KINDLE } = await import("./lib/catalogoKindle.js");
    const elenco = await elencoNas(base, [...casa, CARTELLA_KINDLE, CARTELLA_COPIE]).catch(() => []);
    return conLeCopie(sulNas, copieLassu(elenco), casa, CARTELLA_KINDLE);
  }
  async function aggiornaIlKindle(base, casa, sulNas) {
    // i file del NAS come sono, prima delle copie per il Kindle: lo scaffale
    // riconosce anche l'originale preso dal catalogo prima della copia
    const originali = sulNas;
    try {
      const { scriviIlCatalogo, leggiFatte, salvaFatte } = await import("./lib/catalogoKindle.js");
      const libri = loadBooks();
      const perId = new Map(libri.map((b) => [b.id, b]));
      const miniatura = async (id) => {
        const intera = await getCover(id);
        if (!intera) return null;
        const min = await getAux(chiaveMin(id)).catch(() => null);
        if (minBuona(min, intera)) return min.blob;
        return preparaCopertina(intera, LATO_MIN, { verso: versoDelLibro(perId.get(id), libri) });
      };
      // i fumetti con la loro copia per il Kindle (`fumettiKindle.js`): il
      // catalogo offre la copia, e KOReader ne prende l'impronta
      sulNas = await conLeCopieLassu(base, casa, sulNas);
      const esito = await scriviIlCatalogo(base, casa, libri, sulNas, {
        elenca: (pezzi) => elencoNas(base, pezzi),
        carica: (pezzi, blob) => caricaSulNas(base, pezzi, blob),
        pesi: await misureCopertine(),
        miniatura,
        fatte: leggiFatte(),
        stato: getStatus,
        progresso: getProgress,
        fuori: libriFuori(libri, raccolteFuori(leggiFuori())),
      });
      salvaFatte(esito.fatte);
    } catch {
      /* il Kindle trova il catalogo di prima */
    }
    // e le impronte con cui KOReader riconosce i libri, per il punto di
    // lettura condiviso (`kosync.js`): i punti che aspettavano un'impronta
    // nuova partono subito, non alla prossima sincronizzazione
    // i libri gia' in lettura prima del Kindle, in fila una volta
    // (`puntiInCorso.js`): partono col giro qui sotto
    const messi = await (async () => {
      const { mandaIPuntiInCorso } = await import("./lib/puntiInCorso.js");
      const qui = await localFileIds();
      return mandaIPuntiInCorso({ libri: loadBooks(), stato: getStatus, cfi: getCfi, progresso: getProgress, letturaAt: getLetturaAt, file: getFile, qui: (id) => !!qui?.has(id) });
    })().catch(() => 0);
    let documenti = new Map();
    try {
      const impronte = await impronteDelNas(sulNas, (pezzi) => urlNas(base, pezzi));
      documenti = impronte.documenti;
      if (impronte.scritte || messi) runSync.current(true);
    } catch {
      /* il giro dopo riprova */
    }
    // e lo scaffale per il plugin di KOReader (`scaffaleKindle.js`): cosa
    // scaricare da solo, il volume dopo, le collezioni. Dopo le impronte, che
    // gli servono per riconoscere i file del Kindle
    try {
      const { scaffaleDelKindle, scriviLoScaffale, primaLeCopertine, STATO_KINDLE, COPERTINE_GRANDI, LATO_KINDLE } = await import("./lib/scaffaleKindle.js");
      const { leggiFatte, salvaFatte, mandaLeCopertine, libriPerKindle, copertinePerLePagine, CARTELLA_KINDLE } = await import("./lib/catalogoKindle.js");
      const libri = loadBooks();
      const perId = new Map(libri.map((b) => [b.id, b]));
      // le copertine dell'app, grandi, che il plugin mette al posto di
      // quelle dentro i file
      const fuori = libriFuori(libri, raccolteFuori(leggiFuori()));
      const dentro = libriPerKindle(libri, sulNas, fuori);
      const perLoScaffale = { base, stato: getStatus, progresso: getProgress, letto: getLetturaAt, fuori, documenti, originali };
      const cartellaGrandi = [...casa, CARTELLA_KINDLE, COPERTINE_GRANDI];
      const pesi = await misureCopertine();
      // prima le copertine dei libri che il Kindle tiene e dei letti da poco
      const inFila = primaLeCopertine(dentro, scaffaleDelKindle(libri, sulNas, perLoScaffale), getLetturaAt);
      const grandi = await mandaLeCopertine(cartellaGrandi, inFila, {
        elenca: (pezzi) => elencoNas(base, pezzi),
        carica: (pezzi, blob) => caricaSulNas(base, pezzi, blob),
        pesi,
        prepara: async (id) => {
          const intera = await getCover(id);
          return intera ? preparaCopertina(intera, LATO_KINDLE, { verso: versoDelLibro(perId.get(id), libri) }) : null;
        },
      }).catch(() => ({ lassu: new Map() }));
      const copertine = new Map([...copertinePerLePagine(dentro, pesi, grandi.lassu)].map(([id, nome]) => [id, [...cartellaGrandi, nome]]));
      const s = scaffaleDelKindle(libri, sulNas, { ...perLoScaffale, copertine });
      const fatte = leggiFatte();
      const esito = await scriviLoScaffale(casa, s, { carica: (pezzi, blob) => caricaSulNas(base, pezzi, blob), fatta: fatte[STATO_KINDLE] });
      if (esito.scritto) salvaFatte({ ...leggiFatte(), [STATO_KINDLE]: esito.fatta });
    } catch {
      /* il plugin trova lo scaffale di prima */
    }
    // e i dizionari del 40K (`dizionariKindle.js`): Lexicanum e Fandom scesi
    // qui, coi veli di quel che hai letto, rifatti solo quando cambia
    try {
      const { scriviIDizionari } = await import("./lib/dizionariKindle.js");
      await scriviIDizionari(casa, {
        libri: loadBooks(),
        statusOf: getStatus,
        leggiAux: (k) => getAux(k).catch(() => null),
        leggiPagina: vociAuxPrefisso,
        carica: (pezzi, blob) => caricaSulNas(base, pezzi, blob),
        leggiLassu: async (pezzi) => {
          const r = await fetch(urlNas(base, pezzi), { cache: "no-store" });
          return r.ok ? r.json() : null;
        },
        data: new Date().toISOString().slice(0, 10),
      });
    } catch {
      /* il Kindle tiene i dizionari di prima */
    }
  }
  // UNA RACCOLTA ENTRA O ESCE DAL KINDLE (`fuoriDalKindle.js`): il catalogo
  // si rifa' subito, senza aspettare il prossimo sguardo al NAS. Se il NAS
  // sta gia' girando, il catalogo lo rifa' lui alla fine del giro.
  async function rifaiIlKindle() {
    const base = indirizzoNas();
    if (!base || nasInGiro.current) return;
    nasInGiro.current = true;
    try {
      const casa = (await casaSulNas(base)).pezzi;
      await aggiornaIlKindle(base, casa, leggiLibriSulNas().libri);
    } catch {
      /* il prossimo giro del NAS lo rifa' */
    } finally {
      nasInGiro.current = false;
    }
  }
  // RIORDINARE IL NAS DAL TABLET (`riordinaSulNas`): le voci spuntate nelle
  // Impostazioni, una alla volta, con la barra dei lavori del disco (si vede
  // da ogni sezione e si ferma). La memoria del NAS si riscrive coi percorsi
  // nuovi, o il giro dopo crederebbe i volumi spostati a mano lassu'.
  async function riordinaIlNas(voci) {
    const base = indirizzoNas();
    if (!base || !voci?.length) return null;
    if (filoHdd.current) {
      notify("Sto già lavorando sul NAS: aspetta che finisca, o fermalo dalla barra in basso");
      return null;
    }
    const mio = {};
    filoHdd.current = mio;
    const vivo = () => filoHdd.current === mio;
    const cosa = "🗂 Riordino il NAS";
    if (!(await aspettaIlGiroDelNas(cosa, vivo))) {
      if (vivo()) filoHdd.current = null;
      setHdd(null);
      return null;
    }
    nasInGiro.current = true;
    setHdd({ cosa, i: 0, totale: voci.length, nome: voci[0].da.at(-1), presi: 0, byte: 0 });
    try {
      const esito = await riordinaSulNas(base, voci, { vivo, onProgress: (p) => vivo() && setHdd({ ...p, cosa, presi: 0, byte: 0 }) });
      if (esito.spostati.length) {
        const m = leggiLibriSulNas();
        ricordaIlNas(memoriaDopoIlRiordino(m, esito.spostati), m.quando);
      }
      notify(fraseRiordinoNas(esito));
      return esito;
    } catch (e) {
      notify(fraseNas(e));
      return null;
    } finally {
      nasInGiro.current = false;
      if (filoHdd.current === mio) filoHdd.current = null;
      setHdd(null);
    }
  }
  // I FUMETTI PER IL KINDLE (`fumettiKindle.js`, `copiaKindle.js`): le
  // copie che mancano lassu', una alla volta, con la barra dei lavori del
  // disco (si vede da ogni sezione e si ferma). Si decide sullo stato del
  // NAS: un giro fermato riparte dal tasto da dove era arrivato. Alla fine
  // le copie vecchie vanno in `_Eliminati` e il catalogo si rifa' con le nuove.
  async function guardaLeCopieKindle(base) {
    const { CARTELLA_KINDLE } = await import("./lib/catalogoKindle.js");
    const casa = (await casaSulNas(base)).pezzi;
    const cartella = [...casa, CARTELLA_KINDLE, CARTELLA_COPIE];
    const elenco = await elencoNas(base, cartella).catch((e) => {
      if (e?.motivo === "manca") return [];
      throw e;
    });
    const sulNas = leggiLibriSulNas().libri;
    const lassu = copieLassu(elenco);
    // le raccolte «Non sul Kindle» non si copiano (`fuoriDalKindle.js`)
    const tolti = libriFuori(loadBooks(), raccolteFuori(leggiFuori()));
    const daFare = fumettiDaCopiare(sulNas, lassu, { letto: getLetturaAt, tolti });
    // le serie che stai leggendo, ognuna coi volumi che le mancano
    // una raccolta in fila sullo scaffale (Hellboy) e' un filo solo
    const { sagaInFila } = await import("./lib/sagaBooks.js");
    const gruppi = serieInLettura(loadBooks(), getStatus, { inFila: sagaInFila })
      .map((g) => ({ nome: g.nome, ids: g.ids, ordine: g.ordine, n: daFare.filter((f) => g.ids.has(f.id)).length }))
      .filter((g) => g.n > 0);
    const inLettura = new Set(gruppi.flatMap((g) => [...g.ids]));
    return { casa, cartella, sulNas, daFare, inLettura, gruppi, vecchie: copieVecchie(elenco, sulNas) };
  }
  async function fumettiDaCopiareKindle() {
    const base = indirizzoNas();
    if (!base) return null;
    const { daFare, inLettura, gruppi } = await guardaLeCopieKindle(base);
    return { tutti: daFare.length, lettura: daFare.filter((f) => inLettura.has(f.id)).length, gruppi: gruppi.map(({ nome, n }) => ({ nome, n })) };
  }
  async function copiaIFumettiPerKindle({ soloLettura = false } = {}) {
    const base = indirizzoNas();
    if (!base) return null;
    if (filoHdd.current) {
      notify("Sto già lavorando sul NAS: aspetta che finisca, o fermalo dalla barra in basso");
      return null;
    }
    const mio = {};
    filoHdd.current = mio;
    const vivo = () => filoHdd.current === mio;
    const cosa = "📚 Fumetti per il Kindle";
    if (!(await aspettaIlGiroDelNas(cosa, vivo))) {
      if (vivo()) filoHdd.current = null;
      setHdd(null);
      return null;
    }
    nasInGiro.current = true;
    let fine = null;
    try {
      const guardate = await guardaLeCopieKindle(base);
      const { casa, cartella, sulNas, vecchie } = guardate;
      const daFare = soloLettura ? inOrdineDiLettura(guardate.daFare.filter((f) => guardate.inLettura.has(f.id)), guardate.gruppi) : guardate.daFare;
      if (daFare.length) setHdd({ cosa, i: 0, totale: daFare.length, nome: daFare[0].pezzi.at(-1), presi: 0, byte: 0 });
      const { copiaPerKindle } = await import("./lib/copiaKindle.js");
      const esito = await copiaTutti(daFare, {
        apri: (v) => blobDalNas(base, v.pezzi, v.byte),
        copia: (blob, { onPagina }) => copiaPerKindle(blob, { onPagina, vivo }),
        carica: (pezzi, blob) => caricaSulNas(base, pezzi, blob),
        cartella,
        vivo,
        onProgress: (p) => vivo() && setHdd({ cosa, i: p.i, totale: p.totale, nome: p.nome, pagina: p.pagina, pagine: p.pagine, presi: 0, byte: 0 }),
      });
      if (!esito.chiuso)
        for (const nome of vecchie) await muoviSenzaCoprire(base, [...cartella, nome], [...casa, ELIMINATI, ...cartella.slice(casa.length), nome]).catch(() => null);
      fine = { casa, sulNas, esito };
      notify(fraseCopie(esito));
      return esito;
    } catch (e) {
      notify(fraseNas(e));
      return null;
    } finally {
      nasInGiro.current = false;
      if (filoHdd.current === mio) filoHdd.current = null;
      setHdd(null);
      // il catalogo con le copie nuove, e le loro impronte per il punto condiviso
      if (fine?.esito.fatte) await aggiornaIlKindle(base, fine.casa, fine.sulNas);
    }
  }
  // IL NAS DA CUI E' ARRIVATA L'APP SI GUARDA DA SOLO (`daGuardareDaSolo`):
  // all'apertura e quando l'app torna davanti, a riposo, se l'ultimo sguardo
  // e' piu' vecchio di `GUARDA_OGNI`. Un guasto tace: si dice al tasto, quando
  // il lettore lo tocca; e un giro fallito non si ritenta prima di `GUARDA_OGNI`.
  const nasTentato = useRef(0);
  const libriCi = books.length > 0;
  useEffect(() => {
    if (!libriCi) return;
    let annulla = () => {};
    const prova = () => {
      annulla();
      annulla = aRiposo(() => {
        const base = daGuardareDaSolo();
        if (!base || nasInGiro.current || Date.now() - nasTentato.current < GUARDA_OGNI) return;
        nasTentato.current = Date.now();
        allineaColNas(base)
          .then((r) => r?.frase && notify(r.frase))
          .catch(() => {});
      });
    };
    prova();
    const davanti = () => document.visibilityState === "visible" && prova();
    document.addEventListener("visibilitychange", davanti);
    return () => {
      annulla();
      document.removeEventListener("visibilitychange", davanti);
    };
  }, [libriCi]);
  // UN LIBRO ELIMINATO NELL'APP lascia il NAS: il suo file va in
  // `_Eliminati`, con le sue cartelle, mai cancellato (scelto dal lettore). Si
  // fa da qui, quando lo elimini: un giro dopo non saprebbe piu' distinguere
  // una scheda tolta da una mai vista. Un file che un'altra scheda tiene
  // ancora resta dov'e'; senza NAS o con un intoppo resta lassu', e il
  // controllo lo dira' senza scheda.
  async function nelCestinoDelNas(ids) {
    const base = indirizzoNas();
    const m = leggiLibriSulNas();
    if (!base || !Array.isArray(m.casa)) return 0;
    let tolti = 0;
    for (const id of ids) {
      const v = m.libri?.[id];
      if (!v?.pezzi) continue;
      const dove = v.pezzi.join("/");
      if (Object.entries(m.libri).some(([altro, w]) => altro !== id && !ids.includes(altro) && w?.pezzi?.join("/") === dove)) continue;
      try {
        await muoviSenzaCoprire(base, v.pezzi, nelCestino(v.pezzi, m.casa));
        delete m.libri[id];
        m.file = (m.file || []).filter((p) => p !== dove);
        tolti++;
      } catch {
        /* resta lassu': il controllo lo dira' senza scheda */
      }
    }
    if (tolti) ricordaIlNas(m, m.quando);
    return tolti;
  }
  async function unisciDoppioni(gruppi) {
    // il giro dei CBR potrebbe star convertendo proprio una copia da togliere
    if (filoLavoro.current || filoImport.current) {
      notify("Prima ferma il lavoro in corso, poi unisci i doppioni.");
      return;
    }
    const via = gruppi.flatMap((g) => g.via);
    for (const id of via) {
      removeBookMeta(id);
      await removeBookData(id).catch(() => {});
    }
    setBooks(loadBooks());
    setSpazioCambiato((n) => n + 1);
    notify(`${gruppi.length === 1 ? "Un volume" : `${gruppi.length} volumi`} di nuovo con una scheda sola: ${via.length === 1 ? "tolta una copia" : `tolte ${via.length} copie`} ✓`);
    runSync.current(true);
  }

  // ELIMINARE I VOLUMI DI UNA RACCOLTA (`lib/eliminaRaccolta.js`): come
  // «Elimina» nella scheda, uno per uno, e la raccolta si chiude
  async function eliminaRaccolta(r, ids) {
    if (filoLavoro.current || filoImport.current) {
      notify("Prima ferma il lavoro in corso, poi elimina la raccolta.");
      return;
    }
    for (const id of ids) {
      removeBookMeta(id);
      await removeBookData(id).catch(() => {});
    }
    setBooks(loadBooks());
    setRaccolta(null);
    setSpazioCambiato((n) => n + 1);
    const lassu = await nelCestinoDelNas(ids);
    notify(`«${r.nome}» eliminata: ${ids.length === 1 ? "un volume" : `${ids.length} volumi`} tornati alla polvere 🕯️${lassu ? ` · sul NAS in _Eliminati` : ""}`);
    runSync.current(true);
  }

  // LE SCHEDE SENZA FILE DA NESSUNA PARTE (`daEliminare` del controllo del
  // disco, chiesto dal lettore per i 55 capitoli di Kagurabachi): come
  // «Elimina» nella scheda, tutte insieme, dopo l'elenco e la conferma
  async function eliminaSchede(ids) {
    if (!ids.length) return;
    if (filoLavoro.current || filoImport.current) {
      notify("Prima ferma il lavoro in corso, poi elimina le schede.");
      return;
    }
    for (const id of ids) {
      removeBookMeta(id);
      await removeBookData(id).catch(() => {});
    }
    setBooks(loadBooks());
    setSpazioCambiato((n) => n + 1);
    notify(`🗑 ${ids.length === 1 ? "Una scheda eliminata" : `${ids.length} schede eliminate`}: non avevano il file da nessuna parte`);
    runSync.current(true);
  }

  async function handleDelete(id) {
    setOpenId(null);
    removeBookMeta(id);
    setBooks(loadBooks());
    try {
      await removeBookData(id);
    } catch {
      /* i metadati sono già rimossi: i bytes orfani non sono raggiungibili dalla UI */
    }
    setSpazioCambiato((n) => n + 1);
    const lassu = await nelCestinoDelNas([id]);
    notify(`Il tomo è tornato alla polvere 🕯️${lassu ? " · il file sul NAS è in _Eliminati" : ""}`);
    runSync.current(true);
  }

  // TOGLIERE L'EBOOK NON È ELIMINARE IL LIBRO (chiesto dal lettore: «se
  // decidessi di togliere l'ebook vorrei che comunque rimanesse la
  // copertina per tenerlo nella libreria, semplicemente non potrei aprirlo
  // per leggerlo»). Se ne vanno i byte — di qui e dal secchio — e restano
  // la scheda, la copertina, il voto, le note, le evidenziazioni e il punto
  // di lettura: un libro letto resta nella tua biblioteca anche quando il
  // file non ti serve più.
  //
  // IL SEGNO SI SCRIVE, o non lo sa nessuno: un libro senza byte perché li
  // hai buttati e uno senza byte perché sono andati persi sono lo stesso
  // record, e l'app griderebbe all'infinito di ricaricare il file. È la
  // lezione della saga tolta a mano, sul campo vuoto che non si vede.
  async function handleTogliEbook(id) {
    const b = books.find((x) => x.id === id);
    if (!b) return;
    await togliEbook([id]);
    notify(`«${b.title}» resta in biblioteca, senza ebook 📗`);
  }

  // anche in fila («Libera spazio»): le schede si segnano tutte insieme, o
  // ognuna partirebbe dalla biblioteca di prima e resterebbe segnata l'ultima
  async function togliEbook(ids) {
    const via = new Set(ids);
    const tolti = books.filter((x) => via.has(x.id));
    if (!tolti.length) return 0;
    for (const b of tolti) timbraScheda(b.id);
    updateBooks(books.map((x) => (via.has(x.id) ? { ...x, fileTolto: true } : x)));
    for (const b of tolti) {
      try {
        await removeFileOnly(b.id);
      } catch {
        /* i byte restano orfani: la scheda dice già che l'ebook non c'è */
      }
      await togliFileDalCloud(b).catch(() => {});
    }
    setSpazioCambiato((n) => n + 1);
    runSync.current(true);
    return tolti.length;
  }

  // i file arrivati da fuori entrano in Libreria dalla porta dell'input
  // `casa`: la scheda da cui il file e' stato scelto, dove deve entrare
  // anche se il titolo dentro il file e' scritto in un altro modo
  function daFuori(files, casa = null) {
    setFocusSaga(null);
    const elenco = Array.from(files || []);
    if (casa) elenco.casa = casa;
    setDaImportare(elenco);
    setSection("library");
  }

  // IL FILE DI UN LIBRO CHE QUI NON C'E' si sceglie subito, dentro il tocco
  // di «Apri»: entrato, torna nella sua scheda (`ritornaACasa`, e `casa`)
  const casaScelta = useRef(null);
  function scegliIlFile(casa = null) {
    casaScelta.current = casa;
    scegliDalDisco().then((files) => {
      if (files === null) sceltaRef.current?.click();
      else if (files.length) daFuori(files, casa);
    });
  }

  // IL LIBRO CHE QUI NON HA IL FILE, E SUL NAS SI', SCENDE DA LI' (chiesto
  // dal lettore: «vorrei leggere anche fuori casa», `lib/nas.js`): entra
  // dalla porta di sempre, nella sua scheda, e si apre appena e' qui
  // (`apriPresto`, con un tetto: un'importazione andata storta non lascia
  // un libro in attesa di aprirsi per sempre)
  // Lo scaricamento si vede nella barra dei lavori col suo conto finche'
  // dura, e si ferma da li' (un omnibus da un NAS lontano scende per minuti:
  // con l'avviso di pochi secondi sembrava che il libro non si aprisse, e un
  // secondo tocco non diceva niente: «Come mai non mi apre il fumetto?»)
  const [apriPresto, setApriPresto] = useState(null);
  const [scende, setScende] = useState(null);
  const nasInCorso = useRef(null);
  async function prendiDalNasEApri(b, base, voce, startCfi) {
    if (nasInCorso.current) {
      const s = nasInCorso.current;
      notify(`Sto già prendendo «${s.titolo}» dal NAS: lo apro appena è qui`);
      return;
    }
    const ctl = new AbortController();
    nasInCorso.current = { id: b.id, titolo: b.title, ctl };
    setScende({ titolo: b.title, ricevuti: 0, totale: voce.byte || 0 });
    notify(`⬇ Prendo «${b.title}» dal NAS…`);
    let ultimo = 0;
    try {
      const file = await prendiDalNas(base, voce, {
        segnale: ctl.signal,
        onByte: (ricevuti, totale) => {
          const ora = Date.now();
          if (ora - ultimo < 250 && ricevuti < totale) return;
          ultimo = ora;
          setScende({ titolo: b.title, ricevuti, totale });
        },
      });
      const richiesta = { id: b.id, startCfi };
      setApriPresto(richiesta);
      setTimeout(() => setApriPresto((p) => (p === richiesta ? null : p)), APRI_DAL_NAS_ENTRO);
      daFuori([file], b.id);
    } catch (e) {
      notify(fraseNas(e));
      if (e?.motivo !== "fermato") setOpenId(b.id);
    } finally {
      nasInCorso.current = null;
      setScende(null);
    }
  }
  useEffect(() => {
    if (!apriPresto) return;
    const b = books.find((x) => x.id === apriPresto.id);
    if (b && !b.fileTolto && localIds?.has(apriPresto.id)) {
      setApriPresto(null);
      handleRead(apriPresto.id, apriPresto.startCfi);
    }
  }, [apriPresto, books, localIds]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleRead(id, startCfi = null) {
    const b = books.find((x) => x.id === id);
    if (!b) return;
    const dalNas = localIds ? daPrendereSulNas(id, localIds.has(id)) : null;
    if (dalNas) {
      prendiDalNasEApri(b, dalNas.base, dalNas.voce, startCfi);
      return;
    }
    // un libro svuotato apposta non si apre e non si va a cercare nel
    // cloud: si busserebbe a vuoto e il reader finirebbe
    // sulla schermata del guasto, che qui sarebbe una bugia
    if (b.fileTolto) {
      notify(segnaposto(b) ? "Questa scheda non ha ancora il suo ebook 📥: scegli il file" : "Di questo libro tieni la scheda, non l'ebook 📗: scegli il file per rimetterlo");
      setOpenId(id);
      scegliIlFile(id);
      return;
    }
    // senza byte qui il reader finirebbe sul guasto, e il guasto non c'e'
    const perche = percheNonSiApre(id, { qui: localIds, altrove: altroveDa(leggiDispositivi(), dispositivo()) });
    if (perche) {
      notify(perche);
      setOpenId(id);
      scegliIlFile(id);
      return;
    }
    setLastOpened(id);
    parti(`lettura:${id}`);
    if (getStatus(id) === "unread") setStatus(id, "reading");
    setOpenId(null);
    setReadingStart(startCfi);
    setReadingId(id);

    const jump = getJump(id);
    if (jump && !startCfi) {
      clearJump(id);
      if ((jump.progress || 0) > getProgress(id) + 0.02) {
        notify(
          `Su un altro dispositivo eri al ${Math.round(jump.progress * 100)}%`,
          { label: "Vai lì", onClick: () => handleRead(id, jump.cfi) }
        );
        return;
      }
    }

    if (music.playing && music.current) {
      // il legame porta con se' il brano di BaldMusic e la sua raccolta
      const legame = legameMusica(music);
      if (legame) setBookMusic(id, legame);
    } else {
      const come = comeRiprendere(getBookMusic(id));
      if (come) {
        const aCaso = come.casuale ? ", a caso" : "";
        notify(
          come.navidrome
            ? `Questo libro suona con la raccolta «${come.navidrome.name}»${aCaso}`
            : `Questo libro suona con «${come.melodia.name || "la sua melodia"}»`,
          {
            label: "▶ Riprendi",
            onClick: () => (come.navidrome ? riprendiDaNavidrome(come) : playerRef.current?.play(come.melodia)),
          }
        );
      }
    }
  }

  // la raccolta di BaldMusic di un libro: i brani si chiedono al NAS adesso,
  // e si riparte dal brano a cui si era
  async function riprendiDaNavidrome(come) {
    const { collegato, braniNavidrome, fraseNavidrome } = await import("./lib/navidrome.js");
    const cred = collegato();
    if (!cred) return notify("Questa raccolta sta su BaldMusic: collega Navidrome dalla Musica 🎵");
    try {
      const brani = await braniNavidrome(cred, come.navidrome.id);
      const da = Math.max(0, brani.findIndex((b) => b.nd === come.melodia.nd));
      if (!playerRef.current?.playQueue(brani, come.casuale, { da, raccolta: come.navidrome.id, nome: come.navidrome.name })) notify("La raccolta su BaldMusic è vuota 🎵");
    } catch (e) {
      notify(fraseNavidrome(e));
    }
  }

  // I LIVELLI CHE IL TASTO INDIETRO DEVE CHIUDERE, dal fondo alla cima.
  //
  // L'ordine e' quello in cui stanno sullo schermo, non quello in cui li
  // ho scritti: l'indietro serve SEMPRE l'ultimo della fila. Il libro sta
  // in cima perche' copre tutto il resto; la sezione sta in fondo perche'
  // e' il pavimento — tornare all'ingresso e' l'ultimo passo prima di
  // uscire davvero dall'app.
  //
  // Il libro chiude per mano sua (`chiudeIlLettore`): dentro ha i suoi
  // pannelli, e soprattutto il punto di lettura si salva solo passando
  // dalla porta di sempre.
  const chiudeIlLettore = useRef(null);
  const livelli = [];
  if (section !== "home") livelli.push(() => navigate("home"));
  // la raccolta aperta in Libreria: l'indietro torna a tutte le raccolte
  // prima di lasciare la Libreria
  if (section === "library" && raccolta != null) livelli.push(() => setRaccolta(null));
  if (section === "music" && raccoltaMusica != null) livelli.push(() => setRaccoltaMusica(null));
  // «Da prendere» prima del cammino: la guida si apre anche da li', sopra
  if (prendereOpen) livelli.push(() => setPrendereOpen(false));
  if (senzaFileOpen) livelli.push(() => setSenzaFileOpen(false));
  // prima della scheda, che il cammino sa aprire: l'ultimo livello si
  // chiude per primo, e con la scheda aperta sopra dev'essere lei ad
  // andarsene col primo indietro
  // la sala sotto la scheda e il lettore, che da lei si aprono
  if (salaOpen) livelli.push(() => setSalaOpen(false));
  if (cammino) livelli.push(() => setCammino(null));
  if (openId) livelli.push(() => setOpenId(null));
  if (gardenOpen) livelli.push(() => setGardenOpen(false));
  if (diaryOpen) livelli.push(() => setDiaryOpen(false));
  if (dalKindleOpen) livelli.push(() => setDalKindleOpen(false));
  if (quadernoOpen) livelli.push(() => setQuadernoOpen(false));
  if (syncOpen) livelli.push(() => setSyncOpen(false));
  if (themeOpen) livelli.push(() => setThemeOpen(false));
  if (mappaOpen) livelli.push(() => setMappaOpen(false));
  if (readingId) livelli.push(() => chiudeIlLettore.current?.());
  const livelliRef = useRef(livelli);
  livelliRef.current = livelli;
  const indietro = useRef(null);

  useEffect(() => {
    const gestore = creaIndietro(window.history);
    indietro.current = gestore;
    const tornato = () => {
      if (!gestore.tornato()) return;
      const chiudi = livelliRef.current[livelliRef.current.length - 1];
      // Il reader si tiene i suoi pannelli e risponde `true` quando ne ha
      // chiuso uno restando aperto: li' dentro non cambia niente di App,
      // quindi nessun nuovo giro di render verrebbe a rimettere la
      // guardia, e il prossimo indietro se ne porterebbe via l'app.
      if (chiudi && chiudi() === true) gestore.sincronizza(true);
    };
    window.addEventListener("popstate", tornato);
    return () => window.removeEventListener("popstate", tornato);
  }, []);

  // A ogni giro, senza elenco di dipendenze: la guardia dipende da mezza
  // dozzina di stati diversi, e dimenticarne uno vorrebbe dire un indietro
  // che ogni tanto scappa fuori dall'app. E' un confronto fra due booleani.
  useEffect(() => {
    indietro.current?.sincronizza(livelli.length > 0);
  });

  const openBook = books.find((b) => b.id === openId);
  const readingBook = books.find((b) => b.id === readingId);
  const libroScheda = libroDellaScheda({ aperto: readingBook, ultimoId: getLastOpened(), libri: books, statoDi: getStatus });
  // una copertina cambiata si dimentica dalla memoria delle grandi: il
  // salvaschermo la riprende dal file (`copertinaGrande.js`)
  useEffect(() => ascoltaCopertine((id) => dimenticaGrande(id)), []);
  const nextBook = readingBook ? nextInSaga(readingBook, books) : null;
  flags.current.reading = !!readingBook;
  flags.current.lavoroLungo = !!(lex || fan || imm || ill || wikt || lavoro || importo || hdd);

  useEffect(() => {
    if (readingId && music.current) {
      setBookMusic(readingId, legameMusica(music));
    }
  }, [music.current, readingId]); // eslint-disable-line react-hooks/exhaustive-deps

  // IL TEMPO DI LETTURA si conta da qui, sugli stessi segnali della veglia
  // (le voltate dei due reader, `lib/tempo.js`): si comincia ad aprire il
  // libro, ci si ferma a chiuderlo e quando l'app va in secondo piano — il
  // libro aperto dietro un'altra app non si sta leggendo.
  useEffect(() => {
    if (!readingId) return;
    comincia();
    const vis = () => (document.visibilityState === "visible" ? comincia() : smetti());
    document.addEventListener("visibilitychange", vis);
    // un tocco, uno scorrimento, un tasto: anche nella scheda del dizionario
    // e nelle voci dei wiki si sta leggendo (`segnaAttivita`). Lo
    // scorrimento non sale: si ascolta in cattura
    const vivo = () => segnaAttivita();
    const segni = ["pointerdown", "keydown", "wheel", "scroll"];
    for (const t of segni) document.addEventListener(t, vivo, { capture: true, passive: true });
    return () => {
      document.removeEventListener("visibilitychange", vis);
      for (const t of segni) document.removeEventListener(t, vivo, { capture: true });
      smetti();
    };
  }, [readingId]);

  // LO SCHERMO NON SI SPEGNE FINCHE' L'APP E' DAVANTI (chiesto dal lettore:
  // «quando l'app è aperta il tablet non mi si spegne?»). Prima valeva solo
  // a libro aperto e si arrendeva dopo un quarto d'ora senza tocchi; e
  // tornando da un'altra app non si richiedeva mai: il sistema toglie il
  // blocco quando la pagina va in secondo piano, ma qui la presa restava
  // segnata come viva e `chiedi` non chiedeva piu' niente. Adesso la presa
  // si dimentica quando il sistema la toglie (`release`), e si richiede a
  // ogni ritorno davanti e a ogni tocco. Copre anche il giro dei CBR, che
  // aveva il suo blocco.
  //
  // E POI IL SALVASCHERMO (`lib/salvaschermo.js`, chiesto dal lettore: «le
  // copertine sono artistiche, averle tipo salvaschermo sarebbe figo»).
  // Ogni segno di vita — tocco, tasto, ritorno davanti, voltata dei reader,
  // anche quelle della lettura ad alta voce — riparte il conto; un timer
  // solo porta alla copertina e poi, piu' tardi, lascia la presa, cosi' chi
  // si addormenta col libro aperto non ritrova il tablet acceso al mattino.
  // A presa lasciata non si richiede finche' non torna un segno di vita.
  useEffect(() => {
    let attivo = true;
    let presa = null;
    let chiedendo = false;
    let lasciata = false;
    let ultimo = Date.now();
    let timer = null;
    const chiedi = async () => {
      if (!navigator.wakeLock) return;
      if (!attivo || lasciata || presa || chiedendo || document.visibilityState !== "visible") return;
      chiedendo = true;
      try {
        const p = await navigator.wakeLock.request("screen");
        if (!attivo) return p.release().catch(() => {});
        presa = p;
        p.addEventListener?.("release", () => {
          if (presa === p) presa = null;
        });
      } catch {
        /* negato o non permesso qui: l'app va lo stesso */
      } finally {
        chiedendo = false;
      }
    };
    const guarda = () => {
      clearTimeout(timer);
      if (!attivo) return;
      const misura = { ...leggiSalvaschermo(), fermo: Date.now() - ultimo, lavoroLungo: flags.current.lavoroLungo };
      const f = fase(misura);
      if (f !== "sveglio") setSalva((v) => v || "copertina");
      if (f === "spento" && !lasciata) {
        lasciata = true;
        presa?.release?.().catch(() => {});
        presa = null;
      }
      const tra = prossimoCambio(misura);
      if (tra != null) timer = setTimeout(guarda, tra + 50);
    };
    // un segno di vita: il conto riparte e la presa si richiede. La
    // copertina NON si chiude qui: si chiude al tocco finito, sul
    // salvaschermo stesso (vedi `Salvaschermo.jsx`)
    const segno = () => {
      ultimo = Date.now();
      lasciata = false;
      chiedi();
      guarda();
    };
    // la voltata e il tasto non passano dal salvaschermo: lo chiudono da qui
    const sveglia = () => {
      setSalva(false);
      segno();
    };
    // il segnale dai reader: il testo sta dentro un iframe, e un dito che
    // sfoglia li' dentro non fa alzare un solo evento qui fuori
    svegliaRef.current = sveglia;
    segnoRef.current = segno;
    segno();
    document.addEventListener("visibilitychange", segno);
    document.addEventListener("pointerdown", segno);
    document.addEventListener("keydown", sveglia);
    return () => {
      attivo = false;
      clearTimeout(timer);
      svegliaRef.current = () => {};
      segnoRef.current = () => {};
      document.removeEventListener("visibilitychange", segno);
      document.removeEventListener("pointerdown", segno);
      document.removeEventListener("keydown", sveglia);
      presa?.release?.().catch(() => {});
    };
  }, []);

  return (
    <div
      className="bc-shell"
      style={{
        background: theme.gradient,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {theme.decor === "foliage" && <Foliage />}
      <input
        ref={sceltaRef}
        type="file"
        accept={tipiDaScegliere()}
        style={{ display: "none" }}
        onChange={(e) => {
          const files = [...(e.target.files || [])];
          e.target.value = "";
          if (files.length) daFuori(files, casaScelta.current);
          casaScelta.current = null;
        }}
      />
      {theme.decor === "scrolls" && <Scrolls />}
      <Stardust theme={theme} />
      <div className="bc-scroll">
      {tall ? (
        <Header
          onSync={() => setSyncOpen(true)}
          syncing={sync.busy}
          signedIn={sync.signedIn}
          theme={theme}
          onTheme={() => setThemeOpen(true)}
          motto={section === "home"}
        />
      ) : (
        <CompactHeader
          stretto={stretto}
          onSync={() => setSyncOpen(true)}
          syncing={sync.busy}
          signedIn={sync.signedIn}
          theme={theme}
          onTheme={() => setThemeOpen(true)}
        />
      )}
      <main
        key={section}
        style={{
          position: "relative",
          zIndex: 2,
          flex: 1,
          width: "100%",
          // LO SCHERMO DEL COMPUTER SI USA TUTTO (chiesto dal lettore sul PC,
          // due volte: a 960 restava mezzo schermo vuoto; poi, a 1440 su una
          // finestra da 1867, «non riesci ad adattare su desktop affinché venga
          // preso tutto lo schermo?»: 214 pixel vuoti per parte). Nessun tetto:
          // la colonna e' la finestra, col suo margine (`largo`: piu' ampio sul
          // computer); sul tablet e sul telefono come sempre
          margin: "0 auto",
          padding: largo ? "8px 32px 26px" : "8px 16px 26px",
          animation: "bc-fade-in 0.35s ease-out",
        }}
      >
        {section === "home" && (
          <Home
            books={books}
            goTo={navigate}
            onOpenBook={setOpenId}
            onRead={handleRead}
            onGarden={() => setGardenOpen(true)}
            onDiary={() => setDiaryOpen(true)}
            onDalKindle={() => setDalKindleOpen(true)}
            onQuaderno={() => setQuadernoOpen(true)}
            onDaPrendere={() => setPrendereOpen(true)}
            onSala={puoLaSala ? () => { setRicercaSala(""); setSalaOpen(true); } : null}
            notify={notify}
          />
        )}
        {section === "library" && (
          <Suspense fallback={null}>
          <Library
            lettoreAttivo={readingId}
            sync={sync}
            onCambiate={() => presto.current?.()}
            onKindle={indirizzoNas() ? rifaiIlKindle : null}
            onTogliEbook={togliEbook}
            books={books}
            updateBooks={updateBooks}
            lavoroCbr={lavoro}
            cbrDaFare={cbrDaFare}
            onConvertiTutti={() => convertiICbr(cbrDaFare)}
            doppi={doppi}
            onUnisciDoppioni={unisciDoppioni}
            onEliminaRaccolta={eliminaRaccolta}
            onFermaLavoro={fermaLavoro}
            onOpenBook={setOpenId}
            onReadAt={(id, punto) => handleRead(id, punto)}
            onSala={puoLaSala ? (testo) => { setRicercaSala(testo); setSalaOpen(true); } : null}
            completa={completa}
            onCompleta={completaLeSchede}
            notify={notify}
            localIds={localIds}
            // i file di qui si ricontano subito: senza cloud il giro non
            // parte, e un libro appena entrato sembrerebbe senza file
            onImported={async () => {
              setLocalIds(await localFileIds().catch(() => null));
              runSync.current(true);
            }}
            importo={importo}
            onFermaImport={fermaImport}
            onRiordina={riordinaQui}
            onMettiDaParte={(voci, casa) => riordinaQui(voci, casa, { cosa: "🗃 Metto da parte le copie", frase: fraseDaParte })}
            onAbbina={(voci, casa) => riordinaQui(voci, casa, { cosa: "✏ Rinomino i file", frase: fraseAbbinati })}
            onEliminaSchede={eliminaSchede}
            onRimettiAPosto={(voci, casa) => riordinaQui(voci, casa, { cosa: "↩ Rimetto a posto", frase: fraseRimessi })}
            onImportaDalDisco={importaDalDiscoQui}
            onConvertiDalDisco={convertiDalDiscoQui}
            onRiunisciCapitoli={riunisciCapitoli}
            daImportare={daImportare}
            onImportati={() => setDaImportare(null)}
            focusSaga={focusSaga}
            collegato={sync.signedIn}
            // i byte scesi in casa non sono roba da sincronizzare: basta
            // ricontare chi c'e', e le nuvolette si spengono subito
            onFileLocali={async () => setLocalIds(await localFileIds())}
            spazioCambiato={spazioCambiato}
            onCammino={setCammino}
            onSenzaFile={() => setSenzaFileOpen(true)}
            raccolta={raccolta}
            onRaccolta={setRaccolta}
            // il controllo aggiornamenti col dito: qui siamo in Libreria,
            // nessun libro aperto, quindi installare subito e' lecito —
            // e' l'unico posto dove il reload non costa niente
            aggiorna={{
              disponibile: !!swReg.current?.waiting,
              cerca: () => cercaNuovaVersione(swReg.current),
              applica: () => mettiLaVersioneNuova(swReg.current?.waiting),
            }}
          />
          </Suspense>
        )}
        {section === "music" && (
          <Suspense fallback={null}>
            <MusicRoom music={music} playerRef={playerRef} aperta={raccoltaMusica} onApri={setRaccoltaMusica} />
          </Suspense>
        )}
      </main>
      </div>
      {(lavoro || importo || hdd || scende || lex || fan || imm || ill || wikt || completa || restanti.length > 0) && (
        <BarraLavoro
          scende={scende}
          onFermaScende={() => nasInCorso.current?.ctl.abort()}
          completa={completa}
          onFermaCompleta={() => {
            filoCompleta.current = null;
          }}
          lex={lex}
          onFermaLex={fermaLex}
          fan={fan}
          onFermaFan={fermaFan}
          imm={imm}
          onFermaImm={fermaImm}
          ill={ill}
          onFermaIll={fermaIll}
          wikt={wikt}
          onFermaWikt={fermaWikt}
          hdd={hdd}
          onFermaHdd={() => {
            filoHdd.current = null;
          }}
          importo={importo}
          onFermaImport={fermaImport}
          lavoro={lavoro}
          restanti={restanti.length}
          onFerma={fermaLavoro}
          onRiprendi={() => convertiICbr(restanti)}
          onLascia={() => {
            dimenticaLavoro();
            setSospeso(null);
          }}
        />
      )}
      <BottomNav section={section} goTo={navigate} themeId={themeId} />
      {openBook && (
        <Suspense fallback={null}>
        <BookSheet
          key={openBook.id}
          book={openBook}
          books={books}
          onClose={() => setOpenId(null)}
          onSaveMeta={handleSaveMeta}
          onDelete={handleDelete}
          onTogliEbook={handleTogliEbook}
          onConvertiCbr={handleConvertiCbr}
          onRead={handleRead}
          notify={notify}
        />
        </Suspense>
      )}
      {themeOpen && (
        <Impostazioni
          libri={books}
          fileQui={localIds}
          onGuardaNas={allineaColNas}
          onRiordinaNas={riordinaIlNas}
          onEliminaSchede={eliminaSchede}
          onCopieKindle={copiaIFumettiPerKindle}
          contaCopieKindle={fumettiDaCopiareKindle}
          current={themeId}
          onPick={pickTheme}
          onClose={() => setThemeOpen(false)}
          misura={misura}
          onMisura={pickMisura}
          consigliata={risolviScala(AUTO)}
          onSync={() => { setThemeOpen(false); setSyncOpen(true); }}
          onMappa={() => setMappaOpen(true)}
          lex={lex}
          onLex={scaricaLex}
          onFermaLex={fermaLex}
          fan={fan}
          onFan={scaricaFan}
          onFermaFan={fermaFan}
          imm={imm}
          onImm={scaricaImmaginiQui}
          onFermaImm={fermaImm}
          ill={ill}
          onIll={scaricaIllustrazioniQui}
          onFermaIll={fermaIll}
          wikt={wikt}
          onWikt={scaricaWikt}
          onFermaWikt={fermaWikt}
        />
      )}
      {/* le stanze di rado arrivano da un pacchetto loro: finche' non c'e',
          niente al posto loro — si apre un attimo dopo, gia' completa */}
      <Suspense fallback={null}>
      {mappaOpen && <Mappa onClose={() => setMappaOpen(false)} />}
      {salaOpen && (
        <Sala ricercaIniziale={ricercaSala} books={books} syncAt={sync.at} ferma={!!readingId || !!openId} musica={music.playing} onClose={() => setSalaOpen(false)} onRead={handleRead} onOpenBook={setOpenId} onSaveMeta={handleSaveMeta} />
      )}
      {/* «Da prendere» sotto il cammino: la guida si apre anche da li' */}
      {prendereOpen && (
        <DaPrendere books={books} onClose={() => setPrendereOpen(false)} onGuida={setCammino} rileggi={cammino ? 0 : giroPrendere} />
      )}
      {cammino && (
        <Cammino
          cammino={cammino}
          libri={books}
          onClose={() => setCammino(null)}
          onOpenBook={setOpenId}
          onNumera={scriviNumeriCammino}
          onDaPrendere={(v) => {
            setGiroPrendere((n) => n + 1);
            notify(`🛒 «${v.titolo}» in Da prendere`);
            presto.current?.();
          }}
          onMettiInBiblioteca={mettiInBiblioteca}
        />
      )}
      {senzaFileOpen && (
        <AggiungiSenzaFile
          books={books}
          onClose={() => setSenzaFileOpen(false)}
          // IL PANNELLO RESTA APERTO (chiesto dal lettore: «quando aggiungo
          // una saga non tornare subito alla pagina principale, magari voglio
          // rimanere lì e aggiungerne altre»): si chiude con la ✕
          onAggiungi={(voci) => aggiungiSenzaFile(voci)}
        />
      )}
      {syncOpen && (
        <SyncPanel
          status={sync}
          onClose={() => { setSyncOpen(false); setChiediPassword(false); }}
          onSync={() => runSync.current(false)}
          notify={notify}
          chiediPassword={chiediPassword}
          avviso={guaioLink}
        />
      )}
      {gardenOpen && (
        <QuoteGarden
          books={books}
          onClose={() => setGardenOpen(false)}
          onReadAt={(id, cfi) => handleRead(id, cfi)}
        />
      )}
      {diaryOpen && (
        <ReadingDiary books={books} onClose={() => setDiaryOpen(false)} onOpenBook={setOpenId} />
      )}
      {dalKindleOpen && <DalKindle books={books} onClose={() => setDalKindleOpen(false)} onReadAt={(id,dove)=>handleRead(id,dove)} />}
      {quadernoOpen && (
        // come il giardino: il libro si apre SOPRA il quaderno, e chiuso il
        // libro si torna al quaderno da cui si era partiti
        <Quaderno books={books} onClose={() => setQuadernoOpen(false)} onReadAt={(id, dove) => handleRead(id, dove)} />
      )}
      </Suspense>
      {readingBook && (
        // L'ANELLO STRETTO. Il reader è la parte più complicata dell'app,
        // ed è quella dove un difetto è più probabile: un guasto lì dentro
        // deve riportarti in biblioteca, non portarsi via anche lei. La
        // chiave sul libro aperto serve a ricominciare pulito quando ne
        // apri un altro — senza, un guasto resterebbe appeso al prossimo.
        <Guasto
          key={`guasto:${readingBook.id}`}
          dentroIlLibro
          onChiudi={() => {
            setReadingId(null);
            setReadingStart(null);
          }}
        >
        <Suspense
          fallback={
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 45,
                background: C.bg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: C.muted,
                fontFamily: FONT_TITLE,
                fontSize: F.rilievo,
              }}
            >
              🕯️ Apro il tomo…
            </div>
          }
        >
          {readingBook.fileType === "epub" ? (
            <Reader
              key={`${readingBook.id}:${readingStart || ""}`}
              book={readingBook}
              startCfi={readingStart}
              indietro={chiudeIlLettore}
              nextBook={nextBook}
              onReadNext={handleRead}
              music={music}
              onMusicToggle={() => (music.playing ? playerRef.current?.pause() : playerRef.current?.resume())}
              onMusicStop={() => playerRef.current?.stop()}
              onMusicVolume={(v) => playerRef.current?.setVolume(v)}
              onMusicNext={() => playerRef.current?.next()}
              onMusicRoom={() => navigate("music")}
              onMusicSottovoce={(si) => playerRef.current?.sottovoce(si)}
              onAlive={() => { svegliaRef.current(); segnaVita(Date.now(), "epub"); }}
              // un tocco dentro il testo: il testo sta in un iframe e un dito
              // li' dentro non fa alzare un solo evento qui fuori — il
              // salvaschermo arrivava sotto le dita del lettore
              onSegno={() => { segnoRef.current(); segnaAttivita(); }}
              onClose={() => {
                setReadingId(null);
                setReadingStart(null);
                localFileIds().then(setLocalIds);
                runSync.current(true);
              }}
              notify={notify}
            />
          ) : readingBook.fileType === "pdf" ? (
            <PdfReader
              key={`${readingBook.id}:${readingStart || ""}`}
              book={readingBook}
              startCfi={readingStart}
              indietro={chiudeIlLettore}
              nextBook={nextBook}
              onReadNext={handleRead}
              music={music}
              onMusicToggle={() => (music.playing ? playerRef.current?.pause() : playerRef.current?.resume())}
              onMusicStop={() => playerRef.current?.stop()}
              onMusicVolume={(v) => playerRef.current?.setVolume(v)}
              onMusicNext={() => playerRef.current?.next()}
              onMusicRoom={() => navigate("music")}
              onMusicSottovoce={(si) => playerRef.current?.sottovoce(si)}
              onAlive={() => { svegliaRef.current(); segnaVita(Date.now(), "pdf"); }}
              onClose={() => {
                setReadingId(null);
                setReadingStart(null);
                localFileIds().then(setLocalIds);
                runSync.current(true);
              }}
              notify={notify}
            />
          ) : (
            <ComicReader
              key={`${readingBook.id}:${readingStart || ""}`}
              book={readingBook}
              startCfi={readingStart}
              onCambiaLibro={(patch) => applicaConversione(readingBook.id, patch)}
              indietro={chiudeIlLettore}
              nextBook={nextBook}
              onReadNext={handleRead}
              music={music}
              onMusicToggle={() => (music.playing ? playerRef.current?.pause() : playerRef.current?.resume())}
              onMusicStop={() => playerRef.current?.stop()}
              onMusicVolume={(v) => playerRef.current?.setVolume(v)}
              onMusicNext={() => playerRef.current?.next()}
              onMusicRoom={() => navigate("music")}
              onAlive={() => { svegliaRef.current(); segnaVita(Date.now(), "fumetto"); }}
              onClose={() => {
                setReadingId(null);
                setReadingStart(null);
                localFileIds().then(setLocalIds);
                runSync.current(true);
              }}
              notify={notify}
            />
          )}
        </Suspense>
        </Guasto>
      )}
      <MusicPlayer
        ref={playerRef}
        onInfo={setMusic}
        hideMini={section === "music" || !!readingBook}
        onOpen={() => navigate("music")}
        notify={notify}
        libro={libroScheda}
      />
      {salva && libroScheda && (
        <Salvaschermo
          key={libroScheda.id}
          libro={libroScheda}
          onTocco={() => setSalva(false)}
          onSenza={() => setSalva(false)}
        />
      )}
      {updateReady && !readingBook && (
        <div
          style={{
            position: "fixed",
            top: 10,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 30,
            display: "flex",
            alignItems: "center",
            gap: 12,
            maxWidth: `min(94vw, ${px(460)}px)`,
            padding: "10px 16px",
            borderRadius: R.piccolo,
            border: `1px solid ${C.accent}66`,
            background: `${C.card}f8`,
            color: C.text,
            fontSize: F.nota,
            boxShadow: `0 0 30px ${C.accent}22, 0 8px 24px #00000066`,
            animation: "bc-fade-in 0.3s ease-out",
          }}
        >
          <span>✨ Una nuova versione della biblioteca è pronta</span>
          <button
            onClick={() => mettiLaVersioneNuova(swReg.current?.waiting)}
            style={{
              padding: "6px 14px",
              borderRadius: R.tondo,
              border: `1px solid ${C.accent}`,
              color: C.accent,
              fontWeight: 600,
              fontSize: F.nota,
              whiteSpace: "nowrap",
            }}
          >
            Aggiorna
          </button>
        </div>
      )}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
