// QUANTO SPAZIO C'E'.
//
// Gli spazi sono due e non hanno lo stesso peso nella vita di chi legge.
//
// (1) Quello LOCALE, che il browser stima con `navigator.storage.estimate`.
// La Libreria lo mostrava sempre e per intero — «152 MB usati di 499,6 GB» —
// e il lettore ha chiesto: «cosa sarebbero sti 500 GB?». Domanda giusta, e
// la risposta e' che quel numero non e' quasi mai un'informazione:
//   · non e' lo spazio del dispositivo, e' un tetto che il browser calcola
//     su quanto disco LIBERO c'e' adesso;
//   · non e' una promessa: si restringe da solo mentre riempi il tablet di
//     foto, e domani puo' dire tutt'altro senza che tu abbia fatto niente;
//   · non protegge da niente: a persistenza negata il browser puo' sfrattare
//     tutto restando larghissimo sotto la quota — ed e' proprio l'avviso che
//     sta due righe sopra, che cosi' si contraddiceva da solo.
// A 152 MB su 500 GB e' lo 0,03%: una percentuale che non dice niente a
// nessuno. Vale la regola che l'app applica gia' al promemoria
// dell'archivio: **sotto soglia si tace del tutto**, perche' un numero che
// non chiede niente si impara a ignorare, e allora non lo si legge piu'
// nemmeno il giorno che conta.
//
// (2) Quello nel CLOUD, che sta sul NAS di casa: li' un piano da riempire
// non c'e', e si dice a parole cosa c'e' (`cosaCeLassu`). La barra «di 1 GB
// del piano gratuito» era di Supabase su Vercel, tolto con Vercel.
//
// Qui stanno le decisioni, senza JSX, perche' un test le possa chiamare.

// LE DUE SOGLIE DEL TETTO LOCALE, e sono due perche' misurano cose diverse.
// La frazione prende il caso «questa biblioteca e' grossa per questo
// dispositivo»; il resto in byte prende quello «questo dispositivo e' pieno,
// e la biblioteca non c'entra» — che e' il caso piu' frequente sul serio, e
// che una soglia in percentuale non vedrebbe mai su un tablet con mezzo tera
// di quota.
export const QUOTA_PARTE = 0.5;
export const QUOTA_RESTO = 2e9;

// Il tetto locale merita di essere detto? Solo se stringe: se no la riga
// dice quanto pesa la biblioteca e basta, che e' l'unica cosa che serve
// sapere quasi sempre.
export function stretto(estimate) {
  const usato = Number(estimate?.usage);
  const tetto = Number(estimate?.quota);
  // senza una delle due misure non c'e' niente da confrontare, e un tetto a
  // zero non e' un tetto stretto: e' un browser che non sa rispondere
  if (!Number.isFinite(usato) || !Number.isFinite(tetto) || tetto <= 0) return false;
  return usato / tetto >= QUOTA_PARTE || tetto - usato <= QUOTA_RESTO;
}

// IL PESO DEL DISPOSITIVO: c'era UN numero solo — e stava attaccato a
// «286 libri custoditi», cioe' si leggeva come il peso dei libri. Dentro
// pero' ci sono anche le copertine, il dizionario offline e la cache
// dell'app; e due righe sotto la barra del cloud diceva «274 libri ·
// 940 MB», quindi sullo schermo stavano quattro numeri che sembravano
// parlare della stessa cosa (segnalato: «queste diciture mi confondono
// sempre»).
//
// E LA STIMA DEL BROWSER NON COMPARE PIU' IN QUESTA RIGA, che e' la parte
// decisa al banco contro l'idea di partenza. Il primo giro la teneva come
// totale e chiamava «altro» quel che avanzava (dizionario offline, cache):
// onesto sulla carta, e misurato e' venuto fuori che **togliendo una
// melodia da 5 MB «altro» CRESCE** — da 4 a 9 — perche' i pezzi li
// misuriamo subito e la stima resta indietro. Un quarto numero che si muove
// al contrario del gesto appena fatto e' esattamente la confusione da
// curare, non un di piu'.
//
// Quindi si dice solo quel che si e' MISURATO: la somma delle misure dei
// Blob, esatta, sempre in pari col gesto. La stima resta dov'e' utile —
// `stretto`, cioe' «il dispositivo si sta riempiendo» — e non pretende piu'
// di descrivere la biblioteca.
//
// Prezzo dichiarato: il dizionario offline e la cache dell'app non sono
// nominati, quindi questa riga puo' dire meno di quel che Android mostra
// alla voce dell'app. E' il verso giusto in cui essere incompleti: qui
// ogni numero e' vero e riguarda roba tua, mentre un totale gonfio di cache
// era il numero che ha confuso due volte.
//
// Le copertine vanno coi libri: sono il libro, non una terza specie, e
// separarle vorrebbe dire una voce in piu' che nessuno ha chiesto.
export function spartisciQui(qui) {
  if (!qui) return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    libri: n(qui.libri?.byte) + n(qui.copertine?.byte),
  };
}

// SUL NAS LA BARRA NON DICE NIENTE (segnalato dal lettore con la foto: «ci
// sono sti messaggi che non mi tornano»): senza piano era tutta piena, e
// sotto nessuna voce, perche' lassu' i libri sono zero — i loro file stanno
// sulle cartelle del NAS, non nel secchio — e i 341 MB erano le copertine.
// Al posto della barra, a parole, cosa c'e'.
export function cosaCeLassu(dati) {
  if (!dati) return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const libri = n(dati.libri?.quanti);
  const pezzi = [];
  if (libri > 0) pezzi.push(libri === 1 ? "un libro" : `${libri} libri`);
  if (n(dati.copertine?.byte) > 0) pezzi.push("le copertine");
  if (!pezzi.length) return null;
  return pezzi.length === 1 ? pezzi[0] : `${pezzi.slice(0, -1).join(", ")} e ${pezzi.at(-1)}`;
}
