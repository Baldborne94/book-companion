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


def api(host, **args):
    if not (FANDOM.fullmatch(host) or host == "en.wikipedia.org/w"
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
        if fonte == "fandom" and not riconosci(stato["saga"],host,info["sitename"]):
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


def aggiorna(base, bc, titolo, fonte, richiesti=()):
    folder = cartella(base,titolo)
    folder.mkdir(exist_ok=True, parents=True)
    file = folder / (fonte+"-stato.json")
    stato = leggi(file, dict(saga=titolo))
    if fonte=="fandom" and not stato.get("host") and stato.get("ricerca")!=3 and stato.get("errore") not in (403,429):
        stato = dict(saga=titolo, ricerca=3)
    ora = int(time.time())
    if stato.get("ripresa",0)>ora:
        return False
    try:
        if stato.get("prossimo",0)>ora or (richiesti and stato.get("host") and stato.get("articoli",0)<=ora):
            if not richiesti or stato.get("articoli",0)>ora or not stato.get("host"):
                return False
            scaricato = scarica(bc,folder,stato,fonte,richiesti,ora)
            stato["articoli"] = ora+(300 if scaricato else 600)
            bc.salva(file,stato)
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
                bc.salva(file,stato)
                return True
            host = stato.get("host") or hosts[pos]
        else:
            host = SPECIALI[slug(titolo)][0]
        indice(bc, folder, stato, host, fonte, ora)
    except (HTTPError, OSError, ValueError, KeyError, TypeError) as err:
        code = getattr(err,"code",0)
        stato.update(errore=code or type(err).__name__, errori=stato.get("errori",0)+1)
        if fonte=="fandom" and not stato.get("host") and (code in (301,302,403,404,410) or isinstance(err,ValueError)):
            stato.update(pos=stato.get("pos",0)+1, ripresa=ora+120)
        else:
            stato["ripresa"] = ora + (GIORNO if code in (403,429) else min(GIORNO,600*2**min(7,stato["errori"])))
    bc.salva(file,stato)
    return True


def fonti(titolo):
    if slug(titolo) in SPECIALI:
        yield SPECIALI[slug(titolo)][1]
    yield "fandom"


def temi(base, v, names):
    titolo = saga(v)
    out = {}
    if titolo:
        for fonte in fonti(titolo):
            try:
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


def servizio(root,bc):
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
