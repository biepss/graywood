// A passagem: a névoa clara do mapa do Sonhar (azul-acinzentada, como a da hora azul) entra pelos dois lados (v130,
// pedido do usuário: nada de vermelho e azul), as duas frentes se chocam no meio,
// brigam, viram um redemoinho, e a névoa se rasga no centro, abrindo um buraco para o outro lado.
//
// A fumaça é filmagem de verdade (fundo/sonhar/nevoa.mp4, do Mixkit, uso livre), em cinza. Na placa de vídeo ela
// ganha a cor da névoa do mapa e se enrola como ela, redemoinhos a torcem,
// e se fazem o choque, o redemoinho e o rasgo, cuja beira é a própria fumaça. Na entrada, pedaços do céu do outro
// lado vazam pela névoa com as cores trocadas, como uma falha, e se derretem até assentar. Sem placa de vídeo (ou
// para quem pede menos movimento), a passagem vira um simples escurecer e clarear.

const VERSAO = 'v=109';
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- O vídeo da fumaça, baixado antes da hora ----------
let filmes = null;
function criarFilme(nome) {
  const v = document.createElement('video');
  v.muted = v.defaultMuted = v.playsInline = true;
  v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  v.preload = 'auto';
  v.src = `fundo/sonhar/${nome}.mp4?${VERSAO}`;
  return v;
}
export function aquecer() {
  if (!filmes && !poucoMovimento.matches) filmes = { fumo: criarFilme('nevoa') };
  return filmes;
}

// ---------- O desenho ----------
const VERTICE = 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const FRAGMENTO = `
precision highp float;
varying vec2 v;
uniform sampler2D uFumo, uSonho;
uniform vec2 uTam;
uniform float uT, uEnche, uLuta, uGiro, uEscala, uSome, uVao, uEscuro, uVence, uFalha, uDerrete, uTemSonho;

float acaso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), f.x), f.y);
}
float nuvem(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * ruido(p); p = p * 2.03 + 17.; a *= .5; } return s; }
float dobra(float a) { a = mod(a, 2.); return a > 1. ? 2. - a : a; }
float fumo(vec2 u) { return texture2D(uFumo, vec2(dobra(u.x), dobra(u.y))).r; }
// A mesma fumaça, espalhada: a luz que ela solta em volta.
float aura(vec2 u) { return (fumo(u + vec2(.03, .02)) + fumo(u - vec2(.025, .03)) + fumo(u + vec2(-.035, .015)) + fumo(u + vec2(.02, -.035))) * .25; }
// Cor do arco-íris, de 0 a 1.
vec3 matiz(float h) { return clamp(abs(fract(h + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.); }
// Redemoinhos que andam pela névoa e a torcem, como tinta girando na água.
vec2 caracois(vec2 q, float t, float alto, float forca) {
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 d = q - vec2(sin(t * .13 + fi * 2.4) * .42, cos(t * .11 + fi * 1.7) * (.5 * alto - .26));
    float a = (mod(fi, 2.) * 2. - 1.) * forca * (.7 + .3 * sin(t * .5 + fi)) * exp(-dot(d, d) / .02);
    q += mat2(cos(a), -sin(a), sin(a), cos(a)) * d - d;
  }
  return q;
}
// A cor de um ponto da névoa: o matiz anda com a densidade e com o tempo (num lado do violeta ao vermelho e ao
// laranja; no outro do violeta ao azul e ao ciano), e a parte grossa ganha o furta-cor de mancha de óleo.
vec3 tingir(float l, float base, float largo, float t, float m) {
  vec3 c = matiz(base + largo * l + .06 * sin(t * .8 + m * 7.) + (m - .5) * .16);
  float valor = smoothstep(.0, .72, l);
  c *= .03 + .95 * pow(valor, 2.2);
  c += (matiz(l * 3.4 + m * 1.6 + t * .14) * .85 + .05) * smoothstep(.55, .98, l) * .38;
  return c;
}
// A cor da névoa (v130): a mesma da névoa das beiradas do mapa, do cinza-azulado ao quase branco, com sombra onde é
// rala e clara onde é grossa; a outra nuvem dá relevo, como luz passando por dentro.
vec3 bruma(float l, float m, float o) {
  float s = smoothstep(.0, .85, l);
  vec3 c = mix(vec3(.42, .47, .64), mix(vec3(.58, .64, .82), vec3(.88, .91, .98), smoothstep(.4, 1., l * .8 + m * .35)), s);
  return c * (.78 + .32 * o);
}
// O céu do outro lado, do jeito que o vídeo cobre a tela (um pouco ampliado, como lá).
vec2 cobre(vec2 s, float prop) {
  s = .5 + (s - .5) / 1.1;
  float vp = 16. / 9.;
  if (prop > vp) { float fr = vp / prop; return vec2(s.x, .5 + (s.y - .5) * fr); }
  float fr = prop / vp; return vec2((1. - fr) * .3 + s.x * fr, s.y);
}

void main() {
  float prop = uTam.x / uTam.y;                       // largura / altura
  float k = prop < 1. ? .62 : 1.;                     // em tela em pé, a fumaça fica maior
  vec2 c = v - .5; c.y /= prop;                       // centro na origem, em larguras de tela
  // O redemoinho: quanto mais perto do centro, mais gira (e mais é puxado para dentro).
  float raio = length(c * vec2(prop < 1. ? 1.6 : 1., 1.));
  float ang = uGiro * exp(-raio * 2.8);
  vec2 p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * c;
  p *= 1. + uGiro * .035;
  vec2 pc = caracois(p, uT, max(1., 1. / prop), 1.9 * (.45 + .55 * uEnche));

  // como a névoa do mapa: a nuvem se enrola em si mesma, devagar
  vec2 torce = vec2(nuvem(pc * 2.4 + vec2(uT * .06, 0.)), nuvem(pc * 2.4 + vec2(5.2, 1.3) - uT * .045));
  float n1 = nuvem(pc * 3.4 + 1.7 * torce + vec2(uT * .25, -uT * .42));
  float n2 = nuvem(pc * 8. + vec2(-uT * .5, uT * .3) + n1 * 2.);
  // A linha da frente: um lado empurra o outro, e ninguém ganha de vez.
  float empurra = uLuta * (.12 * sin(uT * 3.1 + .6) + .05 * sin(uT * 7.3 + 1.));
  float linha = empurra + uVence + uLuta * (.46 * (n1 - .47) + .22 * (n2 - .47));
  float dx = p.x - linha;
  float perto = exp(-dx * dx * 30.) * uLuta;          // quão perto do choque
  // Uma ondulação lenta, como ar quente.
  vec2 onda = vec2(sin(pc.y * 9. + uT * 1.3 + n1 * 4.), cos(pc.x * 8. - uT * 1.1 + n2 * 3.)) * .01;
  vec2 q = pc + onda + vec2(n1 - .47, n2 - .47) * (.03 + .34 * perto);

  float ky = 16. / 9. * k * (prop < 1. ? .5 : 1.);   // em pé, a fumaça se estica para não se repetir
  vec2 uE = vec2((q.x + .5) * k, .5 + q.y * ky);      // esquerda
  vec2 uD = vec2((.5 - q.x) * k, .46 - q.y * ky);     // direita: a mesma fumaça, espelhada
  // As cores se separam (mais no choque e no redemoinho): o vermelho, o verde e o azul vêm de pontos vizinhos.
  float gs = uT * .35;
  vec2 sep = mat2(cos(gs), -sin(gs), sin(gs), cos(gs)) * vec2(0.);   // sem separar as cores: a névoa é de uma cor só
  float a2 = fumo(uE * .6 + vec2(.03, .23 + uT * .012)) * uEnche, b2 = fumo(uD * .6 + vec2(.03, .61 - uT * .012)) * uEnche;
  vec3 a = max(vec3(fumo(uE + sep), fumo(uE), fumo(uE - sep)), vec3(a2));
  vec3 b = max(vec3(fumo(uD - sep), fumo(uD), fumo(uD + sep)), vec3(b2));

  float lado = smoothstep(-.075, .075, -dx);          // 1 = vermelha, 0 = azul
  float corpo = uEnche * 1.25 * (.40 + .60 * n1);
  float dE = pow(smoothstep(.0, .62, a.g + corpo), 1.35) * lado;
  float dD = pow(smoothstep(.0, .62, b.g + corpo), 1.35) * (1. - lado);
  // O relevo: a fumaça real, mais um pouco de nuvem, para ela ter corpo (claros e sombras).
  vec3 relevo = vec3((n2 - .5) * .55 + (n1 - .5) * .35);
  vec3 la = clamp(a * .95 + relevo, 0., 1.), lb = clamp(b * .95 + relevo, 0., 1.);
  vec3 verm = bruma(la.g, n1, n2);
  vec3 azul = bruma(lb.g, n2, n1);
  float A = clamp(dE + dD, 0., 1.);
  vec3 cor = (verm * dE + azul * dD) / max(dE + dD, .001);
  // A luz que a fumaça solta em volta, mudando de cor devagar.
  float luz = pow(aura(uE), 2.) * lado + pow(aura(uD), 2.) * (1. - lado);
  vec3 tomLuz = vec3(.62, .68, .86) + .06 * sin(uT * .5 + n1 * 3.);
  cor += tomLuz * luz * .55;
  A = max(A, luz * .3 * (1. - uSome));

  // Onde as duas se encostam: veias de arco-íris e clarões que acendem a fumaça por dentro.
  float veia = exp(-abs(dx) * 34.) * smoothstep(.44, .80, n2) * uLuta * min(dE + dD, 1.);
  float clarao = pow(max(0., sin(uT * 7.3) * sin(uT * 11.9 + 1.)), 5.) * exp(-dx * dx * 16.) * uLuta;
  cor += vec3(.86, .9, 1.) * veia * .55 + vec3(.8, .85, 1.) * clarao * (.1 + .4 * max(la.g, lb.g)) * .5;
  // No redemoinho o centro acende, mudando de cor.
  cor += vec3(.82, .87, 1.) * exp(-raio * raio * 60.) * smoothstep(2., 6., uGiro) * .4;

  // A fumaça se abre para os lados (na volta).
  A *= smoothstep(uVao - .16, uVao + .12, abs(c.x) + (max(a.g, b.g) - .4) * .22 + (n1 - .47) * .25);
  // A fumaça se desfaz: primeiro a rala, depois a grossa, com um fio furta-cor na frente.
  float some = max(la.g, lb.g) * .6 + n1 * .5 - uSome * 1.35;
  cor += vec3(.86, .9, 1.) * exp(-(some + .08) * (some + .08) / .003) * step(.01, uSome) * .4;
  A *= smoothstep(-.35, .0, some);

  float fundo = uEscuro, fora = 1.;
  // O rasgo: a névoa se abre do centro num buraco de beira esfiapada, feita da própria fumaça.
  if (uEscala > 0.) {
    float forma = length(c * vec2(1., 1.25)) / uEscala + (max(a.g, b.g) - .42) * .55 + (n1 - .47) * .6 + (n2 - .5) * .22;
    fora = smoothstep(.38, .56, forma);
    float beira = exp(-(forma - .52) * (forma - .52) / .006) * (1. - uSome);
    vec3 tomBeira = vec3(.86, .9, .98);
    A *= fora; fundo *= fora;
    cor = mix(cor, tomBeira, min(1., beira * .85));
    A = max(A, beira * .6);
  }
  float total = A + fundo * (1. - A);
  vec4 sai = vec4(cor * A, total);
  // O sonho se confunde com a névoa: o céu de lá aparece derretido, com as cores girando.
  if (uDerrete > 0. && uTemSonho > 0.) {
    vec2 w = v + vec2(sin(v.y * 16. + uT * 4.) + .6 * sin(v.y * 41. - uT * 7.), cos(v.x * 13. - uT * 3.)) * .014 * uDerrete;
    vec3 m = texture2D(uSonho, cobre(w, prop)).rgb;
    m *= .9 + .25 * sin(length(c) * 9. - uT * 2.);
    float md = uDerrete * .5 * (1. - fora * A) * (.55 + .45 * sin(uT * 9. + v.y * 20.));
    sai = vec4(m * md + sai.rgb * (1. - md), md + sai.a * (1. - md));
  }
  // A falha: faixas da tela que pulam para o lado, blocos, cores trocadas.
  if (uFalha > 0.) {
    float passo = floor(uT * 15.);
    float surto = step(1. - uFalha, acaso(vec2(passo, 3.7)));
    float faixas = 5. + floor(acaso(vec2(passo, 9.1)) * 28.);
    float fx = floor(v.y * faixas);
    float corta = step(.7, acaso(vec2(fx, passo)));
    vec2 bloco = floor(v * vec2(9., 6.) + acaso(vec2(passo, 1.)) * 7.);
    float caixa = step(.9, acaso(bloco + passo * .13));
    float g = max(corta, caixa) * surto;
    if (g > 0.) {
      vec2 s = v + vec2((acaso(vec2(fx * 1.7, passo + .3)) - .5) * .34, 0.);
      float sep = .008 + .03 * uFalha * acaso(vec2(passo, 5.));
      vec3 d = uTemSonho > 0.
        ? vec3(texture2D(uSonho, cobre(s + vec2(sep, 0.), prop)).r, texture2D(uSonho, cobre(s, prop)).g, texture2D(uSonho, cobre(s - vec2(sep, 0.), prop)).b)
        : sai.rgb + .12;
      // v130: sem neon nem arco-íris; a falha fica nos tons da névoa (cinza-azulado, mais claro ou mais escuro).
      float cinza = dot(d, vec3(.3, .5, .2));
      float qual = acaso(vec2(passo, 11.));
      d = mix(d, vec3(cinza) * vec3(.86, .92, 1.1), .6) * (qual > .6 ? 1.25 : qual > .3 ? .8 : 1.);
      // De vez em quando, uma linha acesa atravessa.
      d += vec3(1., .9, 1.) * step(.985, acaso(vec2(floor(v.y * uTam.y * .5), passo))) * .8;
      sai = mix(sai, vec4(clamp(d, 0., 1.), 1.), g);
    }
  }
  gl_FragColor = sai;
}`;
function montarTela() {
  const tela = document.createElement('canvas');
  tela.className = 'passagem';
  const gl = tela.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const compilar = (tipo, fonte) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fonte); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICE));
  gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENTO));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const lugar = new Map();
  const u = nome => { if (!lugar.has(nome)) lugar.set(nome, gl.getUniformLocation(prog, nome)); return lugar.get(nome); };
  const textura = (i, cinza) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([cinza, cinza, cinza, 255]));
    return t;
  };
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const texturas = [textura(0, 0), textura(1, 0)];
  gl.uniform1i(u('uFumo'), 0); gl.uniform1i(u('uSonho'), 1);
  let ultimaFoto = null;
  const medir = () => {
    // A névoa é macia: não precisa da resolução inteira da tela.
    const e = Math.min(1, 1400 / Math.max(innerWidth, innerHeight)) * (innerWidth < 700 ? 1.2 : .8);
    tela.width = Math.round(innerWidth * e); tela.height = Math.round(innerHeight * e);
    gl.viewport(0, 0, tela.width, tela.height);
    gl.uniform2f(u('uTam'), tela.width, tela.height);
  };
  medir();
  return {
    tela, medir,
    // Um vídeo (a cada quadro) ou uma foto (uma vez só). Diz se havia o que mostrar.
    filme(i, v) {
      if (!v) return false;
      const foto = v instanceof HTMLImageElement;
      if (foto ? !(v.complete && v.naturalWidth) : v.readyState < 2) return false;
      if (foto && ultimaFoto === v) return true;
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texturas[i]);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); } catch { return false; /* quadro ainda não chegou */ }
      ultimaFoto = foto ? v : null;
      return true;
    },
    desenhar(x) {
      for (const [nome, valor] of Object.entries(x)) gl.uniform1f(u(nome), valor);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    soltar() { gl.getExtension('WEBGL_lose_context')?.loseContext(); tela.remove(); },
  };
}

const suave = (de, ate, t) => { const k = Math.min(1, Math.max(0, (t - de) / (ate - de))); return k * k * (3 - 2 * k); };

// Cada passagem diz, para um instante t (em segundos), como a névoa está.
const IDA = {
  cobre: 4.9, fim: 8.4, ritmo: 0.8, comeco: 0,
  em: t => ({
    uEnche: suave(1.9, 3.7, t), uLuta: suave(1.3, 2.3, t) * (1 - 0.5 * suave(5.1, 6.1, t)), uGiro: 6.5 * suave(4.1, 6.5, t) ** 1.4,
    // O rasgo nasce pequeno, abre, e então a tela passa por dentro dele.
    uEscala: t < 5.3 ? 0 : 0.2 + 0.66 * suave(5.3, 6.5, t) + 9 * Math.max(0, (t - 6.3) / 2) ** 2.2,
    uSome: 1.1 * suave(6.9, 8.2, t), uVao: -1, uEscuro: 0.72 * suave(0, 2.4, t) * (1 - suave(7, 8.2, t)), uVence: 0,
    // A falha: um vazamento aqui e ali na briga, um surto forte na hora da troca, e outro quando a névoa se rasga.
    uFalha: 0.16 * suave(2.4, 2.9, t) * (1 - suave(4.2, 4.5, t)) + 0.62 * suave(4.45, 4.7, t) * (1 - suave(5.15, 5.5, t))
      + 0.5 * suave(5.4, 5.7, t) * (1 - suave(6.5, 7.4, t)),
    uDerrete: suave(5.5, 6.1, t) * (1 - suave(6.9, 8.2, t)),
  }),
};
const VOLTA = {
  cobre: 1.35, fim: 3.6, ritmo: 1, comeco: 4.5,
  em: t => ({
    uEnche: 0.55 + 0.45 * suave(0.2, 1.1, t) - 0.3 * suave(1.8, 3.4, t), uLuta: suave(0.3, 1, t) * (1 - suave(1.4, 2.2, t)), uGiro: 0,
    uEscala: 0, uSome: 0.9 * suave(2.3, 3.6, t), uVao: t < 1.35 ? 0.85 - 1.15 * suave(0, 1.15, t) : -0.3 + 1.3 * suave(1.35, 3.3, t),
    uEscuro: 0.7 * suave(0, 1, t) * (1 - suave(1.5, 2.8, t)), uVence: 0, uFalha: 0, uDerrete: 0,
  }),
};

let andando = false;
export const emPassagem = () => andando;

function simples(aoCobrir, aoFim) {
  const veu = document.createElement('div');
  veu.className = 'passagem passagem-simples';
  document.body.append(veu);
  void veu.offsetWidth; veu.classList.add('acesa');
  setTimeout(() => { aoCobrir(); veu.classList.remove('acesa'); }, 500);
  setTimeout(() => { veu.remove(); andando = false; aoFim?.(); }, 1100);
}

// aoCobrir: a tela está toda coberta, é a hora de trocar o que há por baixo. Um clique apressa a passagem.
// sonho(): o céu do outro lado (vídeo ou foto), para vazar pela névoa.
function passar(roteiro, aoCobrir, aoFim, sonho) {
  if (andando) return;
  andando = true;
  let gl = null;
  const f = aquecer();
  if (f) { try { gl = montarTela(); } catch (erro) { console.warn('Passagem simples:', erro); } }
  if (!gl) { simples(aoCobrir, aoFim); return; }
  document.body.append(gl.tela);
  const { fumo } = f;
  fumo.loop = true; fumo.playbackRate = roteiro.ritmo; fumo.currentTime = roteiro.comeco; fumo.play().catch(() => {});
  let t = 0, antes = 0, pressa = 1, coberto = false, espera = 0;
  const apressar = () => { pressa = 3; };
  const teclar = e => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); apressar(); } };
  gl.tela.addEventListener('pointerdown', apressar);
  addEventListener('keydown', teclar, true);
  addEventListener('resize', gl.medir);
  const acabar = () => {
    removeEventListener('keydown', teclar, true);
    removeEventListener('resize', gl.medir);
    fumo.pause();
    gl.soltar();
    andando = false;
    aoFim?.();
  };
  const quadro = agora => {
    const dt = Math.min(0.06, antes ? (agora - antes) / 1000 : 0);
    antes = agora;
    // A fumaça ainda não chegou pela internet: espera um pouco (no máximo um segundo e meio).
    if (fumo.readyState < 2 && espera < 1.5) { espera += dt || 0.016; requestAnimationFrame(quadro); return; }
    t += dt * pressa;
    gl.filme(0, fumo);
    const x = roteiro.em(t);
    x.uTemSonho = x.uFalha || x.uDerrete ? Number(gl.filme(1, sonho?.())) : 0;
    gl.desenhar({ uT: t, ...x });
    if (!coberto && t >= roteiro.cobre) { coberto = true; aoCobrir(); }
    if (t < roteiro.fim) requestAnimationFrame(quadro); else acabar();
  };
  requestAnimationFrame(quadro);
  // Com a aba escondida o navegador não anima: a troca acontece mesmo assim.
  if (document.hidden) { coberto = true; aoCobrir(); acabar(); }
}

export const atravessar = (aoCobrir, aoFim, sonho) => passar(IDA, aoCobrir, aoFim, sonho);
export const regressar = (aoCobrir, aoFim) => passar(VOLTA, aoCobrir, aoFim);
