// O mar e a névoa do mapa do Sonhar, calculados na placa de vídeo (WebGL), quadro a quadro.
//   O mar: ondas de verdade (relevo que se mexe, com luz, reflexo do céu da hora azul e brilho nas cristas),
//   água mais clara e rasa perto da costa e espuma que chega na praia em faixas. Fica atrás do terreno.
//   A névoa: só nas beiradas da tela, macia, que se enrola e anda devagar. Fica na frente do mapa.
// Os dois ocupam a tela inteira; o mar sabe onde o mapa está (e o quanto a câmera aproximou) a cada quadro,
// por isso continua nítido quando se chega perto de uma região.

// Um relógio só para todos os mares: o da ilha de perto e o do mapa batem no mesmo instante.
const EPOCA = performance.now();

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
uniform vec2 uDe;        // onde o canto de cima à esquerda fica, nessas unidades (o mar da ilha de perto é o mesmo do mapa)
uniform float uT;
uniform sampler2D uCosta; // r: perto da costa, g: um pouco mais longe, b: bem longe (borrões da terra)
uniform sampler2D uDoce;  // rios e lagos: rg = direção da correnteza, b = quanto é água doce
uniform float uTemDoce, uClima;   // uClima: 1 no mundo grande (gelo no norte, água morna no sul)
${RUIDO}
float nuvem(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * ruido(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
// Células (Voronoi): x = distância ao centro mais perto, y = folga até a borda com a vizinha, z = um acaso da célula.
vec3 celula(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), c = o + vec2(acaso(i + o), acaso(i + o + 31.7)) * 0.85 + 0.075;
    float d = length(c - f);
    if (d < d1) { d2 = d1; d1 = d; id = acaso(i + o + 7.1); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2 - d1, id);
}
// As ondas: muitas ondas somadas, cada uma vinda de um lado (quase todas com o vento, de cima à esquerda),
// com crista fina e vale largo; as compridas (o mar de fundo) andam mais depressa que as curtas, como no mar de
// verdade. agito: quanto vento há ali (as ondas curtas crescem com ele; nas calmarias a água fica quase lisa).
float altura(vec2 p, float agito) {
  vec2 w = p + vec2(ruido(p * 0.015), ruido(p * 0.015 + 7.3)) * 18.0;
  float h = 0.0, soma = 0.0, peso = 1.0, freq = 0.034;
  for (int i = 0; i < 15; i++) {
    float ang = 0.75 + 1.15 * sin(float(i) * 12.9898 + 0.7);
    float x = dot(vec2(cos(ang), sin(ang)), w) * freq - uT * sqrt(freq) * 4.2 + float(i) * 1.7;
    h += exp(sin(x) - 1.0) * peso * mix(1.0, agito, smoothstep(2.0, 7.0, float(i))); soma += peso;
    freq *= 1.2; peso *= 0.8;
  }
  return h / soma * 2.0;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uTela.y - gl_FragCoord.y);
  vec2 m = (px - uMapa.xy) / uMapa.zw;          // 0..1 no mapa
  vec2 p = uDe + m * uTam;                       // unidades do desenho
  vec4 c = texture2D(uCosta, clamp(m, 0.0, 1.0));

  // O vento chega em lufadas: manchas grandes que andam devagar, umas com a água encrespada, outras quase paradas.
  float lufada = nuvem(p * 0.0032 + vec2(uT * 0.05, uT * 0.02));
  float agito = mix(0.55, 1.6, smoothstep(0.28, 0.72, lufada)) * mix(0.7, 1.0, smoothstep(0.05, 0.4, c.b));
  float e = 0.45;
  float h0 = altura(p, agito), hx = altura(p + vec2(e, 0.0), agito), hy = altura(p + vec2(0.0, e), agito);
  vec3 n = normalize(vec3((h0 - hx) / e * 15.0, (h0 - hy) / e * 15.0, 1.0));

  // A cor da água: funda e escura longe, verde-azulada e clara no raso, com o fundo de areia aparecendo perto da praia.
  float raso = smoothstep(0.0, 0.5, c.b), rasinho = smoothstep(0.1, 0.5, c.g);
  vec3 agua = mix(vec3(0.035, 0.13, 0.27), vec3(0.08, 0.29, 0.43), raso);
  agua = mix(agua, vec3(0.16, 0.44, 0.49), rasinho * 0.85);
  agua = mix(agua, vec3(0.27, 0.46, 0.43), rasinho * 0.3 * smoothstep(0.3, 0.8, ruido(p * 0.045)));
  agua *= 0.88 + 0.24 * ruido(p * 0.006 + vec2(uT * 0.02, 0.0));   // manchas grandes de correnteza
  // a beira da plataforma: onde o raso acaba, a água escurece de repente (o fundo some)
  agua *= 1.0 - 0.12 * smoothstep(0.03, 0.09, c.b) * (1.0 - smoothstep(0.1, 0.22, c.b)) * uClima;
  // o clima: mar morno e turquesa no sul, frio e cinza-azulado no norte
  float morno = smoothstep(3800.0, 5200.0, p.y) * uClima, frio = (1.0 - smoothstep(450.0, 1050.0, p.y)) * uClima;
  agua = mix(agua, vec3(0.08, 0.42, 0.48), rasinho * morno * 0.55);
  agua = mix(agua, agua * vec3(0.8, 0.92, 1.0) + vec3(0.03, 0.04, 0.05), frio * 0.7);

  // A terra fica acima do mar: faz sombra na água, do lado oposto ao resto de luz (que vem do alto, à esquerda).
  float sombra = texture2D(uCosta, clamp(m - vec2(7.0, 9.0) / uTam, 0.0, 1.0)).r;
  agua *= 1.0 - 0.42 * smoothstep(0.15, 0.85, sombra);

  // A luz: o céu da hora azul (com nuvens escuras passando) se reflete nas encostas das ondas.
  vec3 luz = normalize(vec3(-0.45, -0.55, 0.7)), olho = vec3(0.0, 0.0, 1.0);
  vec3 r = reflect(-olho, n);
  float difusa = max(dot(n, luz), 0.0);
  float fresnel = 0.03 + 0.6 * pow(1.0 - max(n.z, 0.0), 5.0);
  vec3 ceu = mix(vec3(0.24, 0.32, 0.62), vec3(0.62, 0.68, 0.95), clamp(0.5 - r.y * 0.8, 0.0, 1.0));
  float nuvens = smoothstep(0.42, 0.78, nuvem(p * 0.0024 + r.xy * 0.6 + vec2(uT * 0.008, uT * 0.003)));
  ceu = mix(ceu, vec3(0.13, 0.16, 0.32), nuvens * 0.6);
  vec3 cor = agua * (0.68 + 0.42 * difusa) + ceu * fresnel;
  // onde não venta, a água fica lisa e espelha mais o céu; onde a lufada passa, fica mais escura e áspera
  float calma = 1.0 - smoothstep(0.45, 1.0, agito);
  cor = mix(cor, cor * 0.92 + ceu * 0.09, calma * (1.0 - rasinho));
  cor *= 1.0 - 0.07 * smoothstep(0.9, 1.4, agito);
  cor += vec3(0.03, 0.12, 0.13) * max(h0 - 0.9, 0.0) * 0.5;           // luz atravessando a crista
  cor += vec3(0.72, 0.78, 1.0) * pow(max(dot(r, luz), 0.0), 240.0) * 0.45 * (1.0 - nuvens * 0.7); // o brilho na água
  cor += vec3(0.5, 0.56, 0.8) * pow(max(dot(r, luz), 0.0), 45.0) * 0.12 * (1.0 - nuvens * 0.6);   // o brilho espalhado nas encostas

  // No raso, a luz que passa pelas ondas desenha uma rede fraca no fundo.
  float rede = ruido(p * 0.08 + vec2(uT * 0.35, uT * 0.22)) + ruido(p * 0.12 - vec2(uT * 0.27, -uT * 0.31));
  cor += vec3(0.08, 0.16, 0.15) * pow(1.0 - abs(rede - 1.0), 7.0) * rasinho * (1.0 - smoothstep(0.35, 0.6, c.r));

  // A espuma: faixas que vêm do mar e quebram na praia, e a beira que sobe e desce na areia.
  float torto = ruido(p * 0.018) * 4.0 + ruido(p * 0.07) * 1.6;
  // as ondas que chegam e batem na costa: faixas que andam para a terra, mais rápidas e marcadas perto dela
  float chegada = sin(c.g * 30.0 - uT * 1.7 + torto) * 0.5 + 0.5;
  float zona = smoothstep(0.03, 0.2, c.g) * (1.0 - smoothstep(0.4, 0.5, c.g));
  float rendado = smoothstep(0.35, 0.8, ruido(p * 0.11 + vec2(uT * 0.35, -uT * 0.2)) * 0.6 + ruido(p * 0.35 - uT * 0.3) * 0.4);
  float espuma = pow(smoothstep(0.5, 1.0, chegada), 2.0) * zona * (0.35 + 0.65 * rendado) * 0.85;
  cor += vec3(0.07, 0.12, 0.14) * smoothstep(0.6, 1.0, chegada) * zona;   // a água que sobe na frente de cada onda
  float vai = sin(uT * 0.8 + torto * 0.7) * 0.07;                    // a onda que espraia e volta
  espuma += smoothstep(0.22 + vai, 0.44 + vai, c.r) * (0.35 + 0.65 * rendado);
  cor *= 1.0 - 0.18 * smoothstep(0.3, 0.5, c.r) * (1.0 - smoothstep(0.22 + vai, 0.44 + vai, c.r));   // a areia molhada
  espuma += smoothstep(1.45, 1.8, h0) * 0.45 * rendado * (1.0 - raso) * smoothstep(0.9, 1.3, agito);   // carneirinhos onde venta
  cor = mix(cor, vec3(0.82, 0.87, 0.94), clamp(espuma, 0.0, 1.0) * 0.75);

  // O gelo do norte: placas soltas (células, como gelo de verdade quebrado), com canais de água entre elas, que andam
  // devagar; mais juntas e maiores perto do polo, poucas e pequenas onde o frio acaba.
  if (frio > 0.01) {
    vec2 q = p + vec2(uT * 0.8, uT * 0.25);
    float quer = frio * 1.15 + c.b * 0.25 - 0.2 + 0.5 * (nuvem(q * 0.0035) - 0.5);
    float placa = 0.0, borda = 0.0;
    for (int k = 0; k < 2; k++) {
      float esc = k == 0 ? 0.011 : 0.03;
      vec3 v = celula(q * esc + float(k) * 7.7);
      float fica = step(v.z, quer - float(k) * 0.12);
      float s = smoothstep(0.05, 0.1, v.y) * fica;
      borda = max(borda, smoothstep(0.0, 0.05, v.y) * fica * (1.0 - s));
      placa = max(placa, s);
    }
    vec3 corGelo = mix(vec3(0.76, 0.85, 0.93), vec3(0.93, 0.96, 1.0), ruido(q * 0.12)) * (0.88 + 0.2 * difusa);
    cor = mix(cor, vec3(0.3, 0.52, 0.64), borda * 0.6);
    cor = mix(cor, corGelo, placa);
  }
  // Os rios e os lagos (aparecem pelos buracos do terreno): água doce, mais verde; nos rios as ondinhas
  // descem com a correnteza, nos lagos o vento faz ondinhas lentas e o céu se espelha.
  if (uTemDoce > 0.5) {
    vec4 dz = texture2D(uDoce, clamp(m, 0.0, 1.0));
    float doce = smoothstep(0.04, 0.3, dz.b);
    if (doce > 0.001) {
      vec2 fl = (dz.rg - 128.0 / 255.0) * 2.0;
      float vel = clamp(length(fl) * 1.2, 0.0, 1.0);
      float t1 = fract(uT * 0.2), t2 = fract(uT * 0.2 + 0.5), pf = abs(t1 - 0.5) * 2.0;
      vec2 a1 = p - fl * t1 * 18.0, a2 = p - fl * t2 * 18.0 + vec2(5.3, 2.1);
      float r1 = ruido(a1 * 0.32) * 0.55 + ruido(a1 * 0.85) * 0.3 + ruido(a1 * 2.1) * 0.15;
      float r2 = ruido(a2 * 0.32) * 0.55 + ruido(a2 * 0.85) * 0.3 + ruido(a2 * 2.1) * 0.15;
      float corre = mix(r1, r2, pf);
      float lago = ruido(p * 0.1 + vec2(uT * 0.05, uT * 0.03)) * 0.55 + ruido(p * 0.3 - vec2(uT * 0.06, -uT * 0.05)) * 0.3 + ruido(p * 0.9 + vec2(uT * 0.1, 0.0)) * 0.15;
      float o = mix(lago, corre, vel);
      float fundo = smoothstep(0.35, 1.0, dz.b);
      vec3 cd = mix(vec3(0.15, 0.33, 0.33), vec3(0.06, 0.19, 0.24), fundo);
      cd = mix(cd, cd * vec3(0.85, 0.95, 1.05), frio);
      cd *= 0.86 + 0.28 * o;
      vec3 ceuD = mix(vec3(0.3, 0.38, 0.62), vec3(0.6, 0.66, 0.9), o);
      cd += ceuD * (0.1 + 0.08 * (1.0 - vel));
      cd += vec3(0.75, 0.82, 1.0) * pow(smoothstep(0.62, 0.95, o), 3.0) * (0.3 + 0.25 * vel);   // brilhos
      cd = mix(cd, vec3(0.75, 0.84, 0.86), smoothstep(0.85, 1.0, corre) * vel * 0.35);           // espuminha na correnteza
      cor = mix(cor, cd, doce);
    }
  }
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
  const w = 800, h = Math.round((800 * H) / W);
  const tela = document.createElement('canvas');
  tela.width = w; tela.height = h;
  const ctx = tela.getContext('2d');
  ctx.scale(w / W, h / H);
  ctx.fillStyle = '#fff';
  for (const d of caminhos) ctx.fill(new Path2D(d));
  for (const { img, x, y, w: iw, h: ih } of imagens) ctx.drawImage(img, x, y, iw, ih);
  const cru = ctx.getImageData(0, 0, w, h).data, base = new Float32Array(w * h);
  for (let i = 0; i < base.length; i++) base[i] = cru[i * 4 + 3] / 255;
  const [perto, medio, longe] = [2, 6, 28].map(r => borrar(Float32Array.from(base), w, h, r));
  const pixels = new Uint8Array(w * h * 4);
  for (let i = 0; i < base.length; i++) {
    pixels[i * 4] = perto[i] * 255; pixels[i * 4 + 1] = medio[i] * 255; pixels[i * 4 + 2] = longe[i] * 255; pixels[i * 4 + 3] = 255;
  }
  return { w, h, pixels };
}

// Liga o mar e a névoa. telaMar fica atrás do mapa, telaNevoa na frente; mapa é o elemento que se move
// (a câmera), raiz é o mapa inteiro (quando sai da página, tudo para). Devolve false se não houver WebGL.
// telaNevoa é opcional; ativo() diz se vale desenhar agora (um mar escondido atrás de outro não precisa).
// antes(agora) roda no começo de cada quadro: é onde o mapa anda, para o mar ler a posição já do mesmo quadro.
export function ligarMarENevoa({ telaMar, telaNevoa = null, mapa, raiz, caminhos = [], imagens = [], W, H, ativo = () => true, antes = null, ondas = null, costaPronta = null, doce = null, clima = 0 }) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opcoes = { antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
  const glMar = telaMar.getContext('webgl', { ...opcoes, alpha: false });
  const glNevoa = telaNevoa ? telaNevoa.getContext('webgl', { ...opcoes, alpha: true, premultipliedAlpha: true }) : null;
  if (!glMar || (telaNevoa && !glNevoa)) return false;
  let mar, nevoa;
  try { mar = programa(glMar, MAR); nevoa = glNevoa ? programa(glNevoa, NEVOA) : null; } catch (erro) { console.warn('Mar do Sonhar:', erro); return false; }

  // a costa: pronta (uma imagem com os três borrões, no mapa grande) ou calculada aqui
  const filtros = () => { for (const [k, v] of [[glMar.TEXTURE_MIN_FILTER, glMar.LINEAR], [glMar.TEXTURE_MAG_FILTER, glMar.LINEAR], [glMar.TEXTURE_WRAP_S, glMar.CLAMP_TO_EDGE], [glMar.TEXTURE_WRAP_T, glMar.CLAMP_TO_EDGE]]) glMar.texParameteri(glMar.TEXTURE_2D, k, v); };
  glMar.pixelStorei(glMar.UNPACK_COLORSPACE_CONVERSION_WEBGL, glMar.NONE);
  glMar.pixelStorei(glMar.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const tex = glMar.createTexture();
  glMar.activeTexture(glMar.TEXTURE0);
  glMar.bindTexture(glMar.TEXTURE_2D, tex);
  if (costaPronta) glMar.texImage2D(glMar.TEXTURE_2D, 0, glMar.RGBA, glMar.RGBA, glMar.UNSIGNED_BYTE, costaPronta);
  else { const costa = mapaDaCosta(caminhos, W, H, imagens); glMar.texImage2D(glMar.TEXTURE_2D, 0, glMar.RGBA, costa.w, costa.h, 0, glMar.RGBA, glMar.UNSIGNED_BYTE, costa.pixels); }
  filtros();
  glMar.uniform1i(mar('uCosta'), 0);
  // a água doce (rios e lagos), se houver
  glMar.uniform1f(mar('uTemDoce'), doce ? 1 : 0);
  glMar.uniform1f(mar('uClima'), clima);
  glMar.uniform1i(mar('uDoce'), 1);
  const texDoce = glMar.createTexture();
  glMar.activeTexture(glMar.TEXTURE1);
  glMar.bindTexture(glMar.TEXTURE_2D, texDoce);
  if (doce) glMar.texImage2D(glMar.TEXTURE_2D, 0, glMar.RGBA, glMar.RGBA, glMar.UNSIGNED_BYTE, doce);
  else glMar.texImage2D(glMar.TEXTURE_2D, 0, glMar.RGBA, 1, 1, 0, glMar.RGBA, glMar.UNSIGNED_BYTE, new Uint8Array([128, 128, 0, 255]));
  filtros();
  glMar.activeTexture(glMar.TEXTURE0);
  // ondas: { de: [x, y], tam: [w, h] } põe este mar no mesmo lugar e na mesma escala de outro (sem isso, o próprio W × H)
  glMar.uniform2f(mar('uTam'), ...(ondas?.tam || [W, H]));
  glMar.uniform2f(mar('uDe'), ...(ondas?.de || [0, 0]));

  // Quantos pixels desenhar: nítido, mas sem pesar (o mar até ~1,6 milhão de pixels; a névoa, macia, em metade).
  const medir = (tela, gl, fracao, teto) => {
    const r = tela.getBoundingClientRect();
    let k = Math.min(devicePixelRatio || 1, 1.5) * fracao;
    if (r.width * r.height * k * k > teto) k = Math.sqrt(teto / (r.width * r.height));
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; gl.viewport(0, 0, w, h); }
    return { r, k };
  };
  function quadro(agora) {
    if (!raiz.isConnected) { glMar.getExtension('WEBGL_lose_context')?.loseContext(); glNevoa?.getExtension('WEBGL_lose_context')?.loseContext(); return; }
    requestAnimationFrame(quadro);
    antes?.(agora);
    if (!ativo()) return;
    const t = parado ? 40 : (agora - EPOCA) / 1000;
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
