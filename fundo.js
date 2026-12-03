// Fundo de sonho: três névoas que derivam devagar (só CSS) e um punhado de partículas
// de luz subindo como poeira num quarto escuro. Quem pede ao sistema menos movimento
// recebe o fundo parado. Ao clicar numa subaba, um sopro de poeira sai do botão
// (evento "sonho" com as coordenadas do clique).

const parado = matchMedia('(prefers-reduced-motion: reduce)');

const camada = document.createElement('div');
camada.className = 'fundo-sonho';
camada.setAttribute('aria-hidden', 'true');
for (const n of [1, 2, 3]) {
  const nevoa = document.createElement('div');
  nevoa.className = `nevoa nevoa-${n}`;
  camada.append(nevoa);
}
const tela = document.createElement('canvas');
camada.append(tela);
document.body.prepend(camada);

const pincel = tela.getContext('2d');
const CORES = ['201,164,106', '190,170,230', '240,232,220'];   // ouro, lilás, papel
let largura = 0, altura = 0, escala = 1;
let poeira = [];
let sopros = [];

const sortear = (a, b) => a + Math.random() * (b - a);
function grao(y) {
  return {
    x: sortear(0, largura), y: y ?? sortear(0, altura),
    r: sortear(0.5, 1.7), sobe: sortear(4, 12),           // pixels por segundo
    balanco: sortear(6, 22), fase: sortear(0, 6.28), ritmo: sortear(0.08, 0.25),
    brilho: sortear(0.12, 0.38), cor: CORES[Math.floor(Math.random() * CORES.length)],
  };
}

function medir() {
  escala = Math.min(window.devicePixelRatio || 1, 1.5);
  largura = innerWidth; altura = innerHeight;
  tela.width = Math.round(largura * escala); tela.height = Math.round(altura * escala);
  pincel.setTransform(escala, 0, 0, escala, 0, 0);
  const quantos = Math.round(Math.min(42, Math.max(14, (largura * altura) / 38000)));
  // No celular a barra de endereço muda a altura a toda hora: mantém os grãos que já existem.
  poeira = poeira.slice(0, quantos);
  while (poeira.length < quantos) poeira.push(grao());
}

function desenharGrao(x, y, r, alfa, cor) {
  const halo = pincel.createRadialGradient(x, y, 0, x, y, r * 4);
  halo.addColorStop(0, `rgba(${cor},${alfa})`);
  halo.addColorStop(1, `rgba(${cor},0)`);
  pincel.fillStyle = halo;
  pincel.beginPath(); pincel.arc(x, y, r * 4, 0, 6.2832); pincel.fill();
}

let antes = 0, rodando = false;
function quadro(agora) {
  if (!rodando) return;
  requestAnimationFrame(quadro);
  const dt = Math.min(0.1, (agora - antes) / 1000);
  if (dt < 1 / 32) return;                    // ~30 quadros por segundo bastam
  antes = agora;
  const t = agora / 1000;
  pincel.clearRect(0, 0, largura, altura);

  for (const g of poeira) {
    g.y -= g.sobe * dt;
    if (g.y < -10) Object.assign(g, grao(altura + 10));
    const x = g.x + Math.sin(t * g.ritmo + g.fase) * g.balanco;
    const pisca = 0.55 + 0.45 * Math.sin(t * g.ritmo * 3 + g.fase * 2);
    desenharGrao(x, g.y, g.r, g.brilho * pisca, g.cor);
  }

  sopros = sopros.filter(s => (s.vida -= dt) > 0);
  for (const s of sopros) {
    s.vx *= 0.94; s.vy = s.vy * 0.94 - 6 * dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    desenharGrao(s.x, s.y, s.r, 0.55 * (s.vida / s.total) ** 1.5, s.cor);
  }
}

function ligar() {
  if (rodando) return;
  rodando = true;
  antes = performance.now();
  requestAnimationFrame(quadro);
}
function desligar() {
  rodando = false;
  pincel.clearRect(0, 0, largura, altura);
}
const conferir = () => (parado.matches ? desligar() : ligar());

addEventListener('resize', medir);
parado.addEventListener?.('change', conferir);
addEventListener('sonho', e => {
  if (!rodando) return;
  const { x, y } = e.detail || {};
  if (x == null) return;
  for (let i = 0; i < 12; i++) {
    const angulo = sortear(0, 6.2832), forca = sortear(30, 90);
    const total = sortear(1.1, 2.2);
    sopros.push({ x, y, vx: Math.cos(angulo) * forca, vy: Math.sin(angulo) * forca - 20,
      r: sortear(0.6, 1.6), cor: CORES[i % CORES.length], vida: total, total });
  }
});

medir();
conferir();
