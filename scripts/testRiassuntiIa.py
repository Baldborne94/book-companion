from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "deploy/pc"))
import riassunti_ia as r


class Finto(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def rispondi(self, dati, codice=200):
        b = json.dumps(dati).encode()
        self.send_response(codice)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        s = self.server
        if self.path == "/api/tags":
            return self.rispondi(dict(models=[dict(name=m) for m in s.modelli]))
        if self.path == "/api/ps":
            return self.rispondi(dict(models=[dict(name=m, size_vram=4_170_000_000) for m in s.modelli]))
        self.rispondi({}, 404)

    def do_POST(self):
        s = self.server
        d = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        s.richieste.append(d)
        if self.path == "/api/generate":
            s.liberati.append(d["model"])
            return self.rispondi(dict(done=True))
        if "think" in d and d["model"] in s.senza_pensiero:
            return self.rispondi(dict(error=f'"{d["model"]}" does not support thinking'), 400)
        utente = d["messages"][1]["content"]
        props = d["format"]["properties"]
        if "Merge this list" in d["messages"][0]["content"]:
            s.condensati += 1
            righe = [l[2:].split(") ", 1) for l in utente.splitlines()]
            tenute = [x for x in righe if "Emperor" in x[1]] + [x for x in righe if "Emperor" not in x[1]][: len(righe) // 3]
            risposta = dict(events=[dict(chapter=c[1:], event=e.replace(" [MUST]", ""), importance=3 if "MUST" in e else 2)
                                    for c, e in tenute])
        elif "events" in props:
            eventi = []
            for parte in utente.split("## ")[1:]:
                capitolo, testo = parte.split("\n", 1)
                eventi.append(dict(chapter=capitolo, importance=3 if "Emperor" in testo or "battle" in testo else 2,
                                   event=("Magnus meets the Emperor" if "Emperor" in testo else "Something happens in " + capitolo)))
            risposta = dict(events=eventi)
        elif "key_events" in props:
            # Il primo giro perde l'incontro, come la prima prova sul PC.
            dentro = "left these out" in utente
            punti = [l[2:].split(") ", 1)[1].replace(" [MUST]", "").replace(" [RECENT]", "")
                     for l in utente.splitlines() if l.startswith("- (")]
            if not dentro:
                punti = [p for p in punti if "Emperor" not in p]
            risposta = dict(key_events=punti, where_you_left_off="They wait.")
        else:
            recap, richiesti = utente.split("REQUIRED EVENTS:\n")
            risposta = dict(missing=[i + 1 for i, e in enumerate(richiesti.splitlines()) if e.split(". ", 1)[1] not in recap])
        self.rispondi(dict(message=dict(content="<think></think>" + json.dumps(risposta)),
                           eval_count=100, eval_duration=4_500_000_000, prompt_eval_count=1000, prompt_eval_duration=500_000_000))


def epub(file, capitoli, lingua="en", titolo="Titolo Segreto"):
    with zipfile.ZipFile(file, "w") as z:
        z.writestr("META-INF/container.xml", '<container><rootfiles><rootfile full-path="O/book.opf"/></rootfiles></container>')
        items = "".join(f'<item id="c{i}" media-type="application/xhtml+xml" href="c{i}.xhtml"/>' for i in range(len(capitoli)))
        refs = "".join(f'<itemref idref="c{i}"/>' for i in range(len(capitoli)))
        lang = f"<dc:language>{lingua}</dc:language>" if lingua else ""
        z.writestr("O/book.opf", f'<package xmlns:dc="x"><metadata><dc:title>{titolo}</dc:title>{lang}</metadata>'
                                 f"<manifest>{items}</manifest><spine>{refs}</spine></package>")
        for i, (h, testo) in enumerate(capitoli):
            z.writestr(f"O/c{i}.xhtml", f"<html><head><title>no</title></head><body><h1>{h}</h1><script>nascosto</script>"
                                        + "".join(f"<p>{testo}</p>" for _ in range(20)) + "</body></html>")


import locale_bc as worker
from unittest.mock import patch
import hashlib


import opus_bc as opus
import tavole_bc as panels


class Locale(unittest.TestCase):
    def test_storytelling(self):
        for volumes in (None, [], [{}]*12):
            messages = []
            def post(path, body):
                messages.append(body["system"])
                return {"input_tokens":10}
            answers = iter([True,False])
            opus.generate("Example","Test","Italian",lambda _:next(answers),post,volumes=volumes)
            for term in ("silence", "ambiguous", "Never invent", "nonfiction", "unobserved outcome", "Italian"):
                self.assertIn(term, messages[0])
            self.assertNotIn("Magnus", messages[0])
        rows = [{"testo":"Anna sat alone."} for _ in range(10)]
        rows.append({"testo":"Anna hesitated in silence."})
        self.assertIn(rows[-1]["testo"], opus.checks(rows, "Anna"))

    def test_visual_boundaries(self):
        for pos in (1, 0, 3.2, 101, True):
            with self.assertRaises(panels.AmbiguousPages):
                panels.pages(100,pos,36)
        for pos in range(2, 501):
            pages = panels.pages(500,pos,36)
            self.assertEqual(pages, sorted(set(pages)))
            self.assertEqual(pages[-1], pos-2)
            self.assertLessEqual(len(pages),36)
        with tempfile.TemporaryDirectory() as d:
            path = Path(d)/"Comic.cbz"
            with zipfile.ZipFile(path, "w") as archive:
                for name in ("10.jpg","2.jpg"):
                    archive.writestr(name,b"")
            with self.assertRaises(panels.AmbiguousPages):
                panels.sample(path,2,"CURRENT")

    def test_comic_request(self):
        import io
        from PIL import Image
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            path = root/"Manga"/"Comic.cbz"
            path.parent.mkdir()
            buf = io.BytesIO()
            Image.new("RGB",(80,120),"red").save(buf,"PNG")
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("0001.png",buf.getvalue())
                archive.writestr("0002.png",b"unread and invalid")
            images = []
            q = dict(tipo="cbz",prima=2)
            cutoff, text, lang, inc = opus.prepare(path,q,{},[],[],root,root,worker,images)
            self.assertEqual(cutoff,q)
            self.assertEqual([x[0] for x in images],["CURRENT page 1"])
            self.assertFalse(inc)
            calls = []
            def post(endpoint, body):
                calls.append(endpoint)
                self.assertIn("right-to-left",body["system"])
                self.assertEqual(body["messages"][0]["content"][-1]["type"],"image")
                return dict(input_tokens=12)
            prompts = []
            def consent(msg):
                prompts.append(msg)
                return len(prompts)==1
            opus.generate("Comic",text,lang,lambda _:False,post,volumes=[],images=images)
            self.assertFalse(calls)
            opus.generate("Comic",text,lang,consent,post,volumes=[],images=images)
            self.assertIn("1 immagin",prompts[0])
            self.assertEqual(calls,["messages/count_tokens"])

    def test_scanned_pdf(self):
        import pymupdf
        with tempfile.TemporaryDirectory() as d:
            path = Path(d)/"test.pdf"
            with pymupdf.open() as pdf:
                pdf.new_page()
                pdf.new_page()
                pdf.save(path)
            images = []
            with patch.object(r,"leggi_pdf",return_value={"capitoli":[]}):
                opus.prepare(path,dict(tipo="pdf",prima=2),{},[],[],path,path,worker,images)
            self.assertEqual([x[0] for x in images],["CURRENT page 1"])

    def test_saga_troppo_lunga(self):
        fonti = []
        class AI:
            def chiedi(self, sistema, fonte, schema):
                fonti.append(fonte)
                if "recap" in schema["required"]:
                    return {"recap": "test " * 422}
                return {k: k + ". Extra." for k in schema["required"]}
        with tempfile.TemporaryDirectory() as d:
            dati = dict(volumi=[dict(punti=["A"])], punti=["B"], lingua="en")
            testo = worker.sintetizza_saga(AI(), dati, Path(d))
            self.assertEqual(testo, "conflict. turning_point. choice. consequence.")
            self.assertEqual(fonti, ["A\n\nB"] * 2)

    def test_saga_breve(self):
        class AI:
            def chiedi(self, sistema, fonte, schema):
                return {"recap": fonte.replace("\n", " ").strip()}
        with tempfile.TemporaryDirectory() as d:
            dati = dict(volumi=[dict(punti=[str(i)]) for i in range(13)],
                        punti=["Fine"], lingua="it")
            testo = worker.sintetizza_saga(AI(), dati, Path(d))
            self.assertEqual(testo.split(), [str(i) for i in range(13)] + ["Fine"])
            self.assertEqual(worker.sintetizza_saga(None, dati, Path(d)), testo)

    def test_opus(self):
        calls = []
        def post(path, body):
            calls.append(path)
            if path.endswith("count_tokens"):
                return dict(input_tokens=2000)
            return dict(model=opus.MODEL, stop_reason="end_turn", content=[dict(type="text",text="OK")])
        for answers, expected in [([False],0), ([True,False],1), ([True,True],2)]:
            calls.clear()
            _, text = opus.generate("A","Test","English",lambda _: answers.pop(0),post)
            self.assertEqual(len(calls),expected)
            self.assertEqual(text,"OK" if expected==2 else None)
        self.assertIsNone(opus.generate("A","Test","English",lambda _:True,lambda *a:dict(input_tokens=500000))[1])

    def test_incrementale(self):
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            f = base/"test.epub"
            epub(f,[("One","Old"),("Two","A</p><p>B</p><p>Forbidden"),("Three","Later")])
            q = dict(id="c", documento="a"*32, tipo="epub", prima=2, paragrafo=3)
            old = opus.package(dict(q, paragrafo=2), '{"book":"Before","resume":"Start","saga":"Story"}', [])
            worker.salva(base/"opus-test.json",old)
            def run(pos):
                return opus.prepare(f,pos,old,[],[],base,base,worker)
            cutoff, text, lang, inc = run(q)
            self.assertTrue(inc)
            self.assertEqual(cutoff,q)
            self.assertEqual(json.loads(text)["CURRENT"],"B")
            self.assertEqual(json.loads(text)["PREVIOUS"]["book"],"Before")
            self.assertNotIn("Forbidden",text)
            self.assertNotIn("Later",text)
            self.assertFalse(opus.earlier(old,q,[{"id":"other"}],base,worker))
            self.assertFalse(opus.earlier(old,dict(q,id="other"),[],base,worker))
            self.assertFalse(run(dict(q,paragrafo=2))[3])
            self.assertFalse(run(dict(q,prima=1))[3])
            next_text = json.loads(run(dict(q,prima=3,paragrafo=2))[1])["CURRENT"]
            self.assertIn("Later",next_text)
            self.assertNotIn("Old",next_text)
            cutoff, text, _, inc = run(dict(q,paragrafo=999))
            self.assertFalse(inc)
            self.assertNotIn("paragrafo",cutoff)
            self.assertNotIn("Forbidden",text)
            old["dove"]="Changed"
            self.assertFalse(run(q)[3])

    def test_checks_confine(self):
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            f = base/"test.epub"
            epub(f,[("One","Anna warned Elena at Verona.</p><p>New</p><p>Anna Elena Forbidden")])
            q = dict(id="c", documento="a"*32, tipo="epub", prima=1, paragrafo=3)
            old = opus.package(dict(q, paragrafo=2), '{"book":"Anna Elena Verona","resume":"Start","saga":"Story"}', [])
            worker.salva(base/"opus-test.json",old)
            _, text, _, inc = opus.prepare(f,q,old,[],[],base,base,worker)
            self.assertTrue(inc)
            self.assertEqual(json.loads(text)["CHECKS"], ["One\nAnna warned Elena at Verona."])
            self.assertEqual(json.loads(text)["CURRENT"], "New")
            self.assertNotIn("Forbidden",text)

    def test_checks_budget(self):
        rows = [{"testo":"Anna Elena " * 450} for _ in range(20)]
        rows.append({"testo":"Anna called it Verona."})
        parts = opus.checks(rows,"Anna Elena")
        self.assertEqual(len(parts),6)
        self.assertIn("Anna called it Verona.", parts)
        self.assertTrue(any(len(part) == 4500 for part in parts))
        self.assertLessEqual(sum(map(len,parts)),27000)
        self.assertEqual(opus.checks(rows,"Unknown"),[])

    def test_saga_estesa(self):
        for n in (10,11):
            calls=[]
            def post(path, body):
                calls.append(body["system"])
                return {"input_tokens":100}
            answers=iter([True,False])
            opus.generate("A","Test","Italian",lambda _:next(answers),post,volumes=[{}]*n,incremental=True)
            self.assertEqual("700-900" in calls[0], n>10)
            self.assertIn("PREVIOUS",calls[0])
            for term in ("decisive encounter", "intent and outcome", "scene location", "CHECKS"):
                self.assertIn(term,calls[0])

    def test_pdf_incrementale(self):
        with patch.object(r.shutil,"which",return_value="pdftotext"), patch.object(r.subprocess,"run") as call:
            call.return_value.stdout=b"New"
            r.leggi_pdf(Path("test.pdf"),9,dal=5)
            self.assertEqual(call.call_args.args[0][1:5],["-f","5","-l","8"])

    def test_budget(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            b = opus.Budget(folder,worker,"id","Book")
            worker.salva(b.config,dict(centesimi=0))
            with self.assertRaises(opus.BudgetError):
                opus.generate("A","Test","English",lambda _:self.fail(),budget=b)
            worker.salva(b.config,dict(centesimi=10))
            worker.salva(b.history,[dict(id="old",data="2000-01-01",micro=5000000)])
            self.assertEqual(b.check(100000),100000)
            with self.assertRaises(opus.BudgetError):
                b.check(100001)
            b.check(100000,True)
            with self.assertRaises(opus.BudgetError):
                b.check(1)
            b.settle(dict(usage=dict(input_tokens=500,output_tokens=200)))
            self.assertEqual(b.check(1),94000)
            with self.assertRaises(opus.BudgetError):
                b.check(1,True)
            worker.salva(b.config,dict(centesimi=-1))
            with self.assertRaises(opus.BudgetError):
                b.check(1)

    def test_budget_errore(self):
        with tempfile.TemporaryDirectory() as d:
            b = opus.Budget(Path(d),worker,"test","A")
            def post(path, body):
                if path.endswith("count_tokens"):
                    return {"input_tokens":1000}
                self.assertEqual(body["output_config"]["format"]["type"],"json_schema")
                raise TimeoutError()
            with self.assertRaises(TimeoutError):
                opus.generate("A","Test","English",lambda _:True,post,volumes=[],budget=b)
            self.assertEqual(worker.leggi(b.history)[0]["micro"],108000)

    def test_budget_modificato(self):
        with tempfile.TemporaryDirectory() as d:
            b = opus.Budget(Path(d),worker,"test","A")
            def conferma(msg):
                if "USD" in msg:
                    worker.salva(b.config,dict(centesimi=0))
                return True
            with self.assertRaises(opus.BudgetError):
                opus.generate("A","Test","English",conferma,lambda *_:dict(input_tokens=10),budget=b)
            self.assertFalse(b.history.exists())

    def test_tris(self):
        calls = []
        def post(path, body):
            calls.append(path)
            self.assertIn("Write all three recaps in English", body["system"])
            return dict(input_tokens=10)
        ok = iter([True,False])
        with self.assertRaises(ValueError):
            opus.generate("A","Test","English",lambda _:True,post,volumes=[],valid=lambda:next(ok))
        self.assertEqual(calls, ["messages/count_tokens"])
        with self.assertRaises(ValueError):
            opus.package({}, '{"book":"A","resume":"","saga":"B"}', [])

    def test_coda_opus(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            base = root / "_Kindle"
            for f in (root/"Libri",base/"ia-coda",base/"opus-coda"):
                f.mkdir(parents=True)
            def volume(name, order, state, text):
                f = root/"Libri"/(name+".epub")
                epub(f, [("One",text),("Two","Beyond cutoff")])
                raw = f.read_bytes()
                doc = hashlib.md5(b"".join(raw[n:n+1024] for n in (0,1024,4096,16384))).hexdigest()
                return dict(id=name,titolo=name,stato=state,documento=doc,peso=len(raw),saga="S",
                            serie="T",ordine=order,percorso="/libri/book-companion/Libri/"+f.name)
            v = volume("book",2,"reading","Already read")
            past = volume("past",1,"read","Earlier events")
            future = volume("future",3,"read","Future")
            worker.salva(base/"bookcompanion.json",dict(libri=[past,v,future]))
            doc = v["documento"]
            q = dict(id="book",tipo="epub",documento=doc,prima=2)
            name = doc+".json"
            worker.salva(base/"ia-coda"/name,q)
            with patch.dict(opus.os.environ,ANTHROPIC_API_KEY="test"), patch.object(
                    opus,"generate",return_value=("Disponibile",'{"book":"A","resume":"B","saga":"C"}')) as gen:
                opus.process(root,root,worker)
                gen.assert_not_called()
                for nonce in ["a"*36,"a"*36,"b"*36]:
                    worker.salva(base/"opus-coda"/name,dict(nonce=nonce,q=q,tris=True))
                    opus.process(root,root,worker)
                gen.assert_called_once()
                source = json.loads(gen.call_args.args[1])
                self.assertIn("Already read",source["CURRENT"])
                self.assertNotIn("Beyond cutoff",source["CURRENT"])
                self.assertIn("Earlier events",str(source["EARLIER"]))
                self.assertNotIn("Future",str(source))
                a = worker.leggi(base/"opus"/name)
                self.assertEqual((a["punti"],a["dove"],a["sintesiSaga"]),(["A"],"B","C"))
                self.assertEqual(a["volumi"],opus.references([past]))

    def test_racconto(self):
        class Modello:
            modello = "qwen3.5:4b"
            chiamate = 0

            def chiedi(self, sistema, fonte, schema):
                self.chiamate += 1
                self.fonte = fonte
                return dict(situation="Mara left.", decision="She helped.", consequence="Her choice saved the crew.")
        ai = Modello()
        eventi = [dict(blocco=0, peso=3, evento="Mara left.") for _ in range(10)]
        eventi.append(dict(blocco=1, peso=1, evento="Her choice saved the crew.", recente=True))
        with tempfile.TemporaryDirectory() as d:
            for _ in range(2):
                risultato = r.narrativo(ai, eventi, "en", d, 200)
            self.assertEqual(ai.chiamate, 2)
            self.assertIn("Her choice saved", ai.fonte)
            self.assertEqual(len(risultato["punti"][0].split("\n\n")), 2)
            self.assertNotIn("<ol>", r.corpo(risultato))

    def test_pausa(self):
        with patch.object(worker, "inattivo", return_value=False):
            with self.assertRaises(worker.Pausa):
                worker.consenti()
        with patch.object(worker, "inattivo", return_value=True), patch.object(r, "nvidia", return_value=[70, 6000]):
            with self.assertRaises(worker.Pausa):
                worker.consenti(True)
        ai = worker.Locale()
        self.assertEqual(ai.modello, "qwen3.5:4b")
        ai.attivo = True
        with patch.object(ai, "_post") as post:
            ai.libera()
            self.assertEqual(post.call_args.args[1]["keep_alive"], 0)
            self.assertFalse(ai.attivo)

    def test_coda(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root/"Libri").mkdir()
            (root/"_Kindle/ia-coda").mkdir(parents=True)
            file = root/"Libri/test.epub"
            epub(file, [("One", "Already read"), ("Two", "Spoiler")])
            raw = file.read_bytes()
            doc = hashlib.md5(b"".join(raw[n:n+1024] for n in (0,1024,4096,16384))).hexdigest()
            v = dict(id="c", stato="reading", documento=doc, peso=len(raw), saga="S", serie="T",
                     ordine=3, percorso="/libri/book-companion/Libri/test.epub")
            cat = root/"_Kindle/bookcompanion.json"
            worker.salva(cat, dict(libri=[v]))
            q = root/"_Kindle/ia-coda"/(doc+".json")
            worker.salva(q, dict(id="c", tipo="epub", documento=doc, prima=2))
            with patch.object(r, "riassumi", return_value=dict(punti=["A"], dove="B", lingua="en", mancanti=[])) as riassumi:
                for _ in range(2):
                    worker.esegui(root, q, root/"cache", None)
                riassumi.assert_called_once()
                self.assertNotIn("Spoiler", str(riassumi.call_args.args[1]))
                self.assertIn("Already read", str(riassumi.call_args.args[1]))
                self.assertTrue(worker.leggi(root/"_Kindle/ia"/q.name)["pronto"])
            with self.assertRaises(ValueError):
                worker.sorgente(root, dict(v, documento="a"*32))
            with self.assertRaises(ValueError):
                r.leggi_epub(file, 3)
            b = dict(v, id="p", ordine=1, stato="read")
            self.assertEqual(worker.precedenti([b, dict(b, ordine=4), dict(b, serie="X"), dict(b, stato="reading")], v), [b])


class Prove(unittest.TestCase):
    def setUp(self):
        gpu = patch.object(r, "nvidia", return_value=None)
        gpu.start()
        self.addCleanup(gpu.stop)
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.dir = Path(d.name)
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), Finto)
        self.srv.modelli, self.srv.richieste, self.srv.liberati, self.srv.senza_pensiero = ["qwen3:8b", "qwen3:4b"], [], [], set()
        self.srv.condensati = 0
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)
        self.url = f"http://127.0.0.1:{self.srv.server_address[1]}"
        self.libro = self.dir / "ats.epub"
        epub(self.libro, [("Chapter One", "Ahriman studies the flames of Prospero at length today."),
                          ("Chapter Two", "Magnus kneels before the Emperor in the great hall of Terra."),
                          ("Chapter Three", "SPOILERFUTURO the wolves come and the city burns down.")])

    def lancia(self, *argv):
        r.main(list(argv) + ["--ollama", self.url, "--uscita", str(self.dir / "out")])

    def inviato(self):
        return json.dumps(self.srv.richieste, ensure_ascii=False)

    def test_riassunto_fino_alla_posizione(self):
        self.lancia("riassunto", str(self.libro), "--posizione", "66,6%", "--controlla", "Emperor")
        testo = self.inviato()
        self.assertNotIn("SPOILERFUTURO", testo)
        self.assertNotIn("Titolo Segreto", testo)
        self.assertNotIn("nascosto", testo)
        self.assertIn("Magnus kneels", testo)
        self.assertEqual(self.srv.liberati, ["qwen3:8b"])
        html = next((self.dir / "out").glob("*.html")).read_text("utf8")
        self.assertIn("Magnus meets the Emperor", html)
        self.assertIn("lang='en'", html)
        self.assertIn("Up to 66.6% of the book", html)
        sintesi = [d for d in self.srv.richieste if "key_events" in d.get("format", {}).get("properties", {})]
        self.assertEqual(len(sintesi), 2)
        with zipfile.ZipFile(next((self.dir / "out").glob("*.epub"))) as z:
            primo = z.infolist()[0]
            self.assertEqual((primo.filename, primo.compress_type), ("mimetype", zipfile.ZIP_STORED))
            self.assertIn("Magnus meets the Emperor", z.read("OEBPS/recap.xhtml").decode())
        n = len(self.srv.richieste)
        self.lancia("riassunto", str(self.libro), "--posizione", "66,6%")
        nuovi = self.srv.richieste[n:]
        self.assertFalse([d for d in nuovi if "events" in d.get("format", {}).get("properties", {})])

    def test_libera_la_gpu_anche_se_cade(self):
        self.srv.modelli.append("rotto")
        orig = r.Ollama.chiedi
        r.Ollama.chiedi = lambda *a: (_ for _ in ()).throw(RuntimeError("giù"))
        try:
            with self.assertRaises(RuntimeError):
                self.lancia("riassunto", str(self.libro), "--posizione", "50%", "--modello", "rotto")
        finally:
            r.Ollama.chiedi = orig
        self.assertEqual(self.srv.liberati, ["rotto"])

    def test_libro_lungo_si_condensa(self):
        lungo = self.dir / "lungo.epub"
        capitoli = [(f"Chapter {i}", f"Warriors of legion {i} win the battle for world number {i}.") for i in range(1, 41)]
        capitoli[12] = ("Chapter 13", "Magnus kneels before the Emperor in the great hall of Terra.")
        capitoli[39] = ("Chapter 40", "Ahriman closes the last gate of the library and waits.")
        epub(lungo, capitoli)
        self.lancia("riassunto", str(lungo), "--posizione", "100%", "--contesto", "2000", "--controlla", "Emperor")
        self.assertGreater(self.srv.condensati, 0)
        sintesi = [d for d in self.srv.richieste if "key_events" in d.get("format", {}).get("properties", {})]
        for d in sintesi:
            self.assertLessEqual(len(d["messages"][1]["content"]), int((2000 - 1500) * 3.5) + 400)
        ultima = sintesi[-1]["messages"][1]["content"]
        self.assertIn("Emperor", ultima)
        self.assertIn("Chapter 40", ultima.split("[RECENT]")[0] + ultima)
        html = next((self.dir / "out").glob("Titolo*.html")).read_text("utf8")
        self.assertIn("Magnus meets the Emperor", html)

    def test_confronto(self):
        self.srv.senza_pensiero.add("qwen3:4b")
        self.lancia("confronto", str(self.libro), "--posizione", "0.666", "--controlla", "Emperor",
                    "--modelli", "qwen3:4b,qwen3.5:4b,qwen3:8b")
        self.assertEqual(self.srv.liberati, ["qwen3:4b", "qwen3:8b"])
        righe = json.loads((self.dir / "out/confronto.json").read_text("utf8"))
        self.assertEqual([x["modello"] for x in righe], ["qwen3:4b", "qwen3:8b"])
        for x in righe:
            self.assertEqual(x["controlli"], {"Emperor": True})
            self.assertEqual(x["mancanti"], 0)
            self.assertAlmostEqual(x["token_s"], 22.2, places=1)
            self.assertEqual(x["vram_modello_gb"], 4.17)
        self.assertIn("qwen3:8b", (self.dir / "out/confronto.html").read_text("utf8"))
        self.assertNotIn("SPOILERFUTURO", self.inviato())

    def test_posizione(self):
        self.assertAlmostEqual(r.frazione("80,81%"), 0.8081)
        self.assertAlmostEqual(r.frazione("80.81"), 0.8081)
        self.assertAlmostEqual(r.frazione("0.8081"), 0.8081)
        lua = self.dir / "metadata.epub.lua"
        lua.write_text('return {\n    ["percent_finished"] = 0.80810234,\n}\n')
        self.assertAlmostEqual(r.frazione(str(lua)), 0.80810234)
        sdr = self.dir / "kindle/documents/ats.sdr"
        sdr.mkdir(parents=True)
        (sdr / "metadata.epub.lua").write_text(lua.read_text())
        self.assertEqual(r.posizione_dal_kindle(self.dir / "kindle", self.libro), sdr / "metadata.epub.lua")

    def test_lingua_e_taglio(self):
        it = self.dir / "it.epub"
        epub(it, [("Uno", "Il ragazzo non sapeva che la porta della biblioteca era aperta per lui.")], lingua="")
        libro = r.leggi_libro(it)
        self.assertEqual(r.lingua_del_libro(libro), "it")
        letti = r.fino_a(libro["capitoli"], 0.5)
        self.assertLess(sum(len(c["testo"]) for c in letti), len(libro["capitoli"][0]["testo"]) * 0.51)
        lunghi = r.blocchi([dict(numero=1, titolo="A", testo=("riga\n" * 6000))], misura=1000)
        self.assertTrue(all(len(b) <= 1010 for b, _ in lunghi))

    def test_solo_in_locale(self):
        with self.assertRaises(SystemExit):
            r.Ollama("http://api.example.com:11434", "qwen3:8b")



class WikiSaghe(unittest.TestCase):

    def test_sezione_dedicata(self):
        import wiki_bc as w
        pagina=dict(title="Autore",ns=0,pageid=8,links=[dict(title="Libro futuro",ns=0)])
        data=dict(query=dict(pages={"8":pagina},redirects=[dict(tofragment="Opera")]))
        with patch.object(w,"api",return_value=data), patch.object(w,"recupera",side_effect=[
                b'{"parse":{"sections":[{"anchor":"Opera","index":"4"}]}}',
                b'{"parse":{"links":[{"ns":0,"*":"Eroe"}]}}']) as sito:
            self.assertFalse(w.articolo("Altro","en"))
            self.assertEqual(w.voci(w.articolo("Opera","en")),{"eroe"})
            self.assertIn("section=4",sito.call_args.args[0])
        self.assertIn("editore",list(w.fonti("Empires of Dust")))
        self.assertIn("bloodsworn",list(w.fonti("The Bloodsworn Saga")))

    def test_fonti_estese(self):
        import wiki_bc as w
        self.assertIn("wikidata",list(w.fonti("Serie futura")))
        with self.assertRaises(ValueError):
            w.api("evil.miraheze.org.example/w")
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)
            folder=w.cartella(base,"Bone")
            pagina=dict(ns=0,title="Bone (comics)",pageprops={"wikibase_item":"Q12"},
                        links=[dict(title="Hero",ns=0),dict(title="Castle",ns=0)],
                        langlinks=[{"lang":"it","*":"Ossa"}])
            with patch.object(w,"api",return_value=dict(query=dict(pages={"1":pagina}))) as api:
                w.aggiorna(base,worker,"Bone","wikipedia")
                self.assertEqual(api.call_args.kwargs["titles"],"Bone (comics)")
                pagina["pageprops"]["wikibase_item"]="Q13"
                w.aggiorna(base,worker,"Bone","lingue")
                self.assertFalse((folder/"lingue.json").exists())
                pagina["pageprops"]["disambiguation"]=""
                self.assertFalse(w.articolo("Altro","it"))
            self.assertEqual(w.temi(base,dict(saga="Bone"),["Hero"]),{"wikipedia":{"hero","castle"}})
            self.assertFalse(w.temi(base,dict(saga="Bone"),["Other"]))
            with patch.object(w,"recupera",return_value=b'{"entities":{"Q12":{"labels":{"en":{"value":"Bone series"}}}}}'):
                w.aggiorna(base,worker,"Bone","wikidata")
                self.assertEqual(w.leggi(folder/"wikidata.json",[]),["bone series"])

    def test_gruppi_e_soglie(self):
        import enciclopedia_bc as e
        testo="DRAMATIS PERSONAE\nThe Pavoni\nHATHOR MAAT, Captain of the 3rd Fellowship\nOther people\nYATIRI, Leader of the Aghoru"
        dati=dict(capitoli=[dict(sezione=3,testo=testo),dict(sezione=8,testo="Yatiri helped Hathor Maat.")])
        g=e.glossario(dati,"epub","en")
        self.assertIn("Pavoni",g[0][2])
        self.assertNotIn("Pavoni",g[1][2])
        fatti=e.incontri(dati,"epub",g,"en")
        self.assertEqual([x[1] for x in fatti],[9,9])
        dati["capitoli"][1]["testo"]="Yatiri never helped Hathor Maat."
        self.assertFalse(e.incontri(dati,"epub",g,"en"))

    def test_glossario_sicuro(self):
        import enciclopedia_bc as e
        t="DRAMATIS PERSONAE\nHATHOR MAAT, Captain of the 3rd Fellowship\nANNA, future queen\n"
        dati=dict(capitoli=[dict(sezione=5,testo=t),dict(sezione=6,testo="Other\nGREG, King of Rome")])
        r=e.glossario(dati,"epub","en")
        self.assertEqual(r,[["Hathor Maat",6,"Hathor Maat commands the 3rd Fellowship."]])
        self.assertFalse(e.glossario(dati,"epub","it"))
        spezzato=dict(capitoli=[dict(sezione=3,testo="~ Dramatis Personae ~\nMAGNUS\nTHE RED, Primarch of the Thousand Sons")])
        self.assertEqual(e.glossario(spezzato,"epub","en")[0][:2],["Magnus The Red",4])
        with tempfile.TemporaryDirectory() as tmp, patch.object(worker,"CASA",Path(tmp)):
            old=dict(id="old",saga="A",serie="B",ordine=1,stato="read",documento="a"*32,peso=20)
            v=dict(id="new",saga="A",serie="B",ordine=2,documento="b"*32)
            cache=dict(lingua="en",stamp=["old",1,20,3],glossario=r)
            worker.salva(Path(tmp)/("enciclopedia-"+old["documento"]+".json"),cache)
            def cards():
                return e.promemoria(Path(tmp),worker,v,[old,v],{"lingua":"en"},"epub")
            self.assertEqual(cards()[0]["volumi"][0]["id"],"old")
            old["stato"]="reading"
            self.assertEqual(cards(),[])


    def test_pausa_indipendente(self):
        import wiki_bc as w
        with tempfile.TemporaryDirectory() as tmp, patch.object(worker,"CASA",Path(tmp)):
            casa = Path(tmp)
            (casa/"pausa-ia").touch()
            self.assertTrue(worker.pausa_ia())
            self.assertFalse(w.pausa_wiki(casa))
            (casa/"pausa").touch()
            self.assertTrue(w.pausa_wiki(casa))

    def test_scoperta(self):
        import wiki_bc as w
        self.assertEqual(list(w.candidati("The Witcher"))[0],"witcher.fandom.com")
        self.assertEqual(list(w.candidati("Saga Futura")),["sagafutura.fandom.com","saga-futura.fandom.com"])
        self.assertTrue(w.riconosci("Tolkienverse","lotr.fandom.com","The One Wiki to Rule Them All"))
        self.assertTrue(w.riconosci("Shadows of the Apt","shadowsoftheapt.fandom.com","Shadows Of The Apt Wiki"))
        self.assertFalse(w.riconosci("Dune","other.fandom.com","Dune unrelated Wiki"))
        self.assertEqual(w.saga(dict(serie="Serie nuova")),"Serie nuova")
        self.assertEqual(w.saga(dict(saga="https://example.org")),"")
        with self.assertRaises(ValueError):
            w.api("wiki.fandom.com.example.org")
        links = [{"*":s} for s in ["https://xyz.fandom.com/wiki/A","https://xyz.fandom.com.evil/a","http://localhost/"]]
        with patch.object(w,"api",return_value=dict(query=dict(pages={"1":dict(extlinks=links)}))):
            self.assertEqual(w.scopri("Saga Futura"),["xyz.fandom.com"])

    def test_indice_e_limite(self):
        import wiki_bc as w, profili_bc as p
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)
            folder=w.cartella(base,"Dune")
            first=dict(query=dict(general=dict(sitename="Dune Wiki"), allpages=[dict(title="Aramis",ns=0,pageid=7)]))
            first["continue"]=dict(apcontinue="B")
            last=dict(query=dict(allpages=[dict(title="Boris",ns=0,pageid=8)]))
            article=dict(query=dict(pages={"7":dict(title="Aramis",pageid=7,revisions=[{"*":"Secret ending [[Future]] [[Valley]]","revid":45}])}))
            with patch.object(w,"api",side_effect=[first,last,article]) as api, patch.object(w.time,"time",side_effect=[4000000,4000061,4000122]):
                w.aggiorna(base,worker,"Dune","fandom")
                self.assertFalse((folder/"fandom.json").exists())
                w.aggiorna(base,worker,"Dune","fandom")
                self.assertEqual(api.call_args.kwargs["apcontinue"],"B")
                self.assertEqual(worker.leggi(folder/"fandom.json"),{"aramis":7,"boris":8})
                w.aggiorna(base,worker,"Dune","fandom",["aramis","private"])
                self.assertEqual(api.call_args.kwargs["pageids"],"7")
                self.assertNotIn("private",str(api.call_args))
            self.assertNotIn("Secret ending",(folder/"fandom-temi.json").read_text())
            self.assertEqual(p.indici(base,dict(saga="Other"),["Aramis"]),{})
            wiki=p.indici(base,dict(saga="Dune"),["Aramis"])
            self.assertEqual(wiki,{"fandom":{"future","valley"}})
            lines=["They greet Aramis.", "They meet Aramis in the valley."]
            ranked=p.rank_sources(lines,["Aramis"],"",wiki)
            self.assertEqual(ranked,lines[::-1])
            self.assertNotIn("Future",str(ranked))

    def test_blocco_e_ripresa(self):
        import wiki_bc as w
        with tempfile.TemporaryDirectory() as tmp, patch.object(w,"api",side_effect=w.HTTPError("url",429,"busy",{},None)) as api:
            base=Path(tmp)
            self.assertTrue(w.aggiorna(base,worker,"Dune","fandom"))
            self.assertFalse(w.aggiorna(base,worker,"Dune","fandom"))
            api.assert_called_once()

class Enciclopedia(unittest.TestCase):
    def test_piano(self):
        import enciclopedia_bc as e
        def v(i):
            return dict(id=str(i),documento=str(i)*32,percorso="a.epub",saga="A",serie="S",ordine=i,stato="unread")
        libri=[v(i) for i in [1,5,4,3,2]]
        libri[0]["stato"]="reading"
        libri[-1]["serie"]="X"
        self.assertEqual([x["ordine"] for x in e.piano(libri,worker)],[1,3,4])
        self.assertFalse(e.qualita("Synopsis\n\nAramis.","en",["Aramis"]))
        self.assertFalse(e.qualita("Synopsis\n\nAramis crosses the river.\n\nSummary\n\nAramis crosses the river.","en",["Aramis"]))
        self.assertTrue(e.qualita("Synopsis\n\nAramis crosses the river.","en",["Aramis"]))

    def test_alias_sicuri(self):
        import profili_bc as p
        def dati(t):
            return dict(capitoli=[dict(testo=t)])
        b=dict(id="primo")
        prima=(b,dati("Alar known as the Red Wolf."))
        self.assertEqual(p.aliases(None,"Red Wolf",[prima],False),(["Alar","Red Wolf"],[b]))
        self.assertEqual(p.aliases(None,"Red Wolf",[prima,(None,dati("Reno called the Red Wolf.\nReno also called the Red Wolf."))],False),(["Red Wolf"],[]))

    def test_non_lineare(self):
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/"s.epub"
            dst=Path(tmp)/"d.epub"
            epub(src,[("","Hidden"),("","Safe"),("","Future")])
            with zipfile.ZipFile(src) as z, zipfile.ZipFile(dst,"w") as out:
                for f in z.namelist():
                    out.writestr(f,z.read(f).replace(b'<itemref idref="c0"',b'<itemref linear="no" idref="c0"'))
            with self.assertRaises(ValueError):
                r.leggi_epub(dst,3)
            cap,=r.leggi_epub(dst,3,numerato=True)["capitoli"]
            self.assertEqual(cap["sezione"],2)
            self.assertNotIn("Future",cap["testo"])

    def test_soglia_pdf(self):
        import enciclopedia_bc as e
        libro = dict(capitoli=[dict(titolo="p. 7", testo="Nova City. Nova City. " + "I'm here. "*6)])
        self.assertEqual(e.candidati(libro,"pdf"), [("Nova City",8,8)])

    def test_automatico(self):
        import enciclopedia_bc as e
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            base = root / "_Kindle"
            base.mkdir()
            path = root / "prova.epub"
            epub(path,[("", ""), ("", "Aramis arrives."), ("", "Aramis reveals secrets.")])
            doc = "a"*32
            v = dict(id="x", documento=doc, stato="reading", percorso="prova.epub", peso=path.stat().st_size)
            catalog = base / "bookcompanion.json"
            dest = base / ("profili-"+doc+".json")
            def run():
                worker.salva(catalog,dict(libri=[v]))
                e.giro(root,worker,threading.Lock())
            with patch.object(worker,"CASA",root), patch.object(worker,"sorgente",return_value=path), patch.object(e.p,"grounded",return_value="Synopsis\n\nAramis arrives at the camp.") as ai:
                v["stato"]="unread"
                run()
                ai.assert_not_called()
                v["stato"]="reading"
                run()
                run()
                ai.assert_called_once()
                self.assertNotIn("secrets",str(ai.call_args))
                card, = worker.leggi(dest)["schede"]
                self.assertEqual((card["prima"],card["nome"],card["lingua"]), (3,"Aramis","en"))
                self.assertEqual(card["volumi"],[])

class Profili(unittest.TestCase):
    def test_legione(self):
        import profili_bc as a
        names=["Azure Stars"]
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)
            for key in ["fandom","lexicanum"]:
                folder=base/"dizionari"/("bookcompanion-"+key)
                folder.mkdir(parents=True)
                row=[names[0],["future","crossing"],[["Primarch","Alar the Bold"],["Homeworld","Future"]]]
                (folder/"completo.ndjson").write_text(json.dumps(row)+"\n",encoding="utf-8")
            facts=[]
            wiki=a.topics(base,names,facts)
            self.assertEqual(set(wiki),{"fandom","lexicanum"})
            lines=a.excerpts(dict(capitoli=[dict(testo="ALAR\nTHE BOLD, Primarch of the Azure Stars Legion\n"
                "The organisation of the Azure Stars into a Circle of nine Fellowships was complete.\n"
                "The warriors of the Azure Stars had died, forcing Alar to reduce his Legion from ten fellowships to the Circle, the nine fellowships.")]),names)
            self.assertEqual(a.corroborated(names,lines,facts,"en"),["The primarch of the Azure Stars is Alar the Bold."])
            self.assertEqual(a.corroborated(names,lines[1:],facts,"en"),[])
            self.assertIn("nine Fellowships",a.legion(names,lines,"en"))
            self.assertIn("ten to nine",a.history(names,lines))
            self.assertIsNone(a.legion(names,lines,"it"))
            self.assertIsNone(a.legion(names,lines[1:],"en"))
            self.assertEqual(a.rank_sources(["Azure Stars camp.","Azure Stars crossing."],names,"",wiki)[0],"Azure Stars crossing.")

    def test_fonti(self):
        import profili_bc as a
        from unittest.mock import patch
        self.assertFalse(a.supported("Maat commands the 6th Fellowship.","Maat commands the 3rd Fellowship.","en"))
        self.assertFalse(a.supported("Maat meets Olivio.","Maat meets Ahzek.","en"))
        line="HATHOR MAAT, Captain of the 3rd Fellowship"
        self.assertIn("3rd",a.role(["Hathor Maat"],[line],"en"))
        with patch.object(worker.ia,"Ollama") as model:
            ask=model.return_value.chiedi
            ask.side_effect=[dict(answer=dict(claim="Russ retreats.",source="1")),dict(answer=False)]
            with self.assertRaises(a.SintesiErrore):
                a.grounded(worker,["Russ"],["Russ advances."],"en","What happened?")
            ask.side_effect=[dict(answer=dict(claim="Russ advances.",source="1")),dict(answer=True)]
            self.assertEqual(a.grounded(worker,["Russ"],["Russ moves forward."],"en","What happened?"),"Russ advances.")

    def test_lettura(self):
        import profili_bc as a, oracolo_bc as o
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            base=root/"_Kindle"
            base.mkdir()
            doc="c"*32
            v=dict(documento=doc,id="x",stato="reading",titolo="Titolo")
            worker.salva(base/"bookcompanion.json",dict(libri=[v]))
            def query(name,page,question=""):
                job=dict(documento=doc,azione="profilo",nome=name,prima=page,domanda=question)
                return o.run(root,root,worker,None,job,self.fail)
            def book(n):
                lines=["The Wolf King arrived.", "LEMAN RUSS: THE Wolf King, the Great Wolf.",
                       "Leman Russ returned to the camp."]
                return dict(lingua="en",capitoli=[dict(testo="\n".join(lines[:n-1]))])
            with patch.object(worker,"sorgente",return_value=root/"libro.epub"), \
                 patch.object(worker.ia,"leggi_epub",side_effect=lambda p,n,**kw:book(n)), \
                 patch.object(a,"grounded",side_effect=["Russ is the Wolf King.","New event.","At camp."]) as ask:
                self.assertIn("non ancora",query("Leman Russ",2))
                self.assertEqual(query("Wolf King",3),"OK")
                self.assertEqual(query("Leman Russ",3),"OK")
                self.assertEqual(ask.call_count,1)
                self.assertEqual(query("Leman Russ",4),"OK")
                self.assertEqual(query("Wolf King",5),"OK")
                self.assertEqual(ask.call_count,2)
                self.assertEqual(query("Wolf King",4,"Where?"),"OK")
                self.assertEqual(query("Leman Russ",4,"Where?"),"OK")
                self.assertEqual(ask.call_count,3)
                cards=worker.leggi(base/("profili-"+doc+".json"))["schede"]
                self.assertEqual([x["prima"] for x in cards],[3,4,4])
                self.assertIn("Wolf King",cards[0]["alias"])
                self.assertEqual(cards[1]["testo"],"Russ is the Wolf King.\n\nNew event.")
                self.assertNotIn("New event",cards[0]["testo"])
                self.assertEqual(cards[-1]["domanda"],"Where?")
                self.assertFalse(a.usable(cards[1],dict(tipo="epub",prima=3),[]))
                self.assertFalse((base/"opus").exists())


class OracoloDiretto(unittest.TestCase):
    def test_sinossi(self):
        import oracolo_bc as o
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            base = root/"_Kindle"
            base.mkdir()
            doc = "b"*32
            v = dict(id="id",documento=doc,stato="reading",titolo="Libro")
            worker.salva(base/"bookcompanion.json",dict(libri=[v]))
            worker.salva(base/("schede-"+doc+".json"),dict(versione=1,id="id",documento=doc,
                schede=[dict(nome="Wolf King"),dict(nome="Wolf Knot"),dict(nome="Khalophis")]))
            past = dict(lingua="it-IT",capitoli=[dict(testo="Khalophis saw the Wolf King.")])
            old = dict(id="old",documento="a"*32,ordine=1)
            rows = o.indice(base,worker,doc,[(old,past)],5,None,"epub")
            self.assertEqual({c["nome"] for c in rows},{"Wolf King","Khalophis"})
            self.assertTrue(all(c["prima"]==1 and c["volumi"]==[old] for c in rows))
            job = dict(documento=doc,azione="sinossi",nome="Wolf King",prima=5,paragrafo=3)
            f = root/"job.json"
            worker.salva(f,job)
            with patch.object(worker,"sorgente",return_value=root/"libro.epub"), \
                 patch.object(worker.ia,"leggi_epub",return_value=past) as read, \
                 patch.object(worker.ia,"Ollama") as model:
                ask = model.return_value.chiedi
                ask.return_value = dict(sinossi="Un titolo.",riassunto="Il re incontra Khalophis.")
                self.assertEqual(o.run(root,root,worker,f,job,self.fail),"OK")
                next(root.glob("oracolo-*.json")).unlink()
                self.assertEqual(o.run(root,root,worker,f,job,self.fail),"OK")
                self.assertEqual(read.call_count,2)
                read.assert_called_with(root/"libro.epub",5,paragrafo=3)
                self.assertEqual(ask.call_count,1)
                card = worker.leggi(base/("oracolo-"+doc+".json"))["schede"][0]
                self.assertEqual(card["ultimoParagrafo"],2)
                self.assertEqual(o.run(root,root,worker,f,dict(job,paragrafo=4),self.fail),"OK")
                self.assertEqual(ask.call_count,1)
                self.assertEqual(card["testo"],"Sinossi\n\nUn titolo.\n\nRiassunto\n\nIl re incontra Khalophis.")
                self.assertIn("in Italian",ask.call_args.args[0])
                past["lingua"]="en-GB"
                ask.return_value=dict(synopsis="A title.",summary="The king meets Khalophis.")
                self.assertEqual(o.run(root,root,worker,f,job,self.fail),"OK")
                en=worker.leggi(base/("oracolo-"+doc+".json"))["schede"][-1]
                self.assertEqual(en["lingua"],"en")
                self.assertIn("entirely in English",ask.call_args.args[0])
                self.assertNotEqual(card["chiave"],en["chiave"])
                self.assertEqual(en["testo"],"Synopsis\n\nA title.\n\nSummary\n\nThe king meets Khalophis.")
                ask.return_value=dict(synopsis="Il re della terra e della luna.",summary="The king arrives.")
                with self.assertRaisesRegex(o.SintesiErrore,"lingua diversa"):
                    o.sinossi(worker,"Test",["The king arrives."],"en")
                ask.return_value=dict(sinossi="Una frase",riassunto="uno due tre quattro cinque sei sette otto nove dieci")
                source = ask.return_value["riassunto"]
                with self.assertRaisesRegex(o.SintesiErrore,"troppo simile"):
                    o.sinossi(worker,"Test",[source],"it")
                ask.reset_mock()
                ask.side_effect=[dict(sinossi="Un conteggio.",riassunto=source),
                                 dict(riassunto="Conta fino a dieci.")]
                text=o.sinossi(worker,"Test",[source],"it")
                self.assertEqual(ask.call_count,2)
                self.assertEqual(ask.call_args.args[2]["required"],["riassunto"])
                self.assertIn("Un conteggio.",text)
                self.assertIn("Conta fino a dieci.",text)
                self.assertNotIn(source,text)
                ask.side_effect=[dict(synopsis="A captain.",summary=source),dict(summary="He met Hastar.")]
                with self.assertRaisesRegex(o.SintesiErrore,"non verificabile"):
                    o.sinossi(worker,"Test",[source],"en")
                self.assertIn(source,json.loads(ask.call_args.args[1])["excerpts"])
                ask.side_effect=TimeoutError()
                with self.assertRaisesRegex(o.SintesiErrore,"tempo scaduto"):
                    o.sinossi(worker,"Test",[source],"it")

    def test_richiesta(self):
        from unittest.mock import patch
        import oracolo_bc as o
        with tempfile.TemporaryDirectory() as tmp, patch.dict(o.os.environ, ANTHROPIC_API_KEY="test"):
            root = Path(tmp)
            base = root / "_Kindle"
            base.mkdir()
            queue = root / "_Oracolo"
            queue.mkdir()
            doc = "a"*32
            v = dict(id="id",documento=doc,stato="reading",titolo="Libro")
            worker.salva(base/"bookcompanion.json",dict(libri=[v]))
            calls = []
            def post(endpoint, body):
                calls.append(endpoint)
                if endpoint.endswith("tokens"):
                    return dict(input_tokens=50)
                self.assertEqual(body["max_tokens"],4000)
                return dict(content=[dict(type="text",text="Risposta")],model=opus.MODEL,
                            stop_reason="max_tokens",usage=dict(input_tokens=50,output_tokens=20))
            def ask(i,name,kind="chi",paid=True):
                token = str(i)*64
                worker.salva(queue/(token+".json"),dict(token=token,documento=doc,azione=kind,
                    nome=name,confermaOpus=paid,prima=3,paragrafo=6))
                o.process(root,root,worker,post)
                return worker.leggi(base/"oracolo-esiti"/(token+".json"))["messaggio"]
            with patch.object(worker,"sorgente",return_value=root/"libro.epub"), \
                 patch.object(worker.ia,"leggi_epub",return_value=dict(capitoli=[dict(testo="Phosis T’kar")])) as read:
                self.assertIn("Nessuna spesa",ask(0,"Phosis T’kar",paid=False))
                self.assertFalse(calls)
                self.assertEqual(ask(1,"Phosis T’kar"),"OK")
                read.assert_called_once_with(root/"libro.epub",3,paragrafo=6)
                self.assertEqual(ask(2,"PHOSIS T'KAR"),"OK")
                self.assertEqual(calls.count("messages"),1)
                card = worker.leggi(base/("oracolo-"+doc+".json"))["schede"][0]
                self.assertIn("Risposta parziale",card["testo"])
                self.assertEqual(len(list(root.glob("risposta-*.json"))),1)
                self.assertEqual((card["prima"],card["ultimoParagrafo"]),(4,5))
                worker.salva(base/("schede-"+doc+".json"),dict(versione=1,id="id",documento=doc,
                    schede=[dict(nome="Canis Vertex")]))
                self.assertEqual(ask(3,"Canis Vertex"),"OK")
                worker.salva(base/"opus"/"limite.json",dict(centesimi=0))
                self.assertIn("Limite",ask(4,"Frase","spiega"))
                self.assertEqual(calls.count("messages"),1)

if __name__ == "__main__":
    unittest.main()
