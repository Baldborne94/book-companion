"""Indici MediaWiki per saga. Nessun testo del lettore inviato alle wiki."""
import hashlib
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from urllib.error import HTTPError

GIORNO = 86400
UA = "BookCompanion/1.0 (https://github.com/Baldborne94/book-companion)"
SPECIALI = {
    "thebanishedlands": ("the-faithful-and-the-fallen.fandom.com", "faithful"),
    "thebloodswornsaga": ("bloodsworn.fandom.com", "bloodsworn"),
    "discworld": ("wiki.lspace.org", "lspace"),
    "warhammer40k": ("wh40k.lexicanum.com/mediawiki", "lexicanum"),
    "tolkienverse": ("tolkiengateway.net/w", "tolkiengateway"),
    "cosmere": ("coppermind.net/w", "coppermind"),
    "asongoficeandfire": ("awoiaf.westeros.org", "awoiaf"),
}
ALIAS = {
    "jojosbizarreadventure":"jojo", "fullmetalalchemist":"fma", "enderverse":"ender",
    "landofthelustrous":"houseki-no-kuni", "lockwoodco":"lockwoodandco",
    "spawnoriginscollection":"spawn", "dragonridersofpern":"pern",
    "bladeoftheimmortal":"boti", "invincible":"amazon-invincible",
    "tolkienverse":"lotr", "asongoficeandfire":"awoiaf", "batmanverse":"batman",
    "circleoftheworld":"firstlaw", "thewheeloftime":"wot", "malazanuniverse":"malazan",
    "thechroniclesofnarniacomplete":"narnia", "thewalkingdeaddeluxe":"walkingdead",
    "thebooksofearthsea":"earthsea", "vinlandsagaomnibus":"vinlandsaga",
    "thewitcher":"witcher", "lovecraftverse":"lovecraft",
    "thegoblinemperor":"the-chronicles-of-osreth", "theghostintheshell":"ghostintheshell",
    "fistofthenorthstar":"hokuto", "oyasumipunpun":"punpun",
    "kenganashura":"kenganverse",
    "warhammer40000":"warhammer40k", "thehorusheresy":"warhammer40k",
    "forgottenrealms":"forgottenrealms", "thesandman":"sandman",
}
FANDOM = re.compile(r"[a-z0-9][a-z0-9-]{0,61}\.fandom\.com")


def saga(v):
    raw = v.get("saga") or v.get("serie") or ""
    if not isinstance(raw,str) or len(raw)>100 or any(c in raw for c in "@|/\\"):
        return ""
    return " ".join(raw.split())


def warhammer(v):
    return slug(saga(v)) in ("warhammer40k", "warhammer40000", "thehorusheresy")


def slug(t):
    return re.sub("[^a-z0-9]", "", unicodedata.normalize("NFKD", t.casefold()))


def nome(t):
    return " ".join(t.replace("’", "'").replace("_", " ").casefold().split())


def cartella(base, titolo):
    return base / "wiki-saghe" / hashlib.sha256(nome(titolo).encode()).hexdigest()[:24]


class Diretto(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None



# Solo titoli pubblici, senza estratti del libro, note o progressi.
OPERE = {slug(k):v for k,v in {
    "Belgariad & Malloreon": "The Belgariad",
    "Biomega": "Biomega (manga)",
    "Bone": "Bone (comics)",
    "Empire of the Wolf": "The Justice of Kings",
    "Fist of the North Star": "Fist of the North Star",
    "Freesia": "Freesia (manga)",
    "Gentleman Bastard": "The Lies of Locke Lamora",
    "Grendel Omnibus": "Grendel (comics)",
    "Head Lopper": "Head Lopper",
    "Homunculus": "Homunculus (manga)",
    "John Constantine, Hellblazer": "Hellblazer",
    "Kingdom Come": "Kingdom Come (comics)",
    "La tapisserie de Fionavar": "The Fionavar Tapestry",
    "Laundry Files": "The Laundry Files",
    "Manacled": "Manacled",
    "Maus": "Maus",
    "Memory, Sorrow, and Thorn": "Memory, Sorrow, and Thorn",
    "Orwellverse": "Nineteen Eighty-Four",
    "Oyasumi Punpun": "Goodnight Punpun",
    "Principe Corum": "Corum Jhaelen Irsei",
    "Raven's Shadow": "Raven's Shadow (novel series)",
    "Ringworld": "Ringworld",
    "Something is Killing the Children": "Something Is Killing the Children",
    "Sun Eater": "Empire of Silence",
    "The Banished Lands": "The Faithful and the Fallen",
    "The Blacktongue Thief": "The Blacktongue Thief",
    "The Bloodsworn Saga": "The Bloodsworn Saga",
    "The Broken Earth": "The Fifth Season (novel)",
    "The Burning": "The Rage of Dragons",
    "The Complete Amber Chronicles": "The Chronicles of Amber",
    "The Dark Profit Saga": "Orconomics",
    "The Devils": "The Devils (Abercrombie novel)",
    "The Ghost in the Shell": "Ghost in the Shell",
    "The Girl From the Other Side Siúil, a Rún": "The Girl from the Other Side: Siúil, a Rún",
    "The Green Bone Saga": "Jade City (novel)",
    "The Licanius Trilogy": "The Shadow of What Was Lost",
    "The Realm of the Elderlings": "Assassin's Apprentice",
    "The Sprawl Trilogy": "Sprawl trilogy",
    "The World of Elan": "Riyria Revelations",
    "Thomas Covenant": "The Chronicles of Thomas Covenant"
}.items()}
EDITORI = {"empiresofdust": ("https://www.hachettebookgroup.com/titles/anna-smith-spark/the-court-of-broken-knives/9780316511421/", "the court of broken knives")}
AUTORI = {
    "ravensshadow": ("https://anthonyryan.net/ravens-shadow-dramatis-personae/", "vaelin"),
    "theblacktonguethief": ("https://christopherbuehlmanauthor.com/", "blacktongue"),
    "empireofthewolf": ("https://www.richardswan.com/", "justice of kings"),
    "thedarkprofitsaga": ("https://jzacharypike.com/", "orconomics"),
}
MIRA = re.compile(r"[a-z0-9][a-z0-9-]{1,61}\.miraheze\.org/w")
LINGUE = ("en","it","fr","de","es","ja")
WIKI = {lang+".wikipedia.org/w" for lang in LINGUE}


def recupera(url):
    req = urllib.request.Request(url, headers={"User-Agent":UA})
    with urllib.request.build_opener(Diretto).open(req, timeout=12) as res:
        body = res.read(4_000_001)
    if len(body)>4_000_000:
        raise ValueError("Risposta troppo grande")
    return body


def articolo(titolo, lingua):
    if any(c in titolo for c in "|#\n") or len(titolo)>160:
        return {}
    r=api(lingua+".wikipedia.org/w",titles=titolo,redirects=1,prop="links|pageprops|langlinks|extlinks",
          plnamespace=0,pllimit=500,lllimit=500,ellimit=100)
    for pagina in r["query"]["pages"].values():
        if "missing" in pagina or pagina.get("ns")!=0 or "disambiguation" in pagina.get("pageprops",{}):
            continue
        if slug(pagina["title"])!=slug(titolo) and any(
                "tofragment" in x for x in r["query"].get("redirects",[])):
            # Un rinvio a una sezione non autorizza la pagina completa dell'autore.
            anchor=r["query"]["redirects"][-1].get("tofragment","")
            if not slug(titolo) or slug(titolo)!=slug(anchor):
                return {}
            def analizza(**parametri):
                args=urllib.parse.urlencode(dict(action="parse",format="json",pageid=pagina["pageid"],**parametri))
                return json.loads(recupera("https://"+lingua+".wikipedia.org/w/api.php?"+args))["parse"]
            sezioni=analizza(prop="sections")
            for s in sezioni["sections"]:
                if s["anchor"]==anchor and str(s["index"]).isdigit():
                    parte=analizza(prop="links",section=s["index"])
                    return dict(links=[dict(title=x["*"],ns=0) for x in parte["links"] if x["ns"]==0])
            return {}
        return pagina
    return {}


def voci(pagina):
    return {nome(x["title"]) for x in pagina.get("links",[]) if x.get("ns")==0 and 2<=len(x["title"])<=140}


def lessico(titolo,fonte,folder,stato):
    k=slug(titolo)
    if fonte in ("autore","editore"):
        url,controllo=(AUTORI if fonte=="autore" else EDITORI)[k]
        html=recupera(url).decode("utf8","replace")
        if fonte=="editore":
            if "anna smith spark" not in html.lower():
                return set()
            main=re.search(r"<main\b[^>]*>(.*?)</main>",html,re.I|re.S)
            if main:
                html=main[1]
        from html import unescape
        html=re.sub(r"<(script|style)\b[^>]*>.*?</\1>", " ", html, flags=re.I|re.S)
        testo=unescape(re.sub(r"<[^>]+>"," ",html))
        if controllo not in nome(testo):
            return set()
        return {nome(x) for x in re.findall(r"\b[A-ZÀ-Þ][^\W\d_]{3,30}\b",testo)[:3000]}
    if fonte=="wikidata":
        q=leggi(folder/"wikipedia-stato.json",{}).get("entita","")
        if not re.fullmatch(r"Q[1-9]\d{0,12}",q):
            # Senza QID accettiamo solo una corrispondenza letterale e univoca di opera.
            args=urllib.parse.urlencode(dict(action="wbsearchentities",format="json",language="en",
                search=titolo,limit=10))
            risultati=json.loads(recupera("https://www.wikidata.org/w/api.php?"+args))["search"]
            ids={r["id"] for r in risultati if nome(r.get("label",""))==nome(titolo)
                 and re.search(r"\b(novel|fantasy series|book series|comic|manga|trilogy)\b",r.get("description",""),re.I)}
            if len(ids)!=1 or not re.fullmatch(r"Q[1-9]\d{0,12}",next(iter(ids))):
                return set()
            q=next(iter(ids))
        args=urllib.parse.urlencode(dict(action="wbgetentities",format="json",ids=q,
            languages="|".join(LINGUE),props="labels|aliases"))
        obj=json.loads(recupera("https://www.wikidata.org/w/api.php?"+args))["entities"][q]
        etichette=list(obj.get("labels",{}).values())
        for gruppo in obj.get("aliases",{}).values():
            etichette.extend(gruppo)
        return {nome(x["value"]) for x in etichette if 2<=len(x["value"])<=140 and nome(x["value"])!=nome(titolo)}
    if fonte=="wikipedia":
        lingua="en"
        pagina=articolo(OPERE.get(k,titolo),lingua)
        if not pagina:
            lingua="it"
            pagina=articolo(titolo,lingua)
        if not pagina:
            return set()
        stato["entita"]=pagina.get("pageprops",{}).get("wikibase_item","")
        stato["lingua"]=lingua
        stato["altre"]={x["lang"]:x["*"] for x in pagina.get("langlinks",[]) if x["lang"] in LINGUE}
        stato["mira"]=[]
        for x in pagina.get("extlinks",[]):
            host=(urllib.parse.urlsplit(x["*"]).hostname or "")+"/w"
            if MIRA.fullmatch(host):
                stato["mira"].append(host)
        return voci(pagina)
    orig=leggi(folder/"wikipedia-stato.json",{})
    altre=orig.get("altre",{})
    lingue=[l for l in LINGUE if l in altre]
    if not lingue:
        return set()
    lang=lingue[stato.get("turno",0)%len(lingue)]
    pagina=articolo(altre[lang],lang)
    stato["turno"]=stato.get("turno",0)+1
    if not orig.get("entita") or pagina.get("pageprops",{}).get("wikibase_item")!=orig["entita"]:
        return set()
    return set(leggi(folder/"lingue.json",[])) | voci(pagina)


def supplemento(folder,bc,titolo,fonte,stato,ora):
    if fonte=="miraheze":
        hosts=leggi(folder/"wikipedia-stato.json",{}).get("mira",[])
        host=stato.get("host") or next((h for h in hosts if MIRA.fullmatch(h)),slug(titolo)+".miraheze.org/w")
        if not MIRA.fullmatch(host):
            raise ValueError("Dominio")
        indice(bc,folder,stato,host,fonte,ora)
        return
    parole=lessico(titolo,fonte,folder,stato)
    if parole:
        bc.salva(folder/(fonte+".json"),sorted(parole))
        stato.update(numero=len(parole),esito="termini",prossimo=ora+(GIORNO if fonte=="lingue" else 30*GIORNO))
    else:
        stato.update(esito="non trovata",prossimo=ora+7*GIORNO)
    stato.pop("errore",None)
    stato.pop("ripresa",None)


EXTRA=("wikipedia","wikidata","lingue","miraheze","autore")


def api(host, **args):
    if not (FANDOM.fullmatch(host) or host in WIKI or MIRA.fullmatch(host)
            or host in {x[0] for x in SPECIALI.values()}):
        raise ValueError("Origine non ammessa")
    query = urllib.parse.urlencode(dict(action="query", format="json", **args))
    req = urllib.request.Request("https://" + host + "/api.php?" + query, headers={"User-Agent":UA})
    with urllib.request.build_opener(Diretto).open(req, timeout=12) as res:
        body = res.read(4_000_001)
    if len(body)>4_000_000:
        raise ValueError("Risposta troppo grande")
    data = json.loads(body)
    if not isinstance(data.get("query"),dict):
        raise ValueError("Risposta API incompleta")
    return data


def leggi(file, default):
    try:
        return json.loads(file.read_bytes())
    except FileNotFoundError:
        return default


def scopri(titolo):
    # Solo collegamenti a community Fandom nella voce omonima. Nessun URL arbitrario.
    if any(c in titolo for c in "|#:/"):
        return []
    risposta = api("en.wikipedia.org/w", titles=titolo, redirects=1, prop="extlinks", ellimit=200)
    hosts = []
    for pagina in risposta["query"]["pages"].values():
        for link in pagina.get("extlinks", []):
            host = urllib.parse.urlsplit(link["*"]).hostname or ""
            if FANDOM.fullmatch(host) and host != "www.fandom.com" and host not in hosts:
                hosts.append(host)
    return hosts[:3]


def candidati(titolo):
    k = slug(titolo)
    s = ALIAS.get(k, k)
    if 2 <= len(s) <= 62 and s not in ("www","community","support","auth"):
        yield s+".fandom.com"
    if k.startswith("the") and 3 < len(k) <= 65 and s != k[3:]:
        yield k[3:]+".fandom.com"
    tratto = "-".join(filter(None, (slug(x) for x in titolo.split())))
    if 2 <= len(tratto) <= 62 and "-" in tratto and tratto != s:
        yield tratto+".fandom.com"


def riconosci(titolo, host, sito):
    def chiave(t):
        return slug(re.sub(r"\b(wiki|fandom|the|unofficial|official|encyclopedia)\b", "", t, flags=re.I))
    k = slug(titolo)
    specifici = {"jojosbizarreadventure":"JoJo's Bizarre Wiki", "enderverse":"Wiki of Ender",
                 "lovecraftverse":"The H.P. Lovecraft Wiki", "thegoblinemperor":"The Chronicles of Osreth Wiki"}
    if k in specifici and host == ALIAS[k]+".fandom.com" and sito == specifici[k]:
        return True
    if host == "lotr.fandom.com" and k == "tolkienverse":
        return sito == "The One Wiki to Rule Them All"
    if host == "starwars.fandom.com" and k == "starwars":
        return sito == "Wookieepedia"
    attesi = {k, chiave(titolo), k.removeprefix("the"), slug(ALIAS.get(k,k))}
    if k=="thewheeloftime":
        attesi.add("awheeloftime")
    if k=="thechroniclesofnarniacomplete":
        attesi.add("chroniclesofnarnia")
    reale = chiave(sito)
    return bool(reale) and (reale in attesi or any(
        reale.removesuffix(suffix) in attesi for suffix in ("trilogy","series","saga","manga")))


def indice(bc, folder, stato, host, fonte, ora):
    args = dict(list="allpages", aplimit=500, apnamespace=0, apfilterredir="nonredirects")
    if stato.get("cursor"):
        args["apcontinue"] = stato["cursor"]
    else:
        args["meta"] = "siteinfo"
    data = api(host, **args)
    if "meta" in args:
        info = data["query"]["general"]
        attesi={"faithful":"The Faithful and the Fallen Wikia","bloodsworn":"Bloodsworn Saga Wiki"}
        if fonte in attesi and info["sitename"]!=attesi[fonte]:
            raise ValueError("Sito diverso")
        if fonte in ("fandom","miraheze") and not riconosci(stato["saga"],host,info["sitename"]):
            raise ValueError("Wiki non riconosciuta")
        stato["sito"] = info["sitename"][:120]
    temp = folder / (fonte+"-in-corso.json")
    elenco = bc.leggi(temp) if "apcontinue" in args else {}
    for page in data["query"]["allpages"]:
        if page["ns"]==0 and type(page["pageid"]) is int and len(page["title"]) <= 140:
            elenco[nome(page["title"])] = page["pageid"]
    cursor = data.get("continue",{}).get("apcontinue")
    if (not elenco and not cursor) or (cursor and cursor==args.get("apcontinue")):
        raise ValueError("Indice vuoto o fermo")
    completo = folder / (fonte+".json")
    if cursor:
        bc.salva(temp, elenco)
    else:
        bc.salva(completo, elenco)
    stato.pop("errore", None)
    stato.update(host=host, cursor=cursor, numero=len(elenco), prossimo=ora+(60 if cursor else 30*GIORNO),
                 esito="parziale" if cursor else "completo", errori=0)


def scarica(bc, folder, stato, fonte, richiesti, ora):
    # Solo ID numerici già pubblicati dalla wiki. Nessun brano, progresso o nome privato.
    file = folder / (fonte+"-temi.json")
    temi = leggi(file, {})
    ind = leggi(folder/(fonte+".json"), {})
    if stato.get("cursor"):
        ind.update(leggi(folder/(fonte+"-in-corso.json"), {}))
    ids = {ind[n]: n for n in richiesti if n in ind and
           temi.get(n,{}).get("ora",0) < ora-30*GIORNO and type(ind[n]) is int}
    if not ids:
        return False
    batch = list(ids)[:3]
    data = api(stato["host"], pageids="|".join(map(str,batch)), prop="revisions", rvprop="content|ids")
    for page in data["query"]["pages"].values():
        n = nome(page["title"])
        if page.get("pageid") not in batch or ids[page["pageid"]]!=n or not page.get("revisions"):
            continue
        rev = page["revisions"][0]
        # Riduzione irreversibile a parole di ricerca. Niente prosa o equivalenze.
        links = re.findall(r"\[\[([^\]|:#\n]{2,90})(?:\||\]\])", rev["*"])
        termini = sorted(set(re.findall(r"[^\W_]{4,40}",nome(" ".join(links[:250])))) )[:300]
        temi[n] = dict(ora=ora, revisione=rev.get("revid"), termini=termini)
    bc.salva(file,temi)
    return True


# Il pannello non deve aprire centinaia di file SMB a ogni aggiornamento.
_RAPPORTO={}
_SCADENZE={}


def registra(file,stato):
    _SCADENZE[file]=max(stato.get("ripresa",0),stato.get("prossimo",0))
    _RAPPORTO[file]=dict(numero=stato.get("numero",0),
        stato="in attesa" if stato.get("errore") else stato.get("esito","in coda"))


def salva_stato(bc,file,stato):
    bc.salva(file,stato)
    registra(file,stato)


def aggiorna(base, bc, titolo, fonte, richiesti=()):
    folder = cartella(base,titolo)
    file = folder / (fonte+"-stato.json")
    ora = int(time.time())
    if not richiesti and _SCADENZE.get(file,0)>ora:
        return False
    stato = leggi(file, dict(saga=titolo))
    if len(stato)==1:
        folder.mkdir(exist_ok=True, parents=True)
    registra(file,stato)
    if fonte=="fandom" and not stato.get("host") and stato.get("ricerca")!=(4 if slug(titolo) in ("fistofthenorthstar","oyasumipunpun") else 3) and stato.get("errore") not in (403,429):
        stato = dict(saga=titolo, ricerca=4 if slug(titolo) in ("fistofthenorthstar","oyasumipunpun") else 3)
    if stato.get("ripresa",0)>ora:
        return False
    try:
        if (fonte in EXTRA or fonte=="editore") and (fonte!="miraheze" or not stato.get("host")):
            if stato.get("prossimo",0)>ora:
                return False
            supplemento(folder,bc,titolo,fonte,stato,ora)
            salva_stato(bc,file,stato)
            return True
        if stato.get("prossimo",0)>ora or (richiesti and stato.get("host") and stato.get("articoli",0)<=ora):
            if not richiesti or stato.get("articoli",0)>ora or not stato.get("host"):
                return False
            scaricato = scarica(bc,folder,stato,fonte,richiesti,ora)
            stato["articoli"] = ora+(300 if scaricato else 600)
            salva_stato(bc,file,stato)
            if scaricato or stato.get("prossimo",0)>ora:
                return scaricato
        if fonte=="fandom":
            hosts = list(candidati(titolo)) + stato.get("altri",[])
            pos = stato.get("pos",0)
            if pos>=len(hosts):
                stato.update(altri=scopri(titolo), pos=len(list(candidati(titolo))), prossimo=ora+60)
                if not stato["altri"] or stato.get("cercato"):
                    stato.update(esito="non trovata", prossimo=ora+7*GIORNO, pos=0, altri=[], cercato=False)
                else:
                    stato["cercato"]=True
                salva_stato(bc,file,stato)
                return True
            host = stato.get("host") or hosts[pos]
        else:
            host = stato["host"] if fonte=="miraheze" else SPECIALI[slug(titolo)][0]
        indice(bc, folder, stato, host, fonte, ora)
    except (HTTPError, OSError, ValueError, KeyError, TypeError) as err:
        code = getattr(err,"code",0)
        stato.update(errore=code or type(err).__name__, errori=stato.get("errori",0)+1)
        if fonte=="fandom" and not stato.get("host") and (code in (301,302,403,404,410) or isinstance(err,ValueError)):
            stato.update(pos=stato.get("pos",0)+1, ripresa=ora+120)
        else:
            stato["ripresa"] = ora + (GIORNO if code in (403,429) else min(GIORNO,600*2**min(7,stato["errori"])))
    salva_stato(bc,file,stato)
    return True


def fonti(titolo):
    if slug(titolo) in SPECIALI:
        yield SPECIALI[slug(titolo)][1]
    yield "fandom"
    yield from EXTRA[:-1]
    if slug(titolo) in AUTORI:
        yield "autore"
    if slug(titolo) in EDITORI:
        yield "editore"


def temi(base, v, names):
    titolo = saga(v)
    out = {}
    if titolo:
        for fonte in fonti(titolo):
            try:
                if (fonte in EXTRA or fonte=="editore") and fonte!="miraheze":
                    parole=leggi(cartella(base,titolo)/(fonte+".json"),[])
                    # Mai proporre equivalenze. Solo rilevanza per un nome già attestato.
                    if any(nome(n) in parole for n in names):
                        out[fonte]={t for t in parole if isinstance(t,str) and t.isalpha() and len(t)>=4}
                    continue
                dati = leggi(cartella(base,titolo)/(fonte+"-temi.json"),{})
                terms = {t for n in names for t in dati.get(nome(n),{}).get("termini",[]) if isinstance(t,str)}
                if terms:
                    out[fonte] = terms
            except (OSError,ValueError,TypeError,AttributeError):
                continue
    return out


def giro(root,bc,offset,priorita=True):
    base = root/"_Kindle"
    libri = bc.leggi(base/"bookcompanion.json")["libri"]
    import enciclopedia_bc
    piano = enciclopedia_bc.piano(libri,bc)
    gruppi = {}
    for v in libri:
        if isinstance(v,dict) and saga(v):
            gruppi.setdefault(saga(v),[])
            if (v in piano or v.get("stato")=="reading") and bc.DOC.fullmatch(str(v.get("documento"))):
                gruppi[saga(v)].append(v["documento"])
    titoli = sorted(gruppi)
    if not titoli:
        return 0
    start = offset % len(titoli)
    ordine = titoli[start:]+titoli[:start]
    for titolo in (sorted(ordine, key=lambda x:not gruppi[x]) if priorita else ordine):
        richiesti = {}
        for doc in gruppi[titolo]:
            for c in leggi(base/("profili-"+doc+".json"),{}).get("schede",[]):
                for n in [c["nome"],*c.get("alias",[])]:
                    richiesti[nome(n)] = True
            for n,*_ in leggi(bc.CASA/("enciclopedia-"+doc+".json"),{}).get("lista",[]):
                richiesti[nome(n)] = True
        for fonte in fonti(titolo):
            if aggiorna(base,bc,titolo,fonte,richiesti):
                return titoli.index(titolo)+1
    return offset+1


def pausa_wiki(casa):
    return (casa/"pausa").exists() or (casa/"pausa-wiki").exists()


def leggi_rapporti(root,bc):
    base=root/"_Kindle"
    try:
        titoli={saga(v) for v in bc.leggi(base/"bookcompanion.json")["libri"] if saga(v)}
        for titolo in sorted(titoli):
            for fonte in fonti(titolo):
                file=cartella(base,titolo)/(fonte+"-stato.json")
                try:
                    if file not in _RAPPORTO:
                        s=leggi(file,{})
                        if file not in _RAPPORTO:
                            registra(file,s)
                except (OSError,ValueError):
                    continue
    except (OSError,ValueError,KeyError):
        return


def servizio(root,bc):
    import threading
    threading.Thread(target=leggi_rapporti,args=(root,bc),daemon=True).start()
    offset = [0,0]
    turno = 0
    while True:
        try:
            if not pausa_wiki(bc.CASA):
                turno = 1-turno
                offset[turno] = giro(root,bc,offset[turno],bool(turno))
        except Exception as exc:
            try:
                bc.salva(bc.CASA/"errore-wiki.json",dict(tipo=type(exc).__name__,ora=int(time.time())))
            except OSError:
                pass
            offset[turno] += 1
        time.sleep(20)
