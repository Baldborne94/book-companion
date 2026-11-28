// Sta in un file suo, e non in `sala.js`, perché lo legge App all'avvio:
// la pianta della sala deve restare nel pacchetto della sala.
//
// IL TASTO NON PROMETTE CIÒ CHE NON PUÒ DARE: per ora nella sala si
// cammina con tastiera e mouse, e su un dispositivo a dito il tasto non c'è.
export function salaPossibile({ puntatoreFine = false, webgl = false } = {}) {
  return !!puntatoreFine && !!webgl;
}
