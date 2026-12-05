import { existsSync, readdirSync } from "node:fs";

// Il minimo per scrivere un controllo: niente libreria, niente dipendenze.
// Un test e' un file `*.test.mjs` che esporta `default async (t) => {...}`
// e chiama `t.c` / `t.eq` / `t.vicino`. Il corridore fa il resto.

export function banco() {
  const guai = [];
  let ok = 0;
  const t = {
    // il controllo nudo: nome, condizione, e cosa si e' visto se fallisce
    c(nome, cond, extra = "") {
      if (cond) ok += 1;
      else guai.push(`${nome}${extra ? ` — ${extra}` : ""}`);
    },
    eq(nome, a, b) {
      t.c(nome, a === b, `atteso ${JSON.stringify(b)}, ottenuto ${JSON.stringify(a)}`);
    },
    // per i pixel: il motore arrotonda, e pretendere l'uguaglianza esatta
    // vuol dire un test che fallisce a caso su un altro schermo
    vicino(nome, a, b, tol = 0.6) {
      t.c(nome, Math.abs(a - b) <= tol, `atteso ~${b}, ottenuto ${a}`);
    },
  };
  return { t, esito: () => ({ ok, guai }) };
}

// Un test puo' dichiararsi SALTATO invece che fallito: serve alle prove che
// hanno bisogno di un browser vero. Saltare non e' passare, e il corridore
// lo stampa in chiaro — un test che non gira non protegge niente.
export class Saltato extends Error {
  constructor(perche) {
    super(perche);
    this.saltato = true;
  }
}

// DOVE PLAYWRIGHT TIENE I SUOI BROWSER, quando non e' dove crede lui.
//
// `PLAYWRIGHT_BROWSERS_PATH` e' la cartella dove i browser stanno davvero,
// e la mettono sia le immagini gia' pronte sia chi installa a mano. Ma
// playwright chiede la SUA versione precisa (`chromium-1234`), e se sul
// disco c'e' la 1194 il lancio fallisce su un percorso che non esiste —
// mentre il browser buono e' li' accanto. E' il caso di ogni sessione da
// browser: il test si dichiarava saltato, e `readerTheme.js` restava senza
// guardia proprio dove nessuno se ne sarebbe accorto.
//
// Si guarda prima il collegamento `chromium`, che e' quello che le immagini
// pronte lasciano apposta, poi le cartelle versionate — le due disposizioni
// (`chrome-linux` e `chrome-linux64`) cambiano da una versione all'altra.
function browserSulDisco() {
  const casa = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!casa || !existsSync(casa)) return null;
  if (existsSync(`${casa}/chromium`)) return `${casa}/chromium`;
  let cartelle = [];
  try {
    cartelle = readdirSync(casa).filter((d) => d.startsWith("chromium-")).sort().reverse();
  } catch {
    return null;
  }
  for (const d of cartelle) {
    for (const dentro of ["chrome-linux/chrome", "chrome-linux64/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"]) {
      if (existsSync(`${casa}/${d}/${dentro}`)) return `${casa}/${d}/${dentro}`;
    }
  }
  return null;
}

// UN CHROMIUM VERO per le prove che vogliono un motore (il CSS del reader,
// gli xpointer di KOReader). Senza, la prova si dichiara SALTATA.
export async function apriChromium() {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    throw new Saltato("manca playwright — `npm i -D playwright && npx playwright install chromium`");
  }

  // PIU' STRADE PER UN BROWSER, e si provano in ordine. Playwright si porta
  // dietro un Chromium di una versione precisa, e se sul disco c'e' quello
  // di un'altra installazione il lancio fallisce con un percorso che non
  // esiste — succede sul serio, e il file si dichiarava saltato per un
  // motivo che con `readerTheme.js` non c'entra niente. Il Chrome di
  // sistema fa lo stesso lavoro, e il browser che sta dentro
  // `PLAYWRIGHT_BROWSERS_PATH` pure: quella cartella e' proprio il posto
  // dove i browser stanno, e non guardarci era il buco piu' grosso.
  const sulDisco = browserSulDisco();
  const strade = [
    process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : null,
    {},
    sulDisco ? { executablePath: sulDisco } : null,
    { channel: "chrome" },
    { channel: "chromium" },
  ].filter(Boolean);
  let browser;
  let ultimo = "";
  for (const opzioni of strade) {
    try {
      browser = await chromium.launch(opzioni);
      break;
    } catch (e) {
      ultimo = String(e.message).split("\n")[0];
    }
  }
  if (!browser) {
    throw new Saltato(
      `il browser non parte (${ultimo}) — `
        + "`npx playwright install chromium`, oppure PLAYWRIGHT_CHROMIUM=/percorso/al/chrome"
    );
  }
  return browser;
}
