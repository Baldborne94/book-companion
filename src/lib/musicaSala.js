// LA MUSICA DELLE STANZE (il lettore, sentiti i fondi di prima: «perché i
// suoni della stanza sembrano quelli di una doccia lasciata aperta?… mi
// immaginavo musica giapponese ambientale per i manga, musica austera e cupa
// per Warhammer e così via»). I fondi erano rumore filtrato in loop, e un
// fruscio senza fine è una doccia. Al loro posto una musica per stanza,
// scritta qui a frasi e suonata da strumenti fatti con l'audio del browser
// (niente file: la sala si apre senza rete):
//   - Manga: il koto nella scala in, lo shakuhachi ogni tanto, un velo basso;
//   - Warhammer: un bordone d'organo su re, il coro di voci gravi in
//     frigio, una campana a morto lontana;
//   - Libri: l'arpa del mago in dorico sopra un tappeto d'archi;
//   - fumetteria: accordi di piano elettrico e un basso, lenti, come un
//     disco lo-fi;
//   - rotonda: una celesta che sale in lidio sopra un coro d'aria.
// Fra una frase e l'altra c'è silenzio: una musica che non tace mai torna
// rumore.

// le frasi: la parte che si prova senza browser. `caso` dà numeri fra 0 e 1.
// Ogni evento è { t: secondi dall'inizio della frase, s: strumento, n: nota
// MIDI (o un accordo), d: durata, v: forza }; `lungo` è quando parte la
// frase dopo.
const pesca = (caso, lista) => lista[Math.min(lista.length - 1, Math.floor(caso() * lista.length))];
const fra = (caso, a, b) => a + caso() * (b - a);

// la scala in giapponese (miyako-bushi) su mi: mi fa la si do
const SCALA_IN = [0, 1, 5, 7, 8];
// re frigio, per il coro di Warhammer
const FRIGIO = [0, 1, 3, 5, 7, 8, 10];
const LIDIO = [0, 2, 4, 6, 7, 9, 11];

const gradi = (radice, scala, da, a) => {
  const n = [];
  for (let o = -3; o <= 3; o++) for (const g of scala) {
    const x = radice + 12 * o + g;
    if (x >= da && x <= a) n.push(x);
  }
  return n.sort((x, y) => x - y);
};

function fraseManga(caso) {
  const note = gradi(64, SCALA_IN, 64, 88);
  const eventi = [];
  let i = Math.floor(fra(caso, 2, note.length - 3));
  let t = 0;
  const quante = 3 + Math.floor(caso() * 5);
  for (let k = 0; k < quante; k++) {
    // il koto: passi vicini, e verso la fine scende
    eventi.push({ t, s: "koto", n: note[i], d: k === quante - 1 ? 3.2 : 2.2, v: fra(caso, 0.55, 0.9) * (1 - k * 0.04) });
    // l'abbellimento: una nota sopra, toccata appena prima
    if (caso() < 0.2) eventi.push({ t: t + 0.11, s: "koto", n: note[Math.min(note.length - 1, i + 1)], d: 1.2, v: 0.35 });
    t += pesca(caso, [0.5, 0.7, 0.9, 1.2, 1.6]);
    const passo = pesca(caso, k >= quante - 2 ? [-1, -1, -2, 1] : [-2, -1, 1, 1, 2]);
    i = Math.max(0, Math.min(note.length - 1, i + passo));
  }
  // lo shakuhachi, una volta ogni tanto: una nota lunga che entra dal basso
  if (caso() < 0.45) eventi.push({ t: t + 0.4, s: "shakuhachi", n: pesca(caso, gradi(64, SCALA_IN, 64, 76)), d: fra(caso, 3, 5), v: 0.6 });
  // il velo: mi e si, gravi, che respirano sotto la frase
  const lungo = t + fra(caso, 3.5, 7.5);
  eventi.push({ t: 0, s: "velo", n: [52, 59], d: lungo + 3, v: 0.32 });
  return { eventi, lungo };
}

// gli accordi del coro su re (re3 = 50): minore, sesto e settimo bemolle,
// quarto, e il secondo bemolle del frigio, il più cupo (il settimo è do
// minore: col mi bemolle, tutto nel frigio)
const ACCORDI_WARHAMMER = { i: [0, 3, 7], VI: [-4, 0, 3], VII: [-2, 1, 5], iv: [-7, -4, 0], II: [1, 5, 8] };
const DOPO_WARHAMMER = { i: ["VI", "II", "iv", "VII"], VI: ["VII", "i", "II"], VII: ["i", "VI"], iv: ["i", "II"], II: ["i"] };
function fraseWarhammer(caso, stato) {
  const nome = stato.accordo ? pesca(caso, DOPO_WARHAMMER[stato.accordo]) : "i";
  stato.accordo = nome;
  const accordo = ACCORDI_WARHAMMER[nome].map((x) => 50 + x);
  const d = fra(caso, 7, 10);
  const eventi = [
    { t: 0, s: "coro", n: [accordo[0] - 12, ...accordo], d, v: 0.55 },
    // il bordone non si muove: re e la, gravi, sotto ogni accordo (piu' giu'
    // l'altoparlante di un tablet non arriva, e resterebbe solo il ronzio)
    { t: 0, s: "organo", n: [38, 45], d: d + 3, v: 0.5 },
  ];
  if (caso() < 0.3) eventi.push({ t: fra(caso, 0, 2), s: "campana", n: pesca(caso, [38, 45]), d: 9, v: 0.7 });
  // una voce sola, a volte, canta sopra l'accordo: note lente del frigio
  if (caso() < 0.35) {
    const canto = gradi(50, FRIGIO, 57, 69);
    let t = fra(caso, 1, 2.5);
    let i = Math.floor(caso() * canto.length);
    for (let k = 0, quante = 2 + Math.floor(caso() * 3); k < quante && t < d - 1.5; k++) {
      eventi.push({ t, s: "voce", n: canto[i], d: fra(caso, 1.8, 2.6), v: 0.45 });
      t += fra(caso, 1.8, 2.6);
      i = Math.max(0, Math.min(canto.length - 1, i + pesca(caso, [-1, -1, 1, -2])));
    }
  }
  return { eventi, lungo: d - 1.5 };
}

// gli accordi dell'arpa su re (re4 = 62): re minore, do, fa, sol (il sol
// maggiore del dorico), la minore
const ACCORDI_LIBRI = { Dm: [0, 3, 7], C: [-2, 2, 5], F: [3, 7, 10], G: [5, 9, 12], Am: [7, 10, 14] };
const DOPO_LIBRI = { Dm: ["C", "G", "F", "Am"], C: ["Dm", "F"], F: ["C", "G"], G: ["Dm", "C"], Am: ["Dm", "G"] };
function fraseLibri(caso, stato) {
  const nome = stato.accordo ? pesca(caso, DOPO_LIBRI[stato.accordo]) : "Dm";
  stato.accordo = nome;
  const [r, terza, quinta] = ACCORDI_LIBRI[nome].map((x) => 62 + x);
  // l'arpeggio: dal grave all'acuto e un po' indietro
  const giro = [r - 12, quinta - 12, r, terza, quinta, r + 12, quinta, terza];
  const passo = fra(caso, 0.55, 0.7);
  const eventi = giro.map((n, k) => ({ t: k * passo + (k % 2 ? 0.04 : 0), s: "arpa", n, d: 2.6, v: k === 0 ? 0.8 : fra(caso, 0.45, 0.7) }));
  const lungo = giro.length * passo + (caso() < 0.25 ? fra(caso, 1.5, 3) : 0);
  eventi.push({ t: 0, s: "archi", n: [r - 24, quinta - 24, terza - 12], d: lungo + 2.5, v: 0.3 });
  // il flauto, a volte, tiene una nota dell'accordo sopra l'arpa
  if (caso() < 0.3) eventi.push({ t: passo * 2, s: "flauto", n: pesca(caso, [r + 12, terza + 12, quinta]), d: passo * 4, v: 0.4 });
  return { eventi, lungo };
}

// il giro lo-fi della fumetteria: re minore nona, sol tredicesima, do
// settima maggiore nona, la minore nona (le note sopra, il basso a parte)
const GIRO_FUMETTI = [
  { basso: 38, accordo: [53, 57, 60, 64] },
  { basso: 43, accordo: [53, 59, 64] },
  { basso: 36, accordo: [52, 55, 59, 62] },
  { basso: 45, accordo: [55, 59, 60, 64] },
];
const PENTA_DO = [0, 2, 4, 7, 9];
function fraseFumetti(caso, stato) {
  const k = ((stato.giro ?? -1) + 1) % GIRO_FUMETTI.length;
  stato.giro = k;
  const { basso, accordo } = GIRO_FUMETTI[k];
  const battuta = 4.2;
  const eventi = [
    { t: 0, s: "rhodes", n: accordo, d: 3.6, v: 0.6 },
    { t: 0, s: "basso", n: basso, d: 1.9, v: 0.7 },
    { t: battuta / 2, s: "basso", n: basso + pesca(caso, [0, 7, 12]), d: 1.6, v: 0.5 },
  ];
  if (caso() < 0.6) eventi.push({ t: battuta * 0.62, s: "rhodes", n: accordo.slice(1), d: 1.4, v: 0.35 });
  // due o tre note sopra, ogni tanto, come chi improvvisa piano
  if (caso() < 0.35) {
    const note = gradi(60, PENTA_DO, 67, 81);
    let t = fra(caso, 0.6, 1.4);
    for (let j = 0, quante = 2 + Math.floor(caso() * 2); j < quante; j++) {
      eventi.push({ t, s: "rhodes", n: [pesca(caso, note)], d: 1.2, v: 0.4 });
      t += pesca(caso, [0.35, 0.7, 1.05]);
    }
  }
  return { eventi, lungo: battuta };
}

function fraseRotonda(caso, stato) {
  // fa lidio (fa4 = 65): la celesta sale a scatti, poi tace; sotto il coro
  // d'aria alterna fa e sol sopra fa, il suono del lidio
  const note = gradi(65, LIDIO, 77, 96);
  const eventi = [];
  let i = Math.floor(caso() * 5);
  let t = fra(caso, 0.3, 1.2);
  for (let k = 0, quante = 5 + Math.floor(caso() * 5); k < quante && i < note.length; k++) {
    eventi.push({ t, s: "celesta", n: note[i], d: 2.2, v: fra(caso, 0.4, 0.75) });
    t += pesca(caso, [0.22, 0.28, 0.35, 0.5]);
    i += pesca(caso, [1, 1, 2, -1]);
    i = Math.max(0, i);
  }
  stato.sopra = !stato.sopra;
  const lungo = t + fra(caso, 2.5, 5);
  eventi.push({ t: 0, s: "aria", n: stato.sopra ? [53, 67, 71, 74] : [53, 65, 69, 72], d: lungo + 3, v: 0.35 });
  return { eventi, lungo };
}

// la musica di ogni stanza, per la sua voce (`sorgenteDelSuono`)
const COMPOSITORI = { pioggia: fraseManga, dadi: fraseWarhammer, camino: fraseLibri, neon: fraseFumetti, pagine: fraseRotonda };
const STANZE_CON_MUSICA = Object.keys(COMPOSITORI);
export function fraseDi(voce, caso = Math.random, stato = {}) {
  return (COMPOSITORI[voce] || fraseLibri)(caso, stato);
}

// ---- gli strumenti, nel browser --------------------------------------------
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

// quanto rimbomba ogni stanza: la volta di Warhammer e la cupola della
// rotonda piu' di tutte, la fumetteria quasi niente
const ECO = { dadi: [5, 0.55], pagine: [4.5, 0.5], camino: [2.6, 0.35], pioggia: [3.2, 0.45], neon: [1.2, 0.18] };

// la coda di una sala: una risposta all'impulso che si spegne piano (rumore
// che decade, la sola via per un riverbero senza file: e' la coda delle
// note, non un suono che si sente da solo)
function coda(ctx, secondi) {
  const n = Math.floor(ctx.sampleRate * secondi);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  return b;
}

// una corda pizzicata (Karplus-Strong): l'arpa e il koto. `chiaro` decide
// quanto e' brillante l'attacco
function corda(ctx, f, secondi, chiaro) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * secondi);
  const b = ctx.createBuffer(1, n, sr);
  const d = b.getChannelData(0);
  const p = Math.max(2, Math.round(sr / f));
  let prec = 0;
  for (let i = 0; i < p; i++) {
    prec = prec + chiaro * (Math.random() * 2 - 1 - prec);
    d[i] = prec;
  }
  for (let i = p; i < n; i++) d[i] = 0.4985 * (d[i - p] + d[i - p + 1]);
  return b;
}

export function creaMusica(ctx, voce, dest) {
  const uscita = ctx.createDynamicsCompressor();
  uscita.threshold.value = -18;
  uscita.ratio.value = 3;
  uscita.connect(dest);
  const [secondi, bagnato] = ECO[voce] || ECO.camino;
  const eco = ctx.createConvolver();
  eco.buffer = coda(ctx, secondi);
  const mandata = ctx.createGain();
  mandata.gain.value = bagnato;
  mandata.connect(eco).connect(uscita);
  const secco = ctx.createGain();
  secco.gain.value = 1 - bagnato * 0.5;
  secco.connect(uscita);
  const verso = (nodo) => {
    nodo.connect(secco);
    nodo.connect(mandata);
    return nodo;
  };

  const corde = new Map();
  const cordaDi = (n, secondi, chiaro) => {
    const k = `${n}|${secondi}|${chiaro}`;
    if (!corde.has(k)) corde.set(k, corda(ctx, hz(n), secondi, chiaro));
    return corde.get(k);
  };
  // l'inviluppo: sale in `su`, tiene, scende in `giu` fino al silenzio
  const busta = (t, d, v, su, giu) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + su);
    g.gain.setValueAtTime(v, t + Math.max(su, d - giu));
    g.gain.linearRampToValueAtTime(0, t + d);
    return g;
  };
  const oscillatore = (tipo, f, t, fine, staccato = 0) => {
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.value = f;
    o.detune.value = staccato;
    o.start(t);
    o.stop(fine + 0.05);
    return o;
  };
  const passaBasso = (f, q = 0.7) => {
    const x = ctx.createBiquadFilter();
    x.type = "lowpass";
    x.frequency.value = f;
    x.Q.value = q;
    return x;
  };

  const suona = {
    koto(e, t) {
      const s = ctx.createBufferSource();
      s.buffer = cordaDi(e.n, 3.5, 0.55);
      const g = ctx.createGain();
      g.gain.value = e.v * 0.55;
      s.connect(passaBasso(3800)).connect(g).connect(verso(ctx.createGain()));
      s.start(t);
    },
    arpa(e, t) {
      const s = ctx.createBufferSource();
      s.buffer = cordaDi(e.n, 3, 0.35);
      const g = ctx.createGain();
      g.gain.value = e.v * 0.5;
      s.connect(passaBasso(2600)).connect(g).connect(verso(ctx.createGain()));
      s.start(t);
    },
    shakuhachi(e, t) {
      // un soffio dolce: sinusoide e un filo di triangolo, la nota che entra
      // un semitono sotto e sale (il meri), e il vibrato che arriva tardi
      const f = hz(e.n);
      const g = busta(t, e.d, e.v * 0.22, 0.6, 1.2);
      const vib = oscillatore("sine", 5, t, t + e.d);
      const quanto = ctx.createGain();
      quanto.gain.setValueAtTime(0, t);
      quanto.gain.linearRampToValueAtTime(f * 0.012, t + e.d * 0.6);
      vib.connect(quanto);
      for (const [tipo, peso] of [["sine", 1], ["triangle", 0.25]]) {
        const o = oscillatore(tipo, f, t, t + e.d);
        o.frequency.setValueAtTime(f * 0.94, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.5);
        quanto.connect(o.frequency);
        const p = ctx.createGain();
        p.gain.value = peso;
        o.connect(p).connect(g);
      }
      g.connect(verso(ctx.createGain()));
    },
    flauto(e, t) {
      const f = hz(e.n);
      const g = busta(t, e.d, e.v * 0.16, 0.25, 0.8);
      const o = oscillatore("sine", f, t, t + e.d);
      const vib = oscillatore("sine", 4.6, t, t + e.d);
      const quanto = ctx.createGain();
      quanto.gain.value = f * 0.006;
      vib.connect(quanto).connect(o.frequency);
      o.connect(g).connect(verso(ctx.createGain()));
    },
    // i tappeti: velo (manga), archi (libri), aria (rotonda). Oscillatori
    // un poco scordati fra loro, dietro un passa-basso, che entrano e
    // escono piano
    velo(e, t) {
      tappeto(e, t, "triangle", 900, 2.5, 2.5, 0.045);
    },
    archi(e, t) {
      tappeto(e, t, "sawtooth", 750, 1.8, 2.2, 0.05);
    },
    aria(e, t) {
      tappeto(e, t, "sine", 2400, 2.5, 3, 0.09);
    },
    organo(e, t) {
      tappeto(e, t, "sawtooth", 520, 3, 3, 0.09);
    },
    coro(e, t) {
      // voci gravi: denti di sega attraverso le formanti di una «o» scura
      const g = busta(t, e.d, e.v * 0.065, 2, 2.6);
      const formanti = [[420, 1], [780, 0.6], [2600, 0.12]].map(([f, peso]) => {
        const x = ctx.createBiquadFilter();
        x.type = "bandpass";
        x.frequency.value = f;
        x.Q.value = 5;
        const p = ctx.createGain();
        p.gain.value = peso * 3;
        x.connect(p).connect(g);
        return x;
      });
      for (const n of e.n)
        for (const scarto of [-4, 4]) {
          const o = oscillatore("sawtooth", hz(n), t, t + e.d, scarto);
          for (const x of formanti) o.connect(x);
        }
      g.connect(verso(ctx.createGain()));
    },
    voce(e, t) {
      suona.coro({ ...e, n: [e.n], v: e.v * 1.6 }, t);
    },
    campana(e, t) {
      // una campana grande e lontana: parziali che non sono armoniche, ognuna
      // col suo spegnersi (le basse piu' lunghe)
      const f = hz(e.n);
      for (const [r, peso, durata] of [[0.5, 0.5, 1], [1, 1, 0.8], [1.19, 0.5, 0.55], [1.5, 0.35, 0.45], [2, 0.3, 0.35], [2.51, 0.2, 0.25], [3.01, 0.12, 0.18]]) {
        const o = oscillatore("sine", f * r, t, t + e.d * durata);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(e.v * 0.12 * peso, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + e.d * durata);
        o.connect(g).connect(verso(ctx.createGain()));
      }
    },
    rhodes(e, t) {
      // il piano elettrico: modulazione di frequenza che si spegne presto (il
      // colpo sulla lamella) sopra una sinusoide che resta; le note
      // dell'accordo un poco sfalsate, come una mano
      e.n.forEach((n, k) => {
        const tk = t + k * 0.022;
        const f = hz(n);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, tk);
        g.gain.linearRampToValueAtTime(e.v * 0.06, tk + 0.008);
        g.gain.exponentialRampToValueAtTime(e.v * 0.03, tk + 1);
        g.gain.linearRampToValueAtTime(0, tk + e.d);
        const o = oscillatore("sine", f, tk, tk + e.d);
        const mod = oscillatore("sine", f, tk, tk + e.d);
        const indice = ctx.createGain();
        indice.gain.setValueAtTime(f * 1.6, tk);
        indice.gain.exponentialRampToValueAtTime(f * 0.15, tk + 0.9);
        mod.connect(indice).connect(o.frequency);
        o.connect(g).connect(lofi);
      });
    },
    basso(e, t) {
      const g = busta(t, e.d, e.v * 0.17, 0.02, 0.6);
      oscillatore("sine", hz(e.n), t, t + e.d).connect(g).connect(lofi);
    },
    celesta(e, t) {
      const f = hz(e.n);
      for (const [r, peso, durata] of [[1, 1, 1], [3, 0.25, 0.35], [6.1, 0.08, 0.12]]) {
        const o = oscillatore("sine", f * r, t, t + e.d * durata);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(e.v * 0.1 * peso, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + e.d * durata);
        o.connect(g).connect(verso(ctx.createGain()));
      }
    },
  };
  function tappeto(e, t, tipo, taglio, su, giu, forza) {
    const g = busta(t, e.d, e.v * forza, su, giu);
    const filtro = passaBasso(taglio);
    filtro.connect(g);
    // scordati di poco: di piu', i due battono e il tappeto pulsa
    for (const n of e.n) for (const scarto of [-1, 1]) oscillatore(tipo, hz(n), t, t + e.d, scarto).connect(filtro);
    g.connect(verso(ctx.createGain()));
  }
  // la fumetteria passa da un disco: niente acuti
  const lofi = passaBasso(3200);
  verso(lofi);

  const stato = {};
  let avanti = ctx.currentTime + 0.5;
  const programma = () => {
    while (avanti < ctx.currentTime + 1.5) {
      const { eventi, lungo } = fraseDi(voce, Math.random, stato);
      for (const e of eventi) {
        try {
          suona[e.s]?.(e, avanti + e.t);
        } catch {
          /* una nota che non parte e' una nota in meno */
        }
      }
      avanti += lungo;
    }
  };
  programma();
  const giro = setInterval(programma, 300);
  return {
    ferma() {
      clearInterval(giro);
      try {
        uscita.disconnect();
      } catch {
        /* gia' staccata */
      }
    },
  };
}
