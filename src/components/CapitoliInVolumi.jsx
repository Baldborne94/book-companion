import { useRef, useState } from "react";
import { C, F, R } from "../data/constants.js";
import { capitoloDalNome, tavolaDaWikipedia, pianoDeiVolumi, daFareDiSolito, intervalli, volumiChaiGia } from "../lib/capitoliInVolumi.js";
import { nucleoSerie } from "../lib/sagaBooks.js";
import { SENZA } from "../lib/segnaposto.js";

// «📦 CAPITOLI IN VOLUMI» NELLA MANUTENZIONE (chiesto dal lettore con Kingdom:
// «io lo farei a volume, basandoti sui capitoli che ogni volume ha»). Si
// scelgono i file dei capitoli, l'app chiede a Wikipedia quali capitoli stanno
// in quale volume, e prima di fare dice tutto: quali volumi sono completi,
// a quali mancano capitoli e quali, quali hai gia', e quali capitoli non sono
// ancora in un volume. Si fanno solo quelli spuntati; scriverli e' un lavoro
// lungo in App (`onFai`), che alla fine li fa entrare dalla porta di sempre.
export default function CapitoliInVolumi({ books = [], onFai, lavoroInCorso = false }) {
  const input = useRef(null);
  const [stato, setStato] = useState(null);
  const [scelti, setScelti] = useState({});

  async function scelto(files) {
    const tutti = Array.from(files || []);
    if (!tutti.length) return;
    const gruppi = new Map();
    const altri = [];
    for (const file of tutti) {
      const c = capitoloDalNome(file.name);
      if (!c) {
        altri.push(file.name);
        continue;
      }
      const k = nucleoSerie(c.serie);
      if (!gruppi.has(k)) gruppi.set(k, { serie: c.serie, capitoli: [] });
      gruppi.get(k).capitoli.push({ file, capitolo: c.capitolo });
    }
    setStato({ cerco: true, altri, serie: [] });
    const serie = [];
    for (const g of gruppi.values()) {
      try {
        const tavola = await tavolaDaWikipedia(g.serie);
        if (!tavola) {
          serie.push({ ...g, guasto: `Wikipedia non ha la lista dei capitoli di «${g.serie}», e senza non so quali capitoli stanno in quale volume.` });
          continue;
        }
        const ultimo = Math.max(...tavola.volumi.map((v) => v.volume));
        const hai = volumiChaiGia(books, g.serie, { senzaFile: (b) => b.fileType === SENZA, ultimo });
        const piano = pianoDeiVolumi(g.capitoli, tavola, { hai });
        const sua = books.filter((b) => nucleoSerie(b.saga) === nucleoSerie(g.serie));
        // un manga si legge da destra: la raccolta lo dice, e senza raccolta
        // sono capitoli scaricati uno per uno, che sono quasi sempre manga
        const manga = !sua.length || sua.some((b) => b.tipo === "manga" || b.verso === "rtl");
        const nome = sua.find((b) => b.saga)?.saga || g.serie;
        serie.push({ ...g, nome, tavola, piano, manga });
      } catch (e) {
        serie.push({ ...g, guasto: `Wikipedia non risponde (${e?.message || e}): riprova fra poco.` });
      }
    }
    const spunte = {};
    for (const s of serie) if (s.piano) for (const v of daFareDiSolito(s.piano)) spunte[`${s.nome}|${v}`] = true;
    setScelti(spunte);
    setStato({ cerco: false, altri, serie });
  }

  const voci = (stato?.serie || []).flatMap((s) =>
    (s.piano?.volumi || [])
      .filter((v) => !v.giaTuo && scelti[`${s.nome}|${v.volume}`])
      .map((v) => ({ serie: s.nome, volume: v.volume, da: v.da, a: v.a, manga: s.manga, capitoli: v.capitoli.map(({ file, capitolo }) => ({ file, capitolo })) }))
  );

  const tasto = {
    padding: "7px 16px",
    borderRadius: R.piccolo,
    border: `1px solid ${C.border}`,
    color: C.text,
    fontSize: F.nota,
    minHeight: 44,
  };
  const piccolo = { fontSize: F.minuscolo, color: C.muted, lineHeight: 1.5 };

  return (
    <div style={{ flexBasis: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
      <p style={piccolo}>
        Scegli i file dei capitoli (PDF, CBZ o CBR, anche tutti insieme): li riunisco nei volumi che li contengono, con i capitoli che ogni volume ha secondo la lista
        dei capitoli di Wikipedia. Prima ti dico cosa farei, poi fai tu.
      </p>
      <input
        ref={input}
        type="file"
        multiple
        accept=".pdf,.cbz,.cbr,application/pdf"
        style={{ display: "none" }}
        onChange={(e) => {
          scelto(e.target.files);
          e.target.value = "";
        }}
      />
      <div>
        <button onClick={() => input.current?.click()} disabled={stato?.cerco} style={tasto}>
          {stato?.cerco ? "Chiedo a Wikipedia quali capitoli ha ogni volume…" : stato ? "📂 Scegli altri capitoli" : "📂 Scegli i capitoli"}
        </button>
      </div>
      {stato?.altri.length > 0 && (
        <p style={piccolo}>
          {stato.altri.length === 1 ? "Un file non è un capitolo" : `${stato.altri.length} file non sono capitoli`} e resta fuori: {stato.altri.slice(0, 3).join(", ")}
          {stato.altri.length > 3 ? "…" : ""}
        </p>
      )}
      {(stato?.serie || []).map((s) => (
        <div key={s.nome || s.serie} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: F.corpo, color: C.text }}>
            {s.nome || s.serie} · {s.capitoli.length === 1 ? "un capitolo" : `${s.capitoli.length} capitoli`}
          </div>
          {s.guasto && <p style={piccolo}>{s.guasto}</p>}
          {s.piano && (
            <>
              <p style={piccolo}>Quali capitoli stanno in quale volume: «{s.tavola.pagina}» su Wikipedia.</p>
              {s.piano.volumi.map((v) => {
                const k = `${s.nome}|${v.volume}`;
                const come = v.giaTuo
                  ? "ce l'hai già: i suoi capitoli sono doppioni"
                  : v.completo
                    ? `completo, ${v.capitoli.length} capitoli`
                    : `mancano i capitoli ${intervalli(v.mancano)}${scelti[k] ? " — verrà un volume a metà" : ""}`;
                return (
                  <label key={k} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "4px 12px", borderRadius: R.piccolo, border: `1px solid ${C.border}`, opacity: v.giaTuo ? 0.7 : 1 }}>
                    <input
                      type="checkbox"
                      checked={!v.giaTuo && !!scelti[k]}
                      disabled={v.giaTuo}
                      onChange={(e) => setScelti((x) => ({ ...x, [k]: e.target.checked }))}
                      style={{ width: 22, height: 22, accentColor: C.accent }}
                    />
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: F.nota, color: C.text }}>
                        Volume {v.volume} · capitoli {v.da}–{v.a}
                      </span>
                      <span style={piccolo}>
                        {come}
                        {v.data ? ` · uscito in Giappone il ${v.data}` : ""}
                      </span>
                    </span>
                  </label>
                );
              })}
              {s.piano.senzaVolume.length > 0 && (
                <p style={piccolo}>
                  {s.piano.senzaVolume.length === 1 ? "Il capitolo" : "I capitoli"} {intervalli(s.piano.senzaVolume.map((c) => c.capitolo))}{" "}
                  {s.piano.senzaVolume.length === 1 ? "non è ancora in un volume: resta fuori, e lo riunisci quando esce il suo" : "non sono ancora in un volume: restano fuori, e li riunisci quando esce il loro"}.
                </p>
              )}
              {s.piano.fuoriLista.length > 0 && (
                <p style={piccolo}>
                  {s.piano.fuoriLista.length === 1 ? "Il capitolo" : "I capitoli"} {intervalli(s.piano.fuoriLista.map((c) => c.capitolo))} non {s.piano.fuoriLista.length === 1 ? "sta" : "stanno"} in nessun volume della lista: {s.piano.fuoriLista.length === 1 ? "resta fuori" : "restano fuori"}.
                </p>
              )}
            </>
          )}
        </div>
      ))}
      {stato && !stato.cerco && (
        <div>
          <button
            onClick={() => onFai?.(voci)}
            disabled={!voci.length || lavoroInCorso}
            style={{ ...tasto, borderColor: voci.length ? C.accent : C.border, color: voci.length && !lavoroInCorso ? C.accent : C.muted }}
          >
            {lavoroInCorso ? "C'è già un lavoro in corso" : voci.length ? `📦 Fai ${voci.length === 1 ? "il volume" : `${voci.length} volumi`}` : "Nessun volume da fare"}
          </button>
        </div>
      )}
    </div>
  );
}
