import ProfiliLettura from "./ProfiliLettura.jsx";
import { caricaProfilo, salvaProfilo, direzioneBordo, scorriSchermo } from "../lib/profiliLettura.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { C, FONT_TITLE, F, R, px } from "../data/constants.js";
import TastoBarra, { barBtn, useNomiNeiTasti, useDueRighe, BarraDelLibro, MusicaInBarra } from "./TastoBarra.jsx";
import { IconaCerca, IconaIndice, IconaSegnalibri, IconaEvidenzia, IconaBussola, IconaAscolta, IconaSchermo, IconaPagina } from "./IconeBarra.jsx";
import { getFile } from "../lib/bookStore.js";
import { fermoAl } from "../lib/puntoFermo.js";
import { getCfi, setCfi, getMarks, getHighlights, cambiaSegnalibri, cambiaEvidenziazioni, aggiungi, togli, aggiorna } from "../lib/annotations.js";
import { segnaPerKoreader } from "../lib/kosync.js";
import { setProgress, setStatus, getStatus, loadBooks } from "../lib/library.js";
// il tetto alle schede tenute da parte sta col resto della cache, o le
// due copie prenderebbero strade diverse
import { leggiSchede, scriviSchede, riponi, tocca, daTenere, MAX_SCHEDE } from "../lib/schedeCache.js";
import { schedaChiE, nuoveMenzioni } from "../lib/chiSono.js";
import { schedaRiassunto } from "../lib/trama.js";
import { sembraUnNome } from "../lib/nomi.js";
import { HL_COLORS } from "../lib/readerSettings.js";
import { lookup, lookupPhrase, wordCount, cleanWord } from "../lib/dictionary.js";
import { explain } from "../lib/glossary.js";
import { contextAround } from "../lib/oracle.js";
import { toPageRects, rectStyle, pageOf } from "../lib/pdfHighlights.js";
import { searchPdf, normalizeWithMap } from "../lib/pdfSearch.js";
import { TUTTA, getCrop, saveCrop, misuraLibro, vuoto } from "../lib/pdfCrop.js";
import { pushSample, medianMs, formatLeft, loadSamples, saveSamples } from "../lib/readingSpeed.js";
import BookCover from "./BookCover.jsx";
import DictionaryCard from "./DictionaryCard.jsx";
import HighlightList from "./HighlightList.jsx";
import SchedaOracolo, { attese } from "./SchedaOracolo.jsx";
import { apertaATuttoSchermo, serveTastoSchermo } from "../lib/schermoIntero.js";
import { creaVoce, testoDellaPagina } from "../lib/vocePdf.js";
import { leggiVelocita, scriviVelocita, prossimaVelocita } from "../lib/voce.js";
import { misuraApertura } from "../lib/tempi.js";

// stesse fasce del reader EPUB, misurate sullo schermo: cosi' anche il
// margine attorno alla pagina volta, non solo il foglio
const TAP_PREV = 0.28;
const TAP_NEXT = 0.72;
// stesso limite del reader EPUB per la scheda del significato
const PHRASE_WORDS = 300;
// Oltre questa lunghezza la selezione non e' piu' una frase ma un brano, e
// cercarci dentro un modo di dire non ha senso.
const NET_WORDS = 30;

const isTouch = () => navigator.maxTouchPoints > 0;

// Il riquadro segue la scritta che ci sta dentro: con `F.titoletto` a due
// volte la scala il glifo e' 38px in una scatola da 40, cioe' un tasto
// scritto male proprio nella barra dove si sta piu' a lungo. I margini
// della PAGINA (HEAD/FOOT) restano fermi e non si scalano mai: li' un
// pixel in piu' reimpagina ogni libro, ed e' da li' che erano cominciati
// i salti.
function Panel({ title, onClose, children }) {
  return (
    <div
      onClick={onClose}
      style={{ position: "absolute", inset: 0, zIndex: 30, background: "#08061188", display: "flex", alignItems: "flex-end" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxHeight: "72%",
          overflowY: "auto",
          background: C.surface,
          borderTop: `1px solid ${C.border}`,
          borderRadius: "18px 18px 0 0",
          padding: "16px 18px 24px",
          animation: "bc-fade-in 0.25s ease-out",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 style={{ fontFamily: FONT_TITLE, fontSize: F.titoletto, fontWeight: 600, color: C.text }}>{title}</h3>
          <button onClick={onClose} style={barBtn(false)}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Arrivando da un risultato di ricerca, la riga del livello testo che
// contiene il passaggio si accende un attimo: senza, si atterra sulla pagina
// giusta ma il punto tocca trovarlo a occhio. Confronto sul testo
// normalizzato come fa la ricerca, cosi' accenti e maiuscole non ingannano.
function accendiRisultato(flashRef, layer, pageNum) {
  const f = flashRef.current;
  if (!f || !layer) return;
  if (pageNum != null && f.page !== pageNum) return;
  flashRef.current = null;
  const cerca = normalizeWithMap(f.hit || "").text.trim().slice(0, 20);
  if (!cerca) return;
  for (const span of layer.querySelectorAll("span")) {
    if (normalizeWithMap(span.textContent || "").text.includes(cerca)) {
      span.style.background = `${C.accent}55`;
      span.style.borderRadius = "3px";
      setTimeout(() => { span.style.background = "transparent"; }, 2600);
      return;
    }
  }
}

export default function PdfReader({ book, startCfi, music, onMusicToggle, onMusicStop, onMusicVolume, onMusicNext, onMusicRoom, onMusicSottovoce, onAlive, onClose, notify, nextBook, onReadNext, indietro }) {
  const rootRef = useRef(null);
  const containerRef = useRef(null);
  const pageBoxRef = useRef(null);
  // La cornice della pagina INTERA, margini compresi, che scorre sotto la
  // finestra ritagliata. Testo ed evidenziazioni vivono qui dentro: cosi'
  // le frazioni salvate restano frazioni della pagina vera, e accendere o
  // spegnere il ritaglio non sposta niente di quel che avevi segnato.
  const pageFullRef = useRef(null);
  const canvasRef = useRef(null);
  const textRef = useRef(null);
  const pdfRef = useRef(null);
  const modRef = useRef(null);
  const renderTask = useRef(null);
  const renderToken = useRef(0);
  // l'apertura misurata (`lib/tempi.js`): finisce alla prima pagina disegnata
  const apertura = useRef(null);
  const textLayer = useRef(null);
  const flashRef = useRef(null);
  const textCache = useRef(new Map());
  const searchRun = useRef(0);
  const live = useRef({
    page: Math.max(1, parseInt(startCfi, 10) || parseInt(getCfi(book.id), 10) || 1),
    pages: 0,
  });

  const lato = Math.min(window.innerWidth, window.innerHeight);
  const arrivo = useRef(null);
  const gestoPdf = useRef(null);
  const ignoraClic = useRef(0);
  const [settings, setSettings] = useState(() => caricaProfilo("pdf", lato));
  const [status, setStatusUi] = useState("loading");
  const [chrome, setChrome] = useState(() => !isTouch());
  const [panel, setPanel] = useState(null);
  const [page, setPage] = useState(live.current.page);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [isFs, setIsFs] = useState(false);
  const nomiNeiTasti = useNomiNeiTasti();
  const dueRighe = useDueRighe();
  // quanto e' alta la barra in cima: chi si appoggia sotto di lei non puo'
  // piu' supporre un numero, con due righe dipende da cosa c'e' dentro
  const [altezzaBarra, setAltezzaBarra] = useState(0);
  const [endCard, setEndCard] = useState(null);
  const [marks, setMarks] = useState(() => getMarks(book.id));
  const [hls, setHls] = useState(() => getHighlights(book.id));
  const [outline, setOutline] = useState([]);
  const [sel, setSel] = useState(null);
  const [dict, setDict] = useState(null);
  const [chi, setChi] = useState(null);
  const [jump, setJump] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ busy: false, results: null, scanned: 0, full: false });
  const [crop, setCrop] = useState(() => getCrop(book.id));
  const [campioni, setCampioni] = useState(() => loadSamples("pdf"));
  const ultimoGiro = useRef(0);

  // il ritaglio in mano al disegno, che vive fuori da React
  const rotella = useRef(0);
  const cropRef = useRef(TUTTA);
  cropRef.current = settings.ritaglia !== false && crop ? crop : TUTTA;

  // il punto si salva solo se ti sei spostato (`puntoFermo.js`); un libro
  // mai aperto parte dalla prima pagina, e restarci non e' una mossa
  const fermo = useRef(null);
  if (!fermo.current) fermo.current = fermoAl(getCfi(book.id) || 1);
  const flush = useCallback(() => {
    const s = live.current;
    if (s.pages > 0 && fermo.current.mosso(s.page)) {
      fermo.current.salvato(s.page);
      setCfi(book.id, String(s.page));
      setProgress(book.id, s.page / s.pages);
      // per il Kindle la pagina e' la stessa (`kosync.js`)
      segnaPerKoreader(book.id, { progresso: s.page, percentuale: s.page / s.pages });
    }
  }, [book.id]);

  const handleClose = useCallback(() => {
    flush();
    if (live.current.pages > 0 && live.current.page / live.current.pages >= 0.97) {
      setStatus(book.id, "read");
    }
    onClose();
  }, [book.id, flush, onClose]);

  const goToPage = useCallback((n) => {
    const max = live.current.pages || 1;
    setPage(Math.min(max, Math.max(1, n)));
  }, []);

  // LEGGI AD ALTA VOCE (le decisioni in lib/vocePdf.js): la pagina a
  // schermo, a frasi, e la pagina si gira da sola come col dito
  const sintesi = typeof window !== "undefined" && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null;
  const [voce, setVoce] = useState(null);
  const [velocita, setVelocita] = useState(() => leggiVelocita());
  const velRef = useRef(velocita);
  velRef.current = velocita;
  const sottoRef = useRef(onMusicSottovoce);
  sottoRef.current = onMusicSottovoce;
  const linguaRef = useRef("");
  const voceRef = useRef(null);
  if (sintesi && !voceRef.current) {
    voceRef.current = creaVoce({
      sintesi,
      Frase: window.SpeechSynthesisUtterance,
      testo: async (n) => testoDellaPagina((await (await pdfRef.current.getPage(n)).getTextContent()).items),
      gira: goToPage,
      pagine: () => live.current.pages,
      // la lingua dichiarata dal PDF, e senza quella la lingua del tablet
      lingua: () => linguaRef.current || navigator.language || "",
      velocita: () => velRef.current,
      cambia: setVoce,
      avvisa: (m) => notify?.(m),
      sottovoce: (si) => sottoRef.current?.(si),
    });
  }
  useEffect(() => {
    voceRef.current?.vista(page);
  }, [page]);
  useEffect(() => () => voceRef.current?.chiudi(), []);
  function voceVelocita() {
    const n = prossimaVelocita(velocita);
    setVelocita(n);
    scriviVelocita(n);
    velRef.current = n;
    voceRef.current?.rifrasa();
  }

  const renderPage = useCallback(
    async (pageNum, zoomLevel) => {
      const pdf = pdfRef.current;
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!pdf || !canvas || !container) return;
      // Annullare non basta: finche' il disegno precedente non ha davvero
      // mollato la tela, pdf.js rifiuta il successivo. Il gettone scarta i
      // ridisegni scavalcati mentre si aspettava.
      const token = ++renderToken.current;
      try {
        const prev = renderTask.current;
        if (prev) {
          prev.cancel();
          await prev.promise.catch(() => {});
        }
        textLayer.current?.cancel?.();
        if (renderToken.current !== token) return;
        const p = await pdf.getPage(pageNum);
        if (renderToken.current !== token) return;
        // Il foglio si misura sul RITAGLIO, non sulla pagina: e' la parte
        // scritta a doversi prendere lo schermo. La stessa scala vale poi
        // per la cornice piena, o testo e disegno si sfaserebbero.
        const rit = cropRef.current;
        const base = p.getViewport({ scale: 1 });
        const largo = base.width * (rit.r - rit.l);
        const alto = base.height * (rit.b - rit.t);
        const cssWidth = Math.min(container.clientWidth - 8, (container.clientHeight - 8) * (largo / alto));
        const scale = (cssWidth / largo) * zoomLevel;
        const dpr = window.devicePixelRatio || 1;
        const pieno = p.getViewport({ scale: scale * dpr });
        // gli scostamenti spostano il disegno, non la misura del riquadro:
        // la tela grande quanto il ritaglio ritaglia da se'
        const viewport = p.getViewport({
          scale: scale * dpr,
          offsetX: -rit.l * pieno.width,
          offsetY: -rit.t * pieno.height,
        });
        canvas.width = Math.ceil(pieno.width * (rit.r - rit.l));
        canvas.height = Math.ceil(pieno.height * (rit.b - rit.t));
        const cssW = Math.ceil(canvas.width / dpr);
        const cssH = Math.ceil(canvas.height / dpr);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        if (pageBoxRef.current) {
          pageBoxRef.current.style.width = `${cssW}px`;
          pageBoxRef.current.style.height = `${cssH}px`;
        }
        if (pageFullRef.current) {
          const pw = pieno.width / dpr;
          const ph = pieno.height / dpr;
          pageFullRef.current.style.width = `${pw}px`;
          pageFullRef.current.style.height = `${ph}px`;
          pageFullRef.current.style.left = `${-rit.l * pw}px`;
          pageFullRef.current.style.top = `${-rit.t * ph}px`;
        }
        if (arrivo.current?.pagina === pageNum && containerRef.current) {
          const box = containerRef.current;
          box.scrollTop = arrivo.current.dir > 0 ? 0 : box.scrollHeight;
          arrivo.current = null;
        }
        const task = p.render({ canvas, canvasContext: canvas.getContext("2d"), viewport });
        renderTask.current = task;
        await task.promise;
        if (renderToken.current === token) apertura.current?.fine();

        const layer = textRef.current;
        const mod = modRef.current;
        if (layer && mod && renderToken.current === token) {
          layer.replaceChildren();
          layer.style.setProperty("--total-scale-factor", String(scale));
          const tl = mod.makeTextLayer({
            textContentSource: p.streamTextContent(),
            container: layer,
            viewport: p.getViewport({ scale }),
          });
          textLayer.current = tl;
          await tl.render();
          if (renderToken.current === token) accendiRisultato(flashRef, layer, pageNum);
        }
      } catch (e) {
        if (e?.name !== "RenderingCancelledException" && e?.message !== "TextLayer task cancelled.") throw e;
      }
    },
    []
  );

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const misura = (apertura.current = misuraApertura("pdf", book.id));
        misura.tappa("codice");
        const blob = await getFile(book.id);
        if (!blob) throw new Error("file mancante");
        misura.tappa("byte", { kb: Math.round((blob.size || 0) / 1024) });
        const mod = await import("../lib/pdfThumb.js");
        modRef.current = mod;
        const pdf = await mod.loadPdf(await blob.arrayBuffer());
        if (dead) {
          mod.chiudiPdf(pdf);
          return;
        }
        pdfRef.current = pdf;
        misura.tappa("libro");
        pdf.getMetadata().then((m) => {
          linguaRef.current = String(m?.info?.Language || "");
        }).catch(() => {});
        live.current.pages = pdf.numPages;
        live.current.page = Math.min(live.current.page, pdf.numPages);
        setPages(pdf.numPages);
        setPage(live.current.page);
        setStatusUi("ready");

        // i margini si misurano una volta sola per libro: dalla seconda
        // apertura il ritaglio e' gia' li' e il foglio nasce gia' giusto
        if (!getCrop(book.id)) {
          misuraLibro(pdf).then((c) => {
            if (dead) return;
            saveCrop(book.id, c);
            setCrop(c);
          }).catch(() => { /* niente misura: si legge la pagina intera */ });
        }

        // l'indice del PDF, se c'e': i titoli puntano a riferimenti interni
        // che vanno risolti in numeri di pagina uno per uno
        pdf.getOutline().then(async (items) => {
          if (dead || !items?.length) return;
          const flat = [];
          const walk = (list, depth) => {
            for (const it of list || []) {
              flat.push({ title: (it.title || "").trim(), dest: it.dest, depth });
              if (it.items?.length && flat.length < 200) walk(it.items, depth + 1);
            }
          };
          walk(items, 0);
          const out = [];
          for (const it of flat.slice(0, 200)) {
            try {
              const dest = typeof it.dest === "string" ? await pdf.getDestination(it.dest) : it.dest;
              const idx = dest?.[0] ? await pdf.getPageIndex(dest[0]) : null;
              if (idx != null) out.push({ ...it, page: idx + 1 });
            } catch { /* voce rotta: si salta */ }
          }
          if (!dead) setOutline(out);
        }).catch(() => { /* niente indice */ });
      } catch {
        if (!dead) setStatusUi("error");
      }
    })();

    const onVis = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("beforeunload", flush);
    return () => {
      dead = true;
      searchRun.current++;
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("beforeunload", flush);
      renderTask.current?.cancel();
      flush();
      modRef.current?.chiudiPdf(pdfRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status !== "ready") return;
    live.current.page = page;
    setSel(null);
    renderPage(page, zoom);
    flush();
    if (pages > 0 && page === pages) {
      setStatus(book.id, "read");
      setEndCard((v) => (v === null ? "shown" : v));
    }
  }, [status, page, zoom, pages, book.id, renderPage, flush]);

  useEffect(() => {
    if (status !== "ready") return;
    renderPage(live.current.page, zoom);
  }, [status, crop, settings.ritaglia]); // eslint-disable-line react-hooks/exhaustive-deps

  // Il passo di lettura, misurato sul tempo fra una pagina e l'altra. Sta
  // in un cassetto suo e non in quello dei libri sfogliati: una pagina A4
  // non e' una schermata di EPUB, e mescolarle sballerebbe tutt'e due le
  // stime.
  useEffect(() => {
    if (status !== "ready") return;
    const ora = Date.now();
    const prima = ultimoGiro.current;
    ultimoGiro.current = ora;
    if (!prima) return;
    // una voltata e' la prova che qualcuno sta leggendo: e' da qui che lo
    // schermo si guadagna un altro quarto d'ora di veglia
    onAlive?.();
    const next = pushSample(campioni, ora - prima);
    if (next === campioni) return;
    setCampioni(next);
    saveSamples(next, "pdf");
  }, [page, status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status !== "ready") return;
    const onResize = () => renderPage(live.current.page, zoom);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [status, zoom, renderPage]);

  // SCHERMO INTERO, come nell'EPUB — e nel PDF vale di piu': un foglio ha
  // margini fissi che non si possono reimpaginare, quindi l'unico modo di
  // far crescere il testo e' dargli piu' vetro, e la barra del browser su un
  // tablet se ne mangia una fetta buona. Misurato su un tablet in verticale:
  // il foglio passa da 628×864 a 715×985, cioe' un terzo di area in piu'.
  //
  // QUI SI ASCOLTA SOLO PER L'ETICHETTA DEL TASTO, e il ridisegno non c'entra
  // — che e' il contrario di quel che sembra, visto che la pagina e' un
  // canvas misurato sulla scatola che lo contiene. Il motivo e' che il root
  // del reader e' gia' `position: fixed; inset: 0`: lo schermo intero non
  // puo' cambiargli la scatola, cambia la FINESTRA (sparisce la barra del
  // browser), e quello fa scattare il `resize` qui sopra, che ridisegna.
  // Provato: aggiunto un secondo ridisegno su `fullscreenchange`, le misure
  // sono identiche con e senza. Era codice che non serviva a nessuno.
  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      rootRef.current?.requestFullscreen?.().catch(() => notify("Schermo intero non disponibile qui"));
    }
  }

  useEffect(() => {
    if (status !== "ready") return;
    const id = requestAnimationFrame(() => renderPage(live.current.page, zoom));
    return () => cancelAnimationFrame(id);
  }, [status, zoom, renderPage]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" && e.target?.closest?.("select, input, textarea")) return;
      if (e.key === "Escape") (panel ? setPanel(null) : handleClose());
      if (e.key === "ArrowRight") goToPage(live.current.page + 1);
      if (e.key === "ArrowLeft") goToPage(live.current.page - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, handleClose, goToPage]);

  // Il tasto indietro del dispositivo, girato da App: stessa fila
  // dell'Escape — il menu della selezione, poi il pannello, e per ultimo
  // il libro, chiuso dalla porta di sempre perche' e' li' che il numero di
  // pagina si salva. `true` dice «l'ho chiuso io e il libro resta aperto»,
  // ed e' quello che la' fuori fa rimettere la guardia nella storia.
  useEffect(() => {
    if (!indietro) return;
    indietro.current = () => {
      if (sel) { setSel(null); return true; }
      if (panel) { setPanel(null); return true; }
      handleClose();
      return false;
    };
    return () => { indietro.current = null; };
  }, [indietro, panel, sel, handleClose]);

  // chiuso il pannello, sfogliare il resto del tomo non serve piu' a nessuno
  useEffect(() => {
    if (panel !== "search") searchRun.current++;
  }, [panel]);

  function updateSettings(patch) {
    const next = { ...settings, ...patch };
    setSettings(next);
    salvaProfilo("pdf", next);
  }

  // i rettangoli vanno presi adesso: al primo tocco sul menu la selezione
  // non c'e' piu' e con lei sparirebbe la posizione del passaggio
  function readSelection() {
    const s = window.getSelection();
    const text = (s?.toString() || "").trim();
    // le frazioni si prendono sulla pagina INTERA, mai sulla finestra
    // ritagliata: quel che si salva deve valere anche a ritaglio spento
    if (!text || !s.rangeCount || !pageFullRef.current) return setSel(null);
    const rects = toPageRects(s.getRangeAt(0).getClientRects(), pageFullRef.current.getBoundingClientRect());
    setSel({ text, rects, context: contextAround(s) });
  }

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setSel(null);
  }

  function applyHighlight(color) {
    if (!sel?.rects.length) return;
    const h = {
      id: crypto.randomUUID(),
      cfi: String(live.current.page),
      text: sel.text.slice(0, 400),
      color,
      rects: sel.rects,
      createdAt: Date.now(),
    };
    setHls(cambiaEvidenziazioni(book.id, aggiungi(h)));
    clearSelection();
  }

  function saveHls(next) {
    setHls(cambiaEvidenziazioni(book.id, aggiorna(next)));
  }

  async function runSearch() {
    const q = query.trim();
    if (!q || !pdfRef.current) return;
    const run = ++searchRun.current;
    setSearch({ busy: true, results: [], scanned: 0, full: false });
    const out = await searchPdf(pdfRef.current, q, {
      cache: textCache.current,
      from: live.current.page,
      alive: () => searchRun.current === run,
      // ridisegnare a ogni pagina di un tomo lungo costa piu' della ricerca:
      // si aggiorna quando c'e' qualcosa di nuovo da mostrare
      onPage: (scanned, results) => {
        if (searchRun.current !== run) return;
        setSearch((s) =>
          results.length > (s.results?.length || 0) || scanned % 24 === 0
            ? { busy: true, results: [...results], scanned, full: false }
            : s
        );
      },
    });
    if (searchRun.current === run) {
      setSearch({ busy: false, results: out.results, scanned: out.scanned, full: out.full });
    }
  }

  // Le schede dell'Oracolo, identiche a quelle del reader EPUB: la macchina
  // sotto sa gia' leggere i PDF (il segno e' il numero di pagina), mancava
  // solo il tasto. La frontiera vale anche qui, saga compresa.
  const chiRun = useRef(0);
  const chiCache = useRef(new Map());
  // come nel reader EPUB: la cache sopravvive al libro chiuso, o la regola
  // «si rifà solo se è successo qualcosa di nuovo» non avrebbe mai una
  // scheda vecchia con cui confrontarsi
  useEffect(() => {
    let vivo = true;
    leggiSchede(book.id).then((voci) => {
      if (!vivo) return;
      for (const v of voci) if (!chiCache.current.has(v.chiave)) chiCache.current.set(v.chiave, v);
    });
    return () => {
      vivo = false;
    };
  }, [book.id]);

  const posa = (chiave, voce) => {
    if (!daTenere(chiave)) return;
    leggiSchede(book.id)
      .then((voci) => scriviSchede(book.id, riponi(voci, { chiave, ...voce }), getStatus))
      .catch(() => {});
  };

  const doveSono = () => ({
    book,
    libri: loadBooks(),
    statusOf: getStatus,
    // nel PDF il segno e' un numero di pagina, e quello vivo e' piu' avanti
    // di quello salvato: fra un flush e l'altro passano pagine gia' lette
    cfiOf: (id) => (id === book.id ? String(live.current.page) : getCfi(id)),
  });

  async function scheda(chiave, avvia, riusa, tocco) {
    setSel(null);
    setPanel("chi");
    const gia = chiCache.current.get(chiave);
    if (gia && (!riusa || (await riusa(gia)))) {
      if (daTenere(chiave)) {
        leggiSchede(book.id).then((v) => scriviSchede(book.id, tocca(v, chiave))).catch(() => {});
      }
      return setChi(gia.dato);
    }
    const mio = ++chiRun.current;
    const vivo = () => chiRun.current === mio;
    const finito = await avvia({ ...doveSono(), vivo, passo: (s) => vivo() && setChi(s) });
    if (!vivo() || !finito) return;
    if (finito.answer && !finito.diretta) {
      const voce = { dato: finito, segno: String(live.current.page), tocco };
      chiCache.current.set(chiave, voce);
      if (chiCache.current.size > MAX_SCHEDE) {
        chiCache.current.delete(chiCache.current.keys().next().value);
      }
      posa(chiave, voce);
    }
    setChi(finito);
  }

  // come nel reader EPUB: la scheda si rifà solo se da allora il
  // personaggio è tornato in scena — qui il segno è il numero di pagina
  // come nell'EPUB: si conta dalla menzione TOCCATA — qui, dalla pagina su
  // cui l'avevi toccata — e non da dove eri
  const chiE = (nome, tocco) =>
    scheda(
      `chi:${nome}`,
      (ctx) => schedaChiE({ nome, ...ctx }),
      async (gia) => {
        setChi({ ...gia.dato, fase: "cerco" });
        return !(await nuoveMenzioni(
          book,
          [nome, ...(gia.dato.alias || [])],
          gia.tocco || gia.segno,
          String(live.current.page)
        ));
      },
      tocco
    );
  // il riassunto si rifà ogni volta: il senso è «fin dove sono ADESSO», e
  // una risposta in cache racconterebbe dov'eri la volta scorsa
  const dovEravamo = () => {
    chiCache.current.delete("trama");
    return scheda("trama", schedaRiassunto);
  };

  // come nel reader EPUB: prima il glossario di casa, che risponde anche
  // offline, poi il vocabolario in rete che completa la scheda. Un PDF non
  // dichiara la lingua come un ePub: si cerca in inglese, che e' la lingua
  // dei libri per cui questa scheda serve.
  async function defineSelection() {
    const raw = sel?.text || "";
    const context = sel?.context || "";
    // il PDF mostra una pagina per volta: e' quella il punto dove torna il quaderno
    const dove = String(page);
    const word = cleanWord(raw);
    if (!word) return;
    setSel(null);
    const frase = wordCount(raw) > 1;
    setDict({ word, raw, context, dove, loading: true });
    setPanel("dict");
    const mio = raw;
    const local = await explain(raw, book);
    setDict((d) => (d && d.raw === mio ? { ...d, ...local } : d));
    if (wordCount(raw) > NET_WORDS) {
      setDict((d) => (d && d.raw === mio ? { ...d, loading: false, frase } : d));
      return;
    }
    // prima il disco, poi la rete: come nel reader EPUB
    const onParziale = (p) =>
      setDict((d) => (d && d.raw === mio ? { ...d, ...p, loading: false, frase, lang: "en" } : d));
    const res = await (frase ? lookupPhrase(raw, "en", { onParziale }) : lookup(word, "en", { onParziale })).catch(
      () => ({ entries: [], offline: true })
    );
    setDict((d) =>
      d && d.raw === mio
        ? {
            ...d,
            word: res.word || word,
            loading: false,
            cercando: false,
            frase,
            lang: "en",
            entries: res.entries,
            translation: res.translation,
            italiano: res.italiano,
            dalDisco: res.dalDisco,
            lemma: res.lemma,
            forma: res.forma,
            offline: res.offline,
            machine: res.machine,
            idiom: res.idiom,
          }
        : d
    );
  }

  function addMark() {
    const m = {
      id: crypto.randomUUID(),
      cfi: String(live.current.page),
      label: `pag. ${live.current.page}`,
      createdAt: Date.now(),
    };
    setMarks(cambiaSegnalibri(book.id, aggiungi(m)));
    notify("Segnalibro riposto tra le pagine 📑");
  }

  function removeMark(m) {
    setMarks(cambiaSegnalibri(book.id, togli(m)));
  }

  // il margine attorno al foglio non e' terra di nessuno: vale come il bordo
  // della pagina. Qui arrivano solo i tocchi sullo sfondo — barre, pannelli e
  // menu sono altri elementi, o ogni loro bottone avrebbe voltato pagina.
  function fineGestoPdf(e) {
    const g = gestoPdf.current;
    gestoPdf.current = null;
    if (!g || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - g.x;
    const dy = e.changedTouches[0].clientY - g.y;
    if (Math.hypot(dx, dy) < 12 && Date.now() - g.t < 500) return;
    ignoraClic.current = Date.now() + 400;
    if (zoom !== 1 || panel || sel || status !== "ready" || Date.now() - g.t >= 500 || window.getSelection()?.toString().trim()) return;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) goToPage(live.current.page + (dx < 0 ? 1 : -1));
  }

  function bordoPdf(x) {
    if (panel || sel || status !== "ready" || window.getSelection()?.toString().trim()) return false;
    const dir = direzioneBordo(x, window.innerWidth, { verticale: zoom > 1 });
    if (!dir) return false;
    if (zoom > 1 && scorriSchermo(containerRef.current, dir)) return true;
    const pagina = live.current.page + dir;
    if (pagina >= 1 && pagina <= pages) {
      arrivo.current = { pagina, dir };
      goToPage(pagina);
    }
    return true;
  }

  function tapAside(e) {
    if (e.target !== rootRef.current || bordoPdf(e.clientX)) return;
    if (zoom === 1) {
      const rel = e.clientX / (window.innerWidth || 1);
      if (rel < TAP_PREV) return goToPage(live.current.page - 1);
      if (rel > TAP_NEXT) return goToPage(live.current.page + 1);
    }
    setChrome((v) => !v);
  }

  const pct = pages > 0 ? Math.round((page / pages) * 100) : 0;
  const pagineLeft = pages > 0 ? Math.max(0, pages - page) : 0;
  const passo = medianMs(campioni);
  const tempoLeft = passo && pagineLeft > 0 ? formatLeft(pagineLeft * passo) : null;
  const quantoManca = !pages
    ? null
    : pagineLeft === 0
      ? "ultima pagina"
      : [
          `${pagineLeft} ${pagineLeft === 1 ? "pagina" : "pagine"}`,
          tempoLeft ? `${tempoLeft.startsWith("meno") ? "" : "~"}${tempoLeft} alla fine` : null,
        ]
          .filter(Boolean)
          .join(" · ");
  const edge = "clamp(3px, 0.9vw, 10px)";
  const pageHls = hls.filter((h) => pageOf(h) === page && h.rects?.length);

  return (
    <div
      ref={rootRef}
      onClick={tapAside}
      onWheel={(e) => {
        // col mouse la pagina si volta con la rotellina: non litiga con la
        // selezione del testo, che e' esattamente quel che facevano i
        // bottoni invisibili di prima. A zoom aperto no: li' la rotellina
        // serve a scorrere il foglio ingrandito.
        if (isTouch() || zoom !== 1 || status !== "ready") return;
        if (Math.abs(e.deltaY) < 4) return;
        const ora = Date.now();
        if (ora - rotella.current < 220) return;
        rotella.current = ora;
        goToPage(live.current.page + (e.deltaY > 0 ? 1 : -1));
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 45,
        background: "#1b1826",
        animation: "bc-fade-in 0.45s ease-out",
        overflow: "hidden",
      }}
    >
      <div
        ref={containerRef}
        onPointerUp={readSelection}
        onTouchStart={e => {
          const t = e.touches[0];
          gestoPdf.current = e.touches.length === 1 ? { x:t.clientX, y:t.clientY, t:Date.now() } : null;
        }}
        onTouchCancel={() => { gestoPdf.current = null; }}
        onTouchEnd={fineGestoPdf}
        onClick={(e) => {
          if (Date.now() < ignoraClic.current) return;
          if (window.getSelection()?.toString().trim()) return;
          if (bordoPdf(e.clientX)) return;
          if (isTouch() && zoom === 1) {
            const rel = e.clientX / (window.innerWidth || 1);
            if (rel < TAP_PREV) return goToPage(live.current.page - 1);
            if (rel > TAP_NEXT) return goToPage(live.current.page + 1);
          }
          setChrome((v) => !v);
        }}
        style={{
          position: "absolute",
          left: edge,
          right: edge,
          // il foglio non cambia mai misura: le barre compaiono sopra la
          // fascia sempre lasciata libera a testa e piede, cosi' la pagina
          // non viene ridisegnata e non balla sotto le dita
          top: 59,
          bottom: "calc(69px + env(safe-area-inset-bottom))",
          overflow: "auto",
          touchAction: zoom === 1 ? "pan-y pinch-zoom" : "auto",
          display: "flex",
          alignItems: zoom > 1 ? "flex-start" : "center",
          justifyContent: zoom > 1 ? "flex-start" : "center",
        }}
      >
        <div
          ref={pageBoxRef}
          style={{ position: "relative", flexShrink: 0, overflow: "hidden", boxShadow: "0 4px 30px #00000088" }}
        >
          <canvas ref={canvasRef} style={{ display: "block" }} />
          {/* la pagina intera, margini compresi: sporge dalla finestra e
              viene tagliata da lei. Dentro ci stanno testo ed evidenziazioni,
              che cosi' continuano a misurarsi sulla pagina vera */}
          <div ref={pageFullRef} style={{ position: "absolute", left: 0, top: 0 }}>
            {/* sotto il livello testo: sopra, ruberebbe la selezione proprio
                dove si e' gia' evidenziato */}
            <div style={{ position: "absolute", inset: 0, zIndex: 1, pointerEvents: "none" }}>
              {pageHls.map((h) =>
                h.rects.map((r, i) => (
                  <div
                    key={`${h.id}-${i}`}
                    style={{
                      position: "absolute",
                      ...rectStyle(r),
                      background: h.color,
                      opacity: 0.36,
                      mixBlendMode: "multiply",
                      borderRadius: R.minimo,
                    }}
                  />
                ))
              )}
            </div>
            <div ref={textRef} className="textLayer" />
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 5,
          background: "#ff9a3c",
          mixBlendMode: "multiply",
          opacity: settings.warmth,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 5,
          background: "#000",
          opacity: 1 - settings.brightness,
        }}
      />

      {status === "loading" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            background: "#1b1826",
            color: C.muted,
          }}
        >
          <span style={{ fontSize: 40, animation: "bc-flicker 3s ease-in-out infinite" }}>🕯️</span>
          <span style={{ fontFamily: FONT_TITLE, fontSize: F.rilievo }}>Apro il tomo…</span>
        </div>
      )}

      {status === "error" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            background: "#1b1826",
            color: C.text,
            textAlign: "center",
            padding: 24,
          }}
        >
          <span style={{ fontSize: 40 }}>📕</span>
          <span>
            Questo tomo non si lascia aprire… il file potrebbe essere danneggiato, oppure è nel
            cloud e ora sei offline.
          </span>
          <button
            onClick={handleClose}
            style={{ padding: "10px 22px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, color: C.muted }}
          >
            Torna alla Libreria
          </button>
        </div>
      )}

      {/* Come nel reader EPUB: col mouse niente bottoni invisibili sulle
          fasce laterali. Stavano sopra il livello del testo e li' dentro non
          si poteva selezionare niente — cliccare voltava e basta. Restano la
          rotellina, le frecce e il margine attorno al foglio. */}

      {sel && (
        <div
          style={{
            position: "absolute",
            // in cima come nell'EPUB, e per la stessa ragione: la scheda di
            // dizionario che Android apre sulla selezione sta appoggiata al
            // bordo di sotto e si mangiava questo menu per intero
            top: chrome ? altezzaBarra + px(12) : px(24),
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 35,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            borderRadius: R.medio,
            background: `${C.card}f8`,
            border: `1px solid ${C.border}`,
            boxShadow: "0 8px 30px #00000088",
            animation: "bc-fade-in 0.2s ease-out",
          }}
        >
          {sel.rects.length > 0 &&
            HL_COLORS.map((c) => (
              <button
                key={c.id}
                onClick={() => applyHighlight(c.value)}
                aria-label={`Evidenzia in ${c.label}`}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: c.value,
                  border: `2px solid ${C.bg}`,
                  boxShadow: `0 0 8px ${c.value}88`,
                }}
              />
            ))}
          {settings.dizionario !== false && wordCount(sel.text) <= PHRASE_WORDS && (
            <button
              onClick={defineSelection}
              style={{
                marginLeft: 4,
                padding: "6px 12px",
                borderRadius: R.tondo,
                border: `1px solid ${C.arcane}88`,
                color: C.arcane,
                fontSize: F.nota,
                whiteSpace: "nowrap",
              }}
            >
              {wordCount(sel.text) > 1 ? "🔎 Significato" : "📖 Definisci"}
            </button>
          )}
          {sembraUnNome(sel.text) && (
            <button
              onClick={() => chiE(sel.text.trim(), String(live.current.page))}
              style={{
                padding: "6px 12px",
                borderRadius: R.tondo,
                border: `1px solid ${C.accent}88`,
                color: C.accent,
                fontSize: F.nota,
                whiteSpace: "nowrap",
              }}
            >
              🕮 Chi è
            </button>
          )}
          <button onClick={clearSelection} style={{ fontSize: F.nota, color: C.muted, marginLeft: 4 }}>
            Annulla
          </button>
        </div>
      )}

      {/* I COMANDI DELLA VOCE restano a schermo anche a barre nascoste, come
          nell'ePub: chi ascolta posa il tablet */}
      {voce && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: chrome ? px(84) : px(16),
            transform: "translateX(-50%)",
            zIndex: 26,
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: 4,
            borderRadius: R.tondo,
            background: `${C.card}f2`,
            border: `1px solid ${C.border}`,
            boxShadow: "0 6px 24px #00000066",
            animation: "bc-fade-in 0.2s ease-out",
          }}
        >
          <button
            onClick={() => (voce === "legge" ? voceRef.current.pausa() : voceRef.current.comincia(live.current.page))}
            aria-label={voce === "legge" ? "Pausa" : "Riprendi a leggere"}
            style={{ minWidth: 44, height: 44, borderRadius: R.tondo, color: C.accent, fontSize: F.rilievo }}
          >
            {voce === "legge" ? "⏸" : "▶"}
          </button>
          <button
            onClick={voceVelocita}
            aria-label={`Velocità ${velocita}×, tocca per cambiarla`}
            style={{ minWidth: 52, height: 44, borderRadius: R.tondo, color: C.text, fontSize: F.nota }}
          >
            {String(velocita).replace(".", ",")}×
          </button>
          <button
            onClick={() => voceRef.current.taci()}
            aria-label="Smetti di leggere"
            style={{ minWidth: 44, height: 44, borderRadius: R.tondo, color: C.muted, fontSize: F.rilievo }}
          >
            ■
          </button>
        </div>
      )}

      {chrome && (
        <>
          <BarraDelLibro
            titolo={book.title}
            onClose={handleClose}
            conNome={nomiNeiTasti}
            dueRighe={dueRighe}
            onAltezza={setAltezzaBarra}
            musica={<MusicaInBarra music={music} onMusicToggle={onMusicToggle} onMusicNext={onMusicNext} onMusicVolume={onMusicVolume} onMusicStop={onMusicStop} onMusicRoom={onMusicRoom} onClose={handleClose} />}
            tasti={
              <>
                {outline.length > 0 && (
                  <TastoBarra
                    onClick={() => setPanel(panel === "toc" ? null : "toc")}
                    attivo={panel === "toc"}
                    conNome={nomiNeiTasti}
                    nome="Indice"
                    glifo={<IconaIndice />}
                  />
                )}
                <TastoBarra
                  onClick={() => setPanel(panel === "search" ? null : "search")}
                  attivo={panel === "search"}
                  conNome={nomiNeiTasti}
                  nome="Cerca"
                  glifo={<IconaCerca />}
                />
                <TastoBarra
                  onClick={() => setPanel(panel === "marks" ? null : "marks")}
                  attivo={panel === "marks"}
                  conNome={nomiNeiTasti}
                  nome="Segnalibri"
                  glifo={<IconaSegnalibri />}
                />
                <TastoBarra
                  onClick={() => setPanel(panel === "hl" ? null : "hl")}
                  attivo={panel === "hl"}
                  conNome={nomiNeiTasti}
                  nome="Evidenziazioni"
                  glifo={<IconaEvidenzia />}
                />
                <TastoBarra onClick={dovEravamo} conNome={nomiNeiTasti} nome="Dove eravamo" glifo={<IconaBussola />} />
                {sintesi && status === "ready" && (
                  <TastoBarra
                    onClick={() => (voce ? voceRef.current.taci() : voceRef.current.comincia(live.current.page))}
                    attivo={!!voce}
                    conNome={nomiNeiTasti}
                    nome={voce ? "Smetti" : "Ascolta"}
                    glifo={<IconaAscolta />}
                  />
                )}
                <button
                  onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
                  style={barBtn(false)}
                  aria-label="Riduci zoom"
                >
                  −
                </button>
                <button
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                  style={barBtn(false)}
                  aria-label="Aumenta zoom"
                >
                  ＋
                </button>
                {/* dietro a `fullscreenEnabled` come nell'EPUB: dove il browser
                    non lo permette (un iframe senza permesso, certi iOS) un tasto
                    che non fa niente e' peggio di un tasto che non c'e' */}
                {serveTastoSchermo({ abilitato: document.fullscreenEnabled, giaTuttoSchermo: apertaATuttoSchermo() }) && (
                  <TastoBarra
                    onClick={toggleFullscreen}
                    attivo={isFs}
                    conNome={nomiNeiTasti}
                    nome={isFs ? "Esci" : "Schermo"}
                    glifo={<IconaSchermo esci={isFs} />}
                  />
                )}
              </>
            }
            // «Pagina» apre la luce, il filtro caldo E il ritaglio dei margini:
            // lo stesso nome e la stessa icona del fumetto (la luna e' del
            // timer della musica)
            coda={
              <TastoBarra
                onClick={() => setPanel(panel === "night" ? null : "night")}
                attivo={panel === "night"}
                conNome={nomiNeiTasti}
                nome="Pagina"
                glifo={<IconaPagina misura={F.rilievo} />}
              />
            }
          />

          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 25,
              padding: "10px 16px calc(10px + env(safe-area-inset-bottom))",
              background: `${C.surface}f2`,
              backdropFilter: "blur(8px)",
              borderTop: `1px solid ${C.border}`,
              animation: "bc-fade-in 0.2s ease-out",
            }}
          >
            <input
              type="range"
              min={1}
              max={Math.max(1, pages)}
              value={page}
              onChange={(e) => setPage(parseInt(e.target.value, 10))}
              style={{ width: "100%", accentColor: C.accent }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: F.minuscolo, color: C.muted, marginTop: 2 }}>
              <span>{pct}%</span>
              {quantoManca && (
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "0 10px" }}>
                  {quantoManca}
                </span>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = parseInt(jump, 10);
                  if (Number.isFinite(n)) goToPage(n);
                  setJump("");
                }}
                style={{ display: "flex", alignItems: "center", gap: 6 }}
              >
                <input
                  value={jump}
                  onChange={(e) => setJump(e.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  placeholder={String(page)}
                  aria-label="Vai a pagina"
                  style={{
                    width: 58,
                    padding: "3px 7px",
                    borderRadius: R.piccolo,
                    border: `1px solid ${C.border}`,
                    background: C.card,
                    color: C.text,
                    fontSize: F.minuscolo,
                    textAlign: "right",
                    outline: "none",
                  }}
                />
                <span>/ {pages || "…"}</span>
              </form>
            </div>
          </div>
        </>
      )}

      {chrome && panel === "night" && (
        <div
          style={{
            position: "absolute",
            right: 10,
            top: 62,
            maxHeight: "calc(100dvh - 86px)", overflowY: "auto", boxSizing: "border-box",
            zIndex: 30,
            width: 260,
            padding: 16,
            borderRadius: R.medio,
            border: `1px solid ${C.border}`,
            background: `${C.surface}fa`,
            boxShadow: "0 10px 40px #00000088",
            animation: "bc-fade-in 0.2s ease-out",
          }}
        >
          <ProfiliLettura id="pdf" />
          <div style={{ fontSize: F.nota, color: C.muted, marginBottom: 4 }}>Filtro notte caldo</div>
          <input
            type="range"
            min={0}
            max={0.45}
            step={0.05}
            value={settings.warmth}
            onChange={(e) => updateSettings({ warmth: parseFloat(e.target.value) })}
            style={{ width: "100%", accentColor: C.accent, marginBottom: 12 }}
          />
          <div style={{ fontSize: F.nota, color: C.muted, marginBottom: 4 }}>Luminosità</div>
          <input
            type="range"
            min={0.4}
            max={1}
            step={0.05}
            value={settings.brightness}
            onChange={(e) => updateSettings({ brightness: parseFloat(e.target.value) })}
            style={{ width: "100%", accentColor: C.accent }}
          />

          <div style={{ height: 1, background: C.border, margin: "14px 0 12px" }} />
          <button
            onClick={() => updateSettings({ ritaglia: settings.ritaglia === false })}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 10px",
              borderRadius: R.piccolo,
              border: `1px solid ${settings.ritaglia !== false ? C.accent : C.border}`,
              color: settings.ritaglia !== false ? C.accent : C.muted,
              fontSize: F.nota,
              textAlign: "left",
            }}
          >
            <span style={{ fontSize: F.corpo }}>{settings.ritaglia !== false ? "☑" : "☐"}</span>
            <span style={{ flex: 1 }}>Togli i margini bianchi</span>
          </button>
          <div style={{ fontSize: F.minuscolo, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>
            {crop === null
              ? "Sto misurando i margini di questo tomo…"
              : vuoto(crop)
                ? "Questo tomo non ha margini da togliere."
                : `Qui se ne va ${Math.round((1 - (crop.r - crop.l) * (crop.b - crop.t)) * 100)}% di carta bianca.`}
          </div>

          {/* la stessa levetta del reader EPUB: e' una preferenza sola,
              condivisa in `bc_reader`, e da qui si legge e si cambia */}
          <button
            onClick={() => updateSettings({ dizionario: settings.dizionario === false })}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 10,
              padding: "8px 10px",
              borderRadius: R.piccolo,
              border: `1px solid ${settings.dizionario !== false ? C.arcane : C.border}`,
              color: settings.dizionario !== false ? C.arcane : C.muted,
              fontSize: F.nota,
              textAlign: "left",
            }}
          >
            <span style={{ fontSize: F.corpo }}>{settings.dizionario !== false ? "☑" : "☐"}</span>
            <span style={{ flex: 1 }}>Dizionario dell'app</span>
          </button>
          <div style={{ fontSize: F.minuscolo, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>
            {settings.dizionario !== false
              ? "Sulla parola selezionata compare «Definisci»."
              : "Resta solo il dizionario del tablet, quello che Android apre da sé."}
          </div>
        </div>
      )}

      {panel === "marks" && (
        <Panel title="Segnalibri" onClose={() => setPanel(null)}>
          <button
            onClick={addMark}
            style={{
              width: "100%",
              padding: "11px 0",
              borderRadius: R.piccolo,
              marginBottom: 14,
              background: `linear-gradient(180deg, ${C.accent}, ${C.accentDeep})`,
              color: C.onAccent,
              fontWeight: 600,
              fontSize: F.corpo,
            }}
          >
            📑 Salva qui
          </button>
          {marks.length === 0 ? (
            <p style={{ color: C.muted }}>Nessun segnalibro ancora.</p>
          ) : (
            // L'ultimo messo in cima, come nell'EPUB: erano ordinati per
            // numero di pagina, che è un ordine sensato ma non è quello
            // che serve quando apri il pannello — lì stai cercando quasi
            // sempre l'ultimo che hai riposto. La pagina resta scritta su
            // ogni riga, quindi non si perde niente.
            [...marks]
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
              .map((m) => (
                <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, borderBottom: `1px solid ${C.border}44` }}>
                  <button
                    onClick={() => {
                      goToPage(parseInt(m.cfi, 10) || 1);
                      setPanel(null);
                    }}
                    style={{ flex: 1, textAlign: "left", padding: "11px 6px", fontSize: F.corpo, color: C.text }}
                  >
                    {m.label}
                    <span style={{ display: "block", fontSize: F.minuscolo, color: C.muted }}>
                      {pages ? `al ${Math.round(((parseInt(m.cfi, 10) || 1) / pages) * 100)}% · ` : ""}
                      {new Date(m.createdAt).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </button>
                  <button onClick={() => removeMark(m)} aria-label="Elimina segnalibro" style={{ color: C.muted, padding: 8 }}>🗑</button>
                </div>
              ))
          )}
        </Panel>
      )}

      {panel === "hl" && (
        <Panel title="Evidenziazioni" onClose={() => setPanel(null)}>
          <HighlightList
            highlights={hls}
            onGoTo={(h) => {
              goToPage(pageOf(h) || 1);
              setPanel(null);
            }}
            onChange={saveHls}
            onRemove={(h) => setHls(cambiaEvidenziazioni(book.id, togli(h)))}
            empty="Seleziona un passaggio nella pagina per evidenziarlo: lo ritroverai qui e nel giardino delle citazioni."
          />
        </Panel>
      )}

      {panel === "search" && (
        <Panel title="Cerca nel tomo" onClose={() => setPanel(null)}>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runSearch()}
              placeholder="Una parola, un nome, un incantesimo…"
              style={{
                flex: 1,
                padding: "10px 14px",
                borderRadius: R.piccolo,
                border: `1px solid ${C.border}`,
                background: C.card,
                color: C.text,
                fontSize: F.corpo,
                outline: "none",
              }}
            />
            <button
              onClick={runSearch}
              style={{ padding: "0 18px", borderRadius: R.piccolo, background: `linear-gradient(180deg, ${C.accent}, ${C.accentDeep})`, color: C.onAccent, fontWeight: 600 }}
            >
              {search.busy ? "…" : "Cerca"}
            </button>
          </div>
          {search.busy && (
            <p style={{ color: C.muted, marginBottom: 10 }}>
              Sfoglio le pagine… {search.scanned} di {pages}
            </p>
          )}
          {!search.busy && search.results?.length === 0 && (
            <p style={{ color: C.muted }}>Nessuna traccia di «{query}» in questo tomo.</p>
          )}
          {search.full && (
            <p style={{ color: C.muted, fontSize: F.piccolo, marginBottom: 8 }}>
              Primi {search.results.length} passaggi: affina la ricerca per vedere gli altri.
            </p>
          )}
          {search.results?.map((r, i) => (
            <button
              key={`${r.page}-${i}`}
              onClick={() => {
                flashRef.current = { page: r.page, hit: r.hit };
                // pagina gia' aperta: nessun ridisegno in arrivo, si accende ora
                if (r.page === page) accendiRisultato(flashRef, textRef.current, null);
                else goToPage(r.page);
                setPanel(null);
              }}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "10px 6px",
                fontSize: F.nota,
                color: C.text,
                lineHeight: 1.4,
                borderBottom: `1px solid ${C.border}44`,
              }}
            >
              <span style={{ display: "block", fontSize: F.minuscolo, color: C.muted, marginBottom: 2 }}>pag. {r.page}</span>
              {r.before}
              <mark style={{ background: "transparent", color: C.accent, fontWeight: 600 }}>{r.hit}</mark>
              {r.after}
            </button>
          ))}
        </Panel>
      )}

      {panel === "toc" && (
        <Panel title="Indice" onClose={() => setPanel(null)}>
          {outline.map((it, i) => (
            <button
              key={i}
              onClick={() => {
                goToPage(it.page);
                setPanel(null);
              }}
              style={{
                display: "flex",
                width: "100%",
                gap: 10,
                textAlign: "left",
                padding: "10px 6px",
                paddingLeft: 6 + it.depth * 14,
                borderBottom: `1px solid ${C.border}44`,
                fontSize: F.corpo,
                color: it.page === page ? C.accent : C.text,
              }}
            >
              <span style={{ flex: 1 }}>{it.title || "…"}</span>
              <span style={{ fontSize: F.minuscolo, color: C.muted }}>{it.page}</span>
            </button>
          ))}
        </Panel>
      )}

      {panel === "chi" && chi && (
        <Panel
          title={chi.nome ? `Chi è ${chi.nome}` : "Dove eravamo rimasti"}
          onClose={() => setPanel(null)}
        >
          <SchedaOracolo
            scheda={chi}
            attese={attese(chi)}
            vuoto={
              chi.nome
                ? `Non trovo «${chi.nome}» in quello che hai letto finora.`
                : "Non riesco a rileggere quello che hai letto finora."
            }
            onRiprova={() => (chi.nome ? chiE(chi.nome) : dovEravamo())}
          />
        </Panel>
      )}

      {panel === "dict" && (
        <DictionaryCard dict={dict} book={book} alto={chrome ? altezzaBarra + px(12) : px(26)} onClose={() => setPanel(null)} />
      )}

      {endCard === "shown" && nextBook && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: chrome ? px(96) : px(30),
            zIndex: 32,
            width: `min(94%, ${px(440)}px)`,
            display: "flex",
            gap: 14,
            alignItems: "center",
            padding: "13px 16px",
            borderRadius: R.medio,
            background: `${C.card}fa`,
            border: `1px solid ${C.accent}55`,
            boxShadow: "0 12px 44px #000000aa",
            animation: "bc-fade-in 0.3s ease-out",
          }}
        >
          <div style={{ width: 52, flexShrink: 0 }}>
            <BookCover book={nextBook} radius={6} compact />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: F.minuscolo, color: C.muted }}>Fine del volume — il prossimo della saga</div>
            <div
              style={{
                fontFamily: FONT_TITLE,
                fontWeight: 600,
                fontSize: F.rilievo,
                color: C.text,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {nextBook.title}
            </div>
            <div style={{ display: "flex", gap: 14, marginTop: 5 }}>
              <button
                onClick={() => {
                  flush();
                  onReadNext(nextBook.id);
                }}
                style={{ fontSize: F.nota, fontWeight: 600, color: C.accent }}
              >
                Leggilo ora
              </button>
              <button onClick={() => setEndCard("dismissed")} style={{ fontSize: F.nota, color: C.muted }}>
                Più tardi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
