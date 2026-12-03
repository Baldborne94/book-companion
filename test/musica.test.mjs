// LA MUSICA CHE RESTA (la sala e' BaldMusic, scelto dal lettore: «tieni
// solo BaldMusic»): il conto del timer, il volume, la musica legata a un
// libro e come la si riprende. I brani caricati sul dispositivo e YouTube
// sono stati tolti, e con loro le loro prove.
const memoria = {};
for (const [nome, fn] of Object.entries({
  getItem: (k) => (k in memoria ? memoria[k] : null),
  setItem: (k, v) => {
    memoria[k] = String(v);
  },
  removeItem: (k) => {
    delete memoria[k];
  },
})) {
  Object.defineProperty(memoria, nome, { value: fn, enumerable: false });
}
globalThis.localStorage = memoria;

const M = await import("../src/lib/music.js");

const pulisci = () => {
  for (const k of Object.keys(memoria)) delete memoria[k];
};
export default async function (t) {
  // ---- QUANTO MANCA ALLO SPEGNIMENTO ----------------------------------------
  // Sta accanto ai comandi del player, dove lo spazio e' quello che e'.
  t.eq("senza timer non si scrive niente", M.restaDa(null), null);
  t.eq("e nemmeno senza valore", M.restaDa(undefined), null);
  t.eq("sotto il minuto si contano i secondi", M.restaDa(42_000), "42 s");
  // si arrotonda per ECCESSO: un conto alla rovescia che mostra «0 s»
  // mentre la musica suona ancora sembra rotto
  t.eq("un soffio e' un secondo, non zero", M.restaDa(1), "1 s");
  t.eq("il minuto esatto", M.restaDa(60_000), "1 min");
  t.eq("e un secondo in piu' e' gia' due minuti", M.restaDa(61_000), "2 min");
  t.eq("l'ora esatta", M.restaDa(3_600_000), "1 h");
  t.eq("l'ora coi minuti", M.restaDa(3_660_000), "1 h 1");
  // un timer gia' scaduto non scrive un numero negativo
  t.eq("scaduto vale zero", M.restaDa(-5_000), "0 s");

  // ---- IL VOLUME ------------------------------------------------------------
  pulisci();
  // MAI SCRITTO VALE UNO, e non zero: chi aggiorna l'app non deve trovarsi
  // la musica muta senza aver toccato niente
  t.eq("mai scelto → tutto volume", M.getVolume(), 1);
  M.saveVolume(0.4);
  t.eq("scelto → si rilegge", M.getVolume(), 0.4);
  // LO ZERO E' UNA SCELTA VERA e va distinto dal «non scritto»: qui casca
  // chi legge il valore con un `||`, che dello zero fa un uno
  M.saveVolume(0);
  t.eq("zero vuol dire zero", M.getVolume(), 0);
  // i valori fuori scala si tagliano da tutt'e due i lati, in scrittura e
  // in lettura: un archivio vecchio o un dito storto non devono passare
  M.saveVolume(5);
  t.eq("sopra l'uno si taglia scrivendo", M.getVolume(), 1);
  M.saveVolume(-3);
  t.eq("sotto lo zero pure", M.getVolume(), 0);
  memoria.bc_music_vol = "7";
  t.eq("e un valore fuori scala gia' nello storage si taglia leggendo", M.getVolume(), 1);
  memoria.bc_music_vol = "ciao";
  t.eq("quel che non e' un numero torna al volume pieno", M.getVolume(), 1);

  // ---- LA MUSICA LEGATA A UN LIBRO ------------------------------------------
  pulisci();
  t.eq("un libro senza musica", M.getBookMusic("b1"), null);
  memoria.bc_music_b1 = "non e' JSON";
  t.eq("una scelta illeggibile non esplode", M.getBookMusic("b1"), null);
  M.setBookMusic("b1", { id: "m1" });
  t.eq("la scelta si rilegge", M.getBookMusic("b1").id, "m1");
  // QUI IL TIMBRO E' QUELLO DEL LIBRO (`bc_upd_<id>`), non quello delle
  // preferenze: la musica di un libro viaggia nella riga di quel libro, e
  // senza timbro `planSync` non se ne accorge mai
  t.c("e timbra il LIBRO", Number(memoria.bc_upd_b1) > 0);
  t.eq("non le preferenze", memoria.bc_prefs_upd, undefined);
  // la scelta di un libro non tocca quella di un altro
  M.setBookMusic("b2", { id: "m2" });
  t.eq("e ogni libro ha la sua", M.getBookMusic("b1").id, "m1");

  // IL LIBRO RICORDA ANCHE LA RACCOLTA (segnalato dal lettore: «riproduce
  // sempre la stessa canzone… sto ascoltando la raccolta di Warhammer»):
  // «▶ Riprendi» suonava il brano da solo, cioe' in ripetizione
  const marcia = { nd: "s2", name: "Marcia" };
  const suona = { current: marcia, queue: { raccolta: "nd:p1", nome: "WARHAMMER 40k" } };
  t.eq("il legame porta la raccolta che suonava, col suo nome, e che era una coda", JSON.stringify(M.legameMusica(suona)), JSON.stringify({ nd: "s2", name: "Marcia", raccolta: "nd:p1", coda: true, nomeRaccolta: "WARHAMMER 40k" }));
  t.eq("…una melodia sola lo dice", JSON.stringify(M.legameMusica({ current: marcia, queue: null })), JSON.stringify({ nd: "s2", name: "Marcia", raccolta: null, sola: true }));
  t.eq("…niente che suona, niente legame", M.legameMusica({ current: null }), null);
  // un brano di qui (le melodie del dispositivo di prima) non si lega: non
  // c'e' piu' niente che sappia suonarlo
  t.eq("…e un brano che non e' di BaldMusic nemmeno", M.legameMusica({ current: { trackId: "t1", name: "Vecchia" }, queue: null }), null);
  // il lettore: «perche' sta girando in un loop infinito lo stesso brano?».
  // La raccolta a caso non ha `raccolta` nella coda (non ricorda il brano),
  // ma ha la sua origine
  const aCaso = M.legameMusica({ current: marcia, queue: { raccolta: null, origine: "nd:p1", nome: "WARHAMMER 40k", shuffle: true } });
  t.c("la raccolta a caso si ricorda, col caso", aCaso.raccolta === "nd:p1" && aCaso.coda && aCaso.casuale && !aCaso.sola, JSON.stringify(aCaso));
  const ripresa = M.comeRiprendere(aCaso);
  t.c("…e si riprende la raccolta dal NAS, a caso, non il brano da solo", ripresa.navidrome?.id === "nd:p1" && ripresa.navidrome.name === "WARHAMMER 40k" && ripresa.casuale === true, JSON.stringify(ripresa));
  t.eq("una raccolta senza nome si chiama BaldMusic", M.comeRiprendere({ nd: "s2", raccolta: "nd:p1", coda: true }).navidrome.name, "BaldMusic");
  t.c("una melodia scelta da sola resta da sola", (() => { const x = M.comeRiprendere({ nd: "s2", name: "Marcia", raccolta: null, sola: true }); return x.melodia?.name === "Marcia" && !x.navidrome; })());
  t.eq("un legame a un brano di qui non si riprende", M.comeRiprendere({ trackId: "t1", name: "Vecchia", raccolta: "r-wh" }), null);
  t.eq("nessun legame, niente da riprendere", M.comeRiprendere(null), null);
}
