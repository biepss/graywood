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

// ---------- Desenhos das estações ----------
// Floco de neve (seis braços com galhos), pétala de cerejeira (com o corte na ponta) e dois tipos de
// folha (uma comprida com nervuras e uma larga de bétula, com a borda serrilhada). Cada desenho é feito uma vez,
// numa telinha de 64 px por cor, e depois só copiado girando: bem mais leve que desenhar a cada quadro.
const LADO_DESENHO = 64;
const desenhos = new Map();
function desenho(tipo, cor) {
  const chave = `${tipo}|${cor}`;
  if (desenhos.has(chave)) return desenhos.get(chave);
  const t = document.createElement('canvas');
  t.width = t.height = LADO_DESENHO;
  const g = t.getContext('2d');
  g.translate(32, 32);
  const [r, gr, b] = cor.split(',').map(Number);
  const tom = (k, a = 1) => `rgba(${Math.round(r * k)},${Math.round(gr * k)},${Math.round(b * k)},${a})`;
  if (tipo === 'floco') {
    g.strokeStyle = tom(1); g.lineCap = 'round';
    g.shadowColor = tom(1, 0.9); g.shadowBlur = 4;
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i * Math.PI) / 3);
      g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -24); g.stroke();
      g.lineWidth = 1.8;
      for (const [y, l] of [[-10, 7], [-17, 5]]) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(-l, y - l); g.moveTo(0, y); g.lineTo(l, y - l); g.stroke();
      }
      g.restore();
    }
    g.fillStyle = tom(1); g.beginPath(); g.arc(0, 0, 3, 0, 6.2832); g.fill();
  } else if (tipo === 'petala') {
    const cor1 = g.createLinearGradient(0, 26, 0, -26);
    cor1.addColorStop(0, tom(0.82)); cor1.addColorStop(0.6, tom(1)); cor1.addColorStop(1, tom(1.06));
    g.fillStyle = cor1;
    g.beginPath();
    g.moveTo(0, 27);
    g.bezierCurveTo(-24, 10, -20, -20, -7, -27);
    g.lineTo(0, -20);                          // o cortezinho na ponta
    g.lineTo(7, -27);
    g.bezierCurveTo(20, -20, 24, 10, 0, 27);
    g.fill();
    g.strokeStyle = tom(0.75, 0.45); g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, 24); g.quadraticCurveTo(-2, 0, 0, -18); g.stroke();
  } else if (tipo === 'folha') {
    const cor1 = g.createLinearGradient(-14, 26, 14, -26);
    cor1.addColorStop(0, tom(0.72)); cor1.addColorStop(1, tom(1.08));
    g.fillStyle = cor1;
    g.beginPath();
    g.moveTo(0, 24);
    g.bezierCurveTo(-20, 12, -16, -14, 0, -28);
    g.bezierCurveTo(16, -14, 20, 12, 0, 24);
    g.fill();
    g.strokeStyle = tom(0.55, 0.7); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, 30); g.lineTo(0, -24); g.stroke();       // talo e nervura do meio
    g.lineWidth = 0.9;
    for (let y = 14; y > -18; y -= 8) {
      g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(-6, y - 3, -11, y - 8);
      g.moveTo(0, y); g.quadraticCurveTo(6, y - 3, 11, y - 8); g.stroke();
    }
  } else {                                     // folha larga, de bétula: quase redonda, com a borda serrilhada
    const cor1 = g.createRadialGradient(-4, 0, 2, 0, 0, 28);
    cor1.addColorStop(0, tom(1.12)); cor1.addColorStop(1, tom(0.74));
    g.fillStyle = cor1;
    g.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * 2 * Math.PI;       // a partir da ponta, no sentido do relógio
      const forma = 0.62 + 0.38 * Math.abs(Math.cos(a / 2)) ** 0.6;          // ponta em cima, base larga
      const serra = 1 + 0.045 * Math.abs(Math.sin(a * 14));
      const raio = 24 * forma * serra;
      const embaixo = a > Math.PI / 2 && a < 1.5 * Math.PI;
      const x = Math.sin(a) * raio * 0.92, y = -Math.cos(a) * raio * (embaixo ? 0.72 : 1.05);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = tom(0.55, 0.7); g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(0, 26); g.lineTo(0, -22); g.stroke();
    g.lineWidth = 0.8;
    for (let y = 10; y > -18; y -= 7) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(-13, y - 9); g.moveTo(0, y); g.lineTo(13, y - 9); g.stroke();
    }
  }
  desenhos.set(chave, t);
  return t;
}

// ---------- Estações ----------
// Cada estação: quantos (por área da tela), como nasce cada pedaço e como se desenha.
const ESTACOES = {
  Inverno: {
    densidade: 14000, maximo: 90,
    // Os flocos pequenos (longe) são pontinhos de luz; os maiores mostram o desenho do floco.
    nasce: y => ({ y: y ?? sortear(0, altura), r: sortear(0.8, 3.2), desce: sortear(10, 26),
      balanco: sortear(10, 30), alfa: sortear(0.3, 0.7), giro: sortear(-0.6, 0.6), angulo: sortear(0, 6.28),
      cor: escolher(['235,240,255', '210,222,245', '255,255,255']) }),
  },
  Primavera: {
    densidade: 32000, maximo: 34,
    nasce: y => ({ y: y ?? sortear(0, altura), r: sortear(3.5, 6), desce: sortear(14, 28), vento: sortear(10, 26),
      balanco: sortear(14, 34), giro: sortear(-1.6, 1.6), angulo: sortear(0, 6.28), alfa: sortear(0.45, 0.75),
      cor: escolher(['242,182,206', '236,200,230', '250,214,222']) }),
  },
  'Verão': {
    densidade: 50000, maximo: 26,
    nasce: () => ({ y: sortear(altura * 0.25, altura), r: sortear(1.2, 2.2), vx: sortear(-14, 14), vy: sortear(-10, 10),
      pisca: sortear(0.4, 1.1), alfa: sortear(0.5, 0.9), cor: escolher(['226,232,120', '240,212,110', '200,236,140']) }),
  },
  Outono: {
    densidade: 34000, maximo: 30,
    nasce: y => ({ y: y ?? sortear(0, altura), r: sortear(5, 8.5), desce: sortear(18, 36),
      balanco: sortear(24, 60), giro: sortear(-2.2, 2.2), angulo: sortear(0, 6.28), alfa: sortear(0.5, 0.8),
      forma: Math.random() < 0.45 ? 'betula' : 'folha',
      cor: escolher(['196,112,52', '214,150,64', '170,78,44', '201,164,106']) }),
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
  p.angulo += p.giro * dt;
  if (est === 'Inverno') {
    // Floco pequeno: um miolo nítido e um halo fraco em volta. Floco grande: o desenho de seis braços.
    desenharGrao(x, p.y, p.r * 0.7, p.alfa * 0.45, p.cor);
    if (p.r < 2) {
      pincel.fillStyle = `rgba(${p.cor},${p.alfa})`;
      pincel.beginPath(); pincel.arc(x, p.y, p.r * 0.55, 0, 6.2832); pincel.fill();
      return;
    }
    const lado = p.r * 4.2;
    pincel.save();
    pincel.globalAlpha = p.alfa;
    pincel.translate(x, p.y);
    pincel.rotate(p.angulo);
    pincel.drawImage(desenho('floco', p.cor), -lado / 2, -lado / 2, lado, lado);
    pincel.restore();
    return;
  }
  // Pétala ou folha: gira enquanto cai e "vira" no ar (achata e volta).
  const achata = 0.3 + 0.7 * Math.abs(Math.cos(t * p.ritmo * 2 + p.fase));
  const lado = p.r * 4;
  pincel.save();
  pincel.globalAlpha = p.alfa * (0.75 + 0.25 * achata);      // de lado, a folha parece mais escura
  pincel.translate(x, p.y);
  pincel.rotate(p.angulo);
  pincel.scale(1, achata);
  pincel.drawImage(desenho(est === 'Outono' ? p.forma : 'petala', p.cor), -lado / 2, -lado / 2, lado, lado);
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

  // Com a foto da NASA já carregada, a lua de verdade; enquanto isso, o desenho simples abaixo.
  if (texturaLua) { desenharLuaReal(g, c, R, p, px / lado); return; }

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

// A lua com o mapa de cores da NASA (CGI Moon Kit, Lunar Reconnaissance Orbiter, domínio público):
// cada ponto do disco vira um ponto da esfera, que busca a cor no mapa e recebe a luz do sol pela fase.
// O sol vem de trás na Lua Nova, da direita no Quarto Crescente, da frente na Cheia e da esquerda no Minguante.
let texturaLua = null;           // { dados, largura, altura }
function carregarTexturaLua() {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    try {
      // Reduzida para perto do tamanho em que vai aparecer: fica nítida sem "chuviscar".
      const t = document.createElement('canvas');
      t.width = 512; t.height = 256;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, t.width, t.height);
      texturaLua = { dados: g.getImageData(0, 0, t.width, t.height).data, largura: t.width, altura: t.height };
      desenharLua();
    } catch (erro) { console.warn('Lua: sem textura', erro); }
  };
  img.src = 'lua.jpg?v=72';
}

function desenharLuaReal(g, c, R, p, dpr) {
  const Rp = Math.max(8, Math.round(R * dpr));
  const lado = Rp * 2 + 2;
  const quadro = new ImageData(lado, lado);
  const saida = quadro.data;
  const { dados, largura: TL, altura: TA } = texturaLua;
  const ang = p * 2 * Math.PI;
  const Lx = Math.sin(ang), Lz = -Math.cos(ang);
  const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let py = 0; py < lado; py++) {
    const ny = (py + 0.5 - Rp - 1) / Rp;
    for (let px = 0; px < lado; px++) {
      const nx = (px + 0.5 - Rp - 1) / Rp;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1.02) continue;
      const borda = Math.min(1, Math.max(0, (1 - Math.sqrt(d2)) * Rp + 0.5));   // contorno sem serrilhado
      const nz = Math.sqrt(Math.max(0, 1 - d2));
      const lon = Math.atan2(nx, nz), lat = Math.asin(Math.max(-1, Math.min(1, -ny)));
      const u = Math.min(TL - 1, Math.floor((0.5 + lon / (2 * Math.PI)) * TL));
      const v = Math.min(TA - 1, Math.floor((0.5 - lat / Math.PI) * TA));
      const k = (v * TL + u) * 4;
      const luz = nx * Lx + nz * Lz;
      const acesa = suave(-0.04, 0.1, luz);
      // A lua cheia parece plana (a poeira reflete por igual), por isso pouca sombra dentro da parte acesa.
      const brilho = acesa * (0.8 + 0.2 * Math.max(0, luz)) * (0.82 + 0.18 * nz) + 0.05;
      const o = (py * lado + px) * 4;
      saida[o] = Math.min(255, dados[k] * brilho * 1.05);
      saida[o + 1] = Math.min(255, dados[k + 1] * brilho * 1.03);
      saida[o + 2] = Math.min(255, dados[k + 2] * brilho * 1.1);
      saida[o + 3] = 255 * borda * (0.22 + 0.78 * acesa);
    }
  }
  const disco = document.createElement('canvas');
  disco.width = disco.height = lado;
  disco.getContext('2d').putImageData(quadro, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const centro = c * dpr;
  g.drawImage(disco, Math.round(centro - Rp - 1), Math.round(centro - Rp - 1));
  g.restore();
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

  if (formando.length) desenharFormacao(agora);
}

// ---------- A entrada: o nome se forma com a poeira ----------
// Na tela de login, centenas de grãos saem de todo canto e voam até as letras de GRAYWOOD.
// Quando chegam, o nome de verdade acende por baixo (classe "entrada-feita" no <body>, o CSS faz o resto)
// e os grãos se apagam. Sem animação (ou com o fundo parado), o nome aparece direto.
let formando = [], inicioFormacao = 0, avisouEntrada = false;
const brilhoGrao = (() => {
  const t = document.createElement('canvas');
  t.width = t.height = 32;
  const g = t.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,240,210,1)'); r.addColorStop(0.25, 'rgba(230,196,130,.7)'); r.addColorStop(1, 'rgba(201,164,106,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return t;
})();

function terminarEntrada() {
  if (avisouEntrada) return;
  avisouEntrada = true;
  document.body.classList.add('entrada-feita');
}

async function formarNome(alvo) {
  avisouEntrada = false;
  document.body.classList.remove('entrada-feita');
  if (!alvo || parado.matches || !rodando) { terminarEntrada(); return; }
  try { await document.fonts.ready; } catch { /* segue com a fonte que houver */ }
  const letras = [...alvo.querySelectorAll('span')];
  const caixa = alvo.getBoundingClientRect();
  if (!letras.length || !caixa.width) { terminarEntrada(); return; }
  // Cada letra é desenhada numa tela invisível no mesmo lugar da letra de verdade; os pontos acesos viram alvos.
  const estilo = getComputedStyle(alvo);
  const tamanho = parseFloat(estilo.fontSize) || 48;
  const folga = 4;
  const t = document.createElement('canvas');
  t.width = Math.ceil(caixa.width) + folga * 2; t.height = Math.ceil(caixa.height) + folga * 2;
  const g = t.getContext('2d', { willReadFrequently: true });
  g.font = `${estilo.fontWeight} ${tamanho}px ${estilo.fontFamily}`;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  // A linha de base fica onde o navegador a põe: a sobra da altura da linha dividida em cima e embaixo.
  const medida = g.measureText('G');
  const sobe = medida.fontBoundingBoxAscent ?? tamanho * 0.8, desce = medida.fontBoundingBoxDescent ?? tamanho * 0.2;
  for (const span of letras) {
    const r = span.getBoundingClientRect();
    const base = r.top - caixa.top + (r.height - (sobe + desce)) / 2 + sobe;
    g.fillText(span.textContent, r.left - caixa.left + r.width / 2 + folga, base + folga);
  }
  const dados = g.getImageData(0, 0, t.width, t.height).data;
  const passo = Math.max(2, Math.round(tamanho / 16));
  let pontos = [];
  for (let y = 0; y < t.height; y += passo) {
    for (let x = 0; x < t.width; x += passo) {
      if (dados[(y * t.width + x) * 4 + 3] > 140) pontos.push([caixa.left - folga + x, caixa.top - folga + y]);
    }
  }
  // No máximo 900 grãos (celular fraco agradece).
  while (pontos.length > 900) pontos.splice(Math.floor(Math.random() * pontos.length), 1);
  if (!pontos.length) { terminarEntrada(); return; }
  formando = pontos.map(([x1, y1]) => {
    const deBaixo = Math.random() < 0.6;
    return {
      x0: sortear(-40, largura + 40), y0: deBaixo ? sortear(altura * 0.6, altura + 40) : sortear(-40, altura),
      x1, y1, atraso: sortear(0, 0.55), dura: sortear(1.4, 2.1), curva: sortear(-120, 120),
      r: sortear(0.9, 1.6), pisca: sortear(2, 5), fase: sortear(0, 6.28),
    };
  });
  inicioFormacao = performance.now();
}

function desenharFormacao(agora) {
  const s = (agora - inicioFormacao) / 1000;
  if (s > 2.35) terminarEntrada();
  // Depois que o nome acende, os grãos se apagam devagar.
  const apaga = s < 2.5 ? 1 : Math.max(0, 1 - (s - 2.5) / 1.1);
  if (!apaga) { formando = []; return; }
  pincel.save();
  pincel.globalCompositeOperation = 'lighter';
  for (const q of formando) {
    const k = Math.min(1, Math.max(0, (s - q.atraso) / q.dura));
    const e = 1 - (1 - k) ** 3;                                   // chega devagarinho
    const x = q.x0 + (q.x1 - q.x0) * e + Math.sin(e * Math.PI) * q.curva;
    const y = q.y0 + (q.y1 - q.y0) * e - Math.sin(e * Math.PI) * q.curva * 0.3;
    const cintila = k >= 1 ? 0.75 + 0.25 * Math.sin(s * q.pisca + q.fase) : 0.5 + 0.5 * e;
    pincel.globalAlpha = Math.min(1, (0.25 + 0.75 * e) * cintila * apaga);
    const lado = q.r * (k >= 1 ? 5 : 7);
    pincel.drawImage(brilhoGrao, x - lado / 2, y - lado / 2, lado, lado);
  }
  pincel.restore();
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

addEventListener('entrada', e => formarNome(e.detail?.alvo));

// Antes do login o calendário não carrega: vale o último clima visto neste navegador.
try { mudarClima(JSON.parse(localStorage.getItem('graywood-clima'))); } catch { /* sem clima guardado */ }
medir();
conferir();
// A foto da lua é buscada depois que o site abriu, para não atrasar a entrada.
const depoisDeAbrir = fn => (document.readyState === 'complete' ? setTimeout(fn, 800) : addEventListener('load', () => setTimeout(fn, 800), { once: true }));
depoisDeAbrir(carregarTexturaLua);
