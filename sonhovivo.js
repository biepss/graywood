// O movimento leve do mapa do Sonhar, por cima do desenho do Inkarnate e sem mudar as cores dele (pedido do usuário):
// brilhos andando na água, as ondas chegando na costa, a lava pulsando, a sombra das nuvens e fiapos de névoa passando.
// Uma tela transparente em WebGL do tamanho da janela, que sabe a cada quadro onde o mapa está e o quanto foi aproximado.
// A máscara (movimento.webp) diz o que é cada ponto: vermelho = água, verde = distância da costa (0 a 400 unidades), azul = lava.

const VERTICE = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
const FRAGMENTO = `precision highp float;
uniform vec2 uTela;
uniform vec4 uMapa;      // onde o mapa está na tela: esquerda, topo, largura, altura (pixels)
uniform float uT, uLado; // o tempo e o lado do mapa em unidades
uniform sampler2D uM;
float acaso(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), u.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + vec2(1.0, 1.0)), u.x), u.y);
}
float nuvem(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * ruido(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
void main() {
  vec2 m = (vec2(gl_FragCoord.x, uTela.y - gl_FragCoord.y) - uMapa.xy) / uMapa.zw;
  if (m.x < 0.0 || m.y < 0.0 || m.x > 1.0 || m.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec2 p = m * uLado;
  float porPixel = uLado / uMapa.z;                  // unidades em cada pixel: de longe, só as ondas maiores
  vec3 c = texture2D(uM, m).rgb;
  vec3 luz = vec3(0.0);

  // a água: uma rede de brilhos deitada, que anda devagar e se desmancha; mais forte onde passa a lufada de vento
  if (c.r > 0.01) {
    vec2 q = p * vec2(0.45, 1.0) + ruido(p * 0.006 + uT * 0.05) * 30.0;
    float lufada = smoothstep(0.35, 0.75, nuvem(p * 0.0011 + vec2(uT * 0.03, uT * 0.012)));
    float larga = ruido(q * 0.02 + vec2(uT * 0.22, uT * 0.1)) + ruido(q * 0.027 - vec2(uT * 0.17, uT * 0.13));
    float fina = ruido(q * 0.06 + vec2(uT * 0.5, uT * 0.2)) + ruido(q * 0.075 - vec2(uT * 0.42, uT * 0.3));
    float brilho = pow(1.0 - abs(larga - 1.0), 9.0) * 0.6 + pow(1.0 - abs(fina - 1.0), 9.0) * 0.6 * (1.0 - smoothstep(2.5, 6.0, porPixel));
    luz += vec3(0.62, 0.86, 0.88) * brilho * (0.04 + 0.12 * lufada) * c.r;
    // as ondas que chegam na costa, em faixas que andam para a terra
    float d = c.g * 400.0;
    float onda = pow(0.5 + 0.5 * sin(d * 0.075 + uT * 1.15 + ruido(p * 0.01) * 4.0), 5.0);
    luz += vec3(0.72, 0.93, 0.92) * onda * exp(-d / 55.0) * smoothstep(0.0, 6.0, d) * 0.12 * c.r;
  }

  // a lava: o fogo corre morro abaixo e o clarão em volta respira
  float perto = 0.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; perto += texture2D(uM, m + vec2(cos(a), sin(a)) * 46.0 / uLado).b + texture2D(uM, m + vec2(cos(a + 0.4), sin(a + 0.4)) * 95.0 / uLado).b * 0.6; }
  if (c.b + perto > 0.01) {
    float respira = 0.75 + 0.25 * sin(uT * 1.3) * sin(uT * 0.47 + 1.0);
    float corre = ruido(p * 0.045 - vec2(0.0, uT * 0.55)) * 0.65 + ruido(p * 0.12 - vec2(0.0, uT * 0.9)) * 0.35;
    luz += vec3(1.0, 0.5, 0.12) * c.b * smoothstep(0.3, 0.75, corre) * 0.6 * respira;
    luz += vec3(1.0, 0.33, 0.06) * min(perto * 0.09, 0.3) * respira;
  }

  // a sombra das nuvens (bem fraca) e fiapos de névoa, cada um no seu passo
  float sombra = smoothstep(0.5, 0.78, nuvem(p * 0.00075 + vec2(-uT * 0.014, -uT * 0.006))) * 0.17;
  vec2 t = vec2(nuvem(p * 0.0016 + uT * 0.012), nuvem(p * 0.0016 + 5.2 - uT * 0.01));
  float nevoa = smoothstep(0.52, 0.85, nuvem(p * 0.0012 + t * 1.3 + vec2(-uT * 0.022, uT * 0.004))) * 0.15;
  float a = sombra * (1.0 - nevoa) + nevoa;
  gl_FragColor = vec4(vec3(0.9, 0.95, 0.97) * nevoa + luz * (1.0 - a), a);
}`;

// lado: o tamanho do mapa em unidades; antes(agora) roda no começo de cada quadro (é onde a câmera anda);
// ativo() diz se vale desenhar. Sem WebGL, o mapa fica parado, e só.
export function ligarMovimento({ tela, mascara, mapa, raiz, lado, antes, ativo }) {
  const gl = tela.getContext('webgl', { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return false;
  const sombra = (tipo, texto) => { const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sombra(gl.VERTEX_SHADER, VERTICE));
  gl.attachShader(prog, sombra(gl.FRAGMENT_SHADER, FRAGMENTO));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Movimento do mapa:', gl.getProgramInfoLog(prog)); return false; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mascara);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  const onde = Object.fromEntries(['uTela', 'uMapa', 'uT', 'uLado'].map(n => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1f(onde.uLado, lado);
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches, comeco = performance.now();
  requestAnimationFrame(function quadro(agora) {
    if (!raiz.isConnected) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
    requestAnimationFrame(quadro);
    antes?.(agora);
    if (!ativo()) return;
    // tudo aqui é macio: até 1,3 milhão de pixels basta
    const r = tela.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(1.3e6 / Math.max(1, r.width * r.height)));
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k)), m = mapa.getBoundingClientRect();
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(onde.uTela, w, h);
    gl.uniform4f(onde.uMapa, (m.left - r.left) * k, (m.top - r.top) * k, m.width * k, m.height * k);
    gl.uniform1f(onde.uT, parado ? 20 : 20 + (agora - comeco) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
  return true;
}
