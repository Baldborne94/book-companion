// LA MUSICA E' BALDMUSIC (il NAS, `lib/navidrome.js`): qui restano il
// volume, il legame fra un libro e la sua musica, il punto a cui ogni brano
// si era fermato e i conti del lettore. I brani caricati sul dispositivo,
// YouTube, le raccolte di qui e il loro viaggio fra i dispositivi sono stati
// tolti nel giro di potatura (scelto dal lettore: «tieni solo BaldMusic»).

// IL VOLUME IN APP. Serve a tenere la musica sotto la lettura senza
// abbassare tutto il tablet — le notifiche e la sveglia restano dove sono.
// E' una cosa del dispositivo, non della biblioteca (sul tablet a letto si
// tiene basso, altrove no): per questo sta fuori dalle preferenze che
// viaggiano nella sincronizzazione. Parte da 1: chi aggiorna non deve
// trovarsi la musica piu' bassa di ieri senza averla toccata.
const VOL_KEY = "bc_music_vol";

export function getVolume() {
  const v = parseFloat(localStorage.getItem(VOL_KEY));
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}

// Quanto manca allo spegnimento, in poche lettere: sta accanto ai comandi
// del player, dove lo spazio e' quello che e'. Sotto il minuto passa ai
// secondi — e' il tratto in cui la musica sta gia' sfumando, e vedere
// «1 min» fermo li' sembrerebbe un conto rotto.
export function restaDa(ms) {
  if (ms == null) return null;
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r}` : `${h} h`;
}

export function saveVolume(v) {
  localStorage.setItem(VOL_KEY, String(Math.min(1, Math.max(0, v))));
}

export function getBookMusic(bookId) {
  try {
    return JSON.parse(localStorage.getItem(`bc_music_${bookId}`)) || null;
  } catch {
    return null;
  }
}

// IL LEGAME FRA UN LIBRO E LA SUA MUSICA porta anche la RACCOLTA che
// suonava (il lettore: «riproduce sempre la stessa canzone… sto ascoltando
// la raccolta di Warhammer»): «▶ Riprendi» riprende la raccolta da quel
// brano, anche a caso, mai il brano solo in ripetizione. La raccolta e'
// di BaldMusic, e il suo nome viaggia con lei.
export function legameMusica(music) {
  const c = music?.current;
  if (!c?.nd) return null;
  const base = { nd: c.nd, name: c.name };
  const q = music.queue;
  if (!q) return { ...base, raccolta: null, sola: true };
  const raccolta = q.origine || q.raccolta || null;
  const nome = raccolta && q.nome ? { nomeRaccolta: q.nome } : {};
  return { ...base, raccolta, coda: true, ...nome, ...(q.shuffle ? { casuale: true } : {}) };
}

// come si riprende la musica di un libro: la raccolta di BaldMusic dal suo
// brano (i brani si chiedono al NAS al tocco di «▶ Riprendi», in App), o il
// brano solo, se era solo. Un legame di prima a un brano caricato sul
// dispositivo o a YouTube (tolti nel giro di potatura) non si riprende.
export function comeRiprendere(pair) {
  if (!pair?.nd) return null;
  const casuale = !!pair.casuale;
  if (String(pair.raccolta || "").startsWith("nd:")) return { navidrome: { id: pair.raccolta, name: pair.nomeRaccolta || "BaldMusic" }, melodia: pair, casuale };
  return { melodia: pair };
}

export function setBookMusic(bookId, pair) {
  localStorage.setItem(`bc_music_${bookId}`, JSON.stringify(pair));
  localStorage.setItem(`bc_upd_${bookId}`, String(Date.now()));
}

// IL PUNTO DI OGNI MELODIA (chiesto dal lettore: «quando si ferma la
// melodia ripartire dal punto in cui si è interrotta e non farla partire di
// nuovo dall'inizio»). Spenta a mano, addormentata dal timer o chiusa con
// l'app: rimessa, riparte da dov'era. Una melodia arrivata in fondo riparte
// dall'inizio, e i primi secondi non contano. E' una cosa del dispositivo,
// come il volume: non viaggia. Le playlist di YouTube non hanno un punto
// solo, e restano fuori.
const PUNTI_KEY = "bc_melodia_punti";
export const PUNTI_TENUTI = 60;
export const MARGINE = 5;

export function chiaveMelodia(voce) {
  return voce?.nd ? `n:${voce.nd}` : null;
}

const leggiMappa = (st, k) => {
  try {
    const v = JSON.parse(st.getItem(k));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
};
const scriviMappa = (st, k, m) => {
  try {
    st.setItem(k, JSON.stringify(m));
  } catch {
    /* un punto che non si scrive non deve fermare la musica */
  }
};

export function puntoDi(voce, st = globalThis.localStorage) {
  const k = chiaveMelodia(voce);
  return leggiMappa(st, PUNTI_KEY)[k]?.t || 0;
}

export function segnaPunto(voce, t, durata, { st = globalThis.localStorage, ora = Date.now() } = {}) {
  const k = chiaveMelodia(voce);
  if (!k || !Number.isFinite(t)) return;
  const m = leggiMappa(st, PUNTI_KEY);
  if (t < MARGINE || durata - t < MARGINE) delete m[k];
  else m[k] = { t: Math.floor(t), q: ora };
  const tenuti = Object.entries(m).sort((a, b) => b[1].q - a[1].q).slice(0, PUNTI_TENUTI);
  scriviMappa(st, PUNTI_KEY, Object.fromEntries(tenuti));
}

// arrivata in fondo: la prossima volta da capo
export function dimenticaPunto(voce, st = globalThis.localStorage) {
  const m = leggiMappa(st, PUNTI_KEY);
  delete m[chiaveMelodia(voce)];
  scriviMappa(st, PUNTI_KEY, m);
}

// dove riprendere una melodia appena si e' caricata: un punto oltre la
// fine (il file e' cambiato) non vale
export const daDoveRiprendere = (punto, durata) => (punto >= MARGINE && (!(durata > 0) || durata - punto >= MARGINE) ? punto : 0);

// la raccolta ricorda il brano a cui si era: «▶» riparte da lui
const DOVE_KEY = "bc_raccolta_dove";

export function segnaDove(raccoltaId, melodiaId, st = globalThis.localStorage) {
  scriviMappa(st, DOVE_KEY, { ...leggiMappa(st, DOVE_KEY), [raccoltaId]: melodiaId });
}

export function doveDi(raccolta, brani, st = globalThis.localStorage) {
  const id = leggiMappa(st, DOVE_KEY)[raccolta?.id];
  const i = brani.findIndex((b) => b.id === id);
  return i < 0 ? 0 : i;
}

// «2:13», «1:02:05»
export function minuti(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

// IL LETTORE COME QUELLI CHE SI CONOSCONO (chiesto dal lettore: «un mini
// player fatto come si deve, come se avessi YouTube o Spotify»).
//
// «⏮» come li': a brano avviato da piu' di tre secondi lo riavvolge, nei
// primi secondi torna al brano prima. Al primo brano riavvolge e basta,
// e fuori da una coda (sempre al primo) non c'e' un «prima».
export const RIAVVOLGE_DOPO = 3;
export function indietroDa({ i = 0, t = 0 } = {}) {
  if (t > RIAVVOLGE_DOPO || i <= 0) return { riavvolgi: true };
  return { i: i - 1 };
}

// i brani che vengono dopo quello che suona, nell'ordine in cui verranno:
// in fondo alla coda si ricomincia
export function prossimi(elenco = [], i = 0, quanti = 5) {
  const fuori = [];
  for (let k = 1; k <= Math.min(quanti, elenco.length - 1); k++) {
    const j = (i + k) % elenco.length;
    fuori.push({ ...elenco[j], indice: j });
  }
  return fuori;
}

// LA COPERTINA DI UNA MELODIA, che un file audio non ha: un riquadro coi
// colori del tema, girato e segnato in modo diverso per ogni nome, cosi'
// due brani si distinguono a colpo d'occhio e lo stesso brano ha sempre la
// stessa faccia
const GLIFI = ["♫", "♪", "☾", "✦", "♬", "✧", "❦", "☽"];
export function facciaDi(nome = "") {
  let h = 2166136261;
  for (const ch of String(nome)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return { angolo: h % 360, glifo: GLIFI[(h >>> 9) % GLIFI.length], verso: (h >>> 13) % 2 === 0 };
}

// la posizione toccata sulla barra, in secondi: dentro il brano, sempre
export function tempoAl(frazione, durata) {
  if (!(durata > 0) || !Number.isFinite(durata)) return 0;
  return Math.min(durata, Math.max(0, frazione * durata));
}
