"""Riassunti senza anticipazioni con Ollama sul PC: niente rete fuori da localhost.

  py riassunti_ia.py riassunto  LIBRO.epub --posizione 80.81%
  py riassunti_ia.py confronto  LIBRO.epub --posizione 80.81% --controlla Emperor
"""
import argparse
from html import escape
from html.parser import HTMLParser
import hashlib
import json
import os
from pathlib import Path
import posixpath
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import unquote, urlparse
from xml.etree import ElementTree as ET
import zipfile

VERSIONE = 1
MODELLO = "qwen3:8b"
CONFRONTO = ("qwen3:4b", "qwen3.5:4b", "qwen3:8b")
CONTESTO = 8192
# ~3.500 token di testo per blocco: con le istruzioni e la risposta resta dentro 8.192.
BLOCCO = 12000
TENTATIVI = 2
GPU_OCCUPATA = 40

LINGUE = {"en": "English", "it": "Italian", "fr": "French", "de": "German",
          "es": "Spanish", "pt": "Portuguese", "nl": "Dutch", "pl": "Polish",
          "ru": "Russian", "ja": "Japanese", "zh": "Chinese", "ko": "Korean"}
TESTI = {
    "en": dict(titolo="Key events so far", dove="Where you left off", fino="Up to {p} of the book",
               nota="Generated locally from the text before your reading position. The model can still get details wrong."),
    "it": dict(titolo="Gli eventi principali finora", dove="Dove eravamo rimasti", fino="Fino al {p} del libro",
               nota="Generato in locale dal testo prima della tua posizione di lettura. Il modello può comunque sbagliare dei dettagli."),
}


class Testo(HTMLParser):
    SALTA = ("script", "style", "head", "nav", "svg")

    def __init__(self):
        super().__init__()
        self.parti, self.titolo, self.salta, self.in_titolo, self.buffer = [], None, 0, 0, []

    def handle_starttag(self, tag, attrs):
        if tag in self.SALTA:
            self.salta += 1
        if tag in ("h1", "h2", "h3") and self.titolo is None:
            self.in_titolo += 1
        if tag in ("p", "br", "li", "div", "h1", "h2", "h3", "h4", "blockquote"):
            self.parti.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SALTA:
            self.salta = max(0, self.salta - 1)
        if tag in ("h1", "h2", "h3") and self.in_titolo:
            self.in_titolo = 0
            t = " ".join("".join(self.buffer).split())
            self.titolo = t or None

    def handle_data(self, data):
        if self.salta:
            return
        self.parti.append(data)
        if self.in_titolo:
            self.buffer.append(data)


def pulisci(s):
    righe = (" ".join(r.split()) for r in s.split("\n"))
    return "\n".join(r for r in righe if r)


class PosizioneAmbigua(ValueError):
    pass


def porzione(raw, start, stop):
    # KOReader counts direct p siblings, not all descendants of body.
    if "<!ENTITY" in raw:
        raise PosizioneAmbigua()
    try:
        tree = ET.fromstring(raw)
    except ET.ParseError as exc:
        raise PosizioneAmbigua() from exc
    bodies = tree.findall("./{*}body")
    if len(bodies) != 1:
        raise PosizioneAmbigua()
    children = list(bodies[0])
    indices = [i for i, node in enumerate(children) if node.tag.split("}")[-1] == "p"]
    if any(n is not None and (type(n) is not int or not 1 <= n <= len(indices)) for n in (start,stop)):
        raise PosizioneAmbigua()
    left = indices[start-1] if start else 0
    right = indices[stop-1] if stop else len(children)
    if left > right:
        raise PosizioneAmbigua()
    # Serialize only the selected siblings; strip namespaces for Testo.
    parts = []
    for node in children[left:right]:
        for tag in node.iter():
            tag.tag = tag.tag.split("}")[-1]
        parts.append(ET.tostring(node, encoding="unicode", method="html"))
    return "\n".join(parts)


def leggi_epub(file, prima=None, *, paragrafo=None, dal=1, da_paragrafo=None, numerato=False):
    with zipfile.ZipFile(file) as z:
        def xml(nome):
            s = z.read(nome).decode("utf-8-sig", "replace")
            if "<!ENTITY" in s:
                raise ValueError("entità XML")
            return ET.fromstring(s)

        opf = xml("META-INF/container.xml").find(".//{*}rootfile").get("full-path")
        pacchetto = xml(opf)
        lingua = (pacchetto.findtext(".//{*}language") or "").strip()
        titolo = (pacchetto.findtext(".//{*}title") or "").strip()
        manifest = {v.get("id"): v.get("href") for v in pacchetto.findall(".//{*}item")
                    if v.get("media-type") in ("application/xhtml+xml", "text/html")}
        capitoli = []
        spine = pacchetto.findall(".//{*}itemref")
        if (prima is not None or numerato) and (not 1 <= (prima if prima is not None else 1) <= len(spine) or any(v.get("idref") not in manifest or (not numerato and v.get("linear") == "no") for v in spine)):
            raise ValueError("Spina EPUB ambigua")
        end = len(spine) if prima is None else prima-1+int(paragrafo is not None)
        for number, v in enumerate(spine[dal-1:end], dal):
            href = manifest.get(v.get("idref"))
            if not href or v.get("linear") == "no":
                continue
            nome = posixpath.normpath(posixpath.join(posixpath.dirname(opf), unquote(href.split("#")[0])))
            if z.getinfo(nome).file_size > 4194304:
                raise ValueError("Sezione troppo grande")
            p = Testo()
            raw = z.read(nome).decode("utf-8-sig", "replace")
            start = da_paragrafo if number == dal else None
            stop = paragrafo if number == prima else None
            p.feed(porzione(raw, start, stop) if start or stop else raw)
            testo = pulisci("".join(p.parti))
            if testo:
                capitoli.append(dict(titolo=p.titolo, testo=testo))
                if numerato:
                    capitoli[-1]["sezione"] = number
    return dict(titolo=titolo, lingua=lingua, capitoli=capitoli)


def leggi_pdf(file, prima=None, *, dal=1):
    if prima is not None and prima <= 1:
        raise ValueError("Prima pagina")
    if not shutil.which("pdftotext"):
        raise SystemExit("Per i PDF serve pdftotext (Poppler). Gli EPUB funzionano senza.")
    r = subprocess.run(["pdftotext", *(["-f", str(dal)] if dal > 1 else []), *(["-l", str(prima - 1)] if prima else []), "-enc", "UTF-8", str(file), "-"], check=True,
                       stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=300)
    pagine = r.stdout.decode("utf8", "ignore").split("\f")
    capitoli = [dict(titolo=f"p. {i + 1}", testo=pulisci(t)) for i, t in enumerate(pagine) if t.strip()]
    return dict(titolo=file.stem, lingua="", capitoli=capitoli)


def leggi_libro(file):
    file = Path(file)
    s = file.suffix.lower()
    if s == ".epub":
        return leggi_epub(file)
    if s == ".pdf":
        return leggi_pdf(file)
    if s == ".txt":
        return dict(titolo=file.stem, lingua="", capitoli=[dict(titolo=None, testo=pulisci(file.read_text("utf8", "replace")))])
    raise SystemExit("Formati supportati: EPUB, PDF con testo, TXT.")


PAROLE_IT = set("il lo la gli le di che non per una sono è della nel con anche come più questo quella perché".split())
PAROLE_EN = set("the and of to was he she that it his her with had they not you for but is at".split())


def lingua_del_libro(libro):
    dichiarata = libro["lingua"].lower()[:2]
    if dichiarata in LINGUE:
        return dichiarata
    parole = re.findall(r"[a-zà-ù']+", " ".join(c["testo"] for c in libro["capitoli"])[:200000].lower())
    it = sum(p in PAROLE_IT for p in parole)
    en = sum(p in PAROLE_EN for p in parole)
    return "it" if it > en else "en"


def frazione(valore):
    """'80.81%', '80,81', '0.8081' o il file metadata.*.lua di KOReader."""
    p = Path(str(valore))
    if p.suffix == ".lua" and p.is_file():
        m = re.search(r'\["percent_finished"\]\s*=\s*([0-9.eE+-]+)', p.read_text("utf8", "replace"))
        if not m:
            raise SystemExit(f"In {p} non c'è percent_finished: apri il libro in KOReader e chiudilo.")
        return float(m.group(1))
    s = str(valore).strip().replace(",", ".")
    perc = s.endswith("%")
    n = float(s.rstrip("%"))
    if perc or n > 1:
        n /= 100
    if not 0 < n <= 1:
        raise SystemExit("La posizione va da 0 a 100%.")
    return n


def posizione_dal_kindle(kindle, libro):
    for lua in Path(kindle).glob(f"**/{glob_sicuro(Path(libro).stem)}.sdr/metadata.*.lua"):
        return lua
    return None


def glob_sicuro(s):
    return re.sub(r"([\[\]*?])", r"[\1]", s)


def fino_a(capitoli, f):
    """Solo il testo prima della posizione: la pagina aperta e il resto non partono mai."""
    totale = sum(len(c["testo"]) for c in capitoli)
    resta = int(totale * f)
    letti = []
    for i, c in enumerate(capitoli):
        if resta <= 0:
            break
        testo = c["testo"][:resta]
        resta -= len(c["testo"])
        if len(testo) < len(c["testo"]):
            taglio = testo.rfind("\n")
            testo = testo[:taglio] if taglio > len(testo) // 2 else testo
        letti.append(dict(numero=i + 1, titolo=c["titolo"] or f"Section {i + 1}", testo=testo))
    return letti


def blocchi(letti, misura=BLOCCO):
    """[(testo, numeri delle sezioni dentro)]: le ultime sezioni fanno «dove eravamo rimasti»."""
    out, corrente, n, sezioni = [], [], 0, set()
    for c in letti:
        pezzi, testo = [], c["testo"]
        while len(testo) > misura:
            taglio = testo.rfind("\n", 0, misura)
            taglio = taglio if taglio > misura // 2 else misura
            pezzi.append(testo[:taglio])
            testo = testo[taglio:].lstrip("\n")
        pezzi.append(testo)
        for pezzo in pezzi:
            parte = f"## {c['titolo']}\n{pezzo}"
            if corrente and n + len(parte) > misura:
                out.append(("\n\n".join(corrente), sezioni))
                corrente, n, sezioni = [], 0, set()
            corrente.append(parte)
            sezioni.add(c["numero"])
            n += len(parte)
    if corrente:
        out.append(("\n\n".join(corrente), sezioni))
    return out


SCHEMA_EVENTI = {
    "type": "object",
    "properties": {"events": {"type": "array", "items": {"type": "object", "properties": {
        "chapter": {"type": "string"}, "event": {"type": "string"},
        "importance": {"type": "integer", "minimum": 1, "maximum": 3}},
        "required": ["chapter", "event", "importance"]}}},
    "required": ["events"],
}
SCHEMA_RIASSUNTO = {
    "type": "object",
    "properties": {"key_events": {"type": "array", "items": {"type": "string"}},
                   "where_you_left_off": {"type": "string"}},
    "required": ["key_events", "where_you_left_off"],
}
SCHEMA_CONTROLLO = {
    "type": "object",
    "properties": {"missing": {"type": "array", "items": {"type": "integer"}}},
    "required": ["missing"],
}

REGOLE = ("Use ONLY the text you are given. Do not add anything you may know about this story, "
          "its author or its sequels, even if you recognise it: the reader has not read further, "
          "and anything beyond the given text is a spoiler. Write in {lingua}.")


def prompt_eventi(lingua):
    return (REGOLE.format(lingua=lingua) + "\nList the story events in this excerpt, in order. "
            "Importance 3: turning points (meetings between key characters, revelations, betrayals, "
            "decisions with consequences, deaths, battles won or lost). Importance 2: events that move "
            "the plot. Importance 1: minor details. Name who does what. At most 12 events.")


def prompt_riassunto(lingua, parole):
    return (REGOLE.format(lingua=lingua) + f"\nFrom the event list, write the key events of the story so far "
            f"as 8 to 15 short bullet points in chronological order, about {parole} words in total, "
            "without repeating chapter numbers. Then write 'where you left off': 2 to 4 sentences on "
            "the most recent events (the ones marked RECENT), so the reader can resume. Every event "
            "marked MUST must appear.")


def prompt_condensa(lingua, quanti):
    return (REGOLE.format(lingua=lingua) + f"\nMerge this list of story events into at most {quanti} events, "
            "in the same order. Keep every turning point (importance 3) and who was involved; merge or drop "
            "minor events. Keep the chapter of each event.")


def prompt_controllo():
    return ("You check a recap. For each numbered required event, decide whether the recap mentions it "
            "(same characters and same outcome; wording may differ). Return the numbers of the "
            "required events that are missing.")


class Ollama:
    def __init__(self, indirizzo, modello, contesto=CONTESTO, misure=None):
        u = urlparse(indirizzo)
        if u.hostname not in ("localhost", "127.0.0.1", "::1"):
            raise SystemExit("Ollama va usato sul PC: il testo del libro non esce da qui.")
        self.indirizzo, self.modello, self.contesto = indirizzo.rstrip("/"), modello, contesto
        self.misure = misure if misure is not None else dict(chiamate=0, token_out=0, ns_out=0, token_in=0, ns_in=0)
        self.pensa = True

    def _post(self, via, dati, tempo=1800):
        req = urllib.request.Request(self.indirizzo + via, json.dumps(dati).encode(),
                                     {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=tempo) as r:
            return json.loads(r.read())

    def _get(self, via):
        with urllib.request.urlopen(self.indirizzo + via, timeout=10) as r:
            return json.loads(r.read())

    def presente(self):
        try:
            nomi = {m["name"] for m in self._get("/api/tags").get("models", [])}
        except (urllib.error.URLError, OSError):
            raise SystemExit("Ollama non risponde su " + self.indirizzo + ": avvialo (icona nella barra) e riprova.")
        return self.modello in nomi or self.modello + ":latest" in nomi

    def scarica(self):
        print(f"Scarico {self.modello}…", flush=True)
        self._post("/api/pull", dict(model=self.modello, stream=False), tempo=7200)

    def chiedi(self, sistema, utente, schema):
        dati = dict(model=self.modello, stream=False, format=schema,
                    messages=[dict(role="system", content=sistema), dict(role="user", content=utente)],
                    options=dict(num_ctx=self.contesto, temperature=0.2))
        if self.modello == "qwen3.5:4b":
            dati["keep_alive"] = "15s"
            dati["options"]["num_predict"] = 1800
            if schema is SCHEMA_EVENTI:
                dati["messages"][0]["content"] += " Return at most 5 pivotal events, each under 30 words."
        if self.pensa:
            dati["think"] = False
        try:
            if getattr(self,"lettura_kindle",False):
                dati["options"].update(num_gpu=0, num_predict=450, num_thread=4)
                dati["keep_alive"] = 0
                r = self._post("/api/chat", dati, tempo=95)
            else:
                r = self._post("/api/chat", dati)
        except urllib.error.HTTPError as e:
            with e:
                corpo_errore = e.read().decode("utf8", "replace").lower()
            if self.pensa and e.code == 400 and "think" in corpo_errore:
                self.pensa = False
                return self.chiedi(sistema, utente, schema)
            raise
        m = self.misure
        m["chiamate"] += 1
        m["token_out"] += r.get("eval_count", 0)
        m["ns_out"] += r.get("eval_duration", 0)
        m["token_in"] += r.get("prompt_eval_count", 0)
        m["ns_in"] += r.get("prompt_eval_duration", 0)
        testo = re.sub(r"<think>.*?</think>", "", r["message"]["content"], flags=re.S).strip()
        return json.loads(testo)

    def vram(self):
        try:
            for m in self._get("/api/ps").get("models", []):
                if m.get("name") in (self.modello, self.modello + ":latest"):
                    return m.get("size_vram", 0)
        except (urllib.error.URLError, OSError, ValueError):
            pass
        return 0

    def libera(self):
        """keep_alive 0: la VRAM torna ai giochi appena finito, anche dopo un errore."""
        try:
            self._post("/api/generate", dict(model=self.modello, keep_alive=0), tempo=60)
        except (urllib.error.URLError, OSError):
            pass


def nvidia(campi):
    if not shutil.which("nvidia-smi"):
        return None
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=" + campi, "--format=csv,noheader,nounits"],
                           stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=10, check=True)
        return [float(x) for x in r.stdout.decode().splitlines()[0].split(",")]
    except (subprocess.SubprocessError, ValueError, IndexError):
        return None


class Sonda(threading.Thread):
    """Picco di VRAM e consumo della scheda, un campione al secondo."""

    def __init__(self):
        super().__init__(daemon=True)
        self.fermo, self.vram, self.watt = threading.Event(), 0.0, []

    def run(self):
        while not self.fermo.wait(1):
            v = nvidia("memory.used,power.draw")
            if v:
                self.vram = max(self.vram, v[0])
                self.watt.append(v[1])


def gpu_libera(forza):
    v = nvidia("utilization.gpu")
    if v and v[0] > GPU_OCCUPATA and not forza:
        raise SystemExit(f"La GPU è al {v[0]:.0f}%: forse stai giocando. Riprova dopo, o aggiungi --forza.")


def cache_di(cartella, *parti):
    h = hashlib.sha256(json.dumps(parti, ensure_ascii=False).encode()).hexdigest()[:24]
    return Path(cartella) / f"{h}.json"


def eventi_dei_blocchi(ai, pezzi, lingua, cache, avanza=print):
    tutti = []
    for i, pezzo in enumerate(pezzi):
        file = cache_di(cache, VERSIONE, ai.modello, lingua, pezzo)
        if file.exists():
            eventi = json.loads(file.read_text("utf8"))
        else:
            avanza(f"  blocco {i + 1}/{len(pezzi)}")
            eventi = ai.chiedi(prompt_eventi(LINGUE[lingua]), pezzo, SCHEMA_EVENTI).get("events", [])
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(json.dumps(eventi, ensure_ascii=False), "utf8")
        for e in eventi:
            if isinstance(e, dict) and str(e.get("event", "")).strip():
                tutti.append(dict(blocco=i, capitolo=str(e.get("chapter", "")), evento=str(e["event"]).strip(),
                                  peso=max(1, min(3, int(e.get("importance") or 1)))))
    return tutti


def riga(e):
    segni = (" [MUST]" if e["peso"] == 3 else "") + (" [RECENT]" if e.get("recente") else "")
    return f"- ({e['capitolo']}) {e['evento']}{segni}"


def condensa(ai, eventi, lingua, budget, avanza=print):
    """Gli eventi di un libro intero non stanno nel contesto: prima via i minori, poi si fondono a gruppi."""
    eventi = [e for e in eventi if e["peso"] >= 2 or e.get("recente")]
    if len("\n".join(map(riga, eventi))) > budget:
        eventi = [e for e in eventi if e["peso"] == 3 or e.get("recente")]
    giro = 0
    while len("\n".join(map(riga, eventi))) > budget and giro < 4:
        giro += 1
        vecchi = [e for e in eventi if not e.get("recente")]
        recenti = [e for e in eventi if e.get("recente")]
        if len(vecchi) < 2:
            break
        gruppi, g, n = [], [], 0
        for e in vecchi:
            if g and n + len(riga(e)) > budget // 2:
                gruppi.append(g)
                g, n = [], 0
            g.append(e)
            n += len(riga(e)) + 1
        gruppi.append(g)
        avanza(f"  condenso {len(vecchi)} eventi in {len(gruppi)} gruppi")
        fusi = []
        for g in gruppi:
            quanti = max(3, len(g) // 2)
            r = ai.chiedi(prompt_condensa(LINGUE[lingua], quanti), "\n".join(map(riga, g)), SCHEMA_EVENTI)
            for e in r.get("events", [])[:quanti]:
                if isinstance(e, dict) and str(e.get("event", "")).strip():
                    fusi.append(dict(capitolo=str(e.get("chapter", "")), evento=str(e["event"]).strip(),
                                     peso=max(1, min(3, int(e.get("importance") or 1)))))
        eventi = fusi + recenti
    return eventi



def narrativo(ai, eventi, lingua, cache, parole):
    """Sintesi progressiva per scene, con revisione sul materiale di partenza."""
    Path(cache).mkdir(parents=True, exist_ok=True)
    base = REGOLE.format(lingua=LINGUE[lingua])
    if not eventi:
        raise ValueError("Eventi assenti")
    # Riserva la parte finale alle scene appena lette.
    sezioni = sorted(set(e["blocco"] for e in eventi))
    fine = sezioni[-min(4, max(1,len(sezioni)//5))]
    n = min(1 if parole <= 80 else 3, len(sezioni))
    parti = [[] for _ in range(n)]
    for e in eventi:
        if e["peso"] < 2 and not e.get("recente"):
            continue
        i = n-1 if n==1 or e["blocco"] >= fine else min(n-2, e["blocco"]*(n-1)//max(1,fine))
        parti[i].append(e)
    paragrafi = []
    for i, parte in enumerate(parti):
        if not parte:
            continue
        fonte = chr(10).join(e["evento"] for e in parte if e["peso"]==3 or (i==n-1 and e.get("recente")))
        if not fonte:
            fonte = chr(10).join(e["evento"] for e in parte)
        fonte = fonte[-11000:]
        regole = (f"Write one connected paragraph of {parole//n} words in past tense. "
                  "Focus only on the main characters, their goals, and what changed because of their choices. "
                  "Use names instead of ambiguous pronouns. No list, no heading, no speculation. "
                  "Use only these events. Focus on the most consequential change at the end of the passage. Preserve decisive meetings and rulings. "
                  "Stop at the last concrete consequence in the evidence.")
        materiale = "Evidence: " + fonte
        campi = ["situation", "decision", "consequence"]
        forma = {"type":"object", "properties":{k:{"type":"string"} for k in campi}, "required":campi}
        file = cache_di(cache, "causa2", ai.modello, base, regole, materiale)
        if file.exists():
            testo = json.loads(file.read_text("utf8"))
        else:
            risposta = ai.chiedi(base + " " + regole + " Exactly ONE short sentence per field. "
                                 "Identify the main conflict, the decisive choice and its impact.", materiale, forma)
            frasi = []
            for campo in campi:
                frase = re.split(r"(?<=[.!?]) +", risposta[campo].strip())[0]
                frasi.append(frase)
            testo = " ".join(frasi)
            file.write_text(json.dumps(testo), "utf8")
        paragrafi.append(testo)
    testo = (chr(10)*2).join(paragrafi)
    return dict(punti=[testo], dove="", lingua=lingua, mancanti=[], eventi=len(eventi),
                pilastri=sum(e["peso"] == 3 for e in eventi))


def riassumi(ai, libro, f, lingua=None, cache="cache", parole=250, avanza=print):
    lingua = lingua or lingua_del_libro(libro)
    letti = fino_a(libro["capitoli"], f)
    if not letti:
        raise SystemExit("Prima di questa posizione non c'è testo da riassumere.")
    pezzi = blocchi(letti)
    avanza(f"{len(letti)} sezioni lette, {len(pezzi)} blocchi, lingua {LINGUE[lingua]}")
    eventi = eventi_dei_blocchi(ai, [t for t, _ in pezzi], lingua, cache, avanza)
    ultime = {c["numero"] for c in letti[-2:]}
    for e in eventi:
        e["recente"] = bool(pezzi[e["blocco"]][1] & ultime)
    if ai.modello == "qwen3.5:4b":
        r = narrativo(ai, eventi, lingua, cache, parole)
        return dict(r, posizione=f, sezioni=len(letti), blocchi=len(pezzi))
    # ~3,5 caratteri a token; istruzioni e risposta ne tengono 1.500.
    budget = int((ai.contesto - 2000) * (2.5 if ai.modello == "qwen3.5:4b" else 3.5))
    eventi = condensa(ai, eventi, lingua, budget, avanza)
    elenco = "\n".join(map(riga, eventi))
    pilastri = [e["evento"] for e in eventi if e["peso"] == 3]
    mancanti = []
    for giro in range(TENTATIVI + 1):
        richiesta = elenco
        if mancanti:
            richiesta += "\n\nThe previous recap left these out. Include them:\n" + "\n".join(f"- {m}" for m in mancanti)
        avanza("  sintesi" if not giro else f"  sintesi, giro {giro + 1}: mancavano {len(mancanti)} eventi")
        r = ai.chiedi(prompt_riassunto(LINGUE[lingua], parole), richiesta, SCHEMA_RIASSUNTO)
        punti = [str(p).strip() for p in r.get("key_events", []) if str(p).strip()]
        dove = str(r.get("where_you_left_off", "")).strip()
        if not pilastri:
            break
        numerati = "\n".join(f"{i + 1}. {p}" for i, p in enumerate(pilastri))
        recap = "\n".join(punti) + "\n" + dove
        c = ai.chiedi(prompt_controllo(), f"RECAP:\n{recap}\n\nREQUIRED EVENTS:\n{numerati}", SCHEMA_CONTROLLO)
        mancanti = [pilastri[n - 1] for n in c.get("missing", []) if isinstance(n, int) and 0 < n <= len(pilastri)]
        if not mancanti:
            break
    return dict(lingua=lingua, posizione=f, punti=punti, dove=dove, mancanti=mancanti,
                eventi=len(eventi), pilastri=len(pilastri), sezioni=len(letti), blocchi=len(pezzi))


def percentuale(f, lingua):
    s = f"{f * 100:.2f}".rstrip("0").rstrip(".") + "%"
    return s.replace(".", ",") if lingua == "it" else s


def corpo(r):
    t = TESTI[r["lingua"]]
    if not r["dove"]:
        return "".join(f"<p>{escape(par)}</p>" for punto in r["punti"] for par in punto.splitlines() if par.strip())
    punti = "".join(f"<li>{escape(p)}</li>" for p in r["punti"])
    return (f"<h1>{t['titolo']}</h1><p class='fino'>{t['fino'].format(p=percentuale(r['posizione'], r['lingua']))}</p>"
            f"<ol>{punti}</ol><h2>{t['dove']}</h2><p>{escape(r['dove'])}</p><p class='nota'>{t['nota']}</p>")


def scrivi_html(file, r, titolo):
    stile = ("body{margin:0;background:#0f0d1a;color:#efe6d2;font:18px/1.6 Georgia,serif}"
             "main{max-width:42em;margin:auto;padding:2em 1.2em}h1,h2{color:#e8c372;font-weight:normal}"
             "li{margin:.5em 0}.fino,.nota{color:#a89f8c;font-size:.9em}")
    file.write_text(f"<!doctype html><html lang='{r['lingua']}'><meta charset='utf-8'>"
                    f"<meta name='viewport' content='width=device-width,initial-scale=1'><title>{escape(titolo)}</title>"
                    f"<style>{stile}</style><main><p class='fino'>{escape(titolo)}</p>{corpo(r)}</main></html>", "utf8")


def scrivi_epub(file, r, titolo):
    t = TESTI[r["lingua"]]
    ident = "urn:bc:" + hashlib.sha256((titolo + str(r["posizione"])).encode()).hexdigest()[:16]
    testo = corpo(r).replace("<h2>", "<h2 id='dove'>", 1)
    xhtml = (f"<?xml version='1.0' encoding='utf-8'?><html xmlns='http://www.w3.org/1999/xhtml' xml:lang='{r['lingua']}'>"
             f"<head><title>{escape(titolo)}</title></head><body>{testo}</body></html>")
    nav = (f"<?xml version='1.0' encoding='utf-8'?><html xmlns='http://www.w3.org/1999/xhtml' xmlns:epub='http://www.idpf.org/2007/ops'>"
           f"<head><title>{escape(titolo)}</title></head><body><nav epub:type='toc'><ol>"
           f"<li><a href='recap.xhtml'>{t['titolo']}</a></li><li><a href='recap.xhtml#dove'>{t['dove']}</a></li></ol></nav></body></html>")
    opf = (f"<?xml version='1.0' encoding='utf-8'?><package xmlns='http://www.idpf.org/2007/opf' version='3.0' unique-identifier='id'>"
           f"<metadata xmlns:dc='http://purl.org/dc/elements/1.1/'><dc:identifier id='id'>{ident}</dc:identifier>"
           f"<dc:title>{escape(titolo)}</dc:title><dc:language>{r['lingua']}</dc:language>"
           f"<meta property='dcterms:modified'>{time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}</meta></metadata>"
           "<manifest><item id='nav' href='nav.xhtml' media-type='application/xhtml+xml' properties='nav'/>"
           "<item id='r' href='recap.xhtml' media-type='application/xhtml+xml'/></manifest>"
           "<spine><itemref idref='r'/></spine></package>")
    tmp = file.with_suffix(".part")
    with zipfile.ZipFile(tmp, "w") as z:
        z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        z.writestr("META-INF/container.xml", "<?xml version='1.0'?><container version='1.0' "
                   "xmlns='urn:oasis:names:tc:opendocument:xmlns:container'><rootfiles>"
                   "<rootfile full-path='OEBPS/content.opf' media-type='application/oebps-package+xml'/>"
                   "</rootfiles></container>", compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/content.opf", opf, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/nav.xhtml", nav, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/recap.xhtml", xhtml, compress_type=zipfile.ZIP_DEFLATED)
    tmp.replace(file)


def nome_file(s):
    return re.sub(r"[^\w-]+", "-", s, flags=re.U).strip("-")[:60] or "libro"


def controlla_parole(r, parole):
    testo = " ".join(r["punti"] + [r["dove"]]).lower()
    return {p: p.lower() in testo for p in parole}


def prepara(args):
    libro = leggi_libro(args.libro)
    pos = args.posizione
    if pos is None and args.kindle:
        pos = posizione_dal_kindle(args.kindle, args.libro)
        if pos is None:
            raise SystemExit("Sul Kindle non trovo la posizione di questo libro: indicala con --posizione.")
    if pos is None:
        raise SystemExit("Indica fin dove sei arrivato: --posizione 80.81%")
    f = frazione(pos)
    uscita = Path(args.uscita)
    uscita.mkdir(parents=True, exist_ok=True)
    return libro, f, uscita, libro["titolo"] or Path(args.libro).stem


def uno(args):
    libro, f, uscita, titolo = prepara(args)
    gpu_libera(args.forza)
    ai = Ollama(args.ollama, args.modello, args.contesto)
    if not ai.presente():
        raise SystemExit(f"Manca il modello: ollama pull {args.modello}")
    inizio = time.time()
    try:
        r = riassumi(ai, libro, f, args.lingua, uscita / "cache", args.parole)
    finally:
        ai.libera()
    base = uscita / f"{nome_file(titolo)}-{percentuale(f, 'en').rstrip('%').replace('.', '-')}"
    scrivi_html(base.with_suffix(".html"), r, titolo)
    scrivi_epub(base.with_suffix(".epub"), r, titolo)
    print(f"\nPronto in {time.time() - inizio:.0f} s: {base.with_suffix('.html')}")
    if r["mancanti"]:
        print(f"Attenzione: {len(r['mancanti'])} eventi chiave non sono entrati nel riassunto.")
    for p, ok in controlla_parole(r, args.controlla).items():
        print(f"  «{p}»: {'presente' if ok else 'ASSENTE'}")
    if args.kindle:
        dest = Path(args.kindle) / "documents" / "Riepiloghi"
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copy2(base.with_suffix(".epub"), dest)
        print("Copiato sul Kindle:", dest / base.with_suffix(".epub").name)
    print("GPU liberata.")


def confronto(args):
    libro, f, uscita, titolo = prepara(args)
    gpu_libera(args.forza)
    righe = []
    for modello in args.modelli.split(","):
        modello = modello.strip()
        ai = Ollama(args.ollama, modello, args.contesto)
        if not ai.presente():
            if not args.scarica:
                print(f"\n{modello}: non scaricato, salto (aggiungi --scarica per scaricarlo).")
                continue
            ai.scarica()
        print(f"\n== {modello} ==", flush=True)
        sonda = Sonda()
        sonda.start()
        inizio = time.time()
        vram = 0
        try:
            r = riassumi(ai, libro, f, args.lingua, uscita / "cache" / nome_file(modello), args.parole)
            vram = ai.vram()
        except Exception as e:
            r = dict(errore=f"{type(e).__name__}: {e}")
        finally:
            durata = time.time() - inizio
            ai.libera()
            sonda.fermo.set()
            sonda.join()
        m = ai.misure
        riga = dict(modello=modello, secondi=round(durata), chiamate=m["chiamate"],
                    token_s=round(m["token_out"] / (m["ns_out"] / 1e9), 1) if m["ns_out"] else None,
                    lettura_token_s=round(m["token_in"] / (m["ns_in"] / 1e9)) if m["ns_in"] else None,
                    vram_modello_gb=round(vram / 1e9, 2) if vram else None,
                    vram_picco_mb=round(sonda.vram) or None,
                    watt_medi=round(sum(sonda.watt) / len(sonda.watt)) if sonda.watt else None,
                    wh=round(sum(sonda.watt) / 3600, 1) if sonda.watt else None)
        if "errore" in r:
            riga["errore"] = r["errore"]
        else:
            riga.update(parole=len(" ".join(r["punti"] + [r["dove"]]).split()), mancanti=len(r["mancanti"]),
                        pilastri=r["pilastri"], controlli=controlla_parole(r, args.controlla), riassunto=r)
            scrivi_html(uscita / f"{nome_file(titolo)}-{nome_file(modello)}.html", r, f"{titolo} · {modello}")
        righe.append(riga)
        print(json.dumps({k: v for k, v in riga.items() if k != "riassunto"}, ensure_ascii=False))
    if not righe:
        raise SystemExit("Nessun modello disponibile da confrontare.")
    (uscita / "confronto.json").write_text(json.dumps(righe, ensure_ascii=False, indent=1), "utf8")
    scrivi_confronto(uscita / "confronto.html", righe, titolo, f)
    print("\nConfronto:", uscita / "confronto.html")
    print("GPU liberata.")


def scrivi_confronto(file, righe, titolo, f):
    def cella(v, suff=""):
        return "—" if v is None else f"{v}{suff}"
    colonne = ("Modello", "Tempo", "Token/s", "VRAM modello", "Picco VRAM scheda", "Consumo medio",
               "Energia", "Parole", "Eventi chiave persi", "Controlli")
    corpo_tab = ""
    for r in righe:
        ctrl = " ".join(f"{'✅' if ok else '❌'} {escape(p)}" for p, ok in r.get("controlli", {}).items())
        valori = (escape(r["modello"]), f"{r['secondi'] // 60} min {r['secondi'] % 60} s", cella(r["token_s"]),
                  cella(r["vram_modello_gb"], " GB"), cella(r["vram_picco_mb"], " MB"), cella(r["watt_medi"], " W"),
                  cella(r["wh"], " Wh"), cella(r.get("parole")),
                  f"{r['mancanti']} su {r['pilastri']}" if "mancanti" in r else escape(r.get("errore", "")), ctrl or "—")
        corpo_tab += "<tr>" + "".join(f"<td>{v}</td>" for v in valori) + "</tr>"
    riassunti = "".join(f"<section><h2>{escape(r['modello'])}</h2>{corpo(r['riassunto'])}</section>"
                        for r in righe if "riassunto" in r)
    stile = ("body{margin:0;background:#0f0d1a;color:#efe6d2;font:16px/1.5 Georgia,serif}main{max-width:70em;margin:auto;padding:1.5em}"
             "h1,h2{color:#e8c372;font-weight:normal}table{border-collapse:collapse;width:100%;margin:1em 0}"
             "td,th{border-bottom:1px solid #3a3350;padding:.4em .6em;text-align:left;vertical-align:top}"
             "section{border-top:1px solid #3a3350;margin-top:2em}.fino,.nota{color:#a89f8c;font-size:.9em}")
    file.write_text(f"<!doctype html><html lang='it'><meta charset='utf-8'><title>Confronto modelli</title><style>{stile}</style>"
                    f"<main><h1>Confronto modelli · {escape(titolo)}</h1><p class='fino'>Fino al {percentuale(f, 'it')}. "
                    "La precisione del racconto la giudichi tu leggendo i riassunti qui sotto: eventi inventati, "
                    "anticipazioni, personaggi confusi.</p>"
                    f"<table><tr>{''.join(f'<th>{c}</th>' for c in colonne)}</tr>{corpo_tab}</table>{riassunti}</main></html>", "utf8")


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    a = argparse.ArgumentParser(description="Riassunti senza anticipazioni con Ollama, tutto sul PC.")
    sotto = a.add_subparsers(dest="comando", required=True)
    for nome in ("riassunto", "confronto"):
        p = sotto.add_parser(nome)
        p.add_argument("libro")
        p.add_argument("--posizione", help="80.81%%, 0.8081 o il file metadata.epub.lua di KOReader")
        p.add_argument("--kindle", help="lettera del Kindle collegato via USB, es. E:\\")
        p.add_argument("--lingua", choices=sorted(LINGUE), help="di solito la decide il libro")
        p.add_argument("--uscita", default=str(Path(os.environ.get("LOCALAPPDATA", Path.home())) / "BookCompanion" / "riassunti"))
        p.add_argument("--ollama", default="http://127.0.0.1:11434")
        p.add_argument("--contesto", type=int, default=CONTESTO)
        p.add_argument("--parole", type=int, default=250)
        p.add_argument("--controlla", action="append", default=[], help="parola che deve esserci, es. Emperor")
        p.add_argument("--forza", action="store_true", help="parti anche se la GPU è occupata")
        if nome == "riassunto":
            p.add_argument("--modello", default=MODELLO)
        else:
            p.add_argument("--modelli", default=",".join(CONFRONTO))
            p.add_argument("--scarica", action="store_true", help="scarica i modelli che mancano")
    args = a.parse_args(argv)
    (uno if args.comando == "riassunto" else confronto)(args)


if __name__ == "__main__":
    main()
