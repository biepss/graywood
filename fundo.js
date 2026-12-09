// Fundo de sonho: três névoas que derivam devagar (só CSS) e um punhado de partículas
// de luz subindo como poeira num quarto escuro. Quem pede ao sistema menos movimento
// recebe o fundo parado. Ao clicar numa subaba, um sopro de poeira sai do botão
// (evento "sonho" com as coordenadas do clique).
//
// O fundo também acompanha o dia de hoje da história (evento "clima", vindo do calendário):
//   Inverno: neve caindo devagar e névoas frias.     Primavera: pétalas soltas no vento.
//   Verão: vaga-lumes piscando.                      Outono: folhas caindo e girando.
// E a lua aparece no alto, à direita, na fase do dia (na Lua Nova, quase sumida).

const parado = matchMedia('(prefers-reduced-motion: reduce)');

const camada = document.createElement('div');
camada.className = 'fundo-sonho';
camada.setAttribute('aria-hidden', 'true');
for (const n of [1, 2, 3]) {
  const nevoa = document.createElement('div');
  nevoa.className = `nevoa nevoa-${n}`;
  camada.append(nevoa);
}
const telaLua = document.createElement('canvas');
telaLua.className = 'fundo-lua';
const tela = document.createElement('canvas');
camada.append(telaLua, tela);
document.body.prepend(camada);

const pincel = tela.getContext('2d');
const CORES = ['201,164,106', '190,170,230', '240,232,220'];   // ouro, lilás, papel
let largura = 0, altura = 0, escala = 1;
let poeira = [];
let sopros = [];
let clima = null;          // { estacao, fase, dia }
let caindo = [];           // o que a estação traz: neve, pétalas, vaga-lumes ou folhas

const sortear = (a, b) => a + Math.random() * (b - a);
const escolher = lista => lista[Math.floor(Math.random() * lista.length)];
function grao(y) {
  return {
    x: sortear(0, largura), y: y ?? sortear(0, altura),
    r: sortear(0.5, 1.7), sobe: sortear(4, 12),           // pixels por segundo
    balanco: sortear(6, 22), fase: sortear(0, 6.28), ritmo: sortear(0.08, 0.25),
    brilho: sortear(0.12, 0.38), cor: CORES[Math.floor(Math.random() * CORES.length)],
  };
}

// ---------- Estações ----------
// Cada estação: quantos (por área da tela), como nasce cada pedaço e como se desenha.
const ESTACOES = {
  Inverno: {
    densidade: 14000, maximo: 90,
    nasce: y => ({ y: y ?? sortear(0, altura), r: sortear(0.8, 2.4), desce: sortear(10, 26),
      balanco: sortear(10, 30), alfa: sortear(0.25, 0.65), cor: escolher(['235,240,255', '210,222,245', '255,255,255']) }),
  },
  Primavera: {
    densidade: 32000, maximo: 34,
    nasce: y => ({ y: y ?? sortear(0, altura), r: sortear(3, 5.5), desce: sortear(14, 28), vento: sortear(10, 26),
      balanco: sortear(14, 34), giro: sortear(-1.6, 1.6), angulo: sortear(0, 6.28), alfa: sortear(0.35, 0.6),
      cor: escolher(['242,182,206', '230,200,235', '250,214,222']) }),
  },
  'Verão': {
    densidade: 50000, maximo: 26,
    nasce: () => ({ y: sortear(altura * 0.25, altura), r: sortear(1.2, 2.2), vx: sortear(-14, 14), vy: sortear(-10, 10),
      pisca: sortear(0.4, 1.1), alfa: sortear(0.5, 0.9), cor: escolher(['226,232,120', '240,212,110', '200,236,140']) }),
  },
  Outono: {
    densidade: 34000, maximo: 30,
    nasce: y => ({ y: y ?? sortear(0, altura), r: sortear(4, 7), desce: sortear(18, 36),
      balanco: sortear(24, 60), giro: sortear(-2.2, 2.2), angulo: sortear(0, 6.28), alfa: sortear(0.35, 0.6),
      cor: escolher(['196,112,52', '214,150,64', '160,74,44', '201,164,106']) }),
  },
};

function pedaco(y) {
  const e = ESTACOES[clima?.estacao];
  return e ? { x: sortear(0, largura), fase: sortear(0, 6.28), ritmo: sortear(0.3, 0.8), ...e.nasce(y) } : null;
}
function repovoar(tudo) {
  const e = ESTACOES[clima?.estacao];
  if (!e) { caindo = []; return; }
  const quantos = Math.round(Math.min(e.maximo, Math.max(10, (largura * altura) / e.densidade)));
  if (tudo) caindo = [];
  caindo = caindo.slice(0, quantos);
  while (caindo.length < quantos) caindo.push(pedaco());
}

function desenharPedaco(p, t, dt) {
  const est = clima.estacao;
  if (est === 'Verão') {
    // Vaga-lume: anda à toa, muda de rumo devagar e pisca.
    p.vx += sortear(-8, 8) * dt; p.vy += sortear(-8, 8) * dt;
    p.vx = Math.max(-16, Math.min(16, p.vx)); p.vy = Math.max(-12, Math.min(12, p.vy));
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < -20) p.x = largura + 20; if (p.x > largura + 20) p.x = -20;
    if (p.y < altura * 0.15) p.vy = Math.abs(p.vy); if (p.y > altura + 10) p.vy = -Math.abs(p.vy);
    const luz = Math.max(0, Math.sin(t * p.pisca + p.fase)) ** 3;
    desenharGrao(p.x, p.y, p.r * (1 + luz), p.alfa * (0.15 + 0.85 * luz), p.cor);
    return;
  }
  p.y += p.desce * dt;
  if (p.vento) p.x += p.vento * dt;
  if (p.y > altura + 14 || p.x > largura + 20) Object.assign(p, pedaco(-14), p.vento ? { x: sortear(-largura * 0.3, largura) } : {});
  const x = p.x + Math.sin(t * p.ritmo + p.fase) * p.balanco;
  if (est === 'Inverno') {
    // Floco: um miolo nítido e um halo fraco em volta.
    desenharGrao(x, p.y, p.r * 0.7, p.alfa * 0.5, p.cor);
    pincel.fillStyle = `rgba(${p.cor},${p.alfa})`;
    pincel.beginPath(); pincel.arc(x, p.y, p.r * 0.55, 0, 6.2832); pincel.fill();
    return;
  }
  // Pétala ou folha: uma gota achatada que gira enquanto cai.
  p.angulo += p.giro * dt;
  const achata = 0.35 + 0.65 * Math.abs(Math.cos(t * p.ritmo * 2 + p.fase));   // "vira" no ar
  pincel.save();
  pincel.translate(x, p.y);
  pincel.rotate(p.angulo);
  pincel.scale(1, achata);
  pincel.fillStyle = `rgba(${p.cor},${p.alfa})`;
  pincel.beginPath();
  if (est === 'Outono') {
    pincel.moveTo(0, -p.r * 1.4);
    pincel.quadraticCurveTo(p.r, 0, 0, p.r * 1.4);
    pincel.quadraticCurveTo(-p.r, 0, 0, -p.r * 1.4);
  } else {
    pincel.ellipse(0, 0, p.r, p.r * 0.62, 0, 0, 6.2832);
  }
  pincel.fill();
  pincel.restore();
}

// ---------- A lua ----------
// Desenhada uma vez por fase (não anima). dia 1 = Lua Nova, dia 16 = Lua Cheia (ciclo de 30 dias).
function desenharLua() {
  const lado = telaLua.clientWidth || 0;
  const g = telaLua.getContext('2d');
  if (!clima || !lado) { g.clearRect(0, 0, telaLua.width, telaLua.height); return; }
  const px = Math.round(lado * Math.min(window.devicePixelRatio || 1, 2));
  telaLua.width = telaLua.height = px;
  g.setTransform(px / lado, 0, 0, px / lado, 0, 0);
  g.clearRect(0, 0, lado, lado);
  const c = lado / 2, R = lado * 0.2;
  const p = (((Number(clima.dia) || 1) - 1) / 30 + 1) % 1;     // 0 nova, 0.5 cheia
  const acesa = (1 - Math.cos(p * 2 * Math.PI)) / 2;             // quanto do disco está iluminado

  // Halo: quanto mais cheia, mais brilho em volta.
  const halo = g.createRadialGradient(c, c, R * 0.8, c, c, c);
  halo.addColorStop(0, `rgba(214,220,240,${0.05 + 0.22 * acesa})`);
  halo.addColorStop(1, 'rgba(214,220,240,0)');
  g.fillStyle = halo; g.fillRect(0, 0, lado, lado);

  // A parte escura do disco, só um contorno fraco ("luz da terra").
  g.fillStyle = 'rgba(150,150,180,.08)';
  g.beginPath(); g.arc(c, c, R, 0, 6.2832); g.fill();
  g.strokeStyle = 'rgba(200,205,230,.12)'; g.lineWidth = 1;
  g.stroke();

  // A parte acesa: meia lua de um lado e a linha da sombra (uma elipse) do outro.
  if (acesa > 0.02) {
    g.save();
    g.translate(c, c);
    if (p > 0.5) g.scale(-1, 1);                    // minguante: acesa do lado esquerdo
    const q = p > 0.5 ? 1 - p : p;
    const rx = R * Math.cos(q * 2 * Math.PI);
    const luz = g.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    luz.addColorStop(0, 'rgba(250,248,240,.95)');
    luz.addColorStop(1, 'rgba(206,210,228,.85)');
    g.fillStyle = luz;
    g.beginPath();
    g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
    g.ellipse(0, 0, Math.abs(rx), R, 0, Math.PI / 2, -Math.PI / 2, rx > 0);
    g.fill();
    // Algumas manchas, como os mares da lua.
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(150,150,175,.22)';
    for (const [mx, my, mr] of [[-0.3, -0.25, 0.22], [0.25, 0.1, 0.16], [-0.05, 0.4, 0.12], [0.35, -0.4, 0.1]]) {
      g.beginPath(); g.arc(mx * R, my * R, mr * R, 0, 6.2832); g.fill();
    }
    g.restore();
  }
}

// ---------- Tamanho e quadro a quadro ----------
function medir() {
  escala = Math.min(window.devicePixelRatio || 1, 1.5);
  largura = innerWidth; altura = innerHeight;
  tela.width = Math.round(largura * escala); tela.height = Math.round(altura * escala);
  pincel.setTransform(escala, 0, 0, escala, 0, 0);
  // Com a estação no ar, a poeira dourada diminui para não embolar.
  const base = Math.round(Math.min(42, Math.max(14, (largura * altura) / 38000)));
  const quantos = clima ? Math.round(base * 0.5) : base;
  // No celular a barra de endereço muda a altura a toda hora: mantém os grãos que já existem.
  poeira = poeira.slice(0, quantos);
  while (poeira.length < quantos) poeira.push(grao());
  repovoar(false);
  desenharLua();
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
  if (clima) for (const p of caindo) desenharPedaco(p, t, dt);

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

// Troca de clima: a estação e a fase vão para o <body> (o CSS muda a cor das névoas).
function mudarClima(novo) {
  if (!novo || !ESTACOES[novo.estacao]) return;
  const trocouEstacao = novo.estacao !== clima?.estacao;
  clima = { estacao: novo.estacao, fase: novo.fase, dia: Number(novo.dia) || 1 };
  document.body.dataset.estacao = clima.estacao.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  document.body.dataset.lua = String(clima.fase || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
  medir();
  if (trocouEstacao) repovoar(true);
}

addEventListener('resize', medir);
parado.addEventListener?.('change', conferir);
addEventListener('clima', e => mudarClima(e.detail));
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

// Antes do login o calendário não carrega: vale o último clima visto neste navegador.
try { mudarClima(JSON.parse(localStorage.getItem('graywood-clima'))); } catch { /* sem clima guardado */ }
medir();
conferir();
