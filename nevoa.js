// A passagem: uma névoa vermelha entra pela esquerda e uma azul pela direita, as duas se chocam no meio,
// brigam, viram um redemoinho, e um olho de tinta se abre no centro.
//
// A fumaça e a tinta são filmagens de verdade (fundo/sonhar/nevoa.mp4 e olho.mp4, do Mixkit, uso livre),
// em cinza; na placa de vídeo a fumaça vira desenho de livro de história (faixas de cor chapadas, contorno,
// pontinhos de impressão, caracóis que enrolam as faixas, bolhas, brilhinhos e olhinhos que espiam de dentro
// dela), e se fazem o choque e o redemoinho. Na entrada, pedaços do céu do outro lado vazam pela névoa
// com as cores trocadas, como uma falha, e se derretem até assentar. Sem placa de vídeo (ou para quem pede
// menos movimento), a passagem vira um simples escurecer e clarear.

const VERSAO = 'v=93';
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Os dois vídeos, baixados antes da hora ----------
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
  if (!filmes && !poucoMovimento.matches) filmes = { fumo: criarFilme('nevoa'), olho: criarFilme('olho') };
  return filmes;
}

// ---------- O desenho ----------
const VERTICE = 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const FRAGMENTO = `
precision highp float;
varying vec2 v;
uniform sampler2D uFumo, uOlho, uSonho;
uniform vec2 uTam;
uniform float uT, uEnche, uLuta, uGiro, uEscala, uSome, uVao, uEscuro, uFumoVivo, uVence, uFalha, uDerrete, uTemSonho;

float acaso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), f.x), f.y);
}
float nuvem(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * ruido(p); p = p * 2.03 + 17.; a *= .5; } return s; }
float dobra(float a) { a = mod(a, 2.); return a > 1. ? 2. - a : a; }
vec2 dobra2(vec2 u) { return vec2(dobra(u.x), dobra(u.y)); }
// A fumaça de verdade, amaciada: perde o fiapo e fica com o volume (algodão-doce).
float fumo(vec2 u) {
  return texture2D(uFumo, dobra2(u)).r * .36 + texture2D(uFumo, dobra2(u + vec2(.016, .03))).r * .22
       + texture2D(uFumo, dobra2(u - vec2(.02, .012))).r * .22 + texture2D(uFumo, dobra2(u + vec2(-.01, -.034))).r * .2;
}
// Cor do arco-íris, de 0 a 1.
vec3 matiz(float h) { return clamp(abs(fract(h + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.); }
// Em vez de degradê, faixas chapadas (como tinta guache), e um risco onde uma faixa encontra a outra.
float degraus(float x) { float k = x * 4., i = floor(k); return (i + smoothstep(.45, .55, k - i)) / 4.; }
float risco(float x) { float f = fract(x * 4.) - .5; return exp(-f * f * 300.) * step(.06, x); }
vec3 paleta(float x, vec3 a, vec3 b, vec3 c, vec3 d) {
  return x < .34 ? mix(a, b, x / .34) : x < .67 ? mix(b, c, (x - .34) / .33) : mix(c, d, (x - .67) / .33);
}
// Estrelinhas de quatro pontas que piscam dentro da névoa.
float brilhos(vec2 p, float t) {
  vec2 g = (p + vec2(t * .012, -t * .02)) * 13.;
  vec2 id = floor(g), f = fract(g) - .5;
  float r = acaso(id);
  vec2 d = abs(f - (vec2(acaso(id + 3.1), acaso(id + 7.7)) - .5) * .56) / (.07 + .09 * acaso(id + 1.3));
  float s = max(0., 1. - (d.x * d.y * 26. + (d.x + d.y) * .5));
  return s * s * step(.5, r) * pow(.5 + .5 * sin(t * (2.2 + r * 5.) + r * 40.), 2.);
}
// Caracóis: redemoinhos pequenos que andam pela névoa e enrolam as faixas, como nas nuvens de desenho antigo.
vec2 caracois(vec2 q, float t, float alto, float forca) {
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 d = q - vec2(sin(t * .13 + fi * 2.4) * .42, cos(t * .11 + fi * 1.7) * (.5 * alto - .26));
    float a = (mod(fi, 2.) * 2. - 1.) * forca * (.7 + .3 * sin(t * .5 + fi)) * exp(-dot(d, d) / .014);
    q += mat2(cos(a), -sin(a), sin(a), cos(a)) * d - d;
  }
  return q;
}
// Olhinhos que se abrem dentro da névoa, espiam para os lados e piscam. Devolve a cor e quanto cobre.
vec4 olhinho(vec2 p, float t, float verm) {
  vec2 g = p * 6.;
  vec2 id = floor(g), f = fract(g) - .5;
  float r = acaso(id + 21.);
  if (r < .74) return vec4(0.);
  vec2 e = (f - (vec2(acaso(id + 5.), acaso(id + 9.)) - .5) * .3) / (.17 + .05 * acaso(id + 2.));
  float ciclo = fract(t * (.15 + .08 * acaso(id + 4.)) + r * 7.);
  float ali = smoothstep(.02, .07, ciclo) * (1. - smoothstep(.88, .95, ciclo));
  float abre = smoothstep(.1, .22, ciclo) * (1. - smoothstep(.72, .84, ciclo)) * smoothstep(.0, .045, abs(fract(t * .4 + r * 13.) - .5));
  // Fechado, é um risco curvo de quem dorme; aberto, uma amêndoa.
  float ey = e.y + .2 * (1. - e.x * e.x) * (1. - abre);
  float lid = .62 * abre * max(0., 1. - e.x * e.x);
  float dentro = (1. - smoothstep(-.05, .03, abs(ey) - lid)) * step(abs(e.x), 1.);
  vec2 ir = e - vec2(sin(t * .9 + r * 20.) * .38, cos(t * .7 + r * 9.) * .08);
  float di = length(ir), miolo = smoothstep(.4, .04, di);
  vec3 col = mix(vec3(.95, .93, 1.), vec3(1., .95, .86), verm);
  vec3 iris = mix(mix(vec3(.9, .16, .66), vec3(1., .66, .94), miolo), mix(vec3(1., .5, .02), vec3(1., .93, .38), miolo), verm);
  col = mix(col, iris, 1. - smoothstep(.36, .42, di));
  col = mix(col, vec3(.07, 0., .09), 1. - smoothstep(-.02, .02, abs(ir.x) - .085 * sqrt(max(0., 1. - ir.y * ir.y / .12))));
  col = mix(col, vec3(1.), 1. - smoothstep(.045, .085, length(ir - vec2(-.13, .14))));
  float beira = (1. - smoothstep(.04, .11, abs(abs(ey) - lid))) * (1. - smoothstep(.92, 1.06, abs(e.x)));
  return vec4(mix(col, vec3(.12, 0., .16), beira), max(dentro, beira) * ali);
}
// Bolhas de sabão que sobem devagar pela névoa: o aro furta-cor e um reflexo.
vec3 bolha(vec2 p, float t) {
  vec2 g = (p + vec2(sin(p.y * 5. + t * .7) * .02, t * .045)) * 8.;
  vec2 id = floor(g), f = fract(g) - .5;
  if (acaso(id + 40.) < .82) return vec3(0.);
  vec2 d = f - (vec2(acaso(id + 41.), acaso(id + 43.)) - .5) * .4;
  float raio = .09 + .13 * acaso(id + 47.), l = length(d);
  vec2 rf = d - vec2(-.42, .42) * raio;
  return vec3(exp(-pow((l - raio) / .02, 2.)), exp(-dot(rf, rf) / (raio * raio * .035)), 1. - smoothstep(raio - .02, raio, l));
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

  vec2 pc = caracois(p, uT, max(1., 1. / prop), 2.7 * (.45 + .55 * uEnche));
  float n1 = nuvem(pc * 3.4 + vec2(uT * .25, -uT * .42));
  float n2 = nuvem(pc * 8. + vec2(-uT * .5, uT * .3) + n1 * 2.);
  // A linha da frente: um lado empurra o outro, e ninguém ganha de vez.
  float empurra = uLuta * (.12 * sin(uT * 3.1 + .6) + .05 * sin(uT * 7.3 + 1.));
  float linha = empurra + uVence + uLuta * (.46 * (n1 - .47) + .22 * (n2 - .47));
  float dx = p.x - linha;
  float perto = exp(-dx * dx * 30.) * uLuta;          // quão perto do choque
  // Um balanço de gelatina, para a fumaça andar como num desenho.
  vec2 balanco = vec2(sin(p.y * 7. + uT * 1.5 + n1 * 3.), cos(p.x * 6. - uT * 1.2 + n1 * 2.)) * .024;
  vec2 q = pc + balanco + vec2(n1 - .47, n2 - .47) * (.03 + .34 * perto);

  float ky = 16. / 9. * k * (prop < 1. ? .5 : 1.);   // em pé, a fumaça se estica para não se repetir
  vec2 uE = vec2((q.x + .5) * k, .5 + q.y * ky);      // esquerda
  vec2 uD = vec2((.5 - q.x) * k, .46 - q.y * ky);     // direita: a mesma fumaça, espelhada
  float a = fumo(uE), b = fumo(uD);
  float a2 = fumo(uE * .6 + vec2(.03, .23 + uT * .012)), b2 = fumo(uD * .6 + vec2(.03, .61 - uT * .012));
  a = max(a, a2 * uEnche); b = max(b, b2 * uEnche);

  float lado = smoothstep(-.03, .03, -dx);            // 1 = vermelha, 0 = azul
  float cheio = uEnche * 1.25;
  // A beira é nítida, como recortada em papel, e ganha um contorno.
  float massaE = a + cheio * (.40 + .60 * n1), massaD = b + cheio * (.40 + .60 * n1);
  float dE = smoothstep(.12, .145, massaE) * lado;
  float dD = smoothstep(.12, .145, massaD) * (1. - lado);
  float bE = (massaE - .16) / .02, bD = (massaD - .16) / .02;
  float borda = exp(-bE * bE) * lado + exp(-bD * bD) * (1. - lado);
  // O relevo: a fumaça, mais um pouco de nuvem, em faixas chapadas.
  float relevo = (n1 - .5) * .95 + (n2 - .5) * .16 + .02;
  float la = clamp(a * 1.3 + relevo, 0., 1.), lb = clamp(b * 1.3 + relevo, 0., 1.);
  float ta = degraus(la), tb = degraus(lb);

  // Cada lado passa por mais de uma cor: ameixa, carmim, coral e pêssego; anil, azul, turquesa e menta.
  vec3 verm = paleta(ta, vec3(.36, .03, .3), vec3(.86, .08, .34), vec3(1., .42, .36), vec3(1., .8, .56));
  vec3 azul = paleta(tb, vec3(.1, .06, .4), vec3(.2, .32, .95), vec3(.18, .74, .96), vec3(.7, 1., .92));
  verm *= 1. - .42 * risco(la); azul *= 1. - .42 * risco(lb);
  float A = clamp(dE + dD, 0., 1.);
  vec3 cor = (verm * dE + azul * dD) / max(dE + dD, .001);
  // Pontinhos de impressão nas faixas escuras, como num livro antigo.
  vec2 rede = mat2(.707, -.707, .707, .707) * v * uTam / (uTam.x < 700. ? 5. : 6.5);
  cor *= 1. - .2 * (1. - smoothstep(.27, .33, length(fract(rede) - .5))) * (1. - step(.3, mix(tb, ta, lado)));
  cor = mix(cor, vec3(.12, .0, .16), borda * .7);

  // Onde as duas se encostam: veias de arco-íris e clarões que acendem a fumaça por dentro.
  float veia = exp(-abs(dx) * 34.) * smoothstep(.44, .80, n2) * uLuta * min(dE + dD, 1.);
  float clarao = pow(max(0., sin(uT * 7.3) * sin(uT * 11.9 + 1.)), 5.) * exp(-dx * dx * 16.) * uLuta;
  cor += (matiz(dx * 5. + uT * .4 + n2) * .85 + .35) * veia * 1.2 + matiz(uT * .7 + .8) * clarao * (.25 + .75 * max(ta, tb)) * .85;
  cor += vec3(1., .96, .9) * brilhos(p, uT) * min(A * 1.4, 1.) * (.35 + .65 * uEnche);
  vec3 bo = bolha(p, uT) * min(A * 1.4, 1.);
  cor = mix(cor, cor * 1.18 + .06, bo.z * .6);
  cor += (matiz(p.x * 3. + p.y * 5. + uT * .3) * .55 + .45) * bo.x * .7 + bo.y * .75;
  // Os olhinhos só aparecem onde a névoa é grossa (às vezes espiando por trás de uma faixa).
  vec4 ol = olhinho((p + balanco) * k + vec2(0., uT * .012), uT, lado);
  ol.a *= smoothstep(.46, .56, mix(lb, la, lado)) * min(dE + dD, 1.);
  cor = mix(cor, ol.rgb, ol.a);
  // No redemoinho o centro acende, mudando de cor.
  cor += (matiz(uT * .5) * .6 + .4) * exp(-raio * raio * 60.) * smoothstep(2., 6., uGiro) * .6;

  // A fumaça se abre para os lados (na volta), recortada e com contorno.
  float vao = abs(c.x) + (max(a, b) - .4) * .22 + (n1 - .47) * .25 - uVao;
  // E se desfaz: primeiro a rala, depois a grossa.
  float some = max(la, lb) * .6 + n1 * .5 - uSome * 1.35;
  A *= smoothstep(-.0025, .0025, vao) * smoothstep(-.012, .0, some);
  float rv = (vao - .007) / .0035, rs = (some - .016) / .008;
  cor = mix(cor, vec3(.12, .0, .16), max(exp(-rv * rv), exp(-rs * rs)) * .75);

  float fundo = uEscuro, fora = 1.;
  // O olho: a tinta preta é o buraco por onde se vê o outro lado.
  if (uEscala > 0.) {
    vec2 e = vec2(c.x, c.y * 16. / 9.) / uEscala + .5;
    float tinta = (e.x < 0. || e.x > 1. || e.y < 0. || e.y > 1.) ? 1. : texture2D(uOlho, e).r;
    fora = smoothstep(.12, .92, tinta);
    float beira = smoothstep(.02, .35, tinta) * (1. - smoothstep(.35, .95, tinta));
    // Brilho em volta da abertura.
    float halo = 1. - smoothstep(.0, .22, abs(length(vec2(c.x / .43, c.y / .225) / uEscala) - 1.));
    cor += (matiz(atan(c.y, c.x) * .16 + uT * .3) * .5 + .5) * halo * fora * .3 * (1. - uSome);
    A *= fora; fundo *= fora;
    cor += (matiz(atan(c.y, c.x) * .16 - uT * .4) * .6 + .55) * beira * .6;
    A = max(A, beira * .55 * (1. - uSome));
  }
  float total = A + fundo * (1. - A);
  vec4 sai = vec4(cor * A, total);

  // O sonho se confunde com a névoa: o céu de lá aparece derretido, com as cores girando.
  if (uDerrete > 0. && uTemSonho > 0.) {
    vec2 w = v + vec2(sin(v.y * 16. + uT * 4.) + .6 * sin(v.y * 41. - uT * 7.), cos(v.x * 13. - uT * 3.)) * .014 * uDerrete;
    vec3 m = texture2D(uSonho, cobre(w, prop)).rgb;
    m = mix(m, m.brg, .5 + .5 * sin(uT * 2.3)) * (.75 + .9 * matiz(length(c) * 2.6 - uT * .9));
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
        : sai.rgb.gbr + .2;
      // Cores de neon: o céu mais vivo, com os canais trocados ou tingido de arco-íris.
      d = pow(d, vec3(.75)) * 1.45;
      float qual = acaso(vec2(passo, 11.));
      d = qual > .72 ? d.gbr : qual > .48 ? d.bgr * 1.2 : qual > .24 ? floor(d * 3.) / 3. * (matiz(v.x + uT * .7) * 1.6 + .2) : d;
      d = mix(d, d * matiz(v.y * 2.4 + uT * .9) * 2.2, step(.5, acaso(vec2(passo, 13.))) * .6);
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
  const texturas = [textura(0, 0), textura(1, 255), textura(2, 0)];
  gl.uniform1i(u('uFumo'), 0); gl.uniform1i(u('uOlho'), 1); gl.uniform1i(u('uSonho'), 2);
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
  cobre: 4.9, olho: 5.3, fim: 8.4, ritmo: 0.8, comeco: 0,
  em: t => ({
    uEnche: suave(1.9, 3.7, t), uLuta: suave(1.3, 2.3, t) * (1 - 0.5 * suave(5.1, 6.1, t)), uGiro: 6.5 * suave(4.1, 6.5, t) ** 1.4,
    // O olho nasce pequeno, abre, e então a tela passa por dentro dele.
    uEscala: t < 5.3 ? 0 : 0.2 + 0.66 * suave(5.3, 6.5, t) + 9 * Math.max(0, (t - 6.3) / 2) ** 2.2,
    uSome: 1.1 * suave(6.9, 8.2, t), uVao: -1, uEscuro: 0.72 * suave(0, 2.4, t) * (1 - suave(7, 8.2, t)), uVence: 0,
    // A falha: um vazamento aqui e ali na briga, um surto forte na hora da troca, e outro quando o olho abre.
    uFalha: 0.16 * suave(2.4, 2.9, t) * (1 - suave(4.2, 4.5, t)) + 0.62 * suave(4.45, 4.7, t) * (1 - suave(5.15, 5.5, t))
      + 0.5 * suave(5.4, 5.7, t) * (1 - suave(6.5, 7.4, t)),
    uDerrete: suave(5.5, 6.1, t) * (1 - suave(6.9, 8.2, t)),
  }),
};
const VOLTA = {
  cobre: 1.35, olho: 99, fim: 3.6, ritmo: 1, comeco: 4.5,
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
  const { fumo, olho } = f;
  fumo.loop = true; fumo.playbackRate = roteiro.ritmo; fumo.currentTime = roteiro.comeco; fumo.play().catch(() => {});
  olho.pause(); olho.currentTime = 0;
  let t = 0, antes = 0, pressa = 1, coberto = false, abriu = false, espera = 0;
  const apressar = () => { pressa = 3; };
  const teclar = e => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); apressar(); } };
  gl.tela.addEventListener('pointerdown', apressar);
  addEventListener('keydown', teclar, true);
  addEventListener('resize', gl.medir);
  const acabar = () => {
    removeEventListener('keydown', teclar, true);
    removeEventListener('resize', gl.medir);
    fumo.pause(); olho.pause();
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
    if (t >= roteiro.olho) {
      if (!abriu) { abriu = true; olho.currentTime = 0; olho.playbackRate = pressa > 1 ? 3 : 1.6; olho.play().catch(() => {}); }
      gl.filme(1, olho);
    }
    const x = roteiro.em(t);
    x.uTemSonho = x.uFalha || x.uDerrete ? Number(gl.filme(2, sonho?.())) : 0;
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
