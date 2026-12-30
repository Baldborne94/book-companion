import { creaMotore } from "./carta-webgl.js";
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
const { u6,uq,u5,uriposo,uf,ur,rows,uc,uth,ut,ud,ua,ny,paint }=creaMotore(gl);
let residuo=0;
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
