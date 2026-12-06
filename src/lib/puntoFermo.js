// UN LETTORE CHE NON SI E' MOSSO NON HA LETTO.
//
// I lettori salvano il punto alla chiusura e quando l'app va dietro, e
// salvarlo timbra la lettura (`timbraLettura`) e lo mette in fila per il
// Kindle (`segnaPerKoreader`) con l'ora di adesso. Aprire e chiudere un libro
// senza voltare pagina diventava cosi' «la lettura piu' nuova»: il punto
// arrivato dal Kindle un minuto prima non si prendeva piu', e il giro gli
// scriveva sopra quello vecchio di qui (00:10 il Kindle, 00:11 l'app).
//
// Il punto fermo e' quello dell'apertura, poi quello dell'ultimo salvataggio:
// la pagina nel PDF e nei fumetti, il numero della mossa nell'ePub (il CFI
// di epub.js scivola da solo mentre il capitolo si assesta).
export function fermoAl(punto) {
  let fermo = String(punto ?? "");
  return {
    mosso: (p) => String(p ?? "") !== fermo,
    salvato: (p) => {
      fermo = String(p ?? "");
    },
  };
}
