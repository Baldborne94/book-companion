import { useState } from "react";
import { costiOpus, salvaLimiteOpus, totaleOpus, caricaIA, chiediOpus, statoOpus, sulServerLocale } from "../lib/iaLocale.js";
import { getLetturaAt, getStatus } from "../lib/library.js";

export default function RiepilogoLocale({ book }) {
  const [a, set] = useState(null);
  if (!sulServerLocale() || !["epub","pdf","cbz","cbr"].includes(book.fileType) || getStatus(book.id) !== "reading") return null;
  async function aggiorna() {
    set("Controllo il NAS…");
    try {
      const risultato = await caricaIA(book.id, getLetturaAt, getStatus);
      if (risultato) return set(risultato);
    } catch { /* Il PC potrebbe essere spento. */ }
    set("In attesa di un punto sincronizzato e del PC inattivo. Il PC sospende il lavoro mentre giochi.");
  }
  return <>
    <Opus key={getLetturaAt(book.id)} id={book.id} />
    <CostiOpus />
    {["cbz","cbr"].includes(book.fileType) ? <p>Per manga e fumetti sincronizza la copia CBZ del Kindle. Opus usa un campione delle tavole precedenti. Alcune scene possono mancare.</p> : <details onToggle={e => e.currentTarget.open ? aggiorna() : set(null)}>
    <summary style={{ cursor: "pointer", paddingBlock: 10 }}>Eventi principali · IA locale</summary>
    <div aria-live="polite">
      {typeof a === "string" ? a : a && <>
        <small>Qwen3.5 4B · fino alla {a.richiesta.tipo === "epub" ? "sezione" : "pagina"} {a.richiesta.prima - 1}. Il riepilogo può contenere errori.</small>
        {a.incompleto && <p>Alcuni eventi potrebbero mancare.</p>}
        {a.dove && <details><summary>Dove eravamo rimasti</summary><p>{a.dove}</p></details>}
        <div style={{whiteSpace:"pre-line"}}>{a.punti.join("\n\n")}</div>
        <details><summary>La saga finora · {a.volumi.length} volumi precedenti</summary>
          {a.sintesiSaga && <p>{a.sintesiSaga}</p>}
          {a.volumi.map(v => <details key={v.id}><summary>{v.titolo}</summary>
            <ul>{v.punti.map((p,i) => <li key={i}>{p}</li>)}</ul></details>)}
          {!a.pronto && <p>Elaborazione in corso sul PC.</p>}
        </details>
      </>}
    </div>
    <button type="button" onClick={aggiorna}>Aggiorna dal NAS</button>
  </details>}</>;
}

function Opus({ id }) {
  const [msg, set] = useState("");
  const [data, show] = useState(null);
  const [busy, lock] = useState(false);
  async function aggiorna() {
    show(null);
    set("Controllo il NAS…");
    const a = await caricaIA(id, getLetturaAt, getStatus, true).catch(() => null);
    show(a);
    set(await statoOpus(id).catch(() => null) || (a ? "" : "Sincronizza la posizione prima di chiedere il riepilogo."));
  }
  async function chiedi() {
    if (!window.confirm("Richiedere libro, ripresa e saga insieme? Opus usa testi già letti, eventuali riassunti ed estratti di verifica. Per fumetti e PDF senza testo può inviare ad Anthropic immagini campione delle pagine già lette. Confermerai sul PC i materiali e poi il costo.")) return;
    lock(true);
    try {
      await chiediOpus(id, getLetturaAt);
      set("In coda. Conferma sul PC, poi aggiorna dal NAS.");
    } catch { set("Controlla la sincronizzazione e la connessione al NAS."); }
    finally { lock(false); }
  }
  return <details onToggle={e => { if (e.currentTarget.open) aggiorna(); else show(null); }}>
    <summary style={{cursor:"pointer",paddingBlock:10}}>Riassunti · Claude Opus 5.6</summary>
    {data && <div style={{whiteSpace:"pre-line"}}><small>{data.richiesta.paragrafo
        ? `Sezione ${data.richiesta.prima} · fino al paragrafo ${data.richiesta.paragrafo - 1}`
        : `Fino a ${data.richiesta.tipo === "epub" ? "sezione" : "pagina"} ${data.richiesta.prima - 1}`}
        {data.incrementale ? " · aggiornamento incrementale" : ""}{data.tavole ? " · immagini campionate " + data.tavole : ""}{data.tris ? "" : " · solo libro"}</small>
      <details><summary>Riassunto del libro</summary>{data.punti.join("\n\n")}</details>
      {data.dove && <details><summary>Dove eravamo rimasti</summary>{data.dove}</details>}
      {data.sintesiSaga && <details><summary>La saga finora</summary>{data.sintesiSaga}</details>}
      {data.tris && !data.sintesiSaga && <p>Saga nascosta perché i volumi letti sono cambiati.</p>}</div>}
    <p role="status">{msg}</p>
    <button type="button" onClick={aggiorna}>Leggi dal NAS · gratis</button>
    <button type="button" disabled={busy} onClick={chiedi}>Richiedi i tre riassunti · a pagamento</button>
  </details>;
}

const dollari = micro => (micro / 1e6).toLocaleString("it-IT", {minimumFractionDigits:2,maximumFractionDigits:4})+" USD";

function CostiOpus() {
  const [dati, set] = useState(null);
  const [limite, cambia] = useState("");
  const [msg, scrivi] = useState("");
  const [busy, blocca] = useState(false);
  const ora = new Date();
  const mese = ora.getFullYear()+"-"+String(ora.getMonth()+1).padStart(2,"0");
  async function aggiorna(salva=false) {
    blocca(true);
    scrivi("");
    try {
      if (salva) {
        if (!/^\d+(?:[.,]\d{1,2})?$/.test(limite)) return scrivi("Inserisci da 0 a 1.000 USD con al massimo due decimali.");
        const cents = Math.round(Number(limite.replace(",","."))*100);
        if (cents>100000) return scrivi("Il limite massimo è 1.000 USD.");
        await salvaLimiteOpus(cents);
      }
      const d = await costiOpus();
      set(d);
      cambia((d.centesimi/100).toFixed(2));
      if (salva) scrivi("Limite salvato sul NAS.");
    } catch { set(null); scrivi("Controlla la connessione al NAS e riprova."); }
    finally { blocca(false); }
  }
  return <details onToggle={e => { if (e.currentTarget.open) aggiorna(); }}>
    <summary style={{cursor:"pointer",paddingBlock:10}}>Costi e limite mensile · Opus</summary>
    {dati && <>
      <p>Questo mese, incluse le riserve · {dollari(totaleOpus(dati.righe,mese))} su {dollari(dati.centesimi*10000)}</p>
      <label>Limite mensile in USD per tutti i libri
        <input inputMode="decimal" value={limite} onChange={e => cambia(e.target.value)} disabled={busy} style={{width:"7em",padding:8,margin:8}}/>
      </label>
      <button type="button" disabled={busy} onClick={() => aggiorna(true)}>Salva limite</button>
      <p>0 blocca le nuove generazioni. Le copie salvate restano gratuite. Costi stimati dai token, imposte escluse. Le richieste senza conferma dei consumi impegnano il budget per prudenza.</p>
      <details><summary>Storico dei riassunti Opus</summary>
        {!dati.righe.length && <p>Nessuna richiesta registrata.</p>}
        {[...dati.righe].reverse().map(r => <p key={r.id}>
          {new Date(r.data).toLocaleString("it-IT")} · {r.titolo} · {dollari(r.micro)}
          <br/>{r.stato==="calcolato" ? r.ingresso+" token in ingresso · "+r.uscita+" in uscita" : "Riserva · costo da verificare"}
        </p>)}
      </details>
    </>}
    <p role="status">{msg}</p>
    <button type="button" disabled={busy} onClick={() => aggiorna()}>Aggiorna storico</button>
  </details>;
}
