// IL CONTROLLO AGGIORNAMENTI COL DITO.
//
// La parte che si sbaglia sono i TEMPI: `update()` risolve a controllo
// avviato, non finito, e il worker nuovo può comparire un attimo dopo.
// Fidarsi del silenzio al primo giro direbbe «sei all'ultima» proprio
// mentre la versione nuova sta scaricando.
import { cercaNuovaVersione, cercaInSilenzio, ESITI_CONTROLLO, siAggiornaNascosta, siAggiornaAllAvvio, attesaPrimaDiRicaricare, TENTATIVI_SW } from "../src/lib/aggiornamenti.js";

// una registrazione finta: `copione` è la sequenza degli stati che il
// browser attraverserebbe, un passo per ogni giro d'attesa
function regFinta(copione, { updateEsplode } = {}) {
  let i = 0;
  const reg = {
    installing: null,
    waiting: null,
    update: async () => {
      if (updateEsplode) throw new Error("niente rete");
      applica();
    },
  };
  const applica = () => {
    const s = copione[Math.min(i, copione.length - 1)] || {};
    reg.installing = s.installing || null;
    reg.waiting = s.waiting || null;
  };
  const dormi = async () => {
    i += 1;
    applica();
  };
  applica();
  return { reg, dormi };
}

const W = { chi: "worker" };

export default async function (t) {
  // LA RONDA SENZA RETE: `update()` torna una promessa rotta, e prima finiva
  // fra i guasti come promessa non presa (il rapporto del tablet)
  t.eq("senza rete la ronda tace", await cercaInSilenzio({ update: () => Promise.reject(new TypeError("Failed to update a ServiceWorker")) }), false);
  t.eq("e anche se update lancia subito", await cercaInSilenzio({ update: () => { throw new Error("no"); } }), false);
  t.eq("con la rete ha cercato", await cercaInSilenzio({ update: async () => {} }), true);
  t.eq("senza registrazione non esplode", await cercaInSilenzio(null), true);
  // ---- gli esiti hanno tutti la loro frase ------------------------------
  for (const esito of ["cerco", "nuova", "ultima", "errore", "niente-sw"]) {
    t.c(`l'esito «${esito}» sa parlare`, typeof ESITI_CONTROLLO[esito] === "string" && ESITI_CONTROLLO[esito].length > 4);
  }

  // ---- i casi semplici ---------------------------------------------------
  t.eq("senza registrazione si dice che il worker non c'è", await cercaNuovaVersione(null), "niente-sw");
  t.eq("e anche con un oggetto che non sa aggiornarsi", await cercaNuovaVersione({}), "niente-sw");

  let f = regFinta([{}], { updateEsplode: true });
  t.eq("update che esplode = errore, non «ultima»", await cercaNuovaVersione(f.reg, { dormi: f.dormi }), "errore");

  // un worker già in attesa (la ronda l'ha trovato prima): non si
  // ricontrolla nemmeno
  f = regFinta([{ waiting: W }]);
  t.eq("un worker già in attesa è «nuova»", await cercaNuovaVersione(f.reg, { dormi: f.dormi }), "nuova");

  // ---- i tempi, che sono la parte vera ----------------------------------
  // nessuna novità: silenzio stabile → «ultima»
  f = regFinta([{}, {}, {}, {}]);
  t.eq("silenzio stabile = «ultima»", await cercaNuovaVersione(f.reg, { dormi: f.dormi, attesa: 2000, passo: 250 }), "ultima");

  // IL WORKER NUOVO COMPARE UN ATTIMO DOPO: al primo giro non c'è niente,
  // al secondo sta installando, poi va in attesa. Il silenzio del primo
  // giro NON deve chiudere il controllo.
  f = regFinta([{}, { installing: W }, { installing: W }, { waiting: W }]);
  t.eq(
    "il worker che compare in ritardo si vede lo stesso",
    await cercaNuovaVersione(f.reg, { dormi: f.dormi, attesa: 2000, passo: 250 }),
    "nuova"
  );

  // installazione che non finisce entro l'attesa: sta arrivando, e dirlo
  // è più onesto di «ultima»
  f = regFinta([{ installing: W }]);
  t.eq(
    "installazione lenta = comunque «nuova»",
    await cercaNuovaVersione(f.reg, { dormi: f.dormi, attesa: 1000, passo: 250 }),
    "nuova"
  );

  // e il giro intero: installa e poi resta in attesa → «nuova»
  f = regFinta([{ installing: W }, { installing: W }, { waiting: W }]);
  t.eq(
    "installa e va in attesa = «nuova»",
    await cercaNuovaVersione(f.reg, { dormi: f.dormi, attesa: 2000, passo: 250 }),
    "nuova"
  );

  // l'aggiornamento da solo: in secondo piano, mai a libro aperto, mai
  // mentre scende un wiki o gira un altro lavoro lungo
  const base = { nascosta: true, pronta: true, leggendo: false, lavoroLungo: false };
  t.eq("nascosta e pronta: si aggiorna", siAggiornaNascosta(base), true);
  t.eq("davanti no", siAggiornaNascosta({ ...base, nascosta: false }), false);
  t.eq("senza versione nuova no", siAggiornaNascosta({ ...base, pronta: false }), false);
  t.eq("a libro aperto no", siAggiornaNascosta({ ...base, leggendo: true }), false);
  t.eq("sotto un lavoro lungo no", siAggiornaNascosta({ ...base, lavoroLungo: true }), false);

  // all'apertura, una versione gia' in attesa da prima si mette subito: la
  // ricarica non la mette mai (il banner tornava a ogni ricarica)
  const avvio = { daPrima: true, leggendo: false, lavoroLungo: false, lancio: false };
  t.eq("in attesa da prima: si mette subito", siAggiornaAllAvvio(avvio), true);
  t.eq("arrivata dopo l'apertura: il banner", siAggiornaAllAvvio({ ...avvio, daPrima: false }), false);
  t.eq("a libro aperto no", siAggiornaAllAvvio({ ...avvio, leggendo: true }), false);
  t.eq("sotto un lavoro lungo no", siAggiornaAllAvvio({ ...avvio, lavoroLungo: true }), false);
  t.eq("con un file arrivato da «Apri con» no", siAggiornaAllAvvio({ ...avvio, lancio: true }), false);
  t.eq("ancora in attesa dopo un tentativo: si riprova", siAggiornaAllAvvio({ ...avvio, tentativi: 1 }), true);
  t.eq("dopo i tentativi: il banner, mai una ricarica in tondo", siAggiornaAllAvvio({ ...avvio, tentativi: TENTATIVI_SW }), false);
  t.c("e ogni tentativo aspetta di piu' prima di ricaricare", [1, 2, 3].map(attesaPrimaDiRicaricare).every((x, i, a) => !i || x > a[i - 1]), [1, 2, 3].map(attesaPrimaDiRicaricare).join());
}
