"""Coda locale Book Companion. Nessuna porta in ascolto e nessun servizio esterno."""
import ctypes
from ctypes import wintypes
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import socket
import sys
import threading
import time
from urllib.parse import unquote

import riassunti_ia as ia

MODELLO = "qwen3.5:4b"
DOC = re.compile("[0-9a-f]{32}")
CASA = Path(os.environ.get("LOCALAPPDATA", ".")) / "BookCompanion" / "locale"


class Pausa(Exception):
    pass


def pausa_ia():
    return (CASA / "pausa").exists() or (CASA / "pausa-ia").exists()


def inattivo():
    class Ultimo(ctypes.Structure):
        _fields_ = [("size", wintypes.UINT), ("tick", wintypes.DWORD)]
    info = Ultimo()
    info.size = ctypes.sizeof(info)
    u = ctypes.windll.user32
    if not u.GetLastInputInfo(ctypes.byref(info)):
        return False
    if (ctypes.windll.kernel32.GetTickCount() - info.tick) % 2**32 < 600000:
        return False
    # SHQueryUserNotificationState rileva anche giochi in Direct3D e presentazioni.
    state = ctypes.c_int()
    if ctypes.windll.shell32.SHQueryUserNotificationState(ctypes.byref(state)) or state.value in (2, 3, 4):
        return False
    return True


def consenti(avvio=False):
    if pausa_ia() or not inattivo():
        raise Pausa()
    if avvio:
        carico = ia.nvidia("utilization.gpu,memory.free")
        if not carico or carico[0] >= 40 or carico[1] < 3800:
            raise Pausa()


class Locale(ia.Ollama):
    def __init__(self, guardia=consenti):
        super().__init__("http://127.0.0.1:11434", MODELLO)
        self.guardia = guardia
        self.attivo = False

    def _post(self, via, dati, tempo=1800):
        genera = via == "/api/chat"
        if genera:
            self.guardia(not self.attivo)
            if not self.attivo and self._get("/api/ps").get("models"):
                raise Pausa()
            self.attivo = True
        c = http.client.HTTPConnection("127.0.0.1", 11434, timeout=min(180, tempo))
        fine = threading.Event()
        interrotto = threading.Event()

        def controlla():
            while not fine.wait(1):
                try:
                    self.guardia()
                except Exception:
                    interrotto.set()
                    if c.sock:
                        try:
                            c.sock.shutdown(socket.SHUT_RDWR)
                        except OSError:
                            pass
                    break
        try:
            c.request("POST" if dati else "GET", via, json.dumps(dati) if dati else None,
                      {"Content-Type": "application/json"})
            if genera:
                threading.Thread(target=controlla, daemon=True).start()
            r = c.getresponse()
            if r.status != 200:
                raise OSError(r.status)
            risposta = json.loads(r.read())
            if genera and (risposta.get("done_reason") == "length" or
                           risposta.get("prompt_eval_count", 0) >= self.contesto - 1):
                raise ValueError("Contesto esaurito")
            return risposta
        finally:
            fine.set()
            c.close()
            if interrotto.is_set():
                raise Pausa()

    def _get(self, via):
        return self._post(via, None, 10)

    def libera(self):
        if self.attivo:
            super().libera()
            self.attivo = False


def leggi(p):
    return json.loads(p.read_bytes())


def salva(p, valore):
    tmp = p.with_suffix(".part")
    tmp.write_text(json.dumps(valore, ensure_ascii=False), "utf8")
    tmp.replace(p)


def sorgente(root, v):
    pref = "/libri/book-companion/"
    nome = unquote(v["percorso"])
    if not nome.startswith(pref):
        raise ValueError("Percorso")
    p = (root / nome[len(pref):]).resolve()
    folders = ("Manga", "Fumetti", "_Kindle/fumetti") if p.suffix.lower() == ".cbz" else ("Libri",)
    if not any(p.is_relative_to(root.resolve() / folder) for folder in folders) or p.suffix.lower() not in (".pdf", ".epub", ".cbz"):
        raise ValueError("Libro")
    if p.stat().st_size != v["peso"]:
        raise ValueError("Edizione")
    h = hashlib.md5(usedforsecurity=False)
    with p.open("rb") as f:
        for i in [0] + [1024 * 4**n for n in range(11)]:
            if i >= v["peso"]:
                break
            f.seek(i)
            h.update(f.read(1024))
    if h.hexdigest() != v["documento"]:
        raise ValueError("Impronta")
    return p


def precedenti(libri, v):
    return sorted((b for b in libri if v.get("saga") and b.get("saga") == v["saga"]
                   and b.get("serie") == v.get("serie") and b["id"] != v["id"]
                   and b.get("stato") == "read" and 0 < (b.get("ordine") or 0) < (v.get("ordine") or 0)
                   and DOC.fullmatch(b.get("documento") or "")), key=lambda b: b["ordine"])


def sintetizza(ai, root, v, limite, cache):
    p = sorgente(root, v)
    key = ia.cache_di(cache, "bc7", MODELLO, v["documento"], v["peso"], p.stat().st_mtime_ns, limite)
    if key.exists():
        return leggi(key)
    libro = (ia.leggi_epub if p.suffix.lower() == ".epub" else ia.leggi_pdf)(p, limite)
    if not libro["capitoli"]:
        raise ValueError("Nessuna sezione completa")
    r = ia.riassumi(ai, libro, 1, cache=cache, parole=165 if limite else 60, avanza=lambda _: None)
    if not r["punti"]:
        raise ValueError("Sintesi vuota")
    ripresa = r["dove"] or r["punti"][-1].strip().split("\n\n")[-1]
    risultato = dict(punti=r["punti"], dove=ripresa, lingua=r["lingua"],
                      incompleto=bool(r["mancanti"]))
    salva(key, risultato)
    return risultato


def sintetizza_saga(ai, dati, cache):
    testi = [" ".join(v["punti"]) for v in dati["volumi"]] + [" ".join(dati["punti"])]
    regole = ia.REGOLE.format(lingua=ia.LINGUE[dati["lingua"]]) + (
        " Write a single coherent recap in 100-140 words. Connect the central conflict, "
        "decisive meetings and choices to their consequences in the final passage. "
        "Distinguish visions from facts. No volume list, headings, quotes or predictions. "
        "Never invent links. End where the supplied evidence stops.")
    schema = {"type":"object","properties":{"recap":{"type":"string"}},"required":["recap"]}
    while len(testi)>1:
        gruppi = []
        for i in range(0,len(testi),6):
            blocco = testi[i:i+6]
            if len(blocco)==1:
                gruppi.append(blocco[0])
                continue
            fonte = "\n\n".join(blocco)
            if len(fonte)>11000:
                raise ValueError("Saga troppo lunga")
            key = ia.cache_di(cache,"saga1",MODELLO,regole,fonte)
            if key.exists():
                testo = leggi(key)
            else:
                testo = ai.chiedi(regole,fonte,schema)["recap"].strip()
                if len(testo.split()) > 180:
                    # Riparti dalle fonti già filtrate, senza troncare la conclusione.
                    campi = ["conflict", "turning_point", "choice", "consequence"]
                    breve = {"type":"object", "required":campi,
                             "properties":{k:{"type":"string"} for k in campi}}
                    risposta = ai.chiedi(
                        regole + " Exactly ONE short sentence per field, at most 30 words each. "
                        "Use different facts for each field. Include the last event in consequence.",
                        fonte, breve)
                    testo = " ".join(re.split(r"(?<=[.!?])\s+", risposta[k].strip(), 1)[0]
                                     for k in campi)
                if not testo or len(testo.split())>180:
                    raise ValueError("Sintesi saga non valida")
                salva(key,testo)
            gruppi.append(testo)
        testi = gruppi
    return testi[0]


def esegui(root, richiesta, cache, ai):
    doc = richiesta.stem
    if not DOC.fullmatch(doc):
        return
    q = leggi(richiesta)
    if q.pop("paragrafo", None) and q.get("prima") == 1:
        return  # La sintesi locale usa solo sezioni complete.
    limite = q["prima"]
    if q["documento"] != doc or type(limite) is not int or not 1 < limite <= 100000:
        raise ValueError("Posizione")
    catalogo = root / "_Kindle/bookcompanion.json"
    libri = leggi(catalogo)["libri"]
    corrente = [v for v in libri if v.get("documento") == doc]
    if len(corrente) != 1 or corrente[0].get("stato") != "reading":
        return
    v = corrente[0]
    if v["id"] != q["id"] or not v["percorso"].lower().endswith("." + q["tipo"]) or q["tipo"] not in ("epub", "pdf"):
        return
    volumi = [b for b in precedenti(libri, v) if not b["percorso"].lower().endswith(".cbz")]
    dest = root / "_Kindle/ia" / richiesta.name
    firma = [[b["id"], b["documento"], b["ordine"]] for b in volumi]
    if dest.exists():
        a = leggi(dest)
        if a.get("narrativa") == 2 and a.get("modello") == MODELLO and a.get("richiesta") == q and a.get("firma") == firma and a.get("pronto"):
            return
    cache.mkdir(parents=True, exist_ok=True)
    dati = dict(versione=1, narrativa=2, modello=MODELLO, richiesta=q, firma=firma, volumi=[], pronto=False,
                **sintetizza(ai, root, v, limite, cache))

    def pubblica():
        aggiornati = leggi(catalogo)["libri"]
        aggiornata = leggi(richiesta)
        aggiornata.pop("paragrafo", None)
        if (aggiornata != q or v not in aggiornati or
                [b for b in precedenti(aggiornati, v) if not b["percorso"].lower().endswith(".cbz")] != volumi):
            raise Pausa()
        dest.parent.mkdir(exist_ok=True)
        salva(dest, dati)
    pubblica()
    for b in volumi:
        try:
            r = sintetizza(ai, root, b, None, cache)
        except (ValueError, FileNotFoundError, SystemExit, ia.zipfile.BadZipFile):
            continue
        dati["volumi"].append(dict(id=b["id"], documento=b["documento"], titolo=b["titolo"],
                                     ordine=b["ordine"], punti=r["punti"]))
        pubblica()
    if dati["volumi"]:
        dati["sintesiSaga"] = sintetizza_saga(ai, dati, cache)
    dati["pronto"] = True
    pubblica()


def giro(root):
    coda = root / "_Kindle/ia-coda"
    for richiesta in sorted(coda.glob("*.json"), key=lambda p: -p.stat().st_mtime):
        ai = Locale()
        try:
            consenti()
            esegui(root, richiesta, CASA / "cache", ai)
        except Pausa:
            return
        except (Exception, SystemExit) as e:
            salva(CASA / "errore.json", dict(ora=int(time.time()), tipo=type(e).__name__))
        finally:
            ai.libera()


if __name__ == "__main__":
    git = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Git/mingw64/bin"
    if (git / "pdftotext.exe").is_file():
        os.environ["PATH"] += os.pathsep + str(git)
    CASA.mkdir(parents=True, exist_ok=True)
    import msvcrt
    import opus_bc
    import oracolo_bc
    import enciclopedia_bc
    import wiki_bc
    scrittura = threading.Lock()
    with (CASA / "attivo.lock").open("a+b") as lock:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        # Un solo scrittore per il registro Opus. Le richieste esplicite
        # dal Kindle funzionano anche mentre Ollama è occupato.
        def richieste():
            root = Path(sys.argv[1])
            ultimo = -60
            while True:
                try:
                    if not pausa_ia():
                        with scrittura:
                            oracolo_bc.process(root, CASA, sys.modules[__name__])
                    if not pausa_ia() and time.monotonic() - ultimo >= 60 and not inattivo():
                        ultimo = time.monotonic()
                        opus_bc.process(root, CASA, sys.modules[__name__])
                except OSError:
                    pass
                time.sleep(5)
        threading.Thread(target=richieste, daemon=True).start()
        threading.Thread(target=wiki_bc.servizio, args=(Path(sys.argv[1]), sys.modules[__name__]), daemon=True).start()
        while True:
            try:
                enciclopedia_bc.pannello(Path(sys.argv[1]), sys.modules[__name__], scrittura)
            except Exception:
                pass
            try:
                if inattivo() and not pausa_ia():
                    giro(Path(sys.argv[1]))
                    if inattivo() and not pausa_ia():
                        enciclopedia_bc.giro(Path(sys.argv[1]), sys.modules[__name__], scrittura)
            except (OSError, ValueError, KeyError, TypeError):
                pass
            time.sleep(60)
