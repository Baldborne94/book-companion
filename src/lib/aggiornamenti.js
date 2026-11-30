// IL CONTROLLO AGGIORNAMENTI COL DITO.
//
// La versione in fondo alla Libreria dice quale build gira, ma non c'era
// modo di CHIEDERE «sono all'ultima?»: il service worker sta in modalità
// prompt, la ronda passa ogni mezz'ora, e il lettore restava col dubbio
// («siamo sicuri che gli ultimi aggiornamenti siano stati portati sul
// main? perché non vedo aggiornamenti sul tablet»). Il tasto risponde
// subito, e con una parola chiara per ogni esito.
//
// La trappola sta nei tempi: `update()` risolve quando il CONTROLLO è
// avviato, non quando è finito — il worker nuovo può comparire un attimo
// dopo. Fidarsi del silenzio al primo giro direbbe «sei all'ultima»
// proprio mentre la versione nuova sta scaricando. Per questo il primo
// tratto di attesa non conclude niente.
// LA RONDA DELLA MEZZ'ORA cerca e basta. `update()` senza rete non lancia:
// torna una promessa che si rompe, e un `try` attorno non la prende — finiva
// nel registro dei guasti come «Failed to update a ServiceWorker» (il
// rapporto del tablet, due volte). Senza rete non c'e' niente da dire.
export function cercaInSilenzio(reg) {
  return Promise.resolve()
    .then(() => reg?.update?.())
    .then(() => true, () => false);
}

// QUANDO SI AGGIORNA DA SOLA: in secondo piano, con la versione nuova pronta,
// mai a libro aperto e mai sotto un lavoro lungo (segnalato dal lettore:
// «ogni tot lo scaricamento del Lexicanum si ferma» — ogni passaggio in
// secondo piano fuori dal libro ricaricava la pagina, e il giro restava a
// meta').
export function siAggiornaNascosta({ nascosta, pronta, leggendo, lavoroLungo }) {
  return nascosta && pronta && !leggendo && !lavoroLungo;
}

// ALL'APERTURA, UNA VERSIONE GIA' PRONTA DA PRIMA SI METTE SUBITO (segnalato
// dal lettore: «anche se ricarico la pagina mi rimane l'aggiorna»). Il
// browser non attiva un service worker in attesa finche' la pagina che lo
// aspetta e' aperta, e una ricarica e' sempre una pagina aperta: il banner
// tornava a ogni ricarica. Appena aperta non si legge niente, ma un file
// arrivato da «Apri con» si perderebbe nella ricarica, e un lavoro lungo
// (ripreso da solo) si fermerebbe.
// LA VERSIONE NUOVA SI METTE ALLA RICARICA, NON A PAGINA APERTA: dopo
// SKIP_WAITING Chrome tiene il worker nuovo in attesa finche' il vecchio ha
// da fare con la pagina, e il cambio di controllo che la libreria aspettava
// per ricaricare non arrivava (provato su Chromium senza strumenti
// attaccati: una volta su quattro restava in attesa anche dopo la ricarica,
// perche' la pagina nuova parte prima che la vecchia lasci il worker). Si
// ricarica dopo un'attesa che cresce a ogni tentativo, al piu'
// `TENTATIVI_SW` di fila; poi resta il banner, mai una ricarica in tondo.
export const TENTATIVI_SW = 3;
export const ATTESE_SW = [600, 2000, 5000];
export const attesaPrimaDiRicaricare = (n) => ATTESE_SW[Math.min(Math.max(n, 1), ATTESE_SW.length) - 1];
export function siAggiornaAllAvvio({ daPrima, leggendo, lavoroLungo, lancio, tentativi = 0 }) {
  return daPrima && !leggendo && !lavoroLungo && !lancio && tentativi < TENTATIVI_SW;
}

export async function cercaNuovaVersione(reg, { attesa = 8000, passo = 250, dormi } = {}) {
  if (!reg || typeof reg.update !== "function") return "niente-sw";
  // già in attesa da un giro precedente (la ronda, un altro tab): c'è
  if (reg.waiting) return "nuova";
  try {
    await reg.update();
  } catch {
    // di norma è la rete che manca: non «sei all'ultima», «non so dirtelo»
    return "errore";
  }
  const aspetta = dormi || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let speso = 0;
  while (speso < attesa) {
    if (reg.waiting) return "nuova";
    if (!reg.installing && speso >= passo * 2) return "ultima";
    await aspetta(passo);
    speso += passo;
  }
  // il tempo è scaduto con un worker ancora in installazione: sta
  // arrivando, e dirlo è più onesto che dire «ultima»
  return reg.installing ? "nuova" : "ultima";
}

// le parole per ogni esito, qui e non nel componente: un esito senza la
// sua frase è un tasto che tace, e un test lo pretende
export const ESITI_CONTROLLO = {
  cerco: "Guardo se c'è una versione nuova…",
  nuova: "Trovata una versione nuova: la installo…",
  ultima: "Sei già all'ultima versione ✓",
  errore: "Non riesco a controllare: la rete non risponde",
  "niente-sw": "Qui gli aggiornamenti non passano dal service worker: ricarica la pagina",
};
