// La stessa mesh e gli stessi shader per i prototipi e il lettore EPUB.
export function creaMotore(gl, epub=false){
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
uniform bool epub;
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
        float movimento=epub ? smoothstep(0.,.20,min(t,1.-t)) : 1.;
        p.y+=movimento*lift*(.026*p.y+.020*corner*flex+.006*onda);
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
    // Nel lettore le righe a riposo combaciano con il testo HTML.
    p.y+=rilievo*p.y*.32*(epub ? sin(pi*t) : 1.);
    if(layer==1){
      float fase=pi*uv.x;
      float vibrazione=sin(2.*pi*uv.y+fase-5.*t);
      float amp=.009*flex*sin(pi*t)*sin(fase);
      lift+=amp*vibrazione;
      p.y+=amp*.36*vibrazione;
      angle+=amp*pi*cos(2.*pi*uv.y+fase-5.*t)*cos(angle);
      if(epub){
        // Solo sul lembo libero. Dipende dalla corsa, così resta immobile
        // quando il dito si ferma e si riavvolge se il gesto si inverte.
        float lembo=smoothstep(.72,1.,uv.x);
        float flessione=.009*flex*flex*lembo*sin(pi*t)*sin(pi*t)
                       *sin(4.*pi*t+2.4*uv.y);
        p.y+=flessione;
        lift+=flessione*.6;
      }
      lift+=rilievo*.08;
    }
  }
  gl_Position=vec4(epub?p.x:p.x/1.10,epub?-p.y:-p.y/1.16,layer==1 ? -lift : layer==2 ? 0. : .6,1.);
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
  if(theme==2 && !epub){
    float ink=1.-smoothstep(.21,.82,dot(c,vec3(.3,.59,.11)));
    c=mix(vec3(.134,.127,.154)*(.68+.36*c.r),vec3(.855,.809,.728),ink);
  }
  return c;
}
float dorso(float x){
  // Il lettore ha già un dorso CSS sopra la tela.
  if(epub)return 1.-.085*exp(-abs(x)*85.)*sin(pi*t);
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
        if(epub){
          // Penombra sotto il lembo sollevato, più stretta vicino al piano.
          float quotaBordo=clamp(h,0.,1.);
          float penombra=.012+.105*quotaBordo;
          float distanza=(x-punta)/penombra;
          ambient+=(theme==2?.07:.115)*quotaBordo*exp(-distanza*distanza);
        }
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
      float ombra=smoothstep(0.,.11,h)*(ambient+contact);
      // Sul lato fermo del lettore lasciamo in vista l'HTML originale.
      if(epub && dir*x<0.){color=vec4(0.,0.,0.,ombra);return;}
      c*=1.-ombra;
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
gl.uniform1i(loc("epub"),epub?1:0);
return { u6,uq,u5,uriposo,uf,ur,rows,uc,uth,ut,ud,ua,ny,paint };
}
