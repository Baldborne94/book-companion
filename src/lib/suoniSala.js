// I SUONI DELLA STANZA (il lettore, su come rendere le stanze vere: «mi va
// bene l'idea della trama e suono aggiunti alla stanza, basta che non siano
// troppo invasivi»). Ogni stanza ha una voce vicina, piu' forte quando ci si
// avvicina, e un fondo appena udibile: nella sala dei Libri il camino che
// scoppietta e il fruscio della stanza; nella stanza dei Manga il furin, il
// campanello a vento, che tintinna ogni tanto alla finestra tonda, e la
// pioggia leggera sul tetto (il lettore: «passa alla stanza dei manga con
// luce e suono»); nella fumetteria il ronzio dell'insegna al neon, che ogni
// tanto sfrigola, e il fruscio di un vecchio giradischi (il lettore: «passa
// alla fumetteria con luce e suono»); nel negozio di Warhammer i dadi che
// rotolano sui tavoli da gioco e il ronzio leggero delle luci (il lettore:
// «passa alla stanza di Warhammer con luce e suono»); nella rotonda le
// pagine che si sfogliano all'albero dei libri e il vento sotto la cupola (il
// lettore: «passa alla rotonda con luce e suono»).
// Sono fatti dal codice con l'audio del browser (rumore filtrato e piccoli
// schiocchi), niente file da scaricare: la sala si apre senza rete. Bassi
// di natura, piu' bassi ancora sotto la musica del lettore, zitti a sala
// ferma (lettore o scheda aperti) e con l'app dietro, e si spengono dal
// pannello della sala (`bc_sala_suoni`, del dispositivo).

import { CAMINO } from "./sala.js";

export const VOLUME = 0.18;
// sotto la musica del lettore: un quarto
export const SOTTO_LA_MUSICA = 0.25;
// a questa distanza la voce vicina si sente a meta'
export const RAGGIO_FUOCO = 2.5;
// il fondo della stanza, rispetto alla voce vicina da vicino
export const FONDO = 0.3;
const CHIAVE = "bc_sala_suoni";

export const volumeDelFuoco = (d) => 1 / (1 + (Math.max(0, Number(d) || 0) / RAGGIO_FUOCO) ** 2);

// quanto forte, adesso: la voce vicina per la distanza, il fondo sempre
// uguale, tutto giu' sotto la musica, e niente se spenti, a sala ferma o dietro
export function guadagni({ distanza = Infinity, musica = false, acceso = true, ferma = false, nascosta = false } = {}) {
  if (!acceso || ferma || nascosta) return { vicino: 0, fondo: 0 };
  const giu = musica ? SOTTO_LA_MUSICA : 1;
  const vicino = Number.isFinite(distanza) ? VOLUME * volumeDelFuoco(distanza) * giu : 0;
  return { vicino, fondo: VOLUME * FONDO * giu };
}

// DOVE SUONA LA STANZA, dalla pianta: il camino dei Libri (la bocca del
// focolare, un passo fuori dal muro), la finestra tonda dei Manga (la sola
// stanza con una finestra); una stanza senza voce sua non ha suoni
export function sorgenteDelSuono(p) {
  const decori = p?.decori || [];
  const camino = decori.find((d) => d.cosa === "camino");
  if (camino) return { voce: "camino", x: camino.x, z: p.confini.z0 + CAMINO.fondo };
  const finestra = decori.find((d) => d.cosa === "finestra");
  if (finestra) return { voce: "pioggia", x: finestra.x, z: p.confini.z0 + 0.3 };
  const neon = decori.find((d) => d.cosa === "neon");
  if (neon) return { voce: "neon", x: neon.x, z: p.confini.z0 + 0.3 };
  // nel negozio di Warhammer i dadi sui tavoli da gioco, uno per meta':
  // si sentono dal piu' vicino
  const tavoli = (p?.arredi || []).filter((a) => a.tipo === "campo40k" || a.tipo === "campoFantasy");
  if (tavoli.length) return { voce: "dadi", x: tavoli[0].x, z: tavoli[0].z, punti: tavoli.map(({ x, z }) => ({ x, z })) };
  // nella rotonda le pagine che si sfogliano all'albero dei libri, al centro
  if (p?.cerchio) return { voce: "pagine", x: p.cerchio.x, z: p.cerchio.z };
  return null;
}

// quanto si e' lontani dalla voce: dal suo punto, o dal piu' vicino dei suoi
export function distanzaDalSuono(sorgente, x, z) {
  if (!sorgente) return Infinity;
  return Math.min(...(sorgente.punti || [sorgente]).map((q) => Math.hypot(x - q.x, z - q.z)));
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

function rumoreBianco(ctx, secondi = 2) {
  const n = Math.floor(ctx.sampleRate * secondi);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// il grafo: la voce vicina e il fondo, ognuno col suo volume; `regola(g)` li
// porta piano dove dice `guadagni`. `voce`: «camino» (fruscio basso e
// schiocchi a caso; il fondo un fruscio piu' basso) o «pioggia» (il furin
// vicino, tre parziali di campana ogni tanto; il fondo la pioggia, rumore
// filtrato con le gocce) o «neon» (il ronzio dell'insegna e i suoi sfrigolii
// vicino; il fondo un giradischi) o «dadi» (i tiri ai tavoli da gioco
// vicino; il fondo l'aria e le luci del negozio) o «pagine» (le pagine
// sfogliate all'albero vicino; il fondo il vento sotto la cupola)
export function creaSuoni(ctx, voce = "camino") {
  const uscita = ctx.createGain();
  uscita.gain.value = 1;
  uscita.connect(ctx.destination);
  const vicino = ctx.createGain();
  vicino.gain.value = 0;
  vicino.connect(uscita);
  const fondo = ctx.createGain();
  fondo.gain.value = 0;
  fondo.connect(uscita);

  const ciclo = (buffer, dest, tipo, freq, q = 0.7) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = tipo;
    f.frequency.value = freq;
    f.Q.value = q;
    s.connect(f).connect(dest);
    s.start();
    return s;
  };
  const sorgenti = [];
  let avanti = ctx.currentTime + 0.2;
  let programma;

  if (voce === "pioggia") {
    sorgenti.push(ciclo(rumoreBianco(ctx), fondo, "bandpass", 1800, 0.4), ciclo(rumoreMarrone(ctx), fondo, "lowpass", 300));
    const goccia = schiocco(ctx);
    let gocce = ctx.currentTime;
    // il furin: note della scala pentatonica, alte, con la loro coda lunga
    const NOTE = [1568, 1760, 2093, 2349, 2637];
    const rintocco = (t) => {
      const f0 = NOTE[Math.floor(Math.random() * NOTE.length)];
      for (const [k, g, durata] of [[1, 0.5, 2.6], [2.76, 0.18, 1.4], [5.4, 0.07, 0.7]]) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = f0 * k;
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(g, t + 0.005);
        e.gain.exponentialRampToValueAtTime(0.0001, t + durata);
        o.connect(e).connect(vicino);
        o.start(t);
        o.stop(t + durata + 0.05);
      }
    };
    programma = () => {
      while (gocce < ctx.currentTime + 0.5) {
        gocce += 0.03 + Math.random() * 0.12;
        const s = ctx.createBufferSource();
        s.buffer = goccia;
        s.playbackRate.value = 1.5 + Math.random() * 2;
        const g = ctx.createGain();
        g.gain.value = 0.05 + Math.random() * 0.12;
        s.connect(g).connect(fondo);
        s.start(gocce);
      }
      while (avanti < ctx.currentTime + 0.5) {
        // il vento muove il furin a folate: due o tre tocchi, poi silenzio
        const tocchi = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < tocchi; i++) rintocco(avanti + i * (0.25 + Math.random() * 0.4));
        avanti += 5 + Math.random() * 9;
      }
    };
  } else if (voce === "neon") {
    // il ronzio: la rete a 50 Hz fa vibrare il tubo a 100, con le armoniche,
    // tenuto basso e scuro
    const ronzio = ctx.createGain();
    ronzio.gain.value = 0.35;
    const scuro = ctx.createBiquadFilter();
    scuro.type = "lowpass";
    scuro.frequency.value = 450;
    ronzio.connect(scuro).connect(vicino);
    for (const [f, g] of [[100, 1], [200, 0.45], [300, 0.2], [400, 0.08]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const e = ctx.createGain();
      e.gain.value = g;
      o.connect(e).connect(ronzio);
      o.start();
      sorgenti.push(o);
    }
    const sfrigolio = schiocco(ctx);
    // il giradischi: un fruscio scuro e i graffi del vinile, radi
    const fruscio = ctx.createGain();
    fruscio.gain.value = 0.25;
    fruscio.connect(fondo);
    sorgenti.push(ciclo(rumoreBianco(ctx), fruscio, "bandpass", 2500, 0.3));
    const graffio = schiocco(ctx);
    let graffi = ctx.currentTime;
    programma = () => {
      while (graffi < ctx.currentTime + 0.5) {
        graffi += 0.08 + Math.random() * 0.5;
        const s = ctx.createBufferSource();
        s.buffer = graffio;
        s.playbackRate.value = 3 + Math.random() * 3;
        const g = ctx.createGain();
        g.gain.value = 0.2 + Math.random() * 0.6;
        s.connect(g).connect(fondo);
        s.start(graffi);
      }
      while (avanti < ctx.currentTime + 0.5) {
        // il tubo che sfrigola: il ronzio sale per un attimo, con due o tre
        // scintille, poi ogni 8-20 secondi
        const t = avanti;
        ronzio.gain.setValueAtTime(0.35, t);
        ronzio.gain.linearRampToValueAtTime(0.7, t + 0.04);
        ronzio.gain.linearRampToValueAtTime(0.35, t + 0.4);
        for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) {
          const s = ctx.createBufferSource();
          s.buffer = sfrigolio;
          s.playbackRate.value = 2 + Math.random() * 2;
          const banda = ctx.createBiquadFilter();
          banda.type = "highpass";
          banda.frequency.value = 3000;
          const g = ctx.createGain();
          g.gain.value = 0.15 + Math.random() * 0.2;
          s.connect(banda).connect(g).connect(vicino);
          s.start(t + i * (0.03 + Math.random() * 0.08));
        }
        avanti += 8 + Math.random() * 12;
      }
    };
    avanti = ctx.currentTime + 3 + Math.random() * 5;
  } else if (voce === "pagine") {
    // il vento sotto la cupola: un fruscio basso che sale e scende piano
    const vento = ctx.createGain();
    vento.gain.value = 0.7;
    vento.connect(fondo);
    sorgenti.push(ciclo(rumoreMarrone(ctx), vento, "lowpass", 380), ciclo(rumoreBianco(ctx), vento, "bandpass", 650, 0.6));
    const onda = ctx.createOscillator();
    onda.frequency.value = 0.07;
    const quanto = ctx.createGain();
    quanto.gain.value = 0.35;
    onda.connect(quanto).connect(vento.gain);
    onda.start();
    sorgenti.push(onda);
    // una pagina che si volta: un soffio di carta che sale, poi si posa
    const carta = rumoreBianco(ctx, 1);
    const volta = (t) => {
      const s = ctx.createBufferSource();
      s.buffer = carta;
      const banda = ctx.createBiquadFilter();
      banda.type = "bandpass";
      banda.Q.value = 0.9;
      banda.frequency.setValueAtTime(900, t);
      banda.frequency.exponentialRampToValueAtTime(3200 + Math.random() * 1500, t + 0.12);
      banda.frequency.exponentialRampToValueAtTime(1400, t + 0.3);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.25, t + 0.04);
      e.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      s.connect(banda).connect(e).connect(vicino);
      s.start(t, Math.random() * 0.5, 0.4);
    };
    programma = () => {
      while (avanti < ctx.currentTime + 0.5) {
        // qualcuno sfoglia: da una a tre pagine, poi da quattro a dodici secondi
        const pagine = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < pagine; i++) volta(avanti + i * (0.35 + Math.random() * 0.5));
        avanti += 4 + Math.random() * 8;
      }
    };
    avanti = ctx.currentTime + 1.5 + Math.random() * 3;
  } else if (voce === "dadi") {
    // il fondo del negozio: l'aria e il ronzio delle luci a tubo, bassi
    sorgenti.push(ciclo(rumoreMarrone(ctx), fondo, "lowpass", 260));
    const tubi = ctx.createOscillator();
    tubi.frequency.value = 100;
    const pianoTubi = ctx.createGain();
    pianoTubi.gain.value = 0.08;
    tubi.connect(pianoTubi).connect(fondo);
    tubi.start();
    sorgenti.push(tubi);
    // un dado che batte sul tavolo: uno schiocco corto e un tocco di legno
    const colpo = schiocco(ctx);
    const batte = (t, forza) => {
      const s = ctx.createBufferSource();
      s.buffer = colpo;
      s.playbackRate.value = 2.5 + Math.random() * 2;
      const banda = ctx.createBiquadFilter();
      banda.type = "bandpass";
      banda.frequency.value = 2200 + Math.random() * 2200;
      banda.Q.value = 2;
      const g = ctx.createGain();
      g.gain.value = forza;
      s.connect(banda).connect(g).connect(vicino);
      s.start(t);
      const o = ctx.createOscillator();
      o.frequency.value = 900 + Math.random() * 700;
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(forza * 0.25, t + 0.002);
      e.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o.connect(e).connect(vicino);
      o.start(t);
      o.stop(t + 0.05);
    };
    programma = () => {
      while (avanti < ctx.currentTime + 0.5) {
        // un tiro: da due a sei dadi che rimbalzano, ognuno coi suoi colpi
        // sempre piu' fitti e piu' piano, poi da sei a diciotto secondi
        const dadi = 2 + Math.floor(Math.random() * 5);
        for (let d = 0; d < dadi; d++) {
          let t = avanti + Math.random() * 0.12;
          let passo = 0.11 + Math.random() * 0.06;
          let forza = 0.5 + Math.random() * 0.4;
          for (let k = 0; k < 5; k++) {
            batte(t, forza);
            t += passo;
            passo *= 0.62;
            forza *= 0.55;
          }
        }
        avanti += 6 + Math.random() * 12;
      }
    };
    avanti = ctx.currentTime + 2 + Math.random() * 4;
  } else {
    const marrone = rumoreMarrone(ctx);
    sorgenti.push(ciclo(marrone, vicino, "lowpass", 520), ciclo(marrone, fondo, "lowpass", 160));
    // gli schiocchi: corti, a caso, un po' piu' fitti ogni tanto
    const crepito = schiocco(ctx);
    programma = () => {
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
        s.connect(banda).connect(g).connect(vicino);
        s.start(avanti);
      }
    };
  }
  programma();
  const giro = setInterval(programma, 200);

  return {
    regola({ vicino: vv = 0, fondo: vb = 0 } = {}) {
      const t = ctx.currentTime;
      vicino.gain.setTargetAtTime(vv, t, 0.35);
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
