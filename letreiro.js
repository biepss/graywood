// O nome do Vesper no alto da ficha dele, sóbrio como uma inscrição (o usuário pediu um tom sério, sem enfeite):
//   - letra romana (Cinzel, a dos títulos do site) em cinza, a cor dele, como entalhada em pedra e iluminada de cima;
//   - rachaduras finas, as fissuras da pele na forma desperta; só perto do Hellsing há um resto de brasa nelas;
//   - no fim, o "Hellsing" em gótica, queimando baixo (chamas.js).
// O texto de verdade continua por baixo. Quem pediu menos movimento no aparelho vê tudo parado.

import { palavraEmChamas, palavraViva } from './chamas.js?v=166';

const LUAR = `precision highp float;
varying vec2 v; uniform sampler2D texto; uniform float t; uniform vec2 em;
float acaso(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ruido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(acaso(i),acaso(i+vec2(1,0)),f.x),mix(acaso(i+vec2(0,1)),acaso(i+vec2(1,1)),f.x),f.y);}
float nuvem(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ruido(p);p=p*2.03+17.;a*=.5;}return s;}
// A distância até a rachadura mais próxima: a divisa entre pedaços irregulares.
float rachadura(vec2 p){
  p+=(vec2(ruido(p*2.3),ruido(p*2.3+9.))-.5)*.55;
  vec2 i=floor(p),f=fract(p); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(acaso(i+g),acaso(i+g+41.));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}
  return b-a;
}
void main(){
  vec2 q=v/em; float L=1./em.x;                  // a posição e a largura, em alturas de letra
  float letra=texture2D(texto,v).r, halo=texture2D(texto,v).b;
  float perto=smoothstep(L-3.4,L-.4,q.x);        // quanto mais perto da chama, mais morna a pedra
  // Cinza de pedra: a luz vem de cima, e a beirada da letra é entalhada.
  float relevo=texture2D(texto,v+vec2(.014,-.014)*em).r-texture2D(texto,v+vec2(-.014,.014)*em).r;
  vec3 cinza=mix(vec3(.56,.55,.60),vec3(.90,.89,.91),smoothstep(.35,1.2,q.y))*(.93+.12*nuvem(q*vec2(6.,5.)))+relevo*.16;
  cinza=mix(cinza,cinza*vec3(.90,.74,.66),perto*.7);
  // As rachaduras.
  float onde=smoothstep(.52-perto*.10,.64-perto*.08,nuvem(q*1.15+3.));
  float r=rachadura(q*2.1), corte=smoothstep(.06,.02,r)*onde;
  cinza=mix(cinza,vec3(.16,.14,.17),corte*.7);
  cinza+=vec3(.75,.20,.06)*smoothstep(.035,.01,r)*onde*perto*(.55+.25*sin(t*.8));
  vec3 cor=mix(vec3(0.),cinza,letra); float alfa=max(letra,halo*.22);   // em volta, só uma sombra
  float borda=smoothstep(0.,.03,v.x)*smoothstep(1.,.97,v.x)*smoothstep(1.,.86,v.y)*smoothstep(0.,.08,v.y);
  gl_FragColor=vec4(min(cor,vec3(1.))*borda,clamp(alfa,0.,1.)*borda);
}`;

export function letreiroDoVesper(nome, sobrenome) {
  const palavra = palavraViva(nome, { classe: 'em-chamas do-luar', cor: LUAR, nitidez: 2, folga: { cima: .4, lado: .3, baixo: .2 } });
  const chama = palavraEmChamas(sobrenome);
  const raiz = document.createElement('span');
  raiz.className = 'letreiro';
  raiz.append(palavra, ' ', chama);
  return raiz;
}
