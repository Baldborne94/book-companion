// LA SALA SCEGLIE LA SUA RISOLUZIONE (`lib/risoluzioneSala.js`, il lettore
// sul tablet: «l'ingresso lagga parecchio»): parte dallo schermo, scende a
// gradini se i fotogrammi sono lenti, mai sotto il minimo, mai su durante
// una visita, e si ricorda per stanza.
import { prossimaRisoluzione, risoluzioneDiPartenza, risoluzioneRicordata, ricordaRisoluzione, mediana, MINIMO, MASSIMO, FINESTRA, LENTO_MS, GRADINO } from "../src/lib/risoluzioneSala.js";

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

export default async function (t) {
  const lenti = Array(FINESTRA).fill(LENTO_MS * 2);
  const svelti = Array(FINESTRA).fill(16);
  t.eq("fotogrammi lenti: un gradino giu'", prossimaRisoluzione(lenti, 1.33), Math.round(1.33 * GRADINO * 100) / 100);
  t.eq("fotogrammi svelti: resta", prossimaRisoluzione(svelti, 1.33), 1.33);
  t.eq("al limite della lentezza resta", prossimaRisoluzione(Array(FINESTRA).fill(LENTO_MS), 1.33), 1.33);
  t.eq("pochi fotogrammi non decidono", prossimaRisoluzione(lenti.slice(1), 1.33), 1.33);
  t.eq("decide la mediana, non un fotogramma storto", prossimaRisoluzione([...svelti.slice(3), 400, 400, 400], 1.33), 1.33);
  t.eq("guarda solo gli ultimi", prossimaRisoluzione([...lenti, ...svelti], 1.33), 1.33);
  t.eq("mai sotto il minimo", prossimaRisoluzione(lenti, MINIMO + 0.02), MINIMO);
  t.eq("al minimo resta", prossimaRisoluzione(lenti, MINIMO), MINIMO);
  // uno schermo gia' sotto il minimo (densita' 0,5) non sale mai
  t.eq("sotto il minimo non sale", prossimaRisoluzione(lenti, 0.5), 0.5);
  // dalla densita' del tablet al minimo in pochi gradini
  let r = 1.33;
  let gradini = 0;
  while (r > MINIMO && gradini < 20) {
    r = prossimaRisoluzione(lenti, r);
    gradini += 1;
  }
  t.c("dal tablet al minimo in pochi gradini", r === MINIMO && gradini <= 4, `${gradini} gradini`);
  t.eq("la mediana", mediana([5, 1, 9]), 5);

  t.eq("si parte dallo schermo", risoluzioneDiPartenza(1.33, null), 1.33);
  t.eq("… al piu' il massimo", risoluzioneDiPartenza(3, null), MASSIMO);
  t.eq("… o dal gradino ricordato, se e' piu' basso", risoluzioneDiPartenza(1.33, 0.96), 0.96);
  t.eq("un gradino ricordato piu' alto dello schermo non conta", risoluzioneDiPartenza(1, 1.33), 1);
  t.eq("un gradino ricordato sotto il minimo non conta", risoluzioneDiPartenza(1.33, 0.2), 1.33);
  t.eq("uno storto nemmeno", risoluzioneDiPartenza(1.33, "x"), 1.33);

  const m = memoria();
  t.eq("niente ricordato", risoluzioneRicordata("biblioteca", m), null);
  ricordaRisoluzione("biblioteca", 0.96, m);
  ricordaRisoluzione("manga", 1.13, m);
  t.eq("si ricorda per stanza", `${risoluzioneRicordata("biblioteca", m)} ${risoluzioneRicordata("manga", m)} ${risoluzioneRicordata("libri", m)}`, "0.96 1.13 null");
  const rotta = { getItem: () => "{", setItem: () => { throw new Error("piena"); } };
  t.eq("una memoria rotta non ferma la sala", risoluzioneRicordata("biblioteca", rotta), null);
  // e nemmeno a scrivere: se lanciasse, il test cadrebbe qui
  ricordaRisoluzione("biblioteca", 1, rotta);
}
