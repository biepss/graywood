// O Jardim das Hespérides de perto: a ilha pintada quadro a quadro num canvas, no jeito dos mapas do Inkarnate
// (inspirada na referência que o usuário mandou, sem copiar): um platô de outono cercado de falésias de pedra,
// chão cor de ferrugem, árvores de folha vermelha, moitas verdes, sebes laranja, a grande árvore dourada no meio
// (com as maçãs de ouro), um laguinho, pedras, flores, cogumelos e folhas boiando no mar em volta.
// O desenho usa as mesmas unidades do mapa (1600 × 900). O mar e a névoa vêm de sonhomar.js.

const W = 1600, H = 900;
const ALTURA = 64;                 // a altura das falésias (o quanto a base aparece abaixo do platô)
// Da referência (2000 × 1336) para as unidades do mapa, com a ilha um pouco à esquerda (o painel fica à direita).
const R = (x, y) => [(x - 1045) * 0.7 + 660, (y - 710) * 0.7 + 470];
export const CENTRO_ILHA = [660, 470];

function sorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function criarRuido(semente) {
  const rnd = sorteio(semente), tab = new Float32Array(512);
  for (let i = 0; i < 512; i++) tab[i] = rnd();
  const v = (i, j) => tab[((i * 73856093) ^ (j * 19349663)) & 511];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = v(i, j) + (v(i + 1, j) - v(i, j)) * ux, b = v(i, j + 1) + (v(i + 1, j + 1) - v(i, j + 1)) * ux;
    return a + (b - a) * uy;
  };
}
const ruido = criarRuido(4905);
const fbm = (x, y) => ruido(x, y) * 0.5 + ruido(x * 2.1, y * 2.1) * 0.3 + ruido(x * 4.3, y * 4.3) * 0.2;

// ---------- A forma da ilha ----------
// O contorno do platô, da referência, no sentido do relógio.
const BORDA = [[330, 560], [360, 470], [440, 405], [560, 352], [700, 330], [850, 316], [1000, 304], [1150, 290], [1300, 288],
  [1450, 298], [1555, 330], [1600, 400], [1612, 500], [1592, 600], [1660, 640], [1740, 700], [1782, 800], [1748, 890], [1660, 935],
  [1520, 962], [1360, 976], [1200, 986], [1050, 990], [900, 985], [770, 974], [645, 955], [540, 918], [450, 858], [380, 780], [340, 680]].map(([x, y]) => R(x, y));

function contornar(pts, passos = 10) {
  const n = pts.length, saida = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < passos; s++) {
      const t = s / passos, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      saida.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  // um pouco de irregularidade, para a beira não ficar lisa
  const cx = CENTRO_ILHA[0], cy = CENTRO_ILHA[1];
  return saida.map(([x, y]) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, e = (fbm(x * 0.03, y * 0.03) - 0.5) * 14;
    return [x + (dx / d) * e, y + (dy / d) * e];
  });
}
export const TOPO = contornar(BORDA);
export const BASE = TOPO.map(([x, y]) => [x, y + ALTURA]);
const caminho = pts => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
export const CAMINHOS_ILHA = [caminho(TOPO), caminho(BASE)];
const p2d = pts => new Path2D(caminho(pts));

// Onde está a beira de baixo (sul) do platô numa coluna x: o maior y do contorno ali.
function sulEm(x) {
  let melhor = -Infinity;
  for (let i = 0, n = TOPO.length; i < n; i++) {
    const [x1, y1] = TOPO[i], [x2, y2] = TOPO[(i + 1) % n];
    if ((x1 <= x && x2 >= x) || (x2 <= x && x1 >= x)) {
      const t = x2 === x1 ? 0 : (x - x1) / (x2 - x1);
      melhor = Math.max(melhor, y1 + (y2 - y1) * t);
    }
  }
  return melhor;
}

// ---------- Ajudantes de pintura ----------
const mistura = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = s => Math.round(((pa >> s) & 255) + ((((pb >> s) & 255) - ((pa >> s) & 255)) * t));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};
function sombraMacia(ctx, x, y, rx, ry, forca) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(28,10,2,${forca})`); g.addColorStop(0.6, `rgba(28,10,2,${forca * 0.55})`); g.addColorStop(1, 'rgba(28,10,2,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Uma copa de árvore (ou moita): muitos tufos de folhas, cada um com o seu lado de luz (alto, à esquerda) e de sombra,
// pintados de fora para dentro e de baixo para cima, para os de cima cobrirem os de baixo.
// paleta: [escuro, meio-escuro, meio, claro, brilho].
function copa(ctx, rnd, cx, cy, r, paleta, { folha = 2.6, tufo = 0.16, contorno = false, frutos = null, sombra = 0.5 } = {}) {
  if (sombra) sombraMacia(ctx, cx + r * 0.32, cy + r * 0.36, r * 1.08, r * 0.95, sombra);
  const lobos = [[cx, cy, r * 0.62]], nl = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < nl; i++) {
    const a = (i / nl) * Math.PI * 2 + rnd() * 0.7, d = r * (0.38 + rnd() * 0.16);
    lobos.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.34 + rnd() * 0.18)]);
  }
  const altura = (x, y) => {
    let h = -1;
    for (const [lx, ly, lr] of lobos) h = Math.max(h, 1 - Math.hypot(x - lx, y - ly) / lr);
    return h;
  };
  // o fundo escuro, para não sobrar buraco entre os tufos
  ctx.fillStyle = paleta[0];
  for (const [x, y, lr] of lobos) { ctx.beginPath(); ctx.arc(x, y, lr * 0.92, 0, Math.PI * 2); ctx.fill(); }
  const rt = Math.max(2.2, r * tufo), tufos = [];
  const quantos = Math.round((r * r * 3.2) / (rt * rt));
  for (let t = 0; t < quantos * 6 && tufos.length < quantos; t++) {
    const x = cx + (rnd() * 2 - 1) * r, y = cy + (rnd() * 2 - 1) * r, h = altura(x, y);
    if (h > -0.08) tufos.push([x, y, h, rt * (0.75 + rnd() * 0.55)]);
  }
  tufos.sort((a, b) => a[2] - b[2] + (a[1] - b[1]) * 0.002);
  const tons = paleta.length;
  for (const [x, y, h, tr] of tufos) {
    // quanto este tufo recebe de luz: a posição na copa e um pouco de acaso
    const gx = (x - cx) / r, gy = (y - cy) / r;
    const luz = Math.max(0, Math.min(1, 0.12 + h * 0.55 + (-0.55 * gx - 0.6 * gy) * 0.4 + (rnd() - 0.5) * 0.3));
    const base = Math.min(tons - 2, Math.floor(luz * (tons - 1.2)));
    // a sombra do tufo e as folhas, do escuro (embaixo à direita) para o claro (em cima à esquerda)
    ctx.fillStyle = 'rgba(15,4,0,.32)';
    ctx.beginPath(); ctx.arc(x + tr * 0.25, y + tr * 0.3, tr * 0.95, 0, Math.PI * 2); ctx.fill();
    const n = Math.max(5, Math.round((tr * tr) / (folha * folha) * 2.2));
    for (let camada = 0; camada < 3; camada++) {
      const tom = Math.min(tons - 1, base + camada), caminho = new Path2D();
      const quantas = Math.round(n * [0.5, 0.35, 0.22][camada]), desloca = [0.18, -0.12, -0.32][camada];
      for (let j = 0; j < quantas; j++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * tr * [1, 0.8, 0.55][camada];
        const fx = x + Math.cos(a) * d + desloca * tr, fy = y + Math.sin(a) * d + desloca * tr;
        const tam = folha * (0.75 + rnd() * 0.55), ang = rnd() * Math.PI;
        caminho.moveTo(fx + Math.cos(ang) * tam, fy + Math.sin(ang) * tam);
        caminho.ellipse(fx, fy, tam, tam * 0.56, ang, 0, Math.PI * 2);
      }
      ctx.fillStyle = mistura(paleta[tom], paleta[Math.max(0, tom - 1)], rnd() * 0.35);
      ctx.fill(caminho);
      if (contorno) { ctx.strokeStyle = 'rgba(70,30,0,.45)'; ctx.lineWidth = 0.45; ctx.stroke(caminho); }
    }
  }
  if (frutos) frutos(altura);
}
const VERMELHO = ['#5a1210', '#8e1f1a', '#b8322a', '#d64e3f', '#ef7a66'];
const VERDE = ['#26381a', '#3f5a28', '#5f7d3a', '#86a253', '#b3c784'];
const LARANJA = ['#5e2c0b', '#8f4514', '#bf6a1e', '#de8f30', '#f3b456'];
const DOURADO = ['#6a3606', '#a4600c', '#d69016', '#f0bb2e', '#ffe27c'];

// ---------- A pintura ----------
// ctx: o canvas; k: pixels por unidade do mapa.
export function pintarIlha(ctx, k) {
  const rnd = sorteio(5001);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const topo = p2d(TOPO), base = p2d(BASE);

  // Folhas boiando em volta da ilha, levadas pela água.
  for (let c = 0; c < 34; c++) {
    const a = rnd() * Math.PI * 2, d = 0.72 + rnd() * 0.55;
    const x = CENTRO_ILHA[0] + Math.cos(a) * 560 * d, y = CENTRO_ILHA[1] + 40 + Math.sin(a) * 300 * d;
    if (ctx.isPointInPath(base, x * k, y * k) || ctx.isPointInPath(topo, x * k, y * k)) continue;
    const cor = rnd() < 0.6 ? ['#b23a2a', '#d9573f', '#8c2a1e'] : ['#c9782a', '#e0a040', '#9a5a1a'];
    for (let i = 0; i < 26; i++) {
      const fx = x + (rnd() - 0.5) * 46, fy = y + (rnd() - 0.5) * 30;
      ctx.fillStyle = cor[i % 3]; ctx.globalAlpha = 0.55 + rnd() * 0.4;
      ctx.beginPath(); ctx.ellipse(fx, fy, 1.6 + rnd() * 1.4, 1 + rnd() * 0.8, rnd() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // ---- As falésias: colunas de pedra que descem do platô até a água ----
  ctx.save();
  ctx.clip(base);
  const gPedra = ctx.createLinearGradient(0, 300, 0, 800);
  gPedra.addColorStop(0, '#a9a397'); gPedra.addColorStop(1, '#6f6a61');
  ctx.fillStyle = gPedra; ctx.fill(base);
  const xs = TOPO.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  for (let x = x0 - 4; x < x1 + 4;) {
    const w = 18 + rnd() * 30, ys = sulEm(x + w / 2);
    if (ys > -Infinity) {
      const tom = rnd(), desce = ALTURA * (0.85 + rnd() * 0.3), inclina = (rnd() - 0.5) * 8, topoY = ys - 8;
      const fundoA = topoY + desce * (0.88 + rnd() * 0.14), fundoB = topoY + desce * (0.88 + rnd() * 0.14), meio = x + w * (0.35 + rnd() * 0.3);
      const bloco = new Path2D();
      bloco.moveTo(x, topoY + rnd() * 3); bloco.lineTo(meio, topoY - rnd() * 3); bloco.lineTo(x + w, topoY + rnd() * 3);
      bloco.lineTo(x + w + inclina, fundoB); bloco.lineTo(meio + inclina, Math.max(fundoA, fundoB) + rnd() * 6); bloco.lineTo(x + inclina, fundoA); bloco.closePath();
      const g = ctx.createLinearGradient(0, topoY, 0, topoY + desce);
      g.addColorStop(0, mistura('#a59e8e', '#d3ccbb', tom)); g.addColorStop(0.5, mistura('#7f786b', '#a39c8c', tom)); g.addColorStop(1, mistura('#4f4b45', '#6d685f', tom));
      ctx.fillStyle = g; ctx.fill(bloco);
      // duas faces: a da esquerda pega luz, a da direita fica na sombra
      ctx.save(); ctx.clip(bloco);
      ctx.fillStyle = 'rgba(255,250,236,.16)';
      ctx.beginPath(); ctx.moveTo(x - 2, topoY - 6); ctx.lineTo(meio, topoY - 6); ctx.lineTo(meio + inclina + (rnd() - 0.5) * 6, topoY + desce + 8); ctx.lineTo(x - 2 + inclina, topoY + desce + 8); ctx.fill();
      ctx.fillStyle = 'rgba(25,22,18,.38)';
      ctx.beginPath(); ctx.moveTo(meio + w * 0.15, topoY - 6); ctx.lineTo(x + w + 2, topoY - 6); ctx.lineTo(x + w + 2 + inclina, topoY + desce + 8); ctx.lineTo(meio + w * 0.1 + inclina, topoY + desce + 8); ctx.fill();
      ctx.strokeStyle = 'rgba(45,40,34,.5)'; ctx.lineWidth = 0.7;
      for (let r = 0; r < 2; r++) {
        if (rnd() < 0.6) continue;
        const yy = topoY + desce * (0.15 + rnd() * 0.7);
        ctx.beginPath(); ctx.moveTo(x - 1, yy); ctx.lineTo(x + w * (0.3 + rnd() * 0.5), yy + (rnd() - 0.5) * 5); ctx.lineTo(x + w + 1, yy + (rnd() - 0.5) * 7); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(meio, topoY); ctx.lineTo(meio + inclina * 0.7, topoY + desce * (0.5 + rnd() * 0.4)); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(35,30,26,.75)'; ctx.lineWidth = 1.1; ctx.stroke(bloco);
    }
    x += w * (0.82 + rnd() * 0.12);
  }  // a pedra escurece e fica molhada perto da água
  const gBase = ctx.createLinearGradient(0, 0, 0, 1);
  ctx.globalCompositeOperation = 'multiply';
  for (let x = x0; x < x1; x += 6) {
    const ys = sulEm(x + 3);
    if (ys === -Infinity) continue;
    const g = ctx.createLinearGradient(0, ys + ALTURA * 0.45, 0, ys + ALTURA + 4);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(40,52,60,.75)');
    ctx.fillStyle = g; ctx.fillRect(x, ys, 6.5, ALTURA + 8);
  }
  void gBase;
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  // ---- O chão do platô ----
  ctx.save();
  ctx.clip(topo);
  ctx.fillStyle = '#a85a2c'; ctx.fill(topo);
  // manchas grandes: ferrugem, vermelho e um verde-oliva apagado (uma imagem pequena esticada, para ficar macio)
  const [ax, ay] = R(250, 250), [bx, by] = R(1850, 1050);
  const mw = 180, mh = Math.round((mw * (by - ay)) / (bx - ax)), manchas = document.createElement('canvas');
  manchas.width = mw; manchas.height = mh;
  const mc = manchas.getContext('2d'), img = mc.createImageData(mw, mh);
  const cores = [[150, 52, 32], [176, 92, 40], [196, 112, 46], [140, 104, 48], [118, 100, 46]];
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
    const x = ax + (i / mw) * (bx - ax), y = ay + (j / mh) * (by - ay);
    const n = fbm(x * 0.009, y * 0.009), m = fbm(x * 0.02 + 30, y * 0.02);
    const c = n > 0.62 ? cores[0] : n < 0.34 ? (m > 0.5 ? cores[3] : cores[4]) : m > 0.55 ? cores[2] : cores[1];
    const o = (j * mw + i) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  mc.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.85; ctx.filter = 'blur(5px)';
  ctx.drawImage(manchas, ax, ay, bx - ax, by - ay);
  ctx.filter = 'none'; ctx.globalAlpha = 1;  // a grama: milhares de risquinhos, em lotes por cor
  const capim = ['#d68a3c', '#c26f30', '#a54e25', '#e29d4a', '#8e3b22', '#9c7a34', '#b8462c'];
  const lotes = capim.map(() => new Path2D());
  for (let i = 0; i < 52000; i++) {
    const x = ax + rnd() * (bx - ax), y = ay + rnd() * (by - ay), l = 1.4 + rnd() * 2.6, a = -Math.PI / 2 + (rnd() - 0.5) * 1.4;
    const n = fbm(x * 0.012, y * 0.012), c = Math.min(capim.length - 1, Math.floor(rnd() * 4 + (n > 0.58 ? 3 : 0)));
    lotes[c].moveTo(x, y); lotes[c].lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  lotes.forEach((p, i) => { ctx.strokeStyle = capim[i]; ctx.globalAlpha = 0.75; ctx.stroke(p); });
  ctx.globalAlpha = 1;
  // a terra batida em volta da árvore dourada
  const [ox, oy] = R(1100, 640);
  const gTerra = ctx.createRadialGradient(ox + 30, oy + 40, 40, ox + 30, oy + 40, 200);
  gTerra.addColorStop(0, 'rgba(70,36,12,.55)'); gTerra.addColorStop(0.7, 'rgba(90,46,16,.25)'); gTerra.addColorStop(1, 'rgba(90,46,16,0)');
  ctx.fillStyle = gTerra; ctx.beginPath(); ctx.arc(ox + 30, oy + 40, 200, 0, Math.PI * 2); ctx.fill();
  // sombra das falésias para dentro: a beira do platô um pouco mais escura
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(60,24,8,.35)'; ctx.lineWidth = 26; ctx.filter = 'blur(6px)'; ctx.stroke(topo); ctx.filter = 'none';
  ctx.restore();

  // ---- A borda de pedra clara em volta do platô ----
  const pedras = [];
  for (let i = 0, n = TOPO.length; i < n; i += 1) {
    const [x, y] = TOPO[i], [xn, yn] = TOPO[(i + 1) % n];
    const passos = Math.max(1, Math.round(Math.hypot(xn - x, yn - y) / 12));
    for (let s = 0; s < passos; s++) {
      const t = s / passos, px = x + (xn - x) * t, py = y + (yn - y) * t;
      const nx = -(yn - y), ny = xn - x, d = Math.hypot(nx, ny) || 1;
      pedras.push([px + (nx / d) * (4 + rnd() * 4), py + (ny / d) * (4 + rnd() * 4), 8 + rnd() * 8]);
    }
  }
  for (const [x, y, r] of pedras) {
    const lados = 5 + Math.floor(rnd() * 3), forma = new Path2D(), rot = rnd() * Math.PI;
    for (let j = 0; j < lados; j++) {
      const a = rot + (j / lados) * Math.PI * 2, rr = r * (0.7 + rnd() * 0.35);
      j ? forma.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8) : forma.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8);
    }
    forma.closePath();
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    const tom = rnd();
    g.addColorStop(0, mistura('#e6dcc4', '#d4cbb6', tom)); g.addColorStop(1, mistura('#9d9585', '#857e70', tom));
    ctx.fillStyle = g; ctx.fill(forma);
    ctx.strokeStyle = 'rgba(70,62,50,.7)'; ctx.lineWidth = 0.7; ctx.stroke(forma);
    if (rnd() < 0.5) { ctx.beginPath(); ctx.moveTo(x - r * 0.3, y - r * 0.2); ctx.lineTo(x + r * 0.2, y + r * 0.3); ctx.stroke(); }
  }

  // ---- Coisas pequenas no chão ----
  const lugar = (x, y) => R(x, y);
  const pedrinha = (x, y, r) => {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#c9c5bc'); g.addColorStop(1, '#6e6a63');
    ctx.fillStyle = 'rgba(30,14,4,.35)'; ctx.beginPath(); ctx.ellipse(x + r * 0.3, y + r * 0.35, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, rnd() * Math.PI, 0, Math.PI * 2); ctx.fill();
  };
  const florzinha = (x, y, r, cor) => {
    ctx.fillStyle = cor;
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * Math.PI * 2 + 0.3;
      ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.22, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f2d36a'; ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, Math.PI * 2); ctx.fill();
  };
  const trevo = (x, y, r) => {
    sombraMacia(ctx, x + r * 0.3, y + r * 0.35, r * 1.3, r * 1.1, 0.35);
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * Math.PI * 2 + rnd() * 0.4, d = r * 0.55;
      const g = ctx.createRadialGradient(x + Math.cos(a) * d - 1, y + Math.sin(a) * d - 1, 0.5, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.5);
      g.addColorStop(0, '#d6e8bd'); g.addColorStop(1, '#7f9c63');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(70,95,55,.6)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * d * 1.4, y + Math.sin(a) * d * 1.4); ctx.stroke();
    }
  };
  const cogumelos = (x, y, r) => {
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * Math.PI * 2, cx = x + Math.cos(a) * r, cy = y + Math.sin(a) * r * 0.85;
      ctx.fillStyle = 'rgba(30,12,4,.35)'; ctx.beginPath(); ctx.arc(cx + 0.8, cy + 0.9, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0763a'; ctx.beginPath(); ctx.arc(cx, cy, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd9b0'; ctx.beginPath(); ctx.arc(cx - 0.6, cy - 0.6, 0.6, 0, Math.PI * 2); ctx.fill();
    }
  };
  const tronco = (x1, y1, x2, y2, r) => {
    const a = Math.atan2(y2 - y1, x2 - x1), l = Math.hypot(x2 - x1, y2 - y1);
    ctx.save(); ctx.translate(x1, y1); ctx.rotate(a);
    ctx.fillStyle = 'rgba(30,12,4,.4)'; ctx.fillRect(2, -r + 3, l, r * 2);
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#8a6a4a'); g.addColorStop(0.5, '#5e4530'); g.addColorStop(1, '#35261a');
    ctx.fillStyle = g; ctx.fillRect(0, -r, l, r * 2);
    ctx.strokeStyle = 'rgba(30,20,12,.5)'; ctx.lineWidth = 0.5;
    for (let j = 0; j < 6; j++) { const yy = -r + rnd() * r * 2; ctx.beginPath(); ctx.moveTo(rnd() * 4, yy); ctx.lineTo(l - rnd() * 4, yy + (rnd() - 0.5)); ctx.stroke(); }
    ctx.fillStyle = '#b89470'; ctx.beginPath(); ctx.ellipse(l, 0, r * 0.4, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5a3a'; ctx.beginPath(); ctx.ellipse(l, 0, r * 0.22, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  };
  const toco = (x, y, r) => {
    sombraMacia(ctx, x + r * 0.5, y + r * 0.5, r * 1.6, r * 1.3, 0.45);
    ctx.fillStyle = '#4a3422'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b08a62'; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(110,78,48,.8)'; ctx.lineWidth = 0.5;
    for (let j = 1; j < 4; j++) { ctx.beginPath(); ctx.arc(x, y, r * 0.2 * j, 0, Math.PI * 2); ctx.stroke(); }
  };
  const cristal = (x, y, r) => {
    ctx.fillStyle = 'rgba(30,12,4,.35)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 2, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + 0.4;
      const g = ctx.createLinearGradient(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r);
      g.addColorStop(0, '#bff4ec'); g.addColorStop(1, '#2a9a94');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a - 0.5) * r * 0.7, y + Math.sin(a - 0.5) * r * 0.7); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.lineTo(x + Math.cos(a + 0.5) * r * 0.7, y + Math.sin(a + 0.5) * r * 0.7); ctx.closePath(); ctx.fill();
    }
  };

  // o laguinho
  const [lx, ly] = lugar(1280, 382);
  const lago = new Path2D();
  for (let j = 0; j <= 40; j++) {
    const a = (j / 40) * Math.PI * 2, rr = 1 + (ruido(Math.cos(a) * 2 + 5, Math.sin(a) * 2) - 0.5) * 0.25;
    const x = lx + Math.cos(a) * 42 * rr, y = ly + Math.sin(a) * 22 * rr;
    j ? lago.lineTo(x, y) : lago.moveTo(x, y);
  }
  ctx.save();
  ctx.strokeStyle = 'rgba(70,40,18,.6)'; ctx.lineWidth = 4; ctx.stroke(lago);
  const gLago = ctx.createRadialGradient(lx - 8, ly - 4, 2, lx, ly, 44);
  gLago.addColorStop(0, '#7fd9d6'); gLago.addColorStop(0.7, '#3fb0b4'); gLago.addColorStop(1, '#2a8790');
  ctx.fillStyle = gLago; ctx.fill(lago);
  ctx.clip(lago);
  ctx.strokeStyle = 'rgba(20,70,80,.5)'; ctx.lineWidth = 5; ctx.filter = 'blur(2px)'; ctx.stroke(lago); ctx.filter = 'none';
  for (const [dx, dy, r] of [[-18, 4, 4.5], [10, -6, 3.5], [22, 6, 4], [-4, -9, 3]]) {
    ctx.fillStyle = '#5e8a3a'; ctx.beginPath(); ctx.arc(lx + dx, ly + dy, r, 0.3, Math.PI * 2 - 0.1); ctx.lineTo(lx + dx, ly + dy); ctx.fill();
    ctx.fillStyle = '#8fb860'; ctx.beginPath(); ctx.arc(lx + dx - 0.6, ly + dy - 0.6, r * 0.6, 0.3, Math.PI * 2 - 0.1); ctx.lineTo(lx + dx, ly + dy); ctx.fill();
  }
  florzinha(lx - 17, ly + 3, 2.2, '#f4d5e2'); florzinha(lx + 22, ly + 5, 2, '#fff1f4');
  ctx.restore();
  for (let j = 0; j < 9; j++) { const a = rnd() * Math.PI * 2; pedrinha(lx + Math.cos(a) * 46, ly + Math.sin(a) * 25, 2 + rnd() * 2); }

  for (const [x, y] of [[430, 680], [395, 700]]) { const [a, b] = lugar(x, y); tronco(a, b - 18, a - 10, b + 22, 4.2); }
  for (const [x, y, r] of [[500, 660, 5], [1435, 605, 5], [1385, 380, 4], [1215, 377, 4], [655, 530, 4.5], [378, 742, 4.5], [1555, 520, 4]]) toco(...lugar(x, y), r);
  for (const [x, y] of [[373, 663], [1300, 1000], [1545, 352]]) cogumelos(...lugar(x, y), 7);
  for (const [x, y, r] of [[880, 640, 11], [500, 678, 9], [440, 790, 10], [1480, 680, 12], [576, 892, 8]]) trevo(...lugar(x, y), r);
  for (const [x, y] of [[518, 460], [612, 720], [408, 622], [852, 900]]) cristal(...lugar(x, y), 5);
  for (const [x, y, c] of [[1140, 333, '#4a63b8'], [1420, 326, '#7a50b8'], [968, 405, '#5a5fb0'], [1205, 470, '#4a6ab8'], [1360, 780, '#4f58b0'], [943, 832, '#4a63b8'], [410, 618, '#4a63b8']]) florzinha(...lugar(x, y), 5.5, c);
  for (let j = 0; j < 70; j++) {
    const [x, y] = lugar(380 + rnd() * 1320, 330 + rnd() * 620);
    if (!ctx.isPointInPath(topo, x * k, y * k)) continue;
    rnd() < 0.7 ? pedrinha(x, y, 1.2 + rnd() * 1.8) : florzinha(x, y, 1.6 + rnd(), rnd() < 0.5 ? '#e6c23a' : '#c94a3a');
  }

  // ---- As sebes laranja: na beira de dentro da pedra e em arcos em volta da árvore dourada ----
  const sebes = [
    [[372, 560], [400, 480], [460, 430], [540, 395], [640, 368], [760, 350], [860, 338], [930, 340]],
    [[350, 640], [362, 720], [395, 800], [440, 860], [520, 910], [620, 945]],
    [[1110, 330], [1150, 360], [1170, 395]], [[1200, 320], [1230, 345]], [[1330, 315], [1365, 325]],
    [[945, 420], [925, 470], [905, 540], [890, 620], [895, 700], [915, 760], [945, 800]],
    [[960, 830], [1010, 870], [1060, 870], [1110, 860], [1160, 870]],
    [[1270, 525], [1300, 600], [1330, 660], [1345, 700]], [[1450, 560], [1470, 640], [1462, 700], [1430, 760]],
    [[1180, 870], [1260, 850], [1330, 845], [1400, 830]], [[1380, 450], [1390, 480]], [[1520, 520], [1540, 600]],
    [[1530, 330], [1555, 380], [1560, 430]], [[930, 760], [990, 800]],
  ];
  const moitas = [];
  for (const linha of sebes) {
    const pts = linha.map(([x, y]) => lugar(x, y));
    for (let s = 0; s < pts.length - 1; s++) {
      const [x1, y1] = pts[s], [x2, y2] = pts[s + 1], l = Math.hypot(x2 - x1, y2 - y1);
      for (let d = 0; d < l; d += 6 + rnd() * 3) moitas.push([x1 + (x2 - x1) * (d / l) + (rnd() - 0.5) * 4, y1 + (y2 - y1) * (d / l) + (rnd() - 0.5) * 4, 6 + rnd() * 4, LARANJA]);
    }
  }
  for (let j = 0; j < 16; j++) {
    const [x, y] = lugar(420 + rnd() * 1250, 360 + rnd() * 560);
    if (ctx.isPointInPath(topo, x * k, y * k)) moitas.push([x, y, 6 + rnd() * 5, LARANJA]);
  }
  for (const [x, y, r] of moitas) sombraMacia(ctx, x + r * 0.35, y + r * 0.4, r * 1.15, r, 0.4);
  moitas.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r, pal] of moitas) copa(ctx, rnd, x, y, r, pal, { folha: 1.25, tufo: 0.34, sombra: 0 });

  // ---- As árvores: verdes à esquerda, vermelhas por toda parte, a dourada no meio ----
  const verdes = [[600, 400, 38], [580, 490, 44], [490, 520, 30], [700, 410, 28], [770, 490, 30], [520, 595, 30], [720, 590, 44], [680, 690, 44], [458, 772, 16], [700, 745, 14]];
  const vermelhas = [[858, 358, 36], [880, 478, 50], [835, 525, 44], [790, 610, 64], [550, 820, 46], [730, 860, 74], [875, 830, 54], [920, 970, 40],
    [1080, 958, 50], [1180, 950, 46], [1270, 958, 50], [1400, 930, 62], [1490, 455, 66], [1640, 790, 100], [1555, 700, 46]];
  const arvores = [
    ...verdes.map(([x, y, r]) => ({ x, y, r, pal: VERDE, frutinhas: true })),
    ...vermelhas.map(([x, y, r]) => ({ x, y, r, pal: VERMELHO })),
  ].map(a => { const [x, y] = lugar(a.x, a.y); return { ...a, x, y, r: a.r * 0.7 }; });
  // as folhas vermelhas caídas em volta das árvores vermelhas
  for (const a of arvores) {
    if (a.pal !== VERMELHO) continue;
    for (let j = 0; j < a.r * 3; j++) {
      const ang = rnd() * Math.PI * 2, d = a.r * (0.9 + rnd() * 0.7);
      ctx.fillStyle = rnd() < 0.5 ? '#c9402e' : '#9d2a1e'; ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.ellipse(a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d, 1.4, 0.8, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const a of arvores) sombraMacia(ctx, a.x + a.r * 0.34, a.y + a.r * 0.38, a.r * 1.12, a.r * 0.98, 0.5);
  // a árvore dourada: a sombra grande antes de tudo que está em volta
  const [dx, dy] = lugar(1100, 625), dr = 128;
  sombraMacia(ctx, dx + dr * 0.38, dy + dr * 0.42, dr * 1.15, dr * 1.0, 0.62);
  const todas = [...arvores, { x: dx, y: dy, r: dr, dourada: true }].sort((a, b) => (a.y + a.r * 0.3) - (b.y + b.r * 0.3));
  for (const a of todas) {
    if (a.dourada) {
      copa(ctx, rnd, a.x, a.y, a.r, DOURADO, {
        folha: 4.4, tufo: 0.15, contorno: true, sombra: 0,
        frutos: altura => {
          // as maçãs de ouro, espalhadas e meio escondidas entre as folhas
          let postas = 0;
          for (let t = 0; t < 900 && postas < 14; t++) {
            const x = a.x + (rnd() * 2 - 1) * a.r, y = a.y + (rnd() * 2 - 1) * a.r;
            if (altura(x, y) < 0.15) continue;
            ctx.fillStyle = 'rgba(70,30,0,.55)'; ctx.beginPath(); ctx.arc(x + 1.3, y + 1.5, 4.6, 0, Math.PI * 2); ctx.fill();
            const g = ctx.createRadialGradient(x - 1.5, y - 1.6, 0.3, x, y, 4.6);
            g.addColorStop(0, '#fffbe0'); g.addColorStop(0.3, '#ffd23e'); g.addColorStop(0.8, '#c88a08'); g.addColorStop(1, '#7a4a02');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#6a8a2a'; ctx.beginPath(); ctx.ellipse(x + 1.5, y - 4, 1.8, 0.9, -0.6, 0, Math.PI * 2); ctx.fill();
            postas++;
          }
        },
      });    } else {
      copa(ctx, rnd, a.x, a.y, a.r, a.pal, {
        folha: a.pal === VERDE ? 1.9 : 2.2, tufo: a.pal === VERDE ? 0.2 : 0.17, sombra: 0,
        frutos: a.frutinhas ? () => {
          for (let j = 0; j < a.r * 0.5; j++) {
            const ang = rnd() * Math.PI * 2, d = rnd() * a.r * 0.85;
            ctx.fillStyle = rnd() < 0.5 ? '#c0302a' : '#e0503a';
            ctx.beginPath(); ctx.arc(a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d, 0.9, 0, Math.PI * 2); ctx.fill();
          }
        } : null,
      });
    }
  }
  // folhas douradas caídas em volta da árvore do meio
  for (let j = 0; j < 260; j++) {
    const ang = rnd() * Math.PI * 2, d = dr * (0.95 + rnd() * 0.5);
    ctx.fillStyle = rnd() < 0.5 ? '#e8b52e' : '#c98a16'; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.ellipse(dx + Math.cos(ang) * d, dy + Math.sin(ang) * d * 0.9, 2, 1.1, rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Se um ponto (em unidades) está em cima da ilha (no platô ou nas falésias).
const ALVO = (() => { try { return [new Path2D(CAMINHOS_ILHA[0]), new Path2D(CAMINHOS_ILHA[1])]; } catch { return []; } })();
export function naIlha(ctx, x, y) { return ALVO.some(p => ctx.isPointInPath(p, x, y)); }
