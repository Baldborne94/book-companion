import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { C, FONT_TITLE, F, R, px } from "../data/constants.js";
import { pianta, MODI, modoDellaSala, ricordaModo, STANZA, NOMI_DELLE_STANZE, latoWarhammer } from "../lib/sala.js";
import { posterDellaStanza } from "../lib/posterSala.js";
import { POSTI_IMMAGINE, postiDellaStanza, LATO_IMMAGINE_STANZA, immaginiDellaStanza, aggiungiImmagini, togliImmagine, ARRIVATE } from "../lib/immaginiStanza.js";
import { preparaCopertina } from "../lib/copertina.js";
import { retroDelLibro } from "../lib/retroSala.js";
import { getFile } from "../lib/bookStore.js";
import { creaSala, webglPossibile } from "../lib/sala3d.js";
import { annotaErrore } from "../lib/registro.js";
import { vocePerVisita, segnaVisita } from "../lib/fotogrammiSala.js";
import Levetta from "./Levetta.jsx";
import { suoniAccesi, segnaSuoni, sorgenteDelSuono } from "../lib/suoniSala.js";
import { sguardoDellaLevetta } from "../lib/levetta.js";
import { ePreferito, preferiteVive, leggiPreferite } from "../lib/raccoltePreferite.js";
import { indiceLibri, getProgress, getStatus, getFinished } from "../lib/library.js";
import { statisticheSala, statisticheWarhammer, statisticheManga, FUMETTI_SINGOLI } from "../lib/statisticheSala.js";
import { miniaturaDi } from "./BookCover.jsx";

// LA SALA: la biblioteca in cui si cammina. La pianta la decide
// `lib/sala.js`, la scena la disegna `lib/sala3d.js`; qui ci sono solo i
// comandi a schermo. Sta SOTTO la scheda del libro e i lettori: un libro
// aperto da qui si legge sopra la sala, che intanto si ferma (`ferma`), e
// chiuso il libro ci si ritrova davanti allo scaffale da cui lo si è preso.
// a dito (il tablet): le due levette, il trascinamento e il tocco
const COMANDI_A_DITO = [
  ["Levetta sinistra", "cammini avanti, indietro e di lato; oltre il cerchio corri"],
  ["Levetta destra", "ti giri e guardi in su e in giù; poco spinta, piano"],
  ["Trascina", "guardati intorno anche col dito sulla scena"],
  ["Tocco", "prendi il libro che tocchi, poi aprilo"],
  ["Abbassati", "per i ripiani bassi, e rialzati"],
];
const COMANDI = [
  ["W S o ↑ ↓", "avanti e indietro"],
  ["← →", "girati"],
  ["A D", "un passo di lato"],
  ["M", "la mappa: vai dritto a un reparto o a una serie"],
  ["Mouse", "guardati intorno"],
  ["Clic", "prendi il libro che punti, poi aprilo"],
  ["F", "gira il libro che hai in mano: sul retro la sua quarta di copertina"],
  ["Q o tasto destro", "rimettilo a posto"],
  ["Maiusc", "corri"],
  ["C", "abbassati per i ripiani bassi, e rialzati"],
  ["Rotella", "avvicina o allontana lo sguardo"],
  ["Esc", "fermati"],
];

// LE STANZE, come le dicono i tasti e il pannello: il nome, e il tasto della
// mappa che ci porta
// chi trova una stanza senza libri: cosa ci arrivera'
const VUOTA = { [STANZA.libri]: "i libri", [STANZA.fumetti]: "i fumetti", [STANZA.manga]: "i manga", [STANZA.warhammer]: "i libri di Warhammer" };
const STANZE = {
  [STANZA.biblioteca]: { nome: NOMI_DELLE_STANZE[STANZA.biblioteca], vai: "🏛 Torna nella rotonda" },
  [STANZA.libri]: { nome: NOMI_DELLE_STANZE[STANZA.libri], vai: "📚 Vai nella sala dei Libri" },
  [STANZA.fumetti]: { nome: NOMI_DELLE_STANZE[STANZA.fumetti], vai: "💥 Vai nella fumetteria" },
  [STANZA.warhammer]: { nome: NOMI_DELLE_STANZE[STANZA.warhammer], vai: "⚔ Vai nella stanza di Warhammer" },
  [STANZA.manga]: { nome: NOMI_DELLE_STANZE[STANZA.manga], vai: "🏮 Vai nella stanza dei Manga" },
};

// un'immagine scelta, pronta per la tela della scena (o niente)
// gli emblemi di tutte le stanze (uno per posto `uno`), per la scena
const EMBLEMI = POSTI_IMMAGINE.filter((x) => x.uno).map((x) => x.id);
const caricaImmagine = (url) =>
  new Promise((ok) => {
    if (!url) return ok(null);
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = url;
  });

const COME = {
  genere: "per genere, e dentro per autore",
  autore: "per autore, dalla A alla Z",
  saga: "prima le grandi saghe con le loro serie, poi le altre saghe, poi i volumi singoli",
};

function CercaNellaStanza({ pianta, catalogo, testo, cambia, vai, stile }) {
  const [limite, setLimite] = useState(20);
  const indice = useMemo(() => {
    const posti = new Map();
    pianta.moduli.forEach((m, i) => {
      if (m.reparto) for (const libro of m.libri) posti.set(libro.id, i);
    });
    if (!posti.size) return null;
    return { posti, cerca: indiceLibri([...posti.keys()].map(id => catalogo.get(id)).filter(Boolean)) };
  }, [pianta, catalogo]);
  const risultati = useMemo(() => indice && testo.trim() ? indice.cerca(testo) : [], [indice, testo]);
  if (!indice) return null;
  return (
    <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>
      <input type="search" aria-label="Cerca nella stanza" placeholder="Titolo, autore o saga in questa stanza"
        value={testo} onChange={e => { setLimite(20); cambia(e.target.value); }}
        style={{ ...stile, width: "100%", boxSizing: "border-box" }} />
      {testo.trim() && <span role="status" style={{ color: C.muted, fontSize: F.nota }}>
        {risultati.length ? "Tocca un titolo per raggiungere lo scaffale" : "Nessun libro trovato in questa stanza"}
      </span>}
      <div style={{ display: "grid", gap: 5, maxHeight: "28vh", overflowY: "auto" }}>
        {risultati.slice(0, limite).map(b => <button key={b.id} style={{ ...stile, textAlign: "left" }}
          onClick={() => vai(indice.posti.get(b.id))}>{b.title}{b.author && " · " + b.author}</button>)}
        {risultati.length > limite && <button style={stile} onClick={() => setLimite(n => n + 20)}>Mostra altri risultati</button>}
      </div>
    </div>
  );
}

export default function Sala({ ricercaIniziale = "", books, syncAt, ferma = false, musica = false, onClose, onRead, onOpenBook, onSaveMeta }) {
  const tela = useRef(null);
  const sala = useRef(null);
  const fermaRef = useRef(ferma);
  fermaRef.current = ferma;
  // I SUONI DELLA STANZA (`lib/suoniSala.js`): accesi o spenti dal pannello,
  // e piu' bassi sotto la musica del lettore
  const [suoniSi, setSuoniSi] = useState(suoniAccesi);
  const suoniRef = useRef(suoniSi);
  suoniRef.current = suoniSi;
  const musicaRef = useRef(musica);
  musicaRef.current = musica;
  const [stato, setStato] = useState({ bloccato: false, libero: false });
  // A DITO (il tablet del lettore): la levetta al posto dei tasti, e niente
  // mouse da bloccare; si decide sul puntatore principale
  const [dito] = useState(() => !!window.matchMedia?.("(pointer: coarse)").matches);
  const [pronta, setPronta] = useState(false);
  const [entrato, setEntrato] = useState(false);
  const [puntato, setPuntato] = useState(null);
  const [inMano, setInMano] = useState(null);
  const [dove, setDove] = useState(null);
  const [velo, setVelo] = useState(false);
  const [guasto, setGuasto] = useState(null);
  const [ricerca, setRicerca] = useState(ricercaIniziale);
  const [elenco, setElenco] = useState(false);
  const [chino, setChino] = useState(false);
  // come stanno gli scaffali: per genere, per autore o per saga (`MODI`)
  const [modo, setModo] = useState(modoDellaSala);
  // LA STANZA in cui si e': la sala grande, quella di Warhammer o quella dei
  // Manga (`STANZA`); chi passa da una porta comincia davanti alla porta da
  // cui arriva (`viaPorta`: la stanza di prima, `arrivi` della pianta)
  const [stanza, setStanza] = useState(STANZA.biblioteca);
  const [viaPorta, setViaPorta] = useState(null);
  const vaiNellaStanza = (verso) => {
    setViaPorta(stanza);
    setElenco(false);
    setStanza(verso);
  };
  const sbloccatoAlle = useRef(0);

  // LA PIANTA SI FA QUANDO SI ENTRA, E QUANDO SI CAMBIA DISPOSIZIONE: non a
  // ogni scheda che cambia (la sincronizzazione, il riconoscimento delle
  // saghe a riposo). Visto provando: appena entrati arrivava «1 saga trovata
  // nel catalogo», la sala si ricostruiva e si tornava all'ingresso. La disposizione cambia al prossimo ingresso.
  // Titoli, autori e cuori seguono il catalogo durante la visita.
  const catalogo = useMemo(() => new Map(books.map(b => [b.id, b])), [books]);
  const attuale = useRef(catalogo);
  const preferite = useMemo(() => preferiteVive(leggiPreferite()), [books, syncAt, ferma]);
  const libri = useRef(books);
  libri.current = books;
  const p = useMemo(() => pianta(libri.current, modo, stanza), [modo, stanza]);
  const warhammer = p.stanza === STANZA.warhammer;
  // le stanze con le immagini scelte dal lettore
  const aTema = postiDellaStanza(p.stanza).length > 0;
  // nella rotonda gli stendardi alla porta di Warhammer portano gli emblemi
  // delle due metà: le scelte si leggono anche lì
  const conImmagini = aTema || p.stanza === STANZA.biblioteca;
  // UNA TELA NUOVA PER OGNI SALA: chi se ne va rende il contesto 3D
  // (`forceContextLoss`), e una sala ricostruita sulla stessa tela (cambio di
  // disposizione) lo trovava perso e diceva che il browser non sa disegnare
  // in 3D (preso dalla scena e2e)
  // LE IMMAGINI DELLE STANZE A TEMA, scelte dal lettore
  // (`lib/immaginiStanza.js`): per posto, la chiave e un indirizzo da
  // rendere quando cambiano. La stanza si costruisce dopo averle lette, e si
  // ricostruisce quando il lettore ne sceglie o ne toglie una.
  const [scelte, setScelte] = useState(null);
  const [vediImmagini, setVediImmagini] = useState(false);
  const [mettendo, setMettendo] = useState(null);
  const rileggiImmagini = () =>
    immaginiDellaStanza()
      .catch(() => ({}))
      .then((tutte) => {
        const nuove = Object.fromEntries(POSTI_IMMAGINE.map((x) => [x.id, (tutte[x.id] || []).map(({ chiave, blob }) => ({ chiave, url: URL.createObjectURL(blob) }))]));
        setScelte(nuove);
      });
  useEffect(() => {
    if (conImmagini && !scelte) rileggiImmagini();
  }, [conImmagini, scelte]);
  // quelle arrivate da un altro dispositivo (la sincronizzazione) si rileggono
  useEffect(() => {
    if (!conImmagini) return undefined;
    const via = () => rileggiImmagini();
    window.addEventListener(ARRIVATE, via);
    return () => window.removeEventListener(ARRIVATE, via);
  }, [conImmagini]);
  useEffect(
    () => () => {
      for (const l of Object.values(scelte || {})) for (const x of l) URL.revokeObjectURL(x.url);
    },
    [scelte]
  );
  const scegliImmagini = async (posto, files) => {
    setMettendo(posto);
    try {
      const pronte = await Promise.all([...files].map((f) => preparaCopertina(f, LATO_IMMAGINE_STANZA).catch(() => null)));
      await aggiungiImmagini(posto, pronte);
    } finally {
      setMettendo(null);
      rileggiImmagini();
    }
  };
  const togli = async (chiave) => {
    await togliImmagine(chiave).catch(() => null);
    rileggiImmagini();
  };
  const immaginiScena = conImmagini ? scelte : null;

  const costruzioni = useRef(0);
  const versione = useMemo(() => ++costruzioni.current, [p, immaginiScena]);
  const azioni = useRef({});
  azioni.current = { onRead, onOpenBook, onSaveMeta };

  useEffect(() => {
    let viva = true;
    let scena = null;
    let dopo = null;
    const perId = attuale.current;
    setPronta(false);
    setGuasto(null);
    // le stanze a tema aspettano le immagini scelte dal lettore
    if (conImmagini && !immaginiScena) return () => {};
    const urlDi = (posto) => (immaginiScena?.[posto] || []).map((x) => x.url);
    // le scritte dei dorsi si disegnano col carattere dei titoli: prima deve esserci
    Promise.all([
      Promise.resolve(document.fonts?.load?.(`600 20px ${FONT_TITLE}`)).catch(() => null),
      ...EMBLEMI.map((id) => caricaImmagine(urlDi(id)[0])),
    ])
      .then(([, ...caricate]) => {
        if (!viva || !tela.current) return;
        try {
          const suoi = p.moduli.flatMap((m) => m.libri.map((b) => perId.get(b.id))).filter(Boolean);
          const qui = new Set(suoi.map((b) => b.id));
          scena = creaSala(tela.current, viaPorta && p.arrivi[viaPorta] ? { ...p, partenza: p.arrivi[viaPorta] } : p, {
            dito,
            suono: { acceso: () => suoniRef.current, musica: () => musicaRef.current },
            // le statistiche sui leggii della sala di lettura (nelle stanze
            // a tema solo i loro libri, per serie)
            statistiche: warhammer
              ? statisticheWarhammer(libri.current, { lato: latoWarhammer, statoDi: getStatus, finitoIl: getFinished })
              : p.stanza === STANZA.manga
              ? statisticheManga(libri.current, { manga: (b) => qui.has(b.id), statoDi: getStatus, finitoIl: getFinished })
              : p.stanza === STANZA.fumetti
              ? statisticheManga(libri.current, { manga: (b) => qui.has(b.id), statoDi: getStatus, finitoIl: getFinished, titolo: "I tuoi fumetti", senza: FUMETTI_SINGOLI })
              : p.stanza === STANZA.libri
              ? statisticheSala(libri.current.filter((b) => qui.has(b.id)), { statoDi: getStatus, finitoIl: getFinished })
              : statisticheSala(libri.current, { statoDi: getStatus, finitoIl: getFinished }),
            colori: { fondo: C.bg, accento: C.accent, arcano: C.arcane },
            carattere: FONT_TITLE,
            calmo: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
            copertina: (id) => (attuale.current.has(id) ? miniaturaDi(attuale.current.get(id)) : null),
            // la quarta di copertina del libro girato in mano (`lib/retroSala.js`),
            // dal libro com'è adesso: la scheda può averla trovata nel frattempo
            retro: (id) =>
              retroDelLibro(libri.current.find((b) => b.id === id), {
                leggiByte: getFile,
                cercaRetro: (q) => import("../lib/retroInRete.js").then((m) => m.cercaRetro(q)),
                salva: (patch) => azioni.current.onSaveMeta?.(patch),
              }),
            // gli emblemi scelti dal lettore, uno per meta' (uno nei Manga)
            immagini: Object.fromEntries(EMBLEMI.map((id, i) => [id, caricate[i]])),
            // i poster delle stanze a tema (`lib/posterSala.js`): le
            // immagini scelte, poi le copertine della meta' (della stanza)
            poster: !aTema
              ? null
              : warhammer
              ? (lati, arrivato) =>
                  posterDellaStanza({
                    lati,
                    arrivato,
                    scelte40k: urlDi("p40k"),
                    scelteFantasy: urlDi("pfan"),
                    libri40k: suoi.filter((b) => latoWarhammer(b) === "40k"),
                    libriFantasy: suoi.filter((b) => latoWarhammer(b) === "fantasy"),
                    copertina: (libro) => miniaturaDi(libro),
                  })
              : (lati, arrivato) => posterDellaStanza({ lati, arrivato, tutta: { scelte: postiDellaStanza(p.stanza).filter((x) => !x.uno).flatMap((x) => urlDi(x.id)), libri: suoi }, copertina: (libro) => miniaturaDi(libro) }),
            su: {
              stato: (s) => {
                if (!s.bloccato) sbloccatoAlle.current = Date.now();
                else setEntrato(true);
                setStato(s);
              },
              punta: (voce, id) => setPuntato(voce ? { ...voce, id } : null),
              chino: setChino,
              // M: la mappa, da dove sei, senza passare dal pannello
              mappa: () => {
                setElenco(true);
                document.exitPointerLock?.();
              },
              dove: setDove,
              // quanto e' fluida la visita, per il rapporto dei guasti
              visita: (v) => segnaVisita(vocePerVisita({ ...v, stanza: p.stanza, dito, ver: typeof __BC_VERSIONE__ !== "undefined" ? __BC_VERSIONE__ : "?" })),
              // una porta varcata: si passa nell'altra stanza
              porta: vaiNellaStanza,
              guasto: () => setGuasto("persa"),
              scheda: (libro) => azioni.current.onOpenBook?.(libro.id),
              mano: (m) => {
                setInMano(m);
                if (m?.fase === "apre") setVelo(true);
              },
              apri: (libro) => {
                azioni.current.onRead?.(libro.id);
                // se il lettore non si è aperto (manca il file: si apre la
                // scheda, o un avviso) il libro torna al suo posto
                dopo = setTimeout(() => {
                  setVelo(false);
                  if (!fermaRef.current) scena?.rimetti();
                }, 700);
              },
            },
          });
          sala.current = scena;
          if (!fermaRef.current) scena.riprendi();
          setPronta(true);
        } catch (e) {
          // una scena che non si costruisce si annota: il lettore vede solo
          // «non riesce a disegnare in 3D», e dietro puo' esserci un difetto
          // nostro (una fusione di geometrie vuota nella rotonda)
          if (webglPossibile()) annotaErrore(e, { dove: `sala ${p.stanza}`, pila: e?.stack || "" });
          setGuasto("webgl");
        }
      });
    return () => {
      viva = false;
      clearTimeout(dopo);
      scena?.distruggi();
      sala.current = null;
    };
  }, [p, immaginiScena]);

  useLayoutEffect(() => {
    attuale.current = catalogo;
    if (pronta) sala.current?.aggiornaCatalogo(catalogo);
  }, [catalogo, pronta]);

  function segni(id) {
    const b = catalogo.get(id);
    if (!b) return null;
    const quota = getProgress(id);
    const stato = getStatus(id);
    const lettura = stato === "read" ? "Letto" : quota > 0 ? Math.round(quota * 100) + "% letto" : "";
    const testo = [ePreferito(b, preferite) && "♥ Preferito", lettura].filter(Boolean).join(" · ");
    return testo && (
      <div style={{ color: C.accent, fontSize: F.nota, marginTop: 4 }}>
        {testo}
        {stato === "reading" && quota > 0 && (
          <div aria-hidden="true" style={{ height: 3, marginTop: 5, background: C.border, borderRadius: R.tondo }}>
            <div style={{ height: "100%", width: Math.min(100, quota * 100) + "%", background: C.accent, borderRadius: R.tondo }} />
          </div>
        )}
      </div>
    );
  }

  useEffect(() => {
    if (!pronta) return;
    if (ferma) sala.current?.ferma();
    else sala.current?.riprendi();
  }, [ferma, pronta]);

  // Esc ferma (lo fa il browser, togliendo il mouse alla sala); un secondo Esc esce
  useEffect(() => {
    if (ferma) return;
    const giu = (e) => {
      if (e.key !== "Escape" || stato.bloccato) return;
      if (Date.now() - sbloccatoAlle.current < 400) return;
      if (elenco) setElenco(false);
      else onClose();
    };
    window.addEventListener("keydown", giu);
    return () => window.removeEventListener("keydown", giu);
  }, [ferma, stato.bloccato, elenco, onClose]);

  const fermo = pronta && !guasto && !ferma && !stato.bloccato && (!stato.libero || elenco || !entrato);
  // prima del disegno, non dopo: fra il pannello che sparisce e un effetto
  // normale c'era un fotogramma in cui la sala si vedeva viva e i tasti
  // non rispondevano ancora (preso dalla scena e2e, una volta su sei)
  useLayoutEffect(() => {
    sala.current?.comandi(!fermo);
  }, [fermo, pronta]);
  const entra = () => {
    setElenco(false);
    setEntrato(true);
    sala.current?.entra();
  };
  const vaiA = (modulo) => {
    sala.current?.vai(modulo);
    entra();
  };

  const tasto = {
    minHeight: 44,
    padding: "10px 16px",
    borderRadius: R.piccolo,
    border: `1px solid ${C.border}`,
    background: `${C.surface}e6`,
    color: C.text,
    fontSize: F.nota,
  };
  const principale = {
    ...tasto,
    padding: "12px 28px",
    border: "none",
    background: `linear-gradient(180deg, ${C.accent}, ${C.accentDeep})`,
    color: C.onAccent,
    fontWeight: 600,
    fontSize: F.corpo,
  };
  const pastiglia = {
    padding: "8px 14px",
    borderRadius: R.medio,
    background: "#07060dcc",
    border: `1px solid ${C.border}`,
    textAlign: "center",
    pointerEvents: "none",
  };

  // LA MAPPA, per tipo: le grandi saghe con le loro serie, poi gli altri
  // reparti. Ogni voce porta davanti al suo scaffale.
  const voce = { ...tasto, borderRadius: R.tondo };
  const mappa = (
    <div style={{ textAlign: "left" }}>
      <CercaNellaStanza pianta={p} catalogo={catalogo} testo={ricerca} cambia={setRicerca} vai={vaiA} stile={tasto} />
      {p.sezioni.map((z) => {
        const suoi = p.indice.filter((r) => r.tipo === z.id);
        if (!suoi.length && !z.vuota) return null;
        const grandi = suoi.filter((r) => r.serie.length);
        const altri = suoi.filter((r) => !r.serie.length);
        // la sezione dice dove sta: il lato nella stanza di Warhammer
        const dove = z.dove;
        return (
          <section key={z.id} style={{ marginBottom: 14 }}>
            {p.sezioni.length > 1 && (
              <h3 style={{ fontFamily: FONT_TITLE, fontSize: F.titoletto, fontWeight: 600, color: C.accent, margin: "0 0 8px" }}>
                {z.nome} {dove && <span style={{ fontSize: F.nota, color: C.muted, fontWeight: 400 }}>· {dove}</span>}
              </h3>
            )}
            {!suoi.length && <p style={{ color: C.muted, fontSize: F.nota, margin: 0 }}>Ancora nessun libro: gli scaffali {z.dove} aspettano i primi.</p>}
            {grandi.map((r) => (
              <div key={r.modulo} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 8 }}>
                <button style={{ ...voce, fontWeight: 600 }} onClick={() => vaiA(r.modulo)}>
                  {r.nome} <span style={{ color: C.muted, fontWeight: 400 }}>{r.quanti}</span>
                </button>
                {r.serie.map((s) => (
                  <button key={s.nome} style={{ ...voce, padding: "8px 12px", fontSize: F.piccolo, color: C.muted }} onClick={() => vaiA(s.modulo)}>
                    {s.nome}
                  </button>
                ))}
              </div>
            ))}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {altri.map((r) => (
                <button key={r.modulo} style={voce} onClick={() => vaiA(r.modulo)}>
                  {r.nome} <span style={{ color: C.muted }}>{r.quanti}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {/* le altre stanze, dalla mappa come dalla porta */}
      {p.porte.length > 0 && (
        <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 8 }}>
          {p.porte.map((x) => (
            <button key={x.verso} style={{ ...voce, fontWeight: 600, color: C.accent }} onClick={() => vaiNellaStanza(x.verso)}>
              {STANZE[x.verso].vai}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  // IL PANNELLO DELLE IMMAGINI: per ogni posto quel che c'e' e il tasto per
  // sceglierne (un emblema sostituisce quello di prima, i poster si
  // aggiungono); viaggiano sugli altri dispositivi con la sincronizzazione
  const miniatura = { width: px(72), height: px(72), objectFit: "contain", background: "#000", borderRadius: R.piccolo, border: `1px solid ${C.border}`, display: "block" };
  const immaginiDellaStanzaUI = (
    <div style={{ textAlign: "left", marginTop: 12 }}>
      <p style={{ color: C.muted, fontSize: F.nota, margin: "0 0 12px" }}>
        {warhammer
          ? "Scegli dal dispositivo l'emblema di ogni metà (sugli stendardi e sopra l'insegna in fondo) e i poster lungo i muri."
          : "Scegli dal dispositivo l'emblema della stanza (sugli stendardi e sopra la finestra in fondo) e i poster lungo i muri."}{" "}
        Arrivano anche sugli altri tuoi dispositivi con la sincronizzazione; dove non ne scegli, i poster sono le copertine dei tuoi libri.
      </p>
      {postiDellaStanza(p.stanza).map((x) => {
        const suoi = scelte?.[x.id] || [];
        return (
          <section key={x.id} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: F.nota, color: C.text, fontWeight: 600, marginBottom: 6 }}>{x.nome}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-start" }}>
              {suoi.map((i) => (
                <div key={i.chiave} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                  <img src={i.url} alt="" style={miniatura} />
                  <button style={{ ...tasto, padding: "6px 10px", fontSize: F.piccolo }} onClick={() => togli(i.chiave)}>
                    Togli
                  </button>
                </div>
              ))}
              <label style={{ ...tasto, display: "inline-flex", alignItems: "center", cursor: "pointer", opacity: mettendo ? 0.6 : 1 }}>
                <input
                  type="file"
                  accept="image/*"
                  multiple={!x.uno}
                  disabled={!!mettendo}
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const files = e.target.files;
                    if (files?.length) scegliImmagini(x.id, files);
                    e.target.value = "";
                  }}
                />
                {mettendo === x.id ? "Le metto…" : x.uno ? (suoi.length ? "Cambia" : "Scegli") : "＋ Aggiungi"}
              </label>
            </div>
          </section>
        );
      })}
    </div>
  );

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 40, background: C.bg, animation: "bc-fade-in 0.3s ease-out", userSelect: "none" }}>
      <canvas key={versione} ref={tela} aria-label="La sala della biblioteca" style={{ width: "100%", height: "100%", display: "block", cursor: stato.libero ? "grab" : "default", touchAction: "none" }} />

      {pronta && !guasto && !fermo && (
        <>
          {stato.bloccato && (
            <div aria-hidden style={{ position: "absolute", left: "50%", top: "50%", width: 6, height: 6, margin: -3, borderRadius: R.tondo, background: `${C.text}cc`, pointerEvents: "none" }} />
          )}
          {dove && !inMano && (
            <div style={{ position: "absolute", top: 16, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
              <div style={{ ...pastiglia, fontFamily: FONT_TITLE, fontSize: F.rilievo, color: C.accent }}>{dove}</div>
            </div>
          )}
          {puntato && !inMano && (
            <div style={{ position: "absolute", top: "56%", left: 0, right: 0, display: "flex", justifyContent: "center", padding: "0 16px", pointerEvents: "none" }}>
              <div style={{ ...pastiglia, maxWidth: px(520) }}>
                <div style={{ fontFamily: FONT_TITLE, fontWeight: 600, fontSize: F.rilievo, color: C.text }}>{puntato.titolo}</div>
                {segni(puntato.id)}
                {puntato.righe.map((r, i) => (
                  <div key={i} style={{ fontSize: F.nota, color: i ? C.accent : C.muted }}>
                    {r}
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* a dito il suggerimento sta fra le due levette, mai sopra */}
          <div style={{ position: "absolute", bottom: 18, left: 0, right: 0, display: "flex", justifyContent: "center", padding: dito && !inMano ? `0 ${2 * px(56) + 40}px` : "0 16px" }}>
            {inMano && inMano.fase === "apre" ? null : inMano && inMano.fase !== "torna" ? (
              <div style={{ ...pastiglia, pointerEvents: "auto", maxWidth: px(620) }}>
                <div style={{ fontFamily: FONT_TITLE, fontWeight: 600, fontSize: F.titoletto, color: C.text }}>{catalogo.get(inMano.libro.id)?.title || "Senza titolo"}</div>
                <div style={{ fontSize: F.nota, color: C.muted, marginBottom: 8 }}>
                  {catalogo.get(inMano.libro.id)?.author}
                </div>
                {segni(inMano.libro.id)}
                {/* i tasti quando il libro e' in mano: mentre vola un tocco
                    su «Apri e leggi» andava perso */}
                {inMano.fase !== "tenuto" ? null : stato.libero ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                    <button style={principale} onClick={() => sala.current?.agisci()}>Apri e leggi</button>
                    <button style={tasto} aria-pressed={!!inMano.girato} onClick={() => sala.current?.gira()}>{inMano.girato ? "↻ Davanti" : "↻ Gira"}</button>
                    <button style={tasto} onClick={() => onOpenBook(inMano.libro.id)}>Scheda</button>
                    <button style={tasto} onClick={() => sala.current?.rimetti()}>Rimetti a posto</button>
                  </div>
                ) : (
                  <div style={{ fontSize: F.nota, color: C.accent }}>Clic: apri e leggi · F: {inMano.girato ? "rimettilo davanti" : "giralo, sul retro la quarta"} · Q o tasto destro: rimetti a posto · I: scheda</div>
                )}
              </div>
            ) : (
              <div style={{ ...pastiglia, fontSize: F.piccolo, color: C.muted }}>
                {dito
                  ? "A sinistra cammini · a destra guardi · tocca un libro per prenderlo"
                  : stato.libero
                  ? `Trascina per guardare · ↑ ↓ cammina · ← → girati · M mappa · C ${chino ? "rialzati" : "abbassati"} · clic su un libro per prenderlo`
                  : `↑ ↓ cammina · ← → girati · M mappa · C ${chino ? "rialzati" : "abbassati"} · rotella avvicina · clic prendi un libro · Esc fermati`}
              </div>
            )}
          </div>
          {!stato.bloccato && (
            <div style={{ position: "absolute", top: 12, left: 12, display: "flex", gap: 8 }}>
              <button style={tasto} onClick={onClose}>✕ Esci</button>
              <button style={tasto} onClick={() => setElenco(true)}>Mappa</button>
              {dito && (
                <button style={tasto} aria-pressed={chino} onClick={() => sala.current?.abbassa()}>
                  {chino ? "⤒ Rialzati" : "⤓ Abbassati"}
                </button>
              )}
            </div>
          )}
          {dito && !inMano && (
            <>
              <Levetta raggio={px(56)} onSpinta={(s) => sala.current?.levetta(s)} />
              <Levetta raggio={px(56)} lato="destra" nome="Levetta: guarda" conta={sguardoDellaLevetta} onSpinta={(s) => sala.current?.sguardo(s)} />
            </>
          )}
        </>
      )}

      {/* il chiarore della pagina, quando il libro si apre */}
      <div
        aria-hidden
        style={{ position: "absolute", inset: 0, background: "#d9cdb2", opacity: velo ? 1 : 0, transition: "opacity 0.7s ease-in", pointerEvents: "none" }}
      />

      {(fermo || guasto || !pronta) && (
        <div style={{ position: "absolute", inset: 0, background: "#07060db8", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div
            style={{
              width: "100%",
              maxWidth: px(560),
              maxHeight: "100%",
              overflowY: "auto",
              padding: "24px 22px",
              borderRadius: R.grande,
              border: `1px solid ${C.border}`,
              background: C.surface,
              textAlign: "center",
            }}
          >
            <h2 style={{ fontFamily: FONT_TITLE, fontSize: F.grande, fontWeight: 600, color: C.text, margin: "0 0 6px" }}>{STANZE[p.stanza].nome}</h2>
            {guasto ? (
              <p style={{ color: C.muted, fontSize: F.corpo, margin: "0 0 18px" }}>
                {guasto === "webgl"
                  ? "Questo browser non riesce a disegnare in 3D (WebGL spento o non disponibile). La Libreria resta quella di sempre."
                  : "Il disegno in 3D si è interrotto. Esci e rientra nella sala."}
              </p>
            ) : !pronta ? (
              <p style={{ color: C.muted, fontSize: F.corpo, margin: "0 0 18px" }}>Accendo le candele…</p>
            ) : elenco && entrato ? (
              <>
                <p style={{ color: C.muted, fontSize: F.nota, margin: "0 0 14px" }}>Dove vuoi andare? Un tocco e sei davanti allo scaffale.</p>
                {mappa}
                <div style={{ marginTop: 18 }}>
                  <button style={principale} onClick={entra}>Resta dove sei</button>
                </div>
              </>
            ) : (
              <>
                <p style={{ color: C.muted, fontSize: F.nota, margin: "0 0 18px" }}>
                  {p.stanza !== STANZA.biblioteca && !p.libri
                    ? `Gli scaffali sono vuoti: ${VUOTA[p.stanza]} che aggiungi in Libreria li trovi qui. La porta accanto all'ingresso riporta alla rotonda.`
                    : warhammer
                    ? `${p.libri} ${p.libri === 1 ? "libro" : "libri"} di Warhammer, per serie: il 40K a sinistra, il Fantasy a destra${p.sezioni.some((z) => z.vuota) ? ` (${p.sezioni.filter((z) => z.vuota).map((z) => z.nome.replace("Warhammer ", "il ")).join(" e ")} ancora senza libri)` : ""}. La porta accanto all'ingresso riporta alla rotonda.`
                    : p.stanza === STANZA.manga || p.stanza === STANZA.fumetti
                    ? `${p.libri} ${p.stanza === STANZA.manga ? "manga" : p.libri === 1 ? "fumetto" : "fumetti"} in ordine alfabetico: le serie lunghe con uno scaffale loro, le corte insieme fra l'una e l'altra, e le insegne dicono le lettere di ogni corsia. La porta accanto all'ingresso riporta alla rotonda.`
                    : p.stanza === STANZA.libri
                    ? `${p.libri} ${p.libri === 1 ? "libro" : "libri"} sugli scaffali, ${COME[modo]}. La porta accanto all'ingresso riporta alla rotonda.`
                    : `${p.libri} ${p.libri === 1 ? "volume" : "volumi"} nella biblioteca. Al centro l'albero dei libri con la sua scala; di fronte la porta dei Libri, a destra i Manga, alle spalle la fumetteria, a sinistra Warhammer.`}
                </p>
                {p.stanza === STANZA.libri && (
                <div role="group" aria-label="Come stanno gli scaffali" style={{ display: "inline-flex", flexWrap: "wrap", justifyContent: "center", borderRadius: R.tondo, border: `1px solid ${C.border}`, overflow: "hidden", marginBottom: 18 }}>
                  {MODI.map((m) => {
                    const attivo = m.id === modo;
                    return (
                      <button
                        key={m.id}
                        aria-pressed={attivo}
                        onClick={() => {
                          if (attivo) return;
                          ricordaModo(m.id);
                          setModo(m.id);
                        }}
                        style={{
                          minHeight: 44,
                          padding: "0 16px",
                          fontSize: F.nota,
                          color: attivo ? C.accent : C.muted,
                          background: attivo ? `${C.accent}1f` : "transparent",
                        }}
                      >
                        {m.nome}
                      </button>
                    );
                  })}
                </div>
                )}
                <div>
                  <button style={principale} onClick={entra}>{entrato ? "Riprendi" : "Entra"}</button>
                </div>
                {sorgenteDelSuono(p) && (
                  <div style={{ marginTop: 16 }}>
                    <button
                      style={tasto}
                      aria-pressed={suoniSi}
                      onClick={() => {
                        segnaSuoni(!suoniSi);
                        setSuoniSi(!suoniSi);
                      }}
                    >
                      {suoniSi ? "🔈 Suoni della stanza: sì" : "🔇 Suoni della stanza: no"}
                    </button>
                  </div>
                )}
                {aTema && (
                  <div style={{ marginTop: 16 }}>
                    <button style={tasto} aria-expanded={vediImmagini} onClick={() => setVediImmagini((v) => !v)}>
                      🖼 Le immagini della stanza
                    </button>
                    {vediImmagini && immaginiDellaStanzaUI}
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 14px", margin: "20px auto 0", maxWidth: px(420), textAlign: "left", fontSize: F.nota }}>
                  {(dito ? COMANDI_A_DITO : COMANDI.filter(([chi]) => !stato.libero || (chi !== "Esc" && chi !== "Mouse"))).map(([chi, cosa]) => (
                    <div key={chi} style={{ display: "contents" }}>
                      <span style={{ color: C.accent, whiteSpace: "nowrap" }}>{chi}</span>
                      <span style={{ color: C.muted }}>{cosa}</span>
                    </div>
                  ))}
                  {stato.libero && !dito && (
                    <div style={{ display: "contents" }}>
                      <span style={{ color: C.accent, whiteSpace: "nowrap" }}>Trascina</span>
                      <span style={{ color: C.muted }}>guardati intorno</span>
                    </div>
                  )}
                </div>
                {/* anche senza reparti qui (una biblioteca di soli manga) le
                    altre stanze si raggiungono dalla mappa */}
                {(p.indice.length > 0 || p.porte.length > 0) && (
                  <>
                    <div style={{ fontSize: F.piccolo, color: C.muted, margin: "20px 0 8px" }}>{p.indice.length ? (dito ? "Vai dritto a un reparto (o tocca «Mappa» camminando)" : "Vai dritto a un reparto (o premi M camminando)") : "Vai in un'altra stanza"}</div>
                    {mappa}
                  </>
                )}
              </>
            )}
            <div style={{ marginTop: 20 }}>
              <button style={tasto} onClick={onClose}>Esci dalla sala</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
