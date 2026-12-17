// O mar e a névoa do mapa do Sonhar, calculados na placa de vídeo (WebGL), quadro a quadro.
//   O mar: ondas de verdade (relevo que se mexe, com luz, reflexo do céu da hora azul e brilho nas cristas),
//   água mais clara e rasa perto da costa e espuma que chega na praia em faixas. Fica atrás do terreno.
//   A névoa: só nas beiradas da tela, macia, que se enrola e anda devagar. Fica na frente do mapa.
// Os dois ocupam a tela inteira; o mar sabe onde o mapa está (e o quanto a câmera aproximou) a cada quadro,
// por isso continua nítido quando se chega perto de uma região.

const VERTICE = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';

const RUIDO = `
float acaso(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), u.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + vec2(1.0, 1.0)), u.x), u.y);
}`;

const MAR = `precision highp float;
uniform vec2 uTela;      // tamanho da tela em pixels
uniform vec4 uMapa;      // onde o mapa está na tela: esquerda, topo, largura, altura (pixels)
uniform vec2 uTam;       // o tamanho do mapa em unidades do desenho
uniform float uT;
uniform sampler2D uCosta; // r: perto da costa, g: um pouco mais longe, b: bem longe (borrões da terra)
${RUIDO}
// As ondas: muitas ondas somadas, cada uma vinda de um lado (quase todas com o vento, de cima à esquerda),
// com crista fina e vale largo; as compridas andam mais depressa que as curtas, como no mar de verdade.
float altura(vec2 p) {
  vec2 w = p + vec2(ruido(p * 0.015), ruido(p * 0.015 + 7.3)) * 18.0;
  float h = 0.0, soma = 0.0, peso = 1.0, freq = 0.055;
  for (int i = 0; i < 14; i++) {
    float ang = 0.75 + 1.15 * sin(float(i) * 12.9898 + 0.7);
    float x = dot(vec2(cos(ang), sin(ang)), w) * freq - uT * sqrt(freq) * 3.2 + float(i) * 1.7;
    h += exp(sin(x) - 1.0) * peso; soma += peso;
    freq *= 1.19; peso *= 0.8;
  }
  return h / soma * 2.0;
}void main() {
  vec2 px = vec2(gl_FragCoord.x, uTela.y - gl_FragCoord.y);
  vec2 m = (px - uMapa.xy) / uMapa.zw;          // 0..1 no mapa
  vec2 p = m * uTam;                             // unidades do desenho
  float e = 0.45;
  float h0 = altura(p), hx = altura(p + vec2(e, 0.0)), hy = altura(p + vec2(0.0, e));
  vec3 n = normalize(vec3((h0 - hx) / e * 11.0, (h0 - hy) / e * 11.0, 1.0));
  vec4 c = texture2D(uCosta, clamp(m, 0.0, 1.0));

  // A cor da água: funda e escura longe, verde-azulada e clara no raso.
  float raso = smoothstep(0.0, 0.5, c.b), rasinho = smoothstep(0.1, 0.5, c.g);
  vec3 agua = mix(vec3(0.05, 0.17, 0.32), vec3(0.08, 0.30, 0.44), raso);
  agua = mix(agua, vec3(0.17, 0.45, 0.50), rasinho * 0.85);
  agua *= 0.88 + 0.24 * ruido(p * 0.006 + vec2(uT * 0.02, 0.0));   // manchas grandes de correnteza

  // A luz: o resto de claridade vem do alto, à esquerda; o céu da hora azul se reflete nas encostas das ondas.
  vec3 luz = normalize(vec3(-0.45, -0.55, 0.7)), olho = vec3(0.0, 0.0, 1.0);
  vec3 r = reflect(-olho, n);
  float difusa = max(dot(n, luz), 0.0);
  float fresnel = 0.02 + 0.6 * pow(1.0 - max(n.z, 0.0), 5.0);
  vec3 ceu = mix(vec3(0.24, 0.32, 0.62), vec3(0.62, 0.68, 0.95), clamp(0.5 - r.y * 0.8, 0.0, 1.0));
  vec3 cor = agua * (0.7 + 0.4 * difusa) + ceu * fresnel;
  cor += vec3(0.03, 0.12, 0.13) * max(h0 - 0.9, 0.0) * 0.5;           // luz atravessando a crista
  cor += vec3(0.72, 0.78, 1.0) * pow(max(dot(r, luz), 0.0), 240.0) * 0.4; // o brilho na água

  // A espuma: faixas que vêm do mar e quebram na praia, e a beira sempre branca.
  float torto = ruido(p * 0.018) * 4.0 + ruido(p * 0.07) * 1.6;
  float chegada = sin(c.g * 30.0 - uT * 1.1 + torto) * 0.5 + 0.5;
  float zona = smoothstep(0.03, 0.2, c.g) * (1.0 - smoothstep(0.4, 0.5, c.g));
  float rendado = smoothstep(0.35, 0.8, ruido(p * 0.11 + vec2(uT * 0.35, -uT * 0.2)) * 0.6 + ruido(p * 0.35 - uT * 0.3) * 0.4);
  float espuma = pow(smoothstep(0.55, 1.0, chegada), 2.0) * zona * rendado * 0.55;
  espuma += smoothstep(0.24, 0.46, c.r) * (0.35 + 0.65 * rendado);
  espuma += smoothstep(1.55, 1.85, h0) * 0.25 * rendado * (1.0 - raso);            // carneirinhos no mar aberto
  cor = mix(cor, vec3(0.82, 0.87, 0.94), clamp(espuma, 0.0, 1.0) * 0.75);
  gl_FragColor = vec4(cor, 1.0);
}`;

const NEVOA = `precision mediump float;
uniform vec2 uTela;
uniform float uT;
${RUIDO}
float nuvem(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * ruido(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
void main() {
  vec2 px = gl_FragCoord.xy;
  float lado = min(uTela.x, uTela.y);
  float d = min(min(px.x, uTela.x - px.x), min(px.y, uTela.y - px.y)) / lado;   // 0 na beirada da tela
  vec2 q = px / lado * 3.2;
  vec2 torce = vec2(nuvem(q + vec2(uT * 0.025, 0.0)), nuvem(q + vec2(5.2, 1.3) - uT * 0.018));
  float n = nuvem(q + 1.7 * torce + vec2(uT * 0.012, uT * 0.008));
  float borda = 1.0 - smoothstep(0.0, 0.1, d - (n - 0.5) * 0.08);
  float a = clamp(borda * borda * (0.35 + 0.85 * n), 0.0, 0.92);
  vec3 cor = mix(vec3(0.58, 0.64, 0.82), vec3(0.86, 0.89, 0.97), n);
  gl_FragColor = vec4(cor * a, a);
}`;

function programa(gl, fonte) {
  const sombra = (tipo, texto) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sombra(gl.VERTEX_SHADER, VERTICE));
  gl.attachShader(p, sombra(gl.FRAGMENT_SHADER, fonte));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  return nome => gl.getUniformLocation(p, nome);
}

// Borrão rápido (três passadas de média), para saber o quanto cada ponto do mar está perto da terra.
function borrar(v, w, h, raio) {
  const tmp = new Float32Array(v.length);
  for (let passo = 0; passo < 3; passo++) {
    for (let y = 0; y < h; y++) {
      let soma = 0;
      for (let x = -raio; x <= raio; x++) soma += v[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = soma / (2 * raio + 1);
        soma += v[y * w + Math.min(w - 1, x + raio + 1)] - v[y * w + Math.max(0, x - raio)];
      }
    }
    for (let x = 0; x < w; x++) {
      let soma = 0;
      for (let y = -raio; y <= raio; y++) soma += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        v[y * w + x] = soma / (2 * raio + 1);
        soma += tmp[Math.min(h - 1, y + raio + 1) * w + x] - tmp[Math.max(0, y - raio) * w + x];
      }
    }
  }
  return v;
}

// A terra em três borrões (perto, médio, longe), guardados nas cores de uma imagem pequena.
// A terra vem de caminhos (SVG) e de imagens recortadas ({ img, x, y, w, h }, a parte opaca é terra).
function mapaDaCosta(caminhos, W, H, imagens = []) {
  const w = 400, h = Math.round((400 * H) / W);
  const tela = document.createElement('canvas');
  tela.width = w; tela.height = h;
  const ctx = tela.getContext('2d');
  ctx.scale(w / W, h / H);
  ctx.fillStyle = '#fff';
  for (const d of caminhos) ctx.fill(new Path2D(d));
  for (const { img, x, y, w: iw, h: ih } of imagens) ctx.drawImage(img, x, y, iw, ih);
  const cru = ctx.getImageData(0, 0, w, h).data, base = new Float32Array(w * h);
  for (let i = 0; i < base.length; i++) base[i] = cru[i * 4 + 3] / 255;
  const [perto, medio, longe] = [1, 3, 14].map(r => borrar(Float32Array.from(base), w, h, r));
  const pixels = new Uint8Array(w * h * 4);
  for (let i = 0; i < base.length; i++) {
    pixels[i * 4] = perto[i] * 255; pixels[i * 4 + 1] = medio[i] * 255; pixels[i * 4 + 2] = longe[i] * 255; pixels[i * 4 + 3] = 255;
  }
  return { w, h, pixels };
}

// Liga o mar e a névoa. telaMar fica atrás do mapa, telaNevoa na frente; mapa é o elemento que se move
// (a câmera), raiz é o mapa inteiro (quando sai da página, tudo para). Devolve false se não houver WebGL.
// telaNevoa é opcional; ativo() diz se vale desenhar agora (um mar escondido atrás de outro não precisa).
export function ligarMarENevoa({ telaMar, telaNevoa = null, mapa, raiz, caminhos, imagens = [], W, H, ativo = () => true }) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opcoes = { antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
  const glMar = telaMar.getContext('webgl', { ...opcoes, alpha: false });
  const glNevoa = telaNevoa ? telaNevoa.getContext('webgl', { ...opcoes, alpha: true, premultipliedAlpha: true }) : null;
  if (!glMar || (telaNevoa && !glNevoa)) return false;
  let mar, nevoa;
  try { mar = programa(glMar, MAR); nevoa = glNevoa ? programa(glNevoa, NEVOA) : null; } catch (erro) { console.warn('Mar do Sonhar:', erro); return false; }

  const costa = mapaDaCosta(caminhos, W, H, imagens);
  const tex = glMar.createTexture();
  glMar.bindTexture(glMar.TEXTURE_2D, tex);
  glMar.texImage2D(glMar.TEXTURE_2D, 0, glMar.RGBA, costa.w, costa.h, 0, glMar.RGBA, glMar.UNSIGNED_BYTE, costa.pixels);
  for (const [k, v] of [[glMar.TEXTURE_MIN_FILTER, glMar.LINEAR], [glMar.TEXTURE_MAG_FILTER, glMar.LINEAR], [glMar.TEXTURE_WRAP_S, glMar.CLAMP_TO_EDGE], [glMar.TEXTURE_WRAP_T, glMar.CLAMP_TO_EDGE]]) glMar.texParameteri(glMar.TEXTURE_2D, k, v);
  glMar.uniform1i(mar('uCosta'), 0);
  glMar.uniform2f(mar('uTam'), W, H);

  // Quantos pixels desenhar: nítido, mas sem pesar (o mar até ~1,6 milhão de pixels; a névoa, macia, em metade).
  const medir = (tela, gl, fracao, teto) => {
    const r = tela.getBoundingClientRect();
    let k = Math.min(devicePixelRatio || 1, 1.5) * fracao;
    if (r.width * r.height * k * k > teto) k = Math.sqrt(teto / (r.width * r.height));
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; gl.viewport(0, 0, w, h); }
    return { r, k };
  };
  const inicio = performance.now();
  function quadro(agora) {
    if (!raiz.isConnected) { glMar.getExtension('WEBGL_lose_context')?.loseContext(); glNevoa?.getExtension('WEBGL_lose_context')?.loseContext(); return; }
    requestAnimationFrame(quadro);
    if (!ativo()) return;
    const t = parado ? 40 : (agora - inicio) / 1000;
    const { r, k } = medir(telaMar, glMar, 1, 1.6e6), m = mapa.getBoundingClientRect();
    glMar.uniform2f(mar('uTela'), telaMar.width, telaMar.height);
    glMar.uniform4f(mar('uMapa'), (m.left - r.left) * k, (m.top - r.top) * k, m.width * k, m.height * k);
    glMar.uniform1f(mar('uT'), t);
    glMar.drawArrays(glMar.TRIANGLES, 0, 3);
    if (!glNevoa) return;
    medir(telaNevoa, glNevoa, 0.5, 5e5);
    glNevoa.uniform2f(nevoa('uTela'), telaNevoa.width, telaNevoa.height);
    glNevoa.uniform1f(nevoa('uT'), t);
    glNevoa.drawArrays(glNevoa.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(quadro);
  return true;
}
