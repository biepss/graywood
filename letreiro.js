// O nome do Vesper no alto da ficha dele, com uma letra só dele, tirada do que a ficha conta:
//   - cinza e crepúsculo (a cor e a hora dele): letras de cinza ao luar, com veio de madeira (Graywood);
//   - as fissuras da pele na forma desperta: rachaduras com brasa por dentro, mais acesas perto do Hellsing;
//   - os olhos: os dois "o" de Graywood. Ele está de frente para quem lê: o direito (verde) vem primeiro, o esquerdo
//     (vermelho) depois. Seguem o mouse; sem mouse, seguem a mariposa;
//   - a epígrafe: a mariposa que não deixa de seguir a chama ronda o "Hellsing", que queima no fim (chamas.js).
// O texto de verdade continua por baixo. Quem pediu menos movimento no aparelho vê tudo parado.

import { palavraEmChamas, palavraViva } from './chamas.js?v=160';

const LUAR = `precision highp float;
varying vec2 v; uniform sampler2D texto; uniform float t; uniform vec2 em; uniform vec4 olhoA, olhoB; uniform vec4 olhar; uniform vec2 aberto;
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
// Um olho no vão da letra: rgb = a cor, a = quanto cobre. o = centro, raio na horizontal e na vertical.
vec4 olho(vec2 q,vec4 o,vec2 mira,float abre,vec3 claro,vec3 escuro){
  vec2 d=(q-o.xy)/o.zw; float dentro=smoothstep(1.,.86,length(d));
  float palpebra=smoothstep(0.,.16,abre*.80*(1.-d.x*d.x*.85)-abs(d.y+.06));
  vec2 i=(q-o.xy-mira*o.zw*.30)/min(o.z,o.w); float r=length(i), ang=atan(i.y,i.x);
  float fio=.72+.5*ruido(vec2(ang*5.,r*3.))*smoothstep(.2,.5,r);
  vec3 iris=mix(claro,escuro,smoothstep(.34,.74,r))*fio;
  float pupila=.27+.045*sin(t*.7)+.02*sin(t*2.3);
  vec3 c=mix(vec3(.012,.01,.018),iris,smoothstep(pupila-.05,pupila+.05,r));
  c=mix(c,vec3(.03,.022,.035),smoothstep(.70,.80,r));
  c+=vec3(1.)*smoothstep(.13,.04,length(i-vec2(-.24,.28)))*.7;
  c=mix(vec3(.02,.015,.025),c,palpebra);          // a pálpebra é a sombra do vão
  return vec4(c,dentro*(.55+.45*palpebra));
}
void main(){
  vec2 q=v/em; float L=1./em.x;                  // a posição e a largura, em alturas de letra
  float letra=texture2D(texto,v).r, halo=texture2D(texto,v).b;
  float perto=smoothstep(L-4.6,L-.4,q.x);        // quanto mais perto da chama, mais chamuscada
  // Cinza ao luar: claro em cima, crepúsculo embaixo, com relevo de coisa entalhada e o veio da madeira.
  float alto=smoothstep(.45,1.3,q.y);
  float relevo=texture2D(texto,v+vec2(.016,-.016)*em).r-texture2D(texto,v+vec2(-.016,.016)*em).r;
  float veio=nuvem(vec2(q.x*11.+nuvem(q*1.6)*3.,q.y*1.5));
  vec3 cinza=mix(vec3(.60,.57,.67),vec3(.95,.94,.97),alto)*(.82+.30*veio)+relevo*vec3(.22,.22,.28);
  // O luar passa devagar pelo nome.
  float onda=q.x-mod(t*1.5,L+9.)+3.+q.y*.5; cinza+=vec3(.26,.28,.36)*exp(-onda*onda*1.6);
  cinza=mix(cinza,cinza*vec3(.66,.47,.42)+vec3(.07,.012,0.),perto*.75);
  // As fissuras: a borda escura e a brasa no fundo, pulsando como respiração.
  float onde=smoothstep(.46-perto*.24,.60-perto*.2,nuvem(q*1.15+3.));
  float r=rachadura(q*2.5), corte=smoothstep(.10,.045,r)*onde, fundo=smoothstep(.05,.012,r)*onde;
  float pulsa=.55+.45*sin(t*1.1-q.x*.8);
  cinza=mix(cinza,vec3(.07,.035,.05),corte*.85);
  cinza+=vec3(1.,.20,.06)*fundo*(.45+.55*pulsa)*(.6+perto*.8);
  // Em volta, um brilho frio que esquenta perto da chama.
  vec3 cor=mix(vec3(.20,.21,.36),vec3(.42,.09,.03),perto)*halo*.26; float alfa=halo*.16;
  cor=mix(cor,cinza,letra); alfa=max(alfa,letra);
  // Os olhos.
  vec4 a=olho(q,olhoA,olhar.xy,aberto.x,vec3(.50,.66,.36),vec3(.08,.22,.13)), b=olho(q,olhoB,olhar.zw,aberto.y,vec3(.86,.11,.08),vec3(.26,.0,.02));
  vec4 o=a.a>b.a?a:b; o.a*=1.-letra;
  cor=mix(cor,o.rgb,o.a); alfa=max(alfa,o.a);
  cor+=vec3(.75,.05,.03)*exp(-dot((q-olhoB.xy)/olhoB.zw,(q-olhoB.xy)/olhoB.zw)*.9)*.12*aberto.y;
  // O que nasce do sonho se desfaz em pontos de luz: poeira que se solta das letras e sobe.
  float po=0.;
  for(int k=0;k<2;k++){
    float fk=float(k); vec2 g=vec2(q.x*(2.6+fk*1.9)+sin(q.y*2.+t*.5+fk*2.)*.25,q.y*2.1-t*(.16+fk*.09)), c=floor(g), f=fract(g)-.5;
    float s=acaso(c+fk*31.); f+=vec2(s-.5,acaso(c+7.)-.5)*.6;
    po+=step(.66,s)*smoothstep(.075,.0,length(f*vec2(1.,1.2)))*(.5+.5*sin(t*1.6+s*40.));
  }
  po*=smoothstep(.02,.3,texture2D(texto,v-vec2(0.,.28)*em).b+halo)*(1.-letra)*(1.-o.a);
  cor+=mix(vec3(.78,.82,1.),vec3(1.,.6,.3),perto)*po; alfa=max(alfa,po*.8);
  float borda=smoothstep(0.,.03,v.x)*smoothstep(1.,.97,v.x)*smoothstep(1.,.86,v.y)*smoothstep(0.,.08,v.y);
  gl_FragColor=vec4(min(cor,vec3(1.))*borda,clamp(alfa,0.,1.)*borda);
}`;

const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const entre = (v, a, b) => Math.min(b, Math.max(a, v));

export function letreiroDoVesper(nome, sobrenome) {
  // Para onde os olhos miram, em pixels da janela: { x, y, ate } do mouse e a mariposa.
  const cena = { mouse: null, mariposa: null };
  const palavra = palavraViva(nome, { classe: 'em-chamas do-luar', cor: LUAR, traco: .03, nitidez: 2, folga: { cima: .6, lado: .4, baixo: .3 }, preparar: (gl, prog) => olhos(gl, prog, nome, cena) });
  const chama = palavraEmChamas(sobrenome);
  const raiz = document.createElement('span');
  raiz.className = 'letreiro';
  raiz.append(palavra, ' ', chama);
  requestAnimationFrame(() => { if (raiz.isConnected) soltarMariposa(raiz, palavra, chama, cena); });
  return raiz;
}

// Os dois "o" seguidos do nome viram olhos. Se um dia o nome não tiver "oo", as letras ficam sem eles.
function olhos(gl, prog, nome, cena) {
  const lugar = k => gl.getUniformLocation(prog, k), u = { a: lugar('olhoA'), b: lugar('olhoB'), olhar: lugar('olhar'), aberto: lugar('aberto') };
  const onde = nome.indexOf('oo'), quieto = parado(), centros = [];
  let caixa = null, mira = [0, 0, 0, 0], pisca = performance.now() + 2500, em = 1;
  return {
    medir(c, m) {
      em = parseFloat(getComputedStyle(m.letras).fontSize); caixa = m.letras; centros.length = 0;
      const o = c.measureText('o'), sobe = o.actualBoundingBoxAscent, desce = o.actualBoundingBoxDescent;
      [onde, onde + 1].forEach((i, n) => {
        if (onde < 0) { gl.uniform4f(n ? u.b : u.a, -9, -9, .01, .01); return; }
        const x = c.measureText(nome.slice(0, i + 1)).width - o.width + (o.actualBoundingBoxRight - o.actualBoundingBoxLeft) / 2;
        const y = m.y - (sobe - desce) / 2;
        centros.push({ x: x / m.em, y: (y - m.y) / m.em, base: 0 });
        // o vão da letra ocupa uns três quintos da largura dela e quatro quintos da altura
        gl.uniform4f(n ? u.b : u.a, (m.x + x) / m.em, (m.altura - y) / m.em, (o.actualBoundingBoxRight + o.actualBoundingBoxLeft) / m.em * .335, (sobe + desce) / m.em * .40);
      });
    },
    quadro(gl, agora) {
      let abre = 1;
      if (!quieto) {
        const f = agora - pisca;                     // piscada: fecha rápido, abre um pouco mais devagar
        if (f > 0) abre = f < 90 ? 1 - f / 90 : f < 260 ? (f - 90) / 170 : 1;
        if (f > 260) pisca = agora + (Math.random() < .18 ? 120 : 2800 + Math.random() * 5200);
        const alvo = cena.mouse && agora < cena.mouse.ate ? cena.mouse : cena.mariposa;
        if (alvo && caixa && centros.length) {
          const r = caixa.getBoundingClientRect();
          centros.forEach((o, n) => {
            const dx = alvo.x - (r.left + o.x * em), dy = alvo.y - (r.top + r.height * .55), d = Math.hypot(dx, dy) || 1, forca = Math.min(1, d / (em * 1.6));
            mira[n * 2] += (dx / d * forca - mira[n * 2]) * .14;
            mira[n * 2 + 1] += (-dy / d * forca - mira[n * 2 + 1]) * .14;
          });
        }
      }
      gl.uniform4f(u.olhar, ...mira);
      gl.uniform2f(u.aberto, abre, abre);
    },
  };
}

// ---------- A mariposa ----------
// Pousa nas letras, abre e fecha as asas, e volta sempre para a chama; chega perto demais, se assusta e recua.
function soltarMariposa(raiz, palavra, chama, cena) {
  const tela = document.createElement('canvas'), g = tela.getContext('2d');
  tela.setAttribute('aria-hidden', 'true');
  raiz.append(tela);
  let em = 40, w = 0, a = 0, k = 1, fogo = { x: 0, y: 0, w: 1 };
  const F = { cima: 1.1, lado: .8, baixo: .6 };          // o quanto a tela dela passa do nome, em alturas de letra
  function medir() {
    em = parseFloat(getComputedStyle(raiz).fontSize); w = raiz.offsetWidth; a = raiz.offsetHeight; k = Math.min(devicePixelRatio || 1, 2);
    const L = w + 2 * F.lado * em, A = a + (F.cima + F.baixo) * em;
    Object.assign(tela.style, { left: `${-F.lado * em}px`, top: `${-F.cima * em}px`, width: `${L}px`, height: `${A}px` });
    tela.width = Math.round(L * k); tela.height = Math.round(A * k);
    fogo = { x: chama.offsetLeft / em, w: chama.offsetWidth / em, y: chama.offsetTop / em };
  }
  // Tudo em alturas de letra, a partir do canto do nome.
  const largura = () => w / em, m = { x: 0, y: -.4, vx: 0, vy: 0, rumo: 0, asa: 0, quente: 0 };
  let plano = null, ate = 0;
  const sorteio = (x, y) => x + Math.random() * (y - x);
  function decidir(agora, qual) {
    const n = palavra.offsetWidth / em;
    qual = qual || (Math.random() < .55 ? 'chama' : Math.random() < .6 ? 'pousar' : 'passear');
    if (qual === 'chama') { plano = { qual, x: fogo.x + sorteio(.1, .9) * fogo.w, y: sorteio(-.25, .1) }; ate = agora + sorteio(2600, 5200); }
    else if (qual === 'pousar') { plano = { qual, x: sorteio(n * .3, n * .98), y: .12 }; ate = agora + sorteio(6000, 10000); }
    else if (qual === 'recuar') { plano = { qual, x: Math.max(0, m.x - sorteio(1.6, 4)), y: sorteio(-.7, -.2) }; ate = agora + 1500; }
    else { plano = { qual, x: sorteio(0, largura()), y: sorteio(-.7, .9) }; ate = agora + sorteio(1800, 3600); }
  }
  function voar(agora, dt) {
    if (!plano || agora > ate) decidir(agora, plano?.qual === 'chama' ? (Math.random() < .5 ? 'recuar' : 'pousar') : null);
    const dx = plano.x - m.x, dy = plano.y - m.y, d = Math.hypot(dx, dy);
    if (plano.qual === 'pousar' && (d < .09 || m.pousada)) {
      m.pousada = true; m.vx = m.vy = 0; m.x += dx * .2; m.y += dy * .2;
      m.asa = .62 + .36 * Math.sin(agora * .0021); m.rumo += (.25 - m.rumo) * .06;
    } else {
      m.pousada = false;
      const t = agora * .001, torto = plano.qual === 'pousar' ? Math.min(1, d) : 1;
      const ax = dx * 3.2 + (Math.sin(t * 5.1) + Math.sin(t * 8.7 + 1)) * 2.6 * torto, ay = dy * 4.2 + (Math.sin(t * 6.3 + 2) + Math.sin(t * 11.1)) * 3.2 * torto;
      m.vx += ax * dt; m.vy += ay * dt;
      const freio = Math.exp(-dt * 2.6); m.vx *= freio; m.vy *= freio;
      const v = Math.hypot(m.vx, m.vy); if (v > 3.4) { m.vx *= 3.4 / v; m.vy *= 3.4 / v; }
      m.x += m.vx * dt; m.y += m.vy * dt;
      m.asa = .18 + .82 * Math.abs(Math.sin(agora * .021));
      m.rumo += (entre(m.vx * .42, -1.1, 1.1) - m.rumo) * .12;
    }
    m.x = entre(m.x, -F.lado + .3, largura() + F.lado - .3); m.y = entre(m.y, -F.cima + .3, a / em + F.baixo - .3);
    const calor = entre(1 - Math.hypot(Math.max(fogo.x - m.x, 0, m.x - fogo.x - fogo.w), Math.max(-.2 - m.y, 0)) / 1.3, 0, 1);
    m.quente += (calor - m.quente) * .1;
  }
  // As asas: um lado só, espelhado; x vai do corpo para fora. As de cima são largas e caídas para trás, como as de mariposa.
  const asaDeCima = new Path2D('M.02,-.13 C.20,-.22 .50,-.30 .78,-.27 C.84,-.25 .82,-.17 .76,-.10 C.74,-.02 .66,.03 .60,.10 C.52,.13 .46,.19 .36,.18 C.22,.17 .08,.10 .02,.04 Z');
  const asaDeBaixo = new Path2D('M.02,-.02 C.20,.06 .40,.14 .50,.20 C.50,.28 .43,.32 .39,.38 C.31,.40 .25,.46 .17,.42 C.09,.36 .04,.22 .02,.12 Z');
  const faixas = new Path2D('M.60,-.27 C.56,-.14 .52,-.02 .38,.17 M.44,-.26 C.40,-.14 .34,0 .22,.14 M.70,-.25 C.67,-.14 .62,-.02 .54,.10');
  const faixaDeBaixo = new Path2D('M.45,.20 C.37,.28 .28,.34 .15,.38');
  function desenhar() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, tela.width, tela.height);
    const t = em * k, q = m.quente, cor = (de, para) => `rgb(${de.map((v, i) => Math.round(v + (para[i] - v) * q)).join(',')})`;
    g.setTransform(t, 0, 0, t, (m.x + F.lado) * t, (m.y + F.cima) * t);
    // o reflexo da chama nela
    const luz = g.createRadialGradient(0, 0, 0, 0, 0, .6);
    luz.addColorStop(0, q > .05 ? `rgba(255,120,45,${.26 * q})` : 'rgba(190,190,235,.08)'); luz.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = luz; g.fillRect(-.7, -.7, 1.4, 1.4);
    g.rotate(m.rumo); g.scale(.60, .60); g.lineCap = 'round';
    for (const lado of [-1, 1]) {
      g.save(); g.scale(lado * m.asa, 1);
      // do corpo escuro para a ponta clara, com a beirada escura
      const pano = (perto, longe, pertoQ, longeQ) => { const d = g.createLinearGradient(0, 0, .78, -.05); d.addColorStop(0, cor(perto, pertoQ)); d.addColorStop(.55, cor(longe, longeQ)); d.addColorStop(1, cor(perto, pertoQ)); return d; };
      g.lineWidth = .028; g.strokeStyle = cor([52, 46, 60], [96, 32, 14]);
      g.fillStyle = pano([104, 96, 108], [158, 149, 160], [150, 74, 38], [226, 140, 84]); g.fill(asaDeBaixo); g.stroke(asaDeBaixo);
      g.fillStyle = pano([112, 103, 114], [196, 188, 196], [168, 84, 42], [250, 182, 118]); g.fill(asaDeCima); g.stroke(asaDeCima);
      g.lineWidth = .026; g.strokeStyle = cor([84, 75, 90], [130, 56, 26]); g.stroke(faixas); g.stroke(faixaDeBaixo);
      // o desenho das asas repete os olhos dele: um verde, um vermelho
      g.fillStyle = '#16121a'; g.beginPath(); g.arc(.46, -.10, .072, 0, 7); g.fill();
      g.fillStyle = lado < 0 ? '#7fa765' : '#c93327'; g.beginPath(); g.arc(.46, -.10, .040, 0, 7); g.fill();
      g.restore();
      // as antenas, em pluma
      g.strokeStyle = cor([140, 131, 144], [226, 146, 92]); g.lineWidth = .02; g.beginPath();
      g.moveTo(lado * .03, -.21); g.quadraticCurveTo(lado * .10, -.36, lado * .25, -.40);
      for (const [x, y] of [[.08, -.30], [.13, -.345], [.19, -.38]]) { g.moveTo(lado * x, y); g.lineTo(lado * (x + .055), y + .045); }
      g.stroke();
    }
    // o corpo peludo
    g.fillStyle = cor([92, 83, 96], [134, 66, 36]); g.beginPath(); g.ellipse(0, .10, .065, .22, 0, 0, 7); g.fill();
    g.strokeStyle = cor([140, 131, 142], [206, 120, 72]); g.lineWidth = .022; g.beginPath();
    for (const y of [.08, .15, .22]) { g.moveTo(-.045, y); g.lineTo(.045, y); }
    g.stroke();
    g.fillStyle = cor([184, 175, 185], [240, 172, 116]); g.beginPath(); g.ellipse(0, -.09, .095, .12, 0, 0, 7); g.fill();
    g.fillStyle = cor([112, 103, 114], [160, 84, 46]); g.beginPath(); g.ellipse(0, -.20, .055, .05, 0, 0, 7); g.fill();
  }

  let laco = 0, antes = performance.now(), visto = true;
  function rodar(agora) {
    laco = 0;
    if (!raiz.isConnected) { recolher(); return; }
    voar(agora, Math.min(.05, (agora - antes) / 1000)); antes = agora;
    const r = raiz.getBoundingClientRect(); cena.mariposa = { x: r.left + m.x * em, y: r.top + m.y * em };
    desenhar(); seguir();
  }
  function seguir() { if (!laco && visto) laco = requestAnimationFrame(rodar); }
  // O mouse chama os olhos dele; perto demais, espanta a mariposa.
  function mouse(e) {
    if (!raiz.isConnected) { recolher(); return; }
    if (e.pointerType !== 'mouse') return;
    cena.mouse = { x: e.clientX, y: e.clientY, ate: performance.now() + 2500 };
    if (cena.mariposa && Math.hypot(e.clientX - cena.mariposa.x, e.clientY - cena.mariposa.y) < em * .55 && plano?.qual !== 'recuar') { m.pousada = false; m.vy = -2.4; decidir(performance.now(), 'recuar'); }
  }
  const olho = new IntersectionObserver(es => {
    if (!raiz.isConnected) { recolher(); return; }
    visto = es.at(-1).isIntersecting; if (visto) { antes = performance.now(); seguir(); }
  });
  const quieta = parado();
  const regua = new ResizeObserver(() => { if (!raiz.isConnected) return; medir(); if (quieta) desenhar(); });
  function recolher() { cancelAnimationFrame(laco); laco = 0; visto = false; olho.disconnect(); regua.disconnect(); removeEventListener('pointermove', mouse); }
  medir();
  m.x = largura() * .45; m.y = -.5;
  regua.observe(raiz);
  if (quieta) { m.x = fogo.x - .25; m.y = .05; m.asa = .9; m.quente = .6; desenhar(); return; }
  addEventListener('pointermove', mouse, { passive: true });
  olho.observe(raiz); decidir(performance.now(), 'chama'); seguir();
}
