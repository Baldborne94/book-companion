import { useEffect, useState } from "react";
import { C, F, R } from "../data/constants.js";
import { eventoKindle, utenteKindle, salvaUtenteKindle } from "../lib/sync.js";
import { PASSWORD_MIN, ultimiDalKindle, ultimoDalKindle, fraseUltimoDalKindle, kindleDaFuori } from "../lib/kosync.js";
import { loadBooks } from "../lib/library.js";
import { fraseDaCopiare, fraseInLettura } from "../lib/fumettiKindle.js";
import { ultimoDelleNote, fraseNoteKindle } from "../lib/noteKindle.js";
import { minutiDelKindle } from "../lib/tempoKindle.js";
import { leggiTempo, durata } from "../lib/tempo.js";

// IL PUNTO DI LETTURA CONDIVISO COL KINDLE (`lib/kosync.js`): l'utente con
// cui KOReader entra nel NAS. La password si scrive qui e se ne va: il NAS
// tiene la sua impronta, che e' quel che KOReader manda
function StatoKindle({ giro, testo }) {
  const data = (ms) => ms ? new Date(ms).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "in attesa";
  const problemi = giro?.errori || [];
  return (
    <div style={{ ...testo, lineHeight: 1.65 }} aria-live="polite">
      <strong style={{ color: C.text }}>
        {problemi.length ? "Sincronizzazione Kindle incompleta" : giro?.verifica ? "Servizio Kindle sul NAS raggiungibile" : "Kindle configurato"}
      </strong>
      {giro?.verifica && <div>Ultima verifica · {data(giro.verifica)}</div>}
      {problemi.length > 0 && (
        <p role="alert">Errore durante la sincronizzazione di {problemi.join(", ")}. Riprova da Sincronizza.</p>
      )}
      <div>Posizione ricevuta dal Kindle · {data(giro?.ricezione)}</div>
      <div>Posizione inviata al NAS per il Kindle · {data(giro?.invio)}</div>
    </div>
  );
}

export default function SezioneKindle({ onCopie, contaCopie }) {
  const [chi, setChi] = useState(null); // { utente } o { senza }
  const [utente, setUtente] = useState("");
  const [password, setPassword] = useState("");
  const [stato, setStato] = useState(null); // { ok, frase }
  const [salvo, setSalvo] = useState(false);

  // i fumetti del NAS senza la loro copia per il Kindle (`fumettiKindle.js`)
  const [daCopiare, setDaCopiare] = useState(null);
  const [copio, setCopio] = useState(false);
  useEffect(() => {
    let vivo = true;
    contaCopie?.()
      .then((n) => vivo && setDaCopiare(n))
      .catch(() => vivo && setDaCopiare(null));
    return () => {
      vivo = false;
    };
  }, [contaCopie, copio]);
  async function copia(soloLettura) {
    if (copio) return;
    setCopio(true);
    try {
      await onCopie?.({ soloLettura });
    } finally {
      setCopio(false);
    }
  }

  useEffect(() => {
    let vivo = true;
    utenteKindle()
      .then((r) => {
        if (!vivo) return;
        setChi(r);
        if (r.utente) setUtente(r.utente);
      })
      .catch(() => vivo && setChi({ senza: "Non riesco a chiedere al NAS: riprova con la rete." }));
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    function aggiorna({ detail }) {
      setChi((attuale) => attuale?.uid === detail.uid ? { ...attuale, giro: detail.giro } : attuale);
    }
    window.addEventListener(eventoKindle, aggiorna);
    return () => window.removeEventListener(eventoKindle, aggiorna);
  }, []);

  async function salva() {
    if (salvo) return;
    setSalvo(true);
    try {
      const r = await salvaUtenteKindle(utente, password);
      setStato({ ok: r.ok, frase: r.ok ? `Fatto: sul Kindle entra come «${r.utente}» con questa password.` : r.frase });
      if (r.ok) {
        setPassword("");
        setChi({ ...chi, utente: r.utente });
      }
    } finally {
      setSalvo(false);
    }
  }

  // l'ultimo punto arrivato dal Kindle (`ricordaDalKindle`): si vede che il
  // collegamento vive, e su che libro
  const ultimo = (() => {
    const u = ultimoDalKindle(ultimiDalKindle());
    if (!u) return "";
    const titolo = loadBooks().find((b) => b.id === u[0])?.title;
    return fraseUltimoDalKindle(titolo, u[1]);
  })();
  // l'ultima volta che il plugin ha portato qualcosa (`noteKindle.js`)
  const note = fraseNoteKindle(ultimoDelleNote());
  // il tempo letto sul Kindle, dalle statistiche di KOReader: si vede che arriva
  const minutiKindle = minutiDelKindle(leggiTempo(), new Date().getFullYear());
  const testo = { fontSize: F.piccolo, color: C.muted, lineHeight: 1.45 };
  const campo = { minHeight: 44, padding: "0 12px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: F.nota, flex: "1 1 180px", minWidth: 0 };
  // I FUMETTI ADATTI: la copia per il Kindle di ogni fumetto del NAS. Il tasto
  // c'e' solo se ce n'e' da fare; il lavoro va nella barra in basso
  // prima le serie che stai leggendo (chiesto dal lettore davanti a 1042
  // fumetti): un tasto per loro, e tutti gli altri dietro un tasto piccolo
  const tutti = daCopiare?.tutti || 0;
  const lettura = daCopiare?.lettura || 0;
  const tasto = { alignSelf: "flex-start", minHeight: 44, padding: "0 14px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, color: C.text, fontSize: F.nota };
  const fumetti = tutti > 0 && (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <p style={testo}>
        {fraseDaCopiare(tutti)} La copia ha le tavole senza i bordi bianchi, alla misura del Paperwhite e in grigio: si sfoglia più svelta, e anche i CBR
        arrivano sul Kindle. Il catalogo offre la copia, l'originale resta dov'è.
      </p>
      {lettura > 0 && <p style={testo}>{fraseInLettura(daCopiare.gruppi)}</p>}
      {copio ? (
        <button disabled style={tasto}>
          Preparo i fumetti…
        </button>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {lettura > 0 && (
            <button onClick={() => copia(true)} style={tasto}>
              {lettura === 1 ? "📚 Prepara il volume che stai leggendo" : `📚 Prepara i ${lettura} volumi che stai leggendo`}
            </button>
          )}
          {tutti > lettura && (
            <button onClick={() => copia(false)} style={{ ...tasto, color: C.muted }}>
              {tutti === 1 ? "Prepara il fumetto" : `Prepara tutti i ${tutti}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
  const colonna = { marginTop: 6, display: "flex", flexDirection: "column", gap: 10 };
  if (!chi || chi.senza)
    return (
      <div style={colonna}>
        <p style={testo}>{chi ? chi.senza : "Chiedo al NAS…"}</p>
        {fumetti}
      </div>
    );
  return (
    <div style={colonna}>
      <p style={testo}>
        KOReader sul Kindle manda al NAS dove sei arrivato, e l'app riprende da lì (e il contrario). Vale per i libri che il Kindle ha preso dal catalogo
        del NAS: l'app li riconosce quando guarda il NAS. La password viaggia in chiaro sulla rete di casa: sceglila diversa da quella del tuo account.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input aria-label="Nome per il Kindle" value={utente} onChange={(e) => setUtente(e.target.value)} placeholder="Nome" autoCapitalize="none" autoCorrect="off" spellCheck={false} style={campo} />
        <input
          aria-label="Password per il Kindle"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={chi.utente ? "Nuova password" : `Password (almeno ${PASSWORD_MIN})`}
          autoComplete="new-password"
          style={campo}
        />
        <button onClick={salva} disabled={salvo} style={{ minHeight: 44, padding: "0 14px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, color: C.text, fontSize: F.nota }}>
          {chi.utente ? "Cambia" : "Crea"}
        </button>
      </div>
      {stato && <p style={{ ...testo, color: stato.ok ? C.text : C.muted }}>{stato.frase}</p>}
      {chi.utente && <StatoKindle giro={chi.giro} testo={testo} />}
      {ultimo && <p style={testo}>{ultimo}</p>}
      {chi.utente && (
        <p style={testo}>
          Sul Kindle, in KOReader con un libro aperto: menu in alto, la chiave inglese, «Sincronizzare la posizione di lettura». In «Server
          sincronizzazione personalizzato» lo stesso indirizzo del catalogo, col «:8099» (http://&lt;NAS&gt;:8099); poi «Registrati / Accedi», e «Accedi»
          con «{chi.utente}» e la password scelta qui.
          Il NAS dimentica la password: se la perdi, scegline un'altra qui.
        </p>
      )}
      {chi.utente && kindleDaFuori() && (
        <p style={testo}>
          Anche fuori casa, con Tailscale acceso sul Kindle: al posto dell'indirizzo di casa usa {kindleDaFuori()}, per il catalogo e per la
          sincronizzazione, e in KOReader accendi il proxy di Tailscale (Impostazioni, Rete, «Proxy HTTP»: http://localhost:1055). Funziona anche in
          casa, purché Tailscale sia acceso.
        </p>
      )}
      {chi.utente && (
        <p style={testo}>
          Le evidenziazioni e le parole cercate nel dizionario del Kindle arrivano qui col plugin «Book Companion» per KOReader: le evidenziazioni
          nel loro libro, le parole nel Quaderno. Sul computer, col Kindle attaccato, apri lo zip e copia la cartella «bookcompanion.koplugin» dentro
          «koreader/plugins» del Kindle, poi riavvia KOReader. Usa il server e l'utente del punto; per le parole, in KOReader accendi il
          Vocabolario. Il plugin manda anche il tempo di lettura delle statistiche di KOReader, che entra nel diario. Si mandano da sole alla chiusura del libro, e a mano dalla chiave inglese, «Book Companion». Il plugin scarica anche da solo
          i libri che stai leggendo e il seguito delle tue saghe (il volume dopo appena ne finisci uno, anche ad app spenta), e mette ogni libro
          nella collezione della sua raccolta, in ordine di lettura; tre giorni dopo che ne hai finito uno lo toglie dal Kindle, se l'aveva scaricato
          lui (l'originale resta sul NAS, e la levetta sta nel menu). E porta sul Kindle Lexicanum e Fandom come dizionari, se li hai scaricati
          qui: toccando un nome del 40K, la voce, senza quel che viene dai libri che non hai finito (si rifanno quando ne finisci uno).
        </p>
      )}
      {chi.utente && (
        <a href="kindle/bookcompanion.koplugin.zip" download style={{ ...tasto, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
          ⬇ Scarica il plugin per KOReader
        </a>
      )}
      {chi.utente && <p style={testo}>Per vedere le conferme nella scheda del libro, aggiorna la cartella bookcompanion.koplugin in koreader/plugins e riavvia KOReader.</p>}
      {chi.utente && note && <p style={testo}>{note}</p>}
      {chi.utente && minutiKindle > 0 && <p style={testo}>Letto sul Kindle quest'anno: {durata(minutiKindle)}, contato nel diario.</p>}
      {fumetti}
    </div>
  );
}
