// I LIBRI IN ALTRE LINGUE: vince il testo, la lingua dichiarata mente
import { linguaPerFranc } from "../src/lib/linguaPerFranc.js";
import { casaDelTesto, nomeLingua, codiceLingua, linguaDellOpf, testoDaHtml, verdettoLingua, capitoliDaLeggere, campioneEpub, campionePdf, controllaLingue, rapportoLingue, fraseLingue } from "../src/lib/lingue.js";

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
const NL = "Toen we bij de herberg aankwamen, regende het al uren hard en waren de paarden uitgeput. De waard, een grote man met een rossige baard, ontving ons zonder veel vragen en schonk warme wijn in gebarsten kroezen terwijl buiten de wind tegen de luiken sloeg. Niemand van ons had zin om te praten: de weg was lang geweest, en de gedachte aan wat ons achter de pas wachtte drukte op ieder van ons. ".repeat(3);
const RO = "Când am ajuns la han, ploaia cădea deja de ore întregi, iar caii erau sleiți de puteri. Hangiul, un bărbat mare cu barba roșcată, ne-a primit fără multe întrebări, turnând vin fierbinte în căni ciobite, în timp ce afară vântul izbea obloanele. Niciunul dintre noi nu avea chef de vorbă: drumul fusese lung, iar gândul la ceea ce ne aștepta dincolo de trecătoare apăsa asupra fiecăruia. ".repeat(3);
const JA = "宿に着いたときには、雨はもう何時間も激しく降り続いており、馬たちは疲れ果てていた。赤ひげの大柄な主人は、ほとんど何も聞かずに私たちを迎え入れ、外では風が雨戸を打ちつける中、欠けた杯に温かい酒を注いでくれた。誰も話す気にはなれなかった。道のりは長く、峠の向こうで待っているものを思うと、皆の心は重かった。".repeat(4);
const EL = "Όταν φτάσαμε στο πανδοχείο, η βροχή έπεφτε δυνατά εδώ και ώρες και τα άλογα ήταν εξαντλημένα. Ο ιδιοκτήτης, ένας μεγαλόσωμος άντρας με κοκκινωπά γένια, μας δέχτηκε χωρίς πολλές ερωτήσεις, σερβίροντας ζεστό κρασί σε ραγισμένες κούπες ενώ έξω ο άνεμος χτυπούσε τα παντζούρια. Κανείς μας δεν είχε όρεξη να μιλήσει: ο δρόμος ήταν μακρύς. ".repeat(3);
const GL = "Cando chegamos á pousada, a chuvia caía forte dende había horas e os cabalos estaban esgotados. O dono, un home grande de barba avermellada, recibiunos sen moitas preguntas, servindo viño quente en cuncas esbeiradas mentres fóra o vento batía nas fiestras. Ningún de nós tiña ganas de falar: o camiño fora longo, e o pensamento do que nos agardaba alén do paso pesaba sobre cada un. ".repeat(3);
const SV = "När vi kom fram till värdshuset hade regnet fallit hårt i flera timmar och hästarna var utmattade. Värden, en stor man med rödaktigt skägg, tog emot oss utan många frågor och hällde upp varmt vin i kantstötta muggar medan vinden utanför slog mot fönsterluckorna. Ingen av oss hade lust att prata: vägen hade varit lång, och tanken på vad som väntade oss bortom passet tyngde var och en. ".repeat(3);
// dove franc si confonde (il russo per bulgaro, lo slovacco per sloveno)
// decidono le lettere
const UK = "Коли ми дісталися до заїзду, дощ лив уже кілька годин, і коні зовсім знесилилися. Господар, кремезний чоловік з рудуватою бородою, зустрів нас без зайвих питань і налив гарячого вина в щербаті кухлі, поки надворі вітер стукав у віконниці. Нікому з нас не хотілося говорити: дорога була довгою, і думка про те, що чекало нас за перевалом, тиснула на кожного. ".repeat(3);
const BG = "Когато стигнахме до хана, дъждът валеше силно от часове и конете бяха изтощени. Ханджията, едър мъж с червеникава брада, ни посрещна без много въпроси и наля горещо вино в нащърбени чаши, докато навън вятърът блъскаше капаците. Никой от нас нямаше желание да говори: пътят беше дълъг и мисълта за това, което ни чакаше отвъд прохода, тежеше на всеки. ".repeat(3);
const CS = "Když jsme dorazili do hostince, déšť už několik hodin silně padal a koně byli vyčerpaní. Hostinský, velký muž s narezlým vousem, nás přijal bez mnoha otázek a naléval horké víno do otlučených hrnků, zatímco venku vítr bušil do okenic. Nikdo z nás neměl chuť mluvit: cesta byla dlouhá a myšlenka na to, co nás čeká za průsmykem, tížila každého. ".repeat(3);
const SK = "Keď sme dorazili do hostinca, dážď už niekoľko hodín silno padal a kone boli vyčerpané. Hostinský, veľký muž s ryšavou bradou, nás prijal bez mnohých otázok a nalieval horúce víno do otlčených hrnčekov, zatiaľ čo vonku vietor búšil do okeníc.".repeat(3);
const SL = "Ko smo prispeli do gostilne, je dež že več ur močno padal in konji so bili izčrpani. Gostilničar, velik mož z rdečkasto brado, nas je sprejel brez veliko vprašanj in natočil vroče vino v okrušene vrče, medtem ko je zunaj veter tolkel po polknih. Nihče od nas ni imel volje govoriti: pot je bila dolga, in misel na to, kaj nas čaka onkraj prelaza, je težila vsakega.".repeat(3);
const FR = "Le vieil homme regarda la vallée et dit que ce n'est pas le moment de partir, car la neige est encore haute sur le col et les hommes de la compagnie ont besoin de repos. ".repeat(12);

export default async (t) => {
  t.eq("i codici: due lettere, tre lettere, il nome, la regione", ["en-US", "ita", "English", "pt_BR", "und", ""].map(codiceLingua).join(","), "en,it,en,pt,,");
  t.eq("la lingua dell'OPF", linguaDellOpf('<metadata><dc:title>X</dc:title><dc:language>fr-FR</dc:language></metadata>'), "fr");
  t.eq("senza lingua nell'OPF", linguaDellOpf("<metadata/>"), "");
  t.eq("il testo di un capitolo senza tag né stili", testoDaHtml("<html><head><style>p{}</style></head><body><p>Ciao&nbsp;<b>mondo</b></p><script>x()</script></body></html>"), "Ciao mondo");

  t.eq("l'italiano dal testo, anche se il file dice inglese", verdettoLingua({ dichiarata: "en", testo: IT }, linguaPerFranc).lingua, "it");
  t.eq("l'inglese dal testo", verdettoLingua({ dichiarata: "", testo: EN }, linguaPerFranc).lingua, "en");
  t.eq("il francese dal testo", verdettoLingua({ testo: FR }, linguaPerFranc).lingua, "fr");
  t.eq("il portoghese dal testo, anche se il file dice inglese", verdettoLingua({ dichiarata: "en", testo: PT }, linguaPerFranc).lingua, "pt");
  t.eq("e lo spagnolo resta spagnolo", verdettoLingua({ dichiarata: "en", testo: ES }, linguaPerFranc).lingua, "es");
  t.c("il polacco non è di casa, e si dice polacco anche dichiarato inglese", casaDelTesto(PL) === "altra" && verdettoLingua({ dichiarata: "en", testo: PL }, linguaPerFranc).lingua === "pl", JSON.stringify(verdettoLingua({ dichiarata: "en", testo: PL }, linguaPerFranc)));
  t.eq("e dichiarato polacco dice polacco", verdettoLingua({ dichiarata: "pl", testo: PL }, linguaPerFranc).lingua, "pl");
  t.c("il russo non è di casa, e si dice russo", casaDelTesto(RU) === "altra" && verdettoLingua({ dichiarata: "en", testo: RU }, linguaPerFranc).lingua === "ru", JSON.stringify(verdettoLingua({ dichiarata: "en", testo: RU }, linguaPerFranc)));
  // TUTTE LE LINGUE (il lettore: «riconoscimi tutte le lingue»): ognuna col
  // suo nome, anche quelle che le liste brevi non conoscono
  const tutte = { nl: NL, ro: RO, ja: JA, el: EL, gl: GL, sv: SV, uk: UK, bg: BG, cs: CS, sk: SK, sl: SL };
  t.eq("olandese, rumeno, giapponese, greco, galiziano, svedese, ucraino, bulgaro, ceco, slovacco e sloveno, ognuno col suo nome", Object.values(tutte).map((x) => verdettoLingua({ dichiarata: "en", testo: x }, linguaPerFranc).lingua).join(), Object.keys(tutte).join());
  t.eq("e il nome in italiano anche per quelle che la tavola non ha", ["ro", "gl", "ja", "el", "sv"].map(nomeLingua).join(), "rumeno,galiziano,giapponese,greco,svedese");
  t.eq("un codice che nessuno conosce si dice com'è", nomeLingua("qqq"), "qqq");
  t.eq("senza chi le nomina, le lingue di fuori restano «un'altra lingua»", verdettoLingua({ dichiarata: "en", testo: PL }).lingua, "altra");
  t.eq("l'italiano e l'inglese restano di casa", [IT_VERO, EN_VERO, DIALOGO].map((x) => verdettoLingua({ dichiarata: "fr", testo: x }, linguaPerFranc).lingua).join(), "it,en,it");
  t.c("l'italiano e l'inglese sono di casa", casaDelTesto(IT) !== "altra" && casaDelTesto(EN) !== "altra" && casaDelTesto(IT_VERO) !== "altra" && casaDelTesto(EN_VERO) !== "altra", "");
  t.eq("un romanzo italiano vero dichiarato francese è italiano", verdettoLingua({ dichiarata: "fr", testo: IT_VERO }, linguaPerFranc).lingua, "it");
  t.eq("e uno inglese dichiarato tedesco è inglese", verdettoLingua({ dichiarata: "de", testo: EN_VERO }, linguaPerFranc).lingua, "en");
  t.eq("italiano o inglese dalle parole che sono solo loro", [IT_VERO, EN_VERO, DIALOGO].map(casaDelTesto).join(), "it,en,it");
  t.eq("un dialogo italiano dichiarato spagnolo è italiano", verdettoLingua({ dichiarata: "es", testo: DIALOGO }, linguaPerFranc).lingua, "it");
  t.eq("il catalano non è di casa, anche con qualche «per»", `${casaDelTesto(CA)}|${verdettoLingua({ dichiarata: "ca", testo: CA }, linguaPerFranc).lingua}`, "altra|ca");
  t.c("poco testo non decide", !casaDelTesto(PL.slice(0, 200) === "altra"), "");
  t.eq("senza testo vale la lingua dichiarata", JSON.stringify(verdettoLingua({ dichiarata: "de", testo: "" }, linguaPerFranc)), JSON.stringify({ lingua: "de", da: "file", dichiarata: "de" }));
  t.eq("senza niente non si sa", verdettoLingua({}, linguaPerFranc).lingua, "");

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
  t.c("il campione di un PDF: i metadati e qualche pagina dal primo terzo", p.dichiarata === "en" && p.titolo === "Le Col" && lette[0] === 4 && verdettoLingua(p, linguaPerFranc).lingua === "fr", `${lette.join()} ${p.dichiarata}`);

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
    { nomina: linguaPerFranc, campione: { epub: async (testo) => ({ dichiarata: "", testo, titolo: "" }), pdf: async (testo) => ({ dichiarata: "", testo, titolo: "" }) }, onPasso: (i, n) => passi.push(`${i}/${n}`) }
  );
  t.eq("il rapporto: le lingue di fuori, le più piene prima", r.altre.map((x) => `${x.nome}:${x.libri.map((l) => l.nome).join("+")}`).join(" | "), "francese:c.pdf+e.epub | polacco:b.epub");
  t.eq("quelli di casa si contano", r.diCasa, 2);
  t.eq("un file che non si legge non ferma il giro ed è fra gli incerti", r.incerti.map((x) => `${x.nome}:${x.guaio}`).join(), "d.epub:rotto");
  t.eq("il passo si dice", passi.at(-1), "6/6");
  t.eq("e il giro fermato si ferma", (await controllaLingue([{ nome: "a", tipo: "epub", leggi: async () => IT }], { campione: { epub: async (x) => ({ testo: x }) }, vivo: () => false })).guardati, 0);
  t.eq("la frase", fraseLingue(r), "Guardati 6 libri: 3 sono in altre lingue (francese 2, polacco 1); di uno non ho capito la lingua.");
  t.eq("«un'altra lingua» sempre in fondo, anche a pari conto", rapportoLingue([{ lingua: "altra" }, { lingua: "pl" }, { lingua: "altra" }, { lingua: "fr" }]).altre.map((x) => x.lingua).join(), "fr,pl,altra");
  t.eq("tutti di casa", fraseLingue(rapportoLingue([{ lingua: "it" }, { lingua: "en" }])), "Guardati 2 libri: tutti in italiano o inglese.");
  t.eq("niente da guardare", fraseLingue(rapportoLingue([])), "Non ho trovato ePub né PDF da guardare.");
};
