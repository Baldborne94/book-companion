// I SUONI DELLA STANZA (il lettore, su come rendere le stanze vere: «mi va
// bene l'idea della trama e suono aggiunti alla stanza, basta che non siano
// troppo invasivi»). Nella sala dei Libri il camino che scoppietta, piu'
// forte quando ci si avvicina, e un fondo appena udibile della stanza.
// Sono fatti dal codice con l'audio del browser (rumore filtrato e piccoli
// schiocchi), niente file da scaricare: la sala si apre senza rete. Bassi
// di natura, piu' bassi ancora sotto la musica del lettore, zitti a sala
// ferma (lettore o scheda aperti) e con l'app dietro, e si spengono dal
// pannello della sala (`bc_sala_suoni`, del dispositivo).

export const VOLUME = 0.18;
// sotto la musica del lettore: un quarto
export const SOTTO_LA_MUSICA = 0.25;
// a questa distanza dal camino il fuoco si sente a meta'
export const RAGGIO_FUOCO = 2.5;
// il fondo della stanza, rispetto al fuoco da vicino
export const FONDO = 0.3;
const CHIAVE = "bc_sala_suoni";

export const volumeDelFuoco = (d) => 1 / (1 + (Math.max(0, Number(d) || 0) / RAGGIO_FUOCO) ** 2);

// quanto forte, adesso: il fuoco per la distanza, il fondo sempre uguale,
// tutto giu' sotto la musica, e niente se spenti, a sala ferma o dietro
export function guadagni({ distanza = Infinity, musica = false, acceso = true, ferma = false, nascosta = false } = {}) {
  if (!acceso || ferma || nascosta) return { fuoco: 0, fondo: 0 };
  const giu = musica ? SOTTO_LA_MUSICA : 1;
  const fuoco = Number.isFinite(distanza) ? VOLUME * volumeDelFuoco(distanza) * giu : 0;
  return { fuoco, fondo: VOLUME * FONDO * giu };
}

export function suoniAccesi(st = globalThis.localStorage) {
  try {
    return st?.getItem(CHIAVE) !== "no";
  } catch {
    return true;
  }
}
export function segnaSuoni(acceso, st = globalThis.localStorage) {
  try {
    st?.setItem(CHIAVE, acceso ? "si" : "no");
  } catch {
    /* senza memoria vale per questa visita */
  }
}

// ---- il suono vero, nel browser -------------------------------------------
// un rumore «marrone» (il fruscio basso del fuoco e della stanza), in loop
function rumoreMarrone(ctx, secondi = 4) {
  const n = Math.floor(ctx.sampleRate * secondi);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  let ultimo = 0;
  for (let i = 0; i < n; i++) {
    ultimo = (ultimo + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    d[i] = ultimo * 3.5;
  }
  return b;
}
function schiocco(ctx) {
  const n = Math.floor(ctx.sampleRate * 0.03);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n / 6));
  return b;
}

// il grafo: fuoco (fruscio basso + schiocchi a caso) e fondo, ognuno col suo
// volume; `regola(g)` li porta piano dove dice `guadagni`
export function creaSuoni(ctx) {
  const uscita = ctx.createGain();
  uscita.gain.value = 1;
  uscita.connect(ctx.destination);
  const fuoco = ctx.createGain();
  fuoco.gain.value = 0;
  fuoco.connect(uscita);
  const fondo = ctx.createGain();
  fondo.gain.value = 0;
  fondo.connect(uscita);

  const marrone = rumoreMarrone(ctx);
  const ciclo = (dest, freq) => {
    const s = ctx.createBufferSource();
    s.buffer = marrone;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = freq;
    s.connect(f).connect(dest);
    s.start();
    return s;
  };
  const sorgenti = [ciclo(fuoco, 520), ciclo(fondo, 160)];

  // gli schiocchi: corti, a caso, un po' piu' fitti ogni tanto
  const crepito = schiocco(ctx);
  let avanti = ctx.currentTime;
  const programma = () => {
    while (avanti < ctx.currentTime + 0.5) {
      avanti += 0.06 + Math.random() * (Math.random() < 0.2 ? 0.1 : 0.6);
      const s = ctx.createBufferSource();
      s.buffer = crepito;
      s.playbackRate.value = 0.6 + Math.random() * 1.2;
      const banda = ctx.createBiquadFilter();
      banda.type = "bandpass";
      banda.frequency.value = 1500 + Math.random() * 3500;
      const g = ctx.createGain();
      g.gain.value = 0.15 + Math.random() * 0.5;
      s.connect(banda).connect(g).connect(fuoco);
      s.start(avanti);
    }
  };
  programma();
  const giro = setInterval(programma, 200);

  return {
    regola({ fuoco: vf = 0, fondo: vb = 0 } = {}) {
      const t = ctx.currentTime;
      fuoco.gain.setTargetAtTime(vf, t, 0.35);
      fondo.gain.setTargetAtTime(vb, t, 0.6);
    },
    ferma() {
      clearInterval(giro);
      for (const s of sorgenti) {
        try {
          s.stop();
        } catch {
          /* gia' fermo */
        }
      }
      uscita.disconnect();
    },
  };
}
