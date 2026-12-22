// O Jardim das Hespérides de perto. A ilha é a imagem que o usuário montou no Inkarnate (recortada do mar pintado,
// em fundo/sonhar/jardim-hesperides.webp); aqui fica o que dá vida a ela:
//   onde ela fica no quadro, a luz quente da árvore dourada (acesa no meio da hora azul), as folhas caindo das
//   árvores e indo parar no chão ou na água, os brilhos em volta da árvore e os pontos clicáveis (árvore, lago).
// Unidades: as mesmas do mapa (1600 × 900). A imagem tem 2000 × 1336; a ilha ocupa nela x 278..1835, y 270..1158.

export const IMAGEM = './fundo/sonhar/jardim-hesperides.webp?v=139';
const W = 1600, H = 900;

// Onde a imagem fica no quadro de perto: a ilha um pouco à esquerda (o painel fica à direita).
const ESCALA = 0.7;
export const RETANGULO = { x: 660 - 1056 * ESCALA, y: 470 - 714 * ESCALA, w: 2000 * ESCALA, h: 1336 * ESCALA };
export const CENTRO_ILHA = [660, 470];
export const LARGURA_ILHA = 1557 * ESCALA;
const U = (x, y) => [RETANGULO.x + x * ESCALA, RETANGULO.y + y * ESCALA];   // de pixel da imagem para unidade

// Onde a ilha fica no mapa grande (a mesma imagem, pequenininha, no lugar do Jardim).
export function retanguloNoMapa([cx, cy], largura = 130) {
  const m = largura / 1557;
  return { x: cx - 1056 * m, y: cy - 714 * m, w: 2000 * m, h: 1336 * m };
}

// Os pontos clicáveis (a chave casa com a coluna mapa do banco: jardim:arvore, jardim:lago).
export const PONTOS = [
  { chave: 'jardim:arvore', nome: 'A árvore dourada', centro: U(1100, 615), rx: 128, ry: 120 },
  { chave: 'jardim:lago', nome: 'O laguinho', centro: U(1278, 382), rx: 46, ry: 28 },
];
const ARVORE = PONTOS[0];
// De onde as folhas caem: as árvores vermelhas e a dourada (duas vezes, para cair mais dela).
const COPAS = [[860, 355, 40, 'v'], [880, 480, 55, 'v'], [790, 600, 70, 'v'], [550, 820, 50, 'v'], [730, 860, 80, 'v'], [875, 830, 60, 'v'],
  [1080, 958, 50, 'v'], [1180, 950, 48, 'v'], [1270, 958, 52, 'v'], [1400, 930, 64, 'v'], [1490, 455, 70, 'v'], [1640, 790, 105, 'v'],
  [1100, 615, 170, 'd'], [1100, 615, 170, 'd']].map(([x, y, r, t]) => ({ c: U(x, y), r: r * ESCALA, t }));

// Uma máscara pequena da ilha (para saber se um ponto está em terra).
export function criarMascara(img) {
  const w = 400, h = Math.round((400 * H) / W), tela = document.createElement('canvas');
  tela.width = w; tela.height = h;
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, (RETANGULO.x / W) * w, (RETANGULO.y / H) * h, (RETANGULO.w / W) * w, (RETANGULO.h / H) * h);
  const dados = ctx.getImageData(0, 0, w, h).data;
  return (x, y) => {
    const i = Math.floor((x / W) * w), j = Math.floor((y / H) * h);
    return i >= 0 && j >= 0 && i < w && j < h && dados[(j * w + i) * 4 + 3] > 128;
  };
}

export function pontoEm(x, y) {
  return PONTOS.find(p => ((x - p.centro[0]) / p.rx) ** 2 + ((y - p.centro[1]) / p.ry) ** 2 <= 1) || null;
}

// A vida da ilha, quadro a quadro. telaBaixo fica embaixo da hora azul (folhas), telaCima fica por cima
// (a luz da árvore, os brilhos e o realce do ponto sob o mouse). quadro é o elemento que tem o tamanho do mapa.
// realce() devolve { ponto, nome } do ponto a realçar, ou null.
export function animarIlha({ telaBaixo, telaCima, quadro, raiz, emTerra, ativo, realce }) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cb = telaBaixo.getContext('2d'), cc = telaCima.getContext('2d');
  const acaso = (a, b) => a + Math.random() * (b - a);
  const folhas = [], brilhos = [];
  const novaFolha = () => {
    const copa = COPAS[Math.floor(Math.random() * COPAS.length)], a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * copa.r;
    const cores = copa.t === 'd' ? ['#f1b730', '#d99a1c', '#ffd35a'] : ['#c8392a', '#a82a20', '#e2553d', '#d9772e'];
    return { x: copa.c[0] + Math.cos(a) * d, y: copa.c[1] + Math.sin(a) * d, z: acaso(0.6, 1), vz: acaso(0.06, 0.12),
      giro: acaso(0, 6), vg: acaso(1.5, 3.5), cor: cores[Math.floor(Math.random() * cores.length)], tam: acaso(2.2, 3.4), vida: 0, chao: null };
  };
  for (let i = 0; i < 26; i++) { const f = novaFolha(); f.z = Math.random(); folhas.push(f); }
  for (let i = 0; i < 46; i++) brilhos.push({ a: acaso(0, 6.28), d: acaso(0.25, 1.15), h: acaso(0, 1), v: acaso(0.03, 0.09), fase: acaso(0, 6.28) });

  const medir = (tela, ctx) => {
    // (offsetWidth, sem o voo: o tamanho do desenho não muda enquanto a ilha cresce)
    let k = (quadro.offsetWidth / W) * Math.min(devicePixelRatio || 1, 1.5);
    if (W * k * H * k > 2.4e6) k = Math.sqrt(2.4e6 / (W * H));
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    ctx.setTransform(w / W, 0, 0, h / H, 0, 0);
  };
  let antes = performance.now(), t = 0;
  function quadroDeVida(agora) {
    if (!raiz.isConnected) return;
    requestAnimationFrame(quadroDeVida);
    const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
    if (!ativo()) return;
    if (!parado) t += dt;
    medir(telaBaixo, cb); medir(telaCima, cc);
    cb.clearRect(0, 0, W, H); cc.clearRect(0, 0, W, H);

    // ---- as folhas: caem rodopiando com o vento (que sopra para a direita e para baixo) ----
    const vento = parado ? 0 : 1;
    for (let i = folhas.length - 1; i >= 0; i--) {
      const f = folhas[i];
      f.vida += dt;
      if (f.z > 0) {
        f.z -= f.vz * dt * vento; f.giro += f.vg * dt * vento;
        f.x += (9 + Math.sin(t * 0.7 + f.giro) * 5) * dt * vento; f.y += (4 + Math.cos(t * 0.5 + f.giro) * 3) * dt * vento;
        if (f.z <= 0) { f.z = 0; f.chao = emTerra(f.x, f.y) ? 'terra' : 'agua'; f.vida = 0; }
      } else if (f.chao === 'agua') {
        f.x += 2.2 * dt * vento; f.y += 1 * dt * vento; f.giro += 0.15 * dt * vento;
      }
      const some = f.chao === 'terra' ? 1 - f.vida / 5 : f.chao === 'agua' ? 1 - f.vida / 9 : 1;
      if (some <= 0) { folhas.splice(i, 1); continue; }
      const alto = f.z, tam = f.tam * (1 + alto * 0.7), achata = f.z > 0 ? Math.abs(Math.cos(f.giro)) * 0.75 + 0.25 : 0.6;
      // a sombra no chão, mais longe e mais apagada quanto mais alta a folha
      if (f.z > 0) {
        cb.globalAlpha = 0.28 * (1 - alto * 0.6) * some; cb.fillStyle = '#1a0a04';
        cb.beginPath(); cb.ellipse(f.x + alto * 16, f.y + alto * 20, tam, tam * 0.55, f.giro, 0, Math.PI * 2); cb.fill();
      }
      cb.globalAlpha = some * (f.chao === 'agua' ? 0.8 : 1); cb.fillStyle = f.cor;
      cb.beginPath(); cb.ellipse(f.x, f.y, tam, tam * 0.55 * achata, f.giro, 0, Math.PI * 2); cb.fill();
      cb.globalAlpha = some * 0.5; cb.strokeStyle = 'rgba(60,15,5,.8)'; cb.lineWidth = 0.4;
      cb.beginPath(); cb.moveTo(f.x - Math.cos(f.giro) * tam, f.y - Math.sin(f.giro) * tam); cb.lineTo(f.x + Math.cos(f.giro) * tam, f.y + Math.sin(f.giro) * tam); cb.stroke();
    }
    cb.globalAlpha = 1;
    if (!parado && folhas.length < 34 && Math.random() < dt * 4) folhas.push(novaFolha());

    // ---- a luz da árvore dourada: quente, respirando devagar ----
    const [ax, ay] = ARVORE.centro, pulso = 0.86 + 0.14 * Math.sin(t * 0.9) + 0.04 * Math.sin(t * 2.3);
    const luz = cc.createRadialGradient(ax, ay, 10, ax, ay, 260);
    luz.addColorStop(0, `rgba(255,214,120,${0.55 * pulso})`); luz.addColorStop(0.4, `rgba(255,180,70,${0.26 * pulso})`); luz.addColorStop(1, 'rgba(255,150,40,0)');
    cc.fillStyle = luz; cc.beginPath(); cc.arc(ax, ay, 260, 0, Math.PI * 2); cc.fill();
    // os brilhos: pontinhos dourados subindo e piscando em volta da copa
    for (const b of brilhos) {
      b.h += b.v * dt; if (b.h > 1) { b.h = 0; b.a = acaso(0, 6.28); b.d = acaso(0.25, 1.15); }
      const x = ax + Math.cos(b.a + t * 0.05) * ARVORE.rx * b.d, y = ay + Math.sin(b.a + t * 0.05) * ARVORE.ry * b.d - b.h * 40;
      const pisca = Math.max(0, Math.sin(t * 2 + b.fase)) * Math.sin(Math.PI * b.h);
      if (pisca <= 0.02) continue;
      const g = cc.createRadialGradient(x, y, 0, x, y, 6);
      g.addColorStop(0, `rgba(255,246,200,${0.95 * pisca})`); g.addColorStop(0.35, `rgba(255,205,90,${0.55 * pisca})`); g.addColorStop(1, 'rgba(255,180,60,0)');
      cc.fillStyle = g; cc.beginPath(); cc.arc(x, y, 6, 0, Math.PI * 2); cc.fill();
    }
    // ---- o ponto sob o mouse (ou o escolhido): um anel de luz e o nome ----
    const p = realce();
    if (p) {
      const [px, py] = p.ponto.centro, onda = 0.7 + 0.3 * Math.sin(t * 3);
      cc.save();
      cc.strokeStyle = `rgba(255,236,190,${0.75 * onda})`; cc.lineWidth = 2.2; cc.setLineDash([10, 7]); cc.lineDashOffset = -t * 18;
      cc.shadowColor = 'rgba(255,210,120,.9)'; cc.shadowBlur = 12;
      cc.beginPath(); cc.ellipse(px, py, p.ponto.rx + 8, p.ponto.ry + 8, 0, 0, Math.PI * 2); cc.stroke();
      cc.setLineDash([]); cc.shadowBlur = 0;
      cc.font = "italic 26px 'Italiana', 'Cormorant Garamond Variable', Georgia, serif"; cc.textAlign = 'center';
      cc.lineWidth = 5; cc.strokeStyle = 'rgba(8,14,40,.8)'; cc.lineJoin = 'round';
      cc.strokeText(p.nome, px, py - p.ponto.ry - 18); cc.fillStyle = '#f4ecd8'; cc.fillText(p.nome, px, py - p.ponto.ry - 18);
      cc.restore();
    }
  }
  requestAnimationFrame(quadroDeVida);
}
