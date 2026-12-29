"""Prepara profili a soglia per il lettore. Nessun accesso a servizi a pagamento."""
from collections import Counter
import json
import re
import time

import profili_bc as p

PAROLA = r"[A-ZÀ-ÖØ-Þ][^\W\d_]*(?:['’-][^\W\d_]+)*"
NOME = re.compile(r"(?<!\w)" + PAROLA + r"(?: (?:of |of the |di |del |della |de |the )?" + PAROLA + r"){0,3}(?!\w)")
STOP = set("i a it its but not he his she her no yes you your there their they then this that what when where how why who now we all as and in on if for at to from by with after before one two three chapter part book copyright contents prologue epilogue warhammer isbn page io lui lei era ma non che per come si quando una un capitolo parte poi qui gli le la da con".split())


def candidati(libro, tipo):
    frequenze = Counter()
    nomi = {}
    soglie = {}
    ultime = {}
    for cap in libro["capitoli"]:
        numero = cap["sezione"] if tipo == "epub" else int(cap["titolo"].split()[-1])
        for match in NOME.finditer(cap["testo"]):
            nome = re.sub(r"['’]s$", "", match[0])
            nome = re.sub(r"^(The|Il|Lo|La|Gli|Le) ", "", nome)
            key = p.normal(nome)
            if re.search(r"'(m|d|ll|re|ve|t)\b", key):
                continue
            if not 3 <= len(key) <= 64 or key.split()[0] in STOP or key in ("the","il","lo"):
                continue
            frequenze[key] += 1
            ultime[key] = numero + 1
            if frequenze[key] == (2 if " " in key else 4):
                nomi[key] = nome.title() if nome.isupper() else nome
                soglie[key] = numero + 1
    return [(nomi[k], soglie[k], ultime[k]) for k in sorted(nomi, key=lambda k: -frequenze[k])[:400]]


def archivio(bc, dest, v):
    data = p.read_or(bc, dest, dict(id=v["id"], documento=v["documento"], versione=1, schede=[]))
    if (data["id"], data["documento"], data["versione"]) != (v["id"], v["documento"], 1):
        raise ValueError("Edizione diversa")
    return data


def presente(data, nome, prima):
    return any(c.get("azione") == "profilo" and c["prima"] <= prima
               and p.normal(nome) in {p.normal(n) for n in [c["nome"], *c.get("alias", [])]}
               for c in data["schede"])


def piano(libri,bc):
    validi = [v for v in libri if isinstance(v,dict) and bc.DOC.fullmatch(str(v.get("documento")))
              and str(v.get("percorso")).lower().endswith((".epub",".pdf"))]
    letti = [v for v in validi if v.get("stato")=="reading"]
    risultato = list(letti)
    for v in letti:
        if not v.get("saga") or not isinstance(v.get("ordine"),(int,float)):
            continue
        prossimi = [x for x in validi if x.get("stato")=="unread" and x.get("saga")==v["saga"]
                    and x.get("serie")==v.get("serie") and isinstance(x.get("ordine"),(int,float))
                    and x["ordine"]>v["ordine"]]
        for x in sorted(prossimi,key=lambda x:x["ordine"])[:2]:
            if x not in risultato:
                risultato.append(x)
    return risultato


def qualita(testo,lang,names):
    titoli = p.TITOLI[lang]
    parti = [x.strip() for x in testo.split("\n\n") if x.strip() and x.strip() not in titoli]
    if not testo.startswith(titoli[0]+"\n\n") or not parti or len(testo)>2000:
        return False
    if not any(p.normal(n) in p.normal(parti[0]) for n in names):
        return False
    if len(parti[0].split()) < 4 or p.normal(parti[0]).rstrip(".") in map(p.normal,names):
        return False
    for i,frase in enumerate(parti):
        a=set(p.normal(frase).split())
        for altra in parti[:i]:
            b=set(p.normal(altra).split())
            if len(a & b) >= .8*len(a | b):
                return False
    return True


def indicizza(root,bc,v):
    doc=v["documento"]
    stato = bc.CASA / ("enciclopedia-" + doc + ".json")
    cache = p.read_or(bc, stato, {})
    path = bc.sorgente(root, v)
    tipo = path.suffix.lower()[1:]
    stamp = [v["id"], path.stat().st_mtime_ns, v["peso"], 2]
    if cache.get("stamp") != stamp:
        libro = bc.ia.leggi_epub(path, numerato=True) if tipo == "epub" else bc.ia.leggi_pdf(path)
        cache = dict(stamp=stamp, lista=candidati(libro, tipo), retry={})
        bc.salva(stato, cache)
    return path,tipo,stato,cache


def pannello(root,bc):
    base=root/"_Kindle"
    libri=bc.leggi(base/"bookcompanion.json")["libri"]
    attivi=piano(libri,bc)
    righe=[]
    for v in attivi:
        doc=v["documento"]
        r=dict(id=v["id"],titolo=v.get("titolo",""),stato=v["stato"])
        try:
            _,_,_,cache=indicizza(root,bc,v)
            data=archivio(bc,base/("profili-"+doc+".json"),v)
            r.update(candidati=len(cache["lista"]),schede=len({p.normal(c["nome"]) for c in data["schede"] if c.get("azione")=="profilo"}))
        except (Exception,SystemExit):
            r.update(errore=True)
        righe.append(r)
    w=p.wiki_bc
    fonti=[]
    for titolo in sorted({w.saga(v) for v in libri if w.saga(v)}):
        for fonte in w.fonti(titolo):
            s=w.leggi(w.cartella(base,titolo)/(fonte+"-stato.json"),{})
            fonti.append(dict(saga=titolo,fonte=fonte,numero=s.get("numero",0),
                              stato="in attesa" if s.get("errore") else s.get("esito","in coda")))
    bc.salva(base/"pannello.json",dict(ora=int(time.time()),iaPausa=bc.pausa_ia(),
        wikiPausa=w.pausa_wiki(bc.CASA),libri=righe,fonti=fonti))


def prepara(root, bc, lock, v):
    base = root / "_Kindle"
    doc = v["documento"]
    dest = base / ("profili-" + doc + ".json")
    path,tipo,stato,cache=indicizza(root,bc,v)
    libri=bc.leggi(base/"bookcompanion.json")["libri"]
    data = archivio(bc, dest, v)
    retry = cache["retry"]
    noti = {p.normal(n) for c in data["schede"] if c.get("azione") == "profilo"
            for n in [c["nome"], *c.get("alias", [])]}
    if bc.pausa_ia():
        return False
    for nome, prima, ultima in sorted(cache["lista"], key=lambda item: p.normal(item[0]) in noti):
        attesa, tentativi = retry.get(nome, [0, 0])
        if tentativi:
            prima = ultima
        if presente(data, nome, prima) or attesa > time.time():
            continue
        # Rilettura con limite esclusivo. Nessuna riga successiva nel prompt.
        q = dict(tipo=tipo, prima=prima)
        try:
            # L’indice conserva gli slot non lineari. Saltarli nel lettore può solo ritardare la soglia.
            letto = bc.ia.leggi_epub(path, prima, numerato=True) if tipo=="epub" else p.before(bc, path, q)
            lang = bc.ia.lingua_del_libro(letto)
            volumes=list(p.fonti(bc,root,libri,v,path,q,letto))
            names,used=p.aliases(base,nome,volumes,p.wiki_bc.warhammer(v))
            if nome not in names:
                names.append(nome)
            lines = p.excerpts(letto,names)
            for book,volume in volumes:
                if book:
                    hits=p.excerpts(volume,names)
                    if hits:
                        lines.extend(p.choose(hits,"")[:3])
                        if book not in used:
                            used.append(book)
            lines=list(dict.fromkeys(lines))
            if not lines or lang not in p.TITOLI:
                raise p.SintesiErrore()
            wiki = p.indici(base,v,names)
            ranked = p.rank_sources(lines,names,"",wiki) if wiki else lines
            testo = p.grounded(bc, names, p.choose(ranked, ""), lang)
            if not qualita(testo,lang,names) or (len(lines)>=5 and len(testo.split())<10):
                raise p.SintesiErrore()
        except (p.SintesiErrore, ValueError):
            retry[nome] = [time.time() + (86400 if tentativi else 3600), tentativi + 1]
            bc.salva(stato, cache)
            return True
        card = dict(nome=nome, alias=names, azione="profilo", tipo=tipo, testo=testo,
                    lingua=lang, revisione=p.REVISION, wiki=sorted(wiki), volumi=p.references(used), prima=prima,
                    domanda="", automatica=True)
        with lock:
            latest=bc.leggi(base / "bookcompanion.json")["libri"]
            if v not in latest or any(b not in latest for b in used) or bc.sorgente(root, v) != path or bc.pausa_ia():
                return False
            data = archivio(bc, dest, v)
            if not presente(data, nome, prima):
                data["schede"].insert(0, card)
                if len(json.dumps(data, ensure_ascii=False).encode()) > 1600000:
                    return False
                bc.salva(dest, data)
        return True
    return False


def giro(root, bc, lock):
    libri = bc.leggi(root / "_Kindle/bookcompanion.json")["libri"]
    if not isinstance(libri, list):
        return
    attivi = piano(libri,bc)
    if not attivi:
        return
    start = int(time.time() // 60) % len(attivi)
    for v in attivi[start:] + attivi[:start]:
        try:
            if prepara(root, bc, lock, v):
                return
        except (Exception, SystemExit) as exc:
            bc.salva(bc.CASA / "errore-enciclopedia.json", dict(ora=int(time.time()), tipo=type(exc).__name__))
