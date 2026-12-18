export const PULIZIA = "bc_pulizia_offline";

export function corrisponde(b, filtri, locali) {
  return (!filtri.saga || b.saga === filtri.saga)
    && (!filtri.author || b.author === filtri.author)
    && (!filtri.fileType || b.fileType === filtri.fileType)
    && (!filtri.offline || (locali != null && locali.has(b.id) === (filtri.offline === "si")));
}

export function copiaVerificata(marca, url, risposta) {
  return !!marca && marca.url === url && /^".+"$/.test(marca.etag)
    && risposta.status === 200 && !risposta.redirected
    && risposta.headers.get("etag") === marca.etag
    && Number(risposta.headers.get("content-length")) === marca.byte && marca.byte > 0;
}

export function statoApp(sync) {
  if (sync?.busy) return "Sincronizzazione in corso…";
  if (sync?.fallita) return "Sincronizzazione non riuscita";
  if (!sync?.signedIn) return "App · accesso non effettuato";
  if (!sync.at) return "App · in attesa di verifica";
  return "App · ultimo scambio " + new Date(sync.at).toLocaleString("it-IT");
}
