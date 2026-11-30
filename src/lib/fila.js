// UNA FILA CHE SCORRE DI LATO LO DICE (il giro di controllo alla misura del
// tablet: in verticale l'ultima copertina di «Appena arrivati» finiva
// tagliata sul bordo, e niente diceva che la fila continuava). Il bordo da
// cui c'e' ancora qualcosa sfuma: a destra finche' non sei in fondo, a
// sinistra appena sei andato avanti. Una fila che sta tutta nello schermo
// non sfuma niente.

// mezzo pixel di gioco per parte: a densita' 1,33 lo scorrimento si ferma
// su frazioni, e in fondo `scrollLeft + clientWidth` resta sotto di un soffio
const GIOCO = 1;
export const SFUMA = 48;

export function bordiDellaFila({ scrollLeft = 0, scrollWidth = 0, clientWidth = 0 }) {
  return {
    prima: scrollLeft > GIOCO,
    dopo: scrollLeft + clientWidth < scrollWidth - GIOCO,
  };
}

// la maschera di CSS: nero dove si vede, trasparente dove sfuma
export function mascheraDellaFila({ prima, dopo }, sfuma = SFUMA) {
  if (!prima && !dopo) return "none";
  const sx = prima ? `transparent 0, #000 ${sfuma}px` : "#000 0";
  const dx = dopo ? `#000 calc(100% - ${sfuma}px), transparent 100%` : "#000 100%";
  return `linear-gradient(to right, ${sx}, ${dx})`;
}
