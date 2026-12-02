// I LIBRI IN ALTRE LINGUE: vince il testo, la lingua dichiarata mente
import { casaDelTesto, codiceLingua, linguaDellOpf, testoDaHtml, verdettoLingua, capitoliDaLeggere, campioneEpub, campionePdf, controllaLingue, rapportoLingue, fraseLingue } from "../src/lib/lingue.js";

const IT = "Il vecchio guardò la valle e disse che non era il tempo di partire, perché la neve era ancora alta sul passo e gli uomini della compagnia avevano bisogno di riposo. ".repeat(12);
const EN = "The old man looked at the valley and said that it was not the time to leave, for the snow was still high on the pass and his men had need of rest. ".repeat(12);
const PL = "Stary człowiek spojrzał na dolinę i powiedział, że nie czas jeszcze wyruszać, bo śnieg wciąż leży wysoko na przełęczy, a ludzie potrzebują odpoczynku po długiej drodze przez góry. ".repeat(14);
const RU = "Старик посмотрел на долину и сказал, что ещё не время уходить, потому что снег всё ещё лежит высоко на перевале. ".repeat(14);
// prosa vera, non frasi fatte: le parole comuni sono poche
const IT_VERO = "Quando arrivammo alla locanda, la pioggia cadeva ormai fitta da ore e i cavalli erano stremati. Il padrone, un omone dalla barba rossiccia, ci accolse senza troppe domande, versando vino caldo in boccali sbeccati mentre fuori il vento sbatteva le imposte. Nessuno di noi aveva voglia di parlare: la strada era stata lunga, e il pensiero di quello che ci aspettava oltre il passo pesava su ciascuno. ".repeat(4);
const EN_VERO = "When we reached the inn the rain had been falling hard for hours and the horses were exhausted. The landlord, a big man with a reddish beard, welcomed us without many questions, pouring warm wine into chipped mugs while outside the wind rattled the shutters. None of us felt like talking: the road had been long, and the thought of what waited beyond the pass weighed on each of us. ".repeat(4);
// un dialogo italiano che le liste della voce dei PDF non riconoscono («se»,
// «lo», «una», «con», «del» sono anche spagnoli)
const DIALOGO = "«Se lo vedi, dillo a tuo padre» disse la donna con una voce bassa. «No, non lo farò» rispose il ragazzo, e se ne andò lungo la strada del mulino con una lanterna in mano. Lo seguiva un cane magro, e la luna del colle lo guardava da lontano. «Se torni tardi, la porta è chiusa» gridò lei, ma lui non si voltò. ".repeat(5);
const CA = "Quan vam arribar a l'hostal, la pluja queia espessa des de feia hores i els cavalls estaven esgotats. L'hostaler, un home gran amb la barba rogenca, ens va acollir sense gaires preguntes, abocant vi calent en gerres esquerdades mentre a fora el vent picava els porticons. Cap de nosaltres tenia ganes de parlar: el camí havia estat llarg, i el pensament del que ens esperava més enllà del pas pesava per a tothom. ".repeat(4);
// un romanzo tradotto in portoghese che si dichiara inglese, e lo
// spagnolo che non va confuso con lui
const PT = "Quando chegamos à estalagem, a chuva caía forte havia horas e os cavalos estavam exaustos. O dono, um homem grande de barba ruiva, recebeu-nos sem muitas perguntas, servindo vinho quente em canecas lascadas enquanto lá fora o vento batia nas janelas. Nenhum de nós tinha vontade de falar: a estrada tinha sido longa, e o pensamento do que nos esperava além do passo pesava sobre cada um. Ele não disse nada, mas ela foi até a porta com uma lanterna na mão. ".repeat(4);
const ES = "Cuando llegamos a la posada, la lluvia caía con fuerza desde hacía horas y los caballos estaban agotados. El dueño, un hombre grande de barba rojiza, nos recibió sin muchas preguntas, sirviendo vino caliente en jarras desportilladas mientras fuera el viento golpeaba las contraventanas. Ninguno de nosotros tenía ganas de hablar: el camino había sido largo, y el pensamiento de lo que nos esperaba más allá del paso pesaba sobre cada uno, pero nadie lo dijo. ".repeat(4);
const FR = "Le vieil homme regarda la vallée et dit que ce n'est pas le moment de partir, car la neige est encore haute sur le col et les hommes de la compagnie ont besoin de repos. ".repeat(12);

export default async (t) => {
  t.eq("i codici: due lettere, tre lettere, il nome, la regione", ["en-US", "ita", "English", "pt_BR", "und", ""].map(codiceLingua).join(","), "en,it,en,pt,,");
  t.eq("la lingua dell'OPF", linguaDellOpf('<metadata><dc:title>X</dc:title><dc:language>fr-FR</dc:language></metadata>'), "fr");
  t.eq("senza lingua nell'OPF", linguaDellOpf("<metadata/>"), "");
  t.eq("il testo di un capitolo senza tag né stili", testoDaHtml("<html><head><style>p{}</style></head><body><p>Ciao&nbsp;<b>mondo</b></p><script>x()</script></body></html>"), "Ciao mondo");

  t.eq("l'italiano dal testo, anche se il file dice inglese", verdettoLingua({ dichiarata: "en", testo: IT }).lingua, "it");
  t.eq("l'inglese dal testo", verdettoLingua({ dichiarata: "", testo: EN }).lingua, "en");
  t.eq("il francese dal testo", verdettoLingua({ testo: FR }).lingua, "fr");
  t.eq("il portoghese dal testo, anche se il file dice inglese", verdettoLingua({ dichiarata: "en", testo: PT }).lingua, "pt");
  t.eq("e lo spagnolo resta spagnolo", verdettoLingua({ dichiarata: "en", testo: ES }).lingua, "es");
  t.c("il polacco non è di casa, anche dichiarato inglese", casaDelTesto(PL) === "altra" && verdettoLingua({ dichiarata: "en", testo: PL }).lingua === "altra", JSON.stringify(verdettoLingua({ dichiarata: "en", testo: PL })));
  t.eq("e dichiarato polacco dice polacco", verdettoLingua({ dichiarata: "pl", testo: PL }).lingua, "pl");
  t.c("il russo non è di casa", casaDelTesto(RU) === "altra" && verdettoLingua({ dichiarata: "en", testo: RU }).lingua === "altra", "");
  t.c("l'italiano e l'inglese sono di casa", casaDelTesto(IT) !== "altra" && casaDelTesto(EN) !== "altra" && casaDelTesto(IT_VERO) !== "altra" && casaDelTesto(EN_VERO) !== "altra", "");
  t.eq("un romanzo italiano vero dichiarato francese è italiano", verdettoLingua({ dichiarata: "fr", testo: IT_VERO }).lingua, "it");
  t.eq("e uno inglese dichiarato tedesco è inglese", verdettoLingua({ dichiarata: "de", testo: EN_VERO }).lingua, "en");
  t.eq("italiano o inglese dalle parole che sono solo loro", [IT_VERO, EN_VERO, DIALOGO].map(casaDelTesto).join(), "it,en,it");
  t.eq("un dialogo italiano dichiarato spagnolo è italiano", verdettoLingua({ dichiarata: "es", testo: DIALOGO }).lingua, "it");
  t.eq("il catalano non è di casa, anche con qualche «per»", `${casaDelTesto(CA)}|${verdettoLingua({ dichiarata: "ca", testo: CA }).lingua}`, "altra|ca");
  t.c("poco testo non decide", !casaDelTesto(PL.slice(0, 200) === "altra"), "");
  t.eq("senza testo vale la lingua dichiarata", JSON.stringify(verdettoLingua({ dichiarata: "de", testo: "" })), JSON.stringify({ lingua: "de", da: "file", dichiarata: "de" }));
  t.eq("senza niente non si sa", verdettoLingua({}).lingua, "");

  t.eq("i capitoli dal primo terzo in poi, poi quelli in testa", capitoliDaLeggere([1, 2, 3, 4, 5, 6]).join(), "3,4,5,6,1,2");

  // un ePub finto: la dedica in testa è in inglese, il romanzo in polacco
  const capitoli = { "c1.xhtml": `<p>${EN.slice(0, 300)}</p>`, "c2.xhtml": `<p>${PL}</p>`, "c3.xhtml": `<p>${PL}</p>` };
  const apri = async () => ({ opf: "<dc:language>en</dc:language>", info: { title: "Wiedźmin", spina: ["c1.xhtml", "c2.xhtml", "c3.xhtml"] }, libro: { archive: { getText: async (p) => capitoli[p.slice(1)] } } });
  const c = await campioneEpub(null, { apri });
  t.c("il campione di un ePub: la lingua dichiarata, il titolo, e il testo dal romanzo, senza la dedica in testa", c.dichiarata === "en" && c.titolo === "Wiedźmin" && c.testo.startsWith("Stary") && c.testo.length >= 4000 && !c.testo.includes("The old man"), c.testo.slice(0, 40));
  t.eq("un file che non è un ePub non dà campione", await campioneEpub(null, { apri: async () => null }), null);

  // un PDF finto: i metadati dicono inglese, le pagine sono francesi
  const pdf = { numPages: 9, getMetadata: async () => ({ info: { Language: "en-US", Title: "Le Col" } }) };
  const lette = [];
  const p = await campionePdf(pdf, { testoPagina: async (_, n) => (lette.push(n), FR) });
  t.c("il campione di un PDF: i metadati e qualche pagina dal primo terzo", p.dichiarata === "en" && p.titolo === "Le Col" && lette[0] === 4 && verdettoLingua(p).lingua === "fr", `${lette.join()} ${p.dichiarata}`);

  // il giro: un intoppo è di quel file, e il rapporto raccoglie per lingua
  const passi = [];
  const r = await controllaLingue(
    [
      { nome: "a.epub", tipo: "epub", leggi: async () => IT },
      { nome: "b.epub", tipo: "epub", leggi: async () => PL },
      { nome: "c.pdf", tipo: "pdf", leggi: async () => FR },
      { nome: "d.epub", tipo: "epub", leggi: async () => { throw new Error("rotto"); } },
      { nome: "e.epub", tipo: "epub", leggi: async () => FR },
      { nome: "f.epub", tipo: "epub", leggi: async () => EN },
    ],
    { campione: { epub: async (testo) => ({ dichiarata: "", testo, titolo: "" }), pdf: async (testo) => ({ dichiarata: "", testo, titolo: "" }) }, onPasso: (i, n) => passi.push(`${i}/${n}`) }
  );
  t.eq("il rapporto: le lingue di fuori, le più piene prima", r.altre.map((x) => `${x.nome}:${x.libri.map((l) => l.nome).join("+")}`).join(" | "), "francese:c.pdf+e.epub | un'altra lingua:b.epub");
  t.eq("quelli di casa si contano", r.diCasa, 2);
  t.eq("un file che non si legge non ferma il giro ed è fra gli incerti", r.incerti.map((x) => `${x.nome}:${x.guaio}`).join(), "d.epub:rotto");
  t.eq("il passo si dice", passi.at(-1), "6/6");
  t.eq("e il giro fermato si ferma", (await controllaLingue([{ nome: "a", tipo: "epub", leggi: async () => IT }], { campione: { epub: async (x) => ({ testo: x }) }, vivo: () => false })).guardati, 0);
  t.eq("la frase", fraseLingue(r), "Guardati 6 libri: 3 sono in altre lingue (francese 2, un'altra lingua 1); di uno non ho capito la lingua.");
  t.eq("«un'altra lingua» sempre in fondo, anche a pari conto", rapportoLingue([{ lingua: "altra" }, { lingua: "pl" }, { lingua: "altra" }, { lingua: "fr" }]).altre.map((x) => x.lingua).join(), "fr,pl,altra");
  t.eq("tutti di casa", fraseLingue(rapportoLingue([{ lingua: "it" }, { lingua: "en" }])), "Guardati 2 libri: tutti in italiano o inglese.");
  t.eq("niente da guardare", fraseLingue(rapportoLingue([])), "Non ho trovato ePub né PDF da guardare.");
};
