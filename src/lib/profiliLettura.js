import { deviceDefaults, loadReaderSettings, saveReaderSettings, preferenzeArchivio } from "./readerSettings.js";

export const nomiProfili = {
  romanzo: "Romanzo", notte: "Lettura notturna", scorrimento: "Scorrimento",
  pdf: "Documento PDF", manga: "Manga", fumetto: "Fumetto",
  mangaNastro: "Manga verticale", fumettoNastro: "Fumetto verticale / Webtoon",
};
const prefisso = "bc_lettura_";
function leggi(k) {
  try { return JSON.parse(localStorage.getItem(prefisso + k)); } catch { return null; }
}
function salva(k, v) {
  try { localStorage.setItem(prefisso + k, JSON.stringify(v)); } catch { /* dispositivo senza memoria */ }
}

export function personali(){
  const dati=leggi("personali");
  return Array.isArray(dati)?dati.filter(p=>/^mio-/.test(p?.id) && typeof p.nome==="string"):[];
}
export function nuovoProfilo(nome,s){
  const lista=personali(),id="mio-"+crypto.randomUUID();
  nome=nome.trim();
  if(!nome || [...Object.values(nomiProfili),...lista.map(p=>p.nome)].some(n=>n.toLowerCase()===nome.toLowerCase()))
    throw Error("Scegli un nome diverso.");
  const iniziale=preferenzeArchivio(s);
  localStorage.setItem(prefisso+id,JSON.stringify(iniziale));
  localStorage.setItem(prefisso+"personali",JSON.stringify([...lista,{id,nome,iniziale}]));
  return id;
}
export function ripristinaProfilo(id,lato){
  const originale=personali().find(p=>p.id===id)?.iniziale;
  const preset=id==="notte"?{theme:"night",brightness:.8,warmth:.15}:{};
  const s={...deviceDefaults(lato),...preset,flow:id==="scorrimento"?"scrolled":"paginated",
    ...originale,appTheme:loadReaderSettings(lato).appTheme};
  salvaProfilo(id,s);
  return s;
}

export function profiloEpub(lato) {
  const id = leggi("epub");
  return personali().some(p=>p.id===id) || ["romanzo", "notte", "scorrimento"].includes(id) ? id :
    loadReaderSettings(lato).flow === "scrolled" ? "scorrimento" : "romanzo";
}

export function scegliEpub(id) {
  salva("epub", id);
  if (id === "romanzo" || id === "notte") salva("pagine", id);
}
export const profiloPagine = () => leggi("pagine") === "notte" ? "notte" : "romanzo";

// Congela i valori di partenza prima della prima modifica. Un formato mai
// aperto non deve ereditare il filtro notte o i margini appena cambiati.
export function caricaProfilo(id, lato) {
  const base = loadReaderSettings(lato);
  const iniziali = leggi("iniziali");
  if (!iniziali) salva("iniziali", preferenzeArchivio(base));
  if (personali().some(p=>p.id===id)) return {...base,...preferenzeArchivio(leggi(id)||{}),appTheme:base.appTheme};
  if (id === "romanzo") return { ...base, flow: "paginated" };
  const preset = id === "notte" ? { theme: "night", warmth: .15, brightness: .8 } : {};
  return { ...base, ...iniziali, ...preset, ...preferenzeArchivio(leggi(id) || {}),
    appTheme: base.appTheme, flow: id === "scorrimento" ? "scrolled" : "paginated" };
}
export function salvaProfilo(id, s) {
  if (id === "romanzo") saveReaderSettings(s);
  else salva(id, preferenzeArchivio(s));
}

export function archivioTavole(tipo) {
  const chiave = k => prefisso + tipo + "_" + k;
  return {
    getItem: k => localStorage.getItem(chiave(k)) ?? localStorage.getItem(k),
    setItem: (k, v) => localStorage.setItem(chiave(k), v),
  };
}
export const profiloTavole = (tipo, modo) => tipo + (modo === "nastro" ? "Nastro" : "");

export function telecomando() {
  const p = leggi("telecomando") || {};
  return { attivo: p.attivo !== false, inverti: p.inverti === true, manga: p.manga !== false,
    verticale: p.verticale !== false, passo: [70,80,90,100].includes(p.passo) ? p.passo : 90,
    bordo: [6,12,20].includes(p.bordo) ? p.bordo : 12 };
}
export const salvaTelecomando = p => salva("telecomando", p);

export function direzioneBordo(x, larghezza, { rtl = false, verticale = false } = {}, p = telecomando()) {
  if (!p.attivo || (verticale && !p.verticale) || !Number.isFinite(x) || !(larghezza > 0) || x < 0 || x > larghezza) return 0;
  const zona = larghezza * p.bordo / 100;
  const lato = x <= zona ? -1 : x >= larghezza - zona ? 1 : 0;
  return lato && (p.inverti !== (rtl && p.manga)) ? -lato : lato;
}

export function scorriSchermo(box, dir, p = telecomando()) {
  if (!box || !dir || !box.clientHeight) return false;
  const spazio = dir > 0 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
  if (spazio < 1) return false;
  box.scrollBy({top: dir * box.clientHeight * p.passo / 100,
    behavior: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
  return true;
}
