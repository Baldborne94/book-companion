// LA SALA A DITO (chiesta dal lettore: «su android si può fare la stessa
// cosa che abbiamo su pc?», poi «vai con la levetta», poi, perché «è molto
// difficile muoversi con i comandi attuali», «due levette»): quella a
// sinistra cammina (avanti, indietro e di lato), quella a destra gira e
// guarda su e giù, come nei giochi; il dito sulla scena guarda ancora
// trascinando e un tocco prende il libro toccato. Qui solo i conti, che si
// provano in Node.

// la zona morta al centro, in frazione del raggio: un pollice appoggiato non cammina
export const MORTO = 0.15;
// il dito portato oltre il cerchio di tanto (in raggi): si corre
export const OLTRE = 1.35;

// dallo spostamento del dito dal centro (in pixel, y verso il basso come lo
// schermo): la direzione e quanto e' spinta, da 0 oltre la zona morta a 1
// sul bordo; null dentro la zona morta
function spostamento(dx, dy, raggio) {
  if (!(raggio > 0)) return null;
  const d = Math.hypot(dx, dy) / raggio;
  if (d < MORTO) return null;
  return { ux: dx / raggio / d, uy: dy / raggio / d, forza: Math.min(1, (d - MORTO) / (1 - MORTO)), d };
}

// LA LEVETTA DI SINISTRA CAMMINA: in su avanti, in giu' indietro, di lato il
// passo di lato (A e D), fra -1 e 1; oltre il cerchio si corre
export function spintaDellaLevetta(dx, dy, raggio) {
  const s = spostamento(dx, dy, raggio);
  if (!s) return null;
  return { avanti: -s.uy * s.forza, lato: s.ux * s.forza, forza: s.forza, corsa: s.d >= OLTRE };
}

// LA LEVETTA DI DESTRA GUARDA: di lato si gira (come le frecce), in su e in
// giu' si alza e si abbassa lo sguardo. La forza conta al quadrato: poco
// spinta gira piano, per mirare un dorso, e in fondo gira svelta
export function sguardoDellaLevetta(dx, dy, raggio) {
  const s = spostamento(dx, dy, raggio);
  if (!s) return null;
  const f = s.forza * s.forza;
  return { gira: -s.ux * f, alza: -s.uy * f, forza: f };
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
