// O céu vivo do Sonhar (na placa de vídeo). O cosmos fica lá no fundo; na frente passa uma fumaça de verdade
// (fundo/sonhar/fumo.mp4, em duas camadas). Os rasgos dos lugares são buracos nesse céu: em volta de cada um a fumaça
// gira e escorre para dentro sem parar, o cosmos se entorta como perto de um poço, a beira se acende com a luz do
// outro lado e a borda de fora afunda numa sombra. A forma de cada buraco é a mesma máscara de fumaça do rasgo
// (rasgo-1, 2 e 3.webp), alargada aos poucos para a luz e para a sombra. Os dois olhos das criaturas só puxam a fumaça.
// Sem placa de vídeo fica o céu de antes (a foto e o vídeo do cosmos).

const VERTICE = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

export const MAX_BURACOS = 12;
const FRAGMENTO = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uCosmos, uNevoa, uR1, uR2, uR3;
uniform vec2 uTela, uTamC, uTamN, uFocoC, uMouse;
uniform float uT, uTemN, uTemC;
uniform vec4 uP[${MAX_BURACOS}];   // cada buraco: centro e meia largura e meia altura da máscara (px)
uniform vec4 uQ[${MAX_BURACOS}];   // forma (0 = olho, 1 a 3 = rasgo), quanto está aberto (0 a 1), mouse em cima (0 a 1), fase
uniform int uN;

// Como o object-fit: cover, com o foco dado.
vec2 cobrir(vec2 uv, vec2 tam, vec2 foco) {
  float kt = tam.x / tam.y, ks = uTela.x / uTela.y;
  vec2 esc = ks > kt ? vec2(1., kt / ks) : vec2(ks / kt, 1.);
  return (uv - .5) * esc + .5 + (foco - .5) * (1. - esc);
}
float forma(float f, vec2 uv) {
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.;
  if (f < .5) return 1. - smoothstep(.22, .5, length(uv - .5));
  if (f < 1.5) return texture2D(uR1, uv).a;
  if (f < 2.5) return texture2D(uR2, uv).a;
  return texture2D(uR3, uv).a;
}
vec3 matiz(float h) { return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
float brilho(vec3 c) { return dot(c, vec3(.3, .45, .25)); }

// A fumaça: duas camadas do mesmo vídeo, uma maior e espelhada, que balançam devagar.
vec3 fumaca(vec2 q) {
  vec2 u = q / uTela;
  vec2 a = (u - .5) * .82 + .5 + vec2(sin(uT * .031), cos(uT * .023)) * .07 - uMouse * .018;
  vec2 b = (vec2(1. - u.x, u.y) - .5) * .58 + .5 + vec2(cos(uT * .019), sin(uT * .027)) * .12 - uMouse * .03;
  vec3 c1 = texture2D(uNevoa, cobrir(a, uTamN, vec2(.5))).rgb;
  vec3 c2 = texture2D(uNevoa, cobrir(b, uTamN, vec2(.5))).rgb;
  return c1 * 1.1 + c2.brg * vec3(1.1, .55, .9) * .6;
}

void main() {
  vec2 px = vec2(vUv.x, 1. - vUv.y) * uTela;
  vec2 gira = vec2(0.), puxa = vec2(0.), roda = vec2(0.);
  float sombra = 0., junto = 0., dentro = 0.;
  vec3 luz = vec3(0.);
  for (int i = 0; i < ${MAX_BURACOS}; i++) {
    if (i >= uN) break;
    vec4 P = uP[i], Q = uQ[i];
    if (Q.y <= .001) continue;
    vec2 d = px - P.xy, e = d / P.zw;
    float r = length(e);
    float olho = Q.x < .5 ? .45 : 1.;
    // Perto do buraco tudo é torcido em volta dele e puxado para dentro.
    float forca = Q.y * olho * exp(-max(r - .55, 0.) * 1.05);
    float ang = forca * (1.05 + .35 * sin(uT * .17 + Q.w) + .5 * Q.z);
    float c = cos(ang), s = sin(ang);
    gira += mat2(c, -s, s, c) * d - d;
    puxa += d * forca;
    roda += vec2(-d.y, d.x) * forca;
    // Em volta, a fumaça se junta e o céu afunda numa sombra de funil, que some aos poucos.
    float perto = exp(-max(r - .75, 0.) * 1.9);
    junto += perto * Q.y * olho;
    if (max(abs(e.x), abs(e.y)) > 1.9) continue;
    // A forma do buraco e ela mesma um pouco alargada: a beira acesa e um halo.
    vec2 m = e * .5;
    float a0 = forma(Q.x, m + .5);
    float a1 = forma(Q.x, m / 1.09 + .5);
    float a2 = forma(Q.x, m / 1.32 + .5);
    if (Q.x > .5) {
      float beira = (max(a1 - a0 * .9, 0.) + max(a2 - a1, 0.) * .3) * Q.y * (.8 + .9 * Q.z);
      luz += beira * mix(vec3(1., .88, 1.), matiz(.72 + .1 * sin(Q.w + uT * .05)), .5);
      dentro = max(dentro, a0 * Q.y);
    }
    sombra += (1. - a1) * perto * Q.y * olho * .75;
  }
  vec2 par = uMouse * vec2(-.012, -.009);
  // O cosmos, bem atrás: entortado perto dos buracos, como uma lente.
  vec3 fundo = vec3(.02, .01, .04);
  if (uTemC > .5) fundo = texture2D(uCosmos, cobrir(((px + gira * .45 + puxa * .22) / uTela - .5) * .96 + .5 + par, uTamC, uFocoC)).rgb;
  // A fumaça escorre para dentro: duas fases que se revezam, cada uma descendo um pouco em espiral.
  vec3 fum = vec3(0.);
  if (uTemN > .5) {
    float f1 = fract(uT * .085), f2 = fract(uT * .085 + .5);
    vec2 base = px + gira;
    vec3 s1 = fumaca(base + (puxa * .55 + roda * .35) * f1);
    vec3 s2 = fumaca(base + (puxa * .55 + roda * .35) * f2);
    fum = mix(s1, s2, abs(1. - 2. * f1));
  }
  float j = min(junto, 1.);
  vec3 tom = fum * (.95 + 1.1 * j) + matiz(.8 + .08 * sin(uT * .04)) * brilho(fum) * j * .7;
  vec3 cor = 1. - (1. - fundo) * (1. - clamp(tom, 0., 1.));
  cor *= 1. - .7 * min(sombra, 1.);
  // A luz do outro lado vaza mais onde passa fumaça: a beira tremeluz com ela.
  cor += luz * (.45 + 1.4 * min(brilho(fum), .55));
  cor = mix(cor, vec3(.012, .006, .024), dentro * .8);
  gl_FragColor = vec4(cor, 1.);
}`;

// cosmos(): de onde vem o cosmos agora (o vídeo, ou a foto enquanto ele não chega).
export function criarCeuVivo({ cosmos, nevoa, rasgos, focoCosmos = [0.5, 0.5] }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'sonhar-ceu-vivo';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;

  const compilar = (tipo, fonte) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fonte); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICE));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENTO));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (erro) { console.warn('Céu vivo indisponível:', erro); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['uCosmos', 'uNevoa', 'uR1', 'uR2', 'uR3', 'uTela', 'uTamC', 'uTamN', 'uFocoC', 'uMouse', 'uT', 'uTemN', 'uTemC', 'uP', 'uQ', 'uN']
    .map(n => [n, gl.getUniformLocation(prog, n)]));

  const tex = [0, 1, 2, 3, 4].map(unidade => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    return t;
  });
  ['uCosmos', 'uNevoa', 'uR1', 'uR2', 'uR3'].forEach((n, i) => gl.uniform1i(U[n], i));
  gl.uniform2f(U.uFocoC, focoCosmos[0], focoCosmos[1]);
  const subir = (unidade, fonte) => {
    gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, tex[unidade]);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fonte); return true; } catch { return false; }
  };

  // As máscaras dos rasgos sobem uma vez só.
  rasgos.forEach((src, i) => { const img = new Image(); img.onload = () => subir(2 + i, img); img.src = src; });
  // A fumaça: um vídeo em laço, sem som.
  const fumo = document.createElement('video');
  fumo.muted = fumo.defaultMuted = fumo.loop = fumo.playsInline = true;
  fumo.setAttribute('muted', ''); fumo.setAttribute('playsinline', '');
  fumo.preload = 'auto'; fumo.src = nevoa;

  // Um quadro de vídeo só sobe de novo quando ele mudou.
  const visto = new Map();
  const novoQuadro = f => {
    if (f.tagName !== 'VIDEO') { const ja = visto.get(f) === 'foto'; if (f.complete && f.naturalWidth) visto.set(f, 'foto'); return !!(f.complete && f.naturalWidth) && !ja; }
    if (f.readyState < 2 || !f.videoWidth) return false;
    const ja = visto.get(f) === f.currentTime; visto.set(f, f.currentTime); return !ja;
  };
  let temC = false, temN = false;

  const P = new Float32Array(MAX_BURACOS * 4), Q = new Float32Array(MAX_BURACOS * 4);
  let escala = 1;
  function medir() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    // Uns dois terços da resolução: o cosmos e a fumaça são macios, e o celular agradece.
    escala = Math.min(1, devicePixelRatio || 1) * (w * h > 1.2e6 ? 0.58 : 0.72);
    const cw = Math.max(2, Math.round(w * escala)), ch = Math.max(2, Math.round(h * escala));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
    return true;
  }

  // buracos: [{ x, y, mw, mh, forma, aberto, perto, fase }], em px do próprio canvas (como ele aparece na página).
  function desenhar({ t, mx, my, buracos }) {
    if (gl.isContextLost() || !medir()) return;
    const c = cosmos();
    if (c && novoQuadro(c) && subir(0, c)) {
      gl.uniform2f(U.uTamC, c.videoWidth || c.naturalWidth, c.videoHeight || c.naturalHeight);
      if (!temC) { temC = true; canvas.classList.add('pronto'); }
    }
    if (novoQuadro(fumo) && subir(1, fumo)) { gl.uniform2f(U.uTamN, fumo.videoWidth, fumo.videoHeight); temN = true; }
    gl.uniform1f(U.uTemC, temC ? 1 : 0);
    gl.uniform1f(U.uTemN, temN ? 1 : 0);
    const n = Math.min(MAX_BURACOS, buracos.length);
    P.fill(0); Q.fill(0);
    for (let i = 0; i < n; i++) {
      const b = buracos[i];
      P.set([b.x * escala, b.y * escala, Math.max(1, b.mw * escala), Math.max(1, b.mh * escala)], i * 4);
      Q.set([b.forma, b.aberto, b.perto, b.fase], i * 4);
    }
    gl.uniform4fv(U.uP, P); gl.uniform4fv(U.uQ, Q); gl.uniform1i(U.uN, n);
    gl.uniform2f(U.uTela, canvas.width, canvas.height);
    gl.uniform2f(U.uMouse, mx, my);
    gl.uniform1f(U.uT, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    canvas, desenhar,
    tocar: () => fumo.play().catch(() => {}),
    parar: () => fumo.pause(),
  };
}
