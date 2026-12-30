export function usaCarta(s, m, w, h, ridotto) {
  return s.svolta==="carta" && s.flow==="paginated" && s.spread==="auto" &&
    w>h && !ridotto && m?.layout?.divisor===2 && m.layout.name!=="pre-paginated" &&
    m.isPaginated && m.settings.axis==="horizontal" && m.settings.direction!=="rtl";
}

export function prenotaPresa(g,dx,dy,ora) {
  return ora-g.t<450 && Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.6;
}

export function confermaPresa(frazione,velocita) {
  if(velocita<-.5 && frazione<.62)return false;
  return frazione>.40 || (frazione>.055 && velocita>.62);
}
