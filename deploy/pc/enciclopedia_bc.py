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
    return any(not c.get("glossario") and c.get("azione") == "profilo" and c["prima"] <= prima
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



def glossario(libro,tipo,lang):
    """Solo ruoli espliciti in elenchi strutturati, mai frasi della wiki."""
    if lang not in ("it","en"):
        return []
    righe=[]
    for cap in libro["capitoli"]:
        testo=cap["testo"].strip()
        testo=re.sub(r"^~\s*([^\n~]+?)\s*~[ \t]*\n",r"\1\n",testo)
        testo=re.sub(r"(?m)^([A-ZÀ-Þ'’ -]{3,48})\n(THE [A-ZÀ-Þ'’ -]+,)",r"\1 \2",testo)
        if not re.match(r"^(?:dramatis personae|cast of characters|characters|glossary|glossario|personaggi|elenco dei personaggi)\s*\n",testo,re.I):
            continue
        soglia=(cap["sezione"] if tipo=="epub" else int(cap["titolo"].split()[-1]))+1
        gruppo=""
        sezioni={}
        for line in testo.splitlines()[1:]:
            if not re.search(r"[:,]| [—–-] ",line):
                gruppo=""
            if line.strip()=="Non-Space Marines" or re.fullmatch(r"(?:The|I|Gli|Le|La) [A-ZÀ-Þ][\w’' -]{2,45}",line.strip()):
                gruppo=line.strip()
                sezioni[gruppo]=[]
                continue
            m=re.fullmatch(r"("+NOME.pattern+r")(?:[:,]| [—–-])\s+([^.;:!?()]{4,90})\.?",line.strip())
            if not m or len(m[1])<3 or m[1].startswith("THE "):
                continue
            n=m[1].title() if m[1].isupper() else m[1]
            ruolo=m[2].split(",")[0].strip()
            if not re.fullmatch(r"[\w'’ -]+",ruolo):
                continue
            if lang=="en":
                if not re.fullmatch(r"(?:Chief Librarian|Guardian|Minister|Warrior|Adept|Captain|Primarch|Commander|King|Queen|Lord|Prince|Princess|Knight|Master|Leader|Duke|Ruler|City|Capital|Member|Son|Daughter|Brother|Sister|Father|Mother|Servant|General|Admiral|Priest|Chief|Head) of [\w'’ -]+",ruolo,re.I):
                    continue
                frase=p.role([n],[n.upper()+", "+ruolo],lang) or n+" is "+ruolo+"."
            else:
                if not re.fullmatch(r"(?:capitano|guardiano|comandante|re|regina|principe|principessa|duca|signore|capo|figlio|figlia|padre|madre|fratello|sorella|generale|città|capitale) (?:di |del|dell|dei |degli |della )[\w'’ -]+",ruolo,re.I):
                    continue
                frase=n+" è "+ruolo+"."
            if gruppo and p.normal(gruppo) not in p.normal(frase):
                frase+=(" The cast lists "+n+" under “"+gruppo+"”." if lang=="en" else
                        " Nell’elenco dei personaggi "+n+" compare sotto «"+gruppo+"».")
            if gruppo:
                sezioni.setdefault(gruppo,[]).append(len(righe))
            righe.append([n,soglia,frase])
        for indici in sezioni.values():
            if 2<=len(indici)<=6:
                for i in indici:
                    altri=", ".join(righe[j][0] for j in indici if i!=j)
                    righe[i][2]+=("\n\nAlso listed in this group: " if lang=="en" else
                                  "\n\nNello stesso gruppo: ")+altri+"."
    return righe[:300]



def incontri(libro,tipo,righe,lang):
    # Solo azioni positive con soggetto e oggetto espliciti, fuori dai dialoghi.
    if not righe:
        return []
    nomi={p.normal(n):(n,s) for n,s,_ in righe}
    verbi=({"greeted":"met","spoke to":"spoke with","thanked":"thanked",
            "followed":"followed","helped":"helped","joined":"joined","asked":"asked"}
           if lang=="en" else {"salutò":"ha salutato","parlò con":"ha parlato con",
            "ringraziò":"ha ringraziato","seguì":"ha seguito","aiutò":"ha aiutato"})
    attori="|".join(re.escape(n) for n,_,_ in righe)
    azione=re.compile(r"(?:^|[.!?]\s+)("+attori+r") ("+"|".join(verbi)+r") ("+attori+r")\.(?=\s|$)")
    fatti={}
    out=[]
    for cap in libro["capitoli"]:
        dopo=(cap["sezione"] if tipo=="epub" else int(cap["titolo"].split()[-1]))+1
        for m in azione.finditer(cap["testo"]):
            a,b=m[1],m[3]
            if a==b or max(nomi[p.normal(x)][1] for x in (a,b))>dopo:
                continue
            frase=a+" "+verbi[m[2]]+" "+b+"."
            for n in (a,b):
                note=fatti.setdefault(n,[])
                if frase not in note and len(note)<3:
                    note.append(frase)
                    out.append([n,dopo," ".join(note)])
    return out


def promemoria(base,bc,v,libri,cache,tipo):
    lang=cache.get("lingua")
    if lang not in ("it","en"):
        return []
    candidati=[(None,cache)]
    for b in reversed(bc.precedenti(libri,v)):
        vecchio=p.read_or(bc,bc.CASA/("enciclopedia-"+b["documento"]+".json"),{})
        stamp=vecchio.get("stamp",[])
        if len(stamp)==4 and stamp[0]==b["id"] and stamp[2]==b["peso"] and stamp[3] in (3,4) and vecchio.get("lingua")==lang:
            candidati.append((b,vecchio))
    risultato={}
    for b,dati in candidati:
        for n,soglia,frase in dati.get("glossario",[]):
            key=p.normal(n)
            if key in risultato:
                continue
            risultato[key]=dict(nome=n,alias=[],azione="profilo",tipo=tipo,lingua=lang,
                testo=p.TITOLI[lang][0]+"\n\n"+frase,revisione=p.REVISION,
                volumi=p.references([b] if b else []),prima=1 if b else soglia,
                domanda="",glossario=True,automatica=True)
    estese=[]
    for n,soglia,fatti in cache.get("incontri",[]):
        c=risultato.get(p.normal(n))
        if c and not c["volumi"] and soglia>=c["prima"]:
            estese.append(dict(c,prima=soglia,testo=c["testo"]+"\n\n"+fatti))
    return list(risultato.values())+estese


def aggiorna_glossario(root,bc,v,libri,cache,tipo,lock):
    base=root/"_Kindle"
    dest=base/("profili-"+v["documento"]+".json")
    nuove=promemoria(base,bc,v,libri,cache,tipo)
    with lock:
        data=archivio(bc,dest,v)
        altre=[c for c in data["schede"] if not c.get("glossario")]
        # Le schede complete hanno precedenza. Non modificare la cronologia.
        nuove=[c for c in nuove if not presente({"schede":altre},c["nome"],c["prima"])]
        if nuove+altre!=data["schede"]:
            data["schede"]=nuove+altre
            if len(json.dumps(data,ensure_ascii=False).encode())<=1600000 and bc.leggi(base/"bookcompanion.json")["libri"]==libri:
                bc.salva(dest,data)
    return data


def indicizza(root,bc,v):
    doc=v["documento"]
    stato = bc.CASA / ("enciclopedia-" + doc + ".json")
    cache = p.read_or(bc, stato, {})
    path = bc.sorgente(root, v)
    tipo = path.suffix.lower()[1:]
    stamp = [v["id"], path.stat().st_mtime_ns, v["peso"], 4]
    if cache.get("stamp") != stamp:
        libro = bc.ia.leggi_epub(path, numerato=True) if tipo == "epub" else bc.ia.leggi_pdf(path)
        lang=bc.ia.lingua_del_libro(libro)
        ruoli=glossario(libro,tipo,lang)
        cache = dict(stamp=stamp, lingua=lang, glossario=ruoli, incontri=incontri(libro,tipo,ruoli,lang),
                     lista=candidati(libro, tipo), retry=cache.get("retry",{}) if cache.get("stamp",[])[:3]==stamp[:3] else {})
        bc.salva(stato, cache)
    return path,tipo,stato,cache


def pannello(root,bc,lock=None):
    base=root/"_Kindle"
    libri=bc.leggi(base/"bookcompanion.json")["libri"]
    attivi=piano(libri,bc)
    righe=[]
    if lock and not p.wiki_bc.pausa_wiki(bc.CASA):
        # Un volume concluso per ciclo per limitare le letture SMB.
        precedenti=[b for v in attivi for b in bc.precedenti(libri,v)
                    if str(b.get("percorso")).lower().endswith((".epub",".pdf"))]
        if precedenti:
            try:
                indicizza(root,bc,precedenti[int(time.time()//60)%len(precedenti)])
            except (Exception,SystemExit):
                pass
    for v in attivi:
        doc=v["documento"]
        r=dict(id=v["id"],titolo=v.get("titolo",""),stato=v["stato"])
        try:
            _,tipo,_,cache=indicizza(root,bc,v)
            if lock and not p.wiki_bc.pausa_wiki(bc.CASA):
                data=aggiorna_glossario(root,bc,v,libri,cache,tipo,lock)
            else:
                data=archivio(bc,base/("profili-"+doc+".json"),v)
            r.update(glossario=len({p.normal(c["nome"]) for c in data["schede"] if c.get("glossario")}),candidati=len(cache["lista"]),schede=len({p.normal(c["nome"]) for c in data["schede"] if c.get("azione")=="profilo"}))
        except (Exception,SystemExit):
            r.update(errore=True)
        righe.append(r)
    w=p.wiki_bc
    fonti=[]
    vecchi={(x["saga"],x["fonte"]):x for x in w.leggi(base/"pannello.json",{}).get("fonti",[])}
    for titolo in sorted({w.saga(v) for v in libri if w.saga(v)}):
        for fonte in w.fonti(titolo):
            s=w._RAPPORTO.get(w.cartella(base,titolo)/(fonte+"-stato.json"))
            if s is None:
                s=vecchi.get((titolo,fonte),{})
            fonti.append(dict(saga=titolo,fonte=fonte,numero=s.get("numero",0),stato=s.get("stato","in coda")))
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
                data["schede"].append(card)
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
