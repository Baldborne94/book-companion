import { tempi, misura, passo, riepilogo } from "./carta-tempi.js";
import { creaMotoreV7 } from "./carta-v7.js";
import { seguiBordo, corsa, ritornoElastico } from "./carta-piega.js";
import { creaFruscioV7 } from "./carta-voce-v7.js";
import { creaMotore } from "./carta-webgl.js";
import { fogli, cilindroEpub, bordo, presaDito, assestamento, mano } from "./carta-cilindro.js";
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
        if(rects.length===1)stampa(m[0].replaceAll("\u00ad",""),rects[0]);
        else {
          // Chrome può includere il trattino della riga precedente nel
          // Range della prima lettera. L'unione cadrebbe fra le righe.
          let i=start, pezzo="", r;
          for(const ch of m[0]){
            range.setStart(n,i); i+=ch.length;range.setEnd(n,i);
            const parti=Array.from(range.getClientRects()).filter(q=>q.width>.1);
            const ultima=parti.at(-1);
            if(!ultima)continue;
            if(r && Math.abs(ultima.top-r.top)>1){
              const tratto=parti.find(q=>Math.abs(q.top-r.top)<=1);
              if(tratto && !pezzo.endsWith("-")){
                pezzo+="-";
                r.left=Math.min(r.left,tratto.left);
                r.right=Math.max(r.right,tratto.right);
              }
              stampa(pezzo,{...r,width:r.right-r.left});
              pezzo="";r=null;
            }
            if(!r)r={top:ultima.top,bottom:ultima.bottom,height:ultima.height,left:ultima.left,right:ultima.right};
            r.left=Math.min(r.left,ultima.left);
            r.right=Math.max(r.right,ultima.right);
            pezzo+=ch==="\u00ad"?"-":ch;
          }
          if(r)stampa(pezzo,{...r,width:r.right-r.left});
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

// Vista isolata, senza inserirla fra quelle del gestore. Non cambia CFI,
// cronologia, annotazioni o comandi della lettura in corso.
async function paginaVicino(r,sezione,dir,box,bg,rapporto,attuale){
  const m=r.manager, c=m.container, area=c.getBoundingClientRect();
  const palco=document.createElement("div");
  palco.inert=true;
  palco.setAttribute("aria-hidden","true");
  Object.assign(palco.style,{position:"fixed",inset:"0 auto auto 0",width:c.clientWidth+"px",
    height:c.clientHeight+"px",opacity:"0",overflow:"hidden",pointerEvents:"none",contain:"strict"});
  const layout=Object.assign(Object.create(Object.getPrototypeOf(m.layout)),m.layout);
  const v=new m.View(sezione,{...m.viewSettings,layout,forceRight:false,allowScriptedContent:false});
  palco.append(v.element);
  document.body.append(palco);
  let limite;
  try{
    const pronta=async()=>{
      await v.display(m.request);
      if(!attuale())return;
      await r.hooks.content.trigger(v.contents,r,true);
      if(!attuale())return;
      v.show();
      const doc=v.contents.document;
      v.expand();
      await doc.fonts?.ready;
      await Promise.allSettled(Array.from(doc.images).filter(img=>!img.complete && img.loading!=="lazy").map(img=>img.decode()));
      if(!attuale())return;
      v.expand();
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(!attuale())return;
      const frame=v.contents.window.frameElement.getBoundingClientRect();
      const fine=dir<0 ? Math.max(0,v.element.offsetWidth-c.clientWidth) : 0;
      const origine={width:box.width,height:box.height,left:frame.left+box.left-area.left,top:frame.top+box.top-area.top};
      const tela=impronta(v,origine,fine,bg,rapporto);
      // Usa un canvas del documento principale dopo la rimozione dell'iframe.
      return document.adoptNode(tela);
    };
    return await Promise.race([pronta(),new Promise(resolve=>{limite=setTimeout(resolve,3000)})]);
  }finally{
    clearTimeout(limite);
    try{v.destroy()}finally{palco.remove()}
  }
}

export function creaCartaEpub(canvas,settima=false,fluida=false,stabile=false,diagnosi){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:true});
  if(!gl)throw Error("WebGL non disponibile");
  const m=settima ? creaMotoreV7(gl,fluida) : creaMotore(gl,true);
  const audio=settima ? creaFruscioV7(fluida) : creaFruscio();
  const tex=[gl.createTexture(),gl.createTexture()];
  const aniso=gl.getExtension("EXT_texture_filter_anisotropic");
  let sessione=null,raf=0,timer=0,uscita;
  const dimensioni=[];
  let cache=null,idle=0;
  // Solo due immagini, una per direzione. La vista temporanea si libera
  // appena composta la pagina e le richieste identiche condividono la promessa.
  const vicini=new Map();
  let attesa=null,ponte=null;
  function anteprima(r,sezione,dir,settings,bg){
    const c=r.manager.container, box=canvas.parentElement.getBoundingClientRect();
    const misura=[box.width,box.height,c.clientWidth,c.clientHeight,devicePixelRatio].join("/");
    const prima=vicini.get(dir);
    if(prima && prima.sezione===sezione && prima.settings===settings && prima.misura===misura)return prima;
    const voce={sezione,settings,misura};
    vicini.set(dir,voce);
    const valida=()=>vicini.get(dir)===voce && c.isConnected && canvas.isConnected;
    const ratio=Math.min(2,Math.max(1.65,devicePixelRatio),gl.getParameter(gl.MAX_TEXTURE_SIZE)/Math.max(box.width,box.height),Math.sqrt(4000000/(box.width*box.height)));
    voce.pronta=paginaVicino(r,sezione,dir,box,bg,ratio,valida).catch(()=>null).then(tela=>{
      if(!valida())return;
      if(!tela)vicini.delete(dir);
      return voce.tela=tela;
    });
    return voce;
  }
  function copri(tela,conferma){
    if(!tela)return conferma();
    ponte=tela;
    tela.dataset.cartaPonte="76";
    tela.setAttribute("aria-hidden","true");
    Object.assign(tela.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none",zIndex:6});
    canvas.after(tela);
    canvas.hidden=true;
    const scopri=()=>{
      if(ponte!==tela)return;
      clearTimeout(timer);
      ponte=null;
      tela.remove();
    };
    timer=setTimeout(scopri,5000);
    conferma(scopri);
  }
  function attraversa(opzioni,capitolo,auto){
    const gesto={opzioni,auto,frazione:0,inizio:performance.now()};
    attesa=gesto;
    function avvia(tela){
      if(attesa!==gesto)return;
      attesa=null;
      if(!opzioni.valida())return;
      if(!tela || !inizia({...opzioni,destinazione:tela})){
        // Un capitolo non riproducibile resta navigabile. In caso di errore
        // mantieni il testo di partenza finché quello nuovo non è pronto.
        gesto.ripiego=true;
        attesa=gesto;
        if(auto || gesto.rilascio)posa(true);
        return;
      }
      sessione.attesa=performance.now()-gesto.inizio;
      if(gesto.ultimo)trascina(...gesto.ultimo);
      if(auto)posa(true,0,true);
      else if(gesto.rilascio)posa(...gesto.rilascio);
    }
    if(capitolo.tela)avvia(capitolo.tela);
    else capitolo.pronta.then(avvia);
    return true;
  }
  function scarta(){
    if(idle)window.cancelIdleCallback(idle);
    idle=0;
    cache?.osserva.disconnect();
    cache=null;
  }
  function anticipa({view,offset,bg,valida}){
    if(!fluida || !window.requestIdleCallback || sessione || !view || offset===null)return;
    scarta();
    const doc=view.contents.document;
    if(doc.fonts?.status==="loading" || Array.from(doc.images).some(img=>!img.complete))return;
    const osserva=new MutationObserver(scarta);
    const opzioni={subtree:true,attributes:true,childList:true,characterData:true};
    osserva.observe(doc,opzioni);
    if(view.pane?.element)osserva.observe(view.pane.element,opzioni);
    const box=canvas.parentElement.getBoundingClientRect();
    const origine=view.contents.window.frameElement.getBoundingClientRect();
    cache={osserva,view,offset,bg,box,origine,valida,pronte:0,dpr:devicePixelRatio,pane:view.pane};
    function prepara(){
      idle=0;
      if(!cache || !valida() || sessione || gl.isContextLost())return scarta();
      try{
        carica(view,box,offset,bg,cache.pronte);
        if(gl.getError()!==gl.NO_ERROR)return scarta();
        if(++cache.pronte<2)idle=window.requestIdleCallback(prepara);
      }catch{scarta()}
    }
    idle=window.requestIdleCallback(prepara);
  }
  function annulla(interna=false){
    if(!interna)vicini.clear();
    attesa=null;
    ponte?.remove();ponte=null;
    scarta();
    cancelAnimationFrame(raf);raf=0;clearTimeout(timer);
    sessione=null;
    audio.sfuma();
    uscita?.cancel();uscita=null;
    canvas.hidden=true;
  }
  function preparaAudio(s){
    return audio.imposta(s.cartaSuono===true,Math.max(0,Math.min(100,s.cartaVolume)));
  }
  function carica(view,box,offset,bg,i,destinazione){
    // Più dettaglio sulla piega, uscita allineata ai pixel fisici del tablet.
    const limite=Math.min(2,gl.getParameter(gl.MAX_TEXTURE_SIZE)/Math.max(box.width,box.height),Math.sqrt(4000000/(box.width*box.height)));
    const ratio=Math.min(limite,Math.max(1.65,devicePixelRatio));
    const pixel=Math.min(limite,devicePixelRatio);
    const w=Math.round(box.width*pixel),h=Math.round(box.height*pixel);
    const tela=destinazione || impronta(view,box,i?offset:0,bg,ratio);
    if(canvas.width!==w || canvas.height!==h){
      canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);
    }
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,tex[i]);
    const misura=tela.width+"x"+tela.height;
    if(stabile && dimensioni[i]===misura){
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,tela);
    }else{
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tela);
      dimensioni[i]=misura;
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    if(!destinazione)tela.width=0;
  }
  function inizia({view,offset,dir,settings:s,bg,conferma,valida,destinazione}){
    if(sessione || gl.isContextLost() || !canvas.isConnected)return false;
    const box=canvas.parentElement.getBoundingClientRect();
    const avvio=performance.now();
    let pronte=0;
    if(cache && cache.view===view && cache.pane===view.pane && cache.bg===bg && cache.valida() &&
       cache.dpr===devicePixelRatio && !cache.osserva.takeRecords().length){
      const r=view.contents.window.frameElement.getBoundingClientRect();
      if(["width","height","left","top"].every(k=>box[k]===cache.box[k] && r[k]===cache.origine[k]))
        pronte=cache.offset===offset?cache.pronte:Math.min(1,cache.pronte);
    }
    annulla(true);
    try {
      for(let i=pronte;i<2;i++){
        carica(view,box,offset,bg,i,i?destinazione:null);
      }
      if(gl.getError()!==gl.NO_ERROR)return false;
    } catch {return false}
    const tipo=Object.hasOwn(fogli,s.cartaTipo)?s.cartaTipo:"0.62";
    const carta=fogli[tipo],flex=Number(tipo);
    const notte=["night","oled"].includes(s.theme);
    if(!settima){
      for(const key of ["uc","u6","u5","uq"])gl.uniform1i(m[key],1);
      gl.uniform1i(m.uth,notte?2:0);
      gl.uniform1f(m.uf,flex);gl.uniform1f(m.ud,dir);
    }
    sessione={box,offset,dir,carta,flex,notte,destinazione,continua:s.cartaVersione==="7.6",progressiva:["7.5","7.6"].includes(s.cartaVersione),morbida:["7.4","7.5","7.6"].includes(s.cartaVersione),tema:s.theme,neutra:notte && ["7.3","7.4","7.5","7.6"].includes(s.cartaVersione),altezza:2*box.height/box.width,conferma,valida,t:0,tilt:-.43,
      durata:[390,620,920].includes(s.cartaDurata)?s.cartaDurata:620};
    if(stabile)Object.assign(sessione,{misura:tempi(),attesa:performance.now()-avvio,mostrata:0});
    audio.inizia();
    return true;
  }
  function proietta(d,v){
    let lo=0,hi=1;
    for(let i=0;i<14;i++){
      const t=(lo+hi)/2;
      if(bordo(cilindroEpub(sessione.carta,t,v,sessione.tilt))>1-2*d)lo=t;
      else hi=t;
    }
    return (lo+hi)/2;
  }
  function disegna(residuo,confermata){
    const {carta,t,tilt,flex}=sessione;
    if(settima){
      m(sessione);
      canvas.hidden=false;
      audio.segui(t,confermata,flex,sessione.auto,sessione.tempo);
      return;
    }
    for(let i=0;i<=m.ny;i++)m.rows.set(cilindroEpub(carta,t,i/m.ny,tilt),i*4);
    gl.uniform4fv(m.ur,m.rows);
    gl.uniform1f(m.uriposo,residuo);
    gl.uniform1f(m.ut,t);gl.uniform1f(m.ua,tilt);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    m.paint(0);m.paint(1);
    canvas.hidden=false;
    audio.segui(t,confermata,flex);
  }
  function trascina(dx,y,dy){
    if(attesa){
      attesa.ultimo=[dx,y,dy];
      attesa.frazione=Math.max(0,Math.min(1,-attesa.opzioni.dir*dx/canvas.parentElement.clientWidth));
      return;
    }
    const s=sessione;
    if(!s || s.inVolo)return;
    if(!s.valida())return annulla();
    const v=Math.max(0,Math.min(1,(y-s.box.top)/s.box.height));
    s.tilt=presaDito(v,-dy/s.box.height);
    s.frazione=Math.max(0,Math.min(1,-s.dir*dx/s.box.width));
    if(stabile){
      s.v=v;
      if(!raf)raf=requestAnimationFrame(function segui(ora){
        raf=0;
        if(sessione!==s || s.inVolo)return;
        if(!s.valida())return annulla();
        const m=s.misura;
        // Un dito immobile non produce fotogrammi. Escludi la sosta.
        if(m.precedente && ora-m.precedente<250)misura(m,ora);
        else m.precedente=ora;
        const delta=s.frazione-s.mostrata;
        s.mostrata+=Math.sign(delta)*Math.min(Math.abs(delta),.075);
        s.t=seguiBordo(s.mostrata,s.v,s.tilt,s.flex,s.altezza,0,s.morbida,s.progressiva);
        disegna(0,false);
        if(Math.abs(delta)>.075)raf=requestAnimationFrame(segui);
      });
      return;
    }
    if(settima){
      s.v=v;
      s.t=seguiBordo(s.frazione,v,s.tilt,s.flex,s.altezza,0,s.morbida,s.progressiva);
    }else s.t=proietta(s.frazione,v);
    if(!fluida)return disegna(0,false);
    // Più touchmove nello stesso intervallo aggiornano una sola posa.
    if(!raf)raf=requestAnimationFrame(()=>{
      raf=0;
      if(sessione===s && !s.inVolo && s.valida())disegna(0,false);
    });
  }
  function posa(ok,vel=0,auto=false){
    if(attesa){
      if(!ok){attesa=null;return}
      if(!attesa.ripiego){attesa.rilascio=[ok,vel,auto];return}
      const {view,bg,conferma,valida}=attesa.opzioni;
      attesa=null;
      if(!valida())return;
      let tela;
      try{tela=document.adoptNode(impronta(view,canvas.parentElement.getBoundingClientRect(),0,bg,1))}catch{}
      return copri(tela,conferma);
    }
    const s=sessione;
    if(!s || s.inVolo)return;
    cancelAnimationFrame(raf);raf=0;
    s.inVolo=true;
    const da=s.t,fine=ok?1:0,dist=Math.abs(fine-da),presa=s.tilt;
    const durata=s.durata*s.carta.tempo*(.18+.82*Math.sqrt(dist));
    s.auto=auto;s.tempo=durata;
    let inizio,ultimo,trascorso=0;
    function chiudi(){
      if(sessione!==s)return;
      if(!ok || !s.valida())return annulla(true);
      if(stabile && diagnosi?.attiva){
        diagnosi.righe=[riepilogo(s),...diagnosi.righe].slice(0,6);
      }
      if(s.destinazione){
        cancelAnimationFrame(raf);raf=0;clearTimeout(timer);
        sessione=null;
        audio.sfuma();
        return copri(s.destinazione,s.conferma);
      }
      if(s.offset===null || gl.isContextLost() || !canvas.animate){
        annulla();s.conferma();return;
      }
      // Copri il riposizionamento di epub.js con l'ultimo fotogramma piano.
      s.t=1;s.tilt=0;
      disegna(0,true);
      cancelAnimationFrame(raf);raf=0;clearTimeout(timer);
      sessione=null;
      uscita=canvas.animate([{opacity:1},{opacity:0}],{duration:80});
      uscita.onfinish=()=>{if(!sessione)annulla()};
      s.conferma();
    }
    function frame(ora){
      if(sessione!==s)return;
      if(!s.valida())return annulla();
      inizio??=ora;
      if(stabile){
        if(ultimo!==undefined){
          misura(s.misura,ora);
          trascorso+=passo(ora-ultimo);
        }else s.misura.precedente=ora;
        ultimo=ora;
      }
      const t=Math.min(1,(stabile?trascorso:ora-inizio)/durata);
      if(t>=1 || gl.isContextLost())return chiudi();
      if(settima){
        const u=corsa(t,vel,auto,s.flex,s.progressiva);
        const presaIniziale=auto ? .94 : s.v;
        // Lo slancio del bordo si conserva al rilascio, la torsione
        // si scarica gradualmente mentre la pagina si distende.
        s.tilt=presa*(1-t*t*(3-2*t));
        const distanza=(stabile?s.mostrata:(s.frazione||0))*(1-u)+fine*u;
        s.ritorno=ritornoElastico(t,s.flex,auto)*dist*(s.progressiva ? .65 : 1);
        s.t=seguiBordo(distanza,presaIniziale,s.tilt,s.flex,s.altezza,s.ritorno,s.morbida,s.progressiva);
        disegna(0,ok);
      }else{
        s.tilt=presa*(auto?1+.18*Math.sin(Math.PI*t):1)*(1-t*t*(3-2*t));
        s.t=auto?proietta(mano(s.carta,t),.5-presa*(1-.64*t)):da+(fine-da)*avanzamento(s.carta,t,false,vel);
        disegna(assestamento(s.carta,t)*dist,ok);
      }
      raf=requestAnimationFrame(frame);
    }
    timer=setTimeout(chiudi,stabile?durata*2.5+550:durata+550);
    raf=requestAnimationFrame(frame);
  }
  return {anteprima,attraversa,anticipa,inizia,trascina,posa,annulla,preparaAudio,
    get attiva(){return !!(sessione || attesa || ponte)},
    get frazione(){return attesa?.frazione || sessione?.frazione||0},
    chiudi(){annulla();audio.chiudi();gl.getExtension("WEBGL_lose_context")?.loseContext()}
  };
}
