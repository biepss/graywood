// A floresta da direita (floresta-2, a leste) de perto. A imagem é um pedaço dela que o usuário montou no Inkarnate
// (fundo/sonhar/floresta-leste.webp, 2000 × 1336, girada 90° para a direita, como o usuário pediu); a floresta continua para os lados, então as bordas do pedaço
// somem numa névoa que se mexe, por cima de um fundo borrado da própria floresta. Mais adiante, ligado a ela, há um
// pântano (sonhopantano.js), que usa daqui a preparação da imagem e a névoa das bordas.
// Aqui fica a vida da cena: pétalas das cerejeiras caindo (as que caem no riacho descem boiando), o brilho da água
// e a névoa das bordas. A máscara da água (floresta-leste-agua.png, 500 × 334) foi tirada das cores da imagem.

export const IMAGEM_FLORESTA = './fundo/sonhar/floresta-leste.webp?v=149';
const MASCARA_AGUA = './fundo/sonhar/floresta-leste-agua.png?v=149';
export const IW = 2000, IH = 1336;

// As cerejeiras (centro e raio, em pixels da imagem): de onde caem as pétalas.
const CEREJEIRAS = [[1785, 1015, 75], [1570, 770, 80], [1470, 155, 45], [1120, 640, 100], [940, 1090, 70], [835, 595, 45],
  [685, 145, 70], [435, 565, 50], [455, 1150, 85], [110, 1065, 55], [65, 95, 45]];
const ROSAS = ['#f6cad9', '#eaa8c2', '#fbe0ea', '#dc93b1', '#f2b8cd'];

// Prepara as duas telas paradas, uma vez: o pedaço com as bordas sumindo (transparentes) e o fundo borrado da mata
// (a imagem bem pequena, esticada: fica borrada sozinha). Feito no canvas, sem máscara nem filtro de CSS.
// Serve para qualquer pedaço de 2000 × 1336 (a floresta, o pântano); tom é o escurecido do fundo.
export const prepararFloresta = (telaFoto, telaFundo, telaMini = null) => prepararPedaco(IMAGEM_FLORESTA, telaFoto, telaFundo, telaMini);
export async function prepararPedaco(endereco, telaFoto, telaFundo, telaMini = null, tom = 'rgba(6,14,10,.42)') {
  const img = new Image();
  img.src = endereco;
  try { await img.decode(); } catch { return false; }
  telaFoto.width = IW; telaFoto.height = IH;
  const c = telaFoto.getContext('2d');
  c.drawImage(img, 0, 0, IW, IH);
  c.globalCompositeOperation = 'destination-in';
  const lados = c.createLinearGradient(0, 0, IW, 0);
  lados.addColorStop(0, 'rgba(0,0,0,0)'); lados.addColorStop(0.07, '#000'); lados.addColorStop(0.93, '#000'); lados.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = lados; c.fillRect(0, 0, IW, IH);
  const pontas = c.createLinearGradient(0, 0, 0, IH);
  pontas.addColorStop(0, 'rgba(0,0,0,0)'); pontas.addColorStop(0.09, '#000'); pontas.addColorStop(0.91, '#000'); pontas.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = pontas; c.fillRect(0, 0, IW, IH);
  c.globalCompositeOperation = 'source-over';
  if (telaMini) {
    telaMini.width = 800; telaMini.height = Math.round((800 * IH) / IW);
    // no mapa as bordas somem mais, para o pedaço se misturar ao terreno
    const m = telaMini.getContext('2d'), mw = telaMini.width, mh = telaMini.height;
    m.drawImage(img, 0, 0, mw, mh);
    m.globalCompositeOperation = 'destination-in';
    for (const [x1, y1] of [[mw, 0], [0, mh]]) {
      const gr = m.createLinearGradient(0, 0, x1, y1);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, '#000'); gr.addColorStop(0.8, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = gr; m.fillRect(0, 0, mw, mh);
    }
    m.globalCompositeOperation = 'source-over';
  }
  // o fundo: reduzido em dois passos (fica liso), escurecido
  const meio = document.createElement('canvas');
  meio.width = 200; meio.height = 134;
  meio.getContext('2d').drawImage(img, 0, 0, 200, 134);
  telaFundo.width = 50; telaFundo.height = 34;
  const f = telaFundo.getContext('2d');
  f.drawImage(meio, 0, 0, 50, 34);
  f.fillStyle = tom; f.fillRect(0, 0, 50, 34);
  return true;
}

// A água: devolve se um ponto (em pixels da imagem) é água e uma lista de pontos de água para os brilhos.
export async function carregarAgua(endereco = MASCARA_AGUA) {
  const img = new Image();
  img.src = endereco;
  try { await img.decode(); } catch { return { eAgua: () => false, pontos: [] }; }
  const w = img.naturalWidth, h = img.naturalHeight, tela = document.createElement('canvas');
  tela.width = w; tela.height = h;
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, w, h).data, pontos = [];
  const eAgua = (x, y) => {
    const i = Math.floor((x / IW) * w), j = Math.floor((y / IH) * h);
    return i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4] > 127;
  };
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) if (d[(j * w + i) * 4] > 127) pontos.push([(i + 0.5) * (IW / w), (j + 0.5) * (IH / h)]);
  return { eAgua, pontos };
}

// A vida da cena. telaPerto cobre o quadro da imagem (pétalas e brilhos, em pixels da imagem); telaNevoa cobre a
// camada inteira (a névoa das bordas, em pixels da tela, seguindo o quadro onde ele estiver, até no voo).
export function animarFloresta({ telaPerto, telaNevoa, quadro, camada, raiz, agua, ativo }) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cp = telaPerto.getContext('2d');
  const acaso = (a, b) => a + Math.random() * (b - a);
  const petalas = [], brilhos = [];
  const novaPetala = () => {
    const [cx, cy, r] = CEREJEIRAS[Math.floor(Math.random() * CEREJEIRAS.length)], a = acaso(0, 6.283), d = Math.sqrt(Math.random()) * r;
    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, z: acaso(0.55, 1), vz: acaso(0.05, 0.1), giro: acaso(0, 6.3), vg: acaso(1.2, 3),
      cor: ROSAS[Math.floor(Math.random() * ROSAS.length)], tam: acaso(4.5, 7), vida: 0, chao: null };
  };
  for (let i = 0; i < 50; i++) { const p = novaPetala(); p.z = Math.random(); petalas.push(p); }
  const nevoa = nevoaDasBordas(telaNevoa, camada, quadro);

  let antes = performance.now(), t = 0;
  function quadroDeVida(agora) {
    if (!raiz.isConnected) return;
    requestAnimationFrame(quadroDeVida);
    const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
    if (!ativo()) return;
    if (!parado) t += dt;
    const vento = parado ? 0 : 1;

    // ---- o quadro: as pétalas e os brilhos, em pixels da imagem ----
    let k = (quadro.offsetWidth / IW) * Math.min(devicePixelRatio || 1, 1.5);
    if (IW * k * IH * k > 2.4e6) k = Math.sqrt(2.4e6 / (IW * IH));
    const w = Math.max(1, Math.round(IW * k)), h = Math.max(1, Math.round(IH * k));
    if (telaPerto.width !== w || telaPerto.height !== h) { telaPerto.width = w; telaPerto.height = h; }
    cp.setTransform(w / IW, 0, 0, h / IH, 0, 0);
    cp.clearRect(0, 0, IW, IH);

    // os brilhos do riacho: pontinhos de luz que acendem e apagam na água
    if (!parado && agua.pontos.length && brilhos.length < 46 && Math.random() < dt * 30) {
      const [x, y] = agua.pontos[Math.floor(Math.random() * agua.pontos.length)];
      brilhos.push({ x: x + acaso(-4, 4), y: y + acaso(-4, 4), vida: 0, dura: acaso(0.8, 1.8), tam: acaso(2.5, 5.5) });
    }
    for (let i = brilhos.length - 1; i >= 0; i--) {
      const b = brilhos[i];
      b.vida += dt; b.x += 5 * dt; b.y += 2.5 * dt;
      if (b.vida >= b.dura) { brilhos.splice(i, 1); continue; }
      const a = Math.sin((Math.PI * b.vida) / b.dura) * 0.55;
      cp.fillStyle = `rgba(215,245,240,${a.toFixed(3)})`;
      cp.beginPath(); cp.ellipse(b.x, b.y, b.tam * 1.8, b.tam * 0.55, -0.35, 0, Math.PI * 2); cp.fill();
    }

    // as pétalas: caem rodopiando; na grama somem aos poucos; no riacho descem boiando com a corrente
    for (let i = petalas.length - 1; i >= 0; i--) {
      const p = petalas[i];
      p.vida += dt;
      if (p.z > 0) {
        p.z -= p.vz * dt * vento; p.giro += p.vg * dt * vento;
        p.x += (14 + Math.sin(t * 0.8 + p.giro) * 9) * dt * vento; p.y += (9 + Math.cos(t * 0.6 + p.giro) * 6) * dt * vento;
        if (p.z <= 0) { p.z = 0; p.chao = agua.eAgua(p.x, p.y) ? 'agua' : 'terra'; p.vida = 0; }
      } else if (p.chao === 'agua') {
        p.x -= 4 * dt * vento; p.y += 7 * dt * vento; p.giro += 0.2 * dt * vento;
        if (!agua.eAgua(p.x, p.y)) { p.x += 4 * dt * vento; p.y -= 7 * dt * vento; }   // não sobe na margem
      }
      const some = p.chao === 'terra' ? 1 - p.vida / 6 : p.chao === 'agua' ? 1 - p.vida / 12 : 1;
      if (some <= 0) { petalas.splice(i, 1); continue; }
      const tam = p.tam * (1 + p.z * 0.6), achata = p.z > 0 ? Math.abs(Math.cos(p.giro)) * 0.7 + 0.3 : 0.65;
      if (p.z > 0) {
        cp.globalAlpha = 0.22 * (1 - p.z * 0.6) * some; cp.fillStyle = '#0c1a0c';
        cp.beginPath(); cp.ellipse(p.x + p.z * 26, p.y + p.z * 34, tam, tam * 0.6, p.giro, 0, Math.PI * 2); cp.fill();
      }
      cp.globalAlpha = some * (p.chao === 'agua' ? 0.85 : 1); cp.fillStyle = p.cor;
      cp.beginPath(); cp.ellipse(p.x, p.y, tam, tam * 0.62 * achata, p.giro, 0, Math.PI * 2); cp.fill();
    }
    cp.globalAlpha = 1;
    if (!parado && petalas.length < 70 && Math.random() < dt * 9) petalas.push(novaPetala());

    nevoa(dt, t);
  }
  requestAnimationFrame(quadroDeVida);
}

// A névoa das bordas de um pedaço de perto: bolos de névoa espalhados pela beira do quadro, andando devagar ao longo
// dela, em pixels da tela, onde o quadro estiver (até no voo). Devolve a função que desenha um quadro.
export function nevoaDasBordas(telaNevoa, camada, quadro, cor = [196, 210, 222]) {
  const cn = telaNevoa.getContext('2d');
  const acaso = (a, b) => a + Math.random() * (b - a);
  const bolos = Array.from({ length: 40 }, (_, i) => ({ t: i / 34 + acaso(-0.01, 0.01), fora: acaso(-0.04, 0.1), r: acaso(0.14, 0.26), v: acaso(-0.004, 0.004), fase: acaso(0, 6.3), a: acaso(0.22, 0.42) }));
  const naBeira = (t, fora, w, h, m) => {      // um ponto do perímetro (t de 0 a 1), empurrado para fora (fora > 0) ou para dentro
    t = ((t % 1) + 1) % 1;
    const per = 2 * (w + h), s = t * per;
    if (s < w) return [s, -fora * m];
    if (s < w + h) return [w + fora * m, s - w];
    if (s < 2 * w + h) return [w - (s - w - h), h + fora * m];
    return [-fora * m, h - (s - 2 * w - h)];
  };
  const [r0, g0, b0] = cor, meio = cor.map(v => Math.round(v * 0.9)).join(','), fim = cor.map(v => Math.round(v * 0.82)).join(',');
  return (dt, t) => {
    const cam = camada.getBoundingClientRect(), q = quadro.getBoundingClientRect();
    const kn = Math.min(devicePixelRatio || 1, 1) * 0.5;      // meia resolução: é névoa, não precisa de nitidez
    const nw = Math.max(1, Math.round(cam.width * kn)), nh = Math.max(1, Math.round(cam.height * kn));
    if (telaNevoa.width !== nw || telaNevoa.height !== nh) { telaNevoa.width = nw; telaNevoa.height = nh; }
    cn.setTransform(kn, 0, 0, kn, 0, 0);
    cn.clearRect(0, 0, cam.width, cam.height);
    const ox = q.left - cam.left, oy = q.top - cam.top, lado = Math.min(q.width, q.height) * 1.3;
    for (const b of bolos) {
      b.t += b.v * dt;
      const [x, y] = naBeira(b.t, b.fora + Math.sin(t * 0.25 + b.fase) * 0.03, q.width, q.height, lado);
      const r = b.r * lado * (1 + Math.sin(t * 0.3 + b.fase) * 0.12), a = b.a * (0.85 + Math.sin(t * 0.4 + b.fase * 2) * 0.15);
      const g = cn.createRadialGradient(ox + x, oy + y, 0, ox + x, oy + y, r);
      g.addColorStop(0, `rgba(${r0},${g0},${b0},${a.toFixed(3)})`); g.addColorStop(0.55, `rgba(${meio},${(a * 0.45).toFixed(3)})`); g.addColorStop(1, `rgba(${fim},0)`);
      cn.fillStyle = g; cn.beginPath(); cn.arc(ox + x, oy + y, r, 0, Math.PI * 2); cn.fill();
    }
  };
}
