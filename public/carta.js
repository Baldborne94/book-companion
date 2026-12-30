import { carte, sezione, avanzamento } from "./carta-fisica.js";

import { fogli, cilindro, bordo, presaDito, assestamento, mano } from "./carta-cilindro.js";

import { creaFruscio } from "./carta-audio.js";

// Banco di lettura indipendente. Le quattro aperture sono preparate una volta.
const pages = [
  ["La prima volta che il mare bussò alla porta, Elia stava aggiustando la lancetta dei minuti. Tre colpi precisi, una pausa, altri due. Era il segnale con cui suo padre, tornando dalla pesca, chiedeva di accendere il lume.",
   "Posò le pinze sul panno verde. Dalla finestra della torre vedeva il porto, le reti distese sulla ghiaia e, oltre il molo, una distesa di sabbia lucida. La marea si era ritirata fino alle isole.",
   "Qualcuno bussò di nuovo."],
  ["Scese i centosette gradini contando ad alta voce, come faceva da bambino. In fondo alla scala il vento passava sotto la soglia e portava con sé un odore di alghe e di ferro.",
   "Quando aprì, trovò una barca. La prua urtava piano contro la pietra, sospinta da una lingua d’acqua sottile come un nastro. Sul banco di poppa, al posto dei remi, c’era un libro rilegato in pelle azzurra.",
   "Elia riconobbe subito il piccolo nodo di rame che teneva insieme le pagine. Lo aveva fatto lui, con un pezzo di filo rubato al laboratorio, la sera prima che suo padre partisse per l’ultima volta.",
   "«Se lo stringi così», gli aveva detto il vecchio, «nessuna corrente potrà scioglierlo.»"],
  ["Il libro si aprì da solo. Tra due fogli gonfi di sale, una carta del porto mostrava le case una per una. Al posto della torre, una mano paziente aveva disegnato un occhio chiuso.",
   "Elia passò il pollice sulla linea della costa. La carta era tiepida. Sotto il suo dito una strada sottile cominciò a farsi largo tra le onde dipinte, fino a un punto che sulla vera riva non esisteva.",
   "Alzò gli occhi. Nella sabbia bagnata correva adesso un sentiero di pietre bianche.",
   "Dalla piazza arrivò il rintocco delle sei. Avrebbe dovuto essere il primo di sei colpi uguali. Il secondo, però, non arrivò."],
  ["Per un istante pensò alla lancetta rimasta sul tavolo, ai denti della ruota che aveva lasciato scoperti. Poi vide un gabbiano immobile sopra il tetto della dogana. Anche il fumo dei camini si era fermato.",
   "Solo l’acqua continuava a muoversi.",
   "Si mise il libro sotto il braccio e seguì le pietre. Passò accanto alle chiglie delle barche e ai pali neri del vecchio pontile. Oltre le ultime reti trovò una scala che scendeva nella sabbia.",
   "Su ogni gradino era incisa una data. Si chinò a leggere la prima. Era quella mattina. La seconda era il giorno prima. La terza ancora un giorno più indietro."],
  ["La scala scendeva a spirale. A ogni giro, dalle pareti di madreperla, gli giungeva un suono familiare. La risata del fornaio. La campana della scuola. Il ticchettio di una sveglia che aveva riparato molti anni prima.",
   "Quando sentì cantare suo padre, si fermò.",
   "Era una canzone breve, di quelle che i pescatori ripetono per tenere il ritmo dei remi. Elia conosceva la seconda voce. La intonò piano e la parete davanti a lui si aprì.",
   "Dall’altra parte c’era il laboratorio della torre, con la finestra spalancata sulla luce di una sera d’estate."],
  ["Suo padre sedeva al banco. Con due dita reggeva una matassa di rame mentre un bambino, chino sul libro azzurro, si sforzava di chiudere un nodo.",
   "Elia rimase sulla soglia. Per anni aveva cercato di ricordare le ultime parole del vecchio. Adesso che poteva ascoltarle di nuovo, scoprì di voler restare ancora un poco in quel silenzio.",
   "Il bambino tirò il filo. Il padre sorrise.",
   "Poi, prima di parlare, alzò gli occhi verso la porta. Con la mano libera fece un piccolo gesto, quello con cui indicava al figlio la strada per tornare a casa quando si faceva buio."],
  ["Elia chiuse il libro. La luce si raccolse in una riga sottile lungo il taglio delle pagine e si spense. Sotto i suoi piedi la scala cominciò a riempirsi d’acqua.",
   "Risalì senza correre. Riconobbe le voci una dopo l’altra, e quando raggiunse l’ultimo gradino il cielo sopra il porto era di nuovo attraversato dal volo dei gabbiani.",
   "Il secondo rintocco della campana si sparse sui tetti.",
   "La barca aspettava ancora davanti alla torre. Elia depose il libro sul banco di poppa, sciolse la cima e diede alla prua una spinta leggera."],
  ["Al sesto rintocco il mare aveva ripreso il suo posto. Della strada bianca restava una sola pietra, piccola e rotonda, incastrata fra i ciottoli della soglia.",
   "Elia la raccolse e salì al laboratorio. Rimise la lancetta al suo posto, caricò il meccanismo e posò la pietra sul panno verde, vicino alle pinze.",
   "Quella sera accese il lume un poco prima del solito.",
   "Molto lontano, là dove l’ultima luce del giorno si confondeva con l’acqua, qualcuno rispose con tre lampi brevi. Una pausa. Altri due."]
];

const $ = id => document.getElementById(id);
const sixth = document.documentElement.dataset.prova==="6";
const v6 = () => sixth && $("mode").value==="v6";
const fruscio = sixth ? creaFruscio($("fruscio"),$("volume")) : null;
const fifth = sixth || document.documentElement.dataset.prova==="5";
const v5 = () => v6() || fifth && $("mode").value==="v5";
const fourth = fifth || document.documentElement.dataset.prova==="4";
const v4 = () => v5() || fourth && $("mode").value==="v4";
const vecchieCarte = { "1":carte.romanzo, "0.62":carte.classica, "0.20":carte.pergamena };
const materiale = () => (v5()?fogli:vecchieCarte)[$("paper").value];
const third = fourth || document.documentElement.dataset.prova==="3";
const v3 = () => v4() || third && $("mode").value==="v3";
const demo = third || document.documentElement.dataset.prova==="2";
const real = () => v3() || demo && $("mode").value==="v2";
const canvas = document.querySelector("canvas");
const gl = canvas.getContext("webgl2", {antialias:true, alpha:true});
if (!gl) {
  $("book").textContent = "Per la prova serve WebGL 2. Apri questa pagina in Chrome con accelerazione grafica.";
  $("book").style.color = "#35271d";
  throw Error("WebGL 2 non disponibile");
}
const anisotropy=third && gl.getExtension("EXT_texture_filter_anisotropic");
const W = 1152, H = 1344;
function spread(i) {
  const paper = document.createElement("canvas");
  paper.width = 2*W; paper.height = H;
  const g = paper.getContext("2d");
  for (let side=0; side<2; side++) {
    g.save();
    g.translate(side*W,0);
    const n = 2*i+side;
    const bg = g.createLinearGradient(0,0,W,H);
    bg.addColorStop(0,"#fff9ee"); bg.addColorStop(1,"#f5ecd9");
    g.fillStyle = bg; g.fillRect(0,0,W,H);
    g.textAlign="center"; g.fillStyle="#846136"; g.font="26px Georgia, serif";
    g.fillText(side ? "L A   T O R R E" : "I L   C U S T O D E   D E L L E   M A R E E",W/2,69);
    g.fillRect(100,96,W-200,1);
    let y=171;
    if (!n) {
      g.font="italic 74px Georgia,serif"; g.fillStyle="#462d23";
      g.fillText("Il custode delle maree",W/2,239);
      g.fillStyle="#997139"; g.font="40px serif"; g.fillText("—  ✧  —",W/2,329); y=438;
    }
    g.textAlign="left"; g.fillStyle="#342a25";
    const size = n ? 40 : 43;
    g.font=size+"px Georgia, 'Times New Roman', serif";
    for (const para of pages[n]) {
      let line="";
      for (const word of para.split(" ")) {
        const test=line ? line+" "+word : word;
        if (g.measureText(test).width>W-210) {
          g.fillText(line,105,y); y+=size*1.35; line=word;
        } else line=test;
      }
      g.fillText(line,105,y); y+=size*1.35+18;
    }
    if(y>1260) console.warn("Testo lungo",n+1,y);
    g.textAlign="center"; g.fillStyle="#856740"; g.font="31px Georgia,serif";
    g.fillText(String(n+1),W/2,H-50);
    g.restore();
  }
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paper);
  if(third) gl.generateMipmap(gl.TEXTURE_2D);
  if(anisotropy) gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
    Math.min(4,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,third ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
}
const books=[0,1,2,3].map(spread);
const program=gl.createProgram();
function shader(type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,"#version 300 es\nprecision highp float;\n"+source);
  gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
}
const uniforms = `
uniform float t, dir, tilt;
uniform highp int layer, theme;
uniform bool curved, quarta, quinta, sesta;
uniform float residuo;
uniform float flex;
const float pi=3.14159265;
const float radius=.19;
float startArc(float v){
  return 1.-(1.+pi*radius)*t + tilt*(v-.5)*sin(pi*t);
}
// Integrale del vettore tangente lungo il foglio, senza stirare il testo.
vec2 arco(float u,float a){
  float k=clamp((u-a)/radius,0.,pi);
  return vec2(min(u,a)+radius*sin(k)-max(0.,u-a-pi*radius),radius*(1.-cos(k)));
}
`;
shader(gl.VERTEX_SHADER,uniforms+`
layout(location=0) in vec2 uv;
uniform vec4 rows[33];
out vec2 st;
out float angle, lift;
out vec3 shadowData;
out float bordoLibero, altezzaPiega;

// Ogni sezione mantiene la propria lunghezza. La differenza fra i raggi
// alle due estremità del dorso fa partire la piega dall'angolo afferrato.
vec2 bent(float u,float base,float k,float straight,float tail){
  float rest=min(u,straight);
  float fine=max(0.,u-(1.-tail));
  u-=rest+fine;
  vec2 flatEnd=fine*vec2(cos(base+k),sin(base+k));
  k/=1.-straight-tail;
  float halfArc=.5*u*k;
  float chord=halfArc<.0001 ? u : u*sin(halfArc)/halfArc;
  return flatEnd+rest*vec2(cos(base),sin(base))+chord*vec2(cos(base+halfArc),sin(base+halfArc));
}
void main(){
  st=uv;
  vec2 p=uv*2.-1.;
  angle=0.; lift=0.;
  shadowData=vec3(0.); bordoLibero=0.; altezzaPiega=0.;
  if(curved && (layer==1 || layer==0)){
    float corner=clamp(tilt*2.,-1.,1.);
    float bias=corner*(.5-uv.y);
    float phase=clamp(t-.34*max(0.,-bias)*(1.-t)+.34*max(0.,bias)*t,0.,1.);
    float straight=min(.95,pow(max(0.,1.-phase*2.35),2.));
    float middle=pi*phase;
    float k=1.84*min(middle,pi-middle)*(.79-.40*bias);
    float base=middle-k*.5, tail=0.;
    if(flex>0.){
      vec4 section=rows[int(uv.y*32.+.5)];
      base=section.x; k=section.y; straight=section.z; tail=section.w;
    }
    float crest=straight+(1.-straight-tail)*clamp((pi*.5-base)/max(.0001,k),0.,1.);
    vec2 high=bent(crest,base,k,straight,tail);
    vec2 edge=bent(1.,base,k,straight,tail);
    if(quinta && base+k<pi*.5) high=edge;
    altezzaPiega=high.y;
    bordoLibero=edge.x;
    shadowData=vec3(min(0.,edge.x),high.x,edge.y);
    if(layer==1){
      vec2 v=bent(uv.x,base,k,straight,tail);
      lift=v.y;
      angle=base+k*clamp((uv.x-straight)/(1.-straight-tail),0.,1.);
      p.x=dir*v.x;
      if(quinta) {
        float onda=sin(pi*uv.x);
        lift+=residuo*onda;
        angle+=residuo*pi*cos(pi*uv.x)*cos(angle);
        p.y+=lift*(.026*p.y+.020*corner*flex+.006*onda);
      } else if(quarta) {
        // Il lembo vicino al dito si solleva, il dorso resta fisso.
        p.y+=lift*(.017*p.y+.028*corner*flex+.019*flex*sin(pi*uv.x));
      } else if(flex>0.) {
        p.y+=lift*(.009*p.y+.018*corner+.012*flex*sin(pi*uv.x));
      } else p.y+=lift*(.011*p.y+.023*corner);
    }
  } else if(layer==1){
    float a=startArc(uv.y);
    vec2 v=arco(uv.x,a)-arco(0.,a);
    angle=clamp((uv.x-a)/radius,0.,pi);
    lift=v.y;
    p.x=dir*v.x;
    p.y+=lift*(.13*p.y-.48*tilt);
  } else if(layer==2){
    float r=-dir*t*.14;
    p=mat2(cos(r),sin(r),-sin(r),cos(r))*p*(1.-.08*t);
    p.x-=dir*2.15*t;
  }
  if(sesta){
    // I due fogli a riposo risalgono ai lati della cucitura. Lo stesso
    // profilo viene applicato alla pagina mobile in apertura e in posa.
    float u=layer==1 ? uv.x : abs(p.x);
    float d=u*11.;
    float riposo=layer==1 ? 1.-smoothstep(.0,.32,lift) : 1.;
    float rilievo=riposo*(.048*d*exp(1.-d)-.024*exp(-2.*d));
    p.y+=rilievo*p.y*.32;
    if(layer==1){
      float fase=pi*uv.x;
      float vibrazione=sin(2.*pi*uv.y+fase-5.*t);
      float amp=.009*flex*sin(pi*t)*sin(fase);
      lift+=amp*vibrazione;
      p.y+=amp*.36*vibrazione;
      angle+=amp*pi*cos(2.*pi*uv.y+fase-5.*t)*cos(angle);
      lift+=rilievo*.08;
    }
  }
  gl_Position=vec4(p.x/1.10,-p.y/1.16,layer==1 ? -lift : layer==2 ? 0. : .6,1.);
}`);
shader(gl.FRAGMENT_SHADER,uniforms+`
uniform sampler2D prima, dopo;
in vec2 st;
in float angle, lift;
in vec3 shadowData;
in float bordoLibero, altezzaPiega;
out vec4 color;
vec3 carta(vec3 c){
  if(theme==1) c*=vec3(1.,.907,.775);
  if(theme==2){
    float ink=1.-smoothstep(.21,.82,dot(c,vec3(.3,.59,.11)));
    c=mix(vec3(.134,.127,.154)*(.68+.36*c.r),vec3(.855,.809,.728),ink);
  }
  return c;
}
float dorso(float x){
  if(sesta){
    float d=abs(x);
    return 1.-.26*exp(-d*170.)-.13*exp(-d*31.)+.022*exp(-abs(d-.11)*24.);
  }
  if(curved){
    float d=abs(x);
    return 1.-.17*exp(-d*105.)-.115*exp(-d*23.)+.025*exp(-abs(d-.07)*31.);
  }
  return 1.-.19*exp(-abs(x)*43.)-.10*exp(-abs(x)*12.)+.032*exp(-abs(abs(x)-.105)*18.);
}
void main(){
  float x=st.x*2.-1.;
  vec3 c;
  if(layer==1){
    float u=.5*dir*st.x;
    bool front=angle<pi*.5;
    // Derivate continue anche dove fronte e retro condividono un pixel.
    vec2 recto=vec2(.5+u,st.y), verso=vec2(.5-u,st.y);
    vec2 dx=dFdx(recto), dy=dFdy(recto);
    if(sesta){
      // Usa un livello più dettagliato della texture sul piano leggibile.
      // Al profilo mantieni il filtro antialias per le lettere di taglio.
      float scala=mix(1.,.69,smoothstep(.08,.52,abs(cos(angle))));
      dx*=scala;
      dy*=scala;
    }
    c=carta(front ? textureGrad(prima,recto,dx,dy).rgb
                  : textureGrad(dopo,verso,dx*vec2(-1.,1.),dy*vec2(-1.,1.)).rgb);
    float curva=sin(angle);
    float luce=1.-.26*curva+.13*sin(2.*angle)*dir+.10*lift;
    if(curved){
      float graz=1.-abs(cos(angle));
      luce=1.-.19*graz+.115*dir*sin(2.*angle)+.065*lift;
      luce+=.08*exp(-32.*pow(abs(angle-1.08),2.))*sin(pi*t);
    }
    if(quinta){
      float taglio=sesta ? 1.-smoothstep(.025,.19,abs(cos(angle))) :
                          1.-smoothstep(.10,.48,abs(cos(angle)));
      if(sesta){
        // Rafforza i bordi dell'inchiostro senza bruciare la carta.
        float l=dot(c,vec3(.30,.59,.11));
        float tratto=smoothstep(.15,.43,l)*(1.-smoothstep(.55,.89,l));
        c+=.13*tratto*(l-.55)*smoothstep(.16,.42,abs(cos(angle)))*sin(pi*t);
      }
      float bordo=smoothstep(.994-.003*(1.-flex),1.,st.x)*sin(pi*t);
      float curvaLocale=sin(angle);
      luce=1.-.16*curvaLocale*curvaLocale+.041*dir*sin(2.*angle)-.023*lift;
      c=mix(c,carta(vec3(.96,.935,.88)),.95*taglio);
      if(theme==2) c+=vec3(.20,.18,.16)*(bordo+.21*taglio+.12*lift);
      else luce-=.14*bordo;
    } else if(quarta){
      // Carta opaca. Limita la banda chiara e attenua le righe compresse
      // sul profilo senza schiarire la pagina nel tema notte.
      float taglio=1.-smoothstep(.06,.41,abs(cos(angle)));
      float bordo=smoothstep(.993-.004*(1.-flex),1.,st.x)*sin(pi*t);
      float piega=sin(angle);
      luce=1.-.21*piega*piega+.038*dir*sin(2.*angle)-.028*lift;
      c=mix(c,carta(vec3(.94,.91,.85)),.92*taglio);
      if(theme==2) c+=vec3(.08,.071,.056)*bordo;
      else luce-=.18*bordo;
    } else if(flex>0.){
      // Riduci il contrasto dove le righe diventano quasi di taglio.
      float edge=1.-smoothstep(.035,.31,abs(cos(angle)));
      float roll=sin(angle);
      luce=1.-.145*roll*roll+.048*dir*sin(2.*angle)+.024*lift;
      if(theme!=2) luce=min(luce,1.012);
      c=mix(c,carta(vec3(.985,.965,.92)),.78*edge);
      float rim=smoothstep(.988,1.,st.x)*sin(pi*t);
      float sheen=exp(-19.*pow(abs(angle-1.28),2.))*sin(pi*t);
      c+=(theme==2 ? .11 : .012)*(rim+.36*sheen);
    }
    c*=luce*mix(dorso(st.x),1.,smoothstep(0.,.16,lift));
  } else {
    bool nuova=layer==3 || (layer==0 && dir*x>0.);
    c=carta((nuova ? texture(dopo,st) : texture(prima,st)).rgb)*dorso(x);
    if(layer==0 && curved){
      float h=shadowData.z;
      float projected=dir*x+.085*h*dir;
      float d=max(0.,max(projected-shadowData.y,shadowData.x-projected));
      float softness=.008+.215*h;
      float ambient=.23*exp(-d/softness);
      float contact=.29*(1.-h)*exp(-d/(.009+.052*h));
      if(quinta){
        // Una sorgente laterale proietta l'ombra del bordo e della
        // piega a distanze diverse. A contatto l'ombra si restringe.
        float z=altezzaPiega+residuo;
        float punta=dir*bordoLibero-.094*h;
        float cima=dir*shadowData.y-.094*z;
        float fuori=max(0.,max(min(punta,cima)-x,x-max(punta,cima)));
        float quota=mix(h,z,clamp(abs(x-punta)/max(.001,abs(cima-punta)),0.,1.));
        ambient=(theme==2?.43:.24)*exp(-fuori/(.008+.16*quota))*(1.-.31*quota);
        contact=.32*(1.-h)*exp(-abs(x-punta)/(.004+.049*h));
      } else if(quarta){
        float dist=abs(dir*x-bordoLibero);
        float penumbra=.007+.135*h;
        ambient=(theme==2?.40:.22)*exp(-d/penumbra);
        contact=.36*(1.-h)*exp(-dist/(.004+.052*h));
      } else if(flex>0.){
        float penumbra=.006+.12*h;
        float contactEdge=abs(dir*x-shadowData.x);
        ambient=(theme==2?.39:.18)*exp(-d/penumbra);
        contact=.31*(1.-h)*exp(-contactEdge/(.005+.065*h));
      }
      c*=1.-smoothstep(0.,.11,h)*(ambient+contact);
    } else if(layer==0){
      float a=startArc(st.y);
      float bordo=arco(clamp(a+pi*radius*.5,0.,1.),a).x-arco(0.,a).x;
      float punta=arco(1.,a).x-arco(0.,a).x;
      float amp=sin(pi*t);
      float d=max(0.,max(dir*x-bordo,punta-dir*x));
      c*=1.-amp*.29*exp(-d/(.012+.115*amp));
    }
  }
  if(curved){
    vec2 coord=sesta ? (layer==1 ? vec2(st.x*.5,st.y) : vec2(abs(st.x-.5),st.y)) : st;
    vec2 fibre=floor(coord*vec2(2304.,1344.));
    float grain=fract(52.982*fract(dot(fibre,vec2(.06711,.005837))));
    if(sesta){
      // Grana solidale al foglio, attenuata sull'inchiostro.
      vec2 fibra=floor(coord*vec2(940.,1160.));
      float grana=fract(52.982*fract(dot(fibra,vec2(.06711,.005837))));
      float fondo=theme==2 ? 1.-smoothstep(.18,.44,c.g) : smoothstep(.47,.80,c.g);
      c+=((grain-.5)*.021+(grana-.5)*.020)*fondo*(theme==2?.45:1.);
    } else c+=(grain-.5)*(theme==2?.009:.019);
  }
  color=vec4(c,1.);
}`);
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
gl.enable(gl.DEPTH_TEST);
const loc=name=>gl.getUniformLocation(program,name);
const u6=loc("sesta");
const uq=loc("quarta"), u5=loc("quinta"), uriposo=loc("residuo");
let residuo=0;
const uf=loc("flex"), ur=loc("rows[0]"), rows=new Float32Array(33*4);
const uc=loc("curved"), uth=loc("theme");
const ut=loc("t"), ud=loc("dir"), ua=loc("tilt"), ul=loc("layer");
gl.uniform1i(loc("dopo"),1);
const vertices=[], indices=[], nx=112, ny=32;
for(let y=0;y<=ny;y++) for(let x=0;x<=nx;x++){
  vertices.push(x/nx,y/ny);
  const a=y*(nx+1)+x, b=a+nx+1;
  if(x<nx && y<ny) indices.push(a,b,a+1,a+1,b,b+1);
}
function buffer(target,data){
  gl.bindBuffer(target,gl.createBuffer());
  gl.bufferData(target,data,gl.STATIC_DRAW);
}
buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
function paint(layer){
  gl.uniform1i(ul,layer);
  gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
}
let current=0, dir=1, progress=0, tilt=0, drag=null, animating=false;
const book=$("book"), stage=$("stage");
const valid=d=>current+d>=0 && current+d<books.length;
// Il gesto e il disegno usano le stesse sezioni. A t=0 e t=1 la torsione
// sparisce a tutte le altezze, anche quando si afferra un angolo.
function section(t,v,flex){
  if(v5()) return cilindro(materiale(),t,v,tilt);
  if(v4()) return sezione(materiale(),t,v,tilt);
  const grip=Math.max(-1,Math.min(1,tilt*2));
  const bow=(.5-v)*grip*(.48+.32*flex)+.10*flex*Math.sin(Math.PI*v);
  const phase=t+bow*t*(1-t)*.94;
  const middle=Math.PI*phase;
  const k=(.93+1.22*flex)*Math.sin(middle)*(1-.12*bow);
  const straight=.58*Math.max(0,1-2.2*phase)**3;
  return [middle-k*.5,k,straight];
}
function follow(distance,v){
  const flex=Number($("paper").value);
  let lo=0, hi=1;
  for(let i=0;i<14;i++){
    const t=(lo+hi)/2;
    const row=section(t,v,flex);
    const [base,k,straight]=row;
    const chord=k<.0001 ? 1 : Math.sin(k*.5)/(k*.5);
    const x=v5()?bordo(row):straight*Math.cos(base)+(1-straight)*chord*Math.cos(base+k*.5);
    if(x>1-2*distance) lo=t;
    else hi=t;
  }
  return (lo+hi)/2;
}
function draw(){
  const flex=v3()?Number($("paper").value):0;
  gl.uniform1i(u6,v6()?1:0);
  gl.uniform1i(uq,v4()?1:0);
  gl.uniform1i(u5,v5()?1:0);
  gl.uniform1f(uriposo,residuo);
  gl.uniform1f(uf,flex);
  if(flex && progress){
    for(let i=0;i<=ny;i++){
      rows[4*i+3]=0;
      rows.set(section(progress,i/ny,flex),i*4);
    }
    gl.uniform4fv(ur,rows);
  }
  if(third){
    const stack=(current+dir*progress)/(books.length-1);
    book.style.setProperty("--left",(2+8*stack)+"px");
    book.style.setProperty("--right",(10-8*stack)+"px");
  }
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,books[current]);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,books[current+dir]||books[current]);
  gl.uniform1i(uc,real()?1:0);
  gl.uniform1i(uth,demo?$("theme").selectedIndex:0);
  gl.uniform1f(ut,progress); gl.uniform1f(ud,dir); gl.uniform1f(ua,tilt);
  if(!progress) paint(2);
  else if(demo ? $("mode").value==="swipe" : $("mode").selectedIndex===1){paint(3);paint(2)}
  else {paint(0);paint(1)}
}
function size(){
  const w=Math.min(stage.clientWidth,stage.clientHeight*2*W/H)*(demo ? .955 : 1);
  book.style.width=w+"px";book.style.height=w*H/(2*W)+"px";
  const ratio=Math.min(2,devicePixelRatio);
  canvas.width=Math.round(canvas.clientWidth*ratio);canvas.height=Math.round(canvas.clientHeight*ratio);
  gl.viewport(0,0,canvas.width,canvas.height);draw();
}
new ResizeObserver(size).observe(stage);
function controls(){
  $("count").textContent=(current*2+1)+" – "+(current*2+2)+" / 8";
  $("prev").disabled=!valid(-1);
  $("next").disabled=!valid(1);
}
controls();
let hideTimer;
function toolsVisible(show){
  if(!demo) return;
  clearTimeout(hideTimer);
  document.body.classList.toggle("quiet",!show);
  if(show) hideTimer=setTimeout(()=>toolsVisible(false),5200);
}
if(demo){
  toolsVisible(true);
  let pregiata=false;
  for(const id of ["mode","theme","speed","full",...(third?["paper"]:[])]){
    $(id).onchange=()=>{
      if(sixth && id==="mode"){
        $("fruscio").hidden=$("volume").hidden=!v6();
      }
      if(fifth && !sixth && id==="mode"){
        const paper=$("paper");
        if(!v5()){
          pregiata=paper.value==="0.82";
          if(pregiata) paper.value="0.62";
        } else if(pregiata) paper.value="0.82";
        paper.querySelector('[value="0.82"]').disabled=!v5();
      }
      if(id==="paper") pregiata=false;
      if(third) $("paper").disabled=!v3();
      document.body.classList.toggle("dark",$("theme").selectedIndex===2);
      toolsVisible(true);
      draw();
    };
  }
  for(const bar of document.querySelectorAll("header,footer")){
    bar.addEventListener("pointerdown",()=>clearTimeout(hideTimer));
    bar.addEventListener("pointerup",()=>toolsVisible(true));
    bar.addEventListener("focusin",()=>toolsVisible(true));
  }
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape" || e.key==="Tab") toolsVisible(true);
  });
}

// Inversa della proiezione del bordo alla quota di presa.
function progressAt(fraction,v){
  const bias=Math.max(-1,Math.min(1,2*tilt))*(.5-v);
  let lo=0, hi=1;
  for(let i=0;i<13;i++){
    const t=(lo+hi)*.5;
    const phase=t-.34*Math.max(0,-bias)*(1-t)+.34*Math.max(0,bias)*t;
    const angle=Math.PI*Math.max(0,Math.min(1,phase));
    const a=.92*Math.min(angle,Math.PI-angle)*(.79-.40*bias);
    const straight=Math.min(.95,Math.max(0,1-phase*2.35)**2);
    const x=straight*Math.cos(angle-a)+(1-straight)*Math.cos(angle)*(a<.0001 ? 1 : Math.sin(a)/a);
    if(x>1-2*fraction) lo=t;
    else hi=t;
  }
  return (lo+hi)*.5;
}
let automaticTurns=0;
function settle(end, slancio=0){
  const from=progress, distance=Math.abs(end-from);
  const carta=v4()?materiale():null;
  const duration=(carta?.tempo ?? 1)*Number($("speed").value)*(v3() && distance>0 ? .18+.82*Math.sqrt(distance) : Math.sqrt(distance));
  if(demo){
    toolsVisible(false);
    document.body.classList.add("turning");
  }
  const auto=v3() && from===0 && end===1;
  if(auto && v6()) fruscio.inizia();
  const startTilt=tilt;
  const variation=auto ? .022*Math.sin(++automaticTurns*2.4) : 0;
  let start=auto ? undefined : performance.now();
  animating=true;
  function step(now){
    start ??= now;
    const t=duration ? Math.min(1,Math.max(0,(now-start)/duration)) : 1;
    if(v5()){
      const accompagna=1-t*t*(3-2*t);
      tilt=(auto ? (startTilt+variation)*(1+.18*Math.sin(Math.PI*t)) : startTilt)*accompagna;
      residuo=assestamento(carta,t)*distance;
    } else if(carta){
      const carico=auto ? (startTilt+variation)*(1+.22*Math.sin(Math.PI*t)) : startTilt;
      tilt=carico*(1-t*t*(3-2*t));
    } else if(auto){
      // Prima si alza il lembo, poi la torsione si scarica verso il dorso.
      tilt=(startTilt+variation)*(1.24-.66*t);
    }
    const ease=carta ? avanzamento(carta,t,auto,slancio) : v3()
      ? (from===0 ? t*(.95+.65*t-.60*t*t) : 1-(1-t)**1.72)
      : real()
      ? (from===0 ? t*t*(3-2*t) : 1-(1-t)**2)
      : from===0 ? t*t*(3-2*t) : 1-(1-t)**3;
    progress=from+(end-from)*ease;
    if(v5() && auto && t>0 && t<1){
      const quota=.5-startTilt*(1-.64*t);
      progress=follow(mano(carta,t),quota);
    }
    if(v6()) fruscio.segui(progress,end===1,Number($("paper").value));
    if(t<1) requestAnimationFrame(step);
    else {
      if(end) current+=dir;
      progress=0; residuo=0; animating=false;controls();
      if(demo) document.body.classList.remove("turning");
    }
    draw();
  }
  requestAnimationFrame(step);
}
function turn(d){
  if(animating || drag || !valid(d)) return;
  dir=d;tilt=v4() ? -.43 : v3() ? -.32 : -.24;settle(1);
}
$("prev").onclick=()=>turn(-1);
$("next").onclick=()=>turn(1);
$("full").onclick=async()=>{
  if(document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
document.addEventListener("fullscreenchange",()=> $("full").setAttribute("aria-label",document.fullscreenElement?"Esci da schermo intero":"Schermo intero"));
document.addEventListener("keydown",e=>{
  if(e.target.tagName==="SELECT" || e.target.tagName==="INPUT") return;
  if(e.key==="ArrowRight") turn(1);
  if(e.key==="ArrowLeft") turn(-1);
});
// Il telecomando può toccare anche il margine esterno al canvas.
const surface=third ? stage : canvas;
surface.onpointerdown=e=>{
  if(animating || drag || !e.isPrimary || e.button!==0) return;
  const r=book.getBoundingClientRect();
  const x=(e.clientX-r.left)/r.width;
  if(demo && Math.abs(x-.5)<.15){
    toolsVisible(document.body.classList.contains("quiet"));
    return;
  }
  dir=x>.5?1:-1;
  if(!valid(dir)){toolsVisible(true);return;}
  if(v6()) fruscio.inizia();
  surface.setPointerCapture(e.pointerId);
  drag={samples:[{at:e.timeStamp,dx:0}],id:e.pointerId,x:e.clientX,y:e.clientY,r,max:0,edge:demo || Math.abs(x-.5)>.20};
  tilt=.5-(e.clientY-r.top)/r.height;
};
function move(e){
  if(!drag || drag.id!==e.pointerId) return;
  const dx=dir*(drag.x-e.clientX);
  drag.max=Math.max(drag.max,Math.abs(dx),Math.abs(e.clientY-drag.y));
  if(drag.max<6) return;
  if(demo) toolsVisible(false);
  const v=Math.min(1,Math.max(0,(drag.y-drag.r.top)/drag.r.height));
  tilt=Math.max(-.48,Math.min(.48,(.5-v)*.68+(drag.y-e.clientY)/drag.r.height*.55));
  if(v5()) tilt=presaDito(v,(drag.y-e.clientY)/drag.r.height);
  else if(real()) tilt=Math.max(-.49,Math.min(.49,(.5-v)*1.12+(drag.y-e.clientY)/drag.r.height*.22));
  const fraction=Math.max(0,Math.min(1,dx/drag.r.width));
  if(real()){
    drag.fraction=fraction;
    drag.samples=drag.samples.filter(sample=>e.timeStamp-sample.at<105);
    drag.samples.push({at:e.timeStamp,dx});
  }
  progress=fraction;
  if(v3() && fraction>0 && fraction<1) progress=follow(fraction,v);
  else if(real() && fraction>0 && fraction<1) progress=progressAt(fraction,v);
  else if((demo ? $("mode").value==="v1" : $("mode").selectedIndex===0) && fraction>0 && fraction<1){
    // Inverti la proiezione dell’arco alla quota del dito.
    let lo=0, hi=1;
    for(let i=0;i<12;i++){
      const t=(lo+hi)/2, r=.19, a=1-(1+Math.PI*r)*t+tilt*(v-.5)*Math.sin(Math.PI*t);
      const x=u=>Math.min(u,a)+r*Math.sin(Math.max(0,Math.min(Math.PI,(u-a)/r)))-Math.max(0,u-a-Math.PI*r);
      if(x(1)-x(0)>1-2*fraction) lo=t;
      else hi=t;
    }
    progress=(lo+hi)/2;
  }
  if(v6()) fruscio.segui(progress,false,Number($("paper").value));
  draw();
}
surface.onpointermove=move;
function release(e){
  if(!drag || drag.id!==e.pointerId) return;
  if(e.type==="pointerup") move(e);
  const tap=drag.max<6 && drag.edge;
  if(v4() && tap) tilt=tilt>.18 ? .43 : -.43;
  else if(v3() && tap) tilt=Math.abs(tilt)<.18 ? -.32 : Math.sign(tilt)*.39;
  else if(real() && tap && Math.abs(tilt)<.06) tilt=-.21;
  let complete=progress>.40, slancio=0;
  if(real() && !tap){
    const first=drag.samples[0], last=drag.samples.at(-1);
    const speed=(last.dx-first.dx)/Math.max(16,last.at-first.at);
    const distance=drag.fraction || 0;
    complete=distance>.40 || (distance>.08 && speed>.62);
    if(speed<-.5 && distance<.62) complete=false;
    slancio=(complete ? speed : -speed)*.65;
  }
  drag=null;
  settle(e.type==="pointerup" && (tap || complete) ? 1 : 0, slancio);
}
surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=release;
if(third){
  // Alcuni dispositivi di accessibilità inviano solo click. Il normale
  // click dopo pointerup arriva mentre settle è già in corso.
  document.addEventListener("click",e=>{
    if(e.target.closest("header,footer") || animating || drag) return;
    const x=e.clientX/window.innerWidth;
    if(x<.32 || x>.68) turn(x>.5 ? 1 : -1);
  });
}
canvas.onwebglcontextrestored=()=>location.reload();
