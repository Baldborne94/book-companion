// Il tempo è relativo alla velocità scelta. La torsione dipende dalla
// distanza fra il punto di presa e ciascuna sezione del foglio.
export const carte = {
  romanzo:   { arco: 2.90, torsione: 1.48, tratto: .79, tempo: .91, partenza: 1.24, posa: .25 },
  classica:  { arco: 1.68, torsione: .65, tratto: .40, tempo: 1.06, partenza: .98, posa: .20 },
  pergamena: { arco:  .49, torsione: .15, tratto: .08, tempo: 1.32, partenza: .70, posa: .10 },
};

export function sezione(carta, t, v, presa) {
  const grip = Math.max(-1, Math.min(1, presa * 2));
  const anticipo = (.5 - v) * grip * carta.torsione;
  const fase = t + anticipo * t * (1 - t) * (1.14 - .44*t);
  const angolo = Math.PI * fase;
  // La tangente resta fra 0 e pi anche vicino agli estremi. Il foglio
  // non può attraversare il libro all'inizio o alla fine della corsa.
  const limite = 2 * Math.min(angolo, Math.PI - angolo);
  const raccordo = Math.sqrt(1 + 2.45 * Math.max(0, carta.arco - 1.90) * Math.cos(angolo)**2);
  const arco = Math.min(limite, carta.arco * Math.sin(angolo) / raccordo);
  const tratto = carta.tratto * Math.max(0, 1 - 2.1*fase) ** 2;
  return [angolo - arco/2, arco, tratto];
}

export function avanzamento(carta, t, automatico, velocita = 0) {
  // Interpolazione cubica con pendenze distinte. Al rilascio del dito
  // la velocità iniziale conserva parte dello slancio dell'ultimo gesto.
  const partenza = automatico ? carta.partenza : 1.15 + Math.min(.95, Math.max(0, velocita));
  return t*t*(3-2*t) + t*(1-t)*(partenza*(1-t) - carta.posa*t);
}
