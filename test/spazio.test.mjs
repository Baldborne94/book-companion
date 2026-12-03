// QUANDO UN NUMERO MERITA DI ESSERE DETTO.
//
// La Libreria mostrava sempre il tetto locale del browser, e il lettore ha
// chiesto: «cosa sarebbero sti 500 GB?». La domanda e' il difetto: un
// numero che non chiede niente si impara a ignorare, e allora non lo si
// legge nemmeno il giorno che conta.
//
// Qui si prova la decisione, non la scrittura: quando quel tetto stringe
// davvero, e cosa c'e' nel secchio sul NAS.
import {
  stretto,
  spartisciQui,
  cosaCeLassu,
  QUOTA_PARTE,
  QUOTA_RESTO,
} from "../src/lib/spazio.js";

const G = 1e9;
const M = 1e6;

export default async function (t) {
  // ---- il tetto locale tace quasi sempre, ed e' giusto cosi' -------------
  {
    // il caso del lettore: 152 MB su mezzo tera, cioe' lo 0,03%. Un numero
    // che non dice niente a nessuno
    t.c("152 MB su 500 GB non sono una notizia", !stretto({ usage: 152 * M, quota: 499.6 * G }));
    t.c("neanche 20 GB su 500", !stretto({ usage: 20 * G, quota: 500 * G }));
  }
  {
    // LA PRIMA SOGLIA: la biblioteca e' grossa per questo dispositivo
    t.c("a meta' del tetto si comincia a dirlo", stretto({ usage: 5 * G, quota: 10 * G }));
    t.c("appena sotto la meta' si tace ancora", !stretto({ usage: 4.9 * G, quota: 10 * G }));
    t.eq("e la meta' e' proprio la soglia dichiarata", QUOTA_PARTE, 0.5);
  }
  {
    // LA SECONDA SOGLIA, e non e' un doppione: prende il caso «il tablet e'
    // pieno, la biblioteca non c'entra». Una soglia in percentuale non lo
    // vedrebbe MAI su un dispositivo con un tetto grande — 1 GB rimasto su
    // 500 e' lo 0,2% usato, cioe' silenzio, mentre e' esattamente il momento
    // in cui bisogna parlare.
    t.c("con poco spazio rimasto si parla, anche se la biblioteca e' minuscola", stretto({ usage: 1 * M, quota: 1.5 * G }));
    t.c("mentre col doppio di margine si tace", !stretto({ usage: 1 * M, quota: 400 * G }));
    t.eq("il margine sotto il quale si parla", QUOTA_RESTO, 2e9);
  }
  {
    // NON SAPERE NON E' UN ALLARME. E' la stessa regola dell'avviso sulla
    // persistenza: allarmare senza sapere e' peggio del silenzio, perche'
    // non lasci al lettore niente da fare.
    t.c("senza stima non si dice niente", !stretto(null));
    t.c("ne' con un oggetto vuoto", !stretto({}));
    t.c("un tetto a zero e' un browser che non risponde, non un tetto pieno", !stretto({ usage: 5 * M, quota: 0 }));
    t.c("e un tetto che non e' un numero non si interpreta", !stretto({ usage: 5 * M, quota: "tanto" }));
    t.c("ne' un uso mancante", !stretto({ quota: 10 * G }));
  }
  {
    // il caso limite vero: usato piu' del tetto. Succede, perche' la stima
    // e' una stima
    t.c("oltre il tetto si parla di sicuro", stretto({ usage: 12 * G, quota: 10 * G }));
  }

  // ── E QUEL CHE STA SU QUESTO DISPOSITIVO ──────────────────────────────
  //
  // Segnalato con la fotografia della riga in fondo alla Libreria: «queste
  // diciture mi confondono sempre». Sullo schermo c'erano «286 libri
  // custoditi · 978 MB» e, due righe sotto, «274 libri · 940 MB» — quattro
  // numeri vicini che sembrano parlare della stessa cosa. Il 978 non è il
  // peso dei libri: è la stima del browser su TUTTO quel che l'app tiene
  // qui, dizionario offline e cache comprese.
  //
  // QUI SI DICE SOLO QUEL CHE SI È MISURATO, e questa regola è stata
  // decisa al banco contro l'idea di partenza. Il primo giro teneva la
  // stima come totale, con «altro» a nominare quel che avanzava: misurato
  // sull'app intera, togliendo una melodia da 5 MB «altro» CRESCEVA — da 4
  // a 9 — perché i Blob li pesiamo subito e la stima resta indietro. Un
  // numero che si muove al contrario del gesto appena fatto è la confusione
  // da curare, non un di più. Per questo `spartisciQui` prende solo le
  // misure e non l'`estimate`.
  {
    const qui = (libri, cop) => ({
      libri: { quanti: 3, byte: libri },
      copertine: { quanti: 3, byte: cop },
    });
    const p = spartisciQui(qui(900 * M, 2 * M));
    // LE COPERTINE VANNO COI LIBRI: sono il libro, non una terza
    // specie — e contarle a parte vorrebbe dire una voce che nessuno ha
    // chiesto e due righe che non si assomigliano più
    t.eq("le copertine pesano coi libri", p.libri, 902 * M);
    // e la stima del browser non entra: la riga non ha un totale, perché
    // l'unico totale che potremmo dire sarebbe quello che ha confuso
    t.c("non c'è nessun totale da mostrare", p.totale === undefined && p.altro === undefined);
  }
  {
    // niente da misurare non si inventa, come per il secchio
    t.eq("senza misure non c'è riga", spartisciQui(null), null);
    // e uno store che non abbiamo potuto pesare vale zero e non NaN: un NaN
    // dentro `fmtBytes` scriverebbe una misura che non vuol dire niente
    const zoppo = spartisciQui({ libri: null, copertine: { byte: 4 * M } });
    t.eq("uno store non pesato vale zero, e gli altri si contano lo stesso", zoppo.libri, 4 * M);
  }
  // ---- SUL NAS UN PIANO NON C'E' --------------------------------------
  // «341 MB lassù di 1.0 GB del piano gratuito» sul Supabase del NAS: al
  // posto della barra, sempre piena e senza voci, si dice cosa c'e'
  // (la foto del lettore: 341 MB lassu', zero libri, le sole copertine)
  t.eq("sul NAS del lettore: le sole copertine", cosaCeLassu({ libri: { quanti: 0, byte: 0 }, copertine: { quanti: 1692, byte: 341e6 }, totale: 341e6 }), "le copertine");
  t.eq("…e coi libri del secchio", cosaCeLassu({ libri: { quanti: 3, byte: 1 }, copertine: { quanti: 3, byte: 1 } }), "3 libri e le copertine");
  t.eq("…un libro solo", cosaCeLassu({ libri: { quanti: 1, byte: 1 }, copertine: { byte: 0 } }), "un libro");
  t.eq("…niente lassu', niente frase", cosaCeLassu({ libri: { quanti: 0 }, copertine: { byte: 0 } }), null);
  t.eq("…ne' senza conto", cosaCeLassu(null), null);
}
