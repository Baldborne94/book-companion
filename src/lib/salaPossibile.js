// Sta in un file suo, e non in `sala.js`, perché lo legge App all'avvio:
// la pianta della sala deve restare nel pacchetto della sala.
//
// IL TASTO NON PROMETTE CIÒ CHE NON PUÒ DARE: per ora nella sala si
// cammina con tastiera e mouse, e su un dispositivo a dito il tasto non c'è.
export function salaPossibile({ puntatoreFine = false, webgl = false } = {}) {
  return !!puntatoreFine && !!webgl;
}

// LA PORTA DELLA SALA NELL'INGRESSO (chiesto dal lettore: «l'entra nella
// sala posso averlo come opzione all'ingresso dell'app, come per dire
// visita la biblioteca?»): la riga sotto il nome dice quanti libri stanno
// sugli scaffali, tutte le schede, come la pianta (anche quelle senza file).
export function rigaSala(libri = []) {
  const n = libri.length;
  if (!n) return "Gli scaffali ti aspettano";
  return n === 1 ? "Cammina fra gli scaffali: 1 libro" : `Cammina fra gli scaffali: ${n} libri`;
}
