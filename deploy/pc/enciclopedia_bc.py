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


def prepara(root, bc, lock, v):
    base = root / "_Kindle"
    doc = v["documento"]
    dest = base / ("profili-" + doc + ".json")
    stato = bc.CASA / ("enciclopedia-" + doc + ".json")
    cache = p.read_or(bc, stato, {})
    path = bc.sorgente(root, v)
    tipo = path.suffix.lower()[1:]
    stamp = [v["id"], path.stat().st_mtime_ns, v["peso"], 1]
    if cache.get("stamp") != stamp:
        libro = bc.ia.leggi_epub(path, numerato=True) if tipo == "epub" else bc.ia.leggi_pdf(path)
        cache = dict(stamp=stamp, lista=candidati(libro, tipo), retry={})
        bc.salva(stato, cache)
    data = archivio(bc, dest, v)
    retry = cache["retry"]
    noti = {p.normal(n) for c in data["schede"] if c.get("azione") == "profilo"
            for n in [c["nome"], *c.get("alias", [])]}
    for nome, prima, ultima in sorted(cache["lista"], key=lambda item: p.normal(item[0]) in noti):
        attesa, tentativi = retry.get(nome, [0, 0])
        if tentativi:
            prima = ultima
        if presente(data, nome, prima) or attesa > time.time():
            continue
        # Rilettura con limite esclusivo. Nessuna riga successiva nel prompt.
        q = dict(tipo=tipo, prima=prima)
        try:
            letto = p.before(bc, path, q)
            lang = bc.ia.lingua_del_libro(letto)
            lines = p.excerpts(letto, [nome])
            if not lines or lang not in p.TITOLI:
                raise p.SintesiErrore()
            wiki = p.indici(base,v,[nome])
            ranked = p.rank_sources(lines,[nome],"",wiki) if wiki else lines
            testo = p.grounded(bc, [nome], p.choose(ranked, ""), lang)
            if not testo.startswith(p.TITOLI[lang][0] + "\n"):
                raise p.SintesiErrore()
        except (p.SintesiErrore, ValueError):
            retry[nome] = [time.time() + (86400 if tentativi else 3600), tentativi + 1]
            bc.salva(stato, cache)
            return True
        card = dict(nome=nome, alias=[nome], azione="profilo", tipo=tipo, testo=testo,
                    lingua=lang, revisione=p.REVISION, wiki=sorted(wiki), volumi=[], prima=prima,
                    domanda="", automatica=True)
        with lock:
            if v not in bc.leggi(base / "bookcompanion.json")["libri"] or bc.sorgente(root, v) != path:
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
    attivi = [v for v in libri if isinstance(v, dict) and v.get("stato") == "reading"
              and bc.DOC.fullmatch(str(v.get("documento")))
              and str(v.get("percorso")).lower().endswith((".epub", ".pdf"))]
    if not attivi:
        return
    start = int(time.time() // 60) % len(attivi)
    for v in attivi[start:] + attivi[:start]:
        try:
            if prepara(root, bc, lock, v):
                return
        except (Exception, SystemExit) as exc:
            bc.salva(bc.CASA / "errore-enciclopedia.json", dict(ora=int(time.time()), tipo=type(exc).__name__))
