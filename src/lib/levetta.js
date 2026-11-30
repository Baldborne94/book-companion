// LA SALA A DITO (chiesta dal lettore: «su android si può fare la stessa
// cosa che abbiamo su pc?», poi «vai con la levetta»): la levetta in basso a
// sinistra cammina, il resto dello schermo si trascina per guardare e un
// tocco prende il libro toccato. Qui solo i conti, che si provano in Node.

// la zona morta al centro, in frazione del raggio: un pollice appoggiato non cammina
export const MORTO = 0.15;
// il dito portato oltre il cerchio di tanto (in raggi): si corre
export const OLTRE = 1.35;

// Dallo spostamento del dito dal centro della levetta (in pixel, y verso il
// basso come lo schermo) a quanto si va avanti e quanto si gira, fra -1 e 1.
// In su si cammina, di lato si gira: come le frecce, che il lettore ha
// voluto girassero («trovo molta difficoltà a muovermi»), mai il passo di lato.
export function spintaDellaLevetta(dx, dy, raggio) {
  if (!(raggio > 0)) return null;
  const d = Math.hypot(dx, dy) / raggio;
  if (d < MORTO) return null;
  const forza = Math.min(1, (d - MORTO) / (1 - MORTO));
  const ux = dx / raggio / d;
  const uy = dy / raggio / d;
  return { avanti: -uy * forza, gira: -ux * forza, forza, corsa: d >= OLTRE };
}

// dove si disegna il pomello: sotto il dito, ma mai fuori dal cerchio
export function pomello(dx, dy, raggio) {
  const d = Math.hypot(dx, dy);
  if (d <= raggio || !d) return { x: dx, y: dy };
  return { x: (dx * raggio) / d, y: (dy * raggio) / d };
}

// UN TOCCO NON E' UNO SGUARDO: il dito che si è mosso poco e in fretta
// prende il libro, quello che ha trascinato ha solo guardato
export const TOCCO_STRADA = 12;
export const TOCCO_MS = 450;
export const toccoBreve = (strada, durata) => strada < TOCCO_STRADA && durata < TOCCO_MS;
