import { corrisponde, copiaVerificata, statoApp } from "../src/lib/strumenti.js";
export default async t => {
  const b = { id:"x", saga:"S", author:"Ada", fileType:"pdf" };
  const filtri = { saga:"S", author:"Ada", fileType:"pdf", offline:"si" };
  const qui = new Set(["x"]);
  t.c("filtri simultanei", corrisponde(b, filtri, qui));
  for (const k of Object.keys(filtri))
    t.c("esclusione per " + k, !corrisponde(b, { ...filtri, [k]:"no" }, qui));
  t.c("inventario ignoto", !corrisponde(b, { offline:"no" }, null));
  const marca = { url:"libro", etag:'"abc"', byte:25 };
  const r = { status:200, headers:new Headers({ etag:marca.etag, "content-length":"25" }) };
  t.c("stessa copia", copiaVerificata(marca, marca.url, r));
  for (const cambio of [{byte:30},{etag:'"xyz"'},{url:"altro"},{etag:null}])
    t.c("copia diversa", !copiaVerificata({...marca,...cambio}, marca.url, r));
  for (const cambio of [{status:404},{redirected:true},{headers:new Headers()}])
    t.c("risposta incerta", !copiaVerificata(marca, marca.url, {...r,...cambio}));
  t.c("errore prevale su ultimo successo", statoApp({signedIn:true,at:1,fallita:true}).includes("non riuscita"));
};
