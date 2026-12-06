// UN LETTORE CHE NON SI E' MOSSO NON HA LETTO (`lib/puntoFermo.js`): il
// punto arrivato dal Kindle alle 00:10 era coperto alle 00:11 da quello di
// un libro aperto nell'app e mai voltato. La scena vera e' in `e2e/run.mjs`.
import { fermoAl } from "../src/lib/puntoFermo.js";

export default async function (t) {
  const f = fermoAl("12");
  t.c("la pagina dell'apertura, numero o stringa, non e' una mossa", !f.mosso(12));
  t.c("un'altra pagina e' una mossa", f.mosso(13));
  const g = fermoAl(0);
  t.c("la prima mossa dell'ePub si salva", g.mosso(1));
  g.salvato(1);
  t.c("salvata, non si risalva alla chiusura", !g.mosso(1));
  t.c("la mossa dopo si salva", g.mosso(2));
  const h = fermoAl(null);
  t.c("un libro mai letto: niente contro niente non e' una mossa", !h.mosso(undefined));
  t.c("un libro mai letto: la prima pagina e' gia' un punto", h.mosso(1));
}
