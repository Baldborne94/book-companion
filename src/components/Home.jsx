import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { C, FONT_TITLE, F, R, px } from "../data/constants.js";
import { useViewport } from "../lib/viewport.js";
import { getFinished, getLastOpened, getProgress, getStarted, getStatus, getUpdatedAt, letturaUnica, appenaArrivati, quandoArrivato } from "../lib/library.js";
import { getHighlights } from "../lib/annotations.js";
import { buildDiary, rigaDiario } from "../lib/diary.js";
import { leggiObiettivi, obiettivoDi, passoObiettivo } from "../lib/obiettivo.js";
import { leggiTempo, pezziDiOggi } from "../lib/tempo.js";
import { raccogli, conta, rigaGiardino } from "../lib/citazioni.js";
import { leggiQuaderno, rigaQuaderno } from "../lib/quaderno.js";
import { leggiDaPrendere, proposte, rigaDaPrendere } from "../lib/daPrendere.js";
import { aFette } from "../lib/riposo.js";
import { riconosci } from "../lib/sagaBooks.js";
// le uscite del 40K portano Lexicanum: a parte, dopo il primo disegno
const Uscite40k = lazy(() => import("./Uscite40k.jsx"));
import { nextInSaga, prossimiPassi, perchePassoTace, frasePassoTace, volumiDelMotivo, inCorsoESeguiti } from "../lib/saga.js";
import BookCover from "./BookCover.jsx";
import { BookmarkIcon, LeafIcon, SparkIcon } from "./Icons.jsx";
import EmptyState from "./EmptyState.jsx";
import { rigaSala } from "../lib/salaPossibile.js";
import { bordiDellaFila, mascheraDellaFila } from "../lib/fila.js";

// il numero all'italiana: la mezza stella e la novella fra il secondo e il
// terzo volume si scrivono tutt'e due «2,5»
const virgola = (v) => String(v).replace(".", ",");

function SectionTitle({ children }) {
  return (
    <h2
      style={{
        fontFamily: FONT_TITLE,
        fontWeight: 600,
        fontSize: F.titolo,
        color: C.text,
        margin: "16px 0 12px",
        display: "flex",
        alignItems: "center",
        gap: 7,
      }}
    >
      <span style={{ color: C.arcane, flexShrink: 0 }}>
        <SparkIcon size={15} />
      </span>
      {children}
    </h2>
  );
}

// UN LIBRO IN FILA: la copertina, il titolo e una riga che dice perché sta
// lì. Il titolo si stampa SOLO sotto una copertina vera — sul dorso
// disegnato è già scritto sopra, e ristamparlo è rumore. La nota invece
// c'è sempre: sulla copertina non sta. Titolo e nota vanno A CAPO fra le
// parole, come sullo scaffale: «Red Seas Under …» e «Discworld n° 10 …»
// tagliavano proprio la parte che dice qualcosa («inizia Industrial
// Revolution · già al 12%»).
function LibroInFila({ book, nota, disegnato, onDisegnata, onClick }) {
  const riga = { overflowWrap: "break-word" };
  return (
    <button onClick={onClick} style={{ flexShrink: 0, alignSelf: "flex-start", width: px(96), textAlign: "left" }}>
      <BookCover book={book} onDisegnata={onDisegnata} subito />
      {!disegnato && (
        <div style={{ ...riga, marginTop: 6, fontSize: F.piccolo, color: C.text }}>{book.title}</div>
      )}
      <div style={{ ...riga, marginTop: 3, fontSize: F.minuscolo, color: C.muted }}>{nota}</div>
    </button>
  );
}

// le file scorrono: su uno schermo largo
// vanno a capo, su un tablet in verticale si trascinano di lato
const fila = (wide) => ({
  display: "flex",
  gap: 14,
  overflowX: "auto",
  paddingBottom: 4,
  flexWrap: wide ? "wrap" : "nowrap",
});

// la fila che scorre sfuma dal bordo dove c'e' ancora qualcosa (`lib/fila.js`):
// si rilegge quando scorre, quando cambia la sua misura e quando una
// copertina arrivata allarga un libro
function Fila({ wide, children }) {
  const ref = useRef(null);
  const [bordi, setBordi] = useState({ prima: false, dopo: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const leggi = () => {
      const b = bordiDellaFila(el);
      setBordi((p) => (p.prima === b.prima && p.dopo === b.dopo ? p : b));
    };
    leggi();
    const ro = new ResizeObserver(leggi);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    el.addEventListener("scroll", leggi, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", leggi);
    };
  });
  const maschera = mascheraDellaFila(bordi);
  return (
    <div ref={ref} data-fila="" style={{ ...fila(wide), maskImage: maschera, WebkitMaskImage: maschera }}>
      {children}
    </div>
  );
}

export default function Home({ books, goTo, onOpenBook, onRead, onGarden, onDiary, onDalKindle, onQuaderno, onDaPrendere, onSala = null, notify }) {
  // chi ha il dorso disegnato lo sa solo `BookCover`: lo dice qui, così i
  // preferiti non ristampano un titolo che sta già sulla copertina
  const [dorsi, setDorsi] = useState({});
  const segnaDorso = (id, v) => setDorsi((d) => (d[id] === v ? d : { ...d, [id]: v }));
  const [perche, setPerche] = useState(false);
  const { wide, largo } = useViewport();

  // I CONTI DELLE DUE PORTE STANNO SOPRA IL `return` ANTICIPATO, e non è
  // pignoleria: un hook chiamato dopo un `return` è un hook che sparisce
  // quando la biblioteca è vuota, e al primo import React si troverebbe due
  // hook dove prima ce n'erano zero — errore vero, non un difetto muto.
  //
  // Le citazioni si contano leggendo le evidenziazioni di ogni libro dallo
  // storage: si passa il solo `getHighlights` e non anche i segni, che qui
  // non si contano — metà delle letture, e il numero dice quel che poi trovi
  // nel giardino. `useMemo` perché è un giro per libro e l'Ingresso è la
  // prima schermata che si apre.
  const rigaCitazioni = useMemo(
    () => rigaGiardino(conta(raccogli(books, (id) => ({ highlights: getHighlights(id) })))),
    [books]
  );
  const diarioAnno = useMemo(
    () =>
      buildDiary(books, (id) => ({
        started: getStarted(id),
        finished: getFinished(id),
        status: getStatus(id),
      })),
    [books]
  );
  // l'obiettivo si rilegge a ogni disegno e non dentro il `useMemo`: si
  // sceglie nel diario, che sta sopra l'Ingresso, e al ritorno i libri non
  // sono cambiati — memorizzato, la porta direbbe ancora quello di prima
  const annoOra = new Date().getFullYear();
  const obiettivoAnno = obiettivoDi(leggiObiettivi(), annoOra);
  const rigaAnno = rigaDiario(diarioAnno, annoOra, obiettivoAnno);
  // il quaderno si rilegge a ogni disegno per la stessa ragione: si riempie
  // dentro il reader e si svuota nel quaderno, e i libri non cambiano
  const rigaParole = rigaQuaderno(leggiQuaderno());
  // le proposte costano un giro di riconoscimento per libro, quindi si
  // calcolano coi libri; la lista invece si rilegge a ogni disegno (si
  // cambia nella sua pagina), e cosi' le proposte gia' tenute o scartate
  // spariscono dal conto appena torni qui
  //
  // E SI CALCOLANO DOPO IL PRIMO DISEGNO (il video dell'avvio: la pagina
  // vuota per un secondo e piu'): riconoscere duemila libri contro le guide
  // era piu' di meta' del primo disegno dell'Ingresso, per un numero nella
  // stanza «Da prendere», in fondo. Finche' non c'e', la stanza dice la sua
  // riga di sempre. E A FETTE: in un riposo solo erano 600 ms in cui le
  // copertine dell'Ingresso non potevano arrivare. Il riconoscimento si
  // ricorda (`riconosci`), quindi le fette lo scaldano e il conto alla
  // fine legge solo la memoria.
  const [propostePrendere, setProposte] = useState(null);
  useEffect(() => aFette(books, (b) => void riconosci(b), { poi: () => setProposte(proposte(books, [])) }), [books]);
  const listaPrendere = leggiDaPrendere();
  const notiPrendere = new Set(listaPrendere.filter((v) => v && !v.deleted).map((v) => v.id));
  const rigaPrendere = rigaDaPrendere(
    listaPrendere,
    books,
    (propostePrendere || []).reduce((n, g) => n + g.voci.filter((v) => !notiPrendere.has(v.id)).length, 0)
  );

  if (books.length === 0) {
    return (
      <EmptyState
        emoji="🔮"
        title="Benvenuto nel tuo regno"
        text="Qui ritroverai il libro che stai leggendo e cosa leggere dopo. Tutto comincia portando il primo tomo in Libreria."
        action="Vai alla Libreria"
        onAction={() => goTo("library")}
      />
    );
  }

  // bc_lastopen vale solo per questo dispositivo: se manca (perche' il libro
  // e' stato aperto altrove) si ripiega sui libri gia' iniziati e infine sul
  // piu' recente, cosi' la home propone sempre qualcosa da aprire.
  //
  // UNA LETTURA PER LIBRO A OGNI DISEGNO (`letturaUnica`): lo stato, il
  // progresso e l'ultimo tocco stanno nello storage, e questa schermata li
  // chiedeva decine di volte per libro — ogni confronto di un ordinamento,
  // ogni proposta di ogni saga, ogni ragione di una saga muta. Misurato con
  // 650 libri: 41 mila letture a un avvio, 22 mila dei soli stati. La memoria
  // vive quanto questa funzione, cioe' un disegno: al disegno dopo si rilegge
  // tutto, quindi non puo' restare indietro di niente.
  const statoDi = letturaUnica(getStatus);
  const progressoDi = letturaUnica(getProgress);
  const toccoDi = letturaUnica((id) => getUpdatedAt(id, 0));
  const byRecent = (a, b) => Math.max(toccoDi(b.id), b.addedAt || 0) - Math.max(toccoDi(a.id), a.addedAt || 0);
  // Un libro chiuso non si ripropone, e «chiuso» sono DUE cose: finito e
  // abbandonato. Senza il secondo, il romanzo che hai mollato resterebbe qui
  // in cima per sempre — che e' proprio il motivo per cui quello stato esiste.
  const chiuso = (b) => {
    const s = statoDi(b.id);
    return s === "read" || s === "abandoned";
  };
  const started = books
    .filter((b) => !chiuso(b) && (statoDi(b.id) === "reading" || progressoDi(b.id) > 0))
    .sort(byRecent);
  const unread = books.filter((b) => !chiuso(b)).sort(byRecent);
  // se l'ultimo aperto e' stato finito, il riquadro propone il passo
  // successivo della sua saga invece di riproporre un libro chiuso
  const idAperto = getLastOpened();
  const apertoOra = books.find((b) => b.id === idAperto);
  // l'ultimo aperto vale solo se non l'hai chiuso: un libro abbandonato non
  // torna in cima solo perche' era l'ultimo che avevi in mano
  const lastOpened = apertoOra && statoDi(apertoOra.id) === "abandoned" ? null : apertoOra;
  const lastDone = lastOpened && statoDi(lastOpened.id) === "read" ? lastOpened : null;
  const followUp = lastDone ? nextInSaga(lastDone, books, statoDi, progressoDi) : null;
  const last =
    (lastDone ? null : lastOpened) || followUp || started[0] || unread[0] || [...books].sort(byRecent)[0];
  const followedFrom = followUp && last === followUp ? lastDone : null;
  const pct = last ? Math.round(progressoDi(last.id) * 100) : 0;
  const resuming = pct > 0;

  // GLI ALTRI CHE STAI LEGGENDO. Il riquadro in cima ne mostra UNO — l'ultimo
  // aperto — mentre lo stato «in lettura» l'app lo tiene su quanti ne vuoi:
  // con tre romanzi in corso, due erano invisibili proprio nella schermata
  // che promette «ritroverai il libro che stai leggendo».
  //
  // «IN LETTURA» DEVE VOLER DIRE LA STESSA COSA CHE IN LIBRERIA, e non era
  // così (segnalato: «se in lettura nella libreria vedo questi, perché nella
  // pagina principale mi dice che ci sono anche questi altri?»). Il filtro
  // della Libreria guarda lo STATO che hai dichiarato tu; `started` qui
  // guarda anche il progresso, quindi ogni romanzo aperto una volta e
  // lasciato lì finiva in questa fila — nove contro tre, e con l'etichetta
  // «in lettura» addosso, che era pure una bugia. `started` resta com'è
  // perché serve al riquadro in cima, che è un'altra domanda: quello deve
  // sempre proporre qualcosa da riaprire, e un romanzo al 46% è la risposta
  // giusta anche se non l'hai dichiarato. Ma una SEZIONE che si chiama come
  // un filtro deve contenere quel che contiene il filtro: due schermate che
  // dicono «in lettura» su due elenchi diversi sono due cose diverse.
  //
  // NESSUN TETTO, come per le saghe: la fila scorre, e sono libri che hai
  // dichiarato tu — tagliarne via uno vorrebbe dire nasconderti un romanzo
  // che stai davvero leggendo.
  const altriInLettura = books.filter((b) => statoDi(b.id) === "reading" && b.id !== last?.id).sort(byRecent);

  // E I PROSSIMI PASSI DELLE SAGHE (vedi `prossimiPassi`): la domanda «e
  // adesso cosa leggo» non aspetta che tu chiuda un volume.
  const opzioniPasso = {
    statusOf: statoDi,
    progressoOf: progressoDi,
    tocco: toccoDi,
    escludi: last?.id || null,
  };
  const passi = prossimiPassi(books, opzioniPasso);
  // E LE SAGHE CHE TACCIONO DICONO PERCHÉ, ma solo a chi lo chiede: le
  // ragioni sono tante quante le storie che hai finito, e in vista sarebbero
  // un muro sotto la fila. Ripiegate, invece, rispondono alla domanda che
  // uno si fa una volta ogni tanto — «e la mia saga?» — senza mettersi in
  // mezzo tutte le altre volte.
  const muti = perchePassoTace(books, opzioniPasso);

  // LA RIGA DI OGGI (vedi `pezziDiOggi`): tempo, serie e passo erano tutti
  // dietro la porta del diario; qui bastano uno sguardo. Si rilegge a ogni
  // disegno come l'obiettivo, perche' si riempie dentro il reader.
  const finitiAnno = diarioAnno?.years?.find((y) => y.year === annoOra)?.entries?.length || 0;
  const oggi = pezziDiOggi(leggiTempo(), passoObiettivo(finitiAnno, obiettivoAnno, annoOra));

  // IN CORSO E SEGUITI IN DUE FILE (vedi `inCorsoESeguiti`): il tocco
  // riapre un libro cominciato, e di un seguito mai aperto mostra la scheda
  // (c'e' la quarta di copertina, e «Prima di cominciare» sta li')
  const file = inCorsoESeguiti(altriInLettura, passi, progressoDi);
  const inCorso = file.inCorso.map((d) => ({ ...d, apri: () => onRead(d.book.id) }));
  const seguiti = file.seguiti.map((d) => ({ ...d, apri: () => onOpenBook(d.book.id) }));
  const visti = new Set([...inCorso, ...seguiti].map((d) => d.book.id));

  // GLI APPENA ARRIVATI (vedi `appenaArrivati`): un libro importato ieri da
  // Drive si ritrovava solo cercandolo in Libreria. Chi sta gia' in vista
  // sopra non si ripete; il tocco apre la scheda, come per un seguito.
  const arrivati = appenaArrivati(books, {
    statusOf: statoDi,
    escludi: new Set([...(last ? [last.id] : []), ...visti]),
  });

  const stanze = [
    { chi: "giardino", titolo: "Il giardino", riga: rigaCitazioni || "Le tue citazioni", colore: C.arcane, icona: <LeafIcon size={22} active />, apri: onGarden },
    { chi: "diario", titolo: "Il diario", riga: rigaAnno || "Libri finiti, anno per anno", colore: C.accent, icona: <BookmarkIcon size={22} />, apri: onDiary },
    { chi:"kindle", titolo:"Dal Kindle", riga:"Passaggi, approfondimenti e pannello di controllo", colore:C.accent, icona:<BookmarkIcon size={22} />, apri:onDalKindle, tutta:true },
    { chi: "quaderno", titolo: "Il quaderno", riga: rigaParole || "Le parole cercate, da ripassare", colore: C.green, icona: <span style={{ fontSize: F.titoletto }}>📒</span>, apri: onQuaderno },
    { chi: "prendere", titolo: "Da prendere", riga: rigaPrendere || "I libri che ti mancano", colore: C.arcane, icona: <span style={{ fontSize: F.titoletto }}>🛒</span>, apri: onDaPrendere },
  ];
  // LA BIBLIOTECA IN CUI SI CAMMINA ha la sua porta anche qui (chiesto dal
  // lettore), larga quanto la griglia, in cima: solo dove nella sala si puo'
  // entrare, come il tasto in Libreria (`salaPossibile`)
  if (onSala) stanze.unshift({ chi: "sala", titolo: "Visita la biblioteca", riga: rigaSala(books), colore: C.accent, icona: <span style={{ fontSize: F.titoletto }}>🏛</span>, apri: onSala, tutta: true });

  // LE STANZE SONO NAVIGAZIONE, NON CONTENUTO: quattro pulsanti larghi
  // quanto la pagina erano trecento pixel d'altezza; in una griglia due per
  // due stanno nella meta', e il conto di ognuna resta in vista. Sul
  // computer stanno accanto al libro in mano, dove la sua scheda lasciava
  // una fascia vuota larga mezzo schermo
  const accanto = largo && !!last;
  const griglia = (dall) => (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 10,
            marginTop: dall,
          }}
        >
          {stanze.map((s) => (
            <button
              key={s.chi}
              onClick={s.apri}
              style={{
                gridColumn: s.tutta ? "1 / -1" : undefined,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                justifyContent: "center",
                gap: 6,
                minHeight: 44,
                padding: "12px 14px",
                borderRadius: R.medio,
                border: `1px solid ${s.colore}44`,
                background: `linear-gradient(135deg, ${s.colore}12, transparent)`,
                textAlign: "left",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8, color: s.colore }}>
                <span style={{ display: "inline-flex", filter: `drop-shadow(0 0 8px ${s.colore}55)` }}>{s.icona}</span>
                <span style={{ fontFamily: FONT_TITLE, fontWeight: 600, fontSize: F.rilievo, color: C.text }}>{s.titolo}</span>
              </span>
              <span
                style={{
                  fontSize: F.piccolo,
                  color: C.muted,
                  lineHeight: 1.35,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {s.riga}
              </span>
            </button>
          ))}
        </div>
  );

  // UNA COLONNA SOLA, anche sullo schermo largo (chiesto dal lettore): a due
  // colonne la sinistra portava sei sezioni e la destra due, e l'occhio non
  // sapeva da dove cominciare
  return (
    <div style={{ animation: "bc-fade-in 0.4s ease-out" }}>
      {last && (
        <>
          <SectionTitle>{followedFrom ? "Il prossimo della saga" : "Continua da dove ti sei fermato"}</SectionTitle>
          {/* SUL COMPUTER LE STANZE STANNO NELLA STESSA FASCIA DEL LIBRO IN
              MANO, alte quanto lui: allineate in fondo galleggiavano a meta'
              altezza, sotto un vuoto, e la riga di oggi le spingeva giu'
              (segnalato dal lettore con la foto). La riga di oggi sta sotto
              la fascia intera */}
          <div style={accanto ? { display: "grid", gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)", columnGap: 22 } : undefined}>
            <button
              onClick={() => onRead(last.id)}
              style={{
                width: "100%",
                display: "flex",
                gap: 18,
                alignItems: "center",
                textAlign: "left",
                padding: 16,
                borderRadius: R.medio,
                border: `1px solid ${C.border}`,
                background: `linear-gradient(135deg, ${C.card}, ${C.surface})`,
                boxShadow: `0 0 30px ${C.arcane}14`,
              }}
            >
              {/* LA COSA PIU' IMPORTANTE DELLA PAGINA SI VEDE: era grande
                  quanto le miniature delle file sotto. Qui titolo e autore
                  stanno gia' scritti accanto, quindi il dorso disegnato resta
                  muto (`compact`) */}
              <div style={{ width: px(118), flexShrink: 0 }}>
                <BookCover book={last} compact subito />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: FONT_TITLE,
                    fontWeight: 600,
                    fontSize: F.titolo,
                    color: C.text,
                    lineHeight: 1.2,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {last.title}
                </div>
                {last.author && <div style={{ fontSize: F.nota, color: C.muted, margin: "4px 0 10px" }}>{last.author}</div>}
                {resuming && (
                  <div style={{ height: 6, borderRadius: R.minimo, background: C.dim, overflow: "hidden", marginBottom: 6 }}>
                    <div
                      style={{
                        width: `${Math.max(pct, 2)}%`,
                        height: "100%",
                        borderRadius: R.minimo,
                        background: `linear-gradient(90deg, ${C.accent}, ${C.arcane})`,
                      }}
                    />
                  </div>
                )}
                <div style={{ fontSize: F.piccolo, color: C.muted, marginBottom: 12 }}>
                  {resuming
                    ? `${pct}% letto`
                    : followedFrom
                      ? `il passo n° ${virgola(last.sagaOrder)} di ${last.saga}`
                      : "non l'hai ancora cominciato"}
                </div>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    minHeight: 40,
                    padding: "0 18px",
                    borderRadius: R.tondo,
                    background: `linear-gradient(135deg, ${C.accent}, ${C.accentDeep})`,
                    color: C.onAccent,
                    fontWeight: 600,
                    fontSize: F.nota,
                  }}
                >
                  {resuming ? "Riprendi ›" : "Comincia ›"}
                </span>
              </div>
            </button>
            {accanto && griglia(0)}
          </div>
        </>
      )}

      {oggi.length > 0 && (
        <div style={{ marginTop: 12, fontSize: F.nota, color: C.muted, textAlign: "center" }}>
          {oggi.join(" · ")}
        </div>
      )}

      {inCorso.length > 0 && (
        <>
          <SectionTitle>Stai leggendo anche</SectionTitle>
          <Fila wide={wide}>
            {inCorso.map((d) => (
              <LibroInFila
                key={d.book.id}
                book={d.book}
                nota={d.nota}
                disegnato={dorsi[d.book.id]}
                onDisegnata={(v) => segnaDorso(d.book.id, v)}
                onClick={d.apri}
              />
            ))}
          </Fila>
        </>
      )}

      {seguiti.length > 0 && (
        <>
          <SectionTitle>Il seguito delle tue saghe</SectionTitle>
          <Fila wide={wide}>
            {seguiti.map((d) => (
              <LibroInFila
                key={d.book.id}
                book={d.book}
                nota={d.nota}
                disegnato={dorsi[d.book.id]}
                onDisegnata={(v) => segnaDorso(d.book.id, v)}
                onClick={d.apri}
              />
            ))}
          </Fila>
        </>
      )}

      {muti.length > 0 && (
        <div style={{ marginTop: seguiti.length ? 8 : 16 }}>
          <button
            onClick={() => setPerche((v) => !v)}
            style={{
              background: "none",
              border: "none",
              padding: "8px 0",
              cursor: "pointer",
              fontSize: F.nota,
              color: C.muted,
              fontFamily: "inherit",
            }}
          >
            {perche ? "▾" : "▸"} E le altre saghe? ({muti.length})
          </button>
          {perche && (
            // OGNI RIGA PORTA ALLA SCHEDA DI CUI PARLA (vedi `volumiDelMotivo`):
            // un avviso sta accanto al tasto che lo risolve. Due volumi col
            // numero uguale hanno un tasto ciascuno
            <ul style={{ margin: "2px 0 0", padding: 0, listStyle: "none" }}>
              {muti.map((t) => {
                const vol = volumiDelMotivo(t);
                const riga = { fontSize: F.nota, color: C.muted, lineHeight: 1.45, textAlign: "left", fontFamily: "inherit" };
                const tasto = { background: "none", border: "none", cursor: "pointer", minHeight: 44, padding: "4px 0" };
                return (
                  <li key={`${t.saga}\u0000${t.ciclo}`}>
                    {vol.length === 1 ? (
                      <button onClick={() => onOpenBook(vol[0].id)} style={{ ...tasto, ...riga, width: "100%" }}>
                        {frasePassoTace(t)} <span style={{ color: C.accent }}>›</span>
                      </button>
                    ) : (
                      <div style={{ ...riga, padding: "4px 0" }}>
                        {frasePassoTace(t)}
                        <div style={{ display: "flex", flexWrap: "wrap", columnGap: 16 }}>
                          {vol.map((b) => (
                            <button key={b.id} onClick={() => onOpenBook(b.id)} style={{ ...tasto, ...riga, color: C.accent }}>
                              Apri «{b.title}» ›
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {arrivati.length > 0 && (
        <>
          <SectionTitle>Appena arrivati</SectionTitle>
          <Fila wide={wide}>
            {arrivati.map((b) => (
              <LibroInFila
                key={b.id}
                book={b}
                nota={quandoArrivato(b.addedAt)}
                disegnato={dorsi[b.id]}
                onDisegnata={(v) => segnaDorso(b.id, v)}
                onClick={() => onOpenBook(b.id)}
              />
            ))}
          </Fila>
        </>
      )}

      <Suspense fallback={null}>
        <Uscite40k books={books} notify={notify} />
      </Suspense>

      {!accanto && griglia(22)}
    </div>
  );
}
