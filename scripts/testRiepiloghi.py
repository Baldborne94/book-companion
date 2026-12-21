from pathlib import Path
import tempfile
import json
import sys
import zipfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1] / "deploy/nas"))
import riepiloghi as r


class Prove(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.root = Path(d.name)
        self.out = self.root / "output"
        self.catalogo = self.root / "_Kindle/bookcompanion.json"
        self.catalogo.parent.mkdir()
        (self.root / "Libri").mkdir()
        self.doc = "a"*32
        self.prima = self.libro(1,"read","Arianna racconta la prima avventura nella biblioteca del paese.")
        self.ora = self.libro(2,"reading","Il segreto Futuro non deve essere anticipato da questa pagina.")
        self.dopo = self.libro(3,"read","Il terzo volume ha un finale totalmente sconosciuto al protagonista.")
        self.ora["documento"] = self.doc
        self.elenco = {"libri":[self.ora,self.dopo,self.prima]}

    def libro(self,n,stato,frase):
        file = self.root / "Libri" / f"{n}.epub"
        with zipfile.ZipFile(file,"w") as z:
            z.writestr("META-INF/container.xml",'<container><rootfile full-path="test/book.opf"/></container>')
            z.writestr("test/book.opf",'<package><manifest><item id="a" media-type="application/xhtml+xml" href="cap.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>')
            z.writestr("test/cap.xhtml","<body><script>riservato</script><p>"+(frase+" ")*5+"</p></body>")
        return dict(id=str(n),titolo=str(n),saga="A",serie="B",ordine=n,stato=stato,
                    percorso="/libri/book-companion/Libri/"+file.name,peso=file.stat().st_size)

    def test_confini(self):
        a=r.prepara(self.root,self.elenco,self.ora)
        self.assertEqual([x["ordine"] for x in a["volumi"]],[1])
        self.assertIn("Arianna",a["volumi"][0]["indice"])
        self.assertTrue(a["frasi"])
        for escluso in ("segreto","Futuro","terzo","riservato"):
            self.assertNotIn(escluso,json.dumps(a))

    def test_ordine(self):
        for campo,valore in [("saga","C"),("serie","D"),("stato","reading"),("stato","unread"),("ordine",None),("ordine",2)]:
            s={"libri":[{**self.prima,campo:valore}]}
            self.assertEqual(r.precedenti(s,self.ora),[])

    def test_percorsi(self):
        for percorso in ("/libri/book-companion/Libri/%2e%2e/../../etc/passwd","https://example.com/1.epub","/libri/altro/Libri/1.epub"):
            with self.assertRaises(ValueError):
                r.sorgente(self.root,{**self.ora,"percorso":percorso})

    def test_cache(self):
        firme={}
        f=self.out/(self.doc+".json")
        def giro():
            self.catalogo.write_text(json.dumps(self.elenco))
            r.aggiorna(self.root,self.out,firme)
        giro()
        self.assertTrue(f.exists())
        with patch.object(r,"estrai",side_effect=AssertionError):
            giro()
            self.assertTrue(f.exists())
        self.prima["stato"]="unread"
        giro()
        self.assertEqual(json.loads(f.read_bytes())["volumi"],[])
        self.ora["stato"]="read"
        giro()
        self.assertFalse(f.exists())

    def test_duplicato(self):
        self.prima["documento"]=self.doc
        self.catalogo.write_text(json.dumps(self.elenco))
        r.aggiorna(self.root,self.out)
        self.assertFalse(list(self.out.glob("*.json")))


if __name__=="__main__":
    unittest.main()
