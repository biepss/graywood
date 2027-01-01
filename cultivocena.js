// A cena da página Cultivação (v179): a pintura do cultivador ganha vida. Um único quadrado em WebGL mexe a própria arte
// (fundo/cultivo-corpo.webp): a energia corre pelos canais pintados, a espiral do núcleo gira, o cabelo e a névoa andam.
// As duas imagens "luz" guardam onde fica cada coisa: luz1 = canais, distância até o núcleo, cabelo; luz2 = céu, lótus lilás, lótus de ouro.
// Por cima, um canvas comum com as pétalas, o corvo do Yang e os fios dos nomes. 30 quadros por segundo, para não pesar.
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const LA = 1536, AA = 1024, TAU = Math.PI * 2;

// Cada vista: para onde a câmera olha (na pintura), quantos pontos da pintura cabem na altura da tela e o que fica aceso.
const VISTAS = {
  dormente: { c: [762, 470], alt: 1060, n: { luz: 0.35 } },
  corpo: { c: [762, 470], alt: 985, n: { luz: 1, raiz: 0.25, nucleo: 0.35, lilas: 0.3, dao: 0.12 } },
  introducao: { c: [762, 400], alt: 860, n: { luz: 0.8, raiz: 0.2, nucleo: 0.3, lilas: 0.25, dao: 0.3 } },
  raiz: { c: [762, 428], alt: 440, n: { luz: 0.5, raiz: 1, nucleo: 0.1, foco: 1 } },
  yang: { c: [762, 608], alt: 400, n: { luz: 0.55, nucleo: 0.6, yang: 1, foco: 0.6 } },
  dantian: { c: [762, 615], alt: 520, n: { luz: 0.5, nucleo: 0.35, dantian: 1, foco: 0.9 } },
  nucleo: { c: [762, 608], alt: 270, n: { luz: 0.6, nucleo: 1, foco: 0.9 } },
  meridianos: { c: [762, 470], alt: 740, n: { luz: 1, meridianos: 1, nucleo: 0.3 } },
  metodo: { c: [762, 335], alt: 820, n: { luz: 0.35, metodo: 1, nucleo: 0.5 } },
  companhia: { c: [762, 690], alt: 560, n: { luz: 0.4, lilas: 1, nucleo: 0.2, foco: 0.7 } },
  dao: { c: [640, 235], alt: 580, n: { luz: 0.35, dao: 1 } },
};
const NIVEIS = ['luz', 'raiz', 'nucleo', 'dantian', 'yang', 'meridianos', 'metodo', 'lilas', 'dao', 'foco'];
// Com o mouse em cima, a parte acende sem a câmera sair do lugar.
const REALCES = {
  raiz: { raiz: 1, foco: 0.45 }, nucleo: { nucleo: 2.6, foco: 0.55 }, yang: { yang: 1, nucleo: 0.5, foco: 0.35 }, dantian: { dantian: 1.7, foco: 0.55 },
  meridianos: { luz: 1, meridianos: 2, foco: 0.25 }, metodo: { metodo: 1 }, companhia: { lilas: 1, foco: 0.4 }, dao: { dao: 1 },
};
const ANCORAS = { raiz: [738, 432], yang: [726, 636], dantian: [806, 655], nucleo: [790, 592], meridianos: [858, 440], metodo: [762, 68], companhia: [728, 765], dao: [600, 150] };

const VERTICE = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
const PINTURA = `#version 300 es
precision highp float;
uniform sampler2D uArte, uLuz1, uLuz2;
uniform vec2 uTela, uCentro, uAlvo, uMouse; uniform float uEscala, uT, uNascer;
uniform float luz, raiz, nucleo, dantian, yang, meridianos, metodo, lilas, dao, foco;
out vec4 cor;
const vec2 TAM = vec2(1536., 1024.), NUC = vec2(762., 609.), LOTUS = vec2(762., 436.), MAOS = vec2(762., 764.);
float acaso(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), f.x), f.y); }
float nevoa(vec2 p){ float s = 0., a = .55; for (int i = 0; i < 3; i++) { s += a * ruido(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }
void main(){
  vec2 f = vec2(gl_FragCoord.x, uTela.y - gl_FragCoord.y), p = (f - uAlvo) / uEscala + uCentro;
  // A respiração: o peito abre e fecha bem devagar.
  float sopro = .5 + .5 * sin(uT * .8);
  p = vec2(762., 720.) + (p - vec2(762., 720.)) * (1. - .006 * sopro * smoothstep(620., 120., distance(p, vec2(762., 430.))));
  vec2 uv = p / TAM;
  float cab = texture(uLuz1, uv).b, ceu = texture(uLuz2, uv).r;
  // O vento no cabelo, e o fundo que fica para trás quando o mouse anda.
  p += cab * vec2(sin(uT * 1.15 + p.y * .021 + p.x * .016) * 6. + sin(uT * 2.3 + p.x * .05) * 1.6, sin(uT * 1.5 + p.x * .026) * 4.2);
  p += uMouse * vec2(5., 3.) * ceu;
  uv = p / TAM;
  vec3 c = texture(uArte, uv).rgb;
  c = mix(vec3(.043, .04, .043), c, smoothstep(0., 52., p.y));      // acima da pintura é só escuro e névoa
  // A espiral do núcleo gira de verdade.
  vec2 q = p - NUC; float r = length(q), a = -uT * (.35 + .5 * nucleo), cs = cos(a), sn = sin(a);
  c = mix(c, texture(uArte, (NUC + mat2(cs, -sn, sn, cs) * q) / TAM).rgb, 1. - smoothstep(38., 47., r));
  vec3 m1 = texture(uLuz1, uv).rgb, m2 = texture(uLuz2, uv).rgb;
  float e = max(m1.r, 1. - smoothstep(36., 52., r)), d = m1.g, halo = textureLod(uLuz1, uv, 4.).r * .7 + textureLod(uLuz1, uv, 5.5).r * .6;
  float brilha = dot(c, vec3(.3, .59, .11));

  // Os canais: apagam quando não são o assunto, e a energia passa em ondas que saem do núcleo.
  float nucPerto = 1. - smoothstep(40., 70., r);
  float canal = mix(.3, 1., max(luz, nucPerto * nucleo));
  c *= mix(1., canal, e);
  float onda = pow(.5 + .5 * sin(d * 46. - uT * 2.6), 5.), fina = pow(.5 + .5 * sin(d * 120. - uT * 5. + ruido(p * .03) * 5.), 8.);
  float corre = onda * .9 + fina * .5;
  vec3 OURO = vec3(1., .66, .26), BRANCO = vec3(1., .93, .78), LUAR = vec3(.66, .75, 1.), LILAS = vec3(.86, .66, 1.);
  c += e * corre * mix(OURO, BRANCO, onda) * (.16 + .62 * meridianos) * luz;
  c += halo * OURO * (.05 + .05 * sopro + .16 * meridianos * (.5 + .5 * onda)) * luz;

  // Raiz: a flor do peito acende e puxa a energia do mundo para si.
  if (raiz > .02) {
  vec2 l = p - LOTUS; float rl = length(l); vec2 dl = l / max(rl, 1.);
  float puxa = smoothstep(.52, .9, nevoa(dl * 2.3 + vec2(9., rl * .016 + uT * .42))) * smoothstep(30., 90., rl) * smoothstep(330., 110., rl);
  c += m2.b * mix(OURO, BRANCO, .5) * raiz * (.25 + .45 * (.5 + .5 * sin(uT * 1.9)));
  c += raiz * exp(-rl / 52.) * OURO * (.2 + .12 * sin(uT * 1.9)) + raiz * puxa * mix(OURO, LUAR, smoothstep(60., 260., rl)) * .34;
  }

  // Dantian: a energia assenta em volta do núcleo, sem pressa.
  float an = atan(q.y, q.x);
  if (dantian > .02) {
  float roda = nevoa(vec2(cos(an - uT * .16 + r * .012), sin(an - uT * .16 + r * .012)) * 2.6 + r * .012);
  c += dantian * smoothstep(50., 74., r) * smoothstep(190., 84., r) * smoothstep(.36, .8, roda) * mix(OURO, LUAR, smoothstep(.45, .8, roda) * .6) * .62;
  }
  // Núcleo: respira, cresce e solta o que não serve.
  c += nucleo * (exp(-r / 20.) * BRANCO * .34 + exp(-r / 60.) * OURO * .16) * (.7 + .3 * sin(uT * 2.2));

  // Yang: um sol no dantian. As chamas saem da borda do núcleo.
  if (yang > .02) {
  float chama = nevoa(vec2(cos(an), sin(an)) * 3.1 + vec2(0., -uT * .35) - q / max(r, 1.) * uT * .3), alto = 56. + 74. * smoothstep(.34, .78, chama) + 5. * sopro;
  float coroa = smoothstep(alto, alto * .62, r) * smoothstep(34., 50., r);
  c += yang * (coroa * mix(vec3(1., .42, .1), vec3(1., .8, .4), smoothstep(90., 48., r)) * .95 + exp(-r / 105.) * vec3(1., .46, .14) * .36);
  float grao = nevoa(q * .085 + vec2(uT * .1, -uT * .07)), veio = nevoa(q * .05 - uT * .05 + grao * 2.);
  c = mix(c, mix(vec3(1., .93, .74), vec3(.98, .55, .16), smoothstep(4., 54., r)) * (.62 + .62 * mix(grao, veio, .55)), yang * (1. - smoothstep(43., 53., r)) * .93);
  }

  // Método: o sonho desce do alto, entra pela testa e vira energia no núcleo.
  if (metodo > .02) {
  float fio = exp(-abs(p.x - 762. + sin(p.y * .03 + uT) * 2.5 * step(p.y, 60.)) / (p.y < 66. ? 5. : 3.)), desce = smoothstep(.35, .95, nevoa(vec2(p.x * .05, p.y * .03 - uT * 1.5)));
  float veu = smoothstep(.45, .85, nevoa(vec2(p.x * .012 + sin(p.y * .012 + uT * .3) * .6, p.y * .009 - uT * .34))) * smoothstep(210., 20., abs(p.x - 762.) * (1. + max(0., p.y + 30.) * .012)) * smoothstep(150., -40., p.y);
  c += metodo * (fio * (.3 + desce) * smoothstep(609., 560., p.y) * mix(LUAR, OURO, smoothstep(180., 520., p.y)) * (p.y > 72. && p.y < 168. ? .22 : .8) + veu * LUAR * .5);
  }
  float rt = distance(p, vec2(762., 67.)); c += (metodo * .9 + dao * .5) * exp(-rt / 11.) * LUAR * (.8 + .2 * sin(uT * 2.4));

  // Companhia: a flor das mãos é do Sonhar, e dela sai a névoa em que os sonhos andam.
  vec2 h = p - MAOS; float rh = length(h * vec2(.72, 1.));
  float sonho = lilas < .35 ? 0. : smoothstep(.4, .85, nevoa(vec2(h.x * .011 + uT * .07, h.y * .012 + uT * .2) + nevoa(h * .012 + uT * .05))) * smoothstep(290., 40., rh) * smoothstep(70., -10., h.y);
  c += lilas * (m2.g * LILAS * (.14 + .2 * (.5 + .5 * sin(uT * 1.4))) + exp(-rh / 58.) * LILAS * .2 + sonho * mix(LUAR, LILAS, .6) * .42);

  // Dao: o ideograma pintado e o círculo recebem a luz, da esquerda para a direita.
  float letra = smoothstep(.2, .5, brilha) * smoothstep(440., 462., p.x) * smoothstep(632., 612., p.x) * smoothstep(48., 62., p.y) * smoothstep(246., 232., p.y);
  c += letra * vec3(1., .78, .46) * dao * (.3 + .55 * pow(.5 + .5 * sin(uT * .9 - (p.x - 450.) * .016), 3.));

  // A névoa do lugar: anda atrás da figura, nos lados e no chão.
  float n1 = nevoa(vec2(p.x * .0032 - uT * .03, p.y * .006 + uT * .008)), n2 = nevoa(vec2(p.x * .006 + uT * .045, p.y * .011 + 4.));
  float lado = smoothstep(330., 560., abs(p.x - 768.)), chao = smoothstep(800., 1010., p.y);
  vec3 tom = mix(vec3(.25, .25, .285), vec3(.34, .31, .44), max(metodo, lilas * lilas) * .6);
  c += tom * smoothstep(.36, .85, n1) * (.3 * ceu + .55 * lado * (1. - .6 * chao)) + tom * smoothstep(.3, .8, n2) * (.5 * chao + .1 * lado);
  // Cinza de incenso subindo.
  vec2 z = vec2(p.x * .022 + sin(p.y * .01 + uT * .4) * .3, p.y * .022 + uT * .32), iz = floor(z); float s = acaso(iz);
  c += step(.9, s) * smoothstep(.1, .0, length(fract(z) - .5 - .3 * vec2(sin(s * 40.), cos(s * 70.)))) * OURO * .5 * (.4 + .6 * sin(uT * 2. + s * 50.));

  // O que não é o assunto escurece.
  vec2 alvo = mix(mix(mix(NUC, LOTUS, raiz), MAOS, lilas * lilas), NUC, min(1., max(yang, max(dantian, smoothstep(.7, .95, nucleo)))));
  c *= 1. - foco * .62 * smoothstep(90., 330., distance(p, alvo));
  // O corpo nasce do núcleo para fora.
  float abre = smoothstep(0., 260., uNascer * 1250. - r - nevoa(p * .012) * 180.), nasce = mix(.34, 1., abre) * (1. + .5 * (1. - abre) * abre);
  c *= nasce;
  vec2 v = f / uTela - .5; c *= 1. - .55 * smoothstep(.35, .85, length(v * vec2(1.05, 1.)));
  c += (acaso(f + fract(uT)) - .5) * .012;
  cor = vec4(c, 1.);
}`;

const misturar = (a, b, k) => a + (b - a) * k, limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const entre = (a, b, x) => { const t = limitar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const imagem = url => new Promise((ok, nao) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nao; i.src = url; });

export function criarCena(lugar) {
  const tela = document.createElement('canvas'), cima = document.createElement('canvas'), g2 = cima.getContext('2d');
  lugar.append(tela, cima);
  const gl = tela.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  let W = 1, H = 1, ppp = 1, T = 3, rodando = false, antes = 0, chave = 'dormente', nascer = 0, nascendo = false, pronta = false, arte = null, ligacoes = [], mouse = [0, 0], olhar = [0, 0], U = {}, lento = 0, leve = false, realce = null, canais = null;
  const cam = { c: [...VISTAS.dormente.c], alt: VISTAS.dormente.alt, x: 0.5, y: 0.5 }, alvo = { x: 0.5, y: 0.5 };
  const niv = Object.fromEntries(NIVEIS.map(k => [k, 0]));
  niv.luz = 0.35;

  function textura(i, im, mip) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  }
  let imagens = null;
  function montar() {
    const sombra = (tipo, fonte) => { const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sombra(gl.VERTEX_SHADER, VERTICE)); gl.attachShader(prog, sombra(gl.FRAGMENT_SHADER, PINTURA)); gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = Object.fromEntries(['uArte', 'uLuz1', 'uLuz2', 'uTela', 'uCentro', 'uAlvo', 'uMouse', 'uEscala', 'uT', 'uNascer', ...NIVEIS].map(n => [n, gl.getUniformLocation(prog, n)]));
    imagens.forEach((im, i) => textura(i, im, true));
    gl.uniform1i(U.uArte, 0); gl.uniform1i(U.uLuz1, 1); gl.uniform1i(U.uLuz2, 2);
  }
  const carregada = Promise.all(['fundo/cultivo-corpo.webp?v=181', 'fundo/cultivo-luz1.png?v=181', 'fundo/cultivo-luz2.png?v=181'].map(imagem)).then(ims => {
    imagens = ims; arte = ims[0];
    const c = document.createElement('canvas'); c.width = 384; c.height = 256;      // os canais pintados, em tamanho pequeno, para saber se o mouse está em cima
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(ims[1], 0, 0, 384, 256); canais = g.getImageData(0, 0, 384, 256).data;
    if (gl) montar();
    pronta = true; if (!rodando) desenhar(0);
  }).catch(e => console.error('cultivo:', e));
  tela.addEventListener('webglcontextlost', e => { e.preventDefault(); pronta = false; });
  tela.addEventListener('webglcontextrestored', () => { montar(); pronta = true; });

  function medir() {
    W = lugar.clientWidth || innerWidth; H = lugar.clientHeight || innerHeight;
    ppp = Math.min(devicePixelRatio || 1, leve ? 0.75 : 1.25);
    for (const c of [tela, cima]) { c.width = Math.round(W * ppp); c.height = Math.round(H * ppp); }
    if (!rodando) desenhar(0);
  }
  const escala = () => (W < 820 ? Math.min(H * 0.62, W * 1.35) : Math.min(H, W * 0.72)) / cam.alt;
  const projetar = p => { const e = escala(); return [(p[0] - cam.c[0]) * e + W * cam.x, (p[1] - cam.c[1]) * e + H * cam.y]; };

  // Que parte do corpo está neste ponto da tela. "folga" é quantos pontos da tela valem como "em cima" de um canal fino.
  function qual(x, y, folga = 9) {
    if (!pronta) return null;
    const e = escala(), px = (x - W * cam.x) / e + cam.c[0], py = (y - H * cam.y) / e + cam.c[1];
    const dentro = (cx, cy, rx, ry) => ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1, r = Math.hypot(px - 762, py - 609);
    if (dentro(762, 430, 62, 46)) return 'raiz';
    if (dentro(762, 776, 104, 58)) return 'companhia';
    if (r < 36) return chave === 'yang' ? 'yang' : 'nucleo';
    if (r < 66) return 'yang';
    if (r < 112) return 'dantian';
    if (dentro(762, 60, 74, 118)) return 'metodo';
    if (px > 446 && px < 626 && py > 46 && py < 244) return 'dao';
    const cx = Math.round(px / 4), cy = Math.round(py / 4), t = Math.ceil(Math.max(8, folga / e) / 4);
    for (let j = -t; j <= t; j++) for (let i = -t; i <= t; i++) {
      const u = cx + i, v = cy + j;
      if (i * i + j * j <= t * t && u >= 0 && v >= 0 && u < 384 && v < 256 && canais[(v * 384 + u) * 4] > 95) return 'meridianos';
    }
    return null;
  }

  // ---------- por cima da pintura ----------
  const petalas = Array.from({ length: 15 }, (_, i) => ({ x: Math.random(), y: Math.random(), t: 4 + Math.random() * 7, v: 0.018 + Math.random() * 0.03, f: Math.random() * TAU, g: 0.4 + Math.random() * 0.9, n: i % 5 === 0 }));
  function desenharPetalas(dt) {
    const f = entre(0.2, 0.9, nascer) * (0.55 + 0.45 * niv.lilas) * (1 - 0.6 * niv.yang);
    for (const p of petalas) {
      p.y += p.v * dt * 1.4; p.x -= p.v * dt * (0.9 + 0.7 * Math.sin(T * 0.5 + p.f));
      if (p.y > 1.05 || p.x < -0.05) { p.y = -0.05 - Math.random() * 0.2; p.x = Math.random() * 1.25; }
      const t = p.t * (p.n ? 2.1 : 1), vira = Math.cos(T * p.g + p.f);
      g2.save(); g2.translate(p.x * W, p.y * H); g2.rotate(T * p.g * 0.5 + p.f); g2.scale(1, 0.3 + 0.7 * Math.abs(vira));
      g2.globalAlpha = f * (p.n ? 0.3 : 0.62); g2.fillStyle = vira > 0 ? 'rgb(214,164,178)' : 'rgb(150,102,120)';
      if (p.n) { g2.shadowColor = 'rgb(200,150,166)'; g2.shadowBlur = 9 * ppp; }
      g2.beginPath(); g2.moveTo(-t, 0); g2.bezierCurveTo(-t * 0.5, -t * 0.75, t * 0.7, -t * 0.7, t * 0.92, -t * 0.12); g2.lineTo(t * 0.74, 0); g2.lineTo(t * 0.92, t * 0.14); g2.bezierCurveTo(t * 0.7, t * 0.7, -t * 0.5, t * 0.72, -t, 0); g2.fill();
      g2.restore();
    }
  }
  // O corvo de três patas, no meio do sol.
  function corvo(x, y, t, alfa) {
    const bate = Math.sin(T * 2.6) * 0.5 + 0.5 * Math.sin(T * 0.9), g = g2;
    g.save(); g.globalAlpha = alfa; g.shadowColor = 'rgb(120,44,8)'; g.shadowBlur = t * 0.14 * ppp; g.translate(x, y + Math.sin(T * 0.9) * t * 0.03); g.rotate(-0.1 + Math.sin(T * 0.5) * 0.05); g.scale(t, t); const cor = g.createRadialGradient(0, 0.05, 0.05, 0, 0, 1); cor.addColorStop(0, 'rgb(84,34,12)'); cor.addColorStop(0.45, 'rgb(40,15,7)'); cor.addColorStop(1, 'rgb(22,9,6)'); g.fillStyle = g.strokeStyle = cor; g.lineCap = g.lineJoin = 'round';
    for (const s of [-1, 1]) {
      const a = -0.26 - bate * 0.4;
      g.beginPath(); g.moveTo(s * 0.05, -0.13); g.bezierCurveTo(s * 0.24, -0.34, s * 0.5, a - 0.26, s * 0.9, a - 0.04);
      for (let i = 1; i <= 7; i++) { const k = i / 7, px = s * misturar(0.9, 0.1, k), py = misturar(a - 0.04, 0.14, k); g.quadraticCurveTo(px + s * 0.1 * k, py + 0.12 + 0.1 * k, px + s * 0.06 * (1 - k), py + 0.24 * (1 - k * 0.55)); g.lineTo(px, py + 0.05); }
      g.closePath(); g.fill();
    }
    g.beginPath(); g.ellipse(0, 0.05, 0.12, 0.25, 0, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-0.07, 0.22); g.quadraticCurveTo(-0.1, 0.45, -0.17, 0.62); g.lineTo(-0.05, 0.57); g.lineTo(0, 0.68); g.lineTo(0.05, 0.57); g.lineTo(0.17, 0.62); g.quadraticCurveTo(0.1, 0.45, 0.07, 0.22); g.fill();
    g.beginPath(); g.ellipse(0.02, -0.24, 0.085, 0.1, 0.3, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(0.06, -0.31); g.quadraticCurveTo(0.2, -0.3, 0.25, -0.21); g.lineTo(0.07, -0.19); g.fill();
    g.lineWidth = 0.026;
    for (const s of [-1, 0, 1]) { const px = s * 0.23, py = 0.5 - Math.abs(s) * 0.05 + (s ? 0 : 0.26); g.beginPath(); g.moveTo(s * 0.06, 0.24); g.lineTo(px * 0.75, py - 0.12); g.lineTo(px, py); g.moveTo(px - 0.055, py + 0.06); g.lineTo(px, py); g.lineTo(px + 0.055, py + 0.06); g.moveTo(px, py); g.lineTo(px, py + 0.075); g.stroke(); }
    g.restore();
  }
  function desenharFios() {
    const f = entre(0.75, 1, nascer); if (f <= 0) return;
    for (const l of ligacoes) {
      const a = ANCORAS[l.chave]; if (!a) continue;
      const [x, y] = projetar(a), meio = misturar(l.x, x, 0.38);
      g2.globalAlpha = f * (l.aceso ? 1 : 0.55); g2.strokeStyle = l.aceso ? '#ffe2ab' : '#cdb488'; g2.lineWidth = 1;
      g2.beginPath(); g2.moveTo(l.x, l.y); g2.lineTo(meio, l.y); g2.lineTo(x, y); g2.stroke();
      g2.fillStyle = l.aceso ? '#fff2d4' : '#ecd3a0'; g2.beginPath(); g2.arc(x, y, l.aceso ? 3.4 : 2.3, 0, TAU); g2.fill();
    }
    g2.globalAlpha = 1;
  }

  // ---------- o quadro ----------
  function desenhar(dt) {
    const v = VISTAS[chave], quieto = poucoMovimento.matches, k = quieto ? 1 : 1 - Math.exp(-dt * 2.2);
    cam.c[0] = misturar(cam.c[0], v.c[0], k); cam.c[1] = misturar(cam.c[1], v.c[1], k); cam.alt = Math.exp(misturar(Math.log(cam.alt), Math.log(v.alt), k));
    cam.x = misturar(cam.x, alvo.x, k); cam.y = misturar(cam.y, alvo.y, k);
    const r = realce !== chave && REALCES[realce];
    for (const n of NIVEIS) niv[n] = misturar(niv[n], r ? (n === 'foco' ? r.foco || 0 : Math.max(v.n[n] || 0, r[n] || 0)) : v.n[n] || 0, quieto ? 1 : 1 - Math.exp(-dt * (r ? 5 : 2.2)));
    if (nascendo) { nascer = Math.min(1, nascer + dt / 3.4); if (nascer >= 1) nascendo = false; }
    for (const i of [0, 1]) olhar[i] = misturar(olhar[i], mouse[i], 1 - Math.exp(-dt * 2.5));
    if (!pronta) return;
    const e = escala();
    if (gl) {
      gl.viewport(0, 0, tela.width, tela.height);
      gl.uniform2f(U.uTela, tela.width, tela.height); gl.uniform2f(U.uCentro, ...cam.c); gl.uniform2f(U.uAlvo, tela.width * cam.x + olhar[0] * -4 * ppp, tela.height * cam.y + olhar[1] * -3 * ppp);
      gl.uniform2f(U.uMouse, ...olhar); gl.uniform1f(U.uEscala, e * ppp); gl.uniform1f(U.uT, T); gl.uniform1f(U.uNascer, nascer);
      for (const n of NIVEIS) gl.uniform1f(U[n], niv[n]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    g2.setTransform(ppp, 0, 0, ppp, 0, 0); g2.clearRect(0, 0, W, H);
    if (!gl) { const [x, y] = projetar([0, 0]); g2.globalAlpha = 0.2 + 0.8 * nascer; g2.drawImage(arte, x, y, LA * e, AA * e); g2.globalAlpha = 1; }   // sem WebGL: a pintura parada
    if (niv.yang > 0.25) { const [x, y] = projetar([762, 607]); corvo(x, y, 37 * e, entre(0.3, 0.95, niv.yang) * 0.92); }
    desenharPetalas(dt);
    if (ligacoes.length) desenharFios();
  }
  function quadro(agora) {
    if (!rodando) return;
    requestAnimationFrame(quadro);
    const real = (agora - antes) / 1000;
    if (real < 0.03) return;                                    // no máximo uns 30 por segundo
    const dt = Math.min(0.06, real); antes = agora; T += dt;
    desenhar(dt);
    // Se o aparelho não acompanha, a pintura passa a ser desenhada menor.
    lento = misturar(lento, real > 0.055 && real < 0.5 && document.hasFocus() ? 1 : 0, 0.03); if (lento > 0.6 && !leve) { leve = true; lento = 0; medir(); }
  }
  lugar.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mouse = [(e.clientX / W - 0.5) * 2, (e.clientY / H - 0.5) * 2]; });
  new ResizeObserver(medir).observe(lugar);
  medir();

  return {
    carregada,
    ligar() { if (rodando) return; medir(); if (poucoMovimento.matches) { T = 8; desenhar(0); return; } rodando = true; antes = performance.now(); requestAnimationFrame(quadro); },
    desligar() { rodando = false; },
    formar(pronto) { if (pronto || poucoMovimento.matches) { nascer = 1; nascendo = false; } else if (nascer < 1) nascendo = true; if (!rodando) desenhar(0); },
    desmanchar() { nascer = 0; nascendo = false; },
    focar(nova, { x = 0.5, y = 0.5 } = {}) { alvo.x = x; alvo.y = y; if (VISTAS[nova]) chave = nova; if (!rodando) desenhar(0); },
    qual,
    realcar(c) { if (c === realce) return; realce = c; if (!rodando) desenhar(0); },
    ligarNomes(lista) { ligacoes = lista; if (!rodando) desenhar(0); },
    // Para conferir nos testes: anda o relógio e desenha.
    async adiantar(seg) { await carregada; for (let i = 0; i < seg * 20; i++) { T += 0.05; desenhar(0.05); } return gl ? gl.getError() : 'sem webgl'; },
  };
}
