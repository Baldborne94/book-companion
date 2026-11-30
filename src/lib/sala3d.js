// LA SCENA DELLA SALA: disegna la pianta di `sala.js` e ci fa camminare.
// Qui non si decide niente sui libri: reparti, ripiani e collisioni sono
// di là, dove un test li raggiunge. Tutto è costruito dal codice (niente
// modelli né immagini da scaricare): la sala si apre anche senza rete.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  QuadraticBezierCurve3,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { impagina, FIRMA_DEL_RETRO } from "./retroSala.js";
import { toccoBreve } from "./levetta.js";
import { risoluzioneDiPartenza, risoluzioneRicordata, ricordaRisoluzione, prossimaRisoluzione, FINESTRA as FINESTRA_RISOLUZIONE } from "./risoluzioneSala.js";
import {
  SCAFFALE,
  NAVATA,
  ALTEZZA_PIANO,
  OCCHI,
  ACCOVACCIATO,
  VISTA,
  VISTA_STRETTA,
  CUOI,
  muovi,
  nelMondo,
  postoDelLibro,
  quotaRipiano,
  scrittaDelDorso,
  righeDelCartiglio,
  targhetteDi,
  scrittaDellaTarghetta,
  targheDelleSaghe,
  scrittaDellaTarga,
  etichettaDelPuntato,
  COSA_TARGA,
  SU_DAI_DORSI,
  STANZA,
  posaSullArco,
  angoloDellArco,
  ALBERO,
  ALTO_SHOJI,
  TRAVE_SHOJI,
  ALTO_BOISERIE,
  CAMINO,
  FOCOLARE,
  NOMI_DELLE_STANZE,
  portaToccata,
} from "./sala.js";

// pixel per metro delle scritte: a un passo dallo scaffale uno schermo da
// 1080 righe mostra circa mille pixel per metro, di più sarebbe sprecato
const FITTO = 1024;
// quanti scaffali hanno le scritte insieme: ognuno è una tela da nove mega
const SCRITTI = 6;
const SCRITTI_A_DITO = 4;
const VISTA_SCRITTE = 7;
const BRACCIO = 2.6;
const PASSO = 2.3;
const CORSA = 4.4;
const SENSO = 0.0022;
// quanto si gira con le frecce, in radianti al secondo: un giro in tre secondi
const GIRO = 2.1;
// quanto si alza lo sguardo con la levetta di destra spinta tutta, al secondo
const ALZA = 1.2;
const SALTO = 350;
const PAGINA = "#d9cdb2";

const dolce = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const tra = (v, a, b) => Math.min(b, Math.max(a, v));

function caso(semeIniziale) {
  let a = semeIniziale >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tela(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function trama(c, ripeti = true) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (ripeti) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

function tramaLegno() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(7);
  g.fillStyle = "#6a4a30";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = r() * 256;
    g.fillStyle = `rgba(${r() < 0.5 ? "30,18,8" : "150,110,70"},${0.05 + r() * 0.1})`;
    g.fillRect(x, 0, 1 + r() * 3, 256);
  }
  return trama(c);
}

function tramaPavimento() {
  const c = tela(512, 512);
  const g = c.getContext("2d");
  const r = caso(11);
  const asse = 64;
  for (let riga = 0; riga < 8; riga++) {
    let x = -r() * 200;
    while (x < 512) {
      const lungo = 140 + r() * 160;
      const v = 52 + r() * 22;
      g.fillStyle = `rgb(${v + 22},${v},${v - 18})`;
      g.fillRect(x, riga * asse, lungo, asse);
      g.fillStyle = "rgba(10,6,3,0.55)";
      g.fillRect(x, riga * asse, 2, asse);
      x += lungo;
    }
    g.fillStyle = "rgba(10,6,3,0.6)";
    g.fillRect(0, riga * asse, 512, 2);
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.07})`;
    g.fillRect(r() * 512, r() * 512, 20 + r() * 60, 1);
  }
  return trama(c);
}

function tramaMuro() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(23);
  g.fillStyle = "#7d7468";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,240,220"},${r() * 0.05})`;
    g.fillRect(r() * 256, r() * 256, 2 + r() * 10, 2 + r() * 10);
  }
  return trama(c);
}

function tramaTappeto(accento) {
  const c = tela(128, 256);
  const g = c.getContext("2d");
  g.fillStyle = "#4a1420";
  g.fillRect(0, 0, 128, 256);
  g.strokeStyle = accento;
  g.globalAlpha = 0.75;
  g.lineWidth = 3;
  g.strokeRect(9, -8, 110, 272);
  g.lineWidth = 1;
  g.strokeRect(16, -8, 96, 272);
  g.globalAlpha = 0.35;
  for (let y = 0; y < 256; y += 64) {
    g.beginPath();
    g.moveTo(64, y + 8);
    g.lineTo(92, y + 32);
    g.lineTo(64, y + 56);
    g.lineTo(36, y + 32);
    g.closePath();
    g.stroke();
  }
  return trama(c);
}

function tramaAlone() {
  const c = tela(128, 128);
  const g = c.getContext("2d");
  const s = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  s.addColorStop(0, "rgba(255,236,190,1)");
  s.addColorStop(0.18, "rgba(255,190,110,0.75)");
  s.addColorStop(0.5, "rgba(255,140,60,0.18)");
  s.addColorStop(1, "rgba(255,120,40,0)");
  g.fillStyle = s;
  g.fillRect(0, 0, 128, 128);
  return trama(c, false);
}

function tramaFinestra(arcano) {
  const c = tela(256, 384);
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 384);
  g.beginPath();
  g.moveTo(8, 384);
  g.lineTo(8, 128);
  g.arc(128, 128, 120, Math.PI, 0);
  g.lineTo(248, 384);
  g.closePath();
  g.save();
  g.clip();
  const s = g.createLinearGradient(0, 0, 0, 384);
  s.addColorStop(0, "#dfe6ff");
  s.addColorStop(0.45, arcano);
  s.addColorStop(1, "#1b1838");
  g.fillStyle = s;
  g.fillRect(0, 0, 256, 384);
  g.fillStyle = "#07060d";
  for (const x of [84, 170]) g.fillRect(x - 3, 0, 6, 384);
  for (const y of [128, 214, 300]) g.fillRect(0, y - 3, 256, 6);
  g.restore();
  return trama(c, false);
}

// LA VETRATA: una lancetta gotica di vetri colorati legati in piombo, coi
// colori del tema e il blu della notte
function tramaVetrata(accento, arcano, seme = 3) {
  const c = tela(256, 512);
  const g = c.getContext("2d");
  const r = caso(seme);
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 512);
  g.beginPath();
  g.moveTo(10, 512);
  g.lineTo(10, 170);
  g.quadraticCurveTo(10, 40, 128, 6);
  g.quadraticCurveTo(246, 40, 246, 170);
  g.lineTo(246, 512);
  g.closePath();
  g.save();
  g.clip();
  const vetri = [arcano, "#2c3e8f", "#7a1f2b", accento, "#1f5c4a", "#3b2a6e", "#9a6b1f"];
  for (let y = 0; y < 512; y += 32) {
    for (let x = (y / 32) % 2 ? -16 : 0; x < 256; x += 32) {
      g.fillStyle = vetri[Math.floor(r() * vetri.length)];
      g.globalAlpha = 0.55 + r() * 0.45;
      g.beginPath();
      g.moveTo(x + 16, y);
      g.lineTo(x + 32, y + 16);
      g.lineTo(x + 16, y + 32);
      g.lineTo(x, y + 16);
      g.closePath();
      g.fill();
    }
  }
  g.globalAlpha = 1;
  g.strokeStyle = "#0a0810";
  g.lineWidth = 3;
  for (let y = -256; y < 512; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + 256);
    g.moveTo(256, y);
    g.lineTo(0, y + 256);
    g.stroke();
  }
  // la stella del tema al centro
  g.fillStyle = accento;
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const q = k % 2 ? 9 : 34;
    g.lineTo(128 + Math.cos(a) * q, 150 + Math.sin(a) * q);
  }
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = "#16110c";
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(10, 512);
  g.lineTo(10, 170);
  g.quadraticCurveTo(10, 40, 128, 6);
  g.quadraticCurveTo(246, 40, 246, 170);
  g.lineTo(246, 512);
  g.stroke();
  for (const x of [92, 164]) g.fillRect(x - 3, 150, 6, 362);
  return trama(c, false);
}

// il soffitto è un cielo di notte: le stelline ✦ sono quelle dell'app
function tramaCielo(fondo, accento, arcano) {
  const c = tela(1024, 1024);
  const g = c.getContext("2d");
  const r = caso(97);
  const s = g.createRadialGradient(512, 512, 60, 512, 512, 720);
  s.addColorStop(0, "#1c1840");
  s.addColorStop(0.6, "#100d26");
  s.addColorStop(1, fondo);
  g.fillStyle = s;
  g.fillRect(0, 0, 1024, 1024);
  g.globalAlpha = 0.1;
  for (let i = 0; i < 5; i++) {
    const n = g.createRadialGradient(r() * 1024, r() * 1024, 0, r() * 1024, r() * 1024, 260 + r() * 200);
    n.addColorStop(0, arcano);
    n.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = n;
    g.fillRect(0, 0, 1024, 1024);
  }
  for (let i = 0; i < 620; i++) {
    g.globalAlpha = 0.25 + r() * 0.7;
    g.fillStyle = r() < 0.85 ? "#f1ecff" : accento;
    const d = r() < 0.9 ? 1 + r() * 1.4 : 2.4 + r() * 1.4;
    g.fillRect(r() * 1024, r() * 1024, d, d);
  }
  const stella = (x, y, raggio) => {
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const q = k % 2 ? raggio * 0.22 : raggio;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    g.fill();
  };
  g.fillStyle = accento;
  const punti = [];
  for (let i = 0; i < 34; i++) {
    const x = 40 + r() * 944;
    const y = 40 + r() * 944;
    g.globalAlpha = 0.55 + r() * 0.45;
    stella(x, y, 5 + r() * 9);
    punti.push([x, y]);
  }
  // qualche costellazione: le stelle vicine unite da un filo
  g.strokeStyle = accento;
  g.lineWidth = 1;
  g.globalAlpha = 0.28;
  for (let i = 0; i + 3 < punti.length; i += 5) {
    const gruppo = punti.slice(i, i + 4).sort((a, b) => a[0] - b[0]);
    g.beginPath();
    gruppo.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  return trama(c);
}

// lo stendardo: il viola e l'oro del tema, la stella e il libro aperto
function tramaStendardo(accento, arcano) {
  const c = tela(256, 640);
  const g = c.getContext("2d");
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(256, 0);
  g.lineTo(256, 560);
  g.lineTo(128, 640);
  g.lineTo(0, 560);
  g.closePath();
  g.save();
  g.clip();
  const s = g.createLinearGradient(0, 0, 0, 640);
  s.addColorStop(0, "#2a1f4d");
  s.addColorStop(1, "#150f2c");
  g.fillStyle = s;
  g.fillRect(0, 0, 256, 640);
  g.globalAlpha = 0.25;
  g.fillStyle = arcano;
  g.fillRect(0, 0, 256, 640);
  g.globalAlpha = 1;
  g.strokeStyle = accento;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(14, 552);
  g.lineTo(128, 622);
  g.lineTo(242, 552);
  g.lineTo(242, 0);
  g.stroke();
  g.fillStyle = accento;
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const q = k % 2 ? 13 : 58;
    g.lineTo(128 + Math.cos(a) * q, 170 + Math.sin(a) * q);
  }
  g.closePath();
  g.fill();
  // il libro aperto
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(128, 330);
  g.quadraticCurveTo(90, 300, 48, 318);
  g.lineTo(48, 400);
  g.quadraticCurveTo(90, 382, 128, 412);
  g.quadraticCurveTo(166, 382, 208, 400);
  g.lineTo(208, 318);
  g.quadraticCurveTo(166, 300, 128, 330);
  g.lineTo(128, 412);
  g.stroke();
  g.globalAlpha = 0.6;
  for (const [x, y, q] of [[70, 90, 9], [190, 110, 7], [64, 480, 8], [196, 470, 10], [128, 520, 6]]) {
    g.beginPath();
    g.arc(x, y, q / 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  return trama(c, false);
}

// ---- la stanza di Warhammer: due meta', due temi ---------------------------
// (scelto dal lettore: «due temi e un divisorio»). Niente figure disegnate
// dal codice («le icone sono ridicole»): gli emblemi e i poster sono le
// immagini che il lettore sceglie dal suo dispositivo, e dove non ne ha
// scelte restano il panno, il metallo e il nome.
const ORO = "#d9b25e";
export const TEMI_WARHAMMER = {
  // il 40K a sinistra: rosso, oro e nero, gotico imperiale, luce di forgia
  // (`luce`: il chiarore che riempie la meta')
  [-1]: { luce: "#c2412a", panno: ["#7a1712", "#360806"], metallo: ORO, muro: "#8a4a3c", pietra: "#8a6a62", legno: [0.5, 0.3, 0.27], fuoco: "#ff5a1f", brace: "#ff6a1f" },
  // il Fantasy a destra: verde, bronzo e pietra, legno scuro, torce
  [1]: { luce: "#5f9c5a", panno: ["#2c5a34", "#0e2615"], metallo: "#c08a4a", muro: "#6f7a62", pietra: "#8c917c", legno: [0.3, 0.29, 0.2], fuoco: "#ffc46a", brace: "#cfe08a" },
};
export const temaDelLato = (x) => TEMI_WARHAMMER[x < 0 ? -1 : 1];

// ---- la stanza dei Manga: una biblioteca giapponese di notte --------------
// (scelta del lettore: shoji di carta con le grate di legno chiaro, tatami,
// lanterne di carta rosse, petali di ciliegio, la luna dietro la finestra di
// carta; tutto disegnato qui, nessuna immagine)
export const TEMA_MANGA = { nome: "Manga", emblema: "emmanga", opaco: true, luce: "#ffb070", panno: ["#2b3d70", "#131a36"], metallo: "#3a2416", muro: "#7a6a58", pietra: "#5c3b22", legno: [0.78, 0.64, 0.46], fuoco: "#ff9a5a", brace: "#f7b6c8" };
// LA SALA DEI LIBRI: la biblioteca del vecchio mago (il lettore: «qualcosa
// che ricordi una libreria antica dove Gandalf si metterebbe a leggere le sue
// opere preferite»): legno scuro di noce, boiserie, ottone, il camino in
// fondo, la luce calda delle candele, panni color notte
export const TEMA_LIBRI = { nome: "Libri", emblema: "emlibri", luce: "#ffa850", panno: ["#3a2a5c", "#171030"], metallo: "#b8924e", muro: "#5a4230", pietra: "#4a3020", legno: [0.46, 0.31, 0.2], fuoco: "#ff8a3a", brace: "#ffc070" };
// LA FUMETTERIA: un negozio americano di fumetti (scelto dal lettore):
// mattoni, pavimento a scacchi, scaffali neri, tubi al neon sul soffitto,
// l'insegna al neon in fondo, i colori dei fumetti sui panni
export const TEMA_FUMETTI = { nome: "Fumetti", emblema: "emfumetti", opaco: true, luce: "#f2f4ff", panno: ["#d22a2a", "#8e1a1a"], metallo: "#f5c518", cornice: "#151518", muro: "#8a3a2a", pietra: "#26262c", legno: [0.3, 0.3, 0.34], fuoco: "#ff3d8a", brace: "#5ee0ff" };

// ---- la stanza di Warhammer piu' ricca (il lettore: «rendiamola più
// ricca»): le trame delle due meta', tutte disegnate qui, senza figure

// il pavimento del 40K: piastre di ferro a grata, coi rivetti
function tramaGrata() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  g.fillStyle = "#1c1a1a";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const x = i * 128;
      const y = j * 128;
      g.fillStyle = "#3a3634";
      g.fillRect(x + 4, y + 4, 120, 120);
      // la grata: maglie a rombo scure
      g.fillStyle = "#121010";
      for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) g.fillRect(x + 14 + a * 15, y + 14 + b * 15, 9, 9);
      g.fillStyle = "#6a625a";
      for (const [dx, dy] of [[10, 10], [118, 10], [10, 118], [118, 118]]) {
        g.beginPath();
        g.arc(x + dx, y + dy, 3, 0, Math.PI * 2);
        g.fill();
      }
    }
  return trama(c);
}

// lo zoccolo del 40K: piastre rivettate, con le loro macchie di ruggine
function tramaPiastre() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(41);
  g.fillStyle = "#26211f";
  g.fillRect(0, 0, 256, 256);
  for (const x of [0, 128]) {
    g.fillStyle = "#3e3632";
    g.fillRect(x + 3, 22, 122, 230);
    g.fillStyle = "rgba(255,230,200,0.08)";
    g.fillRect(x + 3, 22, 122, 4);
    g.fillStyle = "#7a6c60";
    for (let y = 34; y < 250; y += 36) for (const dx of [12, 116]) {
      g.beginPath();
      g.arc(x + dx, y, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? "110,50,20" : "0,0,0"},${0.08 + r() * 0.12})`;
      g.fillRect(x + 10 + r() * 100, 30 + r() * 200, 4 + r() * 18, 6 + r() * 30);
    }
  }
  g.fillStyle = "#14110f";
  g.fillRect(0, 0, 256, 18);
  return trama(c);
}

// il pavimento del Fantasy: lastre di pietra irregolari
function tramaLastre() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(53);
  g.fillStyle = "#2a2622";
  g.fillRect(0, 0, 256, 256);
  const righe = [0, 70, 150, 256];
  for (let k = 0; k < 3; k++) {
    let x = -r() * 60;
    while (x < 256) {
      const w = 60 + r() * 70;
      const v = 78 + r() * 26;
      g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
      g.fillRect(x + 3, righe[k] + 3, w - 6, righe[k + 1] - righe[k] - 6);
      for (let i = 0; i < 30; i++) {
        g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,240,220"},${r() * 0.06})`;
        g.fillRect(x + r() * w, righe[k] + r() * (righe[k + 1] - righe[k]), 3 + r() * 9, 2 + r() * 6);
      }
      x += w;
    }
  }
  return trama(c);
}

// la mappa del tavolo da guerra: pergamena, terre a macchia, fiumi, boschi,
// una griglia e i confini a puntini
function tramaMappa() {
  const c = tela(512, 1024);
  const g = c.getContext("2d");
  const r = caso(61);
  g.fillStyle = "#cdb88a";
  g.fillRect(0, 0, 512, 1024);
  g.fillStyle = "rgba(90,60,30,0.18)";
  for (let i = 0; i < 60; i++) g.fillRect(r() * 512, r() * 1024, 20 + r() * 60, 10 + r() * 30);
  // il mare a sinistra, la terra a destra
  g.fillStyle = "#8aa0a0";
  g.beginPath();
  g.moveTo(0, 0);
  for (let y = 0; y <= 1024; y += 32) g.lineTo(110 + Math.sin(y / 90) * 50 + r() * 30, y);
  g.lineTo(0, 1024);
  g.closePath();
  g.fill();
  g.strokeStyle = "#4a3a24";
  g.lineWidth = 2;
  g.stroke();
  // i fiumi
  g.strokeStyle = "#5a7a88";
  g.lineWidth = 3;
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    let x = 512;
    let y = 150 + k * 300 + r() * 80;
    g.moveTo(x, y);
    while (x > 160) {
      x -= 20 + r() * 20;
      y += (r() - 0.5) * 40;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // i boschi a puntini, le colline ad archetti
  g.fillStyle = "#4e6a38";
  for (let i = 0; i < 260; i++) {
    const x = 200 + r() * 300;
    const y = r() * 1024;
    g.beginPath();
    g.arc(x, y, 3 + r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "#6a4a2a";
  g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const x = 220 + r() * 270;
    const y = r() * 1024;
    g.beginPath();
    g.arc(x, y, 10, Math.PI, 0);
    g.stroke();
  }
  // la griglia e i confini
  g.strokeStyle = "rgba(60,40,20,0.25)";
  g.lineWidth = 1;
  for (let x = 0; x <= 512; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 1024);
    g.stroke();
  }
  for (let y = 0; y <= 1024; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  g.strokeStyle = "#8a1e1e";
  g.setLineDash([6, 6]);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(180, 520);
  for (let x = 180; x < 512; x += 30) g.lineTo(x, 520 + Math.sin(x / 40) * 40);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = "#4a3a24";
  g.lineWidth = 8;
  g.strokeRect(4, 4, 504, 1016);
  return trama(c, false);
}

// lo schermo verde di una console del Mechanicus: righe di cifre che scorrono
function tramaSchermo() {
  const c = tela(128, 256);
  const g = c.getContext("2d");
  const r = caso(71);
  g.fillStyle = "#031408";
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = "#4dff7a";
  g.font = "10px monospace";
  for (let y = 10; y < 256; y += 11) {
    let riga = "";
    const n = 4 + Math.floor(r() * 14);
    for (let k = 0; k < n; k++) riga += r() < 0.15 ? " " : "0123456789ABCDEF+-:"[Math.floor(r() * 19)];
    g.globalAlpha = 0.45 + r() * 0.55;
    g.fillText(riga, 6, y);
  }
  g.globalAlpha = 1;
  const t = trama(c);
  return t;
}

// uno stemma da scudo: due colori e una partizione (palo, fascia, inquartato,
// banda, scaglione), col bordo di metallo
const SMALTI = [["#8a1e1e", "#e2c86a"], ["#1f3f7a", "#e8e0cc"], ["#2f5a2a", "#e2c86a"], ["#141414", "#c8c8c0"], ["#6a1e6a", "#e8e0cc"], ["#c86a1e", "#1a1a1a"]];
function tramaStemma(k) {
  const c = tela(128, 128);
  const g = c.getContext("2d");
  const [a, b] = SMALTI[k % SMALTI.length];
  g.save();
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = a;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = b;
  const forma = Math.floor(k / SMALTI.length + k) % 5;
  if (forma === 0) g.fillRect(64, 0, 64, 128);
  else if (forma === 1) g.fillRect(0, 44, 128, 40);
  else if (forma === 2) {
    g.fillRect(64, 0, 64, 64);
    g.fillRect(0, 64, 64, 64);
  } else if (forma === 3) {
    g.beginPath();
    g.moveTo(0, 20);
    g.lineTo(20, 0);
    g.lineTo(128, 108);
    g.lineTo(108, 128);
    g.closePath();
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(0, 110);
    g.lineTo(64, 40);
    g.lineTo(128, 110);
    g.lineTo(128, 80);
    g.lineTo(64, 10);
    g.lineTo(0, 80);
    g.closePath();
    g.fill();
  }
  g.restore();
  g.strokeStyle = "#8a6a3a";
  g.lineWidth = 8;
  g.beginPath();
  g.arc(64, 64, 59, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#b08a4a";
  g.beginPath();
  g.arc(64, 64, 9, 0, Math.PI * 2);
  g.fill();
  return trama(c, false);
}

// uno sbuffo di fumo: bianco morbido, che il colore del materiale tinge
function tramaFumo() {
  const c = tela(64, 64);
  const g = c.getContext("2d");
  const s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  s.addColorStop(0, "rgba(255,255,255,0.55)");
  s.addColorStop(0.5, "rgba(255,255,255,0.22)");
  s.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
  return trama(c, false);
}

// la boiserie: pannelli di noce col bordo in rilievo e il corrimano sopra
function tramaBoiserie() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(5);
  g.fillStyle = "#3a2516";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "20,10,4" : "120,80,46"},${0.05 + r() * 0.08})`;
    g.fillRect(0, r() * 256, 256, 1 + r() * 2);
  }
  // il pannello: luce in alto a sinistra, ombra in basso a destra
  g.fillStyle = "#4a3020";
  g.fillRect(28, 40, 200, 186);
  g.fillStyle = "rgba(255,220,170,0.18)";
  g.fillRect(28, 40, 200, 6);
  g.fillRect(28, 40, 6, 186);
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(28, 220, 200, 6);
  g.fillRect(222, 40, 6, 186);
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.lineWidth = 2;
  g.strokeRect(44, 56, 168, 154);
  // il corrimano
  g.fillStyle = "#2a1a0e";
  g.fillRect(0, 0, 256, 18);
  g.fillStyle = "rgba(255,210,150,0.2)";
  g.fillRect(0, 0, 256, 3);
  return trama(c);
}

// i mattoni della fumetteria, a corsi sfalsati
function tramaMattoni() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(17);
  g.fillStyle = "#3a2a24";
  g.fillRect(0, 0, 256, 256);
  const alto = 32;
  for (let riga = 0; riga < 8; riga++) {
    const da = riga % 2 ? -32 : 0;
    for (let x = da; x < 256; x += 64) {
      const v = 0.8 + r() * 0.35;
      g.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(62 * v)},${Math.round(44 * v)})`;
      g.fillRect(x + 3, riga * alto + 3, 58, alto - 6);
      g.fillStyle = `rgba(0,0,0,${r() * 0.18})`;
      g.fillRect(x + 3 + r() * 40, riga * alto + 3 + r() * 18, 6 + r() * 14, 3 + r() * 6);
    }
  }
  return trama(c);
}

// il pavimento a scacchi bianchi e neri, un po' consumato
function tramaScacchi() {
  const c = tela(256, 256);
  const g = c.getContext("2d");
  const r = caso(29);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? "#1a1a1e" : "#e4e0d6";
      g.fillRect(i * 128, j * 128, 128, 128);
    }
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${r() * 0.05})`;
    g.fillRect(r() * 256, r() * 256, 4 + r() * 20, 1 + r() * 3);
  }
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.lineWidth = 2;
  for (const k of [0, 128]) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k, 256);
    g.moveTo(0, k);
    g.lineTo(256, k);
    g.stroke();
  }
  return trama(c);
}

// L'INSEGNA AL NEON della fumetteria: il nome della stanza in tubi rosa,
// dentro un riquadro azzurro, col bagliore attorno
function tramaNeon(nome, carattere) {
  const c = tela(720, 240);
  const g = c.getContext("2d");
  g.clearRect(0, 0, 720, 240);
  g.lineJoin = "round";
  const tubo = (disegna, colore) => {
    for (const [blur, larg, alfa] of [[28, 10, 0.55], [12, 6, 0.85], [0, 3, 1]]) {
      g.shadowColor = colore;
      g.shadowBlur = blur;
      g.globalAlpha = alfa;
      g.lineWidth = larg;
      g.strokeStyle = blur ? colore : "#ffffff";
      disegna();
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
  };
  tubo(() => {
    g.beginPath();
    g.roundRect(26, 26, 668, 188, 30);
    g.stroke();
  }, "#3fd8ff");
  const { righe, corpo } = righeDelNome(g, nome.toUpperCase(), carattere, 560, { da: 120, a: 40, max: 1 });
  g.textAlign = "center";
  g.textBaseline = "middle";
  tubo(() => g.strokeText(righe[0] || "", 360, 124), "#ff3d9a");
  return trama(c, false);
}

// lo shoji: carta chiara con le fibre, la grata di legno, lo zoccolo pieno
function tramaShoji() {
  const c = tela(256, 512);
  const g = c.getContext("2d");
  g.fillStyle = "#ece2c8";
  g.fillRect(0, 0, 256, 512);
  const r = caso(7);
  g.globalAlpha = 0.08;
  g.strokeStyle = "#8a7a5a";
  for (let i = 0; i < 160; i++) {
    const x = r() * 256;
    const y = r() * 400;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 30);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = "#5a3e26";
  g.fillRect(0, 410, 256, 102);
  g.fillStyle = "#3a2716";
  for (const x of [0, 248]) g.fillRect(x, 0, 8, 512);
  g.fillRect(0, 0, 256, 8);
  g.fillRect(0, 404, 256, 10);
  for (const x of [64, 128, 192]) g.fillRect(x - 2.5, 0, 5, 404);
  for (let k = 1; k < 6; k++) g.fillRect(0, (k * 404) / 6 - 2.5, 256, 5);
  return trama(c);
}

// il tatami: paglia intrecciata, il bordo di stoffa scura
function tramaTatami() {
  const c = tela(512, 512);
  const g = c.getContext("2d");
  const r = caso(11);
  // due stuoie per il lungo e due per il largo, a spina
  const stuoia = (x, y, w, h, perLargo) => {
    g.fillStyle = "#a9a46a";
    g.fillRect(x, y, w, h);
    g.strokeStyle = "#8a864f";
    g.lineWidth = 1.5;
    for (let k = 0; k < (perLargo ? h : w); k += 5) {
      g.globalAlpha = 0.35 + r() * 0.3;
      g.beginPath();
      if (perLargo) {
        g.moveTo(x, y + k);
        g.lineTo(x + w, y + k);
      } else {
        g.moveTo(x + k, y);
        g.lineTo(x + k, y + h);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "#1e2216";
    g.lineWidth = 10;
    g.strokeRect(x + 5, y + 5, w - 10, h - 10);
  };
  stuoia(0, 0, 256, 512, true);
  stuoia(256, 0, 256, 256, false);
  stuoia(256, 256, 256, 256, false);
  return trama(c);
}

// la finestra tonda di carta, e dietro la luna
function tramaFinestraTonda() {
  const c = tela(256, 384);
  const g = c.getContext("2d");
  const cx = 128;
  const cy = 192;
  const raggio = 118;
  g.save();
  g.beginPath();
  g.arc(cx, cy, raggio, 0, Math.PI * 2);
  g.clip();
  const notte = g.createRadialGradient(150, 150, 10, cx, cy, raggio);
  notte.addColorStop(0, "#fff4dc");
  notte.addColorStop(0.28, "#e8dcc0");
  notte.addColorStop(1, "#7d7a8c");
  g.fillStyle = notte;
  g.fillRect(0, 0, 256, 384);
  g.fillStyle = "#3a2716";
  for (const x of [84, 172]) g.fillRect(x - 2, 0, 4, 384);
  for (const y of [130, 254]) g.fillRect(0, y - 2, 256, 4);
  g.restore();
  g.strokeStyle = "#3a2716";
  g.lineWidth = 12;
  g.beginPath();
  g.arc(cx, cy, raggio, 0, Math.PI * 2);
  g.stroke();
  return trama(c, false);
}

// un'immagine intera dentro un riquadro, centrata (le proporzioni sue)
function dentro(g, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const k = Math.min(w / iw, h / ih);
  g.drawImage(img, x + (w - iw * k) / 2, y + (h - ih * k) / 2, iw * k, ih * k);
}

// il nome in maiuscolo, su piu' righe se serve, dentro una larghezza
function righeDelNome(g, nome, carattere, largo, { da = 34, a = 16, max = 4 } = {}) {
  const parole = String(nome || "").toUpperCase().split(/\s+/).filter(Boolean);
  let corpo = da;
  let righe = [];
  for (; corpo >= a; corpo -= 2) {
    g.font = `600 ${corpo}px ${carattere}`;
    righe = [];
    let riga = "";
    for (const w of parole) {
      const prova = riga ? `${riga} ${w}` : w;
      if (g.measureText(prova).width <= largo) riga = prova;
      else {
        if (riga) righe.push(riga);
        riga = w;
      }
    }
    if (riga) righe.push(riga);
    if (righe.length <= max && righe.every((r) => g.measureText(r).width <= largo)) break;
  }
  return { righe, corpo };
}

// LO STENDARDO DI UNA SERIE O DI UNA META': il panno del suo tema, il bordo
// di metallo, in alto l'emblema scelto dal lettore (se c'e') e il nome
function tramaStendardoSerie(nome, carattere, tema, emblema = null) {
  const c = tela(256, 640);
  const g = c.getContext("2d");
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(256, 0);
  g.lineTo(256, 560);
  g.lineTo(128, 640);
  g.lineTo(0, 560);
  g.closePath();
  g.save();
  g.clip();
  const s = g.createLinearGradient(0, 0, 0, 640);
  s.addColorStop(0, tema.panno[0]);
  s.addColorStop(1, tema.panno[1]);
  g.fillStyle = s;
  g.fillRect(0, 0, 256, 640);
  g.strokeStyle = tema.metallo;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(14, 552);
  g.lineTo(128, 622);
  g.lineTo(242, 552);
  g.lineTo(242, 0);
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(26, 0);
  g.lineTo(26, 544);
  g.lineTo(128, 606);
  g.lineTo(230, 544);
  g.lineTo(230, 0);
  g.stroke();
  // senza nome l'emblema prende tutto il panno
  if (emblema) dentro(g, emblema, 40, 40, 176, nome ? 200 : 480);
  const { righe, corpo } = righeDelNome(g, nome, carattere, 190);
  g.fillStyle = tema.metallo;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const centro = emblema ? 400 : 300;
  righe.forEach((r, i) => g.fillText(r, 128, centro + (i - (righe.length - 1) / 2) * corpo * 1.15));
  g.restore();
  return trama(c, false);
}

// L'INSEGNA DI UNA META', ai lati del divisorio: una lastra scura col bordo
// del suo metallo e il nome
function tramaInsegna(nome, carattere, tema) {
  const c = tela(680, 200);
  const g = c.getContext("2d");
  g.fillStyle = "#0d0907";
  g.fillRect(0, 0, 680, 200);
  g.strokeStyle = tema.metallo;
  g.lineWidth = 10;
  g.strokeRect(8, 8, 664, 184);
  g.lineWidth = 3;
  g.strokeRect(24, 24, 632, 152);
  const { righe, corpo } = righeDelNome(g, nome, carattere, 600, { da: 70, a: 30, max: 2 });
  g.fillStyle = tema.metallo;
  g.textAlign = "center";
  g.textBaseline = "middle";
  righe.forEach((r, i) => g.fillText(r, 340, 100 + (i - (righe.length - 1) / 2) * corpo * 1.1));
  return trama(c, false);
}

// LA PORTA fra le due stanze: un arco a sesto acuto aperto su una luce,
// rossa verso Warhammer e d'ambra verso la biblioteca, e il nome sopra
function tramaPorta(verso) {
  const c = tela(256, 512);
  const g = c.getContext("2d");
  const rossa = verso === "warhammer";
  // verso la stanza dei Manga la luce calda delle lanterne, dietro la carta
  const carta = verso === "manga";
  g.beginPath();
  g.moveTo(20, 512);
  g.lineTo(20, 170);
  g.quadraticCurveTo(20, 40, 128, 10);
  g.quadraticCurveTo(236, 40, 236, 170);
  g.lineTo(236, 512);
  g.closePath();
  g.save();
  g.clip();
  const luce = g.createRadialGradient(128, 300, 10, 128, 300, 300);
  luce.addColorStop(0, rossa ? "#ff6a2a" : carta ? "#ffe2b8" : "#ffd59a");
  luce.addColorStop(0.45, rossa ? "#7a1208" : carta ? "#c0462e" : "#8a5a24");
  luce.addColorStop(1, rossa ? "#120302" : carta ? "#1a0808" : "#1a0f06");
  g.fillStyle = luce;
  g.fillRect(0, 0, 256, 512);
  if (carta) {
    // la grata dello shoji, controluce
    g.fillStyle = "rgba(40,20,12,0.75)";
    for (const x of [77, 128, 179]) g.fillRect(x - 3, 0, 6, 512);
    for (let y = 120; y < 512; y += 80) g.fillRect(0, y - 3, 256, 6);
  } else if (!rossa) {
    // un libro aperto, controluce: la porta della biblioteca
    g.fillStyle = "rgba(255,240,210,0.85)";
    g.beginPath();
    g.moveTo(128, 210);
    g.quadraticCurveTo(90, 190, 56, 200);
    g.lineTo(56, 260);
    g.quadraticCurveTo(90, 250, 128, 270);
    g.quadraticCurveTo(166, 250, 200, 260);
    g.lineTo(200, 200);
    g.quadraticCurveTo(166, 190, 128, 210);
    g.fill();
  }
  g.restore();
  g.strokeStyle = ORO;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(20, 512);
  g.lineTo(20, 170);
  g.quadraticCurveTo(20, 40, 128, 10);
  g.quadraticCurveTo(236, 40, 236, 170);
  g.lineTo(236, 512);
  g.stroke();
  // il nome non sta sulla soglia: sta sopra la porta, nell'insegna (il
  // lettore: «la scritta la terrei solo sopra»)
  return trama(c, false);
}

// LE SCRITTE DEI FUMETTI sui muri della fumetteria (`boom` nella pianta),
// come nei locali nerd che il lettore ha mandato: un'esplosione a punte, i
// puntini della stampa, la parola storta col bordo nero. Disegnate qui,
// col carattere senza grazie del sistema (niente da scaricare)
export const PAROLE_BOOM = ["BAM!", "POW!", "WOW!", "ZAP!", "BOOM!", "KRAK!"];
const FONDI_BOOM = [["#ffd21f", "#e8231f"], ["#2fb8ff", "#ffd21f"], ["#ff4fa0", "#ffffff"], ["#ffd21f", "#1f5fe8"]];
function tramaBoom(parola, n = 0) {
  const c = tela(512, 420);
  const g = c.getContext("2d");
  const [fondo, scritta] = FONDI_BOOM[n % FONDI_BOOM.length];
  const r = caso(17 + n * 7);
  const punte = 13;
  g.beginPath();
  for (let k = 0; k < punte * 2; k++) {
    const a = (k / (punte * 2)) * Math.PI * 2 - Math.PI / 2;
    const fuori = k % 2 === 0 ? 0.92 + r() * 0.08 : 0.62 + r() * 0.08;
    const x = 256 + Math.cos(a) * 248 * fuori;
    const y = 210 + Math.sin(a) * 202 * fuori;
    if (k) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
  g.fillStyle = fondo;
  g.fill();
  g.save();
  g.clip();
  // i puntini della stampa a retino
  g.fillStyle = "rgba(255,255,255,0.28)";
  for (let y = 8; y < 420; y += 18) for (let x = (y / 18) % 2 ? 17 : 8; x < 512; x += 18) {
    g.beginPath();
    g.arc(x, y, 4.2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  g.lineJoin = "round";
  g.lineWidth = 12;
  g.strokeStyle = "#111";
  g.stroke();
  g.save();
  g.translate(256, 214);
  g.rotate(-0.12);
  let corpo = 150;
  g.font = `italic 900 ${corpo}px sans-serif`;
  while (corpo > 40 && g.measureText(parola).width > 380) {
    corpo -= 6;
    g.font = `italic 900 ${corpo}px sans-serif`;
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = corpo * 0.14;
  g.strokeStyle = "#111";
  g.strokeText(parola, 6, 8);
  g.fillStyle = "#111";
  g.fillText(parola, 6, 8);
  g.strokeText(parola, 0, 0);
  g.fillStyle = scritta;
  g.fillText(parola, 0, 0);
  g.restore();
  return trama(c, false);
}

function tramaPagine() {
  const c = tela(256, 180);
  const g = c.getContext("2d");
  g.fillStyle = PAGINA;
  g.fillRect(0, 0, 256, 180);
  const r = caso(5);
  g.fillStyle = "rgba(60,45,30,0.55)";
  for (const x0 of [14, 140]) {
    for (let y = 18; y < 166; y += 9) g.fillRect(x0, y, 70 + r() * 32, 2);
  }
  g.fillStyle = "rgba(60,45,30,0.25)";
  g.fillRect(127, 0, 2, 180);
  return trama(c, false);
}

function tramaGlobo() {
  const c = tela(256, 128);
  const g = c.getContext("2d");
  const r = caso(61);
  g.fillStyle = "#b9a273";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "rgba(90,62,30,0.75)";
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.ellipse(r() * 256, 20 + r() * 88, 12 + r() * 30, 8 + r() * 18, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(50,35,15,0.4)";
  g.lineWidth = 1;
  for (let x = 0; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 128);
    g.stroke();
  }
  for (let y = 16; y < 128; y += 24) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  return trama(c);
}

// Un mucchio di facce che diventa una geometria sola: uno scaffale intero
// è una chiamata di disegno, non una per libro.
function mucchio() {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  const m = {
    facce: 0,
    faccia(vertici, n, colore, uvs) {
      const i = pos.length / 3;
      for (let k = 0; k < 4; k++) {
        pos.push(vertici[k][0], vertici[k][1], vertici[k][2]);
        nor.push(n[0], n[1], n[2]);
        col.push(colore.r, colore.g, colore.b);
        uv.push(uvs[k][0], uvs[k][1]);
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      m.facce += 1;
    },
    geometria() {
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
      g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
      g.setAttribute("color", new Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeBoundingSphere();
      g.computeBoundingBox();
      return g;
    },
  };
  return m;
}

const FACCE = {
  davanti: { n: [0, 0, 1], v: (a) => [[a.x0, a.y0, a.z1], [a.x1, a.y0, a.z1], [a.x1, a.y1, a.z1], [a.x0, a.y1, a.z1]], piano: (p) => [p[0], p[1]] },
  dietro: { n: [0, 0, -1], v: (a) => [[a.x1, a.y0, a.z0], [a.x0, a.y0, a.z0], [a.x0, a.y1, a.z0], [a.x1, a.y1, a.z0]], piano: (p) => [p[0], p[1]] },
  destra: { n: [1, 0, 0], v: (a) => [[a.x1, a.y0, a.z1], [a.x1, a.y0, a.z0], [a.x1, a.y1, a.z0], [a.x1, a.y1, a.z1]], piano: (p) => [p[2], p[1]] },
  sinistra: { n: [-1, 0, 0], v: (a) => [[a.x0, a.y0, a.z0], [a.x0, a.y0, a.z1], [a.x0, a.y1, a.z1], [a.x0, a.y1, a.z0]], piano: (p) => [p[2], p[1]] },
  sopra: { n: [0, 1, 0], v: (a) => [[a.x0, a.y1, a.z1], [a.x1, a.y1, a.z1], [a.x1, a.y1, a.z0], [a.x0, a.y1, a.z0]], piano: (p) => [p[0], p[2]] },
  sotto: { n: [0, -1, 0], v: (a) => [[a.x0, a.y0, a.z0], [a.x1, a.y0, a.z0], [a.x1, a.y0, a.z1], [a.x0, a.y0, a.z1]], piano: (p) => [p[0], p[2]] },
};

// una faccia di una scatola scritta nelle misure del modulo, posata nel mondo
function facciaModulo(m, modulo, quale, scatola, colore, uvDi) {
  const f = FACCE[quale];
  const s = modulo.giro ? -1 : 1;
  const locali = f.v(scatola);
  const mondo = locali.map((p) => {
    const w = nelMondo(modulo, p[0], p[1], p[2]);
    return [w.x, w.y, w.z];
  });
  m.faccia(mondo, [s * f.n[0], f.n[1], s * f.n[2]], colore, locali.map((p, k) => uvDi(p, mondo[k], f)));
}

const NERO_ATLANTE = [0.5, 0.012];

export function webglPossibile() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function creaSala(telaScena, p, { colori, carattere, copertina, poster, retro, immagini = {}, calmo = false, su = {}, statistiche = [], dito = false }) {
  // A DITO (il tablet del lettore) meno scaffali scritti insieme: ogni tela
  // di scritte pesa nove mega sulla sua scheda grafica
  const SCRITTI_QUI = dito ? SCRITTI_A_DITO : SCRITTI;
  // LA STANZA DI WARHAMMER ha i suoi colori: nero, rosso e oro, luce di forgia
  const wh = p.stanza === STANZA.warhammer;
  // E LA STANZA DEI MANGA i suoi: la notte, il legno, la carta, il rosso delle lanterne
  const mg = p.stanza === STANZA.manga;
  // la biblioteca del vecchio mago (i Libri) e la fumetteria (i Fumetti)
  const lb = p.stanza === STANZA.libri;
  const fu = p.stanza === STANZA.fumetti;
  // il tema di una stanza con un tema solo (in quella di Warhammer ogni meta' ha il suo)
  const tm = mg ? TEMA_MANGA : lb ? TEMA_LIBRI : fu ? TEMA_FUMETTI : null;
  const aTema = wh || !!tm;
  // LA ROTONDA D'INGRESSO: un muro tondo (`cerchio` della pianta) e la cupola
  const tondo = !!p.cerchio;
  if (wh) colori = { ...colori, fondo: "#0c0605", accento: ORO, arcano: "#a3241a" };
  if (mg) colori = { ...colori, fondo: "#0d0b12", accento: "#e8c27a", arcano: "#d8455a" };
  if (lb) colori = { ...colori, fondo: "#0e0906", accento: "#d9a95a", arcano: "#6a4aa8" };
  if (fu) colori = { ...colori, fondo: "#14121a", accento: "#f5c518", arcano: "#e0245e" };
  const temaQui = (x) => tm || temaDelLato(x);
  const rend = new WebGLRenderer({ canvas: telaScena, antialias: true, powerPreference: "high-performance" });
  // la risoluzione la sceglie la sala (`lib/risoluzioneSala.js`): parte
  // dallo schermo, o dal gradino che questa stanza aveva raggiunto
  let risoluzione = risoluzioneDiPartenza(window.devicePixelRatio || 1, risoluzioneRicordata(p.stanza));
  rend.setPixelRatio(risoluzione);
  rend.toneMapping = ACESFilmicToneMapping;
  rend.toneMappingExposure = 1.2;

  const fondo = new Color(colori.fondo).multiplyScalar(0.55);
  const scena = new Scene();
  scena.background = fondo;
  const lunga = p.confini.z1 - p.confini.z0;
  // nella stanza di Warhammer la nebbia e' piu' fitta, il fumo dei bracieri
  scena.fog = wh ? new Fog(fondo, 3, Math.max(14, lunga)) : new Fog(fondo, 5, Math.max(20, lunga * 1.3));

  const camera = new PerspectiveCamera(VISTA, 1, 0.05, 80);
  camera.rotation.order = "YXZ";
  scena.add(camera);

  let finita = false;
  const daButtare = [];
  const tieni = (x) => {
    daButtare.push(x);
    return x;
  };
  const anis = Math.min(4, rend.capabilities.getMaxAnisotropy());

  const mezzaNavata = NAVATA / 2;

  // ---- la stanza ----------------------------------------------------------
  const larga = p.confini.x1 - p.confini.x0;
  const zMezzo = (p.confini.z0 + p.confini.z1) / 2;
  const legno = tieni(tramaLegno());
  legno.anisotropy = anis;
  const assi = tieni(tramaPavimento());
  assi.anisotropy = anis;
  assi.repeat.set(larga / 2.4, lunga / 2.4);
  const intonaco = tieni(tramaMuro());

  const piano = (w, h, mat, x, y, z, rx, ry) => {
    const m = new Mesh(tieni(new PlaneGeometry(w, h)), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    scena.add(m);
    return m;
  };
  const muroDi = (tinta) => tieni(new MeshLambertMaterial({ map: intonaco, color: new Color(colori.fondo).lerp(new Color(tinta), 0.55) }));
  const SOFFITTO = p.soffitto;
  if (tondo) {
    // il pavimento tondo, a raggiera attorno all'albero; il muro tondo, e
    // sopra la cupola col cielo di notte
    const R = p.cerchio.r;
    assi.repeat.set((2 * R) / 2.4, (2 * R) / 2.4);
    const pavimento = new Mesh(tieni(new CircleGeometry(R, 72)), tieni(new MeshStandardMaterial({ map: assi, roughness: 0.62, metalness: 0 })));
    pavimento.rotation.x = -Math.PI / 2;
    scena.add(pavimento);
    for (const [da, a, y] of [[ALBERO.raggio + 0.25, ALBERO.raggio + 0.4, 0.004], [R - 1.2, R - 1.05, 0.004]]) {
      const anello = new Mesh(tieni(new RingGeometry(da, a, 72)), tieni(new MeshStandardMaterial({ color: new Color(colori.accento).multiplyScalar(0.7), roughness: 0.4, metalness: 0.6 })));
      anello.rotation.x = -Math.PI / 2;
      anello.position.y = y;
      scena.add(anello);
    }
    intonaco.repeat.set(12, Math.max(2, Math.round(SOFFITTO / 1.8)));
    const muro = new Mesh(tieni(new CylinderGeometry(R, R, SOFFITTO, 96, 1, true)), tieni(new MeshLambertMaterial({ map: intonaco, color: new Color(colori.fondo).lerp(new Color("#8a7c6c"), 0.55), side: BackSide })));
    muro.position.y = SOFFITTO / 2;
    scena.add(muro);
    const cielo = tieni(tramaCielo(colori.fondo, colori.accento, colori.arcano));
    cielo.repeat.set(4, 2);
    const cupola = new Mesh(tieni(new SphereGeometry(R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2)), tieni(new MeshBasicMaterial({ map: cielo, side: BackSide, fog: false })));
    cupola.position.y = SOFFITTO;
    scena.add(cupola);
  } else {
  if (fu) {
    const scacchi = tieni(tramaScacchi());
    scacchi.anisotropy = anis;
    scacchi.repeat.set(larga / 1.2, lunga / 1.2);
    piano(larga, lunga, tieni(new MeshStandardMaterial({ map: scacchi, roughness: 0.35, metalness: 0 })), 0, 0, zMezzo, -Math.PI / 2, 0);
  } else if (mg) {
    const tatami = tieni(tramaTatami());
    tatami.anisotropy = anis;
    tatami.repeat.set(larga / 1.8, lunga / 1.8);
    piano(larga, lunga, tieni(new MeshStandardMaterial({ map: tatami, roughness: 0.9, metalness: 0 })), 0, 0, zMezzo, -Math.PI / 2, 0);
  } else if (wh) {
    // nel 40K le grate di ferro, nel Fantasy le lastre di pietra
    for (const [lato, t, giro, ruvido] of [[-1, tramaGrata(), 1.2, 0.45], [1, tramaLastre(), 1.6, 0.85]]) {
      const pav = tieni(t);
      pav.anisotropy = anis;
      pav.repeat.set(larga / 2 / giro, lunga / giro);
      piano(larga / 2, lunga, tieni(new MeshStandardMaterial({ map: pav, roughness: ruvido, metalness: lato < 0 ? 0.5 : 0 })), (lato * larga) / 4, 0, zMezzo, -Math.PI / 2, 0);
    }
  } else piano(larga, lunga, tieni(new MeshStandardMaterial({ map: assi, roughness: 0.62, metalness: 0 })), 0, 0, zMezzo, -Math.PI / 2, 0);
  intonaco.repeat.set(4, Math.max(2, Math.round(SOFFITTO / 1.8)));
  // nella stanza di Warhammer ogni meta' ha i suoi muri, divisi in mezzo
  for (const lato of wh ? [-1, 1] : [0]) {
    const tinta = muroDi(lato ? TEMI_WARHAMMER[lato].muro : tm ? tm.muro : "#8a7c6c");
    // nella fumetteria i mattoni, una trama per muro (larghezze diverse)
    const mat = (lungo) => {
      if (!fu) return tinta;
      const t = tieni(tramaMattoni());
      t.anisotropy = anis;
      t.repeat.set(lungo / 1.6, SOFFITTO / 1.6);
      return tieni(new MeshLambertMaterial({ map: t }));
    };
    const w = lato ? larga / 2 : larga;
    const x = (lato * larga) / 4;
    piano(w, SOFFITTO, mat(w), x, SOFFITTO / 2, p.confini.z0, 0, 0);
    piano(w, SOFFITTO, mat(w), x, SOFFITTO / 2, p.confini.z1, 0, Math.PI);
    if (lato <= 0) piano(lunga, SOFFITTO, mat(lunga), p.confini.x0, SOFFITTO / 2, zMezzo, 0, Math.PI / 2);
    if (lato >= 0) piano(lunga, SOFFITTO, mat(lunga), p.confini.x1, SOFFITTO / 2, zMezzo, 0, -Math.PI / 2);
  }
  // GLI SHOJI lungo i muri della stanza dei Manga, uno zoccolo sotto i
  // quadri (`ALTO_SHOJI` della pianta), e sopra la trave di legno scuro,
  // sottile contro il muro: ogni decoro appeso le sta davanti
  if (mg) {
    const fascia = (lungo, x, z, ry) => {
      const t = tieni(tramaShoji());
      t.anisotropy = anis;
      t.repeat.set(Math.max(1, Math.round(lungo / 0.9)), 1);
      const m = piano(lungo, ALTO_SHOJI, tieni(new MeshLambertMaterial({ map: t, color: new Color(0.95, 0.9, 0.82), emissive: new Color("#2a2014") })), x, ALTO_SHOJI / 2, z, 0, ry);
      return m;
    };
    fascia(larga, 0, p.confini.z0 + 0.01, 0);
    fascia(larga, 0, p.confini.z1 - 0.01, Math.PI);
    fascia(lunga, p.confini.x0 + 0.01, zMezzo, Math.PI / 2);
    fascia(lunga, p.confini.x1 - 0.01, zMezzo, -Math.PI / 2);
    const trave = tieni(new MeshStandardMaterial({ map: legno, color: new Color(0.42, 0.28, 0.18), roughness: 0.7, metalness: 0 }));
    for (const [w, d, x, z] of [[larga, 0.012, 0, p.confini.z0 + 0.007], [larga, 0.012, 0, p.confini.z1 - 0.007], [0.012, lunga, p.confini.x0 + 0.007, zMezzo], [0.012, lunga, p.confini.x1 - 0.007, zMezzo]]) {
      const m = new Mesh(tieni(new BoxGeometry(w, TRAVE_SHOJI, d)), trave);
      m.position.set(x, ALTO_SHOJI + TRAVE_SHOJI / 2, z);
      scena.add(m);
    }
  }
  // LA BOISERIE della sala dei Libri: pannelli di noce lungo i quattro muri,
  // sotto i quadri (`ALTO_BOISERIE` della pianta)
  if (lb) {
    const fascia = (lungo, x, z, ry) => {
      const t = tieni(tramaBoiserie());
      t.anisotropy = anis;
      t.repeat.set(Math.max(1, Math.round(lungo / 1.1)), 1);
      t.flipY = true;
      piano(lungo, ALTO_BOISERIE, tieni(new MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0 })), x, ALTO_BOISERIE / 2, z, 0, ry);
    };
    fascia(larga, 0, p.confini.z0 + 0.01, 0);
    fascia(larga, 0, p.confini.z1 - 0.01, Math.PI);
    fascia(lunga, p.confini.x0 + 0.01, zMezzo, Math.PI / 2);
    fascia(lunga, p.confini.x1 - 0.01, zMezzo, -Math.PI / 2);
  }
  // il cielo stellato sopra le volte; nella fumetteria un soffitto piatto, scuro
  if (fu) piano(larga, lunga, tieni(new MeshLambertMaterial({ color: new Color("#1d1b22") })), 0, SOFFITTO, zMezzo, Math.PI / 2, 0);
  else {
    const cielo = tieni(tramaCielo(colori.fondo, colori.accento, colori.arcano));
    cielo.repeat.set(Math.max(1, Math.round(larga / 7)), Math.max(1, Math.round(lunga / 7)));
    piano(larga, lunga, tieni(new MeshBasicMaterial({ map: cielo, fog: false })), 0, SOFFITTO, zMezzo, Math.PI / 2, 0);
  }

  // il tappeto lungo la navata (sul tatami e sugli scacchi no)
  if (!mg && !fu) {
    const tappeto = tieni(tramaTappeto(colori.accento));
    tappeto.repeat.set(1, (lunga - 1.2) / 3.2);
    piano(1.6, lunga - 1.2, tieni(new MeshLambertMaterial({ map: tappeto })), 0, 0.004, zMezzo, -Math.PI / 2, 0);
  }

  }

  scena.add(
    wh
      ? new HemisphereLight(new Color("#6a5a50"), new Color("#1a1410"), 0.6)
      : mg
      ? new HemisphereLight(new Color("#8a7266"), new Color("#2a1a14"), 0.8)
      : lb
      ? new HemisphereLight(new Color("#8a6c58"), new Color("#2a1810"), 0.75)
      : fu
      ? new HemisphereLight(new Color("#e6e4f2"), new Color("#4a4050"), 1.25)
      : new HemisphereLight(new Color("#7c76a0"), new Color("#3a2818"), 0.9)
  );
  // nella stanza di Warhammer ogni meta' ha il suo chiarore: rosso di forgia
  // a sinistra, verde di bosco a destra
  if (wh) {
    for (const lato of [-1, 1]) {
      const l = new PointLight(new Color(TEMI_WARHAMMER[lato].luce), 10, lunga * 1.2, 1);
      l.position.set((lato * larga) / 3, 3, zMezzo);
      scena.add(l);
    }
  }
  const LUCE_FIAMMA = wh ? "#ffa860" : tm ? tm.luce : "#ffb86b";

  // ---- il legno di tutti gli scaffali, in una geometria sola --------------
  const chiaro = new Color(1, 1, 1);
  const ombra = new Color(0.34, 0.34, 0.34);
  const mezzo = new Color(0.62, 0.62, 0.62);
  // la venatura corre per il lungo dell'asse: in piedi sui fianchi, coricata sui ripiani
  const inPiedi = (locale, mondo, f) => {
    const q = f.piano(locale);
    return [q[0] * 0.9, q[1] * 0.9];
  };
  const coricata = (locale, mondo, f) => {
    const q = f.piano(locale);
    return [q[1] * 0.9, q[0] * 0.9];
  };
  const S = SCAFFALE;
  const cima = quotaRipiano(0) + S.passo;
  {
    const m = mucchio();
    const tutte = ["davanti", "dietro", "destra", "sinistra", "sopra", "sotto"];
    const scatola = (modulo, a, colore = chiaro, facce = tutte, venatura = coricata) => {
      for (const q of facce) facciaModulo(m, modulo, q, a, colore, venatura);
    };
    // nella stanza di Warhammer il legno di ogni meta' ha la sua tinta
    const tinte = (lato) => {
      if (!aTema) return [chiaro, ombra, mezzo];
      const t = new Color(...temaQui(lato).legno).multiplyScalar(1.6);
      return [chiaro, ombra, mezzo].map((c) => c.clone().multiply(t));
    };
    for (const modulo of p.moduli) {
      const [chiaro, ombra, mezzo] = tinte(modulo.lato);
      scatola(modulo, { x0: 0, x1: S.fianco, y0: 0, y1: cima, z0: 0, z1: S.fondo }, chiaro, tutte, inPiedi);
      scatola(modulo, { x0: S.largo - S.fianco, x1: S.largo, y0: 0, y1: cima, z0: 0, z1: S.fondo }, chiaro, tutte, inPiedi);
      scatola(modulo, { x0: S.fianco, x1: S.largo - S.fianco, y0: 0, y1: cima, z0: 0, z1: 0.015 }, ombra, ["davanti"], inPiedi);
      scatola(modulo, { x0: S.fianco, x1: S.largo - S.fianco, y0: 0, y1: cima, z0: 0, z1: 0.015 }, mezzo, ["dietro"], inPiedi);
      for (let r = 0; r <= S.ripiani; r++) {
        const y = r === S.ripiani ? cima : quotaRipiano(r);
        scatola(modulo, { x0: S.fianco, x1: S.largo - S.fianco, y0: y - S.asse, y1: y, z0: 0.015, z1: S.fondo }, chiaro, ["davanti", "sopra", "sotto"]);
      }
      scatola(modulo, { x0: S.fianco, x1: S.largo - S.fianco, y0: 0, y1: S.base - S.asse, z0: 0.015, z1: S.fondo - 0.025 }, ombra, ["davanti"]);
      scatola(modulo, { x0: 0, x1: S.largo, y0: cima, y1: S.alto, z0: 0, z1: S.fondo + 0.012 });
    }
    // le travi del soffitto, una per fila di scaffali
    const fermo = { giro: 0, x: 0, z: 0 };
    for (const z of [...p.file, p.confini.z1 - 0.6]) {
      scatola(fermo, { x0: p.confini.x0, x1: p.confini.x1, y0: SOFFITTO - 0.22, y1: SOFFITTO, z0: z - 0.11, z1: z + 0.11 }, ombra, ["davanti", "dietro", "sotto"]);
    }
    const mesh = new Mesh(tieni(m.geometria()), tieni(new MeshStandardMaterial({ map: legno, vertexColors: true, roughness: 0.74, metalness: 0 })));
    scena.add(mesh);
    // NELLA FUMETTERIA IL FILO DI LUCE ARANCIO sul bordo di ogni ripiano
    // (gli scaffali neri dei locali che il lettore ha mandato): una
    // geometria sola, che brilla da se' e non pesa come una luce
    if (fu) {
      const led = mucchio();
      for (const modulo of p.moduli) {
        for (let r = 0; r <= S.ripiani; r++) {
          const y = r === S.ripiani ? cima : quotaRipiano(r);
          for (const q of ["davanti", "sopra", "sotto"]) facciaModulo(led, modulo, q, { x0: S.fianco, x1: S.largo - S.fianco, y0: y - S.asse * 0.7, y1: y - S.asse * 0.3, z0: S.fondo, z1: S.fondo + 0.006 }, chiaro, coricata);
        }
      }
      scena.add(new Mesh(tieni(led.geometria()), tieni(new MeshBasicMaterial({ color: new Color("#ff8a1a"), toneMapped: false }))));
    }
  }

  // ---- i libri: una geometria per modulo ----------------------------------
  const accento = new Color(colori.accento);
  const matLontano = tieni(new MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0 }));
  const cremaPagine = new Color(PAGINA).multiplyScalar(0.8);
  // il cartiglio in cima a ogni scaffale e le targhette dei ripiani: ottone brunito
  const targaColore = new Color("#6b4f22");
  const MARGINE_TARGA = 0.012;
  const uvAtlante = (locale) => [locale[0] / S.largo, locale[1] / S.alto];
  const uvNero = () => NERO_ATLANTE;
  const scatolaLibro = (b) => {
    const y0 = quotaRipiano(b.ripiano);
    const z1 = S.fondo - S.rientro;
    return { x0: S.fianco + b.x, x1: S.fianco + b.x + b.spesso, y0, y1: y0 + b.alto, z0: z1 - b.fondo, z1 };
  };
  const FACCE_LIBRO = ["davanti", "piede", "sopra", "sinistra", "destra"];
  const pieni = [];
  for (const modulo of p.moduli) {
    if (!modulo.reparto) continue;
    const m = mucchio();
    for (const b of modulo.libri) {
      const a = scatolaLibro(b);
      const cuoio = new Color(b.colore);
      // il piede del dorso, dietro la targhetta, non prende la tela: li'
      // la tela porta la scritta della targhetta, che si vedeva due volte
      facciaModulo(m, modulo, "davanti", { ...a, y0: a.y0 + SU_DAI_DORSI }, cuoio, uvAtlante);
      facciaModulo(m, modulo, "davanti", { ...a, y1: a.y0 + SU_DAI_DORSI }, cuoio, uvNero);
      facciaModulo(m, modulo, "sopra", a, cremaPagine, uvNero);
      facciaModulo(m, modulo, "sinistra", a, cuoio, uvNero);
      facciaModulo(m, modulo, "destra", a, cuoio, uvNero);
    }
    // la targhetta d'ottone di ogni serie, sotto i suoi volumi; le targhe si
    // puntano nell'ordine in cui entrano nella geometria (`targhe`)
    const targhe = [];
    for (const t of targhetteDi(modulo)) {
      targhe.push({ nome: t.nome, cosa: t.autore ? COSA_TARGA.autore : COSA_TARGA.serie });
      facciaModulo(m, modulo, "davanti", { x0: t.x0 + 0.002, x1: t.x1 - 0.002, y0: t.y0, y1: t.y1, z1: S.fondo + 0.003 }, targaColore, uvAtlante);
    }
    // la targa d'ottone di ogni saga, in cima al ripiano dove comincia
    for (const t of targheDelleSaghe(modulo)) {
      targhe.push({ nome: t.nome, cosa: COSA_TARGA.saga });
      facciaModulo(m, modulo, "davanti", { x0: S.fianco + MARGINE_TARGA, x1: S.largo - S.fianco - MARGINE_TARGA, y0: t.y0, y1: t.y1, z1: S.fondo + 0.006 }, targaColore, uvAtlante);
    }
    facciaModulo(m, modulo, "davanti", { x0: 0.1, x1: S.largo - 0.1, y0: cima + 0.035, y1: S.alto - 0.035, z1: S.fondo + 0.014 }, targaColore, uvAtlante);
    const mesh = new Mesh(tieni(m.geometria()), matLontano);
    mesh.userData.modulo = modulo;
    mesh.userData.targhe = targhe;
    scena.add(mesh);
    const centro = nelMondo(modulo, S.largo / 2, 0, S.fondo);
    pieni.push({ modulo, mesh, centro, scritto: null });
  }

  // ---- le scritte: una tela per scaffale vicino ---------------------------
  const W = Math.round(FITTO * S.largo);
  const H = Math.round(FITTO * S.alto);
  const posti = [];
  const peso = 600;
  function scrivi(posto, pieno) {
    if (!posto.tela) {
      posto.tela = tela(W, H);
      posto.trama = tieni(new CanvasTexture(posto.tela));
      posto.trama.colorSpace = SRGBColorSpace;
      posto.trama.anisotropy = anis;
      posto.materiale = tieni(
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0, emissive: accento, emissiveMap: posto.trama, emissiveIntensity: 0 })
      );
    }
    const g = posto.tela.getContext("2d");
    const misura = (testo, corpo) => {
      g.font = `${peso} ${corpo}px ${carattere}`;
      return g.measureText(testo).width;
    };
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    g.textBaseline = "middle";
    const modulo = pieno.modulo;
    for (const b of modulo.libri) {
      const x0 = (S.fianco + b.x) * FITTO;
      const w = b.spesso * FITTO;
      const h = b.alto * FITTO;
      const su0 = H - (quotaRipiano(b.ripiano) + b.alto) * FITTO;
      g.fillStyle = "#8a8a8a";
      g.fillRect(x0 + 2, su0 + h * 0.055, w - 4, 2);
      g.fillRect(x0 + 2, su0 + h * 0.945, w - 4, 2);
      const { corpo, righe } = scrittaDelDorso(b.titolo, w - 5, h * 0.8, misura);
      if (!corpo) continue;
      g.save();
      g.translate(x0 + w / 2, su0 + h / 2);
      g.rotate(Math.PI / 2);
      g.font = `${peso} ${corpo}px ${carattere}`;
      g.textAlign = "center";
      g.fillStyle = "#fff";
      righe.forEach((r, i) => g.fillText(r, 0, (i - (righe.length - 1) / 2) * corpo * 1.05));
      g.restore();
    }
    // le targhette delle serie: un filetto inciso e il nome in maiuscolo
    for (const t of targhetteDi(modulo)) {
      const x0 = t.x0 * FITTO + 2;
      const w = (t.x1 - t.x0) * FITTO - 4;
      const su = H - t.y1 * FITTO;
      const h = (t.y1 - t.y0) * FITTO;
      g.strokeStyle = "#9a9a9a";
      g.lineWidth = 1.5;
      g.strokeRect(x0 + 3, su + 3, w - 6, h - 6);
      const scritta = scrittaDellaTarghetta(
        t.nome,
        w - 16,
        h,
        (testo, corpo) => {
          g.font = `${peso} ${corpo}px ${carattere}`;
          return g.measureText(testo).width + testo.length * corpo * 0.06;
        },
        { autore: t.autore }
      );
      if (!scritta.corpo) continue;
      g.font = `${peso} ${scritta.corpo}px ${carattere}`;
      g.letterSpacing = `${Math.round(scritta.corpo * 0.06)}px`;
      g.textAlign = "center";
      g.fillStyle = "#e8e8e8";
      scritta.righe.forEach((r, i) => g.fillText(r, x0 + w / 2, su + h / 2 + 1 + (i - (scritta.righe.length - 1) / 2) * scritta.corpo * 1.05));
      g.letterSpacing = "0px";
    }
    // le targhe delle saghe: un filetto doppio inciso, due losanghe ai lati
    // e il nome in maiuscolo, che col fondo d'ottone si leggono dorati
    for (const t of targheDelleSaghe(modulo)) {
      const x0 = (S.fianco + MARGINE_TARGA) * FITTO;
      const w = (S.largo - 2 * (S.fianco + MARGINE_TARGA)) * FITTO;
      const su = H - t.y1 * FITTO;
      const h = (t.y1 - t.y0) * FITTO;
      g.strokeStyle = "#d8d8d8";
      g.lineWidth = 2;
      g.strokeRect(x0 + 5, su + 4, w - 10, h - 8);
      g.lineWidth = 1;
      g.strokeStyle = "#8a8a8a";
      g.strokeRect(x0 + 10, su + 8, w - 20, h - 16);
      const scritta = scrittaDellaTarga(t.nome, w - 90, h, (testo, corpo) => {
        g.font = `${peso} ${corpo}px ${carattere}`;
        return g.measureText(testo).width + testo.length * corpo * 0.08;
      });
      if (!scritta.corpo) continue;
      g.font = `${peso} ${scritta.corpo}px ${carattere}`;
      g.letterSpacing = `${Math.round(scritta.corpo * 0.08)}px`;
      g.textAlign = "center";
      g.fillStyle = "#fff";
      const mezzo = su + h / 2 + 1;
      g.fillText(scritta.testo, x0 + w / 2, mezzo);
      g.letterSpacing = "0px";
      const largo = g.measureText(scritta.testo).width + scritta.testo.length * scritta.corpo * 0.08;
      for (const lato of [-1, 1]) {
        const cx = x0 + w / 2 + lato * (largo / 2 + 18);
        g.beginPath();
        g.moveTo(cx - 7, mezzo);
        g.lineTo(cx, mezzo - 7);
        g.lineTo(cx + 7, mezzo);
        g.lineTo(cx, mezzo + 7);
        g.closePath();
        g.fill();
      }
    }

    // il cartiglio dice i reparti dello scaffale, dall'alto: su una riga, o
    // su due quando sono piu' d'uno e su una non entrano
    const righe = righeDelCartiglio(modulo.reparti.map((r) => r.nome), W * 0.74, misura);
    g.font = `${peso} ${righe.corpo}px ${carattere}`;
    g.textAlign = "center";
    g.fillStyle = "#fff";
    const mezzoCartiglio = H - ((cima + S.alto) / 2) * FITTO + 2;
    righe.righe.forEach((r, i) => g.fillText(r, W / 2, mezzoCartiglio + (i - (righe.righe.length - 1) / 2) * righe.corpo * 1.1));

    posto.trama.needsUpdate = true;
    if (posto.pieno) {
      posto.pieno.mesh.material = matLontano;
      posto.pieno.scritto = null;
    }
    posto.pieno = pieno;
    posto.materiale.emissiveIntensity = 0;
    pieno.scritto = posto;
    pieno.mesh.material = posto.materiale;
  }

  function aggiornaScritte() {
    const vicini = pieni
      .map((x) => ({ x, d: Math.hypot(x.centro.x - pos.x, x.centro.z - pos.z) }))
      .filter((v) => v.d < VISTA_SCRITTE)
      .sort((a, b) => a.d - b.d)
      .slice(0, SCRITTI_QUI)
      .map((v) => v.x);
    const manca = vicini.find((x) => !x.scritto);
    if (!manca) return;
    let posto = posti.find((q) => !q.pieno);
    if (!posto && posti.length < SCRITTI_QUI) {
      posto = {};
      posti.push(posto);
    }
    if (!posto) posto = posti.find((q) => !vicini.includes(q.pieno));
    if (posto) scrivi(posto, manca);
  }

  // LE TARGHE IN OTTONE (chiesto dal lettore: «targhe e cartigli»): una
  // lastra brunita col bordo inciso, le lettere scure come scavate
  const ottone = (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, "#d9b25e");
    s.addColorStop(0.45, "#9c7430");
    s.addColorStop(0.55, "#b58b3c");
    s.addColorStop(1, "#7a5622");
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#3a2810";
    g.lineWidth = 5;
    g.strokeRect(9, 9, w - 18, h - 18);
    g.strokeStyle = "rgba(255,236,180,0.45)";
    g.lineWidth = 1.5;
    g.strokeRect(17, 17, w - 34, h - 34);
    for (const [x, y] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) {
      g.fillStyle = "#4a3414";
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#2a1a08";
  };
  const INCISO = "#2a1a08";

  // ---- le insegne delle corsie --------------------------------------------
  for (const ins of p.insegne) {
    // con più tipi, in testa il tipo della corsia: «LIBRI», «MANGA»
    const testa = ins.zona ? 0.13 : 0;
    const alta = 0.2 + 0.15 * Math.min(ins.nomi.length, 4) + testa;
    for (const dietro of [false, true]) {
      const c = tela(512, Math.round((512 * alta) / 1.0));
      const g = c.getContext("2d");
      ottone(g, c.width, c.height);
      g.fillStyle = INCISO;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const sinistra = (ins.lato < 0) !== dietro;
      const nomi = ins.nomi.length > 4 ? [...ins.nomi.slice(0, 3), "…"] : ins.nomi;
      const sopra = Math.round(512 * testa);
      if (ins.zona) {
        g.font = `${peso} 40px ${carattere}`;
        g.fillText(`·  ${ins.zona.toUpperCase()}  ·`, c.width / 2, 20 + sopra / 2);
        g.fillRect(60, 14 + sopra, c.width - 120, 2);
      }
      const riga = (c.height - 40 - sopra) / nomi.length;
      nomi.forEach((nome, i) => {
        const testo = sinistra ? `◂ ${nome}` : `${nome} ▸`;
        // grande quanto la riga lascia: le lettere di una corsia stanno sole
        let corpo = Math.min(96, Math.round(riga * 0.7));
        g.font = `${peso} ${corpo}px ${carattere}`;
        while (corpo > 22 && g.measureText(testo).width > c.width - 50) {
          corpo -= 2;
          g.font = `${peso} ${corpo}px ${carattere}`;
        }
        g.fillText(testo, c.width / 2, 20 + sopra + riga * (i + 0.5));
      });
      const t = tieni(trama(c, false));
      t.anisotropy = anis;
      const m = piano(1.0, alta, tieni(new MeshBasicMaterial({ map: t, color: new Color(0.85, 0.85, 0.85) })), ins.x, ins.y, ins.z + (dietro ? -0.012 : 0.012), 0, dietro ? Math.PI : 0);
      m.renderOrder = 1;
    }
  }

  // ---- le tabelle all'ingresso: cosa c'è da una parte e dall'altra --------
  for (const tab of p.tabelle) {
    const c = tela(768, 640);
    const g = c.getContext("2d");
    ottone(g, c.width, c.height);
    g.fillStyle = INCISO;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `${peso} 30px ${carattere}`;
    g.globalAlpha = 0.7;
    g.fillText(tab.lato < 0 ? "◂  DA QUESTA PARTE" : "DA QUESTA PARTE  ▸", c.width / 2, 70);
    g.globalAlpha = 1;
    const voci = tab.nomi.length > 9 ? [...tab.nomi.slice(0, 8), "…"] : tab.nomi;
    const riga = Math.min(74, (c.height - 150) / voci.length);
    voci.forEach((nome, i) => {
      let corpo = Math.min(56, riga * 0.8);
      g.font = `${peso} ${corpo}px ${carattere}`;
      while (corpo > 22 && g.measureText(nome).width > c.width - 90) {
        corpo -= 2;
        g.font = `${peso} ${corpo}px ${carattere}`;
      }
      g.fillText(nome, c.width / 2, 130 + riga * (i + 0.5));
    });
    const t = tieni(trama(c, false));
    t.anisotropy = anis;
    piano(1.5, 1.25, tieni(new MeshBasicMaterial({ map: t, color: new Color(0.85, 0.85, 0.85) })), tab.x, (tab.y || 0) + 1.5, tab.z, 0, 0);
  }

  // ---- le lanterne --------------------------------------------------------
  const alone = tieni(tramaAlone());
  const matAlone = tieni(new SpriteMaterial({ map: alone, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  const fiamme = [];
  const fiamma = (x, y, z, grande) => {
    const s = new Sprite(matAlone);
    s.position.set(x, y, z);
    s.scale.setScalar(grande);
    s.userData = { grande, fase: fiamme.length * 1.7 };
    scena.add(s);
    fiamme.push(s);
    return s;
  };
  const lumi = [];
  const matFerro = tieni(new MeshLambertMaterial({ color: new Color("#0c0a08") }));
  // LE CANDELE: tutte le fiammelle in una nuvola di punti sola (una chiamata
  // di disegno, non una per candela) e tutte le cere in una geometria ripetuta
  const lumini = [];
  const matCera = tieni(new MeshLambertMaterial({ color: new Color("#cdbf9a"), emissive: new Color("#40301a") }));
  const candela = (x, y, z, sospesa = false) => lumini.push({ x, y, z, sospesa, fase: lumini.length * 2.1 });

  // I POSTER DELLA STANZA DI WARHAMMER (chiesti dal lettore: «poster con
  // le tue copertine», e le immagini «le scelgo io»): cornici nel metallo
  // della loro meta' al posto delle vetrate, riempite da `poster`
  const cornici = [];
  const matCornice = {};
  const metalloDi = (lato) => {
    const t = temaQui(lato);
    return (matCornice[lato] ||= tieni(new MeshStandardMaterial({ color: new Color(t.cornice || t.metallo).multiplyScalar(t.opaco ? 1 : 0.6), roughness: t.opaco ? 0.7 : 0.4, metalness: t.opaco ? 0 : 0.7 })));
  };
  // un quadro nel suo posto della pianta: nascosto finche' non arriva la sua
  // immagine, poi la cornice prende la forma dell'immagine (il lettore: «non
  // lasciare questo spazio vuoto arancione»)
  const geoQuadro = tieni(new PlaneGeometry(1, 1));
  const geoBordo = tieni(new BoxGeometry(1, 1, 0.04));
  function cornice(d) {
    const g = new Group();
    const bordo = new Mesh(geoBordo, metalloDi(d.lato));
    const mat = tieni(new MeshBasicMaterial({ color: new Color(0.92, 0.92, 0.92), toneMapped: false }));
    const tavola = new Mesh(geoQuadro, mat);
    tavola.position.z = 0.025;
    g.add(bordo, tavola);
    const { x, z, ry } = posaSulMuro(d, 0.03);
    g.position.set(x, d.y, z);
    g.rotation.y = ry;
    g.visible = false;
    scena.add(g);
    cornici.push({ g, mat, w: d.w, h: d.h, tavola, bordo, lato: d.lato });
  }
  // dove sta un decoro della pianta: sui muri di lato `x` corre lungo il muro
  function posaSulMuro(d, scosta) {
    // sul muro tondo un decoro piatto sta un po' piu' in dentro, che gli
    // spigoli non entrino nella curva
    if (d.muro === "giro") return posaSullArco(d.x, scosta + (d.w * d.w) / (8 * p.cerchio.r) + 0.02);
    if (d.muro === "sinistra") return { x: p.confini.x0 + scosta, z: d.x, ry: Math.PI / 2 };
    if (d.muro === "destra") return { x: p.confini.x1 - scosta, z: d.x, ry: -Math.PI / 2 };
    if (d.muro === "fondo") return { x: d.x, z: p.confini.z0 + scosta, ry: 0 };
    return { x: d.x, z: p.confini.z1 - scosta, ry: Math.PI };
  }

  // IN FONDO A OGNI CORSIA UNA VETRATA (chiesto dal lettore:
  // «tutto in stile gotico»): vetri colorati sulla notte, e sotto una mensola
  // con due candele
  const geoVetrata = tieni(new PlaneGeometry(0.95, 1.9));
  const vetrate = [0, 1, 2].map((k) => tieni(new MeshBasicMaterial({ map: tieni(tramaVetrata(colori.accento, colori.arcano, 3 + k * 7)), color: new Color(0.78, 0.78, 0.86), fog: false, transparent: true })));
  const geoMensola = tieni(new BoxGeometry(0.16, 0.03, 0.5));
  const matLegno = tieni(new MeshStandardMaterial({ map: legno, roughness: 0.74, metalness: 0 }));
  for (let j = 0; j < p.perLato; j++) {
    const z = (p.file[j] + p.file[j + 1]) / 2;
    for (const lato of [-1, 1]) {
      const x = lato * (p.confini.x1 - 0.01);
      const vetro = new Mesh(geoVetrata, vetrate[(j + (lato > 0 ? 1 : 0)) % vetrate.length]);
      vetro.position.set(x, 2.25, z);
      vetro.rotation.y = lato < 0 ? Math.PI / 2 : -Math.PI / 2;
      // nelle stanze a tema al posto delle vetrate ci sono i quadri
      vetro.visible = !aTema;
      scena.add(vetro);
      // la mensola con le candele (nella fumetteria no: ci sono i neon)
      if (fu) continue;
      const mensola = new Mesh(geoMensola, matLegno);
      mensola.position.set(lato * (p.confini.x1 - 0.08), 1.2, z);
      scena.add(mensola);
      candela(lato * (p.confini.x1 - 0.09), 1.215, z - 0.14);
      candela(lato * (p.confini.x1 - 0.09), 1.215, z + 0.14);
    }
  }
  // una candela su ogni testata di scaffale, lungo la navata
  p.file.forEach((z, j) => {
    // la prima e l'ultima fila hanno una faccia sola: la candela sta sul loro legno
    const sulLegno = z + (j === 0 ? -S.fondo / 2 : j === p.file.length - 1 ? S.fondo / 2 : 0);
    if (!fu) for (const lato of [-1, 1]) candela(lato * (NAVATA / 2 + 0.22), S.alto, sulLegno);
  });

  // ---- la sala gotica: colonne, archi a sesto acuto, volte ----------------
  const matPietra = tieni(new MeshStandardMaterial({ map: intonaco, color: new Color("#9c9284").lerp(new Color(colori.fondo), 0.25), roughness: 0.92, metalness: 0 }));
  const imposta = Math.max(ALTEZZA_PIANO, SOFFITTO - 2.4);
  // una colonna a fascio col suo capitello e la sua base
  function cilindroDiPietra(x, z, alta) {
    const m = new Mesh(tieni(new CylinderGeometry(0.15, 0.17, alta, 12)), matPietra);
    m.position.set(x, alta / 2, z);
    scena.add(m);
    for (const [dx, dz] of [[0.17, 0], [-0.17, 0], [0, 0.17], [0, -0.17]]) {
      const f = new Mesh(tieni(new CylinderGeometry(0.07, 0.08, alta, 8)), matPietra);
      f.position.set(x + dx, alta / 2, z + dz);
      scena.add(f);
    }
    for (const y of [0.11, alta - 0.11]) {
      const c = new Mesh(tieni(new BoxGeometry(0.62, 0.22, 0.62)), matPietra);
      c.position.set(x, y, z);
      scena.add(c);
    }
  }
  {
    // una colonna a fascio alla testata di ogni fila, dal pavimento alle volte
    const colonne = [];
    for (const z of p.file) for (const lato of [-1, 1]) colonne.push([lato * mezzaNavata, z]);
    const posa = new Matrix4();
    const fusto = new InstancedMesh(tieni(new CylinderGeometry(0.15, 0.17, imposta, 12)), matPietra, colonne.length * 3);
    let n = 0;
    for (const [x, z] of colonne) {
      fusto.setMatrixAt(n++, posa.makeTranslation(x, imposta / 2, z));
      // due colonnine accanto, il fascio
      for (const dz of [-0.17, 0.17]) {
        const m = new Matrix4().makeScale(0.45, 1, 0.45).premultiply(new Matrix4().makeTranslation(x, imposta / 2, z + dz));
        fusto.setMatrixAt(n++, m);
      }
    }
    const capitelli = new InstancedMesh(tieni(new BoxGeometry(0.5, 0.22, 0.62)), matPietra, colonne.length * 2);
    colonne.forEach(([x, z], i) => {
      capitelli.setMatrixAt(i * 2, posa.makeTranslation(x, imposta + 0.11, z));
      capitelli.setMatrixAt(i * 2 + 1, posa.makeTranslation(x, 0.11, z));
    });
    // nelle stanze a tema la pietra di ogni meta' (nella stanza dei Manga
    // pilastri di legno)
    if (aTema) {
      const base = new Color("#9c9284");
      colonne.forEach(([x], i) => {
        const c = new Color(temaQui(x).pietra);
        c.setRGB(c.r / base.r, c.g / base.g, c.b / base.b);
        for (let k = 0; k < 3; k++) fusto.setColorAt(i * 3 + k, c);
        for (let k = 0; k < 2; k++) capitelli.setColorAt(i * 2 + k, c);
      });
    }
    scena.add(fusto, capitelli);

    // i costoloni: archi a sesto acuto sopra l'atrio, uno per fila, e il
    // colmo lungo la navata; sotto i ballatoi, un'arcata fra colonna e colonna
    const tubi = [];
    const arco = (a, cima, b, raggio) => {
      const m1 = new Vector3((a.x + cima.x) / 2, (a.y + cima.y) / 2, (a.z + cima.z) / 2);
      const s1 = new Vector3(a.x, cima.y - (cima.y - a.y) * 0.15, a.z).lerp(m1, 0.15);
      const s2 = new Vector3(b.x, cima.y - (cima.y - b.y) * 0.15, b.z).lerp(new Vector3((b.x + cima.x) / 2, (b.y + cima.y) / 2, (b.z + cima.z) / 2), 0.15);
      tubi.push(new TubeGeometry(new QuadraticBezierCurve3(a, s1, cima), 12, raggio, 6, false));
      tubi.push(new TubeGeometry(new QuadraticBezierCurve3(b, s2, cima), 12, raggio, 6, false));
    };
    const colmo = SOFFITTO - 0.12;
    for (const z of p.file) arco(new Vector3(-mezzaNavata, imposta + 0.2, z), new Vector3(0, colmo, z), new Vector3(mezzaNavata, imposta + 0.2, z), 0.08);
    for (let j = 0; j < p.file.length - 1; j++) {
      const za = p.file[j];
      const zb = p.file[j + 1];
      for (const lato of [-1, 1]) arco(new Vector3(lato * mezzaNavata, 2.55, za), new Vector3(lato * mezzaNavata, imposta, (za + zb) / 2), new Vector3(lato * mezzaNavata, 2.55, zb), 0.06);
    }
    // gli archi a sesto acuto sono della biblioteca gotica: nella stanza dei
    // Manga e nella fumetteria no, e la rotonda non ha corsie
    if (!mg && !fu && tubi.length) scena.add(new Mesh(tieni(mergeGeometries(tubi)), matPietra));
    for (const t of tubi) t.dispose();
    if (!tondo && !fu) {
      const trave = new Mesh(tieni(new BoxGeometry(0.16, 0.16, lunga)), matPietra);
      trave.position.set(0, colmo, zMezzo);
      scena.add(trave);
    }
  }
  // LA ROTONDA: colonne a fascio lungo il muro tondo, fra le porte e le
  // vetrate, e da ognuna un costolone che sale per la cupola fino all'occhio
  if (tondo) {
    const R = p.cerchio.r;
    const angoli = [0, 1, 2, 3].flatMap((k) => [k * (Math.PI / 2) + Math.PI / 8, k * (Math.PI / 2) - Math.PI / 8]);
    const tubi = [];
    for (const a of angoli) {
      const x = Math.sin(a) * (R - 0.35);
      const z = Math.cos(a) * (R - 0.35);
      cilindroDiPietra(x, z, SOFFITTO);
      const punti = [];
      for (let k = 0; k <= 16; k++) {
        const f = (k / 16) * (Math.PI / 2 - 0.08);
        const r = (R - 0.15) * Math.cos(f);
        punti.push(new Vector3(Math.sin(a) * r, SOFFITTO + (R - 0.15) * Math.sin(f), Math.cos(a) * r));
      }
      tubi.push(new TubeGeometry(new CatmullRomCurve3(punti), 32, 0.09, 6, false));
    }
    const geo = tieni(mergeGeometries(tubi));
    for (const t of tubi) t.dispose();
    scena.add(new Mesh(geo, matPietra));
    // la cornice in cima al muro, lo zoccolo in basso e l'occhio della cupola
    for (const [r, y, spesso] of [[R - 0.1, SOFFITTO, 0.16], [(R - 0.15) * Math.cos(Math.PI / 2 - 0.08), SOFFITTO + (R - 0.15) * Math.sin(Math.PI / 2 - 0.08), 0.1]]) {
      const anello = new Mesh(tieni(new TorusGeometry(r, spesso, 8, 96)), matPietra);
      anello.rotation.x = Math.PI / 2;
      anello.position.y = y;
      scena.add(anello);
    }
    // lo zoccolo, a pezzi fra una porta e l'altra (`zoccolo` della pianta):
    // l'anello intero passava davanti alle porte. Un punto dell'arco sta a
    // (sin a, cos a), il toro gira da (cos t, sin t): t = pi/2 - a
    for (const z of p.zoccolo || []) {
      const a0 = angoloDellArco(z.da);
      const a1 = angoloDellArco(z.a);
      const pezzo = new Mesh(tieni(new TorusGeometry(R - 0.06, 0.1, 8, Math.max(8, Math.ceil((a1 - a0) * 16)), a1 - a0)), matPietra);
      pezzo.rotation.set(Math.PI / 2, 0, Math.PI / 2 - a1);
      pezzo.position.y = 0.25;
      scena.add(pezzo);
    }
  }

  // ---- LE LANTERNE DI CARTA della stanza dei Manga (scelte dal lettore):
  // rosse, appese lungo la navata al posto dei lampadari, con la loro luce
  const matCarta = tieni(new MeshStandardMaterial({ color: new Color("#c8362c"), emissive: new Color("#ff6a3a"), emissiveIntensity: 0.55, roughness: 0.9, metalness: 0 }));
  const matNero = tieni(new MeshStandardMaterial({ color: new Color("#141012"), roughness: 0.6, metalness: 0.1 }));
  const geoLanterna = tieni(new SphereGeometry(0.28, 20, 14));
  const geoTappo = tieni(new CylinderGeometry(0.16, 0.16, 0.05, 16));
  function lanternaDiCarta(x, y, z, scala = 1, luce = 0) {
    const g = new Group();
    const corpo = new Mesh(geoLanterna, matCarta);
    corpo.scale.set(1, 1.3, 1);
    const sopra = new Mesh(geoTappo, matNero);
    sopra.position.y = 0.36;
    const sotto = new Mesh(geoTappo, matNero);
    sotto.position.y = -0.36;
    g.add(corpo, sopra, sotto);
    g.position.set(x, y, z);
    g.scale.setScalar(scala);
    scena.add(g);
    if (luce) {
      const l = new PointLight(new Color(TEMA_MANGA.luce), luce, 9, 2);
      l.position.set(x, y - 0.1, z);
      l.userData = { forza: luce, fase: x * 1.7 + z };
      scena.add(l);
      lumi.push(l);
    }
  }

  // ---- i lampadari: anelli di ferro e candele, appesi alle volte ------------
  if (mg) {
    const davanti = p.file[0] + 1.5;
    const dietro = p.file[p.file.length - 1];
    const quanti = tra(Math.round((davanti - dietro) / 3), 3, 8);
    for (let i = 0; i < quanti; i++) {
      const z = davanti - ((i + 0.5) * (davanti - dietro)) / quanti;
      const y = 3.3;
      const cordino = new Mesh(tieni(new BoxGeometry(0.015, SOFFITTO - y, 0.015)), matNero);
      cordino.position.set(0, (SOFFITTO + y) / 2, z);
      scena.add(cordino);
      lanternaDiCarta(0, y, z, 1.2, i % 2 ? 0 : 10);
    }
  } else if (fu) {
    // I TUBI AL NEON della fumetteria, a coppie lungo la navata, appesi a due fili
    const davanti = p.file[0] + 1.5;
    const dietro = p.file[p.file.length - 1];
    const quanti = tra(Math.round((davanti - dietro) / 3), 3, 8);
    const geoTubo = tieni(new BoxGeometry(0.07, 0.05, 2.2));
    const matTubo = tieni(new MeshBasicMaterial({ color: new Color(1.4, 1.4, 1.5), toneMapped: false }));
    const geoFilo = tieni(new BoxGeometry(0.01, 1, 0.01));
    const y = Math.min(SOFFITTO - 0.6, 4.2);
    for (let i = 0; i < quanti; i++) {
      const z = davanti - ((i + 0.5) * (davanti - dietro)) / quanti;
      for (const dx of [-0.28, 0.28]) {
        const tubo = new Mesh(geoTubo, matTubo);
        tubo.position.set(dx, y, z);
        scena.add(tubo);
        for (const dz of [-0.9, 0.9]) {
          const filo = new Mesh(geoFilo, matNero);
          filo.scale.y = SOFFITTO - y;
          filo.position.set(dx, (SOFFITTO + y) / 2, z + dz);
          scena.add(filo);
        }
      }
      fiamma(0, y - 0.05, z, 1.2);
      const l = new PointLight(new Color(TEMA_FUMETTI.luce), 16, 14, 2);
      l.position.set(0, y - 0.2, z);
      scena.add(l);
    }
  } else {
    // nella rotonda quattro lampadari attorno all'albero, sopra i leggii;
    // nelle sale lungo la navata
    let dove;
    if (tondo) dove = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => ({ x: sx * 3.3, z: sz * 3.3, y: 5.4 }));
    else {
      const davanti = p.file[0] + 1.5;
      const dietro = p.file[p.file.length - 1];
      const quanti = tra(Math.round((davanti - dietro) / 6), 2, 4);
      dove = [...Array(quanti).keys()].map((i) => ({ x: 0, z: davanti - ((i + 0.5) * (davanti - dietro)) / quanti, y: Math.min(SOFFITTO - 1.2, 3.05) }));
    }
    const geoAnello = tieni(new TorusGeometry(0.75, 0.025, 6, 40));
    const geoAnellino = tieni(new TorusGeometry(0.4, 0.02, 6, 28));
    const geoCatena = tieni(new BoxGeometry(0.02, 1, 0.02));
    dove.forEach(({ x: cx, z, y }, i) => {
      // la catena sale fino alla volta, o alla cupola sopra di lui
      const cima = tondo ? SOFFITTO + Math.sqrt(Math.max(0, p.cerchio.r ** 2 - cx * cx - z * z)) - 0.2 : SOFFITTO;
      const grande = new Mesh(geoAnello, matFerro);
      grande.rotation.x = Math.PI / 2;
      grande.position.set(cx, y, z);
      const piccolo = new Mesh(geoAnellino, matFerro);
      piccolo.rotation.x = Math.PI / 2;
      piccolo.position.set(cx, y + 0.4, z);
      const catena = new Mesh(geoCatena, matFerro);
      catena.scale.y = cima - y;
      catena.position.set(cx, (cima + y) / 2, z);
      scena.add(grande, piccolo, catena);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        candela(cx + Math.cos(a) * 0.75, y + 0.02, z + Math.sin(a) * 0.75);
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.3;
        candela(cx + Math.cos(a) * 0.4, y + 0.42, z + Math.sin(a) * 0.4);
      }
      fiamma(cx, y + 0.2, z, 1.5);
      const l = new PointLight(new Color(LUCE_FIAMMA), 14, 14, 2);
      l.position.set(cx, y - 0.1, z);
      l.userData = { forza: 14, fase: i * 2.3 };
      scena.add(l);
      lumi.push(l);
    });
  }

  {
    const luna = new DirectionalLight(new Color(colori.arcano).lerp(new Color("#bcc8ff"), 0.6), 0.45);
    luna.position.set(0, SOFFITTO, p.confini.z0);
    luna.target.position.set(0, 0, zMezzo);
    scena.add(luna, luna.target);
  }

  // ---- i decori dei muri, dove li mette la pianta ---------------------------
  // (`decori`: la pianta li dispone senza che uno tocchi l'altro; qui solo il
  // disegno). Nella stanza di Warhammer ogni decoro e' del tema della sua meta'.
  const stendardo = tieni(tramaStendardo(colori.accento, colori.arcano));
  const matStendardo = tieni(new MeshLambertMaterial({ map: stendardo, transparent: true, alphaTest: 0.5 }));
  const sulMuro = (d, w, h, mat, scosta = 0.02) => {
    const m = new Mesh(tieni(new PlaneGeometry(w, h)), mat);
    const { x, z, ry } = posaSulMuro(d, scosta);
    m.position.set(x, d.y, z);
    m.rotation.y = ry;
    scena.add(m);
    return m;
  };
  const latoDi = (x) => (x < 0 ? -1 : 1);
  const emblemaDi = (lato) => (tm ? immagini[tm.emblema] : lato < 0 ? immagini.em40k : immagini.emfan) || null;
  const nomeDelLato = (lato) => (tm ? tm.nome : (p.sezioni || [])[lato < 0 ? 0 : 1]?.nome || "");
  const stendardoDi = (nome, lato, emblema = null) => tieni(new MeshLambertMaterial({ map: tieni(tramaStendardoSerie(nome, carattere, temaQui(lato), emblema)), transparent: true, alphaTest: 0.5 }));
  const delLato = {};
  // LE SCRITTE SUPERFLUE NO (il lettore: «visto che già l'immagine dice
  // tutto»): con l'emblema scelto lo stendardo della metà porta solo lui, e
  // l'insegna col nome non si mette
  const stendardoDelLato = (lato) => (delLato[lato] ||= stendardoDi(emblemaDi(lato) ? "" : nomeDelLato(lato), lato, emblemaDi(lato)));
  // un'immagine scelta dal lettore, intera nella sua cornice
  const appendiImmagine = (d, img, metallo, scosta = 0.03) => {
    const { z, ry } = d.muro === "fondo" ? { z: p.confini.z0 + scosta, ry: 0 } : { z: p.confini.z1 - scosta, ry: Math.PI };
    const r = (img.naturalWidth || img.width) / (img.naturalHeight || img.height) || 1;
    const w = Math.min(d.w, d.h * r);
    const h = w / r;
    const bordo = new Mesh(tieni(new BoxGeometry(w + 0.1, h + 0.1, 0.04)), metallo);
    bordo.position.set(d.x, d.y, z);
    bordo.rotation.y = ry;
    const t = tieni(trama(img, false));
    t.anisotropy = anis;
    const tela = new Mesh(tieni(new PlaneGeometry(w, h)), tieni(new MeshBasicMaterial({ map: t, color: new Color(0.9, 0.9, 0.9), toneMapped: false })));
    tela.position.set(d.x, d.y, d.muro === "fondo" ? z + 0.025 : z - 0.025);
    tela.rotation.y = ry;
    scena.add(bordo, tela);
  };
  for (const d of p.decori || []) {
    if (d.cosa === "finestra") {
      // nella stanza dei Manga tonda, di carta, con la luna dietro
      if (mg) sulMuro(d, d.w, d.w * 1.5, tieni(new MeshBasicMaterial({ map: tieni(tramaFinestraTonda()), transparent: true, fog: false })), 0.02);
      else sulMuro(d, d.w, d.h, tieni(new MeshBasicMaterial({ map: tieni(tramaFinestra(colori.arcano)), fog: false })), 0.01);
      const luce = new PointLight(new Color(colori.arcano).lerp(new Color("#cfd8ff"), 0.5), 5, 9, 2);
      luce.position.set(d.x, 2.2, p.confini.z0 + 0.9);
      scena.add(luce);
    } else if (d.cosa === "vetrata") {
      sulMuro(d, d.w, d.h, vetrate[Math.abs(Math.round(d.x)) % vetrate.length]);
    } else if (d.cosa === "stendardo") {
      sulMuro(d, d.w, d.h, aTema ? stendardoDelLato(latoDi(d.x)) : matStendardo, 0.015);
    } else if (d.cosa === "ritratto") {
      // l'icona dell'app in cornice: lo scheletro che legge. È un file
      // dell'app, già nella cache del service worker; se non arriva resta la
      // pergamena.
      const cornice = sulMuro(d, d.w, d.h, tieni(new MeshStandardMaterial({ color: new Color(colori.accento).multiplyScalar(0.55), roughness: 0.45, metalness: 0.5 })), 0.03);
      cornice.geometry = tieni(new BoxGeometry(d.w, d.h, 0.05));
      const matRitratto = tieni(new MeshBasicMaterial({ color: new Color(PAGINA).multiplyScalar(0.5), toneMapped: false }));
      sulMuro(d, d.w * 0.87, d.h * 0.87, matRitratto, 0.06);
      const img = new Image();
      img.onload = () => {
        if (finita) return;
        const t = tieni(trama(img, false));
        t.anisotropy = anis;
        matRitratto.map = t;
        matRitratto.color.setScalar(0.8);
        matRitratto.needsUpdate = true;
      };
      img.src = `${import.meta.env.BASE_URL}icons/icon-512.png`;
    } else if (d.cosa === "divisorio") {
      // IL DIVISORIO in fondo alla navata, fra le due meta': un pilastro di
      // pietra, ogni faccia nella pietra della sua meta'
      for (const lato of [-1, 1]) {
        const m = new Mesh(tieni(new BoxGeometry(d.w / 2, d.h, 0.4)), tieni(new MeshStandardMaterial({ map: intonaco, color: new Color(TEMI_WARHAMMER[lato].pietra), roughness: 0.9, metalness: 0 })));
        m.position.set(d.x + (lato * d.w) / 4, d.y, p.confini.z0 + 0.2);
        scena.add(m);
      }
      const cappello = new Mesh(tieni(new BoxGeometry(d.w + 0.16, 0.16, 0.5)), matPietra);
      cappello.position.set(d.x, d.y + d.h / 2 + 0.08, p.confini.z0 + 0.25);
      scena.add(cappello);
    } else if (d.cosa === "boom") {
      sulMuro(d, d.w, d.h, tieni(new MeshBasicMaterial({ map: tieni(tramaBoom(PAROLE_BOOM[(d.n || 0) % PAROLE_BOOM.length], d.n || 0)), transparent: true, toneMapped: false })), 0.02);
    } else if (d.cosa === "neon") {
      // l'insegna al neon in fondo alla fumetteria, col suo chiarore rosa
      const m = sulMuro(d, d.w, d.h, tieni(new MeshBasicMaterial({ map: tieni(tramaNeon(NOMI_DELLE_STANZE[p.stanza].replace(/^La /, ""), carattere)), transparent: true, toneMapped: false, fog: false, depthWrite: false })), 0.03);
      m.renderOrder = 2;
      const luce = new PointLight(new Color(TEMA_FUMETTI.fuoco), 4, 6, 2);
      luce.position.set(d.x, d.y, p.confini.z0 + 0.8);
      scena.add(luce);
    } else if (d.cosa === "insegna" && d.nome) {
      // la rotonda: il nome della stanza sopra la sua porta, in oro
      sulMuro(d, d.w, d.h, tieni(new MeshBasicMaterial({ map: tieni(tramaInsegna(d.nome, carattere, { metallo: "#d4ad62" })), color: new Color(0.9, 0.9, 0.9), toneMapped: false })), 0.03);
    } else if (d.cosa === "insegna") {
      if (emblemaDi(d.lato)) continue;
      sulMuro(d, d.w, d.h, tieni(new MeshBasicMaterial({ map: tieni(tramaInsegna(nomeDelLato(d.lato), carattere, TEMI_WARHAMMER[d.lato])), color: new Color(0.9, 0.9, 0.9), toneMapped: false })), 0.03);
    } else if (d.cosa === "poster") {
      cornice(d);
    } else if (d.cosa === "emblema") {
      // l'emblema della meta': solo quello scelto dal lettore, se no niente
      const img = emblemaDi(d.lato);
      if (img) appendiImmagine(d, img, metalloDi(d.lato));
    }
  }

  const geoStendardo = tieni(new PlaneGeometry(0.8, 2));
  const appendi = (x, y, z, ry, mat) => {
    const m = new Mesh(geoStendardo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    scena.add(m);
  };
  if (aTema) {
    // GLI STENDARDI DELLE SERIE (scelti dal lettore), appesi alle colonne
    // lungo la navata: da ogni lato le serie che ci stanno, in ordine, nel
    // panno della loro meta' (nella stanza dei Manga indaco)
    for (const lato of [-1, 1]) {
      const nomi = [...new Set(p.moduli.filter((m) => m.lato === lato).flatMap((m) => m.reparti.map((r) => r.nome)))];
      p.file.forEach((z, j) => {
        if (!nomi[j]) return;
        appendi(lato * (mezzaNavata - 0.32), 3.65, z, lato < 0 ? Math.PI / 2 : -Math.PI / 2, stendardoDi(nomi[j], lato));
      });
    }
  }
  if (mg) {
    // sui pilastri, verso la navata, una lanterna piccola
    p.file.forEach((z, j) => {
      for (const lato of [-1, 1]) lanternaDiCarta(lato * (mezzaNavata - 0.3), 2.2, z, 0.55, j % 2 ? 0 : 3);
    });
  }
  if (wh) {
    // SULLE COLONNE, verso la navata: i bracieri della forgia nel 40K, le
    // lampade a olio nel Fantasy
    const geoCoppa = tieni(new CylinderGeometry(0.16, 0.07, 0.14, 10, 1, true));
    const geoBraccio = tieni(new BoxGeometry(0.3, 0.025, 0.025));
    const geoSbarra = tieni(new BoxGeometry(0.012, 0.3, 0.012));
    const geoPiatto = tieni(new CylinderGeometry(0.11, 0.11, 0.025, 8));
    p.file.forEach((z, j) => {
      for (const lato of [-1, 1]) {
        const x = lato * (mezzaNavata - 0.3);
        const forgia = lato < 0;
        if (forgia) {
          const coppa = new Mesh(geoCoppa, metalloDi(lato));
          coppa.position.set(x, 2, z);
          scena.add(coppa);
          fiamma(x, 2.12, z, 0.9);
        } else {
          // LE LAMPADE A OLIO di ferro battuto (scelte dal lettore), appese a
          // un braccio: una gabbia di sbarre attorno alla fiamma
          const braccio = new Mesh(geoBraccio, matFerro);
          braccio.position.set(x - 0.12, 2.42, z);
          scena.add(braccio);
          for (const [dx, dz] of [[-0.07, -0.07], [-0.07, 0.07], [0.07, -0.07], [0.07, 0.07]]) {
            const sbarra = new Mesh(geoSbarra, matFerro);
            sbarra.position.set(x - 0.24 + dx, 2.18, z + dz);
            scena.add(sbarra);
          }
          for (const y of [2.04, 2.33]) {
            const piatto = new Mesh(geoPiatto, matFerro);
            piatto.position.set(x - 0.24, y, z);
            scena.add(piatto);
          }
          fiamma(x - 0.24, 2.18, z, 0.55);
        }
        if (j % 2 === 0) {
          const l = new PointLight(new Color(TEMI_WARHAMMER[lato].fuoco), 6, 7, 2);
          l.position.set(x, 2.3, z);
          l.userData = { forza: 6, fase: j * 1.3 + lato };
          scena.add(l);
          lumi.push(l);
        }
      }
    });
  }

  // ---- il tavolo da lettura e il leggio, all'ingresso ----------------------
  const pagine = tieni(tramaPagine());
  const matPagine = tieni(new MeshBasicMaterial({ map: pagine, color: new Color(0.92, 0.9, 0.82), toneMapped: false }));
  const geoPagine = tieni(new PlaneGeometry(0.46, 0.32));
  const cilindro = (raggioSu, raggioGiu, alto, mat, x, y, z) => {
    const m = new Mesh(tieni(new CylinderGeometry(raggioSu, raggioGiu, alto, 20)), mat);
    m.position.set(x, y, z);
    scena.add(m);
    return m;
  };
  // LE STATISTICHE SUI LEGGII (chieste dal lettore: «statistiche nascoste»):
  // una pagina di pergamena per leggio, scritta col carattere dei titoli
  const paginaDi = (st) => {
    const c = tela(512, 356);
    const g = c.getContext("2d");
    g.fillStyle = PAGINA;
    g.fillRect(0, 0, 512, 356);
    g.fillStyle = "rgba(60,45,30,0.25)";
    g.fillRect(255, 0, 2, 356);
    g.fillStyle = "#3a2410";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const scrivi = (testo, x, y, corpo, largo) => {
      let k = corpo;
      g.font = `${peso} ${k}px ${carattere}`;
      while (k > 11 && g.measureText(testo).width > largo) g.font = `${peso} ${--k}px ${carattere}`;
      g.fillText(testo, x, y);
    };
    if (!st) return trama(c, false);
    scrivi(st.titolo, 128, 40, 34, 220);
    g.fillRect(40, 70, 176, 2);
    const righe = (st.righe || []).slice(0, 8);
    const meta = Math.min(3, Math.ceil(righe.length / 2));
    righe.forEach((r, i) => {
      const x = i < meta ? 128 : 384;
      const y = (i < meta ? 112 : 48) + (i < meta ? i : i - meta) * 52;
      scrivi(r, x, y, 26, 228);
    });
    return trama(c, false);
  };
  const libroAperto = (x, y, z, pendenza, ry, matFogli = matPagine) => {
    const g = new Group();
    const coperta = new Mesh(tieni(new BoxGeometry(0.5, 0.025, 0.34)), tieni(new MeshStandardMaterial({ color: new Color(CUOI[0]), roughness: 0.6, metalness: 0 })));
    const fogli = new Mesh(geoPagine, matFogli);
    fogli.rotation.x = -Math.PI / 2;
    fogli.position.y = 0.016;
    g.add(coperta, fogli);
    g.position.set(x, y, z);
    g.rotation.set(pendenza, ry, 0, "YXZ");
    scena.add(g);
  };
  const cubo = (w, h, d, mat, x, y, z, g = scena) => {
    const m = new Mesh(tieni(new BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const matVelluto = tieni(new MeshStandardMaterial({ color: new Color("#5a1424"), roughness: 0.95, metalness: 0 }));
  const matScuro = tieni(new MeshStandardMaterial({ map: legno, color: new Color(0.55, 0.45, 0.4), roughness: 0.7, metalness: 0 }));
  // la sala da tè della stanza dei Manga: lacca, ceramica, cuscini, il
  // vermiglio del portale, la pietra delle lanterne, i fiori e le foglie
  const matLacca = tieni(new MeshStandardMaterial({ color: new Color("#3a1410"), roughness: 0.35, metalness: 0.05 }));
  const matCeramica = tieni(new MeshStandardMaterial({ color: new Color("#d8d2c2"), roughness: 0.4, metalness: 0 }));
  const matCuscino = tieni(new MeshStandardMaterial({ color: new Color("#2c3e78"), roughness: 0.95, metalness: 0 }));
  const matTronco = tieni(new MeshStandardMaterial({ color: new Color("#3b2a20"), roughness: 0.9, metalness: 0 }));
  const matVermiglio = tieni(new MeshStandardMaterial({ color: new Color("#b3261e"), roughness: 0.6, metalness: 0 }));
  const matPietraLanterna = tieni(new MeshStandardMaterial({ map: intonaco, color: new Color("#8a8a82"), roughness: 0.95, metalness: 0 }));
  const matLume = tieni(new MeshBasicMaterial({ color: new Color("#ffcf8a") }));
  const matFiori = tieni(new MeshStandardMaterial({ color: new Color("#f4b3c6"), emissive: new Color("#5a2a36"), roughness: 0.9, metalness: 0 }));
  const matFoglie = tieni(new MeshStandardMaterial({ color: new Color("#3f6a3a"), roughness: 0.9, metalness: 0 }));
  const geoFiori = tieni(new SphereGeometry(0.16, 10, 8));
  // L'ALBERO DEI LIBRI con la scala a chiocciola attorno al tronco (scelti
  // dal lettore per il centro della rotonda): radici, un tronco che sale
  // verso la cupola, i rami, e al posto delle foglie libri a centinaia; la
  // scala gira attorno al tronco fino ai rami, col corrimano
  function alberoDeiLibri(a) {
    const r = caso(7);
    const ALTO = 9.5;
    const matCorteccia = tieni(new MeshStandardMaterial({ map: legno, color: new Color(0.42, 0.3, 0.22), roughness: 0.95, metalness: 0 }));
    const tronco = new Mesh(tieni(new CylinderGeometry(0.55, 0.95, ALTO, 20)), matCorteccia);
    tronco.position.set(a.x, ALTO / 2, a.z);
    scena.add(tronco);
    const tubi = [];
    // le radici, che affondano nel pavimento
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2 + r() * 0.4;
      const fuori = 1.2 + r() * 0.5;
      tubi.push(new TubeGeometry(new CatmullRomCurve3([new Vector3(a.x + Math.sin(ang) * 0.6, 0.9, a.z + Math.cos(ang) * 0.6), new Vector3(a.x + Math.sin(ang) * 1.0, 0.35, a.z + Math.cos(ang) * 1.0), new Vector3(a.x + Math.sin(ang) * fuori, -0.05, a.z + Math.cos(ang) * fuori)]), 10, 0.13, 6, false));
    }
    // i rami, e in punta una chioma di libri
    const chiome = [];
    for (let k = 0; k < 9; k++) {
      const ang = (k / 9) * Math.PI * 2 + r() * 0.5;
      const da = 6.2 + r() * 3;
      const lungo = 2.4 + r() * 1.8;
      const su = 0.8 + r() * 1.4;
      const punta = new Vector3(a.x + Math.sin(ang) * lungo, Math.min(da + su, ALTO + 1.2), a.z + Math.cos(ang) * lungo);
      tubi.push(new TubeGeometry(new CatmullRomCurve3([new Vector3(a.x, da, a.z), new Vector3(a.x + Math.sin(ang) * lungo * 0.5, da + su * 0.3, a.z + Math.cos(ang) * lungo * 0.5), punta]), 14, 0.11, 6, false));
      chiome.push(punta);
    }
    chiome.push(new Vector3(a.x, ALTO + 1, a.z));
    const geo = tieni(mergeGeometries(tubi));
    for (const t of tubi) t.dispose();
    scena.add(new Mesh(geo, matCorteccia));
    // le foglie: libri di tutti i colori attorno alle punte
    const PER_CHIOMA = 70;
    const foglie = new InstancedMesh(geoTomo, tieni(new MeshStandardMaterial({ roughness: 0.65, metalness: 0 })), chiome.length * PER_CHIOMA);
    const m4 = new Matrix4();
    const q = new Quaternion();
    const e = new Euler();
    const colore = new Color();
    let n = 0;
    for (const c of chiome) {
      for (let k = 0; k < PER_CHIOMA; k++) {
        const raggio = 1.3 * Math.cbrt(r());
        const t = r() * Math.PI * 2;
        const f = Math.acos(2 * r() - 1);
        e.set(r() * Math.PI, r() * Math.PI, r() * Math.PI);
        q.setFromEuler(e);
        m4.compose(new Vector3(c.x + raggio * Math.sin(f) * Math.cos(t), c.y + raggio * Math.cos(f) * 0.7, c.z + raggio * Math.sin(f) * Math.sin(t)), q, new Vector3(0.05, 0.24, 0.17));
        foglie.setMatrixAt(n, m4);
        foglie.setColorAt(n, colore.set(CUOI[Math.floor(r() * CUOI.length)]));
        n++;
      }
    }
    scena.add(foglie);
    // LA SCALA A CHIOCCIOLA: gradini attorno al tronco, il corrimano e i
    // colonnini, fino ai primi rami
    const GRADINI = 44;
    const PASSO = 0.165;
    const giro = 0.3;
    const gradini = new InstancedMesh(tieni(new BoxGeometry(1.0, 0.06, 0.4)), matScuro, GRADINI);
    const colonnini = new InstancedMesh(tieni(new CylinderGeometry(0.018, 0.018, 0.9, 6)), matFerro, GRADINI);
    const curva = [];
    for (let k = 0; k < GRADINI; k++) {
      const ang = k * giro;
      const y = (k + 1) * PASSO;
      q.setFromEuler(e.set(0, ang + Math.PI / 2, 0));
      m4.compose(new Vector3(a.x + Math.sin(ang) * 1.45, y, a.z + Math.cos(ang) * 1.45), q, new Vector3(1, 1, 1));
      gradini.setMatrixAt(k, m4);
      m4.makeTranslation(a.x + Math.sin(ang) * 1.92, y + 0.45, a.z + Math.cos(ang) * 1.92);
      colonnini.setMatrixAt(k, m4);
      curva.push(new Vector3(a.x + Math.sin(ang) * 1.92, y + 0.92, a.z + Math.cos(ang) * 1.92));
    }
    scena.add(gradini, colonnini);
    const corrimano = new Mesh(tieni(new TubeGeometry(new CatmullRomCurve3(curva), GRADINI * 4, 0.025, 6, false)), matFerro);
    scena.add(corrimano);
    // la luce calda fra i rami, e lanterne appese
    const l = new PointLight(new Color(LUCE_FIAMMA), 12, 12, 2);
    l.position.set(a.x, ALTO - 0.5, a.z);
    l.userData = { forza: 12, fase: 1.3 };
    scena.add(l);
    lumi.push(l);
    for (const c of chiome.slice(0, 5)) fiamma(c.x * 0.8, c.y - 0.9, c.z * 0.8, 0.9);
  }
  const globi = [];
  // l'angolo dei fumetti: il filo di luce arancio, la luce bianca delle
  // vetrine, il vetro, la seduta delle sedie
  const matLed = tieni(new MeshBasicMaterial({ color: new Color("#ff8a1a"), toneMapped: false }));
  const matLuce = tieni(new MeshBasicMaterial({ color: new Color("#fff6e8"), toneMapped: false }));
  const matVetro = tieni(new MeshBasicMaterial({ color: new Color("#bfe6ff"), transparent: true, opacity: 0.1, depthWrite: false, side: DoubleSide }));
  const matSeduta = tieni(new MeshStandardMaterial({ color: new Color("#b3261e"), roughness: 0.8, metalness: 0 }));
  // UN ALBO: una copertina della stanza (arriva con i poster, `poster`),
  // nascosto finche' non c'e'. Mai rettangoli colorati al suo posto (il
  // lettore: «questi rettangoli un po' così non mi fanno impazzire»)
  // `piatto`: coricato sul tavolo e girato di `giro`; se no in piedi, voltato
  // di `ry` e piegato indietro di `rx`
  function albo({ x, y, z, w, h, piatto = false, giro = 0, ry = 0, rx = 0 }) {
    const g = new Group();
    const mat = tieni(new MeshBasicMaterial({ color: new Color(0.95, 0.95, 0.95), toneMapped: false, side: DoubleSide }));
    const tavola = new Mesh(geoQuadro, mat);
    const bordo = new Mesh(geoBordo, matNero);
    bordo.position.z = -0.022;
    bordo.scale.z = 0.1;
    g.add(bordo, tavola);
    g.position.set(x, y, z);
    if (piatto) g.rotation.set(-Math.PI / 2, 0, giro);
    else g.rotation.set(rx, ry, 0, "YXZ");
    g.visible = false;
    scena.add(g);
    cornici.push({ g, mat, w, h, tavola, bordo, lato: 0, margine: 0.012 });
  }
  const matCuoio = CUOI.map((c) => tieni(new MeshStandardMaterial({ color: new Color(c), roughness: 0.6, metalness: 0 })));
  const geoTomo = tieni(new BoxGeometry(1, 1, 1));
  // una pila di tomi, uno sull'altro e un po' storti
  const pilaDiTomi = (x, y, z, quanti, seme) => {
    const r = caso(seme);
    let h = y;
    for (let k = 0; k < quanti; k++) {
      const alto = 0.05 + r() * 0.04;
      const t = new Mesh(geoTomo, matCuoio[Math.floor(r() * matCuoio.length)]);
      t.scale.set(0.24 + r() * 0.08, alto, 0.17 + r() * 0.06);
      t.position.set(x + (r() - 0.5) * 0.04, h + alto / 2, z + (r() - 0.5) * 0.04);
      t.rotation.y = (r() - 0.5) * 0.7;
      scena.add(t);
      h += alto;
    }
    return h;
  };
  // ---- gli oggetti della stanza di Warhammer ------------------------------
  const matAcciaio = tieni(new MeshStandardMaterial({ color: new Color("#3a3634"), roughness: 0.5, metalness: 0.75 }));
  const matOttone = tieni(new MeshStandardMaterial({ color: new Color("#9a7a3a"), roughness: 0.4, metalness: 0.8 }));
  const matSasso = tieni(new MeshStandardMaterial({ map: intonaco, color: new Color("#8a8078"), roughness: 0.95, metalness: 0 }));
  const matCeralacca = tieni(new MeshStandardMaterial({ color: new Color("#8a1010"), roughness: 0.35, metalness: 0 }));
  const matStriscia = tieni(new MeshLambertMaterial({ color: new Color("#d8c89a"), side: DoubleSide }));
  const matCarta2 = tieni(new MeshLambertMaterial({ color: new Color("#d8c89a") }));
  const matSpia = ["#ff3a2a", "#ffb02a", "#4dff7a"].map((c) => tieni(new MeshBasicMaterial({ color: new Color(c), toneMapped: false })));
  const matPedine = ["#8a1e1e", "#1f3f7a"].map((c) => tieni(new MeshStandardMaterial({ color: new Color(c), roughness: 0.5, metalness: 0.1 })));
  const matPelle = tieni(new MeshStandardMaterial({ color: new Color("#5a4430"), roughness: 1, metalness: 0 }));
  const matBotte = tieni(new MeshStandardMaterial({ map: legno, color: new Color(0.62, 0.44, 0.28), roughness: 0.8, metalness: 0 }));
  const geoGoccia = tieni(new SphereGeometry(0.018, 8, 6));
  const geoPedina = tieni(new CylinderGeometry(0.022, 0.028, 0.05, 10));
  const geoBandierina = tieni(new ConeGeometry(0.03, 0.14, 8));
  const geoPunta = tieni(new ConeGeometry(0.035, 0.16, 8));
  const geoPomo = tieni(new SphereGeometry(0.025, 10, 8));
  const geoBotte = tieni(new LatheGeometry([new Vector2(0.17, 0), new Vector2(0.21, 0.15), new Vector2(0.225, 0.31), new Vector2(0.21, 0.47), new Vector2(0.17, 0.62)], 18));
  const geoCerchio = tieni(new TorusGeometry(0.218, 0.012, 6, 24));
  const geoStriscia = tieni(new PlaneGeometry(0.045, 0.26));
  const geoSigillo = tieni(new CylinderGeometry(0.055, 0.06, 0.022, 16));
  // lo schermo verde che scorre: una trama per schermo, mossa a ogni quadro
  const schermi = [];
  const matSchermo = () => {
    const t = tieni(tramaSchermo());
    t.repeat.set(1, 0.6);
    t.offset.y = schermi.length * 0.37;
    schermi.push(t);
    return tieni(new MeshBasicMaterial({ map: t, color: new Color(0.9, 1, 0.9), toneMapped: false }));
  };
  // IL SIGILLO DI PUREZZA: un disco di ceralacca e due strisce di pergamena
  // che pendono, attaccato a una faccia che guarda lungo `verso` (x)
  const sigillo = (x, y, z, verso, seme) => {
    const disco = new Mesh(geoSigillo, matCeralacca);
    disco.rotation.z = Math.PI / 2;
    disco.position.set(x + verso * 0.012, y, z);
    scena.add(disco);
    for (const k of [0, 1]) {
      const st = new Mesh(geoStriscia, matStriscia);
      st.position.set(x + verso * 0.006, y - 0.15, z - 0.025 + k * 0.05);
      st.rotation.set(0, Math.PI / 2, ((seme + k) % 2 ? 0.08 : -0.06));
      scena.add(st);
    }
  };
  // IL FUMO: sbuffi che salgono, crescono e svaniscono (il vapore delle
  // macchine, l'incenso); con «meno animazioni» restano fermi a metà
  const fumi = [];
  const sbuffo = tieni(tramaFumo());
  const fumo = (x, y, z, colore, salita = 0.9, largo = 0.35, quanti = 6) => {
    for (let k = 0; k < quanti; k++) {
      const sp = new Sprite(tieni(new SpriteMaterial({ map: sbuffo, color: new Color(colore), transparent: true, depthWrite: false })));
      const f = { sp, x, y, z, salita, largo, fase: k / quanti };
      posaFumo(f, 0);
      scena.add(sp);
      fumi.push(f);
    }
  };
  function posaFumo(f, orologio) {
    const t = (orologio * 0.22 + f.fase) % 1;
    f.sp.position.set(f.x + Math.sin(t * 5 + f.fase * 9) * 0.05, f.y + t * f.salita, f.z);
    f.sp.scale.setScalar(f.largo * (0.35 + t));
    f.sp.material.opacity = Math.sin(Math.PI * t) * 0.55;
  }
  // L'INCENSIERE: un globo di ottone traforato appeso alla sua catena, che fuma
  const incensiere = (x, y, z) => {
    const catena = new Mesh(tieni(new BoxGeometry(0.012, SOFFITTO - y, 0.012)), matFerro);
    catena.position.set(x, (SOFFITTO + y) / 2 + 0.1, z);
    const globo = new Mesh(tieni(new SphereGeometry(0.09, 14, 10)), matOttone);
    globo.position.set(x, y, z);
    const cupola = new Mesh(geoBandierina, matOttone);
    cupola.position.set(x, y + 0.1, z);
    scena.add(catena, globo, cupola);
    fiamma(x, y, z, 0.25);
    fumo(x, y + 0.08, z, "#c8c0d0", 1.3, 0.4, 7);
  };
  // UNO SCUDO tondo con il suo stemma, la faccia verso `verso` (x), inclinato
  const scudo = (x, y, z, verso, seme, raggio = 0.24, piega = 0) => {
    const stemma = tieni(new MeshStandardMaterial({ map: tieni(tramaStemma(seme)), roughness: 0.6, metalness: 0.1 }));
    const m = new Mesh(tieni(new CylinderGeometry(raggio, raggio, 0.04, 28)), [matScuro, stemma, matScuro]);
    m.rotation.set(0, 0, verso > 0 ? -Math.PI / 2 + piega : Math.PI / 2 - piega);
    m.position.set(x, y, z);
    scena.add(m);
  };
  // i cavi che pendono: in una geometria sola, alla fine
  const cavi = [];
  for (const a of p.arredi) {
    if (a.tipo === "albero") {
      alberoDeiLibri(a);
    } else if (a.tipo === "scrittoio") {
      // LO SCRITTOIO DEL MAGO: legno scuro, tomi aperti e impilati, un
      // rotolo, la clessidra, la penna d'oca e le candele
      const lungo = (a.lungo || a.mezzo) * 2;
      const largo = a.mezzo * 2;
      cubo(largo, 0.07, lungo, matScuro, a.x, 0.78, a.z);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.09, 0.75, 0.09, matScuro, a.x + dx * (largo / 2 - 0.08), 0.375, a.z + dz * (lungo / 2 - 0.08));
      libroAperto(a.x, 0.83, a.z - 0.35, 0.12, Math.PI / 2);
      pilaDiTomi(a.x - 0.1, 0.815, a.z + 0.45, 5, Math.round(a.x * 7));
      const rotolo = cilindro(0.04, 0.04, 0.5, tieni(new MeshStandardMaterial({ color: new Color("#d9c9a0"), roughness: 0.9, metalness: 0 })), a.x + 0.25, 0.86, a.z + 0.05);
      rotolo.rotation.x = Math.PI / 2;
      // la clessidra
      cilindro(0.08, 0.08, 0.02, matScuro, a.x - 0.25, 0.825, a.z + 0.1);
      cilindro(0.08, 0.08, 0.02, matScuro, a.x - 0.25, 1.07, a.z + 0.1);
      const vetro = tieni(new MeshStandardMaterial({ color: new Color("#d8e4e8"), transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0 }));
      cilindro(0.005, 0.065, 0.11, vetro, a.x - 0.25, 1.005, a.z + 0.1);
      cilindro(0.065, 0.005, 0.11, vetro, a.x - 0.25, 0.89, a.z + 0.1);
      cilindro(0.04, 0.005, 0.05, tieni(new MeshStandardMaterial({ color: new Color("#c8a060"), roughness: 0.9, metalness: 0 })), a.x - 0.25, 0.86, a.z + 0.1);
      const penna = cubo(0.01, 0.01, 0.3, tieni(new MeshStandardMaterial({ color: new Color("#f0ece0"), roughness: 0.9, metalness: 0 })), a.x + 0.12, 0.83, a.z - 0.05);
      penna.rotation.set(0.5, 0.4, 0);
      for (const dz of [-0.75, 0.75]) candela(a.x + 0.3, 0.81, a.z + dz);
      const luce = new PointLight(new Color(LUCE_FIAMMA), 2.4, 5, 2);
      luce.position.set(a.x, 1.3, a.z);
      luce.userData = { forza: 2.4, fase: 3.3 + a.x };
      scena.add(luce);
      lumi.push(luce);
    } else if (a.tipo === "pila") {
      // pile di tomi per terra, negli angoli, e una candela in cima
      const r = caso(Math.round(a.x * 13) + 5);
      for (const [dx, dz] of [[-0.12, -0.1], [0.14, 0.05], [-0.02, 0.16]]) {
        const cima = pilaDiTomi(a.x + dx, 0, a.z + dz, 4 + Math.floor(r() * 5), Math.round(r() * 1000));
        if (dx > 0) candela(a.x + dx, cima, a.z + dz);
      }
    } else if (a.tipo === "tavolone") {
      // IL TAVOLO NERO DELL'ANGOLO DEI FUMETTI: il piano col filo di luce
      // arancio tutto attorno, e sopra gli albi aperti (le copertine della
      // stanza, quando arrivano)
      const lungo = (a.lungo || a.mezzo) * 2;
      const largo = a.mezzo * 2;
      cubo(largo, 0.05, lungo, matNero, a.x, 0.76, a.z);
      for (const [w, d, dx, dz] of [[largo + 0.012, 0.012, 0, lungo / 2], [largo + 0.012, 0.012, 0, -lungo / 2], [0.012, lungo, largo / 2, 0], [0.012, lungo, -largo / 2, 0]]) cubo(w, 0.018, d, matLed, a.x + dx, 0.75, a.z + dz);
      for (const dx of [-1, 1]) cubo(0.06, 0.73, lungo - 0.3, matNero, a.x + dx * (largo / 2 - 0.12), 0.365, a.z);
      for (const [dz, rz] of [[-0.62, 0.2], [-0.15, -0.12], [0.35, 0.08], [0.8, -0.25]]) albo({ x: a.x + (Math.abs(dz) > 0.5 ? 0.12 : -0.12), y: 0.79, z: a.z + dz, w: 0.24, h: 0.36, piatto: true, giro: rz });
    } else if (a.tipo === "sedia") {
      // una sedia di metallo nero col cuscino rosso, girata verso il tavolo
      const g = new Group();
      cubo(0.44, 0.05, 0.42, matNero, 0, 0.45, 0, g);
      cubo(0.4, 0.05, 0.38, matSeduta, 0, 0.495, 0, g);
      cubo(0.44, 0.42, 0.04, matNero, 0, 0.72, 0.2, g);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.03, 0.45, 0.03, matNero, dx * 0.19, 0.225, dz * 0.18, g);
      g.position.set(a.x, 0, a.z);
      g.rotation.y = a.verso || 0;
      scena.add(g);
    } else if (a.tipo === "vetrina") {
      // LA VETRINA ILLUMINATA (dai locali che il lettore ha mandato): il
      // telaio nero, il vetro, la luce bianca in cima e arancio alla base, e
      // sui ripiani di vetro le copertine dei fumetti della stanza, girate
      // verso la navata. Niente luce vera: la vetrina brilla da se'
      const lato = a.mezzo * 2;
      const alta = 1.9;
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.04, alta, 0.04, matNero, a.x + dx * (lato / 2 - 0.02), alta / 2, a.z + dz * (lato / 2 - 0.02));
      cubo(lato, 0.2, lato, matNero, a.x, 0.1, a.z);
      cubo(lato, 0.08, lato, matNero, a.x, alta - 0.04, a.z);
      cubo(lato - 0.08, 0.015, lato - 0.08, matLuce, a.x, alta - 0.088, a.z);
      cubo(lato + 0.004, 0.02, lato + 0.004, matLed, a.x, 0.17, a.z);
      const verso = a.x < 0 ? Math.PI / 2 : -Math.PI / 2;
      const avanti = a.x < 0 ? 1 : -1;
      for (const y of [0.55, 1.0, 1.45]) {
        cubo(lato - 0.08, 0.012, lato - 0.08, matVetro, a.x, y, a.z);
        for (const dz of [-0.17, 0.17]) albo({ x: a.x - avanti * 0.05, y: y + 0.18, z: a.z + dz, w: 0.26, h: 0.34, ry: verso, rx: -0.08 });
      }
      for (const [w, d, dx, dz] of [[lato, 0.004, 0, lato / 2], [lato, 0.004, 0, -lato / 2], [0.004, lato, lato / 2, 0], [0.004, lato, -lato / 2, 0]]) cubo(w, alta - 0.3, d, matVetro, a.x + dx, 0.2 + (alta - 0.3) / 2, a.z + dz);
    } else if (a.tipo === "tavolo") {
      // il tavolo lungo della sala di lettura, con libri aperti e candele
      const lungo = (a.lungo || a.mezzo) * 2;
      const largo = a.mezzo * 2;
      cubo(largo, 0.06, lungo, matLegno, a.x, 0.76, a.z);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.07, 0.73, 0.07, matScuro, a.x + dx * (largo / 2 - 0.08), 0.365, a.z + dz * (lungo / 2 - 0.08));
      libroAperto(a.x, 0.805, a.z - 0.5, 0, Math.PI / 2 + 0.1);
      libroAperto(a.x + 0.05, 0.805, a.z + 0.55, 0, -Math.PI / 2 + 0.2);
      [0.34, 0.3, 0.27].forEach((l, i) => {
        const b = cubo(l, 0.045, 0.22, tieni(new MeshStandardMaterial({ color: new Color(CUOI[3 + i * 2]), roughness: 0.6, metalness: 0 })), a.x - 0.18, 0.813 + i * 0.045, a.z + 0.05);
        b.rotation.y = 0.5 + i * 0.35;
      });
      const globo = new Mesh(tieni(new SphereGeometry(0.13, 24, 16)), tieni(new MeshStandardMaterial({ map: tieni(tramaGlobo()), roughness: 0.7, metalness: 0 })));
      globo.position.set(a.x + 0.25, 0.97, a.z + 0.05);
      globo.rotation.z = 0.4;
      scena.add(globo);
      globi.push(globo);
      cilindro(0.02, 0.07, 0.06, matFerro, a.x + 0.25, 0.82, a.z + 0.05);
      for (const dz of [-0.95, 0, 0.95]) candela(a.x - (dz ? 0.3 : -0.42), 0.79, a.z + dz);
      const luce = new PointLight(new Color(LUCE_FIAMMA), 2.6, 5, 2);
      luce.position.set(a.x, 1.3, a.z);
      luce.userData = { forza: 2.6, fase: 5.1 + a.x };
      scena.add(luce);
      lumi.push(luce);
    } else if (a.tipo === "poltrona") {
      // una poltrona di velluto, girata verso il tavolo
      const g = new Group();
      cubo(0.78, 0.16, 0.72, matVelluto, 0, 0.44, 0, g);
      cubo(0.78, 0.78, 0.14, matVelluto, 0, 0.86, 0.33, g);
      for (const dx of [-1, 1]) cubo(0.12, 0.3, 0.72, matVelluto, dx * 0.39, 0.6, 0, g);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.06, 0.36, 0.06, matScuro, dx * 0.34, 0.18, dz * 0.3, g);
      g.position.set(a.x, 0, a.z);
      g.rotation.y = a.verso || 0;
      scena.add(g);
    } else if (a.tipo === "scriptorium") {
      // LO SCRIPTORIUM (40K): il banco di ferro e legno, al centro il leggio
      // alto col tomo enorme aperto verso la navata, da un capo le data-slate
      // impilate, dall'altro i rotoli, le candele e un sigillo di purezza
      const verso = a.x < 0 ? 1 : -1;
      const lungo = (a.lungo || a.mezzo) * 2;
      const largo = a.mezzo * 2;
      cubo(largo, 0.07, lungo, matScuro, a.x, 0.78, a.z);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.08, 0.745, 0.08, matAcciaio, a.x + dx * (largo / 2 - 0.08), 0.3725, a.z + dz * (lungo / 2 - 0.08));
      cubo(largo - 0.1, 0.05, 0.06, matAcciaio, a.x, 0.2, a.z);
      cubo(0.2, 0.5, 0.2, matAcciaio, a.x, 1.065, a.z);
      const leggio = new Group();
      leggio.position.set(a.x, 1.36, a.z);
      leggio.rotation.z = -0.38 * verso;
      cubo(0.62, 0.04, 0.96, matScuro, 0, 0, 0, leggio);
      cubo(0.04, 0.08, 0.96, matOttone, (-0.31 * verso), 0.04, 0, leggio);
      // il tomo: la coperta rossa e le due pagine, la piega lungo il leggio
      cubo(0.56, 0.05, 0.9, matCuoio[0], 0, 0.045, 0, leggio);
      const fogli = new Mesh(tieni(new PlaneGeometry(0.84, 0.52)), matPagine);
      fogli.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      fogli.position.y = 0.075;
      leggio.add(fogli);
      scena.add(leggio);
      for (let k = 0; k < 6; k++) {
        const sl = cubo(0.2, 0.018, 0.28, matAcciaio, a.x + (k % 2 ? 0.02 : -0.02), 0.825 + k * 0.02, a.z - lungo / 2 + 0.3);
        sl.rotation.y = (k % 3) * 0.12 - 0.1;
      }
      const lastra = new Mesh(tieni(new PlaneGeometry(0.15, 0.22)), matSchermo());
      lastra.rotation.x = -Math.PI / 2;
      lastra.position.set(a.x, 0.946, a.z - lungo / 2 + 0.3);
      scena.add(lastra);
      for (let k = 0; k < 3; k++) {
        const rotolo = cilindro(0.035, 0.035, 0.42, matCarta2, a.x - 0.25 + k * 0.17, 0.85 + (k === 1 ? 0.06 : 0), a.z + lungo / 2 - 0.35);
        rotolo.rotation.x = Math.PI / 2;
      }
      for (const dz of [-0.55, 0.55]) candela(a.x + verso * 0.35, 0.815, a.z + dz);
      sigillo(a.x + verso * (largo / 2 + 0.012), 0.74, a.z + 0.4, verso, 0);
      const luce = new PointLight(new Color(LUCE_FIAMMA), 2.6, 5, 2);
      luce.position.set(a.x + verso * 0.3, 1.6, a.z);
      luce.userData = { forza: 2.6, fase: 5.1 + a.x };
      scena.add(luce);
      lumi.push(luce);
      // sopra lo scriptorium l'incensiere, appeso al soffitto, che fuma
      incensiere(a.x + verso * 0.5, 2.5, a.z - 0.7);
    } else if (a.tipo === "altare") {
      // L'ALTARE VOTIVO (40K): tre gradini di pietra col drappo rosso, e su
      // ogni gradino le candele, con la cera colata dai bordi
      const verso = a.x < 0 ? 1 : -1;
      const gradini = [[0.8, 0.5], [0.6, 0.3], [0.4, 0.25]];
      let y = 0;
      gradini.forEach(([lato, alto], k) => {
        cubo(lato, alto, lato, matSasso, a.x, y + alto / 2, a.z);
        y += alto;
        const giro = k === 2 ? 4 : k === 1 ? 6 : 9;
        for (let c = 0; c < giro; c++) {
          const ang = (c / giro) * Math.PI * 2 + k;
          const r = lato / 2 - 0.06;
          candela(a.x + Math.cos(ang) * r, y, a.z + Math.sin(ang) * r);
        }
        for (let c = 0; c < 4; c++) {
          const goccia = new Mesh(geoGoccia, matCera);
          goccia.scale.set(1, 1.8 + (c % 2), 1);
          goccia.position.set(a.x + verso * (lato / 2 + 0.005), y - 0.04 - (c % 2) * 0.03, a.z - lato / 3 + (c * lato) / 4.5);
          scena.add(goccia);
        }
      });
      cubo(0.02, 0.42, 0.5, matVelluto, a.x + verso * 0.405, 0.27, a.z);
      cubo(0.14, 0.11, 0.1, matOttone, a.x, y + 0.055, a.z);
      sigillo(a.x + verso * 0.42, 0.44, a.z + 0.18, verso, 1);
      const luce = new PointLight(new Color(LUCE_FIAMMA), 3, 5, 2);
      luce.position.set(a.x + verso * 0.4, 1.4, a.z);
      luce.userData = { forza: 3, fase: 1.3 + a.z };
      scena.add(luce);
      lumi.push(luce);
      incensiere(a.x + verso * 0.6, 2.2, a.z - 0.1);
    } else if (a.tipo === "console") {
      // LA CONSOLE DEL MECHANICUS: un armadio di ferro col piano inclinato
      // dei tasti, lo schermo verde che scorre, i cavi che salgono ai tubi
      const verso = a.x < 0 ? 1 : -1;
      cubo(0.48, 1.02, 0.5, matAcciaio, a.x, 0.51, a.z);
      const piano2 = cubo(0.42, 0.04, 0.5, matAcciaio, a.x + verso * 0.06, 1.06, a.z);
      piano2.rotation.z = -0.45 * verso;
      for (let k = 0; k < 6; k++) {
        const tasto = cubo(0.05, 0.02, 0.05, k % 3 === 0 ? matSpia[0] : k % 3 === 1 ? matSpia[1] : matSpia[2], a.x + verso * (0.02 + (k % 2) * 0.1), 1.09 + (k % 2) * 0.04, a.z - 0.15 + Math.floor(k / 2) * 0.15);
        tasto.rotation.z = -0.45 * verso;
      }
      const schermo = new Mesh(tieni(new PlaneGeometry(0.36, 0.3)), matSchermo());
      schermo.position.set(a.x + verso * 0.252, 0.72, a.z);
      schermo.rotation.y = verso * Math.PI / 2;
      scena.add(schermo);
      cubo(0.02, 0.36, 0.42, matOttone, a.x + verso * 0.246, 0.72, a.z);
      sigillo(a.x + verso * 0.255, 0.4, a.z + 0.14, verso, 2);
      cavi.push([new Vector3(a.x - verso * 0.2, 1.0, a.z), new Vector3(a.x - verso * 0.3, 2.6, a.z + 0.1), new Vector3(p.confini.x0 * (a.x < 0 ? 1 : -1) + verso * 0.17, 5.2, a.z + 0.2)]);
      const luce = new PointLight(new Color("#4dff7a"), 1.2, 3, 2);
      luce.position.set(a.x + verso * 0.6, 0.9, a.z);
      scena.add(luce);
      fumo(a.x, 1.1, a.z - 0.2, "#9aa0a0", 0.5, 0.25, 4);
    } else if (a.tipo === "candelabro") {
      // IL CANDELABRO VOTIVO: un'asta di ferro con tre giri di candele
      cilindro(0.18, 0.22, 0.06, matFerro, a.x, 0.03, a.z);
      cilindro(0.025, 0.03, 1.6, matFerro, a.x, 0.83, a.z);
      [[1.0, 0.24, 8], [1.3, 0.17, 6], [1.6, 0.1, 4]].forEach(([y, r, n], k) => {
        const anello = new Mesh(tieni(new TorusGeometry(r, 0.012, 6, 24)), matFerro);
        anello.rotation.x = Math.PI / 2;
        anello.position.set(a.x, y, a.z);
        scena.add(anello);
        for (let c = 0; c < n; c++) {
          const ang = (c / n) * Math.PI * 2 + k * 0.4;
          candela(a.x + Math.cos(ang) * r, y, a.z + Math.sin(ang) * r);
        }
      });
      const luce = new PointLight(new Color(LUCE_FIAMMA), 2.2, 4, 2);
      luce.position.set(a.x, 1.5, a.z);
      luce.userData = { forza: 2.2, fase: a.z };
      scena.add(luce);
      lumi.push(luce);
    } else if (a.tipo === "guerra") {
      // IL TAVOLO DA GUERRA (Fantasy): legno spesso, la mappa disegnata, le
      // pedine delle due parti, le candele
      const lungo = (a.lungo || a.mezzo) * 2;
      const largo = a.mezzo * 2;
      cubo(largo, 0.09, lungo, matScuro, a.x, 0.8, a.z);
      for (const dz of [-1, 1]) {
        cubo(0.1, 0.72, 0.1, matScuro, a.x - largo / 2 + 0.12, 0.38, a.z + dz * (lungo / 2 - 0.2));
        cubo(0.1, 0.72, 0.1, matScuro, a.x + largo / 2 - 0.12, 0.38, a.z + dz * (lungo / 2 - 0.2));
      }
      cubo(0.08, 0.08, lungo - 0.4, matScuro, a.x, 0.2, a.z);
      const mappa = tieni(tramaMappa());
      mappa.anisotropy = anis;
      const carta = new Mesh(tieni(new PlaneGeometry(largo - 0.12, lungo - 0.12)), tieni(new MeshLambertMaterial({ map: mappa })));
      carta.rotation.x = -Math.PI / 2;
      carta.position.set(a.x, 0.847, a.z);
      scena.add(carta);
      const r = caso(Math.round(a.z * 10) + 3);
      for (let k = 0; k < 14; k++) {
        const parte = k % 2;
        const x = a.x + (r() - 0.5) * (largo - 0.4);
        const z = a.z + (parte ? 0.2 : -0.9) + r() * 0.7;
        const pedina = new Mesh(k % 5 === 0 ? geoBandierina : geoPedina, matPedine[parte]);
        pedina.position.set(x, k % 5 === 0 ? 0.92 : 0.87, z);
        scena.add(pedina);
      }
      for (const dz of [-1, 1]) candela(a.x + 0.42, 0.845, a.z + dz * (lungo / 2 - 0.15));
      const luce = new PointLight(new Color(TEMI_WARHAMMER[1].fuoco), 2.6, 5, 2);
      luce.position.set(a.x, 1.5, a.z);
      luce.userData = { forza: 2.6, fase: 3.3 + a.z };
      scena.add(luce);
      lumi.push(luce);
      // sotto, una pelle stesa sulle lastre
      const pelle = new Mesh(tieni(new CircleGeometry(1, 24)), matPelle);
      pelle.rotation.x = -Math.PI / 2;
      pelle.scale.set(largo + 0.5, lungo / 2 + 0.6, 1);
      pelle.position.set(a.x, 0.008, a.z);
      scena.add(pelle);
    } else if (a.tipo === "sgabello") {
      // lo sgabello a tre gambe della sala d'arme
      cilindro(0.22, 0.2, 0.06, matScuro, a.x, 0.47, a.z);
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2;
        const gamba = cubo(0.045, 0.48, 0.045, matScuro, a.x + Math.cos(ang) * 0.13, 0.23, a.z + Math.sin(ang) * 0.13);
        gamba.rotation.set(Math.sin(ang) * 0.15, 0, -Math.cos(ang) * 0.15);
      }
    } else if (a.tipo === "rastrelliera") {
      // LA RASTRELLIERA D'ARMI: due ritti di legno, le lance, le spade con la
      // punta in giù e uno scudo appoggiato, con il suo stemma
      const verso = a.x < 0 ? 1 : -1;
      for (const dz of [-0.38, 0.38]) cubo(0.07, 1.75, 0.07, matScuro, a.x, 0.875, a.z + dz);
      cubo(0.28, 0.07, 0.86, matScuro, a.x, 0.035, a.z);
      for (const y of [0.3, 1.45]) cubo(0.06, 0.06, 0.82, matScuro, a.x, y, a.z);
      for (const dz of [-0.27, -0.17, -0.07]) {
        cilindro(0.016, 0.018, 1.9, matScuro, a.x, 0.98, a.z + dz);
        const punta = new Mesh(geoPunta, matAcciaio);
        punta.position.set(a.x, 2.0, a.z + dz);
        scena.add(punta);
      }
      for (const dz of [0.12, 0.27]) {
        cubo(0.01, 0.9, 0.05, matAcciaio, a.x, 0.62, a.z + dz);
        cubo(0.03, 0.03, 0.2, matOttone, a.x, 1.08, a.z + dz);
        cubo(0.035, 0.16, 0.035, matCuoio[2], a.x, 1.17, a.z + dz);
        const pomo = new Mesh(geoPomo, matOttone);
        pomo.position.set(a.x, 1.27, a.z + dz);
        scena.add(pomo);
      }
      scudo(a.x + verso * 0.2, 0.36, a.z + 0.05, verso, 1, 0.3, 0.25);
    } else if (a.tipo === "barili") {
      // i barili cerchiati di ferro, uno in piedi e un barilotto sopra, coricato
      const botte = new Mesh(geoBotte, matBotte);
      botte.position.set(a.x, 0, a.z);
      scena.add(botte);
      for (const y of [0.1, 0.52]) {
        const cerchio = new Mesh(geoCerchio, matFerro);
        cerchio.rotation.x = Math.PI / 2;
        cerchio.position.set(a.x, y, a.z);
        scena.add(cerchio);
      }
      const piccola = new Mesh(geoBotte, matBotte);
      piccola.scale.setScalar(0.55);
      piccola.rotation.z = Math.PI / 2;
      piccola.position.set(a.x + 0.17, 0.75, a.z);
      scena.add(piccola);
    } else if (a.tipo === "baule") {
      // il baule: legno scuro, il coperchio a botte, le fasce di ferro e la serratura
      const verso = a.x < 0 ? 1 : -1;
      cubo(0.42, 0.3, 0.6, matScuro, a.x, 0.15, a.z);
      const coperchio = new Mesh(tieni(new CylinderGeometry(0.21, 0.21, 0.6, 16, 1, false, 0, Math.PI)), matScuro);
      coperchio.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
      coperchio.position.set(a.x, 0.3, a.z);
      scena.add(coperchio);
      for (const dz of [-0.22, 0, 0.22]) cubo(0.44, 0.31, 0.025, matFerro, a.x, 0.155, a.z + dz);
      cubo(0.02, 0.07, 0.06, matOttone, a.x + verso * 0.215, 0.27, a.z);
    } else if (a.tipo === "tavolino") {
      // LA SALA DA TE' (scelta del lettore): il tavolino basso laccato, il
      // servizio da tè, un libro aperto
      const lungo = (a.lungo || a.mezzo) * 2;
      const largo = a.mezzo * 2;
      cubo(largo, 0.05, lungo, matLacca, a.x, 0.36, a.z);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) cubo(0.07, 0.34, 0.07, matLacca, a.x + dx * (largo / 2 - 0.08), 0.17, a.z + dz * (lungo / 2 - 0.08));
      const teiera = new Mesh(tieni(new SphereGeometry(0.09, 16, 12)), matCeramica);
      teiera.scale.set(1, 0.85, 1);
      teiera.position.set(a.x, 0.465, a.z - 0.25);
      scena.add(teiera);
      const beccuccio = cilindro(0.015, 0.025, 0.12, matCeramica, a.x + 0.1, 0.48, a.z - 0.25);
      beccuccio.rotation.z = -0.9;
      for (const dz of [0, 0.16]) cilindro(0.035, 0.03, 0.06, matCeramica, a.x - 0.14, 0.415, a.z - 0.2 + dz);
      libroAperto(a.x, 0.39, a.z + 0.4, 0, Math.PI / 2 + 0.15);
    } else if (a.tipo === "cuscino") {
      // lo zabuton, il cuscino per sedersi a terra
      cubo(a.mezzo * 2, 0.08, a.mezzo * 2, matCuscino, a.x, 0.04, a.z);
    } else if (a.tipo === "ciliegio") {
      // il ciliegio fiorito in un vaso grande, e i petali che cadono attorno
      cilindro(0.3, 0.22, 0.45, matCeramica, a.x, 0.225, a.z);
      const tronco = cilindro(0.04, 0.08, 1.6, matTronco, a.x, 1.2, a.z);
      tronco.rotation.z = 0.08;
      const r = caso(Math.round(a.x * 10) + 3);
      for (let k = 0; k < 14; k++) {
        const ang = r() * Math.PI * 2;
        const d = 0.15 + r() * 0.45;
        const fiori = new Mesh(geoFiori, matFiori);
        fiori.position.set(a.x + Math.cos(ang) * d, 1.7 + r() * 0.7, a.z + Math.sin(ang) * d);
        fiori.scale.setScalar(0.7 + r() * 0.6);
        scena.add(fiori);
      }
    } else if (a.tipo === "bonsai") {
      // il bonsai sul suo vaso basso, negli angoli
      cubo(a.mezzo * 2, 0.4, a.mezzo * 2, matLacca, a.x, 0.2, a.z);
      cubo(a.mezzo * 1.6, 0.1, a.mezzo * 1.2, matCeramica, a.x, 0.45, a.z);
      const tronco = cilindro(0.025, 0.05, 0.4, matTronco, a.x, 0.68, a.z);
      tronco.rotation.z = 0.35;
      for (const [dx, dy, dz, sc] of [[-0.08, 0.86, 0, 1], [0.1, 0.8, 0.05, 0.8], [0.02, 0.96, -0.06, 0.7]]) {
        const chioma = new Mesh(geoFiori, matFoglie);
        chioma.position.set(a.x + dx, dy, a.z + dz);
        chioma.scale.set(sc * 1.4, sc * 0.7, sc * 1.2);
        scena.add(chioma);
      }
    } else if (a.tipo === "pilastro") {
      // un pilastro del portale di legno rosso, alla porta (le travi in alto
      // le mette la porta, che sa dove sono tutt'e due)
      cilindro(a.mezzo, a.mezzo * 1.1, 2.95, matVermiglio, a.x, 1.475, a.z);
      cilindro(a.mezzo * 1.4, a.mezzo * 1.4, 0.12, matNero, a.x, 0.06, a.z);
    } else if (a.tipo === "lanterna") {
      // la lanterna di pietra: basamento, colonna, il lume acceso, il tetto
      cubo(0.36, 0.1, 0.36, matPietraLanterna, a.x, 0.05, a.z);
      cilindro(0.07, 0.09, 0.5, matPietraLanterna, a.x, 0.35, a.z);
      cubo(0.32, 0.06, 0.32, matPietraLanterna, a.x, 0.63, a.z);
      cubo(0.2, 0.2, 0.2, matLume, a.x, 0.76, a.z);
      cilindro(0.04, 0.3, 0.16, matPietraLanterna, a.x, 0.94, a.z);
      cilindro(0.04, 0.05, 0.08, matPietraLanterna, a.x, 1.06, a.z);
      const l = new PointLight(new Color(TEMA_MANGA.luce), 1.6, 3, 2);
      l.position.set(a.x, 0.8, a.z - 0.2);
      l.userData = { forza: 1.6, fase: a.x };
      scena.add(l);
      lumi.push(l);
    } else if (a.tipo === "mappamondo") {
      // il mappamondo sul suo piedistallo, col meridiano d'ottone
      cilindro(0.26, 0.3, 0.05, matScuro, a.x, 0.025, a.z);
      cilindro(0.04, 0.06, 0.62, matScuro, a.x, 0.36, a.z);
      const globo = new Mesh(tieni(new SphereGeometry(0.34, 32, 20)), tieni(new MeshStandardMaterial({ map: tieni(tramaGlobo()), roughness: 0.7, metalness: 0 })));
      globo.position.set(a.x, 1.02, a.z);
      globo.rotation.z = 0.41;
      scena.add(globo);
      globi.push(globo);
      const meridiano = new Mesh(tieni(new TorusGeometry(0.38, 0.015, 6, 40)), tieni(new MeshStandardMaterial({ color: new Color("#b08d47"), roughness: 0.35, metalness: 0.8 })));
      meridiano.position.set(a.x, 1.02, a.z);
      meridiano.rotation.set(0, Math.PI / 2, 0.41);
      scena.add(meridiano);
    } else if (fu) {
      // NELL'ANGOLO DEI FUMETTI il leggio e' un espositore di metallo nero
      // col pannello delle statistiche e il filo di luce arancio: niente
      // legno antico ne' candelabri
      const st = statistiche[a.stat];
      const matStat = st ? tieni(new MeshBasicMaterial({ map: tieni(paginaDi(st)), color: new Color(0.95, 0.95, 0.95), toneMapped: false })) : matPagine;
      cilindro(0.025, 0.025, 1.0, matNero, a.x, 0.5, a.z);
      cilindro(0.18, 0.2, 0.03, matNero, a.x, 0.015, a.z);
      const pannello = new Group();
      pannello.position.set(a.x, 1.1, a.z + 0.02);
      pannello.rotation.x = 0.5;
      cubo(0.6, 0.03, 0.44, matNero, 0, 0, 0, pannello);
      cubo(0.6, 0.012, 0.012, matLed, 0, -0.012, 0.226, pannello);
      const foglio = new Mesh(tieni(new PlaneGeometry(0.54, 0.38)), matStat);
      foglio.rotation.x = -Math.PI / 2;
      foglio.position.y = 0.017;
      pannello.add(foglio);
      scena.add(pannello);
    } else {
      // il leggio col suo libro aperto sulle statistiche della biblioteca, e
      // accanto un candelabro a tre braccia
      cilindro(0.05, 0.07, 1.02, matLegno, a.x, 0.51, a.z);
      cilindro(0.2, 0.24, 0.04, matLegno, a.x, 0.02, a.z);
      const tavola = new Mesh(tieni(new BoxGeometry(0.56, 0.03, 0.4)), matLegno);
      tavola.position.set(a.x, 1.08, a.z + 0.02);
      tavola.rotation.x = 0.5;
      scena.add(tavola);
      const st = statistiche[a.stat];
      const matStat = st ? tieni(new MeshBasicMaterial({ map: tieni(paginaDi(st)), color: new Color(0.95, 0.92, 0.84), toneMapped: false })) : matPagine;
      libroAperto(a.x, 1.105, a.z + 0.03, 0.5, 0, matStat);
      const cx = a.x + (a.x < 0 ? -0.22 : 0.22);
      const cz = a.z - 0.22;
      cilindro(0.02, 0.03, 1.5, matFerro, cx, 0.75, cz);
      cilindro(0.14, 0.17, 0.03, matFerro, cx, 0.015, cz);
      const braccio = new Mesh(tieni(new BoxGeometry(0.44, 0.02, 0.02)), matFerro);
      braccio.position.set(cx, 1.46, cz);
      scena.add(braccio);
      for (const dx of [-0.21, 0, 0.21]) candela(cx + dx, dx ? 1.47 : 1.5, cz);
    }
  }

  // IL CAMINO del vecchio mago, in fondo alla sala dei Libri (dove lo mette
  // la pianta, `CAMINO`): stipiti e architrave di pietra, la mensola con le
  // candele e i tomi, il focolare, i ceppi e il fuoco che trema
  for (const d of p.decori || []) {
    if (d.cosa !== "camino") continue;
    const z0 = p.confini.z0;
    const fondo = CAMINO.fondo;
    const matSasso = tieni(new MeshStandardMaterial({ map: intonaco, color: new Color("#8a7a68"), roughness: 0.95, metalness: 0 }));
    const blocco = (w, h, dz, x, y, z, mat = matSasso) => {
      const m = new Mesh(tieni(new BoxGeometry(w, h, dz)), mat);
      m.position.set(x, y, z);
      scena.add(m);
      return m;
    };
    const bocca = 1.25;
    const stipite = 0.34;
    for (const lato of [-1, 1]) blocco(stipite, bocca, fondo, d.x + lato * (d.w / 2 - stipite / 2), bocca / 2, z0 + fondo / 2);
    blocco(d.w, d.h - bocca - 0.12, fondo - 0.04, d.x, (bocca + d.h - 0.12) / 2, z0 + (fondo - 0.04) / 2);
    // la mensola, un dito più larga e più fonda
    blocco(d.w + 0.24, 0.12, fondo + 0.14, d.x, d.h - 0.06, z0 + (fondo + 0.14) / 2, matLegno);
    // dentro, il nero della cappa e il focolare
    blocco(d.w - 2 * stipite, bocca, 0.02, d.x, bocca / 2, z0 + 0.02, tieni(new MeshBasicMaterial({ color: new Color("#070504") })));
    blocco(d.w + 0.3, 0.05, fondo + 0.35, d.x, 0.025, z0 + (fondo + 0.35) / 2);
    const matCeppo = tieni(new MeshStandardMaterial({ map: legno, color: new Color(0.38, 0.24, 0.14), roughness: 0.9, metalness: 0 }));
    for (const [dx, ry, y] of [[-0.12, 0.3, 0.1], [0.12, -0.35, 0.1], [0, 0.05, 0.22]]) {
      const ceppo = new Mesh(tieni(new CylinderGeometry(0.06, 0.07, 0.75, 8)), matCeppo);
      ceppo.rotation.set(0, ry, Math.PI / 2);
      ceppo.position.set(d.x + dx, y, z0 + fondo * 0.45);
      scena.add(ceppo);
    }
    for (const [dx, y, g] of [[0, 0.42, 1.1], [-0.18, 0.34, 0.7], [0.18, 0.34, 0.75], [0, 0.6, 0.6]]) fiamma(d.x + dx, y, z0 + fondo * 0.45, g);
    const fuoco = new PointLight(new Color(TEMA_LIBRI.fuoco), 9, 9, 2);
    fuoco.position.set(d.x, 0.6, z0 + fondo + 0.3);
    fuoco.userData = { forza: 9, fase: 0.7 };
    scena.add(fuoco);
    lumi.push(fuoco);
    // sulla mensola: le candele ai lati e due pile di tomi
    for (const lato of [-1, 1]) {
      candela(d.x + lato * (d.w / 2 - 0.05), d.h, z0 + fondo / 2 + 0.05);
      candela(d.x + lato * (d.w / 2 - 0.16), d.h, z0 + fondo / 2 + 0.12);
      pilaDiTomi(d.x + lato * 0.45, d.h, z0 + fondo / 2 + 0.05, 2 + (lato > 0 ? 1 : 0), lato > 0 ? 3 : 8);
    }
  }

  // LA STANZA DI WARHAMMER PIU' RICCA (il lettore: «rendiamola più ricca»,
  // e ha scelto tutto): nel 40K ferro e grate, le macchine del Mechanicus
  // coi tubi e il vapore, le catene fra le colonne, i sigilli di purezza;
  // nel Fantasy la sala d'arme di legno, le travi, i drappi, gli scudi
  // sulle colonne e il focolare. Niente figure: solo oggetti e architettura.
  if (wh) {
    const { x0, x1, z0, z1 } = p.confini;
    const lunga2 = z1 - z0;
    const zMezzo2 = (z0 + z1) / 2;
    const ultima = p.file[p.file.length - 1];
    // gli zoccoli: piastre rivettate nel 40K, boiserie nel Fantasy
    for (const [lato, fai] of [[-1, tramaPiastre], [1, tramaBoiserie]]) {
      const fascia = (lungo, x, z, ry) => {
        const t = tieni(fai());
        t.anisotropy = anis;
        t.repeat.set(Math.max(1, Math.round(lungo / 1.1)), 1);
        piano(lungo, ALTO_BOISERIE, tieni(new MeshStandardMaterial({ map: t, roughness: lato < 0 ? 0.5 : 0.6, metalness: lato < 0 ? 0.6 : 0 })), x, ALTO_BOISERIE / 2, z, 0, ry);
      };
      const muro = lato < 0 ? x0 : x1;
      fascia(lunga2, muro - lato * 0.01, zMezzo2, lato < 0 ? Math.PI / 2 : -Math.PI / 2);
      fascia(larga / 2, (lato * larga) / 4, z0 + 0.01, 0);
      fascia(larga / 2, (lato * larga) / 4, z1 - 0.01, Math.PI);
    }
    // LE TRAVI sopra le corsie: di ferro nel 40K, di legno scuro nel Fantasy,
    // una per fila e una per il lungo
    const matTrave = { [-1]: matAcciaio, [1]: tieni(new MeshStandardMaterial({ map: legno, color: new Color(0.4, 0.28, 0.18), roughness: 0.8, metalness: 0 })) };
    const yTrave = imposta + 0.12;
    for (const lato of [-1, 1]) {
      const largoLato = x1 - mezzaNavata;
      for (const z of p.file) {
        const t = new Mesh(tieni(new BoxGeometry(largoLato, 0.22, 0.18)), matTrave[lato]);
        t.position.set(lato * (mezzaNavata + largoLato / 2), yTrave, z);
        scena.add(t);
      }
      const lungo = new Mesh(tieni(new BoxGeometry(0.2, 0.2, p.file[0] - ultima)), matTrave[lato]);
      lungo.position.set(lato * (mezzaNavata + largoLato / 2), yTrave + 0.2, (p.file[0] + ultima) / 2);
      scena.add(lungo);
    }
    // nel 40K: i cavi che pendono fra le travi delle corsie, e le catene fra le colonne
    const catene = [];
    for (let j = 0; j + 1 < p.file.length; j++) {
      const za = p.file[j];
      const zb = p.file[j + 1];
      for (const x of [-(mezzaNavata + 0.6), -(x1 - 0.6), -(mezzaNavata + (x1 - mezzaNavata) / 2)]) cavi.push([new Vector3(x, yTrave - 0.1, za), new Vector3(x + 0.05, yTrave - 0.55, (za + zb) / 2), new Vector3(x, yTrave - 0.1, zb)]);
      catene.push([new Vector3(-mezzaNavata, 3.3, za), new Vector3(-mezzaNavata + 0.05, 2.85, (za + zb) / 2), new Vector3(-mezzaNavata, 3.3, zb)]);
    }
    // I TUBI del Mechanicus lungo il muro del 40K, sopra i quadri, con le
    // staffe, le valvole e il vapore che sfiata
    // (il grosso di ferro, il sottile d'ottone: sul muro scuro si leggono)
    const lungoIlMuro = (y) => new CatmullRomCurve3([new Vector3(x0 + 0.14, y, z1), new Vector3(x0 + 0.14, y, z0 + 0.14), new Vector3(-0.45, y, z0 + 0.14)], false, "catmullrom", 0.02);
    const grosso = [new TubeGeometry(lungoIlMuro(5.3), 96, 0.07, 8, false), new TubeGeometry(new CatmullRomCurve3([new Vector3(x0 + 0.14, 5.3, z0 + 0.3), new Vector3(x0 + 0.14, 0.05, z0 + 0.3)]), 8, 0.07, 8, false)];
    scena.add(new Mesh(tieni(mergeGeometries(grosso)), matAcciaio));
    for (const t of grosso) t.dispose();
    scena.add(new Mesh(tieni(new TubeGeometry(lungoIlMuro(5.5), 96, 0.045, 8, false)), matOttone));
    for (let z = z1 - 0.8; z > z0 + 0.5; z -= 1.7) cubo(0.24, 0.32, 0.06, matFerro, x0 + 0.12, 5.4, z);
    for (let z = z1 - 2.5, k = 0; z > z0 + 0.5; z -= 4.1, k++) {
      cubo(0.16, 0.16, 0.16, matOttone, x0 + 0.17, 5.3, z);
      fumo(x0 + 0.24, 5.38, z, "#b8b8b8", 0.55, 0.32, 5);
    }
    // i cavi e le catene, una geometria per tipo
    const curve = (punti, r) => punti.map((pp) => new TubeGeometry(new CatmullRomCurve3(pp), 16, r, 5, false));
    for (const [elenco, r, mat] of [[cavi, 0.022, matNero], [catene, 0.016, matFerro]]) {
      if (!elenco.length) continue;
      const g = curve(elenco, r);
      scena.add(new Mesh(tieni(mergeGeometries(g)), mat));
      for (const t of g) t.dispose();
    }
    // sulle colonne, sotto il fuoco: i sigilli di purezza nel 40K, gli scudi
    // con gli stemmi nel Fantasy
    p.file.forEach((z, j) => {
      sigillo(-mezzaNavata + 0.19, 1.4, z, 1, j);
      scudo(mezzaNavata - 0.2, 1.35, z, -1, j + 2, 0.24);
    });
    // I DRAPPI del Fantasy, appesi alle travi in mezzo a ogni corsia, verso la navata
    const drappo = stendardoDi("", 1);
    for (let j = 0; j + 1 < p.file.length; j++) {
      const m = new Mesh(tieni(new PlaneGeometry(0.9, 1.3)), drappo);
      m.position.set(mezzaNavata + 0.9, yTrave - 0.75, (p.file[j] + p.file[j + 1]) / 2);
      m.rotation.y = -Math.PI / 2;
      scena.add(m);
    }
    // IL FOCOLARE della sala d'arme, dove la pianta lo mette (muro di destra)
    for (const d of p.decori || []) {
      if (d.cosa !== "focolare") continue;
      const zc = d.x;
      const fondo = FOCOLARE.fondo;
      const xc = x1 - fondo / 2;
      for (const dz of [-1, 1]) cubo(fondo, d.h, 0.3, matSasso, xc, d.h / 2, zc + dz * (d.w / 2 - 0.15));
      cubo(fondo, 0.3, d.w, matSasso, xc, d.h - 0.15, zc);
      cubo(fondo + 0.12, 0.08, d.w + 0.2, matTrave[1], xc - 0.06, d.h + 0.04, zc);
      cubo(0.02, d.h - 0.3, d.w - 0.6, tieni(new MeshBasicMaterial({ color: new Color("#070504") })), x1 - 0.02, (d.h - 0.3) / 2, zc);
      cubo(fondo + 0.3, 0.05, d.w + 0.3, matSasso, x1 - (fondo + 0.3) / 2, 0.025, zc);
      for (const [dz, y, ry] of [[-0.12, 0.09, 0.3], [0.12, 0.09, -0.3], [0, 0.2, 0]]) {
        const ceppo = new Mesh(tieni(new CylinderGeometry(0.055, 0.065, 0.6, 8)), matBotte);
        ceppo.rotation.set(Math.PI / 2, ry, 0);
        ceppo.position.set(x1 - fondo * 0.5, y, zc + dz);
        scena.add(ceppo);
      }
      for (const [dz, y, g] of [[0, 0.36, 0.95], [-0.15, 0.28, 0.6], [0.15, 0.3, 0.65]]) fiamma(x1 - fondo * 0.5, y, zc + dz, g);
      const fuoco = new PointLight(new Color(TEMI_WARHAMMER[1].fuoco), 8, 8, 2);
      fuoco.position.set(x1 - fondo - 0.3, 0.6, zc);
      fuoco.userData = { forza: 8, fase: 2.9 };
      scena.add(fuoco);
      lumi.push(fuoco);
      for (const dz of [-1, -0.8, 0.8, 1]) candela(xc - 0.1, d.h + 0.08, zc + dz * (d.w / 2 - 0.08));
    }
  }

  // le cere e le fiammelle, tutte insieme
  const cere = new InstancedMesh(tieni(new CylinderGeometry(0.014, 0.016, 0.12, 8)), matCera, lumini.length);
  const posa = new Matrix4();
  const puntiFiamma = new Float32Array(lumini.length * 3);
  lumini.forEach((c, i) => {
    cere.setMatrixAt(i, posa.makeTranslation(c.x, c.y + 0.06, c.z));
    puntiFiamma.set([c.x, c.y + 0.17, c.z], i * 3);
  });
  cere.frustumCulled = false;
  scena.add(cere);
  const geoFiamme = tieni(new BufferGeometry());
  geoFiamme.setAttribute("position", new Float32BufferAttribute(puntiFiamma, 3));
  const matFiamme = tieni(new PointsMaterial({ map: alone, size: 0.3, transparent: true, blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }));
  const fiammelle = new Points(geoFiamme, matFiamme);
  fiammelle.frustumCulled = false;
  scena.add(fiammelle);

  const lanterna = new PointLight(new Color("#ffc890"), 3.4, 9, 1.6);
  lanterna.position.set(0.22, -0.18, 0.1);
  camera.add(lanterna);

  // ---- le porte fra le stanze --------------------------------------------
  // un arco di pietra nel muro dell'ingresso, aperto su una luce (rossa
  // verso Warhammer), col nome sopra (un'insegna della pianta); chi ci spinge contro passa
  for (const porta of p.porte || []) {
    const alta = 2.4;
    // la porta guarda fuori lungo (nx, nz): l'arco sta un dito dentro dal
    // muro, voltato verso la stanza, e i suoi stipiti ai lati
    const dentro = (d) => ({ x: porta.x - porta.nx * d, z: porta.z - porta.nz * d });
    const ry = Math.atan2(-porta.nx, -porta.nz);
    const lx = porta.nz;
    const lz = -porta.nx;
    const sulla = dentro(0.03);
    const luce = new Mesh(tieni(new PlaneGeometry(porta.largo, alta)), tieni(new MeshBasicMaterial({ map: tieni(tramaPorta(porta.verso)), transparent: true, fog: false })));
    luce.position.set(sulla.x, alta / 2, sulla.z);
    luce.rotation.y = ry;
    scena.add(luce);
    const pietra = dentro(0.06);
    for (const lato of [-1, 1]) {
      const st = cubo(0.14, alta * 0.78, 0.12, matPietra, pietra.x + lato * lx * (porta.largo / 2 + 0.07), (alta * 0.78) / 2, pietra.z + lato * lz * (porta.largo / 2 + 0.07));
      st.rotation.y = ry;
    }
    const chiave = cubo(0.2, 0.2, 0.14, matPietra, pietra.x, alta + 0.08, pietra.z);
    chiave.rotation.set(0, ry, Math.PI / 4, "YXZ");
    // IL PORTALE di legno rosso attorno alla porta della stanza dei Manga:
    // sopra i suoi pilastri (nella pianta) la trave larga e quella sottile
    const pilastri = p.arredi.filter((a) => a.tipo === "pilastro" && Math.abs(a.x - porta.x) < porta.largo);
    if (pilastri.length === 2) {
      const da = Math.min(...pilastri.map((a) => a.x));
      const a = Math.max(...pilastri.map((x) => x.x));
      const zp = pilastri[0].z;
      cubo(a - da + 0.7, 0.14, 0.2, matVermiglio, (da + a) / 2, 3.0, zp);
      cubo(a - da + 0.9, 0.08, 0.24, matNero, (da + a) / 2, 3.11, zp);
      cubo(a - da + 0.3, 0.1, 0.12, matVermiglio, (da + a) / 2, 2.7, zp);
    }
    // niente luce dietro la porta: brilla gia' da se' (la trama e' senza
    // ombre), e nella rotonda erano quattro luci in piu' su undici, che ogni
    // pixel della scena somma (il tablet del lettore: «l'ingresso lagga»)
  }
  let portaPassata = false;

  // I POSTER: le immagini arrivano dopo, una per cornice e ognuna appena
  // c'e' (`arrivato`), dentro la sua misura (intere, centrate sul fondo
  // scuro della tavola)
  if (cornici.length && poster) {
    const mostrate = new Set();
    const mostra = (i, url) => {
      if (!url || mostrate.has(i) || !cornici[i]) return;
      mostrate.add(i);
      const img = new Image();
      img.onload = () => {
        if (finita) return;
        const c = cornici[i];
        const t = tieni(trama(img, false));
        t.anisotropy = anis;
        c.mat.map = t;
        c.mat.needsUpdate = true;
        // l'immagine intera nel suo posto, e la cornice attorno a lei
        const r = img.naturalWidth / img.naturalHeight || 1;
        const w = Math.min(c.w, c.h * r);
        const h = w / r;
        c.tavola.scale.set(w, h, 1);
        c.bordo.scale.set(w + (c.margine ?? 0.1), h + (c.margine ?? 0.1), 1);
        c.g.visible = true;
      };
      img.src = url;
    };
    Promise.resolve()
      .then(() => poster(cornici.map((c) => c.lato), (i, url) => !finita && mostra(i, url)))
      .catch(() => {});
  }

  // ---- il pulviscolo ------------------------------------------------------
  let polvere = null;
  if (!calmo) {
    const r = caso(41);
    const n = 260;
    const punti = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      punti[i * 3] = p.confini.x0 + r() * larga;
      punti[i * 3 + 1] = 0.3 + r() * (p.soffitto - 0.6);
      punti[i * 3 + 2] = p.confini.z0 + r() * lunga;
    }
    const g = tieni(new BufferGeometry());
    g.setAttribute("position", new Float32BufferAttribute(punti, 3));
    // nella stanza di Warhammer la polvere sono braci che salgono, ognuna
    // del fuoco della sua meta'; in quella dei Manga petali di ciliegio che
    // scendono piano
    if (wh) {
      const tinte = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) new Color(temaDelLato(punti[i * 3]).brace).toArray(tinte, i * 3);
      g.setAttribute("color", new Float32BufferAttribute(tinte, 3));
    }
    polvere = new Points(g, tieni(new PointsMaterial({ color: wh ? new Color(1, 1, 1) : mg ? new Color(TEMA_MANGA.brace) : accento, vertexColors: wh, map: alone, size: wh ? 0.05 : mg ? 0.06 : 0.035, transparent: true, opacity: wh ? 0.75 : mg ? 0.85 : 0.5, blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true })));
    scena.add(polvere);
  }

  // ---- chi cammina --------------------------------------------------------
  const pos = { x: p.partenza.x, z: p.partenza.z };
  let imbardata = p.partenza.verso;
  let beccheggio = 0;
  const vel = { x: 0, z: 0 };
  let cammino = 0;
  const tasti = new Set();
  // a dito il mouse non si blocca: si guarda trascinando e si prende toccando
  const stato = { bloccato: false, libero: dito || !("requestPointerLock" in telaScena) };
  // le due levette (`lib/levetta.js`): la sinistra cammina (avanti e di
  // lato), la destra gira e alza lo sguardo; null lasciate
  let spinta = null;
  let sguardo = null;
  const diStato = () => su.stato?.({ ...stato });

  // ---- puntare e prendere -------------------------------------------------
  const raggio = new Raycaster();
  raggio.far = BRACCIO;
  const mira = new Vector2(0, 0);
  let puntato = null;
  const evidenza = new Mesh(
    tieni(new BoxGeometry(1, 1, 1)),
    tieni(new MeshBasicMaterial({ color: accento, transparent: true, opacity: 0.26, blending: AdditiveBlending, depthWrite: false }))
  );
  evidenza.visible = false;
  scena.add(evidenza);

  function cercaPuntato() {
    raggio.setFromCamera(mira, camera);
    const davanti = pieni.filter((x) => {
      if (Math.hypot(x.centro.x - pos.x, x.centro.z - pos.z) > BRACCIO + 1) return false;
      // solo da davanti: dal retro di una fila si prenderebbe un libro attraverso il legno
      const s = x.modulo.giro ? -1 : 1;
      return s * (pos.z - x.modulo.z) > S.fondo;
    });
    const colpo = raggio.intersectObjects(davanti.map((x) => x.mesh), false)[0];
    if (!colpo) return null;
    const modulo = colpo.object.userData.modulo;
    const k = Math.floor(colpo.faceIndex / (FACCE_LIBRO.length * 2));
    if (k >= modulo.libri.length) {
      const targa = colpo.object.userData.targhe[Math.floor((colpo.faceIndex - modulo.libri.length * FACCE_LIBRO.length * 2) / 2)];
      return targa ? { targa, modulo } : null;
    }
    const libro = modulo.libri[k];
    if (!libro || libro.id === mano?.libro.id) return null;
    return { libro, modulo };
  }

  function aggiornaPuntato() {
    const nuovo = mano ? null : cercaPuntato();
    const cosa = (x) => x?.libro || x?.targa || null;
    if (cosa(nuovo) === cosa(puntato)) return;
    puntato = nuovo;
    if (nuovo?.libro) {
      const q = postoDelLibro(nuovo.modulo, nuovo.libro);
      evidenza.position.set(q.x, q.y, q.z);
      evidenza.scale.set(nuovo.libro.spesso + 0.006, nuovo.libro.alto + 0.006, nuovo.libro.fondo + 0.006);
    }
    evidenza.visible = !!nuovo?.libro;
    su.punta?.(etichettaDelPuntato(nuovo));
  }

  // il libro tolto dallo scaffale si schiaccia in un punto, e torna com'era
  function nascondi(pieno, indice, via) {
    const attr = pieno.mesh.geometry.getAttribute("position");
    const da = indice * FACCE_LIBRO.length * 4;
    const quanti = FACCE_LIBRO.length * 4;
    if (via) {
      const b = pieno.modulo.libri[indice];
      const q = postoDelLibro(pieno.modulo, b);
      const copia = attr.array.slice(da * 3, (da + quanti) * 3);
      for (let i = 0; i < quanti; i++) attr.setXYZ(da + i, q.x, q.y, q.z);
      attr.needsUpdate = true;
      return copia;
    }
    attr.array.set(via === false ? pieno.salvati : [], da * 3);
    attr.needsUpdate = true;
    return null;
  }

  // ---- il libro in mano ---------------------------------------------------
  let mano = null;
  const SPESSORE_COPERTA = 0.003;
  const posaInMano = { pos: new Vector3(0, -0.02, -0.46), giro: new Quaternion().setFromEuler(new Euler(-0.1, -Math.PI / 2 + 0.16, 0, "YXZ")) };
  const posaAperta = { pos: new Vector3(0.05, -0.01, -0.33), giro: new Quaternion().setFromEuler(new Euler(-0.06, -Math.PI / 2 + 0.02, 0, "YXZ")) };

  function copertaDisegnata(libro) {
    const c = tela(320, 480);
    const g = c.getContext("2d");
    g.fillStyle = libro.colore;
    g.fillRect(0, 0, 320, 480);
    g.strokeStyle = colori.accento;
    g.lineWidth = 3;
    g.strokeRect(16, 16, 288, 448);
    g.lineWidth = 1;
    g.strokeRect(24, 24, 272, 432);
    g.fillStyle = colori.accento;
    g.textAlign = "center";
    g.textBaseline = "middle";
    righeInLargo(g, libro.titolo, 250, 34, peso).forEach((r, i, tutte) => g.fillText(r, 160, 190 + (i - (tutte.length - 1) / 2) * 40));
    g.font = `${peso} 22px ${carattere}`;
    g.globalAlpha = 0.8;
    g.fillText(libro.autore, 160, 400, 260);
    return trama(c, false);
  }

  function frontespizio(libro) {
    const c = tela(320, 480);
    const g = c.getContext("2d");
    g.fillStyle = PAGINA;
    g.fillRect(0, 0, 320, 480);
    g.fillStyle = "#2b2219";
    g.textAlign = "center";
    g.textBaseline = "middle";
    righeInLargo(g, libro.titolo, 240, 30, peso).forEach((r, i, tutte) => g.fillText(r, 160, 170 + (i - (tutte.length - 1) / 2) * 36));
    g.font = `${peso} 20px ${carattere}`;
    g.globalAlpha = 0.7;
    g.fillText(libro.autore, 160, 300, 250);
    return trama(c, false);
  }

  // LA QUARTA DI COPERTINA sul retro del libro in mano (`lib/retroSala.js`):
  // il titolo in alto, la sinossi al corpo più grande che ci sta, la fonte
  // sotto; mentre si cerca i puntini, e senza quarta lo si dice
  const RETRO = { w: 512, h: 768 };
  function quartaDisegnata(libro, stato) {
    const c = tela(RETRO.w, RETRO.h);
    const g = c.getContext("2d");
    g.fillStyle = new Color(libro.colore).multiplyScalar(0.55).getStyle();
    g.fillRect(0, 0, RETRO.w, RETRO.h);
    g.strokeStyle = colori.accento;
    g.lineWidth = 4;
    g.strokeRect(22, 22, RETRO.w - 44, RETRO.h - 44);
    g.lineWidth = 1.5;
    g.strokeRect(32, 32, RETRO.w - 64, RETRO.h - 64);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = colori.accento;
    righeInLargo(g, libro.titolo, RETRO.w - 120, 28, peso).slice(0, 2).forEach((r, i) => g.fillText(r, RETRO.w / 2, 76 + i * 32));
    g.fillStyle = "#efe6d0";
    if (!stato || stato === "cerco" || !stato.testo) {
      g.font = `italic ${peso} 26px ${carattere}`;
      g.globalAlpha = 0.85;
      g.fillText(stato === "cerco" ? "…" : "Nessuna quarta di copertina", RETRO.w / 2, RETRO.h / 2);
      return c;
    }
    const misura = (t, corpo) => {
      g.font = `${corpo}px ${carattere}`;
      return g.measureText(t).width;
    };
    const { corpo, righe } = impagina(stato.testo, misura, { largo: RETRO.w - 110, alto: RETRO.h - 250, da: 30, a: 15 });
    g.font = `${corpo}px ${carattere}`;
    g.textAlign = "left";
    g.textBaseline = "top";
    righe.forEach((r, i) => g.fillText(r, 55, 150 + i * corpo * 1.3));
    const firma = FIRMA_DEL_RETRO[stato.fonte];
    if (firma) {
      g.font = `italic ${peso} 18px ${carattere}`;
      g.textAlign = "right";
      g.globalAlpha = 0.75;
      g.fillText(firma, RETRO.w - 55, RETRO.h - 80);
    }
    return c;
  }

  function righeInLargo(g, testo, largo, corpo, grassetto) {
    g.font = `${grassetto} ${corpo}px ${carattere}`;
    const righe = [];
    let riga = "";
    for (const parola of String(testo || "").split(/\s+/)) {
      const prova = riga ? `${riga} ${parola}` : parola;
      if (riga && g.measureText(prova).width > largo) {
        righe.push(riga);
        riga = parola;
      } else riga = prova;
    }
    if (riga) righe.push(riga);
    return righe.slice(0, 5);
  }

  function creaLibro(libro) {
    const suoi = [];
    const mio = (x) => {
      suoi.push(x);
      return x;
    };
    const g = new Group();
    const cuoio = mio(new MeshStandardMaterial({ color: new Color(libro.colore), roughness: 0.55, metalness: 0 }));
    const carta = mio(new MeshBasicMaterial({ color: new Color(PAGINA).multiplyScalar(0.82), toneMapped: false }));
    // la copertina coi suoi colori, non con quelli della lanterna a due
    // palmi: illuminata si slava, ed è da lei che si riconosce il libro
    const prima = mio(new MeshBasicMaterial({ map: mio(frontespizio(libro)), color: new Color(0.9, 0.9, 0.9), toneMapped: false }));
    const fuori = mio(new MeshBasicMaterial({ map: mio(copertaDisegnata(libro)), color: new Color(0.94, 0.94, 0.94), toneMapped: false }));
    const c = SPESSORE_COPERTA;
    const pagine = new Mesh(mio(new BoxGeometry(libro.spesso - 2 * c, libro.alto - 0.006, libro.fondo - 0.004)), [prima, carta, carta, carta, carta, carta]);
    pagine.position.set(0, 0, -0.002);
    // il retro porta la quarta di copertina, sulla faccia di fuori
    const quarta = mio(new MeshBasicMaterial({ color: new Color(0.94, 0.94, 0.94), toneMapped: false }));
    const piattoDietro = new Mesh(mio(new BoxGeometry(c, libro.alto, libro.fondo)), [cuoio, quarta, cuoio, cuoio, cuoio, cuoio]);
    piattoDietro.position.set(-libro.spesso / 2 + c / 2, 0, 0);
    const dorso = new Mesh(mio(new BoxGeometry(libro.spesso, libro.alto, c)), cuoio);
    dorso.position.set(0, 0, libro.fondo / 2 - c / 2);
    const cardine = new Group();
    cardine.position.set(libro.spesso / 2 - c / 2, 0, libro.fondo / 2);
    const piatto = new Mesh(mio(new BoxGeometry(c, libro.alto, libro.fondo)), [fuori, carta, cuoio, cuoio, cuoio, cuoio]);
    piatto.position.set(0, 0, -libro.fondo / 2);
    cardine.add(piatto);
    g.add(pagine, piattoDietro, dorso, cardine);
    let vivo = true;
    Promise.resolve()
      .then(() => copertina?.(libro.id))
      .catch(() => null)
      .then((url) => {
        if (!url || !vivo) return;
        const img = new Image();
        img.onload = () => {
          if (!vivo) return;
          const t = mio(trama(img, false));
          t.anisotropy = anis;
          fuori.map = t;
          fuori.needsUpdate = true;
          // la copertina vera non è sempre due per tre: il libro prende la sua forma
          g.scale.z = tra(((img.naturalWidth / img.naturalHeight) * libro.alto) / libro.fondo, 0.75, 1.4);
        };
        img.src = url;
      });
    // la quarta si cerca quando il libro si gira la prima volta
    let cercata = false;
    const scriviQuarta = (stato) => {
      if (!vivo) return;
      quarta.map?.dispose();
      quarta.map = trama(quartaDisegnata(libro, stato), false);
      quarta.map.anisotropy = anis;
      quarta.needsUpdate = true;
    };
    return {
      gruppo: g,
      cardine,
      cercaQuarta() {
        if (cercata) return;
        cercata = true;
        scriviQuarta("cerco");
        Promise.resolve()
          .then(() => retro?.(libro.id))
          .catch(() => null)
          .then((trovata) => scriviQuarta(trovata || null));
      },
      butta() {
        vivo = false;
        quarta.map?.dispose();
        vivo = false;
        for (const x of suoi) x.dispose?.();
      },
    };
  }

  const TEMPI = calmo
    ? { esce: 0.01, vola: 0.01, apre: 0.01, torna: 0.01, rientra: 0.01, gira: 0.01 }
    : { esce: 0.26, vola: 0.5, apre: 0.8, torna: 0.45, rientra: 0.24, gira: 0.55 };
  const ASSE_Y = new Vector3(0, 1, 0);
  const giroDelRetro = new Quaternion();

  const tmpPos = new Vector3();
  const tmpGiro = new Quaternion();
  const tmpMat = new Matrix4();
  function posaDaCamera(posa, fuoriPos, fuoriGiro) {
    camera.updateMatrixWorld();
    fuoriPos.copy(posa.pos).applyMatrix4(camera.matrixWorld);
    fuoriGiro.setFromRotationMatrix(tmpMat.extractRotation(camera.matrixWorld)).multiply(posa.giro);
  }

  function prendi(scelto) {
    const pieno = pieni.find((x) => x.modulo === scelto.modulo);
    const indice = scelto.modulo.libri.indexOf(scelto.libro);
    const q = postoDelLibro(scelto.modulo, scelto.libro);
    const s = scelto.modulo.giro ? -1 : 1;
    const modello = creaLibro(scelto.libro);
    const sulRipiano = { pos: new Vector3(q.x, q.y, q.z), giro: new Quaternion().setFromEuler(new Euler(0, scelto.modulo.giro ? Math.PI : 0, 0)) };
    const fuori = { pos: new Vector3(q.x, q.y, q.z + s * (scelto.libro.fondo + 0.04)), giro: sulRipiano.giro };
    modello.gruppo.position.copy(sulRipiano.pos);
    modello.gruppo.quaternion.copy(sulRipiano.giro);
    scena.add(modello.gruppo);
    pieno.salvati = nascondi(pieno, indice, true);
    mano = { libro: scelto.libro, modulo: scelto.modulo, pieno, indice, modello, sulRipiano, fuori, fase: "esce", t: 0, girato: false, verso: 0, da: { pos: new Vector3(), giro: new Quaternion() } };
    puntato = null;
    evidenza.visible = false;
    su.punta?.(null);
    su.mano?.({ fase: "preso", libro: scelto.libro });
  }

  function passaA(fase) {
    mano.da.pos.copy(mano.modello.gruppo.position);
    mano.da.giro.copy(mano.modello.gruppo.quaternion);
    mano.daCardine = mano.modello.cardine.rotation.y;
    mano.fase = fase;
    mano.t = 0;
  }

  // GIRARE IL LIBRO IN MANO: mezzo giro attorno al dorso, e sul retro la
  // sua quarta di copertina (chiesto dal lettore)
  function gira() {
    if (!mano || mano.fase !== "tenuto") return;
    mano.girato = !mano.girato;
    if (mano.girato) mano.modello.cercaQuarta();
    su.mano?.({ fase: "tenuto", libro: mano.libro, girato: mano.girato });
  }

  function apri() {
    if (!mano || mano.fase !== "tenuto") return;
    mano.girato = false;
    mano.verso = 0;
    passaA("apre");
    su.mano?.({ fase: "apre", libro: mano.libro });
  }

  function rimetti() {
    if (!mano || mano.fase === "torna" || mano.fase === "rientra") return;
    passaA("torna");
    su.mano?.({ fase: "torna", libro: mano.libro });
  }

  function posato() {
    mano.pieno.salvati && nascondi(mano.pieno, mano.indice, false);
    mano.pieno.salvati = null;
    scena.remove(mano.modello.gruppo);
    mano.modello.butta();
    mano = null;
    su.mano?.(null);
  }

  function muoviMano(dt) {
    const g = mano.modello.gruppo;
    const k = (durata) => {
      mano.t = Math.min(1, mano.t + dt / durata);
      return dolce(mano.t);
    };
    if (mano.fase === "esce") {
      const a = k(TEMPI.esce);
      g.position.lerpVectors(mano.sulRipiano.pos, mano.fuori.pos, a);
      if (mano.t >= 1) passaA("vola");
    } else if (mano.fase === "vola") {
      const a = k(TEMPI.vola);
      posaDaCamera(posaInMano, tmpPos, tmpGiro);
      g.position.lerpVectors(mano.da.pos, tmpPos, a);
      g.quaternion.slerpQuaternions(mano.da.giro, tmpGiro, a);
      if (mano.t >= 1) {
        mano.fase = "tenuto";
        su.mano?.({ fase: "tenuto", libro: mano.libro });
      }
    } else if (mano.fase === "tenuto") {
      posaDaCamera(posaInMano, g.position, g.quaternion);
      // verso il retro o di nuovo davanti, a mezzo giro per volta
      mano.verso = tra(mano.verso + (mano.girato ? 1 : -1) * (dt / TEMPI.gira), 0, 1);
      if (mano.verso > 0) g.quaternion.multiply(giroDelRetro.setFromAxisAngle(ASSE_Y, Math.PI * dolce(mano.verso)));
    } else if (mano.fase === "apre" || mano.fase === "aperto") {
      const a = mano.fase === "aperto" ? 1 : k(TEMPI.apre);
      posaDaCamera(posaInMano, tmpPos, tmpGiro);
      g.position.copy(tmpPos);
      g.quaternion.copy(tmpGiro);
      posaDaCamera(posaAperta, tmpPos, tmpGiro);
      g.position.lerp(tmpPos, a);
      g.quaternion.slerp(tmpGiro, a);
      mano.modello.cardine.rotation.y = -2.55 * a;
      if (mano.fase === "apre" && mano.t >= 1) {
        mano.fase = "aperto";
        su.apri?.({ ...mano.libro });
      }
    } else if (mano.fase === "torna") {
      const a = k(TEMPI.torna);
      g.position.lerpVectors(mano.da.pos, mano.fuori.pos, a);
      g.quaternion.slerpQuaternions(mano.da.giro, mano.fuori.giro, a);
      g.scale.z += (1 - g.scale.z) * a;
      mano.modello.cardine.rotation.y = mano.daCardine * (1 - a);
      if (mano.t >= 1) passaA("rientra");
    } else if (mano.fase === "rientra") {
      const a = k(TEMPI.rientra);
      g.position.lerpVectors(mano.fuori.pos, mano.sulRipiano.pos, a);
      if (mano.t >= 1) posato();
    }
  }

  function agisci() {
    if (mano) {
      if (mano.fase === "tenuto") apri();
      return;
    }
    const scelto = cercaPuntato();
    if (scelto?.libro) prendi(scelto);
  }

  // ---- i comandi ----------------------------------------------------------
  const MOSSE = {
    KeyW: "avanti", ArrowUp: "avanti", KeyS: "dietro", ArrowDown: "dietro",
    KeyA: "sinistra", KeyD: "destra",
    // LE FRECCE DI LATO GIRANO (il lettore: «trovo molta difficoltà a
    // muovermi»): chi non gioca si gira con le frecce, non col mouse; A e D
    // restano il passo di lato
    ArrowLeft: "giraSinistra", ArrowRight: "giraDestra",
    ShiftLeft: "corsa", ShiftRight: "corsa",
  };
  let comandi = true;
  let chino = false;
  let occhi = OCCHI;
  let vista = VISTA;
  const stringi = (passi) => {
    vista = tra(vista + passi * 4, VISTA_STRETTA, VISTA);
    camera.fov = vista;
    camera.updateProjectionMatrix();
  };
  const rotella = (e) => {
    if (!comandi) return;
    e.preventDefault();
    stringi(Math.sign(e.deltaY));
  };
  const giuTasto = (e) => {
    if (!comandi || e.target?.closest?.("input, textarea, select")) return;
    const mossa = MOSSE[e.code];
    if (mossa) {
      tasti.add(mossa);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === "KeyE" || e.code === "Enter" || e.code === "Space") {
      e.preventDefault();
      agisci();
    } else if (e.code === "KeyQ" || e.code === "Backspace") rimetti();
    else if (e.code === "KeyC") {
      chino = !chino;
      su.chino?.(chino);
    }
    else if (e.code === "KeyI" && mano?.fase === "tenuto") su.scheda?.({ ...mano.libro });
    else if (e.code === "KeyF") gira();
    else if (e.code === "KeyM") {
      e.preventDefault();
      su.mappa?.();
    }
  };
  const suTasto = (e) => {
    const mossa = MOSSE[e.code];
    if (mossa) tasti.delete(mossa);
  };
  const guarda = (dx, dy) => {
    // a sguardo stretto la mano rallenta, o un dorso non si punta più
    const piano = vista / VISTA;
    dx *= piano;
    dy *= piano;
    imbardata -= dx * SENSO;
    beccheggio = tra(beccheggio - dy * SENSO, -1.45, 1.45);
  };
  let trascino = null;
  const muoviMouse = (e) => {
    if (stato.bloccato) {
      mira.set(0, 0);
      // a mouse bloccato Chrome ogni tanto dà un salto di centinaia di
      // pixel in un evento solo: quello non è una mano, e girerebbe la testa
      if (Math.abs(e.movementX) < SALTO && Math.abs(e.movementY) < SALTO) guarda(e.movementX, e.movementY);
      return;
    }
    const r = telaScena.getBoundingClientRect();
    mira.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (trascino) {
      guarda(-(e.clientX - trascino.x) * 1.4, -(e.clientY - trascino.y) * 1.4);
      trascino.strada += Math.abs(e.clientX - trascino.x) + Math.abs(e.clientY - trascino.y);
      trascino.x = e.clientX;
      trascino.y = e.clientY;
    }
  };
  const giuMouse = (e) => {
    if (e.button === 2) {
      rimetti();
      return;
    }
    if (e.button !== 0) return;
    if (stato.bloccato) {
      agisci();
      return;
    }
    trascino = { x: e.clientX, y: e.clientY, strada: 0 };
  };
  const suMouse = (e) => {
    if (e.button !== 0 || !trascino) return;
    const fermo = trascino.strada < 5;
    trascino = null;
    if (!fermo) return;
    if (stato.libero) agisci();
    else entra();
  };
  // A DITO: un dito sulla tela guarda trascinando, e un tocco breve prende
  // il libro toccato (`toccoBreve`); il secondo dito sulla tela non conta
  // (l'altro pollice sta sulla levetta, che e' fuori dalla tela)
  let dito1 = null;
  const giuDito = (e) => {
    if (e.pointerType === "mouse" || !comandi || dito1) return;
    // niente mouse finto dopo il tocco: farebbe un secondo clic
    e.preventDefault();
    dito1 = { id: e.pointerId, x: e.clientX, y: e.clientY, strada: 0, da: e.timeStamp };
    telaScena.setPointerCapture?.(e.pointerId);
  };
  const muoviDito = (e) => {
    if (!dito1 || e.pointerId !== dito1.id) return;
    const dx = e.clientX - dito1.x;
    const dy = e.clientY - dito1.y;
    guarda(-dx * 1.4, -dy * 1.4);
    dito1.strada += Math.abs(dx) + Math.abs(dy);
    dito1.x = e.clientX;
    dito1.y = e.clientY;
  };
  const suDito = (e) => {
    if (!dito1 || e.pointerId !== dito1.id) return;
    // la durata e' quella del dito (l'ora degli eventi), non quella di chi li
    // legge: a fotogrammi lenti il dito alzato arriva tardi, e un tocco
    // sembrava un dito tenuto (preso dal banco: 2,5 s per un tocco)
    const tocco = e.type === "pointerup" && toccoBreve(dito1.strada, e.timeStamp - dito1.da);
    dito1 = null;
    if (!tocco || !comandi) return;
    // si prende quel che sta sotto il dito, poi la mira torna al centro
    const r = telaScena.getBoundingClientRect();
    mira.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    agisci();
    mira.set(0, 0);
  };
  const menu = (e) => e.preventDefault();
  const cambioBlocco = () => {
    stato.bloccato = document.pointerLockElement === telaScena;
    if (!stato.bloccato) tasti.clear();
    else mira.set(0, 0);
    diStato();
  };
  const bloccoNegato = () => {
    stato.libero = true;
    diStato();
  };
  const viaIlFuoco = () => tasti.clear();

  function entra() {
    if (stato.libero || stato.bloccato) return;
    try {
      const esito = telaScena.requestPointerLock();
      esito?.catch?.(bloccoNegato);
    } catch {
      bloccoNegato();
    }
  }

  let ascolto = false;
  function ascolta(si) {
    if (si === ascolto) return;
    ascolto = si;
    const f = si ? "addEventListener" : "removeEventListener";
    window[f]("keydown", giuTasto);
    window[f]("keyup", suTasto);
    window[f]("blur", viaIlFuoco);
    window[f]("mouseup", suMouse);
    document[f]("mousemove", muoviMouse);
    telaScena[f]("mousedown", giuMouse);
    telaScena[f]("pointerdown", giuDito);
    telaScena[f]("pointermove", muoviDito);
    telaScena[f]("pointerup", suDito);
    telaScena[f]("pointercancel", suDito);
    telaScena[f]("contextmenu", menu);
    telaScena[f]("wheel", rotella, { passive: false });
    document[f]("pointerlockchange", cambioBlocco);
    document[f]("pointerlockerror", bloccoNegato);
  }

  // ---- il giro ------------------------------------------------------------
  let dove = undefined;
  function aggiornaDove() {
    // lo scaffale che ho davanti, non quello alle spalle: in una corsia
    // le due file stanno alla stessa distanza
    let vicino = null;
    let quanto = 2.6;
    const fx = -Math.sin(imbardata);
    const fz = -Math.cos(imbardata);
    for (const x of pieni) {
      const dx = x.centro.x - pos.x;
      const dz = x.centro.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < quanto && dx * fx + dz * fz > 0.25 * d) {
        quanto = d;
        vicino = x.modulo.dove || x.modulo.reparto;
      }
    }
    if (vicino !== dove) {
      dove = vicino;
      su.dove?.(vicino);
    }
  }

  let misura = { w: 0, h: 0 };
  function misuraTela() {
    const w = telaScena.clientWidth || 1;
    const h = telaScena.clientHeight || 1;
    misura = { w, h };
    rend.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const osserva = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(misuraTela);
  osserva?.observe(telaScena);
  misuraTela();

  const avanti = new Vector3();
  const tempiQuadri = [];
  let prima = 0;
  let prossimoPunto = 0;
  let prossimeScritte = 0;
  let quadro = null;
  let orologio = 0;
  // i fotogrammi su cui si decide la risoluzione: si ricomincia a ogni gradino
  let finestra = [];
  function passo(ora) {
    quadro = requestAnimationFrame(passo);
    const dt = Math.min(0.25, prima ? (ora - prima) / 1000 : 0.016);
    prima = ora;
    orologio += dt;

    // la levetta di destra gira come le frecce e alza lo sguardo, quella di
    // sinistra cammina con la sua forza
    const gira = sguardo ? sguardo.gira : (tasti.has("giraSinistra") ? 1 : 0) - (tasti.has("giraDestra") ? 1 : 0);
    if (gira) imbardata += gira * GIRO * (vista / VISTA) * dt;
    if (sguardo?.alza) beccheggio = tra(beccheggio + sguardo.alza * ALZA * (vista / VISTA) * dt, -1.45, 1.45);
    const va = spinta ? spinta.avanti : (tasti.has("avanti") ? 1 : 0) - (tasti.has("dietro") ? 1 : 0);
    const lato = spinta ? spinta.lato : (tasti.has("destra") ? 1 : 0) - (tasti.has("sinistra") ? 1 : 0);
    const svelto = (tasti.has("corsa") || spinta?.corsa ? CORSA : PASSO) * (chino ? 0.45 : 1);
    const altezza = chino ? ACCOVACCIATO : OCCHI;
    occhi = calmo ? altezza : occhi + (altezza - occhi) * Math.min(1, dt * 7);
    // coi tasti la direzione e' tutto, con la levetta conta quanto la spingi
    const lungo = spinta ? 1 : Math.hypot(va, lato) || 1;
    const sen = Math.sin(imbardata);
    const cos = Math.cos(imbardata);
    const vx = ((-sen * va + cos * lato) / lungo) * svelto;
    const vz = ((-cos * va - sen * lato) / lungo) * svelto;
    const presa = Math.min(1, dt * 10);
    vel.x += (vx - vel.x) * presa;
    vel.z += (vz - vel.z) * presa;
    // a pochi fotogrammi il passo si spezza: uno lungo salterebbe oltre uno scaffale
    const pezzi = Math.ceil(dt / 0.04);
    for (let i = 0; i < pezzi; i++) {
      const dopo = muovi(pos, (vel.x * dt) / pezzi, (vel.z * dt) / pezzi, p);
      cammino += Math.hypot(dopo.x - pos.x, dopo.z - pos.z);
      pos.x = dopo.x;
      pos.z = dopo.z;
    }
    // chi spinge contro una porta passa nell'altra stanza (una volta sola:
    // la sala si ricostruisce da capo)
    if (!portaPassata) {
      const varcata = portaToccata(pos, p);
      if (varcata) {
        portaPassata = true;
        su.porta?.(varcata.verso);
      }
    }
    const dondolo = calmo ? 0 : Math.sin(cammino * 7.2) * 0.016 * Math.min(1, Math.hypot(vel.x, vel.z));
    camera.position.set(pos.x, occhi + dondolo, pos.z);
    camera.rotation.set(beccheggio, imbardata, 0);

    if (mano) muoviMano(dt);
    // a tempo, non a fotogrammi: su una macchina lenta otto fotogrammi sono due secondi
    if (orologio >= prossimoPunto) {
      prossimoPunto = orologio + 0.05;
      aggiornaPuntato();
    }
    if (orologio >= prossimeScritte) {
      prossimeScritte = orologio + 0.12;
      aggiornaScritte();
      aggiornaDove();
    }
    for (const q of posti) {
      if (q.materiale && q.materiale.emissiveIntensity < 1) q.materiale.emissiveIntensity = Math.min(1, q.materiale.emissiveIntensity + dt * 2.5);
    }
    if (!calmo) {
      matFiamme.size = 0.3 * (1 + 0.05 * Math.sin(orologio * 11) + 0.03 * Math.sin(orologio * 27));
      const pf = geoFiamme.getAttribute("position");
      lumini.forEach((c, i) => {
        if (!c.sospesa) return;
        const y = c.y + Math.sin(orologio * 0.7 + c.fase) * 0.035;
        cere.setMatrixAt(i, posa.makeTranslation(c.x, y + 0.06, c.z));
        pf.setY(i, y + 0.17);
      });
      cere.instanceMatrix.needsUpdate = true;
      pf.needsUpdate = true;
      for (const f of fiamme) f.scale.setScalar(f.userData.grande * (1 + 0.05 * Math.sin(orologio * 9 + f.userData.fase) + 0.03 * Math.sin(orologio * 23 + f.userData.fase)));
      for (const l of lumi) l.intensity = l.userData.forza * (1 + 0.04 * Math.sin(orologio * 8 + l.userData.fase) + 0.03 * Math.sin(orologio * 19.7 + l.userData.fase));
      if (polvere) {
        const a = polvere.geometry.getAttribute("position");
        for (let i = 0; i < a.count; i++) {
          let y = a.getY(i) + dt * (wh ? 0.12 : mg ? -0.18 : 0.02);
          if (y > p.soffitto - 0.3) y = 0.3;
          if (y < 0.05) y = p.soffitto - 0.4;
          a.setY(i, y);
          a.setX(i, a.getX(i) + Math.sin(orologio * (mg ? 0.9 : 0.3) + i) * dt * (mg ? 0.12 : 0.01));
        }
        a.needsUpdate = true;
      }
    }
    if (!calmo) for (const g of globi) g.rotation.y += dt * 0.08;
    if (!calmo) {
      for (const f of fumi) posaFumo(f, orologio);
      for (const t of schermi) t.offset.y = (t.offset.y + dt * 0.04) % 1;
    }
    rend.render(scena, camera);
    // i fotogrammi della visita (`lib/fotogrammiSala.js`), dopo il primo
    // secondo, che compila le ombre e carica le scritte
    if (orologio > 1 && tempiQuadri.length < 20000) tempiQuadri.push(dt * 1000);
    if (orologio > 1) {
      finestra.push(dt * 1000);
      const dopo = prossimaRisoluzione(finestra, risoluzione);
      if (dopo !== risoluzione) {
        risoluzione = dopo;
        rend.setPixelRatio(dopo);
        ricordaRisoluzione(p.stanza, dopo);
        finestra = [];
      } else if (finestra.length >= FINESTRA_RISOLUZIONE) finestra = [];
    }
    su.quadro?.(dt);
  }

  const persa = (e) => {
    e.preventDefault();
    ferma();
    su.guasto?.(new Error("contesto WebGL perso"));
  };
  telaScena.addEventListener("webglcontextlost", persa);

  function ferma() {
    if (quadro != null) cancelAnimationFrame(quadro);
    quadro = null;
    prima = 0;
    tasti.clear();
    spinta = null;
    sguardo = null;
    dito1 = null;
    ascolta(false);
    // tolto l'ascolto, il cambio di blocco non arriverebbe più: si dice qui
    if (document.pointerLockElement === telaScena) document.exitPointerLock?.();
    if (stato.bloccato) {
      stato.bloccato = false;
      diStato();
    }
  }

  function riprendi() {
    if (quadro != null) return;
    ascolta(true);
    if (mano?.fase === "aperto") rimetti();
    quadro = requestAnimationFrame(passo);
  }

  // chi comanda deve sapere da subito se il mouse qui si può bloccare
  diStato();
  // la prima scritta costa dieci volte le altre (il carattere entra nel
  // canvas: 350 ms contro 30, misurati): si paga qui, prima di entrare
  aggiornaScritte();

  return {
    ferma,
    riprendi,
    entra,
    rimetti,
    agisci,
    gira,
    // sotto il pannello di sosta i tasti non camminano e non prendono libri
    comandi(si) {
      comandi = !!si;
      if (!si) {
        tasti.clear();
        spinta = null;
        sguardo = null;
      }
    },
    // le levette a dito: la spinta di `spintaDellaLevetta` e lo sguardo di
    // `sguardoDellaLevetta`, o null lasciate
    levetta(s) {
      spinta = comandi && s ? s : null;
    },
    sguardo(s) {
      sguardo = comandi && s ? s : null;
    },
    // abbassarsi e rialzarsi, come C
    abbassa() {
      chino = !chino;
      su.chino?.(chino);
    },
    vai(indiceModulo) {
      const m = p.moduli[indiceModulo];
      if (!m) return;
      pos.x = m.sosta.x;
      pos.z = m.sosta.z;
      imbardata = m.sosta.verso;
      beccheggio = 0;
      vel.x = vel.z = 0;
    },
    distruggi() {
      finita = true;
      ferma();
      // la visita misurata, a chi la scrive
      let luci = 0;
      scena.traverse((o) => {
        if (o.isLight) luci += 1;
      });
      // (la misura di quando si disegnava: chi esce ha gia' tolto la tela)
      su.visita?.({ tempi: tempiQuadri.slice(), luci, larga: misura.w, alta: misura.h, dpr: rend.getPixelRatio() });
      osserva?.disconnect();
      telaScena.removeEventListener("webglcontextlost", persa);
      if (mano) {
        scena.remove(mano.modello.gruppo);
        mano.modello.butta();
        mano = null;
      }
      for (const x of daButtare) x.dispose?.();
      // il contesto si rende subito: un browser ne tiene pochi, e a ogni
      // ingresso nella sala se ne apre uno
      rend.forceContextLoss();
      rend.dispose();
    },
  };
}
