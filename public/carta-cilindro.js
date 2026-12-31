// La somma dei due tratti piani e dell'arco vale sempre una pagina.
// Il bordo esterno è tangente al cilindro, così le righe non si spezzano.
export const fogli = {
  "1":    { arco:2.30, torsione:.69, piano:.34, tempo:.98, partenza:1.04, posa:0, ritorno:.032 },
  "0.82": { arco:2.00, torsione:.50, piano:.26, tempo:1.08, partenza:.94, posa:0, ritorno:.025 },
  "0.62": { arco:1.65, torsione:.33, piano:.19, tempo:1.16, partenza:.85, posa:0, ritorno:.018 },
  "0.20": { arco: .84, torsione:.12, piano:.08, tempo:1.35, partenza:.71, posa:0, ritorno:.009 },
};

export function cilindro(f, t, v, presa) {
  const grip = Math.max(-1,Math.min(1,2*presa));
  const anticipo = (.5-v)*grip*f.torsione;
  const fase = t + anticipo*t*(1-t)*(1.32-.97*t);
  const a = Math.PI*fase, s = Math.sin(a);
  const k = Math.min(2*Math.min(a,Math.PI-a), f.arco*s/(1+.35*Math.cos(a)**2));
  // La piega nasce al margine e si sposta verso la cucitura.
  const interno = f.piano*(1-fase)**2 + .49*(1-fase)**6;
  const esterno = f.piano*fase*(1.55-.82*fase);
  return [a-k/2, k, interno, esterno];
}

// Restringi la zona curva a metà corsa e accompagna il foglio in
// piano verso gli estremi. La lunghezza totale resta unitaria.
export function cilindroEpub(f,t,v,presa) {
  const [a,k,i,e]=cilindro(f,t,v,presa);
  const angolo=a+k/2;
  const centro=Math.sin(angolo)**2;
  const arco=k*(.75+.25*centro);
  const piano=.105*centro*(1-i-e);
  return [angolo-arco/2,arco,i+piano,e+piano];
}

// Stessa proiezione del vertex shader, usata per seguire il dito.
export function bordo([a,k,i,e]) {
  const corda = k<.0001 ? 1 : Math.sin(k/2)/(k/2);
  return i*Math.cos(a)+(1-i-e)*corda*Math.cos(a+k/2)+e*Math.cos(a+k);
}

export function presaDito(v, dy) {
  const y=1-2*v;
  return Math.max(-.49,Math.min(.49,.49*y*(.62+.38*y*y)+.26*dy));
}

// Dopo il rilascio rimane solo una piccola flessione verticale.
// Gli estremi del foglio e la posizione di lettura non arretrano.
export function assestamento(f,t) {
  const fase=Math.max(0,(t-.67)/.33);
  return f.ritorno*Math.sin(Math.PI*fase)**2;
}

// Il clic simula la mano che prende l'angolo, attraversa il dorso e
// rallenta prima di posare il margine. La corsa è misurata sul bordo.
export function mano(f,t) {
  const presa=.15+.16*(1-f.partenza);
  const u=t+.78*t*t*(1-t);
  const x=u*u*(3-2*u);
  return x-presa*Math.sin(2*Math.PI*u)*u*(1-u);
}
