// O céu vivo do Sonhar (na placa de vídeo). O céu é tinta de verdade se abrindo na água (fundo/sonhar/abismo.mp4,
// já pintada de violeta). Os rasgos dos lugares são buracos nessa tinta: em volta de cada um ela gira e escorre para
// dentro sem parar, se junta mais acesa na beira e afunda numa sombra de funil por fora. As beiras da tinta se separam
// em vermelho de um lado e verde do outro, mais forte perto dos buracos. A forma de cada buraco é a mesma máscara de
// fumaça do rasgo (rasgo-1, 2 e 3.webp), alargada aos poucos para a luz e para a sombra. Os dois olhos das criaturas
// só puxam a tinta. Sem placa de vídeo fica o vídeo sozinho (ou a foto dele).

const VERTICE = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

export const MAX_BURACOS = 12;
const FRAGMENTO = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uCeu, uR1, uR2, uR3;
uniform vec2 uTela, uTam, uFoco, uMouse;
uniform float uT, uTem;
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
float brilho(vec3 c) { return dot(c, vec3(.34, .22, .44)); }

// A tinta: respira devagar, deriva um pouco e foge do mouse.
vec3 tinta(vec2 q) {
  if (uTem < .5) return vec3(.02, .01, .04);
  vec2 u = q / uTela;
  float z = .93 + .03 * sin(uT * .043);
  vec2 a = (u - .5) * z + .5 + vec2(sin(uT * .021), cos(uT * .017)) * .014 - uMouse * vec2(.014, .01);
  return texture2D(uCeu, cobrir(a, uTam, uFoco)).rgb;
}
// A tinta escorrendo: duas fases que se revezam, cada uma descendo um pouco em espiral para dentro dos buracos.
vec3 escorre(vec2 q, vec2 fluxo, float f1, float f2, float w) {
  return mix(tinta(q + fluxo * f1), tinta(q + fluxo * f2), w);
}

void main() {
  vec2 px = vec2(vUv.x, 1. - vUv.y) * uTela;
  vec2 gira = vec2(0.), puxa = vec2(0.), roda = vec2(0.), lente = vec2(0.);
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
    lente += e / max(r, .001) * forca;
    // Em volta, a tinta se junta e o céu afunda numa sombra de funil, que some aos poucos.
    float perto = exp(-max(r - .75, 0.) * 1.9);
    junto += perto * Q.y * olho;
    // Longe da forma, a sombra continua sumindo sozinha (sem a máscara, que ali já é zero).
    if (max(abs(e.x), abs(e.y)) > 1.9) { sombra += perto * Q.y * olho * .85; continue; }
    // A forma do buraco e ela mesma um pouco alargada: a beira acesa e um halo.
    vec2 m = e * .5;
    float a0 = forma(Q.x, m + .5);
    float a1 = forma(Q.x, m / 1.09 + .5);
    float a2 = forma(Q.x, m / 1.32 + .5);
    if (Q.x > .5) {
      float beira = (max(a1 - a0 * .9, 0.) + max(a2 - a1, 0.) * .3) * Q.y * (.8 + .9 * Q.z);
      luz += beira * mix(vec3(1., .9, 1.), matiz(.74 + .08 * sin(Q.w + uT * .05)), .45);
      dentro = max(dentro, a0 * Q.y);
    }
    sombra += (1. - a1) * perto * Q.y * olho * .85;
  }
  vec2 base = px + gira * .55;
  vec2 fluxo = puxa * .5 + roda * .32;
  float f1 = fract(uT * .07), f2 = fract(uT * .07 + .5), w = abs(1. - 2. * f1);
  // A tinta fica funda: os meios-tons afundam, só os fios mais acesos seguram a luz.
  vec3 cor = pow(escorre(base, fluxo, f1, f2, w), vec3(1.18)) * .84;
  // As beiras se separam: vermelho de um lado, verde do outro (mais perto dos buracos, mais longe).
  vec2 o = vec2(1.4, .4) + uMouse * vec2(2.2, 1.6) + lente * 7.;
  float l = brilho(cor);
  float lv = brilho(escorre(base + o, fluxo, f1, f2, w)), lz = brilho(escorre(base - o, fluxo, f1, f2, w));
  cor += vec3(1., .1, .2) * max(lv - l, 0.) * 1.5 + vec3(.12, 1., .42) * max(lz - l, 0.) * 1.2;
  float j = min(junto, 1.);
  cor = cor * (1. + .5 * j) + matiz(.8 + .06 * sin(uT * .04)) * brilho(cor) * j * .3;
  cor *= 1. - .78 * min(sombra, 1.);
  // A luz do outro lado vaza mais onde passa tinta: a beira tremeluz com ela.
  cor += luz * (.5 + 1.3 * min(brilho(cor), .5));
  cor = mix(cor, vec3(.012, .006, .024), dentro * .8);
  gl_FragColor = vec4(cor, 1.);
}`;

// ceu(): de onde vem o céu agora (o vídeo, ou a foto enquanto ele não chega).
export function criarCeuVivo({ ceu, rasgos, foco = [0.5, 0.5] }) {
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
  const U = Object.fromEntries(['uCeu', 'uR1', 'uR2', 'uR3', 'uTela', 'uTam', 'uFoco', 'uMouse', 'uT', 'uTem', 'uP', 'uQ', 'uN']
    .map(n => [n, gl.getUniformLocation(prog, n)]));

  const tex = [0, 1, 2, 3].map(unidade => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    return t;
  });
  ['uCeu', 'uR1', 'uR2', 'uR3'].forEach((n, i) => gl.uniform1i(U[n], i));
  gl.uniform2f(U.uFoco, foco[0], foco[1]);
  const subir = (unidade, fonte) => {
    gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, tex[unidade]);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fonte); return true; } catch { return false; }
  };

  // As máscaras dos rasgos sobem uma vez só.
  rasgos.forEach((src, i) => { const img = new Image(); img.onload = () => subir(1 + i, img); img.src = src; });

  // Um quadro de vídeo só sobe de novo quando ele mudou.
  const visto = new Map();
  const novoQuadro = f => {
    if (f.tagName !== 'VIDEO') { const ja = visto.get(f) === 'foto'; if (f.complete && f.naturalWidth) visto.set(f, 'foto'); return !!(f.complete && f.naturalWidth) && !ja; }
    if (f.readyState < 2 || !f.videoWidth) return false;
    const ja = visto.get(f) === f.currentTime; visto.set(f, f.currentTime); return !ja;
  };
  let tem = false;

  const P = new Float32Array(MAX_BURACOS * 4), Q = new Float32Array(MAX_BURACOS * 4);
  let escala = 1;
  function medir() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    // Uns dois terços da resolução: a tinta é macia, e o celular agradece.
    escala = Math.min(1, devicePixelRatio || 1) * (w * h > 1.2e6 ? 0.6 : 0.74);
    const cw = Math.max(2, Math.round(w * escala)), ch = Math.max(2, Math.round(h * escala));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
    return true;
  }

  // buracos: [{ x, y, mw, mh, forma, aberto, perto, fase }], em px do próprio canvas (como ele aparece na página).
  function desenhar({ t, mx, my, buracos }) {
    if (gl.isContextLost() || !medir()) return;
    const c = ceu();
    if (c && novoQuadro(c) && subir(0, c)) {
      gl.uniform2f(U.uTam, c.videoWidth || c.naturalWidth, c.videoHeight || c.naturalHeight);
      if (!tem) { tem = true; canvas.classList.add('pronto'); }
    }
    gl.uniform1f(U.uTem, tem ? 1 : 0);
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

  return { canvas, desenhar };
}
