import { caricaProfilo, salvaProfilo, profiloEpub, profiloPagine, scegliEpub, archivioTavole, profiloTavole, telecomando, salvaTelecomando, direzioneBordo, scorriSchermo } from "../src/lib/profiliLettura.js";
import { leggiAdatta, scriviAdatta, leggiDoppia, scriviDoppia } from "../src/lib/fumetto.js";

export default async (t) => {
  const prima = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const dati = new Map([["bc_reader", JSON.stringify({ fontSize: 135, flow: "scrolled", brightness: .7 })]]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: k => dati.get(k) ?? null, setItem: (k,v) => dati.set(k,v),
  } });
  try {
    t.eq("conserva il vecchio flusso", profiloEpub(800), "scorrimento");
    const leggi = id => caricaProfilo(id, 800);
    salvaProfilo("romanzo", { ...leggi("romanzo"), fontSize: 150, brightness: 1 });
    t.eq("scorrimento eredita solo i valori iniziali", leggi("scorrimento").fontSize, 135);
    scegliEpub("notte");
    scegliEpub("scorrimento");
    t.eq("torna alle pagine notturne", profiloPagine(), "notte");
    salvaProfilo("notte", { ...leggi("notte"), fontSize: 160 });
    t.eq("romanzo indipendente", leggi("romanzo").fontSize, 150);
    salvaProfilo("manga", { ...leggi("manga"), sfumaFumetti: false, brightness: .5 });
    t.eq("dissolvenza ricordata", leggi("manga").sfumaFumetti, false);
    for (const id of ["pdf","fumetto",profiloTavole("manga","nastro")])
      t.eq("luce indipendente " + id, leggi(id).brightness, .7);
    const m = archivioTavole("manga"), f = archivioTavole("fumetto");
    scriviAdatta("nastro", m);
    scriviDoppia("largo", "si", f);
    t.eq("fumetto resta a pagina", leggiAdatta(f), "intera");
    t.eq("manga a nastro", leggiAdatta(m), "nastro");
    t.eq("doppia indipendente", leggiDoppia("largo",m), null);
    t.eq("clic centrale libero", direzioneBordo(500,1000), 0);
    t.eq("clic destro", direzioneBordo(990,1000), 1);
    t.eq("manga speculare", direzioneBordo(10,1000,{rtl:true}), 1);
    salvaTelecomando({...telecomando(), inverti:true, verticale:false, passo:80});
    t.eq("inversione", direzioneBordo(10,1000), 1);
    t.eq("verticale disattivato", direzioneBordo(10,1000,{verticale:true}), 0);
    let passo;
    const box = { clientHeight:500, scrollHeight:1500, scrollTop:0, scrollBy: o => passo=o.top };
    scorriSchermo(box,1);
    t.eq("passo scelto", passo, 400);
    t.eq("inizio pagina", scorriSchermo(box,-1), false);
    salvaTelecomando({attivo:false});
    t.eq("telecomando spento", direzioneBordo(0,1000), 0);
  } finally {
    if (prima) Object.defineProperty(globalThis, "localStorage", prima);
    else delete globalThis.localStorage;
  }
};
