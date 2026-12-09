// Fundo: Graywood ao entardecer. Um céu de crepúsculo com estrelas e a lua na fase do dia,
// sobre uma floresta cinzenta em três camadas (longe, meio e perto), com névoa entre elas.
// Ao rolar a página ou mexer o mouse, as camadas andam em velocidades diferentes (profundidade).
//
// O fundo acompanha o dia de hoje da história (evento "clima", vindo do calendário):
//   Inverno: árvores nuas, neve nos pinheiros e caindo.   Primavera: copas com flor, pétalas no vento.
//   Verão: copas cheias e vaga-lumes.                     Outono: copas ralas e folhas caindo.
//   A lua ilumina a cena: na Cheia a névoa e as copas ficam prateadas; na Nova aparecem mais estrelas.
//   Dia importante: mais estrelas cadentes. Dia de sangue (lua de sangue, noite de sangue): lua vermelha.
// Com a ficha de uma pessoa aberta, a névoa ganha a cor da foto dela (evento "cor-fundo").
// A névoa é desenhada pela placa de vídeo (WebGL); sem ela, voltam as manchas de névoa em CSS.
// Quem pede ao sistema menos movimento recebe o fundo parado.
// Ao clicar numa subaba, um sopro de poeira sai do botão (evento "sonho" com as coordenadas do clique).

const parado = matchMedia('(prefers-reduced-motion: reduce)');

const camada = document.createElement('div');
camada.className = 'fundo-sonho';
camada.setAttribute('aria-hidden', 'true');
const criarTela = classe => { const t = document.createElement('canvas'); t.className = classe; return t; };
const estrelasA = criarTela('fundo-estrelas fundo-estrelas-a');
const estrelasB = criarTela('fundo-estrelas fundo-estrelas-b');
const telaLua = criarTela('fundo-lua');
const telaNevoa = criarTela('fundo-nevoa-gl');
const nevoasCss = [1, 2, 3].map(n => { const d = document.createElement('div'); d.className = `nevoa nevoa-${n}`; return d; });
const florestas = [0, 1, 2].map(i => criarTela(`fundo-arvores fundo-arvores-${i}`));
const faixas = [1, 2].map(i => { const d = document.createElement('div'); d.className = `nevoa-baixa nevoa-baixa-${i}`; return d; });
const tela = criarTela('fundo-poeira');
camada.append(estrelasA, estrelasB, telaLua, telaNevoa, ...nevoasCss,
  florestas[0], faixas[0], florestas[1], faixas[1], florestas[2], tela);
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
  const tomHalo = clima.sangue ? '226,96,84' : '214,220,240';
  halo.addColorStop(0, `rgba(${tomHalo},${0.05 + 0.22 * acesa + (clima.sangue ? 0.12 : 0)})`);
  halo.addColorStop(1, `rgba(${tomHalo},0)`);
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
  img.src = 'lua.jpg?v=75';
}

function desenharLuaReal(g, c, R, p, dpr) {
  const Rp = Math.max(8, Math.round(R * dpr));
  const lado = Rp * 2 + 2;
  const quadro = new ImageData(lado, lado);
  const saida = quadro.data;
  const { dados, largura: TL, altura: TA } = texturaLua;
  const ang = p * 2 * Math.PI;
  const Lx = Math.sin(ang), Lz = -Math.cos(ang);
  const sangue = !!clima?.sangue;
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
      // Lua de sangue: a luz que chega é a do pôr do sol filtrada pela terra (vermelha); a parte escura também avermelha.
      const [kr, kg, kb] = sangue ? [1.25, 0.42, 0.34] : [1.05, 1.03, 1.1];
      const fundoSangue = sangue ? 0.32 * (1 - acesa) : 0;
      saida[o] = Math.min(255, dados[k] * (brilho + fundoSangue) * kr);
      saida[o + 1] = Math.min(255, dados[k + 1] * (brilho + fundoSangue * 0.25) * kg);
      saida[o + 2] = Math.min(255, dados[k + 2] * (brilho + fundoSangue * 0.25) * kb);
      saida[o + 3] = 255 * borda * (sangue ? 0.75 + 0.25 * acesa : 0.22 + 0.78 * acesa);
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

// ---------- A luz da noite ----------
// Quanto do disco da lua está aceso (0 na Nova, 1 na Cheia) e a cor da luz (prata; vermelha em dia de sangue).
const faseDaLua = () => ((((Number(clima?.dia) || 16) - 1) / 30) + 1) % 1;
const luzDaLua = () => (1 - Math.cos(faseDaLua() * 2 * Math.PI)) / 2;
const corDaLuz = () => (clima?.sangue ? [235, 120, 105] : [205, 215, 240]);

// Sorteio com semente: a floresta sai sempre igual (é um lugar, não muda a cada visita).
function semente(n) {
  return () => {
    n = (n + 0x6D2B79F5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- O céu: estrelas ----------
// Desenhadas uma vez, em duas telas que piscam fora de compasso (o CSS faz a cintilação).
// Na Lua Nova aparecem quase todas; na Cheia, o céu claro apaga as mais fracas.
function desenharEstrelas() {
  const rnd = semente(11);
  const quantas = Math.round(Math.min(520, (largura * altura) / 2600));
  for (const [i, t] of [estrelasA, estrelasB].entries()) {
    t.width = Math.round(largura * escala); t.height = Math.round(altura * escala);
    const g = t.getContext('2d');
    g.setTransform(escala, 0, 0, escala, 0, 0);
    for (let k = 0; k < quantas / 2; k++) {
      const x = rnd() * largura, y = Math.pow(rnd(), 1.6) * altura * 0.72;   // mais estrelas no alto
      const r = 0.25 + Math.pow(rnd(), 3) * 1.25;
      const tom = rnd();
      const cor = tom < 0.15 ? '255,226,196' : tom < 0.3 ? '200,214,255' : '240,240,250';
      g.fillStyle = `rgba(${cor},${0.35 + rnd() * 0.6})`;
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
      if (r > 1.15) {                                    // as maiores ganham um brilho em cruz
        g.strokeStyle = `rgba(${cor},.28)`; g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(x - r * 4, y); g.lineTo(x + r * 4, y); g.moveTo(x, y - r * 4); g.lineTo(x, y + r * 4); g.stroke();
      }
    }
  }
  camada.style.setProperty('--estrelas', (0.45 + 0.55 * (1 - luzDaLua())).toFixed(2));
}

// ---------- A floresta ----------
// Três telas presas no pé da tela. Longe: pinheiros miúdos, claros e azulados pela distância.
// Meio: pinheiros e bétulas. Perto: árvores altas só nas beiradas (emolduram sem cobrir o texto),
// com o tronco claro das bétulas pegando a luz da lua, e arbustos baixos.
const CAMADAS = [
  { alto: 0.40, chao: 0.055, cor: [46, 41, 66], neblina: 0.4, mouse: 8, rola: 0.010, max: 16 },
  { alto: 0.50, chao: 0.045, cor: [27, 24, 40], neblina: 0.2, mouse: 18, rola: 0.026, max: 38 },
  { alto: 0.64, chao: 0.05, cor: [12, 11, 17], neblina: 0, mouse: 32, rola: 0.05, max: 72 },
];
const SOBRA = 48;           // pixels a mais de cada lado, para o deslocamento com o mouse

function pinheiro(g, x, base, alt, larg, rnd, cor, neve) {
  const andares = 5 + Math.floor(rnd() * 4);
  const passo = alt * 0.9 / andares;
  const lado = sinal => {
    const pts = [];
    for (let k = 1; k <= andares; k++) {
      const y = base - alt + alt * 0.08 + passo * k;
      const w = larg / 2 * (0.2 + 0.8 * k / andares) * (0.85 + rnd() * 0.3);
      pts.push([x + sinal * w, y], [x + sinal * w * (0.42 + rnd() * 0.12), y - passo * 0.12]);
    }
    pts.pop();
    pts.push([x + sinal * larg * 0.05, base - alt * 0.04], [x + sinal * larg * 0.05, base + 2]);
    return pts;
  };
  const esq = lado(-1), dir = lado(1);
  g.fillStyle = cor;
  g.beginPath(); g.moveTo(x, base - alt);
  for (const [px, py] of esq) g.lineTo(px, py);
  for (const [px, py] of dir.reverse()) g.lineTo(px, py);
  g.closePath(); g.fill();
  if (neve) {
    // Neve: um risco claro em cima de cada andar (do miolo até a ponta do galho).
    g.strokeStyle = neve; g.lineCap = 'round'; g.lineWidth = Math.max(0.8, larg * 0.03);
    dir.reverse();
    for (const pts of [esq, dir]) {
      g.beginPath();
      // só a metade de fora de cada galho (onde a neve assenta), um tanto curvada para baixo
      for (let k = 1; k + 1 < pts.length - 1; k += 2) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
        g.moveTo(ax + (bx - ax) * 0.45, ay + (by - ay) * 0.45 - 0.5); g.lineTo(bx, by - 0.8);
      }
      g.stroke();
    }
  }
}

function betula(g, x, base, alt, rnd, o) {
  const { cor, estacao, perto, luz } = o;
  o.sombra ??= 1;
  const inclina = (rnd() - 0.5) * alt * 0.08;
  const grosso = Math.max(1.6, alt * (perto ? 0.028 : 0.022));
  const topoX = x + inclina, topoY = base - alt;
  // Tronco (afina para cima). Perto, o tronco é claro (casca de bétula) com as marcas escuras.
  g.fillStyle = perto ? `rgba(${luz.map(c => Math.round(c * 0.3)).join(',')},1)` : cor;
  g.beginPath();
  g.moveTo(x - grosso, base + 2); g.lineTo(topoX - grosso * 0.25, topoY); g.lineTo(topoX + grosso * 0.25, topoY); g.lineTo(x + grosso, base + 2);
  g.closePath(); g.fill();
  if (perto) {
    g.fillStyle = cor;
    for (let y = base - alt * 0.08; y > topoY + alt * 0.1; y -= alt * (0.03 + rnd() * 0.05)) {
      const k = (base - y) / alt, cx = x + inclina * k, w = grosso * (1 - k * 0.75);
      g.fillRect(cx - w * (rnd() < 0.5 ? 1 : 0.2), y, w * (0.6 + rnd() * 0.9), Math.max(1, alt * 0.006 * (0.5 + rnd())));
    }
  }
  // Galhos: saem da metade de cima do tronco, para o alto; cada um se divide em dois ou três.
  const pontas = [];
  const galho = (gx, gy, ang, comp, esp, nivel) => {
    const fx = gx + Math.cos(ang) * comp, fy = gy + Math.sin(ang) * comp;
    g.strokeStyle = cor; g.lineWidth = esp; g.lineCap = 'round';
    g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo((gx + fx) / 2 + (rnd() - 0.5) * comp * 0.2, (gy + fy) / 2, fx, fy); g.stroke();
    if (nivel <= 0 || comp < 3) { pontas.push([fx, fy]); return; }
    const filhos = 2 + (rnd() < 0.35 ? 1 : 0);
    for (let i = 0; i < filhos; i++) galho(fx, fy, ang + (rnd() - 0.5) * 1.1, comp * (0.55 + rnd() * 0.2), esp * 0.62, nivel - 1);
  };
  const quantos = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < quantos; i++) {
    const k = 0.42 + 0.55 * (i / quantos) + rnd() * 0.04;
    const gx = x + inclina * k, gy = base - alt * k;
    const sinal = i % 2 ? 1 : -1;
    const ang = -Math.PI / 2 + sinal * (0.45 + rnd() * 0.55) * (1 - k * 0.4);
    galho(gx, gy, ang, alt * (0.12 + rnd() * 0.12) * (1.1 - k * 0.5), Math.max(0.8, grosso * 0.5), perto ? 3 : 2);
  }
  pontas.push([topoX, topoY]);
  // Copa: tufos em volta das pontas dos galhos (no inverno, só os galhos nus).
  if (estacao === 'Inverno') return;
  const ralo = estacao === 'Outono' ? 0.55 : 1;
  const tufo = alt * (perto ? 0.026 : 0.034);
  const destaques = [];
  g.fillStyle = cor;
  g.beginPath();
  for (const [px, py] of pontas) {
    for (let i = 0; i < 6; i++) {
      if (rnd() > ralo) continue;
      const qx = px + (rnd() - 0.5) * tufo * 2.4, qy = py + (rnd() - 0.35) * tufo * 1.8, r = tufo * (0.3 + rnd() * 0.45);
      g.moveTo(qx + r, qy); g.arc(qx, qy, r, 0, 6.2832);
      if (rnd() < 0.35) destaques.push([qx + (rnd() - 0.5) * r, qy - r * 0.3, r * 0.55]);
    }
  }
  g.fill();
  // Um toque da estação nas copas, bem leve (de noite quase tudo é sombra).
  const toque = { Primavera: ['214,170,196', '226,196,214'], Outono: ['150,84,44', '136,104,52'] }[estacao];
  if (!toque) return;
  for (const [qx, qy, r] of destaques) {
    g.fillStyle = `rgba(${toque[rnd() < 0.5 ? 0 : 1]},${(0.32 * o.sombra).toFixed(2)})`;
    g.beginPath(); g.arc(qx, qy, r, 0, 6.2832); g.fill();
  }
}
function arbusto(g, x, base, larg, rnd, cor) {
  g.fillStyle = cor;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const r = larg * (0.18 + rnd() * 0.2);
    g.moveTo(x + (rnd() - 0.5) * larg + r, base - r * 0.4);
    g.arc(x + (rnd() - 0.5) * larg, base - r * 0.4, r, 0, 6.2832);
  }
  g.fill();
}

function desenharFloresta() {
  const estacao = clima?.estacao || 'Outono';
  const luz = corDaLuz(), forca = 0.12 + 0.88 * luzDaLua();
  CAMADAS.forEach((c, i) => {
    const t = florestas[i];
    const L = largura + SOBRA * 2, A = Math.round(altura * c.alto);
    t.style.width = `${L}px`; t.style.height = `${A}px`; t.style.left = `${-SOBRA}px`;
    t.width = Math.round(L * escala); t.height = Math.round(A * escala);
    const g = t.getContext('2d');
    g.setTransform(escala, 0, 0, escala, 0, 0);
    g.clearRect(0, 0, L, A);
    const rnd = semente(101 + i * 17);
    const U = Math.min(altura, largura * 0.7 + 240);     // tamanho das árvores (no celular em pé, a largura manda)
    const cor = `rgb(${c.cor.join(',')})`;
    const base = A - altura * c.chao;
    const neve = estacao === 'Inverno' && i > 0 ? `rgba(215,224,245,${[0, 0.3, 0.22][i]})` : null;

    // Chão: uma linha ondulada (morros) até o pé da tela.
    g.fillStyle = cor;
    g.beginPath(); g.moveTo(0, A);
    for (let x = 0; x <= L; x += 24) g.lineTo(x, base - Math.sin(x * 0.004 + i * 2) * altura * 0.012 - rnd() * altura * 0.006);
    g.lineTo(L, A); g.closePath(); g.fill();
    const chaoEm = x => base - Math.sin(x * 0.004 + i * 2) * altura * 0.012;

    if (i === 0) {
      // Longe: uma fileira cerrada de pinheiros pequenos, com bétulas aqui e ali.
      for (let x = -10; x < L + 10; x += U * (0.018 + rnd() * 0.022)) {
        const alt = U * (0.08 + rnd() * 0.13);
        if (rnd() < 0.15) betula(g, x, chaoEm(x) + 3, alt * 1.15, rnd, { cor, estacao, perto: false, luz, sombra: [1, 0.7][i] });
        else pinheiro(g, x, chaoEm(x) + 3, alt, alt * (0.34 + rnd() * 0.12), rnd, cor, neve);
      }
    } else if (i === 1) {
      // Meio: árvores mais espaçadas e maiores, mais altas para as beiradas.
      for (let x = -20; x < L + 20; x += U * (0.045 + rnd() * 0.06)) {
        const beirada = Math.abs(x / L - 0.5) * 2;
        const alt = U * (0.12 + rnd() * 0.12 + beirada * 0.1);
        if (rnd() < 0.45) betula(g, x, chaoEm(x) + 4, alt * 1.12, rnd, { cor, estacao, perto: false, luz, sombra: [1, 0.7][i] });
        else pinheiro(g, x, chaoEm(x) + 4, alt, alt * (0.32 + rnd() * 0.12), rnd, cor, neve);
      }
    } else {
      // Perto: arbustos no chão e árvores altas só nas beiradas.
      for (let x = 0; x < L; x += U * (0.05 + rnd() * 0.08)) arbusto(g, x, chaoEm(x) + 6, U * (0.05 + rnd() * 0.05), rnd, cor);
      const beiras = largura < 700 ? [[0.0, 0.1], [0.9, 1.0]] : [[0.0, 0.12], [0.88, 1.0]];
      for (const [de, ate] of beiras) {
        const n = largura < 700 ? 2 : 3;
        for (let k = 0; k < n; k++) {
          const x = SOBRA + largura * (de + (ate - de) * (k + rnd() * 0.6) / n);
          const alt = U * (0.36 + rnd() * 0.22);
          if (rnd() < 0.6) betula(g, x, chaoEm(x) + 6, alt, rnd, { cor, estacao, perto: true, luz, sombra: 0.4 });
          else pinheiro(g, x, chaoEm(x) + 6, alt, alt * 0.36, rnd, cor, neve);
        }
      }
    }

    // A luz da lua bate de cima e do lado da lua (direita): pratea as bordas de cima.
    g.globalCompositeOperation = 'source-atop';
    const lado = g.createLinearGradient(L, 0, 0, 0);
    lado.addColorStop(0, `rgba(${luz.join(',')},${(0.05 + 0.04 * i) * forca})`);
    lado.addColorStop(0.6, `rgba(${luz.join(',')},0)`);
    g.fillStyle = lado; g.fillRect(0, 0, L, A);
    const cima = g.createLinearGradient(0, 0, 0, A);
    cima.addColorStop(0, `rgba(${luz.join(',')},${0.06 * forca})`);
    cima.addColorStop(0.5, `rgba(${luz.join(',')},0)`);
    g.fillStyle = cima; g.fillRect(0, 0, L, A);
    // Longe, a névoa apaga o pé das árvores (perspectiva do ar).
    if (c.neblina) {
      const neb = corNevoaAlvo()[0].map(Math.round).join(',');
      const pe = g.createLinearGradient(0, A, 0, A * 0.35);
      pe.addColorStop(0, `rgba(${neb},${c.neblina})`);
      pe.addColorStop(1, `rgba(${neb},0)`);
      g.fillStyle = pe; g.fillRect(0, 0, L, A);
    }
    g.globalCompositeOperation = 'source-over';
  });
}

// ---------- A névoa (WebGL) ----------
// Ruído fractal em duas camadas que se arrastam devagar: mais densa no chão, só fiapos no alto.
// Desenhada em resolução baixa (névoa não precisa de nitidez) e esticada pelo CSS.
const COR_NEVOA = {
  Inverno: [[150, 168, 210], [108, 118, 168]],
  Primavera: [[166, 140, 182], [128, 106, 156]],
  'Verão': [[150, 136, 164], [170, 132, 104]],
  Outono: [[160, 124, 118], [124, 100, 128]],
  sangue: [[160, 48, 56], [104, 28, 44]],
  nada: [[140, 128, 168], [118, 96, 140]],
};
let corPessoa = null;                       // [r,g,b] da foto da ficha aberta
let corNevoaAtual = [140, 128, 168], corNevoa2Atual = [118, 96, 140];
function corNevoaAlvo() {
  const [a, b] = COR_NEVOA[clima?.sangue ? 'sangue' : clima?.estacao] || COR_NEVOA.nada;
  if (!corPessoa) return [a, b];
  const mistura = (c, k) => c.map((v, i) => v * (1 - k) + corPessoa[i] * k);
  return [mistura(a, 0.55), mistura(b, 0.4)];
}

// Aparelho fraco (pouca memória) fica com a névoa em CSS desde o começo.
let nevoaGL = (() => {
  if (navigator.deviceMemory && navigator.deviceMemory < 3) return null;
  let gl;
  try { gl = telaNevoa.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); } catch { gl = null; }
  if (!gl) return null;
  const vs = 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
  const fs = `precision mediump float;
    varying vec2 uv; uniform vec2 res; uniform float t; uniform vec3 c1; uniform vec3 c2; uniform vec2 lua; uniform float luz; uniform vec3 corLuz;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
      for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= .5; } return v; }
    void main(){
      float asp = res.x / res.y;
      vec2 p = vec2(uv.x * asp, uv.y);
      float q = fbm(p * 1.4 + vec2(t * .010, t * .003));
      float r = fbm(p * 2.2 + vec2(q * 1.7 - t * .018, q * .8 + t * .006));
      float chao = smoothstep(.62, .02, uv.y);
      float alto = smoothstep(.45, 1., uv.y) * .32;
      float d = smoothstep(.38, .9, r) * (chao * .85 + alto);
      vec3 c = mix(c2, c1, smoothstep(.25, .85, q)) / 255.;
      float dl = distance(p, vec2(lua.x * asp, lua.y));
      c += corLuz / 255. * luz * .45 * exp(-dl * 2.4);
      d = clamp(d * (.85 + .35 * luz), 0., .78);
      gl_FragColor = vec4(c * d, d);
    }`;
  const compilar = (tipo, fonte) => { const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const v = compilar(gl.VERTEX_SHADER, vs), f = compilar(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = nome => gl.getUniformLocation(prog, nome);
  const U = { res: u('res'), t: u('t'), c1: u('c1'), c2: u('c2'), lua: u('lua'), luz: u('luz'), corLuz: u('corLuz') };
  telaNevoa.addEventListener('webglcontextlost', e => { e.preventDefault(); camada.classList.remove('com-gl'); });
  return {
    medir() {
      const k = largura < 700 ? 0.25 : 0.32;            // resolução da névoa
      telaNevoa.width = Math.max(64, Math.round(largura * k)); telaNevoa.height = Math.max(64, Math.round(altura * k));
      gl.viewport(0, 0, telaNevoa.width, telaNevoa.height);
    },
    desenhar(t) {
      const r = telaLua.getBoundingClientRect();
      gl.uniform2f(U.res, telaNevoa.width, telaNevoa.height);
      gl.uniform1f(U.t, t);
      gl.uniform3fv(U.c1, corNevoaAtual); gl.uniform3fv(U.c2, corNevoa2Atual);
      gl.uniform2f(U.lua, (r.left + r.width / 2) / largura, 1 - (r.top + r.height / 2) / altura);
      gl.uniform1f(U.luz, luzDaLua());
      gl.uniform3fv(U.corLuz, corDaLuz());
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
})();
if (nevoaGL) camada.classList.add('com-gl');
// Vigia: se nos primeiros segundos os quadros saem lentos demais, desliga a névoa da placa de vídeo
// e volta para a névoa em CSS (que é leve).
const vigia = { quadros: 0, tempo: 0 };
function vigiarDesempenho(dt) {
  if (!nevoaGL || vigia.quadros < 0) return;
  if (dt >= 0.1) return;                      // volta de aba escondida, não conta
  vigia.quadros++; vigia.tempo += dt;
  if (vigia.quadros < 90) return;
  if (vigia.tempo / vigia.quadros > 0.055) { nevoaGL = null; camada.classList.remove('com-gl'); }
  vigia.quadros = -1;
}

// A cor da névoa muda devagar (estação, ficha aberta). As faixas baixas em CSS acompanham.
function andarCorNevoa(dt) {
  const [a, b] = corNevoaAlvo();
  const k = Math.min(1, dt * 0.9);
  let mexeu = false;
  for (let i = 0; i < 3; i++) {
    const da = a[i] - corNevoaAtual[i], db = b[i] - corNevoa2Atual[i];
    if (Math.abs(da) > 0.3 || Math.abs(db) > 0.3) mexeu = true;
    corNevoaAtual[i] += da * k; corNevoa2Atual[i] += db * k;
  }
  if (mexeu) camada.style.setProperty('--nevoa-cor', corNevoaAtual.map(Math.round).join(','));
  return mexeu;
}

// ---------- Estrelas cadentes ----------
let cadentes = [], proximaCadente = 0;
function talvezCadente(t) {
  if (!proximaCadente) { proximaCadente = t + sortear(5, 14); return; }
  if (t < proximaCadente) return;
  const especial = clima?.importante;
  proximaCadente = t + (especial ? sortear(5, 14) : sortear(22, 60));
  const ang = Math.PI * (0.78 + Math.random() * 0.14);         // para baixo e para a esquerda
  const vel = sortear(650, 1000);
  cadentes.push({ x: sortear(largura * 0.25, largura * 1.05), y: sortear(altura * 0.02, altura * 0.3),
    vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, vida: sortear(0.6, 1), total: 0 });
}
function desenharCadentes(dt) {
  cadentes = cadentes.filter(c => (c.total += dt) < c.vida);
  for (const c of cadentes) {
    c.x += c.vx * dt; c.y += c.vy * dt;
    const k = c.total / c.vida, alfa = Math.sin(k * Math.PI);
    const rabo = 0.13;
    const g = pincel.createLinearGradient(c.x, c.y, c.x - c.vx * rabo, c.y - c.vy * rabo);
    g.addColorStop(0, `rgba(255,250,235,${0.9 * alfa})`);
    g.addColorStop(1, 'rgba(255,250,235,0)');
    pincel.strokeStyle = g; pincel.lineWidth = 1.6; pincel.lineCap = 'round';
    pincel.beginPath(); pincel.moveTo(c.x, c.y); pincel.lineTo(c.x - c.vx * rabo, c.y - c.vy * rabo); pincel.stroke();
    desenharGrao(c.x, c.y, 1.3, 0.8 * alfa, '255,246,226');
  }
}

// ---------- Profundidade: mouse e rolagem ----------
const alvoPar = { x: 0, y: 0 }, par = { x: 0, y: 0 };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') alvoPar.x = e.clientX / (innerWidth || 1) - 0.5; }, { passive: true });
addEventListener('scroll', () => { alvoPar.y = Math.min(scrollY, 4000); }, { passive: true });
function andarProfundidade(dt) {
  const k = Math.min(1, dt * 4);
  const dx = alvoPar.x - par.x, dy = alvoPar.y - par.y;
  if (Math.abs(dx) < 0.0005 && Math.abs(dy) < 0.3) return;
  par.x += dx * k; par.y += dy * k;
  CAMADAS.forEach((c, i) => {
    florestas[i].style.transform = `translate3d(${(-par.x * c.mouse).toFixed(1)}px, ${Math.min(par.y * c.rola, c.max).toFixed(1)}px, 0)`;
  });
  faixas[0].style.transform = `translate3d(0, ${Math.min(par.y * 0.018, 27).toFixed(1)}px, 0)`;
  faixas[1].style.transform = `translate3d(0, ${Math.min(par.y * 0.038, 55).toFixed(1)}px, 0)`;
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
  desenharEstrelas();
  desenharFloresta();
  nevoaGL?.medir();
  if (parado.matches) nevoaGL?.desenhar(40);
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
  andarCorNevoa(dt);
  nevoaGL?.desenhar(t);
  vigiarDesempenho(dt);
  andarProfundidade(dt);
  talvezCadente(t);
  desenharCadentes(dt);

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
  clima = { estacao: novo.estacao, fase: novo.fase, dia: Number(novo.dia) || 1, importante: !!novo.importante, sangue: !!novo.sangue };
  document.body.classList.toggle('lua-sangue', clima.sangue);
  document.body.dataset.estacao = clima.estacao.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  document.body.dataset.lua = String(clima.fase || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
  medir();
  if (trocouEstacao) repovoar(true);
  if (parado.matches || !rodando) { [corNevoaAtual, corNevoa2Atual] = corNevoaAlvo().map(c => [...c]); andarCorNevoa(1); desenharFloresta(); nevoaGL?.desenhar(40); }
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
addEventListener('cor-fundo', e => {
  const cor = e.detail?.cor;
  const antes = String(corPessoa);
  corPessoa = cor ? String(cor).split(',').map(Number) : null;
  if (String(corPessoa) !== antes) desenharFloresta();       // a neblina do pé das árvores de longe muda de cor
  if (parado.matches || !rodando) { [corNevoaAtual, corNevoa2Atual] = corNevoaAlvo().map(c => [...c]); andarCorNevoa(1); nevoaGL?.desenhar(40); }
});

// Antes do login o calendário não carrega: vale o último clima visto neste navegador.
try { mudarClima(JSON.parse(localStorage.getItem('graywood-clima'))); } catch { /* sem clima guardado */ }
medir();
conferir();
// A foto da lua é buscada depois que o site abriu, para não atrasar a entrada.
const depoisDeAbrir = fn => (document.readyState === 'complete' ? setTimeout(fn, 800) : addEventListener('load', () => setTimeout(fn, 800), { once: true }));
depoisDeAbrir(carregarTexturaLua);
