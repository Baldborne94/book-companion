import { creaMotore } from "./carta-webgl.js";
import { fogli, cilindro, bordo, presaDito, assestamento, mano } from "./carta-cilindro.js";
import { avanzamento } from "./carta-fisica.js";
import { creaFruscio } from "./carta-audio.js";

// epub.js ha già composto le colonne. Leggiamo le coordinate delle parole
// nella vista reale senza clonare il capitolo, scorrerlo o toccare la selezione.
function impronta(view, box, offset, bg, ratio) {
  const iframe=view.contents.window.frameElement;
  const doc=view.contents.document;
  const frame=iframe.getBoundingClientRect();
  const x0=box.left-frame.left+offset, y0=box.top-frame.top;
  const w=box.width, h=box.height;
  const tela=doc.createElement("canvas");
  tela.width=Math.round(w*ratio);
  tela.height=Math.round(h*ratio);
  const g=tela.getContext("2d");
  g.scale(ratio,ratio);
  g.fillStyle=bg;
  g.fillRect(0,0,w,h);
  g.translate(-x0,-y0);
  if(offset===null)return tela; // fra capitoli si scopre il velo del lettore
  const dentro=r=>r.right>x0 && r.left<x0+w && r.bottom>y0 && r.top<y0+h;
  let segni=0;
  const range=doc.createRange();
  function scrivi(n){
    if(!n.data.trim())return;
    range.selectNodeContents(n);
    if(!dentro(range.getBoundingClientRect()))return;
    const stile=doc.defaultView.getComputedStyle(n.parentElement);
    if(stile.visibility!=="visible" || stile.opacity==="0")return;
    g.font=stile.fontStyle+" "+stile.fontWeight+" "+stile.fontSize+" "+stile.fontFamily;
    g.fillStyle=stile.color;
    g.direction=stile.direction;
    g.textAlign="left";
    if("letterSpacing" in g)g.letterSpacing=stile.letterSpacing==="normal"?"0px":stile.letterSpacing;
    const metriche=g.measureText("Ag");
    const base=(metriche.fontBoundingBoxAscent-metriche.fontBoundingBoxDescent)/2;
    // Un paragrafo lungo può attraversare parecchie colonne. Scartiamo
    // blocchi interi prima di misurare le parole.
    function blocco(a,b){
      range.setStart(n,a);range.setEnd(n,b);
      if(!dentro(range.getBoundingClientRect()))return;
      if(b-a>420){
        const spazio=n.data.indexOf(" ",(a+b)>>1);
        if(spazio>a && spazio<b-1){blocco(a,spazio);blocco(spazio+1,b);return}
      }
      for(const m of n.data.slice(a,b).matchAll(/\S+/gu)){
        const start=a+m.index;
        range.setStart(n,start);range.setEnd(n,start+m[0].length);
        const rects=Array.from(range.getClientRects()).filter(r=>r.width>.1);
        if(!rects.some(dentro))continue;
        function stampa(t,r){
          if(!dentro(r))return;
          if(stile.textTransform==="uppercase")t=t.toUpperCase();
          if(stile.textTransform==="lowercase")t=t.toLowerCase();
          g.fillText(t,r.left,r.top+r.height/2+(Number.isFinite(base)?base:r.height*.31),r.width+.4);
          segni++;
        }
        if(rects.length===1)stampa(m[0],rects[0]);
        else {
          // Parola sillabata fra due righe o due colonne.
          let i=start;
          for(const ch of m[0]){
            range.setStart(n,i); i+=ch.length;range.setEnd(n,i);
            stampa(ch,range.getBoundingClientRect());
          }
        }
      }
    }
    blocco(0,n.length);
  }
  function visita(el){
    if(el!==doc.body && !dentro(el.getBoundingClientRect()) && el.getClientRects().length)return;
    if(el.localName==="img"){
      const r=el.getBoundingClientRect();
      if(el.complete && el.naturalWidth && dentro(r)){
        g.drawImage(el,r.left,r.top,r.width,r.height);segni++;
      }
      return;
    }
    for(const n of el.childNodes){
      if(n.nodeType===3)scrivi(n);
      else if(n.nodeType===1 && !/^(style|script|noscript|template)$/.test(n.localName))visita(n);
    }
  }
  visita(doc.body);
  // Le evidenziazioni di epub.js sono SVG esterni all'iframe.
  // Lasciare intatto il livello originale mantiene attivi i suoi gesti.
  for(const rett of view.pane?.element?.querySelectorAll('[ref="bc-hl"] rect, [ref="bc-term"] rect') || []){
    const r=rett.getBoundingClientRect();
    const x=r.left-frame.left, y=r.top-frame.top;
    if(x+r.width<x0 || x>x0+w)continue;
    const stile=getComputedStyle(rett);
    g.fillStyle=stile.fill;
    g.globalAlpha=Number(stile.fillOpacity);
    g.fillRect(x,y,r.width,r.height);
  }
  g.globalAlpha=1;
  if(!segni)throw Error("Pagina non riproducibile");
  return tela;
}

export function creaCartaEpub(canvas){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:true});
  if(!gl)throw Error("WebGL non disponibile");
  const m=creaMotore(gl,true);
  const audio=creaFruscio();
  const tex=[gl.createTexture(),gl.createTexture()];
  const aniso=gl.getExtension("EXT_texture_filter_anisotropic");
  let sessione=null,raf=0,timer=0;
  function annulla(){
    cancelAnimationFrame(raf);clearTimeout(timer);
    sessione=null;
    canvas.hidden=true;
  }
  function preparaAudio(s){
    return audio.imposta(s.cartaSuono===true,Math.max(0,Math.min(100,s.cartaVolume)));
  }
  function inizia({view,offset,dir,settings:s,bg,conferma,valida}){
    if(sessione || gl.isContextLost() || !canvas.isConnected)return false;
    const box=canvas.parentElement.getBoundingClientRect();
    const ratio=Math.min(2,Math.max(1.25,devicePixelRatio),gl.getParameter(gl.MAX_TEXTURE_SIZE)/box.width,Math.sqrt(4000000/(box.width*box.height)));
    try {
      for(let i=0;i<2;i++){
        const tela=impronta(view,box,i?offset:0,bg,ratio);
        if(canvas.width!==tela.width || canvas.height!==tela.height){
          canvas.width=tela.width;canvas.height=tela.height;gl.viewport(0,0,tela.width,tela.height);
        }
        gl.activeTexture(gl.TEXTURE0+i);
        gl.bindTexture(gl.TEXTURE_2D,tex[i]);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tela);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        tela.width=0;
      }
      if(gl.getError()!==gl.NO_ERROR)return false;
    } catch {return false}
    const tipo=Object.hasOwn(fogli,s.cartaTipo)?s.cartaTipo:"0.62";
    const carta=fogli[tipo],flex=Number(tipo);
    for(const key of ["uc","u6","u5","uq"])gl.uniform1i(m[key],1);
    gl.uniform1i(m.uth,["night","oled"].includes(s.theme)?2:0);
    gl.uniform1f(m.uf,flex);gl.uniform1f(m.ud,dir);
    sessione={box,dir,carta,flex,conferma,valida,t:0,tilt:-.43,
      durata:[390,620,920].includes(s.cartaDurata)?s.cartaDurata:620};
    audio.inizia();
    return true;
  }
  function proietta(d,v){
    let lo=0,hi=1;
    for(let i=0;i<14;i++){
      const t=(lo+hi)/2;
      if(bordo(cilindro(sessione.carta,t,v,sessione.tilt))>1-2*d)lo=t;
      else hi=t;
    }
    return (lo+hi)/2;
  }
  function disegna(residuo,confermata){
    const {carta,t,tilt,flex}=sessione;
    for(let i=0;i<=m.ny;i++)m.rows.set(cilindro(carta,t,i/m.ny,tilt),i*4);
    gl.uniform4fv(m.ur,m.rows);
    gl.uniform1f(m.uriposo,residuo);
    gl.uniform1f(m.ut,t);gl.uniform1f(m.ua,tilt);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    m.paint(0);m.paint(1);
    canvas.hidden=false;
    audio.segui(t,confermata,flex);
  }
  function trascina(dx,y,dy){
    const s=sessione;
    if(!s || s.inVolo)return;
    if(!s.valida())return annulla();
    const v=Math.max(0,Math.min(1,(y-s.box.top)/s.box.height));
    s.tilt=presaDito(v,-dy/s.box.height);
    s.frazione=Math.max(0,Math.min(1,-s.dir*dx/s.box.width));
    s.t=proietta(s.frazione,v);
    disegna(0,false);
  }
  function posa(ok,vel=0,auto=false){
    const s=sessione;
    if(!s || s.inVolo)return;
    s.inVolo=true;
    const da=s.t,fine=ok?1:0,dist=Math.abs(fine-da),presa=s.tilt;
    const durata=s.durata*s.carta.tempo*(.18+.82*Math.sqrt(dist));
    let inizio;
    function chiudi(){
      if(sessione!==s)return;
      annulla();
      if(ok && s.valida())s.conferma();
    }
    function frame(ora){
      if(sessione!==s)return;
      if(!s.valida())return annulla();
      inizio??=ora;
      const t=Math.min(1,(ora-inizio)/durata);
      if(t>=1 || gl.isContextLost())return chiudi();
      s.tilt=presa*(auto?1+.18*Math.sin(Math.PI*t):1)*(1-t*t*(3-2*t));
      s.t=auto?proietta(mano(s.carta,t),.5-presa*(1-.64*t)):da+(fine-da)*avanzamento(s.carta,t,false,vel);
      disegna(assestamento(s.carta,t)*dist,ok);
      raf=requestAnimationFrame(frame);
    }
    timer=setTimeout(chiudi,durata+550);
    raf=requestAnimationFrame(frame);
  }
  return {inizia,trascina,posa,annulla,preparaAudio,
    get attiva(){return !!sessione},
    get frazione(){return sessione?.frazione||0},
    chiudi(){annulla();audio.chiudi();gl.getExtension("WEBGL_lose_context")?.loseContext()}
  };
}
