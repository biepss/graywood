// A vida do mapa do Sonhar, desenhada na placa de vídeo (WebGL) por cima do terreno:
//   as árvores e os enfeites (um atlas pintado, fundo/sonhar/mundo/arvores.png), cada um com a sua sombra, balançando
//   com o vento (rajadas que atravessam a mata como ondas); a fumaça da chaminé do chalé, a névoa das cachoeiras, a fumaça
//   do vulcão e as sombras das nuvens passando.
//   Numa segunda tela, por cima da hora azul (o que brilha): a lava, as brasas, as janelas do chalé, os cogumelos que
//   brilham e os vaga-lumes do pântano.
// Tudo em unidades do mapa; a câmera é lida a cada quadro (o elemento do mapa), como no mar.

const EPOCA = performance.now();

function compilar(gl, vs, fs) {
  const sombra = (tipo, texto) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sombra(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sombra(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, a = {};
  return { p, u: n => (u[n] ??= gl.getUniformLocation(p, n)), a: n => (a[n] ??= gl.getAttribLocation(p, n)) };
}
function instanciador(gl) {
  if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext)
    return { div: (l, d) => gl.vertexAttribDivisor(l, d), desenhar: (m, f, c, n) => gl.drawArraysInstanced(m, f, c, n) };
  const e = gl.getExtension('ANGLE_instanced_arrays');
  return e ? { div: (l, d) => e.vertexAttribDivisorANGLE(l, d), desenhar: (m, f, c, n) => e.drawArraysInstancedANGLE(m, f, c, n) } : null;
}
function contexto(tela) {
  const op = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false };
  return tela.getContext('webgl2', op) || tela.getContext('webgl', op);
}

const RUIDO = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const CAMERA = `
uniform vec4 uMapa;   // onde o mapa está na tela (pixels da tela de desenho)
uniform vec2 uMundo;  // o tamanho do mapa em unidades
uniform vec2 uTela;
vec4 naTela(vec2 u) { vec2 t = uMapa.xy + u / uMundo * uMapa.zw; return vec4(t.x / uTela.x * 2.0 - 1.0, 1.0 - t.y / uTela.y * 2.0, 0.0, 1.0); }`;

// ---------- árvores ----------
// tipos (linha do atlas = tipo): 0-15 árvores, 16-23 enfeites, 24 o chalé
const ARV_VS = `precision highp float;
attribute vec2 aCanto; attribute vec2 aPos; attribute float aTam; attribute vec2 aTipo;
uniform float uT; uniform float uQ; uniform float uSombra;
varying vec2 vUV; varying float vLuz; varying float vA; varying vec2 vLocal;
${CAMERA}${RUIDO}
void main() {
  vec2 pos = aPos / uQ; float tam = aTam / 100.0; float tipo = aTipo.x;
  float h = hash(pos);
  float plano = (tipo == 16.0 || tipo == 20.0 || tipo == 21.0 || tipo == 24.0) ? 1.0 : 0.0;
  float capim = (tipo == 17.0 || tipo == 18.0 || tipo == 19.0 || tipo == 22.0 || tipo == 23.0) ? 1.0 : 0.0;
  // o vento: rajadas que andam pela mata (manchas que atravessam o mapa) e o balanço de cada uma
  float raj = smoothstep(0.38, 0.9, vruido(pos * 0.0042 - vec2(0.86, 0.5) * uT * 0.3));
  float sopro = raj + 0.22 * sin(uT * (1.2 + h * 0.8) + h * 6.283) + 0.1 * sin(uT * 3.1 + h * 17.0) * capim;
  float flex = (1.0 - plano) * ((tipo == 2.0 || tipo == 12.0) ? 0.6 : (tipo == 7.0 ? 1.4 : 1.0)) * (1.0 + capim * 1.6);
  vec2 u;
  vUV = vec2(0.0); vLuz = 1.0; vA = 0.0; vLocal = vec2(0.0);
  if (uSombra > 0.5) {
    // a sombra: uma mancha no pé, puxada para o sudeste (a luz vem do noroeste)
    if (tipo == 20.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float sw = tam * (capim > 0.5 ? 0.42 : tipo == 24.0 ? 0.62 : 0.58), sh = tam * (tipo == 24.0 ? 0.32 : 0.2);
    vec2 c = pos + vec2(tam * 0.15 + (sopro - 0.3) * flex * tam * 0.012, tam * 0.025);
    u = c + vec2(aCanto.x * sw * 2.0, (aCanto.y - 0.5) * sh * 2.0);
    vLocal = vec2(aCanto.x * 2.0, (aCanto.y - 0.5) * 2.0);
    vA = capim > 0.5 ? 0.16 : (plano > 0.5 ? 0.3 : 0.36);
  } else {
    float idx = tipo * 8.0 + aTipo.y;
    vec2 cel = vec2(mod(idx, 16.0), floor(idx / 16.0 + 0.001));
    float vira = (h > 0.5 && tipo != 24.0) ? -1.0 : 1.0;
    float dobra = aCanto.y * aCanto.y * (sopro - 0.3) * 0.075 * flex;
    // a vitória-régia boia (sobe e desce devagar)
    float boia = tipo == 20.0 ? sin(uT * 0.9 + h * 6.283) * 0.4 : 0.0;
    u = pos + vec2((aCanto.x + dobra) * tam, -(aCanto.y * 128.0 - 6.0) / 128.0 * tam + boia);
    vUV = (cel + vec2(aCanto.x * vira + 0.5, 1.0 - aCanto.y)) / 16.0;
    // a rajada vira as folhas: a copa clareia um pouco quando ela passa
    vLuz = 1.0 + 0.1 * raj * (1.0 - plano) * (1.0 - capim * 0.5) + (h - 0.5) * 0.12;
  }
  gl_Position = naTela(u);
}`;
const ARV_FS = `precision mediump float;
uniform sampler2D uAtlas; uniform highp float uSombra;   // (a mesma precisão do vértice, que também a lê)
varying vec2 vUV; varying float vLuz; varying float vA; varying vec2 vLocal;
void main() {
  if (uSombra > 0.5) {
    float a = vA * (1.0 - smoothstep(0.3, 1.0, length(vLocal)));
    gl_FragColor = vec4(vec3(0.0, 0.015, 0.03) * a, a);
    return;
  }
  vec4 c = texture2D(uAtlas, vUV);
  if (c.a < 0.01) discard;
  gl_FragColor = vec4(min(c.rgb * vLuz, vec3(c.a)), c.a);
}`;

// ---------- partículas ----------
// tipo: 0 fumaça (chaminé), 1 névoa (cachoeira), 2 vaga-lume, 3 brilho parado, 4 brasa, 5 fumaça do vulcão
const PART_VS = `precision highp float;
attribute vec2 aOrigem; attribute vec4 aDados;   // tipo, semente, tamanho, cor (0 quente, 1 frio, 2 verde, 3 janela)
uniform float uT; uniform float uPx; uniform float uMaxPonto;
varying float vA; varying vec3 vCor; varying float vMacio;
${CAMERA}${RUIDO}
void main() {
  float tipo = aDados.x, s = aDados.y, tam = aDados.z, cor = aDados.w;
  vec2 pos = aOrigem; float a = 0.0, t = tam; vMacio = 1.0;
  vec3 c = vec3(1.0);
  if (tipo == 0.0) {          // fumaça: sobe, cresce, o vento leva para leste
    float f = fract(uT / 7.0 + s);
    pos += vec2(f * f * 16.0 + sin(uT * 0.7 + s * 9.0) * 2.0, -f * 34.0);
    t = mix(tam * 0.4, tam * 1.8, f); a = sin(f * 3.1416) * 0.42; c = vec3(0.78, 0.8, 0.84);
  } else if (tipo == 1.0) {   // névoa da cachoeira: se espalha e some
    float f = fract(uT / 2.6 + s);
    float ang = s * 40.0;
    pos += vec2(cos(ang) * f * 9.0, sin(ang) * f * 6.0 - f * 5.0);
    t = mix(tam * 0.5, tam * 1.6, f); a = (1.0 - f) * f * 1.6 * 0.5; c = vec3(0.92, 0.96, 1.0);
  } else if (tipo == 2.0) {   // vaga-lume: vagueia e pisca
    pos += vec2(sin(uT * 0.31 + s * 20.0) * 26.0 + sin(uT * 0.9 + s * 7.0) * 5.0, cos(uT * 0.23 + s * 13.0) * 18.0 + cos(uT * 1.1 + s * 3.0) * 4.0);
    a = smoothstep(0.55, 1.0, sin(uT * (1.4 + s) + s * 30.0) * 0.5 + 0.5); c = cor > 0.5 ? vec3(0.45, 0.95, 1.0) : vec3(0.85, 1.0, 0.45);
    vMacio = 2.2;
  } else if (tipo == 3.0) {   // brilho parado: pulsa devagar
    a = 0.55 + 0.25 * sin(uT * (0.8 + s * 0.6) + s * 10.0) + 0.1 * sin(uT * 3.7 + s * 4.0);
    c = cor < 0.5 ? vec3(1.0, 0.45, 0.12) : cor < 1.5 ? vec3(0.3, 0.85, 1.0) : cor < 2.5 ? vec3(0.6, 1.0, 0.6) : vec3(1.0, 0.78, 0.4);
    vMacio = 1.6;
  } else if (tipo == 4.0) {   // brasa: sobe e apaga
    float f = fract(uT / 3.2 + s);
    pos += vec2(sin(s * 50.0) * 6.0 + f * 7.0, -f * 30.0);
    a = (1.0 - f) * 0.9; c = vec3(1.0, 0.6, 0.2); vMacio = 2.5;
  } else {                    // fumaça do vulcão: coluna grande e escura
    float f = fract(uT / 16.0 + s);
    pos += vec2(f * 90.0 + sin(uT * 0.2 + s * 5.0) * 8.0, -f * 150.0);
    t = mix(tam * 0.35, tam * 1.6, f); a = sin(f * 3.1416) * 0.3; c = vec3(0.32, 0.31, 0.33);
  }
  vA = a; vCor = c;
  gl_Position = naTela(pos);
  gl_PointSize = clamp(t * uPx, 1.5, uMaxPonto);
}`;
const PART_FS = `precision mediump float;
varying float vA; varying vec3 vCor; varying float vMacio;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = vA * pow(max(0.0, 1.0 - r), vMacio);
  gl_FragColor = vec4(vCor * a, a);
}`;

// ---------- sombras das nuvens ----------
const NUVEM_VS = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
const NUVEM_FS = `precision mediump float;
uniform float uT; uniform vec4 uMapa; uniform vec2 uMundo; uniform vec2 uTela;
${RUIDO}
float nuvem(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vruido(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uTela.y - gl_FragCoord.y);
  vec2 p = (px - uMapa.xy) / uMapa.zw * uMundo;
  float n = nuvem(p * 0.0011 + vec2(-uT * 0.006, -uT * 0.0025));
  float a = smoothstep(0.52, 0.72, n) * 0.17;
  gl_FragColor = vec4(vec3(0.0, 0.01, 0.03) * a, a);
}`;

// Liga a vida. base: a pasta dos arquivos do mundo (termina com /). Devolve uma promessa com false se não der.
export async function ligarVida({ telaVida, telaBrilho, mapa, raiz, base, versao = '', ativo = () => true }) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = contexto(telaVida), gb = telaBrilho ? contexto(telaBrilho) : null;
  if (!gl) return false;
  const inst = instanciador(gl);
  if (!inst) return false;
  let arv, nuv, part, partB;
  try {
    arv = compilar(gl, ARV_VS, ARV_FS);
    nuv = compilar(gl, NUVEM_VS, NUVEM_FS);
    part = compilar(gl, PART_VS, PART_FS);
    partB = gb ? compilar(gb, PART_VS, PART_FS) : null;
  } catch (erro) { console.warn('Vida do Sonhar:', erro); return false; }

  const q = versao ? `?${versao}` : '';
  const [bin, info, atlas] = await Promise.all([
    fetch(`${base}arvores.bin${q}`).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
    fetch(`${base}mundo.json${q}`).then(r => (r.ok ? r.json() : null)).catch(() => null),
    new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `${base}arvores.webp${q}`; }),
  ]);
  if (!bin || !info || !atlas || !raiz.isConnected) return false;
  const { W, H, QX } = info;
  const n = bin.byteLength / 8;

  // ---- as árvores: um quadradinho por árvore, repetido para cada uma (instâncias) ----
  gl.useProgram(arv.p);
  const cantos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cantos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, 0, 0.5, 0, -0.5, 1, 0.5, 1]), gl.STATIC_DRAW);
  const dados = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, dados);
  gl.bufferData(gl.ARRAY_BUFFER, bin, gl.STATIC_DRAW);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  // as árvores vêm em ordem de y (as de cima primeiro); faixas de 100 unidades para desenhar só as que aparecem
  const ys = new Uint16Array(bin);
  const FAIXA = 100, nFaixas = Math.ceil(H / FAIXA) + 1, inicio = new Int32Array(nFaixas + 1);
  { let k = 0; for (let f = 0; f <= nFaixas; f++) { while (k < n && ys[k * 4 + 1] / QX < f * FAIXA) k++; inicio[f] = k; } }
  // cogumelos (tipo 13): cada um ganha um brilho
  const u8 = new Uint8Array(bin);
  const cogumelos = [];
  for (let k = 0; k < n; k++) if (u8[k * 8 + 6] === 13) cogumelos.push([ys[k * 4] / QX, ys[k * 4 + 1] / QX, ys[k * 4 + 2] / 100]);

  // ---- as partículas ----
  const rnd = (() => { let s = 12345; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const vida = [], brilho = [];
  const P = (lista, x, y, tipo, tam, cor = 0, semente = rnd()) => lista.push(x, y, tipo, semente, tam, cor);
  if (info.chale) {
    const [cx, cy] = info.chale, t = 34;
    // (as posições vêm do desenho do chalé no atlas: 256 pixels de trabalho = o tamanho dele)
    for (let i = 0; i < 7; i++) P(vida, cx + t * 0.19, cy - t * 0.68, 0, 6, 0, i / 7);
    P(brilho, cx - t * 0.22, cy - t * 0.2, 3, 6, 3); P(brilho, cx + t * 0.02, cy - t * 0.2, 3, 6, 3); P(brilho, cx + t * 0.18, cy - t * 0.23, 3, 5, 3);
  }
  for (const [x, y, , , w] of info.quedas || []) for (let i = 0; i < 9; i++) P(vida, x, y, 1, 5 + w * 0.6, 0, i / 9 + rnd() * 0.05);
  for (const [x, y] of info.lava || []) { P(brilho, x, y, 3, 18, 0); if (rnd() < 0.5) P(brilho, x, y, 4, 2.2, 0); }
  for (const [x, y] of info.vulcoes || []) {
    P(brilho, x, y, 3, 70, 0); P(brilho, x, y, 3, 34, 0);
    for (let i = 0; i < 10; i++) P(vida, x, y - 10, 5, 50, 0, i / 10);
    for (let i = 0; i < 14; i++) P(brilho, x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 30, 4, 2.5, 0);
  }
  if (info.pantano) { const [cx, cy] = info.pantano; for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 260; P(brilho, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 2, 2.6, 0); } }
  for (const [x, y, t] of cogumelos) { P(brilho, x, y - t * 0.62, 3, t * 1.1, 1); if (rnd() < 0.12) P(brilho, x, y - t * 0.4, 2, 2.2, 1); }
  const prepararParticulas = (g, prog, lista) => {
    g.useProgram(prog.p);
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(lista), g.STATIC_DRAW);
    const faixa = g.getParameter(g.ALIASED_POINT_SIZE_RANGE);
    return { b, n: lista.length / 6, max: faixa ? faixa[1] : 64 };
  };
  const pv = prepararParticulas(gl, part, vida);
  const pb = gb && brilho.length ? prepararParticulas(gb, partB, brilho) : null;
  const tri = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tri);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const medir = (tela, g, teto) => {
    const r = tela.getBoundingClientRect();
    let k = Math.min(devicePixelRatio || 1, 2);
    if (r.width * r.height * k * k > teto) k = Math.sqrt(teto / (r.width * r.height));
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    g.viewport(0, 0, w, h);
    return { r, k };
  };
  const camera = (g, prog, r, k, m) => {
    g.uniform4f(prog.u('uMapa'), (m.left - r.left) * k, (m.top - r.top) * k, m.width * k, m.height * k);
    g.uniform2f(prog.u('uMundo'), W, H);
    g.uniform2f(prog.u('uTela'), g.drawingBufferWidth, g.drawingBufferHeight);
  };
  const particulas = (g, prog, pp, r, k, m, t) => {
    g.useProgram(prog.p);
    camera(g, prog, r, k, m);
    g.uniform1f(prog.u('uT'), t);
    g.uniform1f(prog.u('uPx'), (m.width * k) / W);
    g.uniform1f(prog.u('uMaxPonto'), pp.max);
    g.bindBuffer(g.ARRAY_BUFFER, pp.b);
    const ao = prog.a('aOrigem'), ad = prog.a('aDados');
    g.enableVertexAttribArray(ao); g.vertexAttribPointer(ao, 2, g.FLOAT, false, 24, 0);
    g.enableVertexAttribArray(ad); g.vertexAttribPointer(ad, 4, g.FLOAT, false, 24, 8);
    g.drawArrays(g.POINTS, 0, pp.n);
    g.disableVertexAttribArray(ao); g.disableVertexAttribArray(ad);
  };

  function quadro(agora) {
    if (!raiz.isConnected) { gl.getExtension('WEBGL_lose_context')?.loseContext(); gb?.getExtension('WEBGL_lose_context')?.loseContext(); return; }
    requestAnimationFrame(quadro);
    if (!ativo()) return;
    const t = parado ? 30 : (agora - EPOCA) / 1000;
    const m = mapa.getBoundingClientRect();
    const { r, k } = medir(telaVida, gl, 4.2e6);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // só as faixas que aparecem (com folga para as copas, que sobem acima do pé)
    const y0 = ((r.top - m.top) / m.height) * H - 40, y1 = ((r.bottom - m.top) / m.height) * H + 60;
    const f0 = Math.max(0, Math.floor(y0 / FAIXA)), f1 = Math.min(nFaixas, Math.ceil(y1 / FAIXA));
    const de = inicio[f0], quantos = inicio[f1] - de;
    if (quantos > 0) {
      gl.useProgram(arv.p);
      camera(gl, arv, r, k, m);
      gl.uniform1f(arv.u('uT'), t); gl.uniform1f(arv.u('uQ'), QX);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(arv.u('uAtlas'), 0);
      const ac = arv.a('aCanto'), ap = arv.a('aPos'), at = arv.a('aTam'), ai = arv.a('aTipo');
      gl.bindBuffer(gl.ARRAY_BUFFER, cantos);
      gl.enableVertexAttribArray(ac); gl.vertexAttribPointer(ac, 2, gl.FLOAT, false, 0, 0); inst.div(ac, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, dados);
      const o = de * 8;
      gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.UNSIGNED_SHORT, false, 8, o); inst.div(ap, 1);
      gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 1, gl.UNSIGNED_SHORT, false, 8, o + 4); inst.div(at, 1);
      gl.enableVertexAttribArray(ai); gl.vertexAttribPointer(ai, 2, gl.UNSIGNED_BYTE, false, 8, o + 6); inst.div(ai, 1);
      gl.uniform1f(arv.u('uSombra'), 1); inst.desenhar(gl.TRIANGLE_STRIP, 0, 4, quantos);
      gl.uniform1f(arv.u('uSombra'), 0); inst.desenhar(gl.TRIANGLE_STRIP, 0, 4, quantos);
      for (const l of [ap, at, ai]) { inst.div(l, 0); gl.disableVertexAttribArray(l); }
      gl.disableVertexAttribArray(ac);
    }
    if (pv.n) particulas(gl, part, pv, r, k, m, t);
    // as sombras das nuvens, por cima de tudo
    gl.useProgram(nuv.p);
    camera(gl, nuv, r, k, m);
    gl.uniform1f(nuv.u('uT'), t);
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    const an = nuv.a('a'); gl.enableVertexAttribArray(an); gl.vertexAttribPointer(an, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(an);
    // o que brilha
    if (gb && pb) {
      const mb = medir(telaBrilho, gb, 2.5e6);
      gb.clearColor(0, 0, 0, 0); gb.clear(gb.COLOR_BUFFER_BIT);
      gb.enable(gb.BLEND); gb.blendFunc(gb.ONE, gb.ONE);
      particulas(gb, partB, pb, mb.r, mb.k, m, t);
    }
  }
  requestAnimationFrame(quadro);
  return true;
}
