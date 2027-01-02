import { piega, superficie } from "./carta-piega.js";

// La stessa superficie genera sia il foglio a due facce sia la sagoma
// della sua ombra vista dalla luce in alto a sinistra.
const vertice=`#version 300 es
precision highp float;
layout(location=0) in vec3 xyz;
layout(location=1) in vec2 normale;
layout(location=2) in vec2 uv;
uniform int strato;
uniform float dir, altezza;
out vec2 st, n;
out float quota;
void main(){
  st=uv;
  quota=xyz.z;
  n=normale;
  vec2 p=vec2(dir*xyz.x,1.-2.*xyz.y);
  if(strato==0) p+=quota*vec2(.136,-.17/altezza);
  if(strato==1) p=vec2(uv.x*2.-1.,1.-uv.y*2.);
  gl_Position=vec4(p,strato==2 ? -quota : .7,1.);
}`;

// V7.1: coordinate locali immutabili. La piega usa gli stessi parametri
// della funzione superficie usata dalla presa, con la trigonometria per vertice.
const veloce=`#version 300 es
precision highp float;
layout(location=2) in vec2 uv;
uniform int strato;
uniform vec4 asse, curva, raccordi;
uniform float angolo;
uniform bool progressiva;
uniform float dir, altezza;
out vec2 st,n;
out float quota;
out vec2 margine;
vec3 punto(float u){
  float d=max(0.,asse.x*u+asse.y*(uv.y-step(0.,asse.y))*altezza-curva.x);
  float l=min(d,curva.y);
  float a=curva.z*l/curva.y;
  float r=curva.w;
  vec2 origine=vec2(0.);
  if(progressiva){
    // Stessi centri di superficie(). Un solo seno e coseno per vertice.
    float f=l/curva.y;
    bool centro=f>.25 && f<.75;
    bool fine=f>=.75;
    a=curva.z*(centro ? 1.2*f-.1 : .8*f+(fine ? .2 : 0.));
    r/=centro ? 1.2 : .8;
    origine=centro ? raccordi.xy : fine ? raccordi.zw : vec2(0.);
  }
  float ca=cos(a),sa=sin(a);
  float delta=curva.z>.000001 ? origine.x+r*sa+(d-l)*ca-d : 0.;
  float z=origine.y+r*(progressiva && ca>.5 ? sa*sa/(1.+ca) : 1.-ca)+(d-l)*sa;
  float x=u+asse.x*delta;
  n=vec2(asse.z*ca-asse.w*asse.x*sa,asse.w*ca+asse.z*asse.x*sa);
  vec3 posizione=vec3(asse.z*x-asse.w*z,uv.y+asse.y*delta/altezza,max(0.,asse.w*x+asse.z*z));
  if(progressiva){
    float q=max(0.,1.-4.*(1.-u)-5.*min(uv.y,1.-uv.y)*altezza);
    posizione.xz+=angolo*q*q*n.x*vec2(-n.y,n.x);
  }
  return posizione;
}
void main(){
  st=uv;
  vec3 p=punto(strato==1?1.:uv.x);
  quota=p.z;
  margine=p.xz;
  if(strato==1)gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,.7,1.);
  else gl_Position=vec4(dir*p.x,1.-2.*p.y,-quota,1.);
}`;

const frammento=`#version 300 es
precision highp float;
precision highp int;
in vec2 st, n;
in float quota;
#ifdef FLUIDA
in vec2 margine;
#endif
uniform sampler2D prima, dopo, sagoma;
uniform int strato;
uniform float dir, fase, costa;
uniform bool notte, leggera, neutra, progressiva, continua;
// Intensità dell’ombra, modellazione, riflesso e luce sul taglio.
uniform vec4 luceCarta;
out vec4 colore;
float cucitura(float u){
  float d=u*costa;
  return .21*exp(-d*.33)+.145*exp(-d*.066);
}
void main(){
  if(strato==3){
    colore=vec4(0.,0.,smoothstep(0.,.04,quota),1.);
    return;
  }
  if(strato==0){
    // Occultamento a contatto e penombra hanno raggi diversi.
    float opacita=smoothstep(0.,.065,quota);
    colore=vec4(opacita*exp(-quota*5.),opacita,0.,1.);
    return;
  }
  if(strato==1){
    float x=2.*st.x-1.;
#ifdef FLUIDA
    // Una penombra per sezione, senza render target o mipmap per frame.
    float h=margine.y;
    float bordo=dir*margine.x+.12*h;
    float d=abs(x-bordo);
    float ombra=0.;
    if(luceCarta.x==0.)ombra=leggera ? .19*smoothstep(.0,.08,h)*(1.-smoothstep(0.,.04+.18*h,d)) : smoothstep(.0,.08,h)*(.22*exp(-d/(.012+.16*h))+
      .17*(1.-h)*exp(-d/(.006+.04*h)));
    if(luceCarta.x>0.){
      // La luce arriva da sinistra. Il contatto segue il margine reale,
      // la penombra si sposta verso destra e si allarga con il sollevamento.
      float pixel=1./costa;
      float dist=abs(x-dir*margine.x);
      float vicino=1.-smoothstep(0.,2.*pixel+.006+.031*h,dist);
      float raggio=.024+.205*h;
      float diffusa=1.-smoothstep(0.,raggio,d);
      float contatto=(leggera ? .17 : .29)*vicino*(1.-smoothstep(.0,.32,h));
      float sfondo=diffusa*(.21-.115*min(h,1.));
      if(progressiva){
        // Sotto il lembo la luce resta occlusa anche a mezza altezza.
        // La fascia si dissolve prima del contatto e dopo il sollevamento.
        float sotto=1.-smoothstep(0.,.014+.092*h,dist);
        float intensita=(1.-smoothstep(.15,.83,h))*(leggera ? .065 : .135);
        sfondo+=sotto*intensita;
      }
      ombra=luceCarta.x*smoothstep(.0,.045,h)*(contatto+sfondo);
    }
#else
    vec2 q=vec2(st.x,1.-st.y);
    float contatto=textureLod(sagoma,q,1.).r;
    // Un secondo passaggio verticale dà una luce di riempimento
    // morbida anche al margine opposto alla proiezione della luce.
    vec2 morbida=textureLod(sagoma,q,3.8).gb;
    float ombra=(.20*contatto+.16*morbida.x+.18*morbida.y)*smoothstep(0.,.075,min(fase,1.-fase));
#endif
    if(neutra)ombra*=continua ? .69 : .58;
    // L'altra metà del libro resta HTML con la sua ombra CSS.
    if(dir*x<0.){colore=vec4(0.,0.,0.,ombra);return;}
    vec3 pagina=texture(dopo,st).rgb;
    colore=vec4(pagina*(1.-ombra)*(1.-cucitura(abs(x))),1.);
    return;
  }
  // Nessun salto di livello della texture dove il recto diventa verso.
  vec2 fronte=vec2(.5+.5*dir*st.x,st.y);
  float scala=mix(1.,.66,smoothstep(.12,.59,abs(n.x)));
  // Proteggi i tratti sottili sulle zone quasi piane. Sulla piega
  // resta il filtraggio anisotropico per evitare sfarfallio.
  if(progressiva)scala=mix(scala,continua ? .55 : .60,smoothstep(.55,.95,abs(n.x)));
  vec2 dx=dFdx(fronte)*scala,dy=dFdy(fronte)*scala;
  vec2 specchio=vec2(-1.,1.);
  vec3 carta=n.x>=0. ? textureGrad(prima,fronte,dx,dy).rgb
                      : textureGrad(dopo,vec2(1.-fronte.x,st.y),dx*specchio,dy*specchio).rgb;
  float curvatura=1.-abs(n.x);
  float luce=1.-.20*curvatura+.085*n.y*n.x*dir+.035*quota;
  float filo=smoothstep(.996,1.,st.x)*smoothstep(0.,.05,quota);
  luce*=1.-cucitura(st.x)*(1.-smoothstep(.0,.45,quota+sin(3.14159265*fase)));
  if(luceCarta.x>0.){
    // Luce sul lato rivolto alla sorgente. Il riflesso resta sul foglio,
    // con un limite sul nero e senza campionare due volte i caratteri.
    float sollevata=smoothstep(0.,.07,quota);
    float radente=max(0.,dir*n.x*n.y*2.);
    float lucido=radente*radente;
    float bordo=1.-smoothstep(0.,max(fwidth(st.x)*1.3,1./costa),1.-st.x);
    float illuminazione=1.-luceCarta.y*curvatura+.045*luceCarta.y*quota;
    float dorso=1.-cucitura(st.x)*(1.-smoothstep(0.,.45,quota+sin(3.14159265*fase)));
    luce=illuminazione*dorso;
    carta+=sollevata*(luceCarta.z*lucido*lucido+luceCarta.w*bordo)*(1.-carta);
  }else if(neutra){
    // Nessuna luce colorata nel fondo scuro. Il bordo sottile e la
    // penombra separano il lembo senza schiarire la pagina OLED.
    luce=mix(1.,luce,.23+.77*(1.-smoothstep(.0,.08,st.x)));
    carta+=vec3(.035*filo);
  }else if(notte) carta+=vec3(.11,.095,.075)*(.74*filo+.42*curvatura+.13*quota);
  else luce-=.12*filo;
  colore=vec4(carta*luce,1.);
}`;

const luci={
  paper:[1,.245,.068,.17],
  sepia:[.92,.22,.076,.19],
  grove:[.95,.23,.06,.16],
  night:[.75,.105,.015,.052],
  oled:[.64,.075,0,.033],
};
const classica=[0,0,0,0];

export function creaMotoreV7(gl,fluida=false){
  const programma=gl.createProgram();
  function compila(tipo,codice){
    const sh=gl.createShader(tipo);
    gl.shaderSource(sh,codice);
    gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(programma,sh);
    gl.deleteShader(sh);
  }
  compila(gl.VERTEX_SHADER,fluida?veloce:vertice);
  compila(gl.FRAGMENT_SHADER,fluida?frammento.replace("#version 300 es","#version 300 es\n#define FLUIDA"):frammento);
  gl.linkProgram(programma);
  if(!gl.getProgramParameter(programma,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(programma));
  gl.useProgram(programma);
  const u=Object.fromEntries(["continua","progressiva","raccordi","angolo","luceCarta","neutra","leggera","asse","curva","strato","fase","dir","altezza","notte","costa","prima","dopo","sagoma"]
    .map(k=>[k,gl.getUniformLocation(programma,k)]));
  gl.uniform1i(u.prima,0);gl.uniform1i(u.dopo,1);gl.uniform1i(u.sagoma,2);

  const nx=112,ny=32,passo=7;
  const punti=new Float32Array((nx+1)*(ny+1)*passo), indici=[];
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    const a=y*(nx+1)+x, b=a+nx+1;
    punti[a*passo+5]=x/nx;punti[a*passo+6]=y/ny;
    if(x<nx && y<ny)indici.push(a,b,a+1,a+1,b,b+1);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indici),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  if(fluida)gl.bufferData(gl.ARRAY_BUFFER,punti,gl.STATIC_DRAW);
  else gl.bufferData(gl.ARRAY_BUFFER,punti.byteLength,gl.DYNAMIC_DRAW);
  for(const [slot,n,offset] of [[0,3,0],[1,2,3],[2,2,5]]){
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,n,gl.FLOAT,false,passo*4,offset*4);
  }

  const w=384,h=240;
  let ombra,buffer;
  if(!fluida){
    ombra=gl.createTexture();buffer=gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,ombra);
    gl.texStorage2D(gl.TEXTURE_2D,9,gl.RGBA8,w,h);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,ombra,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Ombra non disponibile");
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  function dipingi(strato){
    gl.uniform1i(u.strato,strato);
    gl.drawElements(gl.TRIANGLES,indici.length,gl.UNSIGNED_SHORT,0);
  }
  return function disegna({t,tilt,flex,dir,altezza,notte,box,ritorno,misura,neutra,morbida,tema,progressiva,continua}){
    const p=piega(t,tilt,flex,altezza,ritorno,morbida,progressiva);
    gl.uniform1i(u.continua,continua?1:0);
    gl.uniform1i(u.progressiva,progressiva?1:0);
    if(progressiva){
      gl.uniform4f(u.raccordi,p.x1,p.z1,p.x2,p.z2);
      gl.uniform1f(u.angolo,p.angolo);
    }
    gl.uniform4fv(u.luceCarta,morbida ? (luci[tema] || luci.paper) : classica);
    if(fluida){
      gl.uniform1i(u.neutra,neutra?1:0);
      gl.uniform1i(u.leggera,misura?.leggera?1:0);
      gl.uniform4f(u.asse,p.c,p.s,p.cb,p.sb);
      gl.uniform4f(u.curva,p.inizio,p.larghezza,p.arco,p.arco>1e-6?p.larghezza/p.arco:0);
    }else{
      for(let i=0;i<punti.length;i+=passo)superficie(p,punti[i+5],punti[i+6],punti,i);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,punti);
    }
    gl.uniform1f(u.fase,t);gl.uniform1f(u.dir,dir);
    gl.uniform1f(u.altezza,altezza);gl.uniform1f(u.costa,box.width*.5);
    gl.uniform1i(u.notte,notte?1:0);

    if(!fluida){
      gl.activeTexture(gl.TEXTURE2);
      gl.uniform1i(u.sagoma,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
      gl.viewport(0,0,w,h);
      gl.disable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);gl.blendEquation(gl.MAX);
      dipingi(0);dipingi(3);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.bindTexture(gl.TEXTURE_2D,ombra);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(u.sagoma,2);
    }
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    dipingi(1);dipingi(2);
  };
}
