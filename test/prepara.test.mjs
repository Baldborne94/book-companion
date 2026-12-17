import { indiceLibri, combacia } from "../src/lib/library.js";
import { firma, selezione, perOffline } from "../src/lib/prepara.js";

export default async t => {
  const libri = Array.from({ length: 1669 }, (_, i) => ({
    id: String(i), title: "Città " + i, author: "Mario", saga: "Saga", sagaOrder: String(i + 1),
    notes: i === 9 ? "importante" : "",
  }));
  const cerca = indiceLibri(libri);
  const ids = lista => lista.map(b => b.id).join();
  for (const q of ["", "città 10", "CITTA", "mario", " importante ", "nessuno", "0mario"])
    t.eq("indice " + q, ids(cerca(q)), ids(libri.filter(b => combacia(b, q))));
  const stato = id => ({"8":"reading", "9":"read", "6":"reading", b:"reading"})[id] || "unread";
  const altri = [{ id:"b", saga:"B", sagaOrder:1 }, { id:"c", saga:"B", sagaOrder:2 }];
  libri[10].fileTolto = true;
  t.eq("prossimo per saga, salta letti e rimossi", ids(perOffline([...libri, ...altri], stato)), "6,8,b,11,c");
  const g = { tieni:"a", via:["b","c"] };
  t.eq("conserva tutte", selezione([g], { [firma(g)]:"" }).length, 0);
  const [s] = selezione([g], { [firma(g)]:"c" });
  t.eq("conserva la terza", s.tieni, "c");
  t.eq("scarta solo le altre", s.via.join(), "a,b");
  t.eq("originale intatto", g.via.join(), "b,c");
};
