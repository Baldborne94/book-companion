"""Schede offline: solo metadati del catalogo e testo dei file locali."""
from collections import Counter
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import posixpath
import re
import subprocess
import time
from urllib.parse import unquote
from xml.etree import ElementTree as ET
import zipfile

ROOT = Path("/libri/book-companion")
OUT = Path("/tmp/bc-offline")
MAX = 16 * 1024 * 1024


class Testo(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head", "nav", "svg"):
            self.skip += 1
        if tag in ("p", "br", "li", "div", "h1", "h2"):
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head", "nav", "svg"):
            self.skip = max(0, self.skip - 1)

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def estrai(file):
    if file.suffix.lower() == ".pdf":
        r = subprocess.run(["pdftotext", "-f", "1", "-l", "2000", "-enc", "UTF-8", str(file), "-"],
                           timeout=40, check=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        return r.stdout[:MAX].decode("utf8", "ignore")
    with zipfile.ZipFile(file) as z:
        budget = MAX

        def leggi(nome):
            nonlocal budget
            size = z.getinfo(nome).file_size
            if size > min(budget, 4 * 1024 * 1024):
                raise ValueError("EPUB troppo grande")
            budget -= size
            return z.read(nome).decode("utf-8-sig", "replace")

        def xml(nome):
            s = leggi(nome)
            if "<!ENTITY" in s:
                raise ValueError("entità XML")
            return ET.fromstring(s)

        opf = xml("META-INF/container.xml").find(".//{*}rootfile").get("full-path")
        book = xml(opf)
        manifest = {v.get("id"): v.get("href") for v in book.findall(".//{*}item")
                    if v.get("media-type") in ("application/xhtml+xml", "text/html")}
        parts = []
        for v in book.findall(".//{*}itemref"):
            href = manifest.get(v.get("idref"))
            if not href or v.get("linear") == "no":
                continue
            nome = posixpath.normpath(posixpath.join(posixpath.dirname(opf), unquote(href.split("#")[0])))
            parser = Testo()
            parser.feed(leggi(nome))
            parts.append("".join(parser.parts))
        return "\n".join(parts)


def sorgente(root, v):
    percorso = unquote(v["percorso"])
    if not percorso.startswith("/libri/book-companion/Libri/"):
        raise ValueError("cartella esclusa")
    p = (root / percorso.removeprefix("/libri/book-companion/")).resolve()
    if not p.is_relative_to(root.resolve() / "Libri") or p.suffix.lower() not in (".pdf", ".epub"):
        raise ValueError("percorso")
    if not p.is_file() or p.stat().st_size != v["peso"]:
        raise ValueError("edizione cambiata")
    return p


def precedenti(s, v):
    def ordine(b):
        n = b.get("ordine")
        return n if isinstance(n, (int, float)) and n > 0 else 0
    if not v.get("saga") or not ordine(v):
        return []
    return sorted((b for b in s["libri"] if b.get("stato") == "read"
                   and b.get("saga") == v["saga"] and b.get("serie") == v.get("serie")
                   and 0 < ordine(b) < ordine(v) and b["id"] != v["id"]), key=ordine)


STOP = set("The There Their Then They These Those This That When Where What Which With From Your Have Were Would Could After Before Chapter Book Part Only First Come Anche Sono Quella Questo Quello Perché Nella Tutti Capitolo".split())
PAROLE = re.compile(r"[^\W\d_]{4,}")
NOMI = re.compile(r"\b[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]{3,}\b")


def analizza(testo):
    frasi = [f.strip() for f in re.split(r"[.!?]+", " ".join(testo.split()))
             if 40 <= len(f) <= 290 and "http" not in f and "copyright" not in f.lower()][:40000]
    nomi = Counter(n for f in frasi for n in NOMI.findall(f) if n not in STOP)
    parole = Counter(p for f in frasi for p in PAROLE.findall(f.lower()))
    def peso(f):
        return sum(min(12, parole[w]) for w in set(PAROLE.findall(f.lower()))) / len(f)**0.5
    punti = [peso(f) for f in frasi]
    return frasi, punti, {n for n, k in nomi.most_common(36) if k >= 3}

def seleziona(frasi, punti, n):
    passo = max(1, (len(frasi) + n - 1) // n)
    for i in range(0, len(frasi), passo):
        yield frasi[max(range(i, min(i + passo, len(frasi))), key=punti.__getitem__)]


def impronta(s):
    return hashlib.sha256(re.sub("[^a-z0-9]", "", s.lower()).encode()).hexdigest()[:24]


def prepara(root, s, v):
    frasi, punti, nomi = analizza(estrai(sorgente(root, v)))
    # Nessuna frase, relazione o nome in chiaro dal libro in corso.
    dati = dict(versione=1, documento=v["documento"], id=v["id"],
                frasi={impronta(f): True for f in seleziona(frasi, punti, 750)},
                nomi={impronta(n): True for n in nomi}, volumi=[], esclusi=0)
    for b in precedenti(s, v):
        try:
            testo, score, personaggi = analizza(estrai(sorgente(root, b)))
            if not testo:
                raise ValueError("senza testo")
            indice = {}
            for i in sorted(range(len(score)), key=score.__getitem__, reverse=True):
                for nome in NOMI.findall(testo[i]):
                    if nome in personaggi and nome not in indice:
                        indice[nome] = testo[i]
            dati["volumi"].append(dict(id=b["id"], titolo=b["titolo"], ordine=b["ordine"],
                                       sintesi=list(seleziona(testo, score, 5)), indice=indice))
        except Exception:
            dati["esclusi"] += 1
    return dati


def aggiorna(root=ROOT, out=OUT, firme=None):
    if firme is None:
        firme = {}
    catalogo = root / "_Kindle/bookcompanion.json"
    if catalogo.is_symlink() or not catalogo.resolve().is_relative_to(root.resolve()):
        raise ValueError("catalogo")
    s = json.loads(catalogo.read_bytes())
    out.mkdir(exist_ok=True)
    validi = set()
    conteggi = Counter(v.get("documento") for v in s["libri"])
    for v in s["libri"]:
        doc = v.get("documento") or ""
        if (v.get("stato") != "reading" or not re.fullmatch("[a-f0-9]{32}", doc)
                or conteggi[doc] != 1 or not v["percorso"].lower().endswith((".pdf",".epub"))):
            continue
        dest = out / (doc + ".json")
        try:
            libri = [v] + precedenti(s,v)
            def data(b):
                try:
                    return sorgente(root,b).stat().st_mtime_ns
                except (KeyError, OSError, ValueError):
                    return None
            campi = ("id", "documento", "titolo", "ordine", "serie", "saga", "percorso", "peso")
            firma = [(tuple(b.get(k) for k in campi), data(b)) for b in libri]
            if firme.get(doc) != firma or not dest.exists():
                pacchetto = prepara(root,s,v)
                raw = json.dumps(pacchetto, ensure_ascii=False, separators=(",",":")).encode()
                if len(raw) > 2_000_000:
                    raise ValueError("pacchetto troppo grande")
                tmp = dest.with_suffix(".part")
                tmp.write_bytes(raw)
                tmp.replace(dest)
                firme[doc] = firma
                print("Riepilogo pronto:", len(pacchetto["volumi"]), "volumi", flush=True)
            validi.add(dest)
        except Exception as e:
            print("Riepilogo saltato:", type(e).__name__, flush=True)
    for path in out.glob("*.json"):
        if path not in validi:
            path.unlink()
            firme.pop(path.stem, None)


if __name__ == "__main__":
    os.nice(10)
    firme = {}
    while True:
        try:
            aggiorna(firme=firme)
        except Exception as e:
            print("Catalogo non disponibile:", type(e).__name__, flush=True)
        time.sleep(300)
