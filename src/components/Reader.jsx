import { useMenuReader, usePressione, Simbolo, tastiMenu, BarraBassa, AltriComandi } from "./MenuReader.jsx";
import PannelloAa from "./PannelloAa.jsx";
import OpzioniCarta from "./OpzioniCarta.jsx";
import { usaCarta, prenotaPresa, confermaPresa } from "../lib/gestoCarta.js";
import ProfiliLettura from "./ProfiliLettura.jsx";
import { ripristinaProfilo, caricaProfilo, salvaProfilo, telecomando, direzioneBordo, scorriSchermo, profiloEpub, profiloPagine, scegliEpub } from "../lib/profiliLettura.js";
import { seguiTransizione } from "../lib/transizione.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { C, FONT_TITLE, F, R, px } from "../data/constants.js";
import TastoBarra, { barBtn, useNomiNeiTasti, useDueRighe, BarraDelLibro, MusicaInBarra } from "./TastoBarra.jsx";
import { IconaCerca, IconaIndice, IconaSegnalibri, IconaEvidenzia, IconaBussola, IconaAscolta, IconaSchermo } from "./IconeBarra.jsx";
import { getAux, putAux, getFile } from "../lib/bookStore.js";
import { fermoAl } from "../lib/puntoFermo.js";
import {
  getCfi, setCfi, getMarks, getHighlights, cambiaSegnalibri, cambiaEvidenziazioni, aggiungi, togli, aggiorna,
} from "../lib/annotations.js";
import { getProgress, setProgress, setStatus, getStatus, loadBooks, getLetturaAt } from "../lib/library.js";
import { segnaPerKoreader, xpointerDaCfi, cfiDaXpointer, cfiDiUnPasso, puntoKoreader, dimenticaPuntoKoreader, improntaDelFile, suturePer } from "../lib/kosync.js";
import { daTradurre } from "../lib/noteKindle.js";
// il tetto alle schede tenute da parte sta col resto della cache, o le
// due copie prenderebbero strade diverse
import { leggiSchede, scriviSchede, riponi, tocca, daTenere, MAX_SCHEDE } from "../lib/schedeCache.js";
import { schedaChiE, nuoveMenzioni } from "../lib/chiSono.js";
import { schedaRiassunto } from "../lib/trama.js";
import { sembraUnNome } from "../lib/nomi.js";
import {
  READER_THEMES, HL_COLORS, importDelFont,
} from "../lib/readerSettings.js";
import { contentStyles, spegniVuoti, curaParagrafi, MODI_PARAGRAFI, spegniScenografia } from "../lib/readerTheme.js";
import { ritaglioAvanzo, spartiAvanzo, flattenToc, indiceNellaSpina, cfiLeggibile, ultimoSegnalibro } from "../lib/readerLayout.js";
import { misuraPagine, conAttesa, ATTESA } from "../lib/misuraPagine.js";
import { searchBook } from "../lib/epubSearch.js";
import { lookup, lookupPhrase, wordCount, cleanWord } from "../lib/dictionary.js";
import { explain, termIndex, normalize, wikiUrl, haGlossario, termAt, caretAt } from "../lib/glossary.js";
import { statoLexicanum, loreAttivo, indiceLore, nomiDaSegnare, parolePiccole, maiuscoleInMezzo, nomeSottoIlDito } from "../lib/lexicanum.js";
import { contextAround } from "../lib/oracle.js";
import { sillaba } from "../lib/hyphens.js";
import { eNotaRef, risolviHref, trovaNota, pezziNota, piuVicina } from "../lib/nota.js";
import { immagineDaIngrandire, sceltaDelTocco } from "../lib/tavola.js";
import Tavola from "./Tavola.jsx";
import { controllaSpezzatura, saluteInCache, daRicucire, ricuciLibro, conSegni, taci } from "../lib/ricuci.js";
import { leftoverScroll, dentroIlCapitolo } from "../lib/spread.js";
import { chiaveAvanzo, avanzoRicordato, avanzoDaAltri, ricordaAvanzo } from "../lib/avanzoRicordato.js";
import { misuraBuona, misuraDaSalvare } from "../lib/misuraSalvata.js";
import { aggiornaPasso, leggiPasso, scriviPasso, passoDi, fineDelCapitolo, tempoResta, fraseResta, PASSO_INIZIALE } from "../lib/resta.js";
import { pezziDaLeggere, scegliVoce, testoFra, leggiVelocita, scriviVelocita, prossimaVelocita } from "../lib/voce.js";
import BookCover from "./BookCover.jsx";
import HighlightList from "./HighlightList.jsx";
import DictionaryCard from "./DictionaryCard.jsx";
import SchedaOracolo, { attese } from "./SchedaOracolo.jsx";
import { apertaATuttoSchermo, serveTastoSchermo } from "../lib/schermoIntero.js";
import { misuraApertura } from "../lib/tempi.js";

// sotto i 7px la pila di fogli diventa un filo che sembra un difetto,
// non l'orlo delle pagine: il minimo deve leggersi come carta impilata
const EDGE_MIN = 7;
const EDGE_MAX = 17;
// la rilegatura visibile attorno alla carta
const FRAME = 6;
// Testa e piede della carta. Sono margini tipografici, non piu' lo spazio
// riservato alle barre: il testo deve riempire la pagina, e quando le barre
// compaiono coprono le prime e le ultime righe — scelta del lettore, che le
// tiene su il tempo di un tocco. Quello che NON deve cambiare e' la misura:
// resta fissa a barre accese e spente, o epub.js reimpagina e sposta tutto —
// punto di lettura, segnalibri, evidenziazioni. A questi si aggiungono i
// 20px che epub.js mette di suo sul body, inline e con !important: sono
// intoccabili da un foglio di stile, e fanno da margine minimo.
// Oltre questo tempo dall'approdo la pagina si mostra comunque: la
// candela accesa copre tutto e si mangia i tocchi, quindi nessun ritardo
// puo' tenerla su all'infinito.
const SICUREZZA_CANDELA = 2500;
// IL CAMBIO DI MISURA SI ASSESTA SOTTO UN VELO SOLO (vedi `assestaSottoIlVelo`):
// il velo cade quando per questo tempo non si e' mosso piu' niente, e
// comunque entro il tetto. La quiete e' piu' lunga degli 810 ms che passano
// fra l'osservatore del riquadro e la misura dell'avanzo (110 + 700): se
// quella misura ritaglia, deve trovare il velo ancora su
const QUIETE_ASSESTO = 1000;
const TETTO_ASSESTO = 4000;
const HEAD = 8;
const FOOT = 8;
const EDGE_STRIPES =
  "repeating-linear-gradient(to right, #00000047 0 1px, #ffffff1f 1px 2px, #0000001c 2px 4px)";
// fasce laterali del tocco: valgono su tutta la larghezza dello schermo,
// cornice e taglio delle pagine compresi, non solo dentro al capitolo
const TAP_PREV = 0.28;
const TAP_NEXT = 0.72;
// Quanto puo' muoversi un dito e restare un tocco: sopra, sta trascinando.
const MOSSA = 12;
// e quanto puo' restare giu': sopra, sta selezionando una parola
const PRESSIONE = 500;
// la finestra in cui il `click` che segue un tocco e' lo STESSO gesto, e
// quindi si lascia cadere. Larga: il motore lo sintetizza con calma.
const DOPPIONE = 700;
// tetto ai segni per capitolo: la pagina resta una pagina, non un elenco
const MARKS_PER_CHAPTER = 60;
// Oltre questa lunghezza la selezione non e' piu' una frase ma un brano, e
// cercarci dentro un modo di dire non ha senso.
const NET_WORDS = 30;
// la selezione da capire e' spesso un paragrafo intero — il parlato
// biascicato si decifra tutto insieme — quindi il pulsante deve esserci
// anche li'.
const PHRASE_WORDS = 300;
// tre locations da 600 caratteri fanno all'incirca una facciata stampata
const POSIZIONI_PER_PAGINA = 3;
const isTouch = () => navigator.maxTouchPoints > 0;


// quel che serve a riconoscere un rimando di nota, letto dall'ancora:
// la dichiarazione (epub:type / role) o il testo-segno (vedi lib/nota.js)
const infoRimando = (a) => ({
  href: a.getAttribute("href") || "",
  testo: a.textContent || "",
  tipo: a.getAttribute("epub:type") || a.getAttributeNS?.("http://www.idpf.org/2007/ops", "type") || "",
  ruolo: a.getAttribute("role") || "",
});

function Panel({ title, onClose, children, compatto }) {
  return (
    <div
      onClick={onClose}
      className={compatto?"rm-velo":undefined}
      style={{ position: "absolute", inset: 0, zIndex: 30, background: "#08061188", display: "flex", alignItems: "flex-end" }}
    >
      <div
        role={compatto?"dialog":undefined} aria-label={compatto?title:undefined}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          ...(compatto ? {maxWidth:640,marginInline:"auto",accentColor:C.accent,color:C.text} : {}),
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
          <button aria-label={"Chiudi "+title} onClick={onClose} style={barBtn(false)}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Reader({ book, startCfi, nextBook, onReadNext, music, onMusicToggle, onMusicStop, onMusicVolume, onMusicNext, onMusicRoom, onMusicSottovoce, onAlive, onSegno, onClose, notify, indietro }) {
  const viewerRef = useRef(null);
  const rootRef = useRef(null);
  const bookRef = useRef(null);
  // L'ORA DELL'ULTIMO TOCCO SERVITO, UNA SOLA PER TUTTO IL READER.
  //
  // Era una variabile chiusa dentro il gestore dell'iframe, e li' bastava
  // finche' il tocco fuori dal libro non esisteva. Ma i due posti non sono
  // separati: un dito che si posa sul testo puo' far nascere un `click`
  // sintetico che atterra sulla CORNICE, e con due guardiani distinti quel
  // click passerebbe per un tocco nuovo — le barre si accenderebbero e si
  // rispegnerebbero nello stesso gesto, cioe' di nuovo «non succede
  // niente», che e' il difetto che stiamo curando.
  const ditoRef = useRef(0);
  // dove si e' posato il dito sulla cornice, per distinguere il tocco dal
  // trascinamento e dalla pressione lunga
  const asideRef = useRef(null);
  const epubRef = useRef(null);
  const ePubCFI = useRef(null);
  // il file di qui per il Kindle: la sua impronta e, se e' ricucito, le
  // suture (`cucitureDi`); null finche' non si sa
  const fileKindle = useRef(null);
  const rendRef = useRef(null);
  const saveTimer = useRef(null);
  const cartaRef = useRef(null);
  const telaRef = useRef(null);
  const presaRef = useRef(null);
  const turnRef = useRef(() => {});
  const moved = useRef(false);
  // le mosse del lettore (voltata, indice, segnalibro, cursore, scorrimento):
  // il punto si salva solo se ce n'e' una dopo l'ultimo salvataggio
  // (`puntoFermo.js`). Un libro aperto su un punto chiesto e' gia' una mossa
  const mosse = useRef(startCfi ? 1 : 0);
  const fermo = useRef(null);
  if (!fermo.current) fermo.current = fermoAl(0);
  const muovi = () => {
    moved.current = true;
    mosse.current++;
  };
  // IL SEGNO NON SI PERDE PER UN'APERTURA ANDATA STORTA.
  //
  // `display(cfi)` puo' fallire — un CFI che parla di una struttura che il
  // libro non ha piu' — e li' si ripiegava sull'inizio del libro IN
  // SILENZIO. Il guaio vero non e' ritrovarsi a pagina uno: e' che dopo un
  // secondo e mezzo `relocated` porta il flush a scrivere QUELLA posizione
  // sopra il segno buono, che a quel punto e' perso per sempre. Chiudere e
  // riaprire non lo riporta indietro, perche' non c'e' piu'.
  //
  // Finche' questa mira tiene un CFI, il flush non scrive: il segno salvato
  // resta quello, e riaprendo il libro si riprova. Si libera solo quando il
  // lettore si sposta APPOSTA — voltata, indice, segnalibro, cursore — che
  // e' il momento in cui ha scelto lui da dove leggere.
  const segnoDaTenere = useRef(null);
  // dove si atterra quando il segno non si puo' usare: l'ultimo segnalibro,
  // gia' controllato, o `null` se non ce n'e' uno buono (vedi
  // `ultimoSegnalibro`). E' un ref e non uno stato perche' serve dentro il
  // `catch` del `display`, che gira fuori dal giro di React.
  const ripiego = useRef(null);
  const fixTimers = useRef([]);
  const storico = startCfi?.xp ? startCfi : null;
  const live = useRef({ cfi: (!storico && startCfi) || getCfi(book.id), progress: getProgress(book.id), locReady: false, settings: null });
  // il passo di lettura di QUESTO libro (`lib/resta.js`): l'ultima
  // posizione vista e quando, per misurare il tratto alla prossima
  const passoRef = useRef({ rec: leggiPasso(book.id), t: null, loc: null });

  const lato = Math.min(window.innerWidth, window.innerHeight);
  const [profilo, setProfilo] = useState(() => profiloEpub(lato));
  const [settings, setSettings] = useState(() => caricaProfilo(profilo, lato));
  const [status, setStatusUi] = useState("loading");
  // l'apertura misurata (`lib/tempi.js`): finisce alla candela spenta
  const apertura = useRef(null);
  useEffect(() => {
    if (status === "ready") apertura.current?.fine();
  }, [status]);
  const [chrome, setChrome] = useState(() => !isTouch());
  const [panel, setPanel] = useState(null);
  const menu=useMenuReader();
  const pressione=usePressione(()=>setPanel("marks"));
  const gestoAngolo=useRef(null);
  const [cfiMenu,setCfiMenu]=useState(null);
  const [fine,impostaFine]=useState(null);
  const scadenza=useRef(null);
  useEffect(()=>{
    scadenza.current=()=>{voceTaci();onMusicStop?.();handleClose()};
  });
  useEffect(()=>{
    if(!fine)return;
    const id=setTimeout(()=>scadenza.current(),Math.max(0,fine-Date.now()));
    return ()=>clearTimeout(id);
  },[fine]);
  const [progress, setProgressUi] = useState(() => getProgress(book.id));
  const [locReady, setLocReady] = useState(false);
  // il libro che le pagine non si e' lasciate contare: non e' «sto ancora
  // misurando», ed e' l'unica differenza che il lettore puo' vedere
  const [pagineMute, setPagineMute] = useState(false);
  const [toc, setToc] = useState([]);
  const [ricercaSegni,cercaSegni]=useState("");
  const [ordineSegni,ordinaSegni]=useState("recenti");
  const [eliminaSegno,confermaSegno]=useState(null);
  useEffect(()=>{if(panel!=="marks"){cercaSegni("");confermaSegno(null)}},[panel]);
  const [marks, setMarks] = useState(() => getMarks(book.id));
  const [hls, setHls] = useState(() => getHighlights(book.id));
  // IL PANNELLO MOSTRA QUEL CHE C'È SALVATO ADESSO: a libro aperto la
  // sincronizzazione può aver posato qui un segnalibro dell'altro dispositivo
  useEffect(() => {
    if (panel === "marks") setMarks(getMarks(book.id));
    if (panel === "hl") setHls(getHighlights(book.id));
  }, [panel, book.id]);
  const [selMenu, setSelMenu] = useState(null);
  const [query, setQuery] = useState("");
  const [searchState, setSearchState] = useState({ busy: false, results: null });
  const [pages, setPages] = useState(1);
  const [isFs, setIsFs] = useState(false);
  // il tablet in piedi: la doppia pagina li' non esiste, e la levetta che
  // la governa non ha niente da governare
  const [inPiedi, setInPiedi] = useState(() => window.innerWidth < window.innerHeight);
  const nomiNeiTasti = useNomiNeiTasti();
  const dueRighe = useDueRighe();
  // quanto e' alta la barra in cima: chi si appoggia sotto di lei non puo'
  // piu' supporre un numero, con due righe dipende da cosa c'e' dentro
  const [altezzaBarra, setAltezzaBarra] = useState(0);
  // il velo color carta sul passo indietro oltre il confine: copre la
  // ricostruzione del capitolo (vedi step) e cade a misura ferma
  const [velo, setVelo] = useState(false);
  // IL VELO SI ALZA A MANO, e non e' un vezzo: dentro il callback di
  // `startViewTransition` il browser fotografa lo stato NUOVO appena la
  // funzione torna, e uno `setVelo(true)` di React arriverebbe dopo — la
  // fotografia nuova sarebbe la pagina, non il velo. Qui si tocca il DOM e
  // si spegne la transizione, cosi' il velo e' gia' pieno quando lo scatto
  // parte. Lo stato di React si mette in pari subito dopo, e il render che
  // segue riscrive gli stessi valori.
  const veloRef = useRef(null);
  const alzaIlVelo = () => {
    const el = veloRef.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.opacity = "1";
  };
  // IL CAMBIO DI MISURA SI ASSESTA SOTTO UN VELO SOLO (il lettore, entrando e
  // uscendo dallo schermo intero: «fa questo sfarfallio… che non mi piace»).
  // Misurato sui fotogrammi: dopo un cambio di misura la pagina spariva e
  // riappariva tre volte in 2,7 s — epub.js che si reimpagina a vista, poi il
  // velo dell'osservatore, poi di nuovo il velo quando l'avanzo ritagliava.
  // Ora il velo sale al primo segno (a mano, come sopra: epub.js si muove
  // entro 100 ms) e resta finché reimpaginamenti e misure non tacciono per
  // `QUIETE_ASSESTO`. Chi lavora sotto di lui lo dice richiamando questa
  // funzione; il tetto lo fa cadere comunque.
  const [assesto, setAssesto] = useState(false);
  const assestoRef = useRef(false);
  const quieteTimer = useRef(null);
  const tettoAssesto = useRef(null);
  const assestaSottoIlVelo = useCallback(() => {
    const fine = () => {
      clearTimeout(quieteTimer.current);
      clearTimeout(tettoAssesto.current);
      assestoRef.current = false;
      setAssesto(false);
    };
    if (!assestoRef.current) {
      assestoRef.current = true;
      alzaIlVelo();
      // lo stile si fissa ADESSO: il render che segue rimette la transizione
      // prima che il browser abbia guardato, e senza questa lettura vedrebbe
      // solo «da 0 a 1 in 90 ms», con la pagina che balla lì sotto a vista
      if (veloRef.current) void getComputedStyle(veloRef.current).opacity;
      setAssesto(true);
      tettoAssesto.current = setTimeout(fine, TETTO_ASSESTO);
    }
    clearTimeout(quieteTimer.current);
    quieteTimer.current = setTimeout(fine, QUIETE_ASSESTO);
  }, []);
  useEffect(
    () => () => {
      clearTimeout(quieteTimer.current);
      clearTimeout(tettoAssesto.current);
    },
    []
  );
  const [dict, setDict] = useState(null);
  const [endCard, setEndCard] = useState(null);
  // la nota a piè di pagina, letta SUL POSTO: il testo della nota o null.
  // Niente navigazione: chiusa la scheda sei dove eri (chiesto dal
  // lettore: «vorrei che poi letto mi riporti al punto in cui ero»)
  const [nota, setNota] = useState(null);
  // la mappa o l'illustrazione aperta a tutto schermo: { src, alt } o null
  const [tavola, setTavola] = useState(null);
  const apriNotaRef = useRef(() => {});
  // LO STANDARD DELLA LETTURA: il testo copre la pagina. Alla prima
  // apertura si guarda (una volta, verdetto su disco) se il libro è
  // spezzato; senza segni da proteggere si ricuce da sé, con un segno si
  // offre il tasto — e dopo la cura il segno torna alla stessa
  // percentuale, perché il CFI vecchio parla di file che non ci sono più.
  const [cucitura, setCucitura] = useState(null);
  const [ritornoFallito, setRitornoFallito] = useState(false);
  // e l'avviso deve dire dove sei atterrato DAVVERO: «riparto dall'inizio»
  // sopra una pagina che e' il tuo segnalibro di due capitoli fa sarebbe
  // una bugia, e per giunta ti farebbe cercare un guasto che non c'e'
  const [daSegnalibro, setDaSegnalibro] = useState(false);
  const [giro, setGiro] = useState(0);
  // la voce che legge: null (zitta), "legge", "pausa"
  const [voce, setVoce] = useState(null);
  const [velocita, setVelocita] = useState(() => leggiVelocita());
  const voceRef = useRef({ stato: null, frasi: [], i: 0, coda: "", gettone: 0, giro: null, quiete: null, pagina: null, frase: null });
  const voceVista = useRef(null);
  const saltaPct = useRef(null);

  const anchor = useRef(null);
  const markedRef = useRef(new Map());
  const termsRef = useRef(null);
  const termCfis = useRef([]);
  // I NOMI DI LEXICANUM, segnati come i termini del glossario (chiesto dal
  // lettore): l'indice delle voci e, per capitolo, le parole che vi
  // compaiono minuscole — un nome sta li' solo se non e' anche una parola
  const loreRef = useRef(null);
  const minuscoleRef = useRef(new Map());
  // la levetta «Segna i termini» compare anche per i soli nomi del 40K
  const [nomiQui, setNomiQui] = useState(false);
  useEffect(() => {
    let vivo = true;
    statoLexicanum().then((s) => vivo && setNomiQui(!!s && loreAttivo(book)));
    return () => {
      vivo = false;
    };
  }, [book]);
  const reflowing = useRef(false);
  const reflowTimer = useRef(null);


  // Le barre non toccano piu' la misura del libro, ma cambiare margine
  // reimpagina lo stesso. Lasciando ripartire epub.js dal CFI corrente si
  // arretrava di mezza pagina ogni volta, perche' allinea sempre all'inizio
  // della pagina che lo contiene: si riparte invece dall'ultima pagina
  // scelta dal lettore, che non si sposta da sola.
  // QUANTO DIVERGE LA PAGINA DAL SUO RIQUADRO. Sul tablet la PWA apre il
  // libro mentre Android sta ancora ritirando le sue barre: epub.js misura
  // il riquadro in quell'attimo, e la finestra non manda MAI un `resize`
  // (è il riquadro che cambia, non la finestra) — così ogni pagina restava
  // corta di quel tanto, con una fascia vuota in fondo, finché una
  // rotazione non forzava la rimisura (segnalato dal lettore, confermato:
  // «ruotando la fascia sparisce»). Il confronto non è «prima/dopo» ma
  // «riquadro di ADESSO contro iframe che epub.js ha costruito»: prende
  // ogni misura stantia, qualunque cosa l'abbia prodotta.
  const scartoRiquadro = useCallback(() => {
    if (live.current.settings.flow === "scrolled") return 0;
    const el = viewerRef.current;
    const fr = el?.querySelector("iframe");
    if (!el || !fr) return 0;
    const cs = getComputedStyle(el);
    const utileH = el.clientHeight - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0);
    const utileW = el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
    const r = fr.getBoundingClientRect();
    return Math.max(Math.abs(r.height - utileH), Math.abs(r.width - utileW));
  }, []);

  const relayout = useCallback((cfi) => {
    const r = rendRef.current;
    if (cfi) reflowing.current = true;
    try {
      if (r) r.resize(undefined, undefined, cfi || undefined);
      else window.dispatchEvent(new Event("resize"));
    } catch {
      window.dispatchEvent(new Event("resize"));
    }
    clearTimeout(reflowTimer.current);
    reflowTimer.current = setTimeout(() => { reflowing.current = false; }, 1500);
  }, []);

  // L'AVANZO DI RIGA: i pixel che restano in fondo alla colonna quando la
  // sua altezza non e' un multiplo esatto dell'altezza di riga. Si toglie
  // quell'avanzo dal riquadro, cosi' la colonna finisce dove finisce una
  // riga e non a meta' dello spazio della successiva.
  //
  // E' una delle meccaniche tolte quando il reader e' stato spogliato:
  // rimessa da sola, su richiesta esplicita del lettore. Le tre regole che
  // la tengono innocua stanno qui sotto, e sono quelle che mancavano al
  // primo tentativo — che impediva al libro di aprirsi.
  // IL LIBRO NASCE COL RITAGLIO DI IERI (`lib/avanzoRicordato.js`): stessa
  // finestra e stesse impostazioni vogliono lo stesso avanzo, e partire da
  // zero voleva dire rifare a ogni apertura il giro che teneva accesa la
  // candela ~700 ms dopo che il testo era gia' pronto
  const geometria = (s) => chiaveAvanzo({ larghezza: window.innerWidth, altezza: window.innerHeight, settings: s });
  // il libro nuovo parte dall'avanzo dello stesso schermo misurato su un
  // altro libro (`avanzoDaAltri`): la misura poi conferma o ritaglia
  const [ricordato] = useState(() => {
    const g = geometria(live.current.settings || settings);
    return avanzoRicordato(book.id, g) ?? avanzoDaAltri(g);
  });
  const [avanzo, setAvanzo] = useState(ricordato ?? 0);
  const avanzoRef = useRef(ricordato ?? 0);
  const avanzoTimer = useRef(null);
  // LA CANDELA NON PUO' DIPENDERE DA UN TIMER CHE ALTRI AZZERANO. Il giro
  // che la spegne aspettava sul timer dell'avanzo, e `chiediAvanzo` lo
  // azzera per mestiere: bastava che una rimisura (schermo che si assesta,
  // margine cambiato, barre di Android che rientrano) cadesse in quella
  // finestra e il velo «Apro il tomo…» restava acceso PER SEMPRE — a
  // schermo intero, z-20, e con lui ogni tocco moriva lì: le note, il
  // dizionario, la voltata. Timer suo, e una rete di sicurezza sotto.
  const prontoTimer = useRef(null);
  const sicurezzaTimer = useRef(null);
  // (1) MAI MENTRE EPUB.JS STA MONTANDO. Misurare da dentro `rendered` e
  // rientrargli con un resize mentre la `display` e' ancora per aria gli
  // distrugge le viste sotto i piedi: "this.resources is undefined", e il
  // libro non si apriva affatto. Questo interruttore si alza solo quando
  // la prima `display` ha finito, e si riabbassa a ogni rendition nuova.
  const avanzoPronto = useRef(false);
  // (2) UNA VOLTA PER LIBRO, come il ritaglio dei margini nei PDF: ogni
  // capitolo ha i suoi orli, e rimisurare a ogni capitolo farebbe cambiare
  // misura al foglio a ogni voltata. Percio' la misura NON sta appesa a
  // `rendered` ne' a `relocated`: si chiama a mano nei quattro momenti in
  // cui la griglia cambia davvero — apertura, corpo/interlinea, margine,
  // schermo che gira — e in nessun altro.

  // torna `true` se ha davvero ritagliato: chi apre il libro se ne serve
  // per tenere accesa la candela finche' la pagina non si e' assestata
  const misuraAvanzo = useCallback(() => {
    if (!avanzoPronto.current) return false;
    // in scorrimento non c'e' una colonna da far tornare multipla della
    // riga: il capitolo e' alto quanto il suo testo, e col gestore
    // continuo il primo iframe puo' essere il capitolo PRIMA di quello che
    // leggi — misurarlo ritaglierebbe il riquadro e rifarebbe le viste per
    // un avanzo che non esiste
    if (live.current.settings.flow === "scrolled") return false;
    const doc = viewerRef.current?.querySelector("iframe")?.contentDocument;
    if (!doc?.body) return false;
    const orli = getComputedStyle(doc.body);
    const campione = doc.querySelector("p, li, dd, blockquote") || doc.body;
    const riga = parseFloat(getComputedStyle(campione).lineHeight);
    const cornice = parseFloat(orli.paddingTop) + parseFloat(orli.paddingBottom);
    // l'altezza che il testo puo' davvero occupare: la colonna meno gli
    // orli che il libro si mette da solo col suo foglio di stile
    const colonna = doc.body.clientHeight - (Number.isFinite(cornice) ? cornice : 0);
    // (3) l'aritmetica sta in `lib/readerLayout.js`, con le due trappole
    // gia' cascate una volta: si misura sull'altezza SENZA ritaglio, o si
    // rimpalla all'infinito, e a meno di un pixel dalla riga piena non si
    // toglie niente
    const resto = ritaglioAvanzo({ colonna, riga, attuale: avanzoRef.current });
    if (resto !== null) ricordaAvanzo(book.id, geometria(live.current.settings), resto);
    if (resto === null || resto === avanzoRef.current) return false;
    avanzoRef.current = resto;
    setAvanzo(resto);
    // il margine si scrive SUBITO nel riquadro, a mano: aspettando il
    // render di React, epub.js si rimisurerebbe sul riquadro di prima e il
    // ritaglio resterebbe nel padding senza mai entrare nella colonna
    const { su, giu } = spartiAvanzo(resto);
    viewerRef.current.style.paddingTop = `${HEAD + su}px`;
    viewerRef.current.style.paddingBottom = `calc(${FOOT + giu}px + env(safe-area-inset-bottom))`;
    relayout(anchor.current || live.current.cfi);
    // il ritaglio reimpagina: se c'è un assestamento in corso, è ancora suo
    if (assestoRef.current) assestaSottoIlVelo();
    return true;
  }, [relayout, book.id, assestaSottoIlVelo]);

  // UNA MISURA GIÀ VISTA RIPARTE DAL SUO RITAGLIO (lo schermo intero che va
  // e viene, il tablet che gira): come all'apertura, l'avanzo ricordato per
  // questo schermo si mette prima di reimpaginare, e la misura poi conferma
  // o corregge. Senza, ogni cambio rimisurava da zero: ritaglio nuovo,
  // un altro reimpaginamento, e il velo su un secondo in più.
  const avanzoDiQuestaMisura = useCallback(() => {
    if (!avanzoPronto.current || live.current.settings.flow === "scrolled") return;
    const g = geometria(live.current.settings);
    const noto = avanzoRicordato(book.id, g) ?? avanzoDaAltri(g);
    if (noto == null || noto === avanzoRef.current) return;
    avanzoRef.current = noto;
    setAvanzo(noto);
    const { su, giu } = spartiAvanzo(noto);
    viewerRef.current.style.paddingTop = `${HEAD + su}px`;
    viewerRef.current.style.paddingBottom = `calc(${FOOT + giu}px + env(safe-area-inset-bottom))`;
  }, [book.id]);

  // il ritardo lascia finire a epub.js il reimpaginamento che ha gia' per
  // le mani: si misura sopra il suo risultato, non mentre lo scrive
  const chiediAvanzo = useCallback((ritardo) => {
    clearTimeout(avanzoTimer.current);
    avanzoTimer.current = setTimeout(misuraAvanzo, ritardo);
  }, [misuraAvanzo]);
  // chiamata da dentro `makeRendition`, che non deve cambiare identita' a
  // ogni render: passa da un ref, non dalle dipendenze
  const misuraAvanzoRef = useRef(null);
  misuraAvanzoRef.current = misuraAvanzo;

  // La lingua per il vocabolario, che ripiega sull'inglese perche' una
  // ricerca va fatta comunque.
  const langRef = useRef("en");
  // La lingua DICHIARATA dal libro, che non e' la stessa cosa: qui serve
  // sapere se l'ha detta davvero — senza, il browser non sillaba.
  const linguaRef = useRef(null);
  const [lingua, setLingua] = useState(null);
  const aliveRef = useRef(null);
  aliveRef.current = onAlive;
  // un tocco, una rotella, un tasto dentro il capitolo: un segno di vita che
  // non e' una voltata (il salvaschermo e il tempo di lettura, in App)
  const segnoRef = useRef(null);
  segnoRef.current = onSegno;
  const [chi, setChi] = useState(null);
  // i passaggi-fonte stanno ripiegati: la risposta e' quella che conta, e il
  // controllo dev'essere possibile, non obbligatorio
  const rotella = useRef(0);

  live.current.settings = settings;
  live.current.panel = panel;
  live.current.selMenu = selMenu;
  live.current.tavola = tavola;
  const theme = READER_THEMES[settings.theme];
  const diagnosi=useRef({attiva:false,righe:[]});
  const continuaCarta=settings.cartaVersione==="7.6";
  const progressiva=continuaCarta || settings.cartaVersione==="7.5";
  const morbida=progressiva || settings.cartaVersione==="7.4";
  const uniforme=morbida || settings.cartaVersione==="7.3";
  const stabile=uniforme || settings.cartaVersione==="7.2";
  const fluida = stabile || settings.cartaVersione==="7.1";
  const settima = fluida || settings.cartaVersione==="7";
  const versioneTela=continuaCarta?"v76":progressiva?"v75":morbida?"v74":uniforme?"v73":stabile?"v72":fluida?"v71":settima?"v7":"v6";
  const cartaScelta = !inPiedi && settings.svolta === "carta" && settings.flow !== "scrolled" && settings.spread === "auto";
  useEffect(() => {
    if (!cartaScelta || !telaRef.current || riduciMovimento()) return;
    let attivo=true;
    const tela=telaRef.current;
    const modulo="/carta-epub.js";
    import(/* @vite-ignore */ modulo).then(({creaCartaEpub})=>{
      if(!attivo)return;
      cartaRef.current=creaCartaEpub(tela,settima,fluida,stabile,diagnosi.current);
      cartaRef.current.preparaAudio(live.current.settings);
    }).catch(()=>{ /* resta disponibile la dissolvenza */ });
    const interrompi=()=>cartaRef.current?.annulla();
    window.addEventListener("resize",interrompi);
    return ()=>{
      attivo=false;
      window.removeEventListener("resize",interrompi);
      cartaRef.current?.chiudi();
      cartaRef.current=null;
    };
  },[cartaScelta,book.id,settima,fluida,stabile,uniforme,morbida,progressiva,continuaCarta]);
  useEffect(()=>{
    cartaRef.current?.annulla();
    cartaRef.current?.preparaAudio(settings);
  },[settings]);


  const flush = useCallback(() => {
    const s = live.current;
    // il ritorno al punto e' fallito: la posizione di ripiego non deve
    // scrivere sopra il segno buono (vedi `segnoDaTenere`)
    if (segnoDaTenere.current) return;
    // aprire e chiudere senza spostarsi non e' una lettura: niente timbro,
    // niente punto per il Kindle, che altrimenti batteva il suo piu' nuovo
    if (!fermo.current.mosso(mosse.current)) return;
    fermo.current.salvato(mosse.current);
    if (s.cfi) setCfi(book.id, s.cfi);
    setProgress(book.id, s.progress || 0);
    // e per il Kindle, nella sua lingua (`kosync.js`): parte col giro della
    // sincronizzazione. Un capitolo che non si traduce non manda niente, e
    // nemmeno un file che non si sa ancora se e' ricucito: il punto detto
    // coi capitoli sbagliati portava il Kindle altrove
    try {
      const eb = epubRef.current;
      const k = fileKindle.current;
      const CFI = ePubCFI.current;
      const xp = k && s.cfi && eb?.spine && CFI ? xpointerDaCfi(eb, s.cfi, CFI) : null;
      const originale = xp && k.mappa ? xpointerDaCfi(eb, s.cfi, CFI, k.mappa) : null;
      if (xp) segnaPerKoreader(book.id, { progresso: xp, percentuale: s.progress || 0, originale, impronta: k.impronta });
    } catch {
      /* il punto di qui vale lo stesso */
    }
  }, [book.id]);

  const handleClose = useCallback(() => {
    clearTimeout(saveTimer.current);
    flush();
    if ((live.current.progress || 0) >= 0.97) setStatus(book.id, "read");
    onClose();
  }, [book.id, flush, onClose]);

  const applyStyles = useCallback((rendition, s) => {
    rendition.themes.default(contentStyles(s, linguaRef.current));
    rendition.themes.fontSize(`${s.fontSize}%`);
  }, []);

  // I termini si segnano con le annotazioni di epub.js, che disegnano SOPRA
  // la pagina: avvolgerli in uno <span> cambierebbe la struttura del capitolo
  // e con lei i percorsi dei CFI, mandando fuori posto segnalibri ed
  // evidenziazioni gia' salvati. Solo la prima occorrenza per capitolo: con
  // «Vimes» e «Ankh-Morpork» a ogni riga la pagina diventerebbe illeggibile.
  const markTerms = useCallback(
    async (view) => {
      if (!live.current.settings?.terms) return;
      const ix = await termIndex(book);
      termsRef.current = ix;
      // Lexicanum segna solo nei libri del 40K e solo se e' sceso per intero
      const lore = loreAttivo(book) && (await statoLexicanum()) ? await indiceLore() : null;
      loreRef.current = lore;
      const doc = view?.contents?.document;
      if ((!ix && !lore) || !doc || !view.contents) return;
      const href = (view.section?.href || "").split("#")[0];
      let done = markedRef.current.get(href);
      if (!done) markedRef.current.set(href, (done = new Set()));
      const minuscole = lore ? parolePiccole(doc.body?.textContent || "") : null;
      const inMezzo = lore ? maiuscoleInMezzo(doc.body?.innerText || doc.body?.textContent || "") : null;
      if (lore) minuscoleRef.current.set(href, minuscole);
      const segna = (node, da, a, dati) => {
        const range = doc.createRange();
        range.setStart(node, da);
        range.setEnd(node, a);
        let cfi = null;
        try {
          cfi = view.contents.cfiFromRange(range);
        } catch {
          /* nodo che epub.js non sa indirizzare: si lascia stare */
        }
        if (!cfi) return false;
        termCfis.current.push(cfi);
        try {
          rendRef.current?.annotations.highlight(cfi, dati, undefined, "bc-term", {
            fill: C.arcane,
            "fill-opacity": "0.22",
          });
        } catch {
          /* annotazione rifiutata: il termine resta comunque cercabile */
        }
        return true;
      };
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) =>
          n.parentElement?.closest("a, script, style")
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
      });
      let left = MARKS_PER_CHAPTER - done.size;
      for (let node = walker.nextNode(); node && left > 0; node = walker.nextNode()) {
        const text = node.nodeValue;
        if (!text || text.length < 4) continue;
        if (ix) {
          ix.re.lastIndex = 0;
          for (let m = ix.re.exec(text); m && left > 0; m = ix.re.exec(text)) {
            const entry = ix.map.get(normalize(m[1]));
            if (!entry || done.has(entry.t)) continue;
            // «Death» il personaggio, non «the death of the king»
            if (/^\p{Lu}/u.test(entry.t) && !/^\p{Lu}/u.test(m[1])) continue;
            if (!segna(node, m.index, m.index + m[1].length, { bcTerm: entry.t })) continue;
            done.add(entry.t);
            left -= 1;
          }
        }
        // i nomi del 40K dopo il glossario: una voce scritta da te o dal
        // glossario della saga vince sullo stesso nome di Lexicanum
        if (lore && left > 0) {
          const nomi = await nomiDaSegnare(text, lore, minuscole, done, { inMezzo, salta: (m) => !!ix?.map.has(normalize(m.testo)) });
          for (const m of nomi) {
            if (left <= 0) break;
            if (segna(node, m.da, m.a, { bcLore: m.testo })) left -= 1;
          }
        }
      }
    },
    [book] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const addAnnotation = useCallback((rendition, h) => {
    // quella del Kindle ancora senza CFI non ha un posto da disegnare
    if (!h.cfi) return;
    rendition.annotations.highlight(h.cfi, {}, () => setPanel("hl"), "bc-hl", {
      fill: h.color,
      "fill-opacity": "0.35",
      "mix-blend-mode": "multiply",
    });
  }, []);

  const makeRendition = useCallback(
    (s) => {
      const eb = epubRef.current;
      if (!eb || !viewerRef.current) return;
      cartaRef.current?.annulla();
      if (rendRef.current) {
        try { rendRef.current.destroy(); } catch { /* già distrutto */ }
      }
      viewerRef.current.innerHTML = "";
      setVelo(false);
      const r = eb.renderTo(viewerRef.current, {
        width: "100%",
        height: "100%",
        flow: s.flow === "scrolled" ? "scrolled" : "paginated",
        // IN SCORRIMENTO SI SCORRE TUTTO IL LIBRO, non un capitolo per
        // volta: il gestore «continuous» tiene a schermo il capitolo che
        // leggi piu' quello prima e quello dopo, e ne aggiunge e toglie
        // mentre scorri. Con «scrolled-doc» (il gestore di partenza) lo
        // scorrimento si fermava a fine capitolo e per andare avanti
        // bisognava «voltare» (segnalato: «non mi mostri solo un capitolo
        // per volta ma tutto il libro»).
        manager: s.flow === "scrolled" ? "continuous" : "default",
        // in scorrimento non esistono facciate: senza questo, in orizzontale
        // epub.js dichiara comunque un layout a due colonne e compare il dorso
        spread: s.flow === "scrolled" ? "none" : s.spread,
        // le due facciate solo col tablet sdraiato: la soglia sta a meta'
        // fra il lato corto e quello lungo dello schermo, cosi' "auto"
        // diventa "solo in orizzontale" e la rotazione cambia layout da sola
        minSpreadWidth: Math.ceil((window.innerWidth + window.innerHeight) / 2),
        allowScriptedContent: false,
      });
      rendRef.current = r;
      // LA PAGINA VUOTA FRA I CAPITOLI NON E' NOSTRA (segnalato: «come mai
      // tra un capitolo e l'altro mi metti sempre una pagina vuota?»): di
      // partenza epub.js allunga ogni capitolo a un numero PARI di colonne
      // (`forceEvenPages`), e in doppia pagina un capitolo che finisce sulla
      // facciata sinistra si porta dietro una destra bianca — misurato, due
      // su undici facciate. NON e' un'opzione di `renderTo`: sta cablata
      // nei `viewSettings` del gestore, che nasce dentro `start()` — quindi
      // si spegne a gestore nato e prima che la prima vista sia costruita
      // (`started` e' emesso in fondo a `start`, e `display` sta in coda
      // dopo). Provato l'altro modo, l'opzione: l'iframe restava a sei
      // colonne su cinque di testo. Il residuo dispari lo scorre
      // `leftoverScroll`, che esiste apposta.
      r.on("started", () => {
        if (r.manager?.viewSettings) r.manager.viewSettings.forceEvenPages = false;
      });
      // Le ancore delle pagine di carta si spengono PRIMA che il capitolo
      // venga impaginato: `content` gira a documento caricato e a misura
      // non ancora presa, quindi non c'e' niente da reimpaginare dopo — e
      // non si rientra in epub.js mentre monta, che e' la lezione che il
      // ritaglio dell'avanzo ha gia' pagato.
      function preparaTesto(contents) {
        const doc=contents.document;
        // La sillabazione nasce dalla lingua, e parecchi capitoli non la
        // dichiarano nemmeno quando il libro la dichiara nel suo indice:
        // qui gliela si presta. Tocca un attributo di <html>, non la
        // struttura, quindi i CFI salvati non si muovono di un pelo.
        if (linguaRef.current) {
          const el = doc.documentElement;
          if (!el.getAttribute("lang")) el.setAttribute("lang", linguaRef.current);
          if (!el.getAttribute("xml:lang")) {
            try { el.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:lang", linguaRef.current); }
            catch { /* documento che non vuole il namespace: basta `lang` */ }
          }
        }
        const foglioFont = importDelFont(live.current.settings.font);
        if (foglioFont) {
          try { contents.addStylesheetCss(foglioFont, "bc-font"); } catch { /* offline: fallback serif */ }
        }
      }
      r.hooks.content.register((contents, _rendition, anteprima) => {
        spegniVuoti(contents?.document);
        // Il paragrafo si segna UNA volta sola, e qui si sceglie come.
        // «Staccati» toglie il rientro che il libro si porta dietro e mette
        // il respiro al suo posto; «rientrati» — quel che il libro dice —
        // toglie invece lo stacco di troppo dove il rientro c'e' gia'; e
        // «come nel libro» non tocca niente. Si decide per DOCUMENTO e non
        // una volta per libro apposta: il frontespizio quasi mai rientra, e
        // li' lo stacco e' l'unico segnale che ha — deve restare.
        curaParagrafi(contents?.document, s.paragrafi);
        // e la scena che certi ePub si portano dentro — il libro finto
        // dipinto dietro il testo di ogni capitolo: la carta e' del tema
        spegniScenografia(contents?.document);
        if(anteprima===true)preparaTesto(contents);
      });
      applyStyles(r, s);

      r.on("relocated", (loc) => {
        const st = live.current;
        // una voltata e' la prova che qualcuno sta leggendo: e' da qui che
        // lo schermo si guadagna un altro quarto d'ora di veglia
        aliveRef.current?.();
        voceVista.current?.();
        st.cfi = loc.start.cfi;
        setCfiMenu(st.cfi);
        st.href = loc.start.href;
        // l'ancora segue solo le pagine scelte dal lettore: quelle rese da un
        // reimpaginamento sono un ripiego e non devono diventare il nuovo "li'"
        if (reflowing.current) reflowing.current = false;
        else anchor.current = loc.start.cfi;
        if (st.locReady) {
          const p = eb.locations.percentageFromCfi(loc.start.cfi);
          if (Number.isFinite(p)) {
            st.progress = p;
            setProgressUi(p);
          }
          // il tratto dall'ultima posizione: secondi e location avanzate.
          // Un reimpaginamento riatterra sulla stessa location (zero
          // avanzate) e non conta; il cursore salta troppo e non conta
          const qui = eb.locations.locationFromCfi(loc.start.cfi);
          if (Number.isFinite(qui) && qui >= 0) {
            const ora = Date.now();
            const pr = passoRef.current;
            if (pr.t != null && pr.loc != null) {
              const dopo = aggiornaPasso(pr.rec, (ora - pr.t) / 1000, qui - pr.loc);
              if (dopo !== pr.rec) {
                pr.rec = dopo;
                scriviPasso(book.id, dopo);
              }
            }
            pr.t = ora;
            pr.loc = qui;
          }
        }
        if (loc.atEnd) {
          setStatus(book.id, "read");
          setEndCard((v) => (v === null ? "shown" : v));
        }
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(flush, 1500);
      });

      r.on("layout", (layout) => setPages(layout.divisor > 1 ? 2 : 1));

      r.on("selected", (cfiRange, contents) => {
        const sel = contents.window.getSelection();
        const text = sel?.toString() || "";
        // il paragrafo attorno si prende ora: al tocco sul menu la selezione
        // e' gia' sparita, e all'Oracolo serve il contesto, non la frase sola
        if (text.trim()) setSelMenu({ cfi: cfiRange, text, context: contextAround(sel) });
      });

      r.on("rendered", (_section, view) => {
        const doc = view?.contents?.document;
        if (!doc) return;
        preparaTesto(view.contents);
        // Su touch il cambio pagina nasce da qui, non da bottoni sovrapposti:
        // quelli intercettavano il tocco prolungato e rendevano impossibile
        // selezionare una parola nelle fasce laterali.
        markTerms(view);
        // LE NOTE SI LEGGONO SUL POSTO: epub.js su un rimando salterebbe
        // alla pagina delle note in fondo al libro — il segno si sposta e
        // tornare indietro è un'impresa. Qui non ci si muove affatto: la
        // nota arriva in una scheda, chiusa la scheda sei dove eri.
        // epub.js aggancia il suo salto su `onclick`: si riscrive quello,
        // sullo stesso gancio, e i collegamenti veri (indice, rimandi a
        // capitoli) restano a epub.js come prima.
        for (const a of doc.querySelectorAll("a[href]")) {
          if (!eNotaRef(infoRimando(a))) continue;
          a.onclick = () => {
            apriNotaRef.current(a.getAttribute("href") || "", doc, view.section?.href || "");
            return false;
          };
        }
        // IL DITO NON PASSA SEMPRE DAL `click`.
        //
        // Segnalato dal lettore sul tablet: toccando il testo non succedeva
        // NIENTE — ne' la voltata ne' le barre che si nascondono. Qui su
        // Chromium, col tocco vero, funziona in ogni combinazione (pagina
        // singola, doppia, a schermo intero, in mezzo a un capitolo): il
        // `click` sintetizzato dopo il tocco e' un favore che il motore fa,
        // non una garanzia, e dentro un iframe traslato di trentamila
        // pixel — quello delle colonne di epub.js — puo' non arrivare mai.
        //
        // Allora il tocco si serve DA SE': `touchend` e' l'evento che il
        // dito alza davvero. Le soglie tengono fuori quello che tocco non
        // e': un trascinamento (piu' di MOSSA px) e una pressione lunga
        // (piu' di PRESSIONE ms), che e' come si seleziona una parola.
        //
        // E i due eventi non devono servire lo stesso tocco due volte, o le
        // barre si nasconderebbero e ricomparirebbero nello stesso gesto:
        // servito dal dito, il `click` che segue si lascia cadere.
        let giu = null;
        const selezione = () => {
          try { return view.contents.window.getSelection(); } catch { return null; }
        };
        const tocco = (bersaglio, x, y) => {
          if (bersaglio?.closest?.("a")) return;
          // LA SELEZIONE NON HA VOCE IN CAPITOLO SUL TOCCO BREVE, e la
          // ragione l'ha detta il lettore in una riga: «tanto per la
          // selezione del testo e del dizionario devo tenere premuto».
          //
          // Qui c'e' stato un difetto lungo quattro segnalazioni. Prima la
          // riga era `if (sel.toString()) return` — «se c'e' una selezione
          // questo tocco non e' per noi» — ragionevole guardando Chromium,
          // dove un tocco breve sul testo non seleziona niente. Su Firefox
          // Android invece toccare del testo una selezione la CREA, quindi
          // si usciva sempre, e per sempre, perche' quella selezione
          // restava li'. (Il «a due pagine bastava cliccare al centro» che
          // ha sbloccato la diagnosi: li' il centro dello schermo e' il
          // corridoio fra le colonne, spazio vuoto, niente da selezionare.)
          // Poi la domanda e' stata portata al passato — «c'era una
          // selezione PRIMA che il dito si posasse?» — che curava il caso
          // ma teneva in piedi un ramo dove il tocco poteva ancora morire.
          //
          // Adesso non c'e' nessun ramo: **un tocco breve fa sempre
          // qualcosa**, e cio' che fa lo dice solo DOVE cade — ai bordi la
          // pagina volta, altrove le barre vanno e vengono. Si puo' perche'
          // selezionare vuole la pressione lunga, che `scattato` scarta
          // gia' prima di arrivare qui (`PRESSIONE`, 500ms) insieme al
          // trascinamento (`MOSSA`, 12px): il gesto della selezione e
          // quello del tocco non si incontrano mai.
          //
          // Restano fuori tre cose, e sono tutte VISIBILI sotto il dito, non
          // stati invisibili: un collegamento (sopra), un termine segnato
          // del glossario e un rimando di nota. Chi non li vuole ha la
          // levetta «Segna i termini della saga».
          //
          // Quel che il browser si e' selezionato da solo si disfa, o il
          // lettore si ritroverebbe le maniglie di selezione addosso a ogni
          // tocco.
          const sel = selezione();
          if (sel?.toString()) { try { sel.removeAllRanges(); } catch { /* selezione non disfabile */ } }
          const ix = termsRef.current;
          if (ix) {
            const hit = termAt(doc, x, y, ix);
            if (hit) return openTerm(hit);
          }
          const lore = loreRef.current;
          if (lore) {
            const c = caretAt(doc, x, y);
            const href = (view.section?.href || "").split("#")[0];
            const segnati = new Set(
              [...(markedRef.current.get(href) || [])].filter((k) => k.startsWith("lore:")).map((k) => k.slice(5))
            );
            const nome = c && nomeSottoIlDito(c.node.nodeValue, c.offset, lore, minuscoleRef.current.get(href), segnati);
            if (nome) return openNome(nome);
          }
          // l'asterisco è un bersaglio da pochi pixel, e pretendere il
          // tocco esatto su un tablet è pretendere una mira che non c'è
          // (segnalato: «come mai non riesco a cliccare l'asterisco?»):
          // un tocco caduto a un soffio da un rimando è per il rimando,
          // non per la voltata
          const vicino = piuVicina(
            [...doc.querySelectorAll("a[href]")]
              .filter((el) => eNotaRef(infoRimando(el)))
              .map((el) => {
                const rc = el.getBoundingClientRect();
                return { left: rc.left, top: rc.top, right: rc.right, bottom: rc.bottom, href: el.getAttribute("href") || "" };
              }),
            x,
            y
          );
          if (vicino) return apriNotaRef.current(vicino.href, doc, view.section?.href || "");
          // dentro il capitolo le coordinate vivono nello spazio delle
          // colonne, largo quanto tutto il testo: vanno riportate allo
          // schermo, dove le fasce sono le stesse del bordo del libro
          const xSchermo = (view.contents.window.frameElement?.getBoundingClientRect().left ?? 0) + x;
          const dir = direzioneBordo(xSchermo, window.innerWidth, { verticale: live.current.settings.flow === "scrolled" });
          if (dir && !live.current.panel && !live.current.selMenu) return turnRef.current(dir > 0 ? "next" : "prev");
          let rel = null;
          if (isTouch() && live.current.settings.flow !== "scrolled") {
            const frameEl = view.contents.window.frameElement;
            if (frameEl && window.innerWidth) rel = (frameEl.getBoundingClientRect().left + x) / window.innerWidth;
          }
          // LA MAPPA SI APRE DAL TOCCO SU DI LEI, MA I BORDI VOLTANO ANCORA:
          // una mappa a tutta pagina copre anche le fasce della voltata, e
          // se il tocco li' aprisse la tavola non ci sarebbe piu' modo di
          // passare oltre. Sopra un'immagine le fasce si stringono
          // (`BORDO_TAVOLA` in lib/tavola.js), non spariscono.
          const im = immagineDaIngrandire(bersaglio, doc.baseURI);
          const scelta = sceltaDelTocco(rel, !!im, TAP_PREV, TAP_NEXT);
          if (scelta === "prev") return turnRef.current("prev");
          if (scelta === "next") return turnRef.current("next");
          if (scelta === "tavola") return setTavola(im);
          setChrome((v) => !v);
        };
        // TRE CANALI PER LO STESSO GESTO, e il primo che arriva vince.
        //
        // Il lettore ha segnalato due volte che toccando il testo non
        // succede niente, e qui su Chromium — tocco vero, pagina singola,
        // in piedi e sdraiato — succede sempre. Non e' una cosa che si
        // indovina: si copre. `pointerup` e' l'evento unificato dei
        // browser moderni, `touchend` quello del dito, `click` quello che
        // il motore sintetizza dopo — e quel terzo e' un favore, non una
        // garanzia. Basta che ne arrivi UNO.
        //
        // Il guardiano e' l'ora dell'ultimo servito: gli altri due, che
        // per lo stesso gesto arrivano subito dopo, si lasciano cadere. Se
        // saltasse, un tocco solo nasconderebbe e rimostrerebbe le barre
        // nello stesso gesto — cioe' di nuovo «non succede niente».
        const scattato = (bersaglio, x, y, partenza) => {
          if (!partenza) return;
          if (Math.abs(x - partenza.x) > MOSSA || Math.abs(y - partenza.y) > MOSSA || Date.now() - partenza.quando > PRESSIONE) {
            // Anche dopo una selezione il browser puo' emettere un click.
            ditoRef.current = Date.now();
            return;
          }
          if (Date.now() - ditoRef.current < DOPPIONE) return;
          ditoRef.current = Date.now();
          tocco(bersaglio, x, y);
        };
        doc.addEventListener(
          "pointerdown",
          (e) => {
            segnoRef.current?.();
            if (e.isPrimary === false) return;
            giu = { x: e.clientX, y: e.clientY, quando: Date.now() };
          },
          { passive: true }
        );
        doc.addEventListener(
          "pointerup",
          (e) => {
            const p = giu;
            giu = null;
            if (e.isPrimary === false) return;
            scattato(e.target, e.clientX, e.clientY, p);
          },
          { passive: true }
        );
        doc.addEventListener(
          "touchstart",
          (e) => {
            if (e.touches.length !== 1) { giu = null; return; }
            // il `pointerdown` di solito e' gia' passato: si tiene il piu'
            // vecchio dei due, che e' quello dove il dito si e' posato
            giu = giu || { x: e.touches[0].clientX, y: e.touches[0].clientY, quando: Date.now() };
          },
          { passive: true }
        );
        doc.addEventListener(
          "touchend",
          (e) => {
            const p = giu;
            giu = null;
            if (e.changedTouches.length !== 1) return;
            const t = e.changedTouches[0];
            scattato(t.target || e.target, t.clientX, t.clientY, p);
          },
          { passive: true }
        );
        doc.addEventListener("click", (e) => {
          if (Date.now() - ditoRef.current < DOPPIONE) return;
          ditoRef.current = Date.now();
          tocco(e.target, e.clientX, e.clientY);
        });
        // La rotellina volta la pagina col mouse. In pagine impaginate
        // l'iframe non scorre, quindi il gesto e' libero — e a differenza di
        // un click non ruba niente alla selezione.
        if (!isTouch()) {
          let ultimo = 0;
          doc.addEventListener(
            "wheel",
            (e) => {
              segnoRef.current?.();
              if (live.current.settings.flow === "scrolled") return muovi();
              if (Math.abs(e.deltaY) < 4) return;
              const ora = Date.now();
              if (ora - ultimo < 300) return;
              ultimo = ora;
              turnRef.current(e.deltaY > 0 ? "next" : "prev");
            },
            { passive: true }
          );
        }
        // sfogliare col dito come su carta: soglie strette per non rubare
        // il gesto alla selezione del testo o allo scroll verticale
        let sw = null;
        doc.addEventListener(
          "touchstart",
          (e) => {
            if(sw?.presa) cartaRef.current?.annulla();
            sw = e.touches.length === 1
              ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), escluso: !!e.target.closest?.("a,button,input,textarea") }
              : null;
          },
          { passive: true }
        );
        doc.addEventListener("touchcancel", () => { if(sw?.presa)cartaRef.current?.annulla(); sw = null; }, { passive: true });
        // a scorrimento il dito che scorre e' la voltata
        doc.addEventListener(
          "touchmove",
          (e) => {
            if (live.current.settings.flow === "scrolled") return muovi();
            if(!sw || sw.escluso || !cartaRef.current || e.touches.length!==1)return;
            if(view.contents.window.getSelection()?.toString())return;
            const y=view.contents.window.frameElement?.getBoundingClientRect().top || 0;
            presaRef.current(sw,e.touches[0],y);
            if(sw.presa)giu=null;
          },
          { passive: true }
        );
        doc.addEventListener(
          "touchend",
          (e) => {
            const s0 = sw;
            sw = null;
            if (!s0 || live.current.settings.flow === "scrolled") return;
            if(s0.presa){
              if(view.contents.window.getSelection()?.toString())cartaRef.current?.annulla();
              else {
                if(e.changedTouches[0])presaRef.current(s0,e.changedTouches[0],view.contents.window.frameElement?.getBoundingClientRect().top||0);
                terminaPresa(s0);
              }
              return;
            }
            const selNow = view.contents.window.getSelection();
            if (selNow && selNow.toString()) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - s0.x;
            const dy = t.clientY - s0.y;
            if (Date.now() - s0.t > 600 || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
            turnRef.current(dx < 0 ? "next" : "prev");
          },
          { passive: true }
        );
      });

      r.on("keydown", (e) => {
        segnoRef.current?.();
        if (e.key === "ArrowRight") turnRef.current("next");
        if (e.key === "ArrowLeft") turnRef.current("prev");
      });

      // Il capitolo si impagina col font di ripiego e solo dopo arriva
      // quello vero: le misure cambiano, epub.js ricolloca dal pixel e il
      // punto chiesto scivola indietro di una-due pagine — che poi venivano
      // risalvate come "ultima pagina letta". Finche' il lettore non sfoglia
      // il punto buono resta quello chiesto: ci si torna sopra quando le
      // misure si sono assestate.
      moved.current = false;
      fixTimers.current.forEach(clearTimeout);
      const target = live.current.cfi;
      avanzoPronto.current = false;
      // UN CFI STORTO ESPLODE IN MODO SINCRONO, E COSI' SCAVALCA IL `catch`.
      // E' la stessa trappola gia' presa in `ripassaImpronte`: `display` non
      // torna una promessa rifiutata, LANCIA mentre la analizza, quindi il
      // `.catch` qui sotto non si attaccava nemmeno. L'errore risaliva fino
      // al giro che apre il libro e il lettore si vedeva «questo tomo non si
      // lascia aprire… il file potrebbe essere danneggiato»: un romanzo
      // perfettamente sano dichiarato rotto per colpa di un segnalibro, con
      // l'unica via d'uscita di cancellare il libro e reimportarlo. Il giro
      // per `Promise.resolve()` fa diventare rifiuto anche lo scoppio
      // sincrono, e da li' in poi c'e' un solo modo di fallire da gestire.
      Promise.resolve()
        .then(() => r.display(target || undefined))
        .catch(() => {
          // non si e' potuto tornare dov'era — il CFI e' ben formato ma
          // parla di un pezzo che il libro non ha piu'. Si ripiega
          // sull'ultimo segnalibro se c'e', e solo in mancanza di quello
          // sulla prima pagina; il segno salvato resta intatto e il lettore
          // lo viene a sapere.
          if (target) {
            segnoDaTenere.current = target;
            setRitornoFallito(true);
          }
          // il segnalibro puo' ESSERE il punto che ha appena fallito: se il
          // segno era malformato ci siamo gia' ripiegati sopra piu' su.
          // Riproporlo qui vorrebbe dire farlo fallire una seconda volta,
          // e quella seconda non la prende nessuno — il rifiuto uscirebbe
          // da questa catena e il libro non si aprirebbe affatto.
          const alt = ripiego.current && ripiego.current !== target ? ripiego.current : null;
          setDaSegnalibro(!!alt);
          return Promise.resolve()
            .then(() => r.display(alt || undefined))
            .catch(() => r.display());
        })
        .then(() => {
          if (rendRef.current !== r) return setStatusUi("ready");
          // solo ADESSO epub.js e' fermo: la misura dell'avanzo puo'
          // entrare senza trovarlo a meta' del montaggio. E la candela
          // resta accesa finche' il ritaglio non ha fatto il suo giro:
          // altrimenti la pagina compare lunga e si riassesta sotto gli
          // occhi del lettore — un'apertura che si corregge da sola.
          avanzoPronto.current = true;
          clearTimeout(prontoTimer.current);
          prontoTimer.current = setTimeout(() => {
            const ritagliato = rendRef.current === r && misuraAvanzoRef.current();
            if (!ritagliato) return setStatusUi("ready");
            prontoTimer.current = setTimeout(() => setStatusUi("ready"), 300);
            // col ritaglio ricordato la misura di solito conferma e basta: non
            // c'e' un reimpaginamento da aspettare. Se non conferma, si
            // ritaglia qui sotto la candela come prima
          }, ricordato != null ? 60 : 350);
          // e comunque, qualunque cosa succeda: passato questo tempo la
          // pagina si mostra. Un velo che resta e' peggio di una pagina
          // che si assesta sotto gli occhi.
          clearTimeout(sicurezzaTimer.current);
          sicurezzaTimer.current = setTimeout(() => setStatusUi("ready"), SICUREZZA_CANDELA);
        });
      if (target) {
        const fix = () => {
          if (moved.current || rendRef.current !== r) return;
          if (live.current.cfi === target) return;
          anchor.current = target;
          reflowing.current = true;
          clearTimeout(reflowTimer.current);
          reflowTimer.current = setTimeout(() => { reflowing.current = false; }, 1500);
          // stessa cura del primo `display`: uno scoppio sincrono qui
          // lascerebbe `reflowing` acceso per sempre
          Promise.resolve()
            .then(() => r.display(target))
            .catch(() => { reflowing.current = false; });
        };
        fixTimers.current = [setTimeout(fix, 1500), setTimeout(fix, 3500)];
      }

      getHighlights(book.id).forEach((h) => addAnnotation(r, h));
    },
    [addAnnotation, applyStyles, book.id, flush]
  );

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const misura = (apertura.current = misuraApertura("epub", book.id));
        misura.tappa("codice");
        const blob = await getFile(book.id);
        if (!blob) throw new Error("file mancante");
        misura.tappa("byte");
        const { default: ePub } = await import("epubjs");
        const eb = ePub(await blob.arrayBuffer());
        epubRef.current = eb;
        await eb.ready;
        if (dead) return;
        misura.tappa("libro", { kb: Math.round((blob.size || 0) / 1024) });
        const lang = (eb.packaging?.metadata?.language || "").slice(0, 2).toLowerCase();
        langRef.current = lang || "en";
        // non basta che il libro dichiari la lingua: serve che il browser
        // sappia sillabarla, e quello si misura sul posto
        const dichiarata = /^[a-z]{2}$/.test(lang) ? lang : null;
        linguaRef.current = dichiarata && sillaba(dichiarata) ? dichiarata : null;
        setLingua({ dichiarata, sillababile: !!linguaRef.current });
        eb.loaded.navigation.then(
          (nav) => !dead && setToc(indiceNellaSpina(flattenToc(nav.toc), eb.packaging?.navPath || eb.packaging?.ncxPath, (h) => !!eb.spine.get(h)))
        );
        // IL RIPIEGO E' L'ULTIMO SEGNALIBRO, non la prima pagina. Passa dal
        // solito controllo: un segnalibro storto e' storto come ogni altro
        // CFI, e darlo a epub.js farebbe scoppiare l'apertura allo stesso
        // modo. La mira per il ripiego si tiene qui perche' serve anche al
        // `catch` del `display`, che sta dentro `makeRendition`.
        const s = ultimoSegnalibro(getMarks(book.id));
        ripiego.current = s && cfiLeggibile(ePub.CFI, s) ? s : null;
        ePubCFI.current = ePub.CFI;
        // IL FILE DEL KINDLE E' QUELLO DEL NAS, mai ricucito: se il file di
        // qui lo e' (e non e' lo stesso file, che il NAS puo' avere preso
        // dall'app), i capitoli di KOReader sono quelli di prima
        fileKindle.current = null;
        const suFile = Promise.all([improntaDelFile(blob), import("../lib/unisciEpub.js").then((m) => m.cucitureDi(blob))])
          .then(([impronta, mappa]) => {
            const f = { impronta, mappa };
            if (!dead) fileKindle.current = f;
            return f;
          })
          .catch(() => null);
        // IL PUNTO DEL KINDLE (`kosync.js`), se e' piu' nuovo della lettura
        // di qui: l'xpointer si traduce sul suo capitolo, con un tetto. Si
        // dice sempre da dove si riprende, e se non si ritrova
        const dalKindle = storico || (!startCfi && puntoKoreader(book.id, getLetturaAt(book.id)));
        if (dalKindle) {
          if (!storico) dimenticaPuntoKoreader(book.id);
          const f = await conAttesa(suFile, ATTESA).catch(() => null);
          const mappa = suturePer(f, dalKindle.documento);
          const t = await conAttesa(cfiDaXpointer(eb, dalKindle.xp, ePub.CFI, mappa), ATTESA).catch(() => null);
          if (dead) return;
          const da = storico ? "questo segno salvato" : dalKindle.dispositivo || "Kindle";
          if (t?.cfi && cfiLeggibile(ePub.CFI, t.cfi)) {
            live.current.cfi = t.cfi;
            // il punto e' del Kindle, e la sua ora e' gia' quella della
            // lettura (`applicaDalKindle`): si tiene senza timbrare, o si
            // rimanderebbe indietro come piu' nuovo
            if (storico) {
              live.current.progress = storico.percentuale;
              dimenticaPuntoKoreader(book.id);
            } else setCfi(book.id, t.cfi, false);
            notify?.(t.vicino ? `Riprendo vicino al punto raggiunto su ${da}` : `Riprendo dal punto raggiunto su ${da}`);
          } else notify?.(`Il punto raggiunto su ${da} non si ritrova in questo libro: riprendo da quello di qui`);
        }
        // il segno si controlla PRIMA di darlo a epub.js: uno storto non si
        // puo' prendere, si puo' solo non consegnare (vedi `cfiLeggibile`)
        if (live.current.cfi && !cfiLeggibile(ePub.CFI, live.current.cfi)) {
          segnoDaTenere.current = live.current.cfi;
          live.current.cfi = ripiego.current;
          setRitornoFallito(true);
          setDaSegnalibro(!!ripiego.current);
        } else if (!live.current.cfi && ripiego.current) {
          // mai letto qui, o il segno e' andato perduto per strada: un
          // segnalibro c'e', e vale piu' della prima pagina. Non e' un
          // guasto, quindi non si annuncia niente.
          live.current.cfi = ripiego.current;
        }
        makeRendition(live.current.settings);
        // LE EVIDENZIAZIONI DEL KINDLE (`noteKindle.js`) aspettano il loro
        // CFI: due xpointer si traducono qui, col libro in mano, senza
        // fermare l'apertura. Una che non si ritrova resta col suo testo
        const dalKindleHl = getHighlights(book.id).filter(daTradurre);
        if (dalKindleHl.length)
          (async () => {
            const f = await conAttesa(suFile, ATTESA).catch(() => null);
            const fatte = [];
            for (const h of dalKindleHl) {
              if (dead) return;
              const cfi = await conAttesa(cfiDiUnPasso(eb, h.kindle.xp0, h.kindle.xp1, ePub.CFI, suturePer(f, h.kindle.doc)), ATTESA).catch(() => null);
              if (cfi && cfiLeggibile(ePub.CFI, cfi)) fatte.push({ ...h, cfi });
            }
            if (dead || !fatte.length) return;
            const dopo = cambiaEvidenziazioni(book.id, aggiorna(fatte));
            setHls(dopo);
            const r = rendRef.current;
            if (r) for (const h of dopo) if (fatte.some((x) => x.id === h.id && x.cfi === h.cfi)) addAnnotation(r, h);
          })();
        // anche la misura salvata si aspetta con un tetto: da qui in giu' c'e'
        // tutto quel che accende la percentuale, e un'attesa senza fondo qui
        // lascerebbe «misuro le pagine…» acceso per sempre come prima —
        // soltanto un passo piu' su. Chi non risponde vale «non ce l'ho»:
        // rimisurare si puo' sempre.
        // e la misura dev'essere di QUESTO file (`lib/misuraSalvata.js`)
        const cached = misuraBuona(await conAttesa(getAux(`loc_${book.id}`), ATTESA).catch(() => null), blob.size);
        if (dead) return;
        // una misura salvata che non si lascia rileggere non deve portarsi
        // via il libro: si butta e si rifa' (`load` fa `JSON.parse`, e una
        // scrittura troncata basterebbe a far scoppiare l'apertura)
        let misurato = false;
        if (cached) {
          try {
            eb.locations.load(cached);
            misurato = true;
          } catch {
            /* misura andata a male: si rifa' */
          }
        }
        if (!misurato) {
          const misura = await misuraPagine(eb);
          if (dead) return;
          eb.locations.load(misura.locations);
          // una misura MONCA si usa e non si scrive: il capitolo che oggi
          // non si e' lasciato leggere non deve restare non misurato per
          // sempre — e quella vuota non si scrive di sicuro
          if (misura.intera) putAux(`loc_${book.id}`, misuraDaSalvare(eb.locations.save(), blob.size));
        }
        if (dead) return;
        // e se non c'e' proprio niente da contare, lo si DICE: un lavoro
        // finito male non puo' continuare a dire che sta lavorando
        const misurate = eb.locations.length() > 0;
        setPagineMute(!misurate);
        live.current.locReady = misurate;
        setLocReady(misurate);
        // la misura stantia dell'apertura si riprende QUI, sotto la
        // candela ancora accesa: il lettore non vede nessuno scatto
        if (scartoRiquadro() >= 8) {
          relayout(anchor.current || live.current.cfi);
          chiediAvanzo(400);
        }
        // e un secondo sguardo poco dopo: le barre di Android possono
        // rientrare anche a candela già spenta, senza che il riquadro
        // cambi — l'osservatore lì non vede niente, questo sì
        setTimeout(() => {
          if (dead || scartoRiquadro() < 8) return;
          relayout(anchor.current || live.current.cfi);
          chiediAvanzo(400);
        }, 2500);
        // LO STANDARD (il testo copre la pagina) NON STA PIU' SULLA STRADA
        // DELL'APERTURA: prima il verdetto si prendeva PRIMA di rendere,
        // e sulla prima apertura voleva dire leggere tutto il libro con
        // la candela accesa (segnalato: «come mai ci mette così tanto ad
        // aprire il tomo?»). Ora la pagina compare subito e il controllo
        // gira dietro, SU UN'ISTANZA USA-E-GETTA — caricare e scaricare i
        // capitoli dell'istanza che sta rendendo le tirerebbe il tappeto.
        // Se c'è da ricucire un libro senza segni, si ricuce e si riapre:
        // la candela torna un attimo, una volta nella vita del libro.
        (async () => {
          let ebScan = null;
          try {
            let salute = await saluteInCache(book.id, blob.size);
            if (!salute) {
              ebScan = ePub(await blob.arrayBuffer());
              await ebScan.ready;
              salute = await controllaSpezzatura(book.id, ebScan, blob.size);
            }
            if (dead || !salute || !daRicucire(salute)) return;
            if (conSegni(book.id)) {
              if (!salute.taciuto) setCucitura("offri");
              return;
            }
            const r = await ricuciLibro(book.id, blob);
            if (!r?.blob || dead) return;
            notify?.("Questo libro era spezzato: l'ho ricucito 🪡");
            saltaPct.current = live.current.progress || 0;
            setStatusUi("loading");
            setGiro((g) => g + 1);
          } catch {
            /* un controllo che fallisce non tocca la lettura */
          } finally {
            try { ebScan?.destroy(); } catch { /* già chiuso */ }
          }
        })();
        if (live.current.cfi) {
          const p = eb.locations.percentageFromCfi(live.current.cfi);
          if (Number.isFinite(p)) {
            live.current.progress = p;
            setProgressUi(p);
          }
        }
        // il segno rimesso dopo una ricucitura: il CFI vecchio parlava di
        // file che non esistono più, la percentuale invece è del romanzo.
        // NON si salta subito: epub.js sta ancora montando la prima
        // display, e rientrargli adesso è la trappola già pagata
        // dall'avanzo — si aspetta che l'approdo si sia assestato.
        if (saltaPct.current != null) {
          const pct = Math.min(Math.max(saltaPct.current, 0), 0.999);
          saltaPct.current = null;
          let dove = eb.locations.cfiFromPercentage(pct);
          // `cfiFromPercentage` torna un CFI A INTERVALLO (con la virgola),
          // e `display` su quello non si muove: si ripiega sul suo inizio
          try {
            const c = new ePub.CFI(dove);
            c.collapse(true);
            dove = c.toString();
          } catch { /* già un punto */ }
          // L'ANCORA SI SPOSTA SUBITO, prima ancora del salto: il ritaglio
          // dell'avanzo era già in coda col suo reimpaginamento, e
          // atterrando sull'ancora vecchia (l'inizio) si rimangiava il
          // salto un attimo dopo. Con l'ancora già sul segno, qualunque
          // reimpaginamento successivo atterra lì da solo.
          // `-1` e' il modo di `cfiFromLocation` di dire «non ho pagine»:
          // e' un numero, quindi passa per vero, e da quando una misura puo'
          // uscire vuota quel caso si raggiunge davvero
          if (dove && dove !== -1) {
            anchor.current = dove;
            live.current.cfi = dove;
            // atterraggio RIPETUTO, come al confine di capitolo: la prima
            // display puo' venire assorbita dall'assestamento del montaggio
            for (const ritardo of [1200, 2400]) {
              setTimeout(() => {
                try { goTo(dove); } catch { /* il libro resta apribile */ }
              }, ritardo);
            }
          }
        }
      } catch {
        if (!dead) setStatusUi("error");
      }
    })();

    const onVis = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onKey = (e) => {
      if (e.key !== "Escape" && e.target?.closest?.("select, input, textarea")) return;
      if (e.key === "Escape") {
        if (live.current.tavola) setTavola(null);
        else if (live.current.selMenu) setSelMenu(null);
        else if (live.current.panel) setPanel(null);
        else handleClose();
      }
      // scrivendo in un campo (ricerca, chiave dell'Oracolo, cursore) le
      // frecce muovono il cursore, non il libro
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      // con la tavola aperta la pagina dietro non si volta: tornando al
      // libro la si ritroverebbe spostata senza averla vista andare
      if (live.current.tavola || live.current.panel) return;
      if (e.key === "ArrowRight") turnRef.current("next");
      if (e.key === "ArrowLeft") turnRef.current("prev");
    };
    // IL TASTO INDIETRO DEL DISPOSITIVO, che App ci gira: stessa fila
    // dell'Escape — prima il menu della selezione, poi il pannello, e solo
    // quando non c'e' piu' niente sopra si chiude il libro, dalla porta di
    // sempre, o il punto di lettura non verrebbe salvato. `true` significa
    // «l'ho chiuso io e il libro resta aperto»: la' fuori serve a sapere
    // che la guardia va rimessa, perche' qui dentro non e' cambiato niente
    // che faccia rifare un giro ad App. Le mire su `live` sono gia' in
    // pari a ogni render, quindi questa funzione si registra una volta
    // sola e legge sempre lo stato di adesso.
    if (indietro) {
      indietro.current = () => {
        if (live.current.tavola) { setTavola(null); return true; }
        if (live.current.selMenu) { setSelMenu(null); return true; }
        if (live.current.panel) { setPanel(null); return true; }
        handleClose();
        return false;
      };
    }
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("beforeunload", flush);
    window.addEventListener("keydown", onKey);
    return () => {
      dead = true;
      if (indietro) indietro.current = null;
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("keydown", onKey);
      clearTimeout(saveTimer.current);
      clearTimeout(reflowTimer.current);
      clearTimeout(avanzoTimer.current);
      clearTimeout(prontoTimer.current);
      clearTimeout(sicurezzaTimer.current);
      fixTimers.current.forEach(clearTimeout);
      flush();
      try { rendRef.current?.destroy(); } catch { /* già distrutto */ }
      try { epubRef.current?.destroy(); } catch { /* già distrutto */ }
    };
    // `giro` cresce solo quando una ricucitura ha riscritto i byte: il
    // libro si riapre da capo su quelli nuovi
  }, [giro]); // eslint-disable-line react-hooks/exhaustive-deps

  const marginSeen = useRef(settings.margin);
  useEffect(() => {
    if (marginSeen.current === settings.margin) return;
    marginSeen.current = settings.margin;
    relayout(anchor.current || live.current.cfi);
    chiediAvanzo(500);
  }, [settings.margin, relayout, chiediAvanzo]);

  // lo schermo che gira cambia l'altezza della colonna, quindi l'avanzo di
  // prima non vale piu'. Il reimpaginamento lo fa gia' epub.js da solo: qui
  // si aspetta che abbia finito e si rimisura sopra il suo risultato.
  useEffect(() => {
    // due colpi, non uno: se al primo epub.js non ha ancora rimisurato il
    // corpo, la misura torna quella di prima e il ritaglio resterebbe
    // tarato sullo schermo vecchio. Il secondo e' gratis quando il primo
    // ha gia' fatto centro — trova l'avanzo giusto e non tocca niente.
    let secondo = null;
    const onSize = () => {
      if (live.current.locReady && rendRef.current) assestaSottoIlVelo();
      chiediAvanzo(700);
      clearTimeout(secondo);
      secondo = setTimeout(() => chiediAvanzo(0), 1600);
    };
    window.addEventListener("resize", onSize);
    window.addEventListener("orientationchange", onSize);
    return () => {
      clearTimeout(secondo);
      window.removeEventListener("resize", onSize);
      window.removeEventListener("orientationchange", onSize);
    };
  }, [chiediAvanzo, assestaSottoIlVelo]);

  // IL RIQUADRO SI GUARDA DA SÉ. Il vecchio ResizeObserver decideva LUI
  // quando reimpaginare ed è stato tolto con la pulizia del reader; questo
  // non decide niente: nota solo che pagina e riquadro DIVERGONO (le barre
  // di sistema rientrate dopo l'apertura, uno schermo diviso) e riprende
  // la misura sotto il velo color carta — il lettore non deve vedere lo
  // scatto («sta cosa che fa uno scatto per aggiustarsi non mi piace»).
  // Mai durante il montaggio (regola dell'avanzo): prima delle locations
  // ci pensa il controllo sotto la candela.
  const roTimer = useRef(null);
  useEffect(() => {
    const el = viewerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // IL NOSTRO RITAGLIO NON È UN CAMBIO DI SCHERMO: l'avanzo riscrive il
    // margine del riquadro, l'osservatore lo sente come ogni altra misura e
    // rifaceva tutto il giro — un secondo reimpaginamento, e il velo su
    // mezzo secondo in più. Chi ritaglia reimpagina già da sé: qui si guarda
    // il riquadro da fuori, margini compresi, e se quello è fermo si tace.
    let fuori = `${el.clientWidth}x${el.clientHeight}`;
    const ro = new ResizeObserver(() => {
      const adesso = `${el.clientWidth}x${el.clientHeight}`;
      if (adesso === fuori) return;
      fuori = adesso;
      clearTimeout(roTimer.current);
      roTimer.current = setTimeout(() => {
        if (!live.current.locReady || !rendRef.current) return;
        if (scartoRiquadro() < 8) return;
        assestaSottoIlVelo();
        setTimeout(() => {
          avanzoDiQuestaMisura();
          relayout(anchor.current || live.current.cfi);
          chiediAvanzo(700);
        }, 110);
      }, 300);
    });
    ro.observe(el);
    return () => {
      clearTimeout(roTimer.current);
      ro.disconnect();
    };
  }, [scartoRiquadro, relayout, chiediAvanzo, assestaSottoIlVelo, avanzoDiQuestaMisura]);



  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    const onGira = () => setInPiedi(window.innerWidth < window.innerHeight);
    window.addEventListener("resize", onGira);
    window.addEventListener("orientationchange", onGira);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("resize", onGira);
      window.removeEventListener("orientationchange", onGira);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);


  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      rootRef.current?.requestFullscreen?.().catch(() => notify("Schermo intero non disponibile qui"));
    }
  }

  // LE DUE CURE DEL CONFINE — le sole rimesse dopo la pulizia, chieste
  // dal lettore («arrivando al capitolo nuovo mi salta l'ultima pagina,
  // e tornando indietro atterro tre pagine prima»). Tutto il resto della
  // voltata e' epub.js nudo.
  //
  // INDIETRO: il capitolo precedente non esiste piu' impaginato e va
  // ricostruito li' per li'; Firefox lo impagina col font di ripiego
  // mentre quello vero si carica, epub.js atterra sul fondo provvisorio
  // e il testo poi si allunga — restavi pagine prima dell'ultima. Si fa
  // la guardia alla LARGHEZZA del capitolo (le promesse dei font mentono:
  // chieste un attimo prima del layout giurano che e' tutto carico) e a
  // ogni crescita si ri-atterra sul fondo del capitolo giusto, allineato
  // alla facciata. Il lavoro sta sotto un velo color carta che cade a
  // misura ferma; ogni gesto del lettore uccide guardia e velo.
  const PASSO = 120;
  const assestamento = useRef(0);
  function aCapitoloAssestato(azione, scopri) {
    const gettone = ++assestamento.current;
    let sw0 = rendRef.current?.manager?.container?.scrollWidth || 0;
    let giri = 0;
    let stabile = 0;
    let confermato = false;
    let coperto = !!scopri;
    const fine = () => {
      if (coperto) {
        coperto = false;
        scopri();
      }
    };
    const ronda = () => {
      if (gettone !== assestamento.current) return fine();
      const cont = rendRef.current?.manager?.container;
      if (!cont) return fine();
      giri += 1;
      if (cont.scrollWidth !== sw0) {
        sw0 = cont.scrollWidth;
        stabile = 0;
        try { azione(); } catch { /* la vista puo' essere gia' sparita */ }
      } else {
        stabile += 1;
      }
      if (!confermato && stabile >= 2) {
        confermato = true;
        try { azione(); } catch { /* la vista puo' essere gia' sparita */ }
        fine();
      }
      if (giri < 20) setTimeout(ronda, PASSO);
      else fine();
    };
    setTimeout(ronda, PASSO);
  }

  // la vista montata (il manager ne tiene una): serve a capire se il
  // passo indietro sta per attraversare un confine
  function vistaCorrente() {
    let out = null;
    rendRef.current?.manager?.views?.forEach?.((v) => {
      if (v?.section) out = v;
    });
    return out;
  }

  // LA VOLTATA E' UNA DISSOLVENZA, chiesta dal lettore: il velo color
  // carta si alza (90ms), la pagina cambia sotto il velo pieno, e il velo
  // ricade in 300ms sulla pagina nuova. Cosi' il confine di capitolo —
  // che sotto il velo ci stava gia' per necessita' — e le voltate comuni
  // parlano la stessa lingua, e il confine non e' piu' un caso speciale:
  // lo si riconosce solo DOPO la voltata, dalla sezione cambiata, e li'
  // il velo resta su finche' la misura non si ferma. Un secondo tocco
  // durante l'attesa sbriga subito la voltata in coda: due tocchi svelti
  // valgono due pagine, nessuna si perde.
  // LA SVOLTA DELLA PAGINA, e perché stavolta si può fare.
  //
  // Il foglio animato di allora fotografava la pagina in un canvas a ogni
  // voltata, e quella fotografia era il costo che l'ha fatto togliere.
  // Oggi la fotografia la fa il BROWSER, sul compositore: le View
  // Transitions congelano lo stato vecchio e quello nuovo da sole, e a noi
  // resta solo da dire come il vecchio deve andarsene — una rotazione
  // attorno al dorso, che è la svolta di un foglio.
  //
  // Lo scorrimento laterale è stato provato e TOLTO su richiesta del
  // lettore («o fai l'effetto svolta pagina oppure niente»): non
  // rimetterlo. E lo scivolo non è nemmeno un ripiego onesto qui, perché
  // il lettore ha chiesto o la svolta o la dissolvenza di sempre.
  const svoltaViva = useRef(null);
  const svoltaGuardia = useRef(null);
  // il gettone della dissolvenza: l'ultimo gesto comanda
  const dissolvenza = useRef(0);
  // quanto ci mette il velo a coprire davvero. La transizione in CSS dura
  // 90ms: si aspetta un soffio in piu', o la pagina cambierebbe mentre il
  // velo e' ancora trasparente — cioe' a vista.
  const VELO_SU = 110;
  // oltre questo la svolta si considera persa e il reader torna a voltare
  // e basta: una pagina che non gira e' un peccato, una pagina che non
  // volta piu' e' un reader rotto
  const SVOLTA_GUARDIA = 1500;

  // `dopo` e' il lavoro che NON deve correre insieme alla piega:
  // `reportLocation` fa scattare `relocated`, che aggiorna lo stato e fa
  // ridisegnare React — e sul tablet quel lavoro occupava il filo
  // principale proprio nei 600ms dell'animazione, che usciva a scatti
  // (misurato: 4-5 fotogrammi al posto di 18, riprodotto al banco con la
  // CPU strozzata 8×). La pagina e' GIA' voltata quando la piega parte —
  // la fotografia nuova la fa il browser — quindi il conteggio puo'
  // aspettare la fine senza che nessuno se ne accorga.
  function laSvolta(r, dir, fai, dopo) {
    const doc = document;
    const radice = doc.documentElement;
    const subito = () => {
      fai();
      dopo?.();
    };
    // senza View Transitions (o con «meno animazioni» acceso nel sistema)
    // si volta e basta: niente effetto, nessun difetto
    if (typeof doc.startViewTransition !== "function" || riduciMovimento()) return subito();
    if (live.current.settings.svolta === "nessuna") return subito();
    // LA DISSOLVENZA NON FOTOGRAFA NIENTE, ed e' tutta la differenza.
    //
    // La spazzata e' bella e costa: le View Transitions fotografano la
    // pagina due volte — prima e dopo il cambio — e ognuna e' un'immagine
    // grande quanto lo schermo per la densita' dello schermo. Misurato col
    // processore strozzato sei volte: ~510ms di filo principale occupato
    // per voltata, contro i ~140 di una voltata nuda. Il tempo in piu' non
    // si vede come uno scatto dentro il movimento (quello corre sul
    // compositore) ma come un'ATTESA prima che il movimento cominci.
    //
    // Qui invece il velo color carta sale in un soffio, la pagina cambia
    // sotto di lui — l'attesa e' coperta, che e' esattamente il mestiere
    // di un velo — e poi scende piano. Nessuna fotografia, nessun tempo
    // in piu': la voltata costa quanto voltare.
    if (["dissolvenza","carta"].includes(live.current.settings.svolta)) {
      const mio = ++dissolvenza.current;
      setVelo(true);
      setTimeout(() => {
        // un gesto piu' recente comanda: due dissolvenze accavallate
        // lascerebbero il velo alzato sulla pagina sbagliata
        if (mio !== dissolvenza.current) return;
        subito();
        setVelo(false);
      }, VELO_SU);
      return;
    }
    // una voltata mentre l'altra gira: si fa senza effetto, o le due
    // fotografie si accavallano
    if (svoltaViva.current) return subito();
    radice.classList.add(dir === "next" ? "bc-volta-next" : "bc-volta-prev");
    const pulisci = () => {
      // puo' arrivarci due volte (la guardia E la promessa): il lavoro
      // rimandato deve girare una volta sola
      if (!svoltaViva.current) return;
      clearTimeout(svoltaGuardia.current);
      svoltaGuardia.current = null;
      svoltaViva.current = null;
      radice.classList.remove("bc-volta-next", "bc-volta-prev");
      dopo?.();
    };
    let vt;
    try {
      vt = doc.startViewTransition(fai);
    } catch {
      // la guardia di `pulisci` qui non aiuta (la transizione non e' mai
      // esistita): le classi appese si tolgono a mano
      radice.classList.remove("bc-volta-next", "bc-volta-prev");
      return subito();
    }
    svoltaViva.current = vt;
    // LA RETE DI SICUREZZA, e non e' pignoleria: se per qualunque ragione
    // la transizione non si chiude, senza questa il segnaposto resterebbe
    // occupato per sempre e da li' in poi OGNI voltata prenderebbe la
    // strada del «ne sta gia' girando una» — cioe' nessuna pagina
    // girerebbe mai piu'. E' successo davvero (vedi il commento sulla
    // coda di epub.js qui sotto).
    svoltaGuardia.current = setTimeout(pulisci, SVOLTA_GUARDIA);
    seguiTransizione(vt, pulisci);
  }

  // «meno animazioni» del sistema si rispetta: chi l'ha acceso ha le sue
  // ragioni, e una pagina che gira e' esattamente cio' che ha chiesto di
  // non vedere
  function riduciMovimento() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  const inAttesa = useRef(null);
  function step(r, dir, scopriCarta) {
    if (inAttesa.current) {
      const subito = inAttesa.current;
      inAttesa.current = null;
      subito();
    }

    // LA PAGINA SVOLTA DENTRO IL CAPITOLO, AL CONFINE RESTA IL VELO. Non
    // sono due lingue per capriccio: dentro il capitolo la pagina dopo è
    // già impaginata di fianco e la voltata è istantanea, quindi si può
    // far girare il foglio sopra a un risultato che non cambierà più; al
    // confine il capitolo si smonta e la misura balla finché non arrivano
    // i font, e far girare un foglio che poi si riassesta sotto gli occhi
    // è proprio il difetto che il velo era venuto a curare.
    //
    // L'AVANZO DI CARTA SI CHIEDE PER PRIMO. È il caso in cui epub.js
    // cederebbe il passo al capitolo dopo pur restando una striscia di
    // testo da leggere: `dentroIlCapitolo` risponde «no» — e ha ragione,
    // perché è la SUA domanda — ma quella striscia è carta di questo
    // capitolo, già impaginata di fianco, e svolta come tutte le altre.
    const resto = settings.svolta !== "nessuna" && dir === "next" ? leftoverScroll(r.manager) : 0;
    if (resto) {
      laSvolta(r, dir, () => {
        r.manager.scrollBy(resto, 0, true);
      }, () => r.reportLocation());
      return;
    }
    if (settings.svolta !== "nessuna" && dentroIlCapitolo(r.manager, dir)) {
      // LA VOLTATA QUI DENTRO NON PASSA DALLA CODA DI EPUB.JS, e non e'
      // una scorciatoia: e' l'unico modo che funzioni. `rendition.next()`
      // mette il lavoro in coda e la coda gira dentro un
      // `requestAnimationFrame`; ma `startViewTransition` SOSPENDE il
      // rendering finche' il suo callback non ha finito, quindi il rAF
      // non arriva mai, la coda non gira mai e la promessa non si chiude
      // mai. Uno stallo pulito: nessun errore, la prima pagina non gira e
      // da li' in poi non gira piu' niente.
      //
      // Dentro il capitolo `manager.next()` e' una riga sincrona — sposta
      // `scrollLeft` di una facciata — e `reportLocation` e' quello che
      // `rendition.next()` farebbe dopo. Si fa quello, dentro il
      // callback, e la transizione si chiude nello stesso istante.
      laSvolta(r, dir, () => {
        if (dir === "next") r.manager.next();
        else r.manager.prev();
      }, () => r.reportLocation());
      return;
    }

    const gettone = ++assestamento.current;
    const cala = () => {
      if(scopriCarta)scopriCarta();
      else if (gettone === assestamento.current) setVelo(false);
    };
    if(!scopriCarta)setVelo(true);
    const via = () => {
      inAttesa.current = null;
      if (gettone !== assestamento.current || rendRef.current !== r) return;
      volta();
    };
    inAttesa.current = via;
    if(scopriCarta)return via();
    // ANCHE IL CONFINE SVOLTA, ma il foglio scopre il VELO e non il
    // capitolo (chiesto dal lettore: «come mai la spazzata a volte funziona
    // e a volte no» → «provaci, ma senza lo scatto»).
    //
    // E il capitolo cambia DOPO che la spazzata e' finita, non durante.
    // Non e' prudenza: cambiare capitolo e' il lavoro piu' pesante che il
    // reader faccia — e' la stessa ragione per cui `reportLocation` si
    // rimanda a transizione chiusa — e farlo correre insieme all'animazione
    // la ridurrebbe a scatti, cioe' si guadagnerebbe la svolta perdendo la
    // fluidita' per cui la svolta esiste. Il prezzo e' dichiarato: al
    // confine la voltata dura la spazzata PIU' l'assestamento, che prima
    // era il solo assestamento. Sotto c'e' sempre la rete di `laSvolta`
    // (1,5 s): se la transizione non si chiude, `dopo` gira lo stesso e la
    // pagina non resta appesa.
    // si chiede a `live.current.settings`, non a `settings`: e' la stessa
    // copia che legge `laSvolta` per scegliere il modo, e le due domande
    // devono dare la stessa risposta — se divergessero, qui si entrerebbe
    // aspettandosi una spazzata e la' partirebbe la dissolvenza, che il
    // velo lo fa CADERE prima che il capitolo sia cambiato
    if (live.current.settings.svolta === "spazzata") {
      laSvolta(r, dir, alzaIlVelo, () => {
        if (inAttesa.current === via) via();
      });
      return;
    }
    setTimeout(() => {
      if (inAttesa.current === via) via();
    }, PASSO);

    function volta() {
      if (dir === "prev") {
        const sez = vistaCorrente()?.section?.index;
        const p = r.prev();
        p?.then?.(() => {
          if (gettone !== assestamento.current) return;
          const arrivo = vistaCorrente();
          if (rendRef.current !== r || !arrivo || arrivo.section?.index === sez) {
            cala();
            return;
          }
          // confine attraversato: il capitolo ricostruito cresce quando
          // arriva il font incorporato e l'atterraggio provvisorio resta
          // corto. A ogni crescita si ri-atterra sul fondo del capitolo
          // giusto, allineato alla facciata.
          const indice = arrivo.section.index;
          aCapitoloAssestato(() => {
            if (rendRef.current !== r) return;
            const cont = r.manager.container;
            // il fondo di QUESTO capitolo: la fine del contenitore
            // potrebbe essere la coda di un'altra vista
            let el = null;
            r.manager.views?.forEach?.((v) => { if (v.section?.index === indice) el = v.element; });
            if (!el) return;
            const facciata = r.manager.layout?.delta || cont.clientWidth || 1;
            const ultima = el.offsetLeft + Math.max(0, el.offsetWidth - cont.clientWidth);
            r.manager.scrollTo(el.offsetLeft + Math.round((ultima - el.offsetLeft) / facciata) * facciata, 0, true);
            r.reportLocation();
          }, scopriCarta || (() => setVelo(false)));
        });
        p?.catch?.(cala);
        if (!p || !p.then) cala();
        return;
      }
      // AVANTI: epub.js cede il passo al capitolo nuovo quando l'avanzo e'
      // piu' corto di una facciata, ANCHE se non l'hai ancora letta —
      // l'ultima pagina scritta spariva. Se resta carta la si scorre.
      const rest = leftoverScroll(r.manager);
      if (rest) {
        r.manager.scrollBy(rest, 0, true);
        r.reportLocation();
        cala();
        return;
      }
      const sez = vistaCorrente()?.section?.index;
      const p = r.next();
      p?.then?.(() => {
        if (gettone !== assestamento.current) return;
        const arrivo = vistaCorrente();
        if (rendRef.current !== r || !arrivo || arrivo.section?.index === sez) {
          cala();
          return;
        }
        // confine attraversato: si atterra all'INIZIO del capitolo nuovo,
        // che non si muove quando la carta cresce — niente da correggere,
        // il velo aspetta solo che la misura si fermi
        aCapitoloAssestato(() => {}, scopriCarta || (() => setVelo(false)));
      });
      p?.catch?.(cala);
      if (!p || !p.then) cala();
    }
  }

  // Solo una voltata confermata sposta il gestore e registra il CFI.
  // La V7.6 prepara le facciate adiacenti senza spostare il lettore.
  useEffect(()=>{
    if(!fluida || !cartaScelta || status!=="ready" || panel || selMenu)return;
    const id=setTimeout(()=>{
      avviaCarta("next",false,true);
      if(continuaCarta)avviaCarta("prev",false,true);
    },continuaCarta?260:450);
    return ()=>clearTimeout(id);
  },[fluida,cartaScelta,status,panel,selMenu,settings,progress,cfiMenu,velo,assesto,continuaCarta]);

  function avviaCarta(dir, auto, anticipo=false) {
    const motore=cartaRef.current, r=rendRef.current, m=r?.manager;
    if(!motore || motore.attiva || status!=="ready" || panel || selMenu || tavola || velo || assesto ||
      !usaCarta(settings,m,window.innerWidth,window.innerHeight,riduciMovimento()))return false;
    const resto=dir==="next"?leftoverScroll(m):0;
    const confine=!resto && !dentroIlCapitolo(m,dir);
    const sezione=vistaCorrente()?.section;
    if(confine && !sezione?.[dir]?.())return false;
    const segno=dir==="next"?1:-1;
    const c=m.container, x=c.scrollLeft, view=vistaCorrente();
    const offset=confine ? null : resto || (segno===1?m.layout.delta:-Math.min(x,m.layout.delta));
    const valida=()=>rendRef.current===r && c.isConnected && Math.abs(c.scrollLeft-x)<1 &&
      vistaCorrente()===view && live.current.settings===settings && !live.current.panel && !live.current.selMenu;
    const conferma=(scopri)=>{
      muovi();
      segnoDaTenere.current=null;
      if(confine){
        if(!scopri)alzaIlVelo();
        step(r,dir,scopri);
        return;
      }
      if(resto)m.scrollBy(resto,0,true);
      else if(dir==="next")m.next();
      else m.prev();
      r.reportLocation();
    };
    if(continuaCarta && confine){
      const capitolo=motore.anteprima(r,sezione[dir](),segno,settings,theme.bg);
      if(anticipo)return;
      return motore.attraversa({view,offset,dir:segno,settings,bg:theme.bg,conferma,valida},capitolo,auto);
    }
    if(anticipo && dir==="prev")return;
    if(anticipo)return motore.anticipa({view,offset,bg:theme.bg,valida});
    if(!motore.inizia({view,offset,dir:segno,settings,bg:theme.bg,conferma,valida}))return false;
    if(auto)motore.posa(true,0,true);
    return true;
  }
  presaRef.current=(g,t,alto)=>{
    const dx=t.clientX-g.x, dy=t.clientY-g.y, ora=Date.now();
    if(!g.presa){
      if(g.tentato || !prenotaPresa(g,dx,dy,ora))return;
      g.tentato=true;
      if(!avviaCarta(dx<0?"next":"prev",false))return;
      g.presa=dx<0?1:-1;
      g.campioni=[{t:g.t,x:g.x}];
    }
    g.campioni=g.campioni.filter(c=>ora-c.t<140);
    g.campioni.push({t:ora,x:t.clientX});
    cartaRef.current?.trascina(dx,g.y+alto,dy);
  };
  function terminaPresa(g){
    ditoRef.current=Date.now();
    const motore=cartaRef.current;
    if(!motore?.attiva)return;
    const a=g.campioni[0], b=g.campioni.at(-1);
    const v=Date.now()-b.t>140?0:g.presa*(a.x-b.x)/Math.max(16,b.t-a.t);
    const ok=confermaPresa(motore.frazione,v);
    motore.posa(ok,(ok?v:-v)*.65);
  }
  function turn(dir) {
    if(cartaRef.current?.attiva || avviaCarta(dir,true))return;
    const r = rendRef.current;
    if (!r || status !== "ready") return;
    muovi();
    segnoDaTenere.current = null;
    if (live.current.settings.flow === "scrolled") {
      scorriSchermo(r.manager?.container, dir === "next" ? 1 : -1);
      return;
    }
    step(r, dir);
  }
  turnRef.current = turn;

  // ---- LEGGI AD ALTA VOCE (le decisioni stanno in lib/voce.js) ----------
  //
  // La voce legge la pagina a schermo e gira pagina da sé, con la stessa
  // voltata del dito. Il gettone è il guardiano: ogni frase, ogni attesa
  // sa di che giro è, e una fermata o una pagina girata a mano fanno
  // cadere tutto quel che era in volo.
  const sintesi = typeof window !== "undefined" && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null;
  const velRef = useRef(velocita);
  velRef.current = velocita;
  const sottoRef = useRef(onMusicSottovoce);
  sottoRef.current = onMusicSottovoce;
  // una pagina girata dalla voce deve arrivare entro questo; se no la voce
  // tace e lo dice, invece di aspettare per sempre una pagina che non viene
  const VOCE_GIRO_MAX = 6000;
  // quanto la pagina nuova deve stare ferma prima di leggerla: al confine
  // di capitolo `relocated` arriva più volte mentre la carta si assesta
  const VOCE_QUIETE = 450;

  function voceTaci(perche) {
    const v = voceRef.current;
    v.gettone += 1;
    v.stato = null;
    clearTimeout(v.giro);
    clearTimeout(v.quiete);
    v.giro = null;
    v.frasi = [];
    v.coda = "";
    v.pagina = null;
    sintesi?.cancel();
    sottoRef.current?.(false);
    setVoce(null);
    if (perche) notify?.(perche);
  }

  function voceLeggiQui() {
    const v = voceRef.current;
    const r = rendRef.current;
    if (!r || v.stato !== "legge") return;
    let loc = null;
    try {
      loc = r.currentLocation?.() || r.location;
    } catch {
      loc = r.location;
    }
    if (!loc?.start?.cfi) return voceTaci("🔇 Non trovo il testo di questa pagina");
    // la stessa pagina due volte di fila: la voltata non ha voltato niente
    if (v.pagina === loc.start.cfi) return voceTaci();
    v.pagina = loc.start.cfi;
    let testo = "";
    try {
      const a = r.getRange(loc.start.cfi);
      const b = loc.end?.cfi ? r.getRange(loc.end.cfi) : null;
      const doc = a?.startContainer?.ownerDocument;
      if (doc) {
        const da = { container: a.startContainer, offset: a.startOffset };
        const fine = b && b.endContainer.ownerDocument === doc
          ? { container: b.endContainer, offset: b.endOffset }
          : { container: doc.body, offset: doc.body.childNodes.length };
        testo = testoFra(doc, da, fine);
      }
    } catch {
      testo = "";
    }
    const { frasi, coda } = pezziDaLeggere(testo, v.coda);
    v.frasi = loc.atEnd && coda ? [...frasi, coda] : frasi;
    v.coda = loc.atEnd ? "" : coda;
    v.i = 0;
    v.fine = !!loc.atEnd;
    voceParla();
  }

  function voceParla() {
    const v = voceRef.current;
    if (v.stato !== "legge") return;
    if (v.i >= v.frasi.length) return voceAvanti();
    const mio = v.gettone;
    const u = new window.SpeechSynthesisUtterance(v.frasi[v.i]);
    u.lang = langRef.current || "en";
    const scelta = scegliVoce(sintesi.getVoices(), langRef.current);
    if (scelta) u.voice = scelta;
    u.rate = velRef.current;
    u.onend = () => {
      if (mio !== v.gettone) return;
      v.i += 1;
      voceParla();
    };
    u.onerror = (e) => {
      if (mio !== v.gettone || e.error === "interrupted" || e.error === "canceled") return;
      voceTaci(`🔇 La voce si è fermata (${e.error || "errore"})`);
    };
    // Chrome butta la frase se nessuno la tiene in mano, e allora `onend`
    // non arriva mai: la voce resterebbe muta a metà pagina
    v.frase = u;
    sintesi.speak(u);
  }

  function voceAvanti() {
    const v = voceRef.current;
    if (v.fine) return voceTaci("📖 Fine del libro");
    clearTimeout(v.giro);
    v.giro = setTimeout(() => voceTaci("🔇 La pagina non gira: la voce si ferma"), VOCE_GIRO_MAX);
    turnRef.current("next");
  }

  // Ogni `relocated` passa di qui. Se la pagina l'ha girata la voce, si
  // legge quella nuova appena sta ferma; se l'ha girata il dito, la voce
  // smette la frase e riparte da dove sei (la coda della pagina prima non
  // c'entra più niente).
  voceVista.current = () => {
    const v = voceRef.current;
    if (!v.stato) return;
    if (v.giro) {
      clearTimeout(v.giro);
      v.giro = null;
    } else {
      v.gettone += 1;
      sintesi?.cancel();
      v.coda = "";
      v.pagina = null;
      v.frasi = [];
      if (v.stato === "pausa") return;
    }
    clearTimeout(v.quiete);
    v.quiete = setTimeout(voceLeggiQui, VOCE_QUIETE);
  };

  function voceComincia() {
    if (!sintesi) return;
    const v = voceRef.current;
    sintesi.cancel();
    v.gettone += 1;
    v.stato = "legge";
    setVoce("legge");
    sottoRef.current?.(true);
    // riprendere dopo la pausa: dalla frase in cui si era
    if (v.frasi.length && v.i < v.frasi.length) return voceParla();
    v.pagina = null;
    voceLeggiQui();
  }

  function vocePausa() {
    const v = voceRef.current;
    v.gettone += 1;
    v.stato = "pausa";
    clearTimeout(v.quiete);
    sintesi?.cancel();
    sottoRef.current?.(false);
    setVoce("pausa");
  }

  function voceVelocita() {
    const n = prossimaVelocita(velocita);
    setVelocita(n);
    scriviVelocita(n);
    velRef.current = n;
    // la frase in corso riparte alla velocità nuova
    const v = voceRef.current;
    if (v.stato === "legge") {
      v.gettone += 1;
      sintesi.cancel();
      voceParla();
    }
  }

  useEffect(() => {
    if (settings.flow === "scrolled" && voceRef.current.stato) voceTaci();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.flow]);

  useEffect(() => () => {
    const v = voceRef.current;
    v.gettone += 1;
    clearTimeout(v.giro);
    clearTimeout(v.quiete);
    if (v.stato) {
      window.speechSynthesis?.cancel();
      sottoRef.current?.(false);
    }
  }, []);

  function cambiaProfilo(id,reset=false) {
    if (id === profilo && !reset) return;
    const next = reset ? ripristinaProfilo(id,lato) : caricaProfilo(id, lato);
    scegliEpub(id);
    setProfilo(id);
    setSettings(next);
    live.current.settings = next;
    makeRendition(next);
  }

  function updateSettings(patch) {
    if ("flow" in patch && !profilo.startsWith("mio-")) return cambiaProfilo(patch.flow === "scrolled" ? "scorrimento" : profiloPagine());
    const next = { ...settings, ...patch };
    setSettings(next);
    salvaProfilo(profilo, next);
    if ("terms" in patch) {
      live.current.settings = next;
      clearTerms();
      // i segni si tolgono e si rimettono sulle viste gia' a schermo: non
      // vale la pena rifare il libro da capo per un interruttore
      if (next.terms) rendRef.current?.manager?.views?.forEach?.((v) => markTerms(v));
    }
    // `paragrafi` sta con gli altri tre: la cura vive in `hooks.content`,
    // che gira quando un documento si carica — senza rifare la rendition
    // la levetta non si vedrebbe fino al capitolo dopo.
    if ("flow" in patch || "spread" in patch || "font" in patch || "paragrafi" in patch) makeRendition(next);
    else if (rendRef.current && ("theme" in patch || "spaziatura" in patch || "fontSize" in patch || "lineHeight" in patch || "justify" in patch)) {
      applyStyles(rendRef.current, next);
      // corpo e interlinea cambiano l'altezza di RIGA: il ritaglio di prima
      // era tagliato su una griglia che non c'e' piu'
      if ("spaziatura" in patch || "fontSize" in patch || "lineHeight" in patch) chiediAvanzo(500);
    }
  }

  function addMark() {
    if (!live.current.cfi || marks.some(m=>m.cfi===live.current.cfi)) return;
    cercaSegni("");
    // capitolo e pagina, non la percentuale: quella si ricalcola dal CFI a
    // ogni apertura del pannello, mentre un'etichetta congelata in un
    // omnibus arrotondava a "0%" per decine di pagine
    const base = (live.current.href || "").split("#")[0];
    const chap = toc.find((t) => (t.href || "").split("#")[0] === base)?.label || "";
    const label = [chap, `${Math.round((live.current.progress || 0) * 100)}%`]
      .filter(Boolean)
      .join(" · ") || "Segnalibro";
    const m = { id: crypto.randomUUID(), cfi: live.current.cfi, label, createdAt: Date.now() };
    setMarks(cambiaSegnalibri(book.id, aggiungi(m)));
    notify("Segnalibro riposto tra le pagine 📑");
  }

  function markPct(cfi) {
    const eb = epubRef.current;
    if (!eb || !locReady) return null;
    try {
      const p = eb.locations.percentageFromCfi(cfi);
      if (!Number.isFinite(p)) return null;
      const v = p * 100;
      return (v < 10 ? v.toFixed(1) : String(Math.round(v))).replace(".", ",");
    } catch {
      return null;
    }
  }

  function removeMark(m) {
    setMarks(cambiaSegnalibri(book.id, togli(m)));
  }

  // Le schede dell'Oracolo — «Chi è costui?» e «Dove eravamo rimasti» — si
  // cuciono su quello che hai letto e su nient'altro: la frontiera dice quali
  // volumi possono parlare e fin dove, i passaggi si raccolgono solo li'
  // dentro, e sono gli stessi che poi ti mostro — cosi' puoi controllare
  // invece di fidarti.
  const chiRun = useRef(0);
  const chiCache = useRef(new Map());
  // LA CACHE SOPRAVVIVE AL LIBRO CHIUSO. La regola «si rifà solo se di lui
  // è successo qualcosa di nuovo» aveva bisogno di una scheda vecchia con
  // cui confrontarsi: in un `useRef` non ce n'era più nessuna il giorno
  // dopo, e la regola sembrava scritta senza funzionare mai.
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

  // Si posa su disco solo quel che vale la pena ritrovare, e l'ordine
  // d'uso è quello vero: `riponi` butta la meno usata di recente.
  const posa = (chiave, voce) => {
    if (!daTenere(chiave)) return;
    leggiSchede(book.id)
      .then((voci) => scriviSchede(book.id, riponi(voci, { chiave, ...voce }), getStatus))
      .catch(() => {});
  };

  // per il libro aperto vale il segno VIVO, non quello salvato: fra un flush
  // e l'altro passa qualche pagina, e sono pagine che hai letto
  const doveSono = () => ({
    book,
    libri: loadBooks(),
    statusOf: getStatus,
    cfiOf: (id) => (id === book.id ? live.current.cfi || getCfi(id) : getCfi(id)),
  });

  const segnoOra = () => live.current.cfi || getCfi(book.id) || "";

  // DA DOVE SI CONTA IL NUOVO: dalla menzione che avevi TOCCATO.
  //
  // Non da dove eri (la parola che hai toccato è più avanti del segno di
  // pagina, e conterebbe come novità la volta dopo), non da fin dove la
  // scheda aveva letto (che si ferma prima di quella parola, stessa
  // trappola al contrario). Si conta dalla menzione toccata: se fra
  // quella e la pagina dove sei adesso non ce n'è nessun'altra, di lui
  // non è successo niente di nuovo e la scheda di allora è ancora esatta.
  // La menzione che stai toccando ADESSO sta oltre il segno di pagina, e
  // resta fuori dal conto da sola.
  const daDoveContare = (gia) => gia.tocco || gia.segno;

  async function scheda(chiave, avvia, riusa, tocco) {
    setSelMenu(null);
    setPanel("chi");
    const gia = chiCache.current.get(chiave);
    if (gia && (!riusa || (await riusa(gia)))) {
      // rileggerla conta come usarla, o una scheda buona per settimane
      // resterebbe la prima da buttare
      if (daTenere(chiave)) {
        leggiSchede(book.id).then((v) => scriviSchede(book.id, tocca(v, chiave))).catch(() => {});
      }
      return setChi(gia.dato);
    }
    const mio = ++chiRun.current;
    const vivo = () => chiRun.current === mio;
    const finito = await avvia({ ...doveSono(), vivo, passo: (s) => vivo() && setChi(s) });
    if (!vivo() || !finito) return;
    // in cache solo le risposte: un errore di rete non deve restare
    // appiccicato alla parola per tutta la lettura
    if (finito.answer && !finito.diretta) {
      const voce = { dato: finito, segno: segnoOra(), tocco };
      chiCache.current.set(chiave, voce);
      if (chiCache.current.size > MAX_SCHEDE) {
        chiCache.current.delete(chiCache.current.keys().next().value);
      }
      posa(chiave, voce);
    }
    setChi(finito);
  }

  // LA SCHEDA E' DEL PUNTO IN CUI SEI, non della parola — ma si rifà solo
  // se c'è del nuovo da raccontare.
  //
  // Prima la risposta restava sotto il solo nome, e duecento pagine dopo
  // tornava quella di allora: il contrario di quello che serve. Rifarla a
  // ogni pagina però costerebbe una chiamata per riscrivere le stesse
  // cose. La regola giusta, chiesta dal lettore, sta in mezzo: se da
  // allora il personaggio NON è più comparso, quella scheda è ancora
  // esatta e si riusa; se è tornato in scena, se ne fa una nuova.
  const chiE = (nome, tocco) =>
    scheda(
      `chi:${nome}`,
      (ctx) => schedaChiE({ nome, ...ctx }),
      async (gia) => {
        setChi({ ...gia.dato, fase: "cerco" });
        return !(await nuoveMenzioni(
          book,
          [nome, ...(gia.dato.alias || [])],
          daDoveContare(gia),
          segnoOra()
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

  function applyHighlight(color) {
    if (!selMenu) return;
    const h = {
      id: crypto.randomUUID(),
      cfi: selMenu.cfi,
      text: selMenu.text.slice(0, 400),
      color,
      createdAt: Date.now(),
    };
    addAnnotation(rendRef.current, h);
    // Il segno è salvato. Una selezione residua verrebbe interpretata
    // come una maniglia ancora in uso alla prossima trascinata.
    vistaCorrente()?.contents?.window?.getSelection()?.removeAllRanges();
    setHls(cambiaEvidenziazioni(book.id, aggiungi(h)));
    setSelMenu(null);
  }

  // Il segno nel testo apre la stessa scheda della selezione, senza passare
  // dalla rete: la voce ce l'abbiamo gia' in mano.
  function openTerm(e) {
    setDict({
      word: e.t,
      loading: false,
      gloss: { ...e, wiki: wikiUrl(e.t) },
      found: [e],
    });
    setPanel("dict");
  }

  // il nome segnato apre la scheda con la sola voce di Lexicanum: il
  // vocabolario su un nome proprio direbbe solo rumore
  function openNome(m) {
    setDict({ word: m.testo, raw: m.testo, loading: false, entries: [], found: [], soloLore: true });
    setPanel("dict");
  }

  function clearTerms() {
    for (const cfi of termCfis.current) {
      try { rendRef.current?.annotations.remove(cfi, "highlight"); } catch { /* vista gia' smontata */ }
    }
    termCfis.current = [];
    markedRef.current.clear();
    minuscoleRef.current.clear();
    // spenti i segni, il tocco sulla parola torna a essere un cambio pagina
    termsRef.current = null;
    loreRef.current = null;
  }

  // Il glossario di casa risponde subito e anche offline, quindi si mostra
  // appena c'e'; il vocabolario in rete arriva dopo e completa la scheda.
  // Su una frase lunga la rete non serve a nulla: e' il modo di dire che si
  // vuole capire, e quello sta nel glossario.
  async function defineSelection(term) {
    const raw = term ?? (selMenu?.text || "");
    const context = selMenu?.context || "";
    const dove = selMenu?.cfi || "";
    const word = cleanWord(raw);
    if (!word) return;
    setSelMenu(null);
    const frase = wordCount(raw) > 1;
    setDict({ word, raw, context, dove, loading: true });
    setPanel("dict");
    const mio = raw;
    const local = await explain(raw, book);
    // la selezione puo' essere gia' cambiata sotto: la risposta vecchia non
    // deve riscrivere la scheda nuova
    setDict((d) => (d && d.raw === mio ? { ...d, ...local } : d));
    if (wordCount(raw) > NET_WORDS) {
      setDict((d) => (d && d.raw === mio ? { ...d, loading: false, frase } : d));
      return;
    }
    // PRIMA IL DISCO: la risposta del dizionario sul dispositivo arriva in
    // pochi millisecondi e si disegna subito, con la resa italiana; la rete
    // completa la scheda dopo, e `cercando` lo dice
    const lingua = langRef.current;
    const onParziale = (p) =>
      setDict((d) => (d && d.raw === mio ? { ...d, ...p, loading: false, frase, lang: lingua } : d));
    const res = await (frase ? lookupPhrase(raw, lingua, { onParziale }) : lookup(word, lingua, { onParziale }))
      .catch(() => ({ entries: [], offline: true }));
    setDict((d) =>
      d && d.raw === mio
        ? {
            ...d,
            word: res.word || word,
            loading: false,
            cercando: false,
            frase,
            lang: lingua,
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

  function saveNotes(next) {
    setHls(cambiaEvidenziazioni(book.id, aggiorna(next)));
  }

  function removeHighlight(h) {
    try { rendRef.current?.annotations.remove(h.cfi, "highlight"); } catch { /* vista non montata */ }
    setHls(cambiaEvidenziazioni(book.id, togli(h)));
  }

  async function runSearch() {
    const q = query.trim();
    if (!q || searchState.busy) return;
    setSearchState({ busy: true, results: null });
    const results = await searchBook(epubRef.current, q);
    setSearchState({ busy: false, results });
  }

  // La nota si estrae dal documento che la ospita: stesso file = la pagina
  // che hai davanti; un file a parte (le note in fondo al libro) si apre e
  // si richiude senza che la vista si muova. Se non c'è niente da estrarre
  // si ripiega sul salto di prima: un rimando muto è peggio di un salto.
  // LA NOTA SI CERCA DOVE STA, NON DOVE CI ASPETTIAMO CHE STIA. Il
  // rimando dice un frammento; il documento che lo ospita puo' essere
  // quello aperto, quello dichiarato nell'href, o — nei libri convertiti
  // da Mobi, dove i `filepos` puntano a ancore sparse — un altro
  // qualunque della spina. Si guarda in quest'ordine, e si smette al
  // primo che risponde: un capitolo alla volta, aperto e RICHIUSO.
  //
  // La nota si prende in PEZZI, non come stringa: dentro può esserci un
  // altro rimando (Pratchett le annida), e da una stringa quel rimando
  // non si può più toccare. I pezzi si costruiscono PRIMA dello
  // `unload()`: scaricato il capitolo, il documento non c'è più.
  async function notaDaSpina(frammento, saltando) {
    const eb = epubRef.current;
    const voci = eb?.spine?.spineItems || eb?.spine?.items || [];
    for (const item of voci) {
      if (!item || item.href === saltando) continue;
      let trovato = null;
      try {
        await item.load(eb.load.bind(eb));
        const el = trovaNota(item.document, frammento);
        if (el) trovato = { pezzi: pezziNota(el), base: item.href };
      } catch {
        trovato = null;
      } finally {
        try { item.unload(); } catch { /* già scaricato */ }
      }
      if (trovato?.pezzi.length) return trovato;
    }
    return null;
  }

  apriNotaRef.current = async (href, doc, base, incatena = false) => {
    const { file, frammento } = risolviHref(href, base);
    const capo = String(base).split("#")[0];
    // 1. la pagina che hai davanti: e' il caso comune e non costa niente
    let trovata = null;
    const qui = trovaNota(doc, frammento);
    if (qui) trovata = { pezzi: pezziNota(qui), base: capo };
    // Il capitolo si salta SOLO se l'abbiamo davvero già guardato. Aprendo
    // una nota da DENTRO un'altra il documento non c'è più (il capitolo è
    // stato scaricato), e senza questa distinzione una nota annidata che
    // sta nello stesso file non veniva trovata da nessuno dei due passi:
    // il passo 2 la saltava per «è il file che hai davanti», il passo 3 la
    // saltava per «l'ha già vista il passo 2».
    const giaVisto = doc ? capo : null;
    // 2. il documento che il rimando dichiara
    if (!trovata?.pezzi.length && file && file !== giaVisto) {
      const eb = epubRef.current;
      const item = eb?.spine?.get?.(file);
      if (item) {
        try {
          await item.load(eb.load.bind(eb));
          const el = trovaNota(item.document, frammento);
          if (el) trovata = { pezzi: pezziNota(el), base: file };
        } catch {
          trovata = null;
        } finally {
          try { item.unload(); } catch { /* già scaricato */ }
        }
      }
    }
    // 3. tutto il resto del libro, un capitolo alla volta
    if (!trovata?.pezzi.length && frammento) trovata = await notaDaSpina(frammento, giaVisto);
    // 4. non c'e': si DICE. Un tocco che non fa niente sembra un tasto
    //    rotto — e per il lettore lo e'.
    const nuova = trovata?.pezzi.length
      ? trovata
      : {
          pezzi: [
            {
              tipo: "testo",
              testo: "Questa nota non si trova nel file del libro: il rimando punta a un punto che non c'è.",
            },
          ],
          base: capo,
        };
    // una nota aperta DA DENTRO un'altra impila: il ↩ riporta a quella di
    // prima, non chiude tutto — la nota di partenza è il contesto in cui
    // il rimando aveva un senso
    setNota((prima) => ({ ...nuova, sotto: incatena && prima ? [...(prima.sotto || []), prima] : [] }));
  };

  // il ↩ della nota annidata: si torna di un piano, non alla pagina
  function tornaNota() {
    setNota((n) => {
      const sotto = n?.sotto || [];
      if (!sotto.length) return null;
      const prima = sotto[sotto.length - 1];
      return { ...prima, sotto: sotto.slice(0, -1) };
    });
  }

  // il consenso dal banner: si ricuce ADESSO, si tiene la percentuale come
  // segno (il CFI vecchio parla di file morti), e il libro si riapre da
  // capo sui byte nuovi con la candela accesa
  async function ricuciOra() {
    if (cucitura === "cucio") return;
    setCucitura("cucio");
    const bytes = await getFile(book.id).catch(() => null);
    const r = bytes && (await ricuciLibro(book.id, bytes).catch(() => null));
    if (!r?.blob) {
      setCucitura(null);
      notify?.("Non ho trovato pezzi da unire: il libro resta com'è, e non te lo chiedo più");
      return;
    }
    saltaPct.current = live.current.progress || getProgress(book.id) || 0;
    live.current.cfi = null;
    try { localStorage.removeItem(`bc_cfi_${book.id}`); } catch { /* resterà, e verrà riscritto */ }
    setCucitura(null);
    setStatusUi("loading");
    setGiro((g) => g + 1);
  }

  function piuTardi() {
    setCucitura(null);
    // «più tardi» si rispetta: niente banner alla prossima apertura, la
    // cura resta nella visita
    taci(book.id);
  }

  function goTo(target, flash) {
    const r = rendRef.current;
    if (!r) return;
    muovi();
    segnoDaTenere.current = null;
    assestamento.current++;
    setVelo(false);
    const arrivo = r.display(target);
    setPanel(null);
    if (!flash) return;
    // il risultato trovato si accende per qualche secondo: serve solo a far
    // atterrare l'occhio sul punto, poi la pagina torna pulita
    arrivo?.then?.(() => {
      try {
        r.annotations.highlight(target, {}, undefined, "bc-found", {
          fill: C.accent,
          "fill-opacity": "0.4",
        });
        setTimeout(() => {
          try { r.annotations.remove(target, "highlight"); } catch { /* vista smontata */ }
        }, 2600);
      } catch {
        /* cfi senza range: si arriva comunque alla pagina */
      }
    });
  }

  // Fuori dal capitolo il tocco moriva: cornice, taglio delle pagine e
  // margine attorno al libro non voltavano nulla, proprio dove il pollice
  // si appoggia tenendo il tablet. Qui arrivano solo i tocchi sul libro o
  // sullo sfondo — barre, pannelli e menu sono altri elementi e si fermano
  // da soli, altrimenti ogni loro bottone avrebbe cambiato pagina.
  // E QUI FUORI VALEVA ANCORA LA REGOLA VECCHIA. Dentro l'iframe il tocco
  // si serve da se' da tre canali (`pointerup`, `touchend`, `click`) da
  // quando si e' scoperto che col dito il `click` e' un favore del motore e
  // non una garanzia. Questa meta' era rimasta indietro col solo `onClick`,
  // e nessuno se n'era accorto perche' il difetto si vede uguale da tutt'e
  // due le parti: tocchi e non succede niente.
  //
  // Ed e' la meta' che spiega il «a pagina singola», che sembrava un
  // dettaglio e invece era l'indizio: a colonna singola il libro e' piu'
  // stretto e attorno resta piu' cornice, quindi molti tocchi cadono
  // proprio qui — dove c'era solo il canale fragile. A due pagine il libro
  // riempie la larghezza e quasi tutti i tocchi finiscono sul testo, dove
  // la cura c'era gia'.
  function decidiAside(target, clientX) {
    if(panel)return;
    const root = rootRef.current;
    if (target !== root && !bookRef.current?.contains(target)) return;
    if (selMenu) return setSelMenu(null);
    const dir = direzioneBordo(clientX, window.innerWidth, { verticale: !paginated });
    if (dir && !panel) return turn(dir > 0 ? "next" : "prev");
    if (paginated && status === "ready") {
      const rel = clientX / (window.innerWidth || 1);
      if (rel < TAP_PREV) return turn("prev");
      if (rel > TAP_NEXT) return turn("next");
    }
    setChrome((v) => !v);
  }

  function tapAside(e) {
    if (Date.now() - ditoRef.current < DOPPIONE) return;
    ditoRef.current = Date.now();
    decidiAside(e.target, e.clientX);
  }

  function asideGiu(e) {
    if(asideRef.current?.presa)cartaRef.current?.annulla();
    asideRef.current =
      e.touches?.length === 1
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, quando: Date.now(), t:Date.now(), libro:!!e.target.closest?.(".rm-angolo") || e.target===rootRef.current || bookRef.current?.contains(e.target) }
        : null;
  }

  // La carta si può prendere anche dal margine esterno. Per gli altri
  // effetti qui si riconosce solo il tocco fermo e breve, con le
  // stesse due soglie di dentro — oltre `MOSSA` stava trascinando, oltre
  // `PRESSIONE` stava premendo per selezionare.
  function asideSu(e) {
    const p0 = asideRef.current;
    asideRef.current = null;
    if (!p0) return;
    if(p0.presa){
      if(e.changedTouches[0])presaRef.current(p0,e.changedTouches[0],0);
      return terminaPresa(p0);
    }
    const t = e.changedTouches?.[0];
    if (!t) return;
    if (Math.abs(t.clientX - p0.x) > MOSSA || Math.abs(t.clientY - p0.y) > MOSSA) return;
    if (Date.now() - p0.quando > PRESSIONE) return;
    if (Date.now() - ditoRef.current < DOPPIONE) return;
    ditoRef.current = Date.now();
    decidiAside(t.target || e.target, t.clientX);
  }

  // LA LINGUETTA DELLA BARRA: UN INTERRUTTORE, NON MEZZO.
  //
  // Terza forma, e le prime due erano sbagliate per due ragioni diverse che
  // il lettore ha detto meglio di come le direi io. (1) Un trattino sfumato
  // in cima: «ma dove sarebbe quello che hai fatto?» — c'era, e non si
  // trovava. (2) Una pastiglia ben visibile, sempre in cima: «non ha alcun
  // senso in quella posizione perche' viene coperto dalla barra quando
  // aperta e non posso farlo scomparire, inoltre e' troppo visibile».
  //
  // La seconda critica smaschera l'errore vero: **stava in un posto fisso
  // mentre comandava una cosa che si muove**. A barre aperte finiva SOTTO
  // la barra, quindi apriva e non chiudeva — mezzo interruttore. E per
  // farsi trovare a barre chiuse doveva gridare, perche' non aveva nessun
  // contesto attorno a cui appoggiarsi.
  //
  // Adesso e' la linguetta della barra, e sta in DUE posti perche' e' la
  // stessa cosa in due stati: appesa al bordo inferiore della barra quando
  // e' aperta (`top: 100%`, cosi' scende con lei senza che nessuno debba
  // sapere quanto e' alta — dipende dal suo contenuto e non e' una
  // costante), e sul bordo dello schermo quando e' chiusa. Non e' coperta
  // mai. La freccia dice il verso, come la maniglia di un cassetto.
  //
  // E puo' tornare discreta proprio perche' ha una FORMA: una linguetta si
  // riconosce anche in penombra, una riga sottile no — che era il difetto
  // della prima versione. A barre aperte fa parte della barra, a barre
  // chiuse resta appena accennata. Bersaglio pieno (44px), come sempre.
  const linguetta = () => (
    <button
      onClick={() => setChrome((v) => !v)}
      aria-label={chrome ? "Nascondi le barre" : "Mostra le barre"}
      style={{
        position: "absolute",
        top: chrome ? "100%" : 0,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 24,
        width: 76,
        height: 44,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        background: "transparent",
        border: "none",
        padding: 0,
      }}
    >
      <span
        style={{
          display: "block",
          width: 46,
          padding: "3px 0 4px",
          textAlign: "center",
          borderRadius: `0 0 ${R.piccolo}px ${R.piccolo}px`,
          background: C.surface,
          borderBottom: `1px solid ${C.border}`,
          borderLeft: `1px solid ${C.border}`,
          borderRight: `1px solid ${C.border}`,
          color: C.muted,
          fontSize: F.minuscolo,
          lineHeight: 1,
          opacity: chrome ? 1 : 0.5,
        }}
      >
        {chrome ? "\u2303" : "\u2304"}
      </span>
    </button>
  );

  const pct = Math.round((progress || 0) * 100);
  const puoGiustificare = !!lingua?.sillababile;
  const paginated = settings.flow !== "scrolled";
  const twoUp = paginated && pages === 2;
  // Con il filtro più caldo il moltiplicatore blu è già basso. In Notte
  // proteggiamo il contrasto alle basse luminosità, anche sul foglio in moto.
  const protezione=continuaCarta && cartaScelta && twoUp && ["night","oled"].includes(settings.theme)
    ? Math.max(0,(.72-settings.brightness)/.32) : 0;
  const calore=settings.warmth*(1-.35*protezione);
  const luminosita=settings.brightness+.09*protezione*settings.warmth/.45;
  const p = Math.min(1, Math.max(0, progress || 0));
  const edgeRead = EDGE_MIN + Math.round((EDGE_MAX - EDGE_MIN) * p);
  const edgeLeftToRead = EDGE_MIN + Math.round((EDGE_MAX - EDGE_MIN) * (1 - p));
  // LE PAGINE SI CONTANO SUL TESTO, NON SULLO SCHERMO. Le locations sono
  // pezzi di testo di 600 caratteri, contati una volta su tutto il libro:
  // tre fanno all'incirca una facciata stampata. Il numero che ne esce non
  // e' la facciata che hai davanti — cambia il corpo del testo e resta lo
  // stesso, com'e' giusto — ma sale sempre, non riparte a ogni documento e
  // su un altro dispositivo e' identico. Misurare le facciate vere voleva
  // dire interrogare l'impaginazione a ogni voltata, ed e' da li' che sono
  // arrivati mesi di numeri ballerini.
  const posizione = (() => {
    if (!locReady || !epubRef.current || !live.current.cfi) return null;
    try {
      const tutte = epubRef.current.locations.length();
      const qui = epubRef.current.locations.locationFromCfi(live.current.cfi);
      if (!tutte || !Number.isFinite(qui) || qui < 0) return null;
      return { qui, tutte };
    } catch {
      return null;
    }
  })();
  const pagine = posizione && {
    n: Math.floor(posizione.qui / POSIZIONI_PER_PAGINA) + 1,
    tot: Math.max(1, Math.round(posizione.tutte / POSIZIONI_PER_PAGINA)),
  };
  // IL TEMPO CHE RESTA, al capitolo e alla fine (`lib/resta.js`), sullo
  // stesso metro delle pagine: le location, col passo di questo libro
  const resta = (() => {
    if (!posizione) return null;
    try {
      const locs = epubRef.current.locations._locations;
      return fraseResta(
        tempoResta({
          qui: posizione.qui,
          fine: posizione.tutte,
          fineCapitolo: fineDelCapitolo(locs, posizione.qui),
          passo: passoDi(passoRef.current.rec, PASSO_INIZIALE.epub),
        })
      );
    } catch {
      return null;
    }
  })();
  // il nome del capitolo, come lo chiama l'indice del libro
  const capitolo = (() => {
    const base = (live.current.href || "").split("#")[0];
    if (!base) return null;
    return toc.find((t) => (t.href || "").split("#")[0] === base)?.label || null;
  })();

  const corrente = marks.find(m=>m.cfi===cfiMenu);
  const tinta = "color-mix(in srgb, var(--rm-bg) 97%, transparent)";
  const scuro=["night","oled"].includes(settings.theme);
  const angolo = menu.pref.angolo && !voce;
  const remoto=telecomando();
  const salvaQui=()=>corrente ? setPanel("removeMark") : addMark();
  function alternaTema(){
    setPanel(null);
    const chiave="bc_temi_"+profilo;
    let coppia={};
    try { coppia=JSON.parse(localStorage.getItem(chiave))||{} } catch {}
    const lato=scuro?"giorno":"notte";
    coppia[scuro?"notte":"giorno"]=settings.theme;
    try { localStorage.setItem(chiave,JSON.stringify(coppia)) } catch {}
    const opzioni=scuro?["paper","sepia","grove"]:["night","oled"];
    updateSettings({theme:opzioni.includes(coppia[lato])?coppia[lato]:opzioni[0]});
  }
  const comandi = {
    day:<TastoBarra nome={scuro?"Giorno":"Notte"} glifo={<Simbolo tipo={scuro?"day":"night"}/>} onClick={alternaTema}/>,
    search:<TastoBarra nome="Cerca" glifo={<IconaCerca />} onClick={()=>setPanel("search")} />,
    toc:<TastoBarra nome="Indice" glifo={<IconaIndice />} onClick={()=>setPanel("toc")} />,
    mark:<TastoBarra nome="Segnalibro" attivo={!!corrente} aria-pressed={!!corrente}
      title="Tocca per segnare la pagina, tieni premuto per l’elenco"
      glifo={<Simbolo tipo="mark" pieno={!!corrente}/>} {...pressione}
      onClick={salvaQui}/>,
    settings:<TastoBarra nome="Lettura" glifo={<Simbolo tipo="settings"/>} onClick={()=>setPanel("settings")} />,
    marks:<TastoBarra nome="Segnalibri" glifo={<IconaSegnalibri />} onClick={()=>setPanel("marks")} />,
    hl:<TastoBarra nome="Evidenziazioni" glifo={<IconaEvidenzia />} onClick={()=>setPanel("hl")} />,
    recap:<TastoBarra nome="Dove eravamo" glifo={<IconaBussola />} onClick={()=>{setPanel(null);dovEravamo()}} />,
    voice:sintesi && paginated && <TastoBarra nome={voce?"Smetti":"Ascolta"} attivo={!!voce}
      glifo={<IconaAscolta />} onClick={()=>{setPanel(null);voce?voceTaci():voceComincia()}}/>,
    music:<TastoBarra nome="Musica" attivo={music?.playing} glifo={<Simbolo tipo="music"/>}
      onClick={()=>{handleClose();onMusicRoom?.()}}/>,
    screen:serveTastoSchermo({abilitato:document.fullscreenEnabled,giaTuttoSchermo:apertaATuttoSchermo()}) &&
      <TastoBarra nome={isFs?"Esci":"Schermo"} attivo={isFs} glifo={<IconaSchermo esci={isFs}/>} onClick={()=>{setPanel(null);toggleFullscreen()}}/>,
    timer:<TastoBarra nome="Timer" attivo={!!fine} glifo={<Simbolo tipo="timer"/>} onClick={()=>setPanel("timer")}/>,
  };
  const sezioni={more:"Altro",custom:"Personalizza barra",removeMark:"Rimuovere il segnalibro?",timer:"Timer di lettura",
    info:"Informazioni sul libro",stats:"Statistiche di lettura",word:"Dizionario"};

  return (
    <div
      ref={rootRef}
      className="rm-reader"
      onClick={tapAside}
      onTouchStart={asideGiu}
      onTouchMove={e=>{
        const g=asideRef.current;
        if(g?.libro && e.touches.length===1 && cartaRef.current)presaRef.current(g,e.touches[0],0);
      }}
      onTouchEnd={asideSu}
      onTouchCancel={() => {
        if(asideRef.current?.presa)cartaRef.current?.annulla();
        asideRef.current = null;
      }}
      onWheel={(e) => {
        // la stessa rotellina anche fuori dall'iframe: sul margine attorno
        // al libro il gesto deve rispondere uguale
        if (panel || isTouch() || !paginated || status !== "ready") return;
        if (Math.abs(e.deltaY) < 4) return;
        const ora = Date.now();
        if (ora - rotella.current < 300) return;
        rotella.current = ora;
        turn(e.deltaY > 0 ? "next" : "prev");
      }}
      style={{
        "--rm-bg":theme.bg, "--rm-fg":theme.fg, "--rm-accent":theme.link,
        "--rm-font":F.nota+"px",
        position: "fixed",
        inset: 0,
        zIndex: 45,
        background: "linear-gradient(165deg, #171322 0%, #0b0914 70%)",
        animation: "bc-fade-in 0.45s ease-out",
        overflow: "hidden",
      }}
    >
      <div
        ref={bookRef}
        style={{
          position: "absolute",
          left: "clamp(3px, 0.9vw, 10px)",
          right: "clamp(3px, 0.9vw, 10px)",
          // il libro non si muove mai: le barre vanno e vengono sopra i
          // margini di testa e piede, che restano vuoti apposta
          top: "clamp(3px, 0.9vw, 10px)",
          bottom: "clamp(3px, 0.9vw, 10px)",
          borderRadius: R.piccolo,
          background: theme.cover || theme.bg,
          border: "1px solid #00000066",
          boxShadow: `0 14px 44px #000000b3, 0 0 0 1px ${C.accent}22, inset 0 0 30px #00000026`,
          overflow: "hidden",
          touchAction: "manipulation",
        }}
      >
        {/* IL NOME STA SUL GUSCIO CHE CONTIENE ANCHE I VELI, e non e' un
            dettaglio: e' la cura definitiva del lampo di luce. I veli
            fotografati a parte hanno tradito su TUTT'E DUE i motori, in
            fasi diverse del sipario (su Gecko la fotografia nuova arriva
            in ritardo, su Chromium la vecchia e' vuota e la fase d'attesa
            mostra la pagina nuda: misurato, 100-200ms di piena luce a
            ogni voltata). Coi veli DENTRO l'elemento fotografato, le
            fotografie nascono gia' velate: non esiste piu' nessuna fase
            in cui la pagina giri senza la sua luce. Prezzo dichiarato:
            le barre — translucide e quasi sempre nascoste — non si
            scuriscono piu' coi filtri. */}
        <div
          style={{
            position: "absolute",
            inset: FRAME,
            borderRadius: R.minimo,
            overflow: "hidden",
            ...(settings.svolta === "spazzata" ? { viewTransitionName: "bc-pagina" } : {}),
          }}
        >
          <div
            ref={viewerRef}
            style={{
              position: "absolute",
              inset: 0,
              // l'avanzo si divide fra sopra e sotto (`spartiAvanzo`): tutto
              // in fondo lasciava sotto il doppio della carta di sopra. Si
              // misura una volta per geometria e il libro nasce col ritaglio
              // ricordato, quindi la pagina non balla
              padding: `${HEAD + spartiAvanzo(avanzo).su}px ${paginated ? Math.max(settings.margin, EDGE_MAX + 8) : settings.margin}px calc(${FOOT + spartiAvanzo(avanzo).giu}px + env(safe-area-inset-bottom))`,
              boxSizing: "border-box",
              // la carta arriva fino al bordo interno della rilegatura: senza,
              // il margine di lettura mostrava la copertina e staccava le
              // pagine impilate dal foglio
              background: theme.bg,
            }}
          />
          {cartaScelta && <canvas key={versioneTela} ref={telaRef} hidden aria-hidden="true" data-carta={versioneTela}
            style={{position:"absolute",inset:0,width:"100%",height:"100%",pointerEvents:"none",zIndex:5}}/>}
          {cartaScelta && twoUp && !(uniforme && ["night","oled"].includes(settings.theme)) && <div aria-hidden="true" style={{
            position:"absolute",inset:0,pointerEvents:"none",zIndex:3,
            background:"radial-gradient(ellipse at 50% 50%,transparent 67%,#00000008), repeating-linear-gradient(121deg,transparent 0 2px,#7b694207 2px 3px)"
          }}/>}
          {/* IL VELO COLOR CARTA STA DENTRO LA FOTOGRAFIA, e da qui viene
              la spazzata al confine di capitolo. Prima era fuori
              dall'elemento `bc-pagina`, e finche' al confine non si
              svoltava andava bene lo stesso. Ma la spazzata scopre la
              fotografia NUOVA, e al confine quella e' un capitolo che si
              sta ancora assestando: il foglio se ne andava mostrando la
              pagina che balla — cioe' proprio lo scatto. Col velo qui
              dentro la fotografia nuova E' il velo, il capitolo si
              assesta dietro di lui e non lo vede nessuno.
              Resta SOTTO il filtro caldo e la luminosita' (zIndex 9):
              dipinto sopra usciva pergamena pura contro una pagina
              filtrata — misurato sul video del lettore, ed era il lampo.
              Viaggia di opacita': entra in 90ms per coprire in tempo,
              esce in 300 che e' la parte che si vede. */}
          <div
            ref={veloRef}
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 4,
              background: theme.bg,
              pointerEvents: "none",
              opacity: velo || assesto ? 1 : 0,
              transition: `opacity ${velo || assesto ? 90 : 300}ms ease-in-out`,
            }}
          />
          {/* i veli del libro: l'alfa sta nel colore (un riempimento
              uniforme rgba e' identico a tinta+opacity, ma i pixel
              semi-trasparenti viaggiano fedeli in ogni fotografia) */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              zIndex: 9,
              background: `rgba(255, 154, 60, ${calore})`,
              mixBlendMode: "multiply",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              zIndex: 9,
              background: `rgba(0, 0, 0, ${1 - luminosita})`,
            }}
          />
        </div>
        {/* IL TAGLIO DELLE PAGINE NON HA SENSO IN SCORRIMENTO, e la
            domanda l'ha fatta il lettore guardando lo schermo: «quando e' in
            mod scorrimento ha senso tenere le pagine ai lati?».
            No. Queste due pile fanno DUE lavori, e in scorrimento solo uno
            regge. Non sono simmetriche: la sinistra si ingrossa man mano che
            leggi (`edgeRead`), la destra si assottiglia — cioe' sono il
            progresso disegnato come lo spessore di un libro, e quello resta
            vero anche scorrendo. Ma quel progresso e' gia' scritto altre due
            volte, nella percentuale e nella barra in basso. Il lavoro UNICO
            delle pile e' l'illusione del volume rilegato con le facciate di
            fianco — ed e' esattamente cio' che lo scorrimento contraddice:
            li' non c'e' una facciata, c'e' un nastro. Resta solo la parte
            che mente, e si toglie.
            La cornice invece resta: quella e' la rilegatura, e un libro
            scorrevole e' pur sempre un libro. */}
        {/* tolte le pile, in scorrimento il rientro laterale torna a
            essere quello scelto dal lettore: quei 25px per lato esistevano
            solo per non finirci sotto */}
        {paginated && (
          <>
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: FRAME,
              top: FRAME,
              bottom: FRAME,
              width: edgeRead,
              zIndex: 7,
              pointerEvents: "none",
              // stessa altezza e stesso raggio della carta: staccata anche di
              // pochi px, la pila lasciava toppe scoperte verso gli angoli
              borderRadius: "3px 2px 2px 3px",
              backgroundColor: theme.bg,
              backgroundImage: EDGE_STRIPES,
              boxShadow: "inset -7px 0 9px -7px #00000066, 1px 0 2px #00000033",
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              right: FRAME,
              top: FRAME,
              bottom: FRAME,
              width: edgeLeftToRead,
              zIndex: 7,
              pointerEvents: "none",
              borderRadius: "2px 3px 3px 2px",
              backgroundColor: theme.bg,
              backgroundImage: EDGE_STRIPES,
              boxShadow: "inset 7px 0 9px -7px #00000066, -1px 0 2px #00000033",
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: FRAME,
              bottom: FRAME,
              left: FRAME,
              width: 16,
              zIndex: 7,
              pointerEvents: "none",
              background: "linear-gradient(90deg, #00000033, transparent)",
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: FRAME,
              bottom: FRAME,
              right: FRAME,
              width: 16,
              zIndex: 7,
              pointerEvents: "none",
              background: "linear-gradient(270deg, #00000033, transparent)",
            }}
          />
          </>
        )}
        {twoUp && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: FRAME,
              bottom: FRAME,
              left: "50%",
              // una piega stretta, non un'ombra larga: il solco del libro
              // vero sta a ridosso della cucitura e muore in fretta
              width: cartaScelta ? 134 : 100,
              transform: "translateX(-50%)",
              zIndex: cartaScelta && settima ? 4 : 7,
              pointerEvents: "none",
              background: cartaScelta
                ? "linear-gradient(90deg,transparent,#ffffff06 19%,#00000012 36%,#00000038 48%,#00000060 50%,#00000038 52%,#00000012 64%,#ffffff06 81%,transparent)"
                : "linear-gradient(90deg, transparent, #0000000f 30%, #0000002e 46%, #0000003d 50%, #0000002e 54%, #0000000f 70%, transparent)",
            }}
          />
        )}
      </div>

      {/* i nomi sui due veli non sono decorazione: il sipario delle View
          Transitions sta sopra TUTTO, filtri compresi, e senza fotografia
          propria ogni voltata era un lampo a piena luce per chi legge di
          notte con la luminosita' abbassata */}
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
            background: theme.bg,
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
            background: theme.bg,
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

      {/* Col mouse NON ci sono piu' i due bottoni invisibili sulle fasce
          laterali. Coprivano quasi meta' della pagina e stavano SOPRA il
          testo: nelle fasce non si poteva selezionare una parola, cliccarci
          voltava e basta. E' lo stesso motivo per cui erano gia' spariti sul
          tocco. Al loro posto la rotellina, che non litiga con la selezione,
          piu' le frecce e il margine attorno al libro. */}

      {/* fuori dalla barra: la linguetta da sola, sul bordo dello schermo */}
      {status === "ready" && !chrome && !panel && <>
        {menu.pref.linguetta && linguetta()}
        {angolo && <button className="rm-angolo" aria-label="Segnalibro nell’angolo" aria-pressed={!!corrente}
          style={{right:remoto.attivo?remoto.bordo+"%":"3%"}}
          onPointerDown={e=>{gestoAngolo.current={x:e.clientX,y:e.clientY}}}
          onPointerMove={e=>{
            const p=gestoAngolo.current;
            if(p && Math.hypot(e.clientX-p.x,e.clientY-p.y)>10)gestoAngolo.current=null;
          }}
          onPointerCancel={()=>{gestoAngolo.current=null}}
          onClick={e=>{if(!e.detail || gestoAngolo.current)salvaQui()}}><Simbolo tipo="mark" pieno={!!corrente}/></button>}
        {!angolo && corrente && <div aria-label="Pagina segnata" style={{position:"absolute",top:0,right:"5%",width:19,height:33,background:C.accent,clipPath:"polygon(0 0,100% 0,100% 100%,50% 77%,0 100%)",pointerEvents:"none",zIndex:20}}/>}
        {menu.pref.linea && locReady && <div style={{position:"absolute",bottom:0,left:0,width:(progress||0)*100+"%",height:2,background:theme.link,opacity:.6,pointerEvents:"none",zIndex:20}}/>}
      </>}

      {/* I COMANDI DELLA VOCE restano a schermo anche a barre nascoste:
          chi ascolta posa il tablet, e per fermarlo non deve cercare prima
          la barra */}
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
            onClick={() => (voce === "legge" ? vocePausa() : voceComincia())}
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
            onClick={() => voceTaci()}
            aria-label="Smetti di leggere"
            style={{ minWidth: 44, height: 44, borderRadius: R.tondo, color: C.muted, fontSize: F.rilievo }}
          >
            ■
          </button>
        </div>
      )}

      {chrome && panel!=="settings" && (
        <>
          <BarraDelLibro
            titolo={[book.title,capitolo].filter(Boolean).join(" · ")}
            tinta={tinta}
            onClose={handleClose}
            linguetta={linguetta()}
            conNome={nomiNeiTasti}
            dueRighe={!menu.pref.minimo && dueRighe && (!!music?.current || window.innerWidth < px(640)) && menu.pref.ids.length>0}
            onAltezza={setAltezzaBarra}
            musica={!menu.pref.minimo && <MusicaInBarra music={music} onMusicToggle={onMusicToggle} onMusicNext={onMusicNext} onMusicVolume={onMusicVolume} onMusicStop={onMusicStop} onMusicRoom={onMusicRoom} onClose={handleClose} />}
            tasti={!menu.pref.minimo && tastiMenu(comandi,menu.pref.ids,nomiNeiTasti)}
            coda={<TastoBarra nome="Altro" conNome={nomiNeiTasti} glifo={<Simbolo tipo="more"/>} onClick={()=>setPanel("more")}/>}
          />

          <div className="rm-bassa"
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 25,
              padding: "4px 16px calc(6px + env(safe-area-inset-bottom))",
              background:tinta,
              backdropFilter:"blur(8px)",
              borderTop:"1px solid "+C.border,
              animation:"bc-fade-in .2s ease-out",
              accentColor:C.accent,
            }}
          >
            <BarraBassa comandi={comandi} pref={menu.pref} turn={turn} progress={progress} locReady={locReady}
              vai={valore=>{
                const cfi=epubRef.current?.locations.cfiFromPercentage(valore);
                if(!cfi)return;
                muovi();
                segnoDaTenere.current=null;
                assestamento.current++;
                setVelo(false);
                rendRef.current?.display(cfi);
              }}>
            <div className="rm-stato">
              <span>{locReady ? [`${pct}%`, !menu.pref.minimo && resta].filter(Boolean).join(" · ") : pagineMute ? "pagine non misurabili" : "misuro le pagine…"}</span>
              <span>
                {[
                  capitolo,
                  settings.flow === "scrolled"
                    ? "scorrimento"
                    : pagine
                      ? `pag. ${pagine.n} di ${pagine.tot}`
                      : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "…"}
              </span>
            </div>
            </BarraBassa>
          </div>
        </>
      )}

      {Object.hasOwn(sezioni,panel) && (
        <Panel compatto key={panel} title={sezioni[panel]} onClose={()=>setPanel(null)}>
          {["more","custom"].includes(panel) ? (
            <AltriComandi menu={menu} comandi={comandi} personalizza={panel==="custom"} apri={setPanel} extra={<>
              <button onClick={()=>setPanel("word")}><Simbolo tipo="word"/>Dizionario</button>
              <button onClick={()=>setPanel("info")}><Simbolo tipo="info"/>Informazioni sul libro</button>
              <button onClick={()=>setPanel("stats")}><Simbolo tipo="stats"/>Statistiche di lettura</button>
              <button onClick={()=>{
                try { localStorage.bc_aa_scheda="Voltata" } catch {}
                setPanel("settings");
              }}><Simbolo tipo="diag"/>Diagnostica voltata</button>
            </>}/>
          ) : panel==="word" ? (
            <form className="rm-lista" onSubmit={e=>{e.preventDefault();defineSelection(e.currentTarget.elements.term.value.trim())}}>
              <input name="term" placeholder="Parola o frase" aria-label="Parola o frase" required/>
              <button>Cerca nel dizionario</button>
            </form>
          ) : <div className="rm-lista">
            {panel==="info" && <><strong>{book.title}</strong><p>{book.author}</p><p>EPUB · {capitolo}</p></>}
            {panel==="stats" && <>
              <strong>{pct}% letto · {resta}</strong>
              <p>{capitolo} {pagine && " · Pagina "+pagine.n+" di "+pagine.tot}</p>
              <p>{marks.length} segnalibri · {hls.length} evidenziazioni</p>
            </>}
            {panel==="removeMark" && <>
              <button onClick={()=>setPanel(null)}>Mantieni</button>
              {corrente && <button onClick={()=>{removeMark(corrente);setPanel(null);notify("Segnalibro rimosso")}}>Rimuovi segnalibro</button>}
            </>}
            {panel==="timer" && <>
              <p>Alla scadenza si chiude il libro e si fermano voce e musica. Uscendo prima, il timer si annulla.</p>
              {fine && <button onClick={()=>{impostaFine(null);setPanel(null)}}>Annulla timer delle {new Date(fine).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}</button>}
              {[15,30,45,60].map(n=><button key={n} onClick={()=>{impostaFine(Date.now()+60000*n);setPanel(null)}}>{n} minuti</button>)}
            </>}
          </div>}
        </Panel>
      )}

      {selMenu && (
        <div
          style={{
            position: "absolute",
            // IL MENU DELLA SELEZIONE STA IN CIMA, e non e' una questione di
            // gusto: Android, quando selezioni una parola, apre la SUA
            // scheda di dizionario appoggiata al bordo di sotto — sempre lo
            // stesso posto, sempre la stessa altezza. Il nostro menu stava
            // a `bottom: 24`, cioe' esattamente li' sotto, e quella scheda
            // se lo mangiava: «Dizionario», «Chi è costui?» e i colori
            // dell'evidenziazione diventavano irraggiungibili proprio nel
            // momento in cui servono (segnalato con la fotografia: «continuano
            // a sovrapporsi», col nostro menu che spuntava per trenta pixel
            // da dietro la scheda di Google).
            //
            // In cima invece la scheda di sistema non ci arriva mai. Resta la
            // barretta degli strumenti di Android, che pero' **si sposta col
            // testo selezionato** invece di stare inchiodata a un bordo:
            // quella la si incontra ogni tanto, non tutte le volte. Non si
            // puo' misurare l'una ne' l'altra da dentro la pagina — sono
            // finestre del sistema — quindi la scelta e' fra un incontro
            // garantito e uno occasionale.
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
            boxShadow: `0 8px 30px #00000088`,
            animation: "bc-fade-in 0.2s ease-out",
          }}
        >
          {HL_COLORS.map((c) => (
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
          {sembraUnNome(selMenu.text) && (
            <button
              onClick={() => chiE(selMenu.text.trim(), selMenu.cfi)}
              style={{
                marginLeft: 4,
                padding: "6px 12px",
                borderRadius: R.tondo,
                border: `1px solid ${C.accent}88`,
                color: C.accent,
                fontSize: F.nota,
                whiteSpace: "nowrap",
              }}
            >
              👤 Chi è
            </button>
          )}
          {settings.dizionario !== false && wordCount(selMenu.text) <= PHRASE_WORDS && (
            <button
              onClick={()=>defineSelection()}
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
              {wordCount(selMenu.text) > 1 ? "🔎 Significato" : "📖 Definisci"}
            </button>
          )}
          <button onClick={() => setSelMenu(null)} style={{ color: C.muted, fontSize: F.nota, marginLeft: 4 }}>
            Annulla
          </button>
        </div>
      )}

      {panel === "settings" && (
        <PannelloAa s={settings} cambia={updateSettings} profilo={profilo} scegli={cambiaProfilo}
          reset={()=>cambiaProfilo(profilo,true)} chiudi={()=>setPanel(null)}>
          {(scheda,C)=><>
          {scheda===1 && <>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <button
              onClick={() => updateSettings({ flow: "paginated" })}
              style={{
                flex: 1, padding: "9px 0", borderRadius: R.piccolo, fontSize: F.nota,
                border: `1px solid ${paginated ? C.accent : C.border}`,
                color: paginated ? C.accent : C.muted,
              }}
            >
              Pagine
            </button>
            <button
              onClick={() => updateSettings({ flow: "scrolled" })}
              style={{
                flex: 1, padding: "9px 0", borderRadius: R.piccolo, fontSize: F.nota,
                border: `1px solid ${!paginated ? C.accent : C.border}`,
                color: !paginated ? C.accent : C.muted,
              }}
            >
              Scorrimento
            </button>
            {/* IN PIEDI LA DOPPIA PAGINA NON ESISTE, e la levetta non
                decide niente: `minSpreadWidth` sta a metà fra il lato
                corto e quello lungo dello schermo, quindi col tablet in
                verticale la facciata è una sola comunque sia messa. Un
                comando che non cambia nulla e' peggio di un comando che
                manca (chiesto dal lettore di toglierlo). Sdraiando il
                tablet ricompare da solo. */}
            {!inPiedi && (
              <button
                onClick={() => updateSettings({ spread: settings.spread === "auto" ? "none" : "auto" })}
                disabled={!paginated}
                style={{
                  flex: 1, padding: "9px 0", borderRadius: R.piccolo, fontSize: F.nota,
                  border: `1px solid ${C.border}`,
                  color: paginated ? C.muted : C.dim,
                }}
              >
                {settings.spread === "auto" ? "Doppia: auto" : "Pagina singola"}
              </button>
            )}
          </div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: F.nota, color: puoGiustificare ? C.muted : C.dim }}>Colonna come in stampa</span>
              <button
                onClick={() => updateSettings({ justify: !settings.justify })}
                disabled={!puoGiustificare}
                style={{
                  padding: "6px 16px",
                  borderRadius: R.tondo,
                  fontSize: F.nota,
                  border: `1px solid ${settings.justify && puoGiustificare ? C.accent : C.border}`,
                  color: !puoGiustificare ? C.dim : settings.justify ? C.accent : C.muted,
                  background: settings.justify && puoGiustificare ? `${C.accent}14` : "transparent",
                }}
              >
                {!puoGiustificare ? "Non si può" : settings.justify ? "Attiva ✒" : "Spenta"}
              </button>
            </div>
            <p style={{ margin: "5px 0 0", fontSize: F.minuscolo, color: C.muted, lineHeight: 1.45 }}>
              {puoGiustificare
                ? "Testo giustificato e parole sillabate a fine riga, come su carta."
                : !lingua?.dichiarata
                  ? "Questo tomo non dichiara la sua lingua, e senza lingua non si sillaba: giustificarlo aprirebbe fiumi di bianco fra le parole."
                  : "Questo browser non sa sillabare in questa lingua — l'ho provato qui, su questo dispositivo. Giustificare senza poter spezzare le parole aprirebbe fiumi di bianco, e allora meglio il bordo a bandiera."}
            </p>
          </div>
          {/* Come si segna un paragrafo nuovo. Il rientro lo mette il
              LIBRO, non noi: su una pagina di dialoghi diventa una scaletta
              di righe che partono tutte spostate, e da lì è nata la
              domanda del lettore. E il terzo modo non tocca niente: gli
              stacchi restano solo dove li ha messi l'editore. Tre tasti
              come la svolta: una preferenza scritta male non è nessuno
              dei tre, e vale «Rientrati». */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: F.nota, color: C.muted }}>Paragrafi</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {[
                  ["rientro", "Rientrati"],
                  ["stacco", "Staccati"],
                  ["libro", "Come nel libro"],
                ].map(([id, nome]) => {
                  const scelto = MODI_PARAGRAFI.includes(settings.paragrafi)
                    ? settings.paragrafi === id
                    : id === "rientro";
                  return (
                    <button
                      key={id}
                      onClick={() => updateSettings({ paragrafi: id })}
                      style={{
                        padding: "6px 12px",
                        borderRadius: R.tondo,
                        fontSize: F.nota,
                        border: `1px solid ${scelto ? C.accent : C.border}`,
                        color: scelto ? C.accent : C.muted,
                        background: scelto ? `${C.accent}14` : "transparent",
                      }}
                    >
                      {nome}
                    </button>
                  );
                })}
              </div>
            </div>
            <p style={{ margin: "5px 0 0", fontSize: F.minuscolo, color: C.muted, lineHeight: 1.45 }}>
              {settings.paragrafi === "stacco"
                ? "Tutte le righe partono dallo stesso punto, e fra un paragrafo e l'altro c'è un respiro."
                : settings.paragrafi === "libro"
                  ? "Rientri e spazi restano come li ha messi l'editore: uno stacco c'è solo dove il libro l'ha previsto. Nei convertiti male può venire arioso — è il file, non l'app."
                  : "La prima riga rientra, come in un romanzo stampato: è il rientro che il libro si porta dietro, e lo stacco di troppo se ne va."}
            </p>
          </div>
          </>}
          {scheda===2 && <>
          <div style={{marginBottom:14}}>
            <div>
              <h4 style={{marginTop:0}}>Effetto di voltata</h4>
              <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
                {[
                  ["carta", "Carta realistica"],
                  ["spazzata", "Spazzata"],
                  ["dissolvenza", "Dissolvenza"],
                  ["nessuna", "Nessuna"],
                ].map(([id, nome]) => (
                  <button
                    key={id}
                    aria-pressed={settings.svolta===id}
                    onClick={() => updateSettings({ svolta: id })}
                    style={{
                      padding: "6px 12px",
                      borderRadius: R.tondo,
                      fontSize: F.nota,
                      border: `1px solid ${settings.svolta === id ? C.accent : C.border}`,
                      color: settings.svolta === id ? C.accent : C.muted,
                      background: settings.svolta === id ? `${C.accent}14` : "transparent",
                    }}
                  >
                    {nome}
                  </button>
                ))}
              </div>
            </div>
            <p style={{ margin: "5px 0 0", fontSize: F.minuscolo, color: C.muted, lineHeight: 1.45 }}>
              {settings.svolta === "carta"
                ? (continuaCarta ? "Carta V7.6" : progressiva ? "Carta V7.5" : morbida ? "Carta V7.4" : uniforme ? "Carta V7.3" : stabile ? "Carta V7.2" : fluida ? "Carta V7.1" : settima ? "Carta V7" : "Carta V6.2") + " · Trascina o tocca il bordo in orizzontale con Doppia: auto. In pagina singola resta la dissolvenza."
                : settings.svolta === "spazzata"
                ? "Il foglio scorre via come sfogliato. È la più bella e la più cara: il browser fotografa la pagina due volte, e su uno schermo che fatica l'attesa prima del movimento si sente."
                : settings.svolta === "dissolvenza"
                  ? "Un velo color carta copre, la pagina cambia sotto, il velo scende. Non fotografa niente: costa quanto voltare e basta."
                  : "La pagina cambia e via. Al cambio di capitolo resta comunque il velo: lì la misura si assesta, e mostrarla mentre si assesta sarebbe peggio."}
            </p>
          </div>
          {settings.svolta==="carta" && <OpzioniCarta colori={C} settings={settings} cambia={updateSettings} diagnosi={diagnosi.current}/>}
          </>}
          {scheda===3 && <>
          <button className="rm-configura" onClick={()=>setPanel("custom")}><Simbolo tipo="settings"/>Personalizza barra</button>
          <ProfiliLettura id={profilo} soloComandi colori={C}/>
          {/* Il dizionario dell'app si spegne: chi preferisce quello del
              tablet, che Android apre da sé sulla selezione, non deve
              trovarsi il nostro tasto in mezzo ai colori. */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: F.nota, color: C.muted }}>Dizionario dell'app</span>
              <button
                onClick={() => updateSettings({ dizionario: settings.dizionario === false })}
                style={{
                  padding: "6px 16px",
                  borderRadius: R.tondo,
                  fontSize: F.nota,
                  border: `1px solid ${settings.dizionario !== false ? C.arcane : C.border}`,
                  color: settings.dizionario !== false ? C.arcane : C.muted,
                  background: settings.dizionario !== false ? `${C.arcane}14` : "transparent",
                }}
              >
                {settings.dizionario !== false ? "Attivo 📖" : "Spento"}
              </button>
            </div>
            <p style={{ margin: "5px 0 0", fontSize: F.minuscolo, color: C.muted, lineHeight: 1.45 }}>
              {settings.dizionario !== false
                ? "Sulla parola selezionata compare «Definisci»: la scheda dell'app, con la resa italiana e il dizionario sul dispositivo."
                : "Sulla selezione resta solo il dizionario del tablet, quello che Android apre da sé. Il glossario della saga e «Chi è» restano."}
            </p>
          </div>
          {(haGlossario(book) || nomiQui) && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <span style={{ fontSize: F.nota, color: C.muted }}>Segna i termini della saga</span>
              <button
                onClick={() => updateSettings({ terms: !settings.terms })}
                style={{
                  padding: "6px 16px",
                  borderRadius: R.tondo,
                  fontSize: F.nota,
                  border: `1px solid ${settings.terms ? C.arcane : C.border}`,
                  color: settings.terms ? C.arcane : C.muted,
                  background: settings.terms ? `${C.arcane}14` : "transparent",
                }}
              >
                {settings.terms ? "Attivo 📖" : "Spento"}
              </button>
            </div>
          )}
          {/* Il timbro della build ANCHE qui, non solo in fondo alla
              Libreria: il service worker sta in modalita' prompt e il
              banner della nuova versione non compare mai a lettore aperto,
              quindi si puo' restare indietro di parecchi rilasci proprio
              mentre si giudica una modifica al lettore. Qui si legge senza
              uscire dal libro. */}
          <p style={{ marginTop: 14, fontSize: F.minuscolo, color: C.muted, textAlign: "center" }}>
            versione {typeof __BC_VERSIONE__ !== "undefined" ? __BC_VERSIONE__ : "?"}
          </p>
          </>}
          </>}
        </PannelloAa>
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

      {/* NON SONO TORNATO DOV'ERI, E TE LO DICO. Un ripiego silenzioso è la
          metà peggiore del difetto: senza questa riga il lettore si ritrova
          a pagina uno e non ha modo di sapere se il suo segno è ancora da
          qualche parte — e col vecchio flush infatti non c'era più. */}
      {ritornoFallito && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: px(84),
            zIndex: 26,
            width: `min(${px(640)}px, 92vw)`,
            padding: "12px 16px",
            borderRadius: R.medio,
            border: `1px solid ${C.border}`,
            background: C.card,
            boxShadow: "0 12px 40px rgba(0,0,0,0.45)",
            animation: "bc-fade-in 0.25s ease-out",
          }}
        >
          <p style={{ margin: 0, fontSize: F.nota, color: C.text, lineHeight: 1.5 }}>
            🔖 Non sono riuscito a tornare al punto dov'eri, e riparto{" "}
            {daSegnalibro ? "dal tuo ultimo segnalibro" : "dall'inizio"}.{" "}
            <strong>Il tuo segno è ancora salvato</strong>: chiudi e riapri il libro per riprovare.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              onClick={() => {
                // adottare questa posizione è una scelta, e va fatta a mano:
                // da qui in poi il segno vecchio non serve più
                segnoDaTenere.current = null;
                setRitornoFallito(false);
              }}
              style={{
                padding: "8px 14px",
                borderRadius: R.tondo,
                border: `1px solid ${C.arcane}66`,
                color: C.arcane,
                fontSize: F.piccolo,
              }}
            >
              Riparto da qui
            </button>
            <button
              onClick={() => setRitornoFallito(false)}
              style={{
                padding: "8px 14px",
                borderRadius: R.tondo,
                border: `1px solid ${C.border}`,
                color: C.muted,
                fontSize: F.piccolo,
              }}
            >
              Ho capito
            </button>
          </div>
        </div>
      )}

      {/* il libro spezzato si dice DOVE si legge, non in un referto da
          andare a cercare: è lo standard che il testo copra la pagina */}
      {cucitura && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            // come il gemello qui sopra: sta SOPRA la barra in basso, e la
            // barra cresce con la levetta — un 84 nudo a scala doppia
            // finisce sotto la barra
            bottom: px(84),
            zIndex: 26,
            width: `min(${px(640)}px, 92vw)`,
            padding: "12px 16px",
            borderRadius: R.medio,
            border: `1px solid ${C.border}`,
            background: C.card,
            boxShadow: "0 12px 40px rgba(0,0,0,0.45)",
            animation: "bc-fade-in 0.25s ease-out",
          }}
        >
          <p style={{ margin: 0, fontSize: F.nota, color: C.text, lineHeight: 1.5 }}>
            📖 Questo libro è spezzato in più pezzi: le pagine possono finire a metà frase, con un
            vuoto sotto.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              onClick={ricuciOra}
              disabled={cucitura === "cucio"}
              style={{
                padding: "8px 14px",
                borderRadius: R.tondo,
                border: `1px solid ${C.arcane}66`,
                color: cucitura === "cucio" ? C.muted : C.arcane,
                fontSize: F.piccolo,
              }}
            >
              {cucitura === "cucio" ? "🪡 Ricucio…" : "🪡 Ricucilo ora — il segno resta dov'è"}
            </button>
            <button
              onClick={piuTardi}
              style={{
                padding: "8px 14px",
                borderRadius: R.tondo,
                border: `1px solid ${C.border}`,
                color: C.muted,
                fontSize: F.piccolo,
              }}
            >
              Più tardi
            </button>
          </div>
        </div>
      )}
      {tavola && <Tavola src={tavola.src} alt={tavola.alt} onClose={() => setTavola(null)} />}
      {/* la nota a piè di pagina, sul posto: la pagina sotto non si è
          mossa, quindi «tornare al punto in cui ero» è chiudere la scheda */}
      {nota && (
        <Panel title="Nota a piè di pagina" onClose={() => setNota(null)}>
          <p style={{ margin: 0, fontSize: F.corpo, lineHeight: 1.6, color: C.text }}>
            {nota.pezzi.map((p, i) =>
              p.tipo === "testo" ? (
                <span key={i}>{p.testo}</span>
              ) : (
                // il rimando annidato resta AL SUO POSTO nella frase, dove
                // l'autore l'ha messo: un segno di nota spostato altrove non
                // vuol dire più niente. Il bersaglio però si allarga, come
                // sulla pagina — un asterisco è alto dieci pixel.
                <button
                  key={i}
                  onClick={() => apriNotaRef.current(p.href, null, nota.base, true)}
                  style={{
                    // il bersaglio è largo (il segno è alto dieci pixel),
                    // ma i margini negativi glielo tolgono di dosso otticamente:
                    // un asterisco staccato dalla frase da mezzo centimetro
                    // non sembra più il segno di quella frase
                    padding: "8px 9px",
                    margin: "-8px -7px",
                    verticalAlign: "baseline",
                    color: C.accent,
                    fontSize: F.corpo,
                    lineHeight: 1.6,
                  }}
                >
                  {p.segno}
                </button>
              )
            )}
          </p>
          {nota.sotto?.length > 0 && (
            <button
              onClick={tornaNota}
              style={{
                marginTop: 12,
                padding: "8px 14px",
                borderRadius: R.tondo,
                border: `1px solid ${C.border}`,
                color: C.text,
                fontSize: F.piccolo,
              }}
            >
              ↩ Torna alla nota di prima
            </button>
          )}
          <p style={{ margin: "12px 0 0", fontSize: F.minuscolo, color: C.muted }}>
            Chiudi e sei esattamente dove eri: la pagina non si è mossa.
          </p>
        </Panel>
      )}
      {panel === "toc" && (
        <Panel title="Indice" onClose={() => setPanel(null)}>
          {toc.length === 0 ? (
            <p style={{ color: C.muted }}>Questo tomo non ha un indice.</p>
          ) : (
            toc.map((t, i) => (
              <button
                key={i}
                onClick={() => goTo(t.href)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "10px 6px",
                  paddingLeft: 6 + t.depth * 18,
                  fontSize: F.corpo,
                  color: t.depth === 0 ? C.text : C.muted,
                  borderBottom: `1px solid ${C.border}44`,
                }}
              >
                {t.label}
              </button>
            ))
          )}
        </Panel>
      )}

      {panel === "marks" && (
        <Panel title="Segnalibri" onClose={() => setPanel(null)}>
          <button
            disabled={marks.some(m=>m.cfi===live.current.cfi)}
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
            {marks.some(m=>m.cfi===live.current.cfi)?"Pagina già salvata":"📑 Salva qui"}
          </button>
          {!!marks.length && <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",paddingBottom:12}}>
            <input type="search" aria-label="Filtra i segnalibri" placeholder={"Cerca tra i segnalibri ("+marks.length+")"} value={ricercaSegni}
              onChange={e=>cercaSegni(e.target.value)} style={{flex:"1 1 190px",minWidth:0,padding:12,borderRadius:R.piccolo,border:"1px solid "+C.border,background:C.bg,color:C.text,fontSize:F.nota}}/>
            <select aria-label="Ordine dei segnalibri" value={ordineSegni} onChange={e=>ordinaSegni(e.target.value)}
              style={{background:C.bg,color:C.text,border:"1px solid "+C.border,padding:11,borderRadius:R.piccolo,fontSize:F.nota}}>
              <option value="recenti">Più recenti</option><option value="libro" disabled={!locReady}>Ordine di lettura</option>
            </select>
          </div>}
          {!!marks.length && !marks.some(m=>m.label?.toLowerCase().includes(ricercaSegni.trim().toLowerCase()) || !ricercaSegni.trim()) && <p style={{color:C.muted}}>Nessun risultato. Prova un altro capitolo.</p>}
          {marks.length === 0 ? (
            <p style={{ color: C.muted }}>Nessun segnalibro ancora.</p>
          ) : (
            // L'ULTIMO MESSO STA IN CIMA (chiesto dal lettore). L'elenco
            // seguiva l'ordine di inserimento, quindi il segnalibro appena
            // riposto finiva in fondo, sotto tutti quelli di mesi fa —
            // e quello che si va a riprendere quasi sempre è l'ultimo.
            // Si ordina solo per mostrare: nello storage l'ordine di
            // nascita resta, ed è quello su cui si fondono i dispositivi.
            marks.filter(m=>!ricercaSegni.trim() || m.label?.toLowerCase().includes(ricercaSegni.trim().toLowerCase()))
              .sort((a,b)=>{
                if(ordineSegni==="libro" && locReady){
                  try{return epubRef.current.locations.percentageFromCfi(a.cfi)-epubRef.current.locations.percentageFromCfi(b.cfi)}catch{/* segno remoto */}
                }
                return (b.createdAt||0)-(a.createdAt||0);
              })
              .map((m) => {
              const pct = markPct(m.cfi);
              const stale = /^Segnalibro( al \d+%)?$/.test(m.label);
              const title = stale && pct ? `Segnalibro al ${pct}%` : m.label;
              const sub = [
                m.cfi===live.current.cfi ? "Sei qui" : "",
                pct && !stale && !title?.endsWith("%") ? `al ${pct}%` : "",
                new Date(m.createdAt).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
              ].filter(Boolean).join(" · ");
              return (
              <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, borderBottom: `1px solid ${C.border}44` }}>
                <button
                  onClick={() => goTo(m.cfi)}
                  style={{ flex: 1, textAlign: "left", padding: "11px 6px", fontSize: F.corpo, color: C.text }}
                >
                  {title}
                  <span style={{ display: "block", fontSize: F.minuscolo, color: C.muted }}>
                    {sub}
                  </span>
                </button>
                {eliminaSegno===m.id ? <div style={{display:"flex",flexWrap:"wrap",maxWidth:"50%"}}>
                  <button onClick={()=>confermaSegno(null)} style={{color:C.text,padding:12,fontSize:F.nota}}>Annulla</button>
                  <button onClick={()=>{removeMark(m);confermaSegno(null)}} style={{color:C.accent,padding:12,fontSize:F.nota}}>Conferma</button>
                </div> : <button onClick={()=>confermaSegno(m.id)} aria-label="Elimina segnalibro" style={{color:C.muted,padding:12,fontSize:F.nota}}>Elimina</button>}
              </div>
              );
            })
          )}
        </Panel>
      )}

      {panel === "hl" && (
        <Panel title="Evidenziazioni" onClose={() => setPanel(null)}>
          <HighlightList
            highlights={hls}
            onGoTo={(h) => h.cfi && goTo(h.cfi)}
            onChange={saveNotes}
            onRemove={removeHighlight}
            empty="Seleziona un passaggio nel testo per evidenziarlo: lo ritroverai qui."
          />
        </Panel>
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

      {panel === "dict" && (
        <DictionaryCard dict={dict} book={book} alto={chrome ? altezzaBarra + px(12) : px(26)} onClose={() => setPanel(null)} />
      )}
      {panel === "search" && (
        <Panel title="Cerca nel libro" onClose={() => setPanel(null)}>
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
              {searchState.busy ? "…" : "Cerca"}
            </button>
          </div>
          {searchState.busy && <p style={{ color: C.muted }}>Sfoglio le pagine…</p>}
          {searchState.results && searchState.results.length === 0 && (
            <p style={{ color: C.muted }}>Nessuna traccia di «{query}» in questo tomo.</p>
          )}
          {searchState.results?.map((r, i) => (
            <button
              key={i}
              onClick={() => goTo(r.cfi, true)}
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
              {r.excerpt}
            </button>
          ))}
        </Panel>
      )}
    </div>
  );
}
