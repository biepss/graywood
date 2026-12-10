// Temas do fundo: com certas fichas abertas, o céu, a névoa e a floresta ganham uma cena animada própria.
// Qual ficha usa qual tema vem do banco (tabela "temas"); aqui ficam só os desenhos.
//
// Cada tema tem: ceu (5 cores, do alto ao horizonte), nevoa (cor da névoa), cor (a onda de luz da troca),
// camadas (onde desenha) e criar(L, A), que devolve a função que desenha um quadro: (g, t, dt).
//   g.ceu    atrás de toda a floresta        g.meio   entre as árvores do meio e as da frente
//   g.frente na frente de tudo (mas sempre atrás do texto)
//   t = segundos desde que o tema entrou; é por ele que as coisas crescem, acendem e chegam.
// Na troca, o tema velho se apaga enquanto o novo entra (o CSS faz o esmaecer das telas).

const VOLTA = Math.PI * 2;
const entre = (a, b) => a + Math.random() * (b - a);
const escolher = lista => lista[Math.floor(Math.random() * lista.length)];
const limitar = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const suave = x => { x = limitar(x); return x * x * (3 - 2 * x); };
const varios = (n, fazer) => Array.from({ length: Math.max(0, Math.round(n)) }, (_, i) => fazer(i));
function semente(n) {
  return () => {
    n = (n + 0x6D2B79F5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function telinha(L, A) { const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(L)); t.height = Math.max(1, Math.round(A)); return t; }

// Bolinhas de luz e outras figuras: desenhadas uma vez e só copiadas.
const guardadas = new Map();
function figura(nome, L, A, fazer) {
  if (!guardadas.has(nome)) { const t = telinha(L, A); fazer(t.getContext('2d'), L, A); guardadas.set(nome, t); }
  return guardadas.get(nome);
}
const bolha = cor => figura(`luz|${cor}`, 64, 64, g => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, `rgba(${cor},1)`); r.addColorStop(0.2, `rgba(${cor},.5)`);
  r.addColorStop(0.5, `rgba(${cor},.14)`); r.addColorStop(1, `rgba(${cor},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});
function luz(g, x, y, raio, cor, alfa) {
  if (alfa <= 0.004 || raio <= 0) return;
  g.globalAlpha = Math.min(1, alfa);
  g.drawImage(bolha(cor), x - raio, y - raio, raio * 2, raio * 2);
}
// Um clarão grande e macio (nascer do sol, brasa no horizonte).
const clarao = cor => figura(`clarao|${cor}`, 256, 256, g => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, `rgba(${cor},.8)`); r.addColorStop(0.45, `rgba(${cor},.28)`); r.addColorStop(1, `rgba(${cor},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
});
function brilhar(g, x, y, rx, ry, cor, alfa) {
  g.globalAlpha = limitar(alfa);
  g.drawImage(clarao(cor), x - rx, y - ry, rx * 2, ry * 2);
}
// Pontinhos de luz subindo devagar, usados em vários temas.
function poeira(L, A, quantos, cores, sobe = 16) {
  const graos = varios(quantos, () => ({ x: entre(0, L), y: entre(0, A), r: entre(2, 5), v: entre(0.4, 1.3) * sobe, f: entre(0, 6), cor: escolher(cores) }));
  return (g, t, dt, forca = 1) => {
    for (const p of graos) {
      p.y -= p.v * dt;
      if (p.y < -10) { p.y = A + 10; p.x = entre(0, L); }
      if (p.y > A + 12) p.y = -8;
      luz(g, p.x + Math.sin(t * 0.5 + p.f) * 14, p.y, p.r, p.cor, (0.3 + 0.3 * Math.sin(t * 1.4 + p.f)) * forca);
    }
  };
}

// ---------- Árvore de luz: cresce atrás da floresta, galho por galho ----------
function arvore(L, A) {
  const largo = L > A, rnd = semente(5);
  const papel = telinha(L, A), p = papel.getContext('2d');
  p.lineCap = 'round';
  const galhos = [], pontas = [];
  const crescer = (x, y, ang, tam, esp, nivel, inicio) => {
    const x2 = x + Math.cos(ang) * tam, y2 = y + Math.sin(ang) * tam;
    const dobra = (rnd() - 0.5) * tam * 0.4;
    const dura = 0.16 + (tam / A) * 2.6;
    galhos.push({ x, y, cx: (x + x2) / 2 - Math.sin(ang) * dobra, cy: (y + y2) / 2 + Math.cos(ang) * dobra, x2, y2, esp, nivel, inicio, dura });
    if (nivel >= 8 || tam < A * 0.012) { pontas.push({ x: x2, y: y2, f: rnd() * VOLTA, r: 2.5 + rnd() * 4, quando: inicio + dura, cor: rnd() < 0.6 ? '196,176,255' : '240,214,160' }); return; }
    const filhos = nivel > 1 && rnd() < 0.14 ? 3 : 2;
    for (let i = 0; i < filhos; i++) {
      const abre = (i - (filhos - 1) / 2) * (0.62 + rnd() * 0.36) + (rnd() - 0.5) * 0.26;
      // Os galhos de fora pendem um pouco: a copa fica larga, como uma árvore velha.
      const novo = ang + abre;
      crescer(x2, y2, novo + Math.cos(novo) * 0.06, tam * (0.72 + rnd() * 0.12), esp * 0.66, nivel + 1, inicio + dura * 0.85);
    }
  };
  crescer(L * (largo ? 0.7 : 0.6), A * 0.93, -Math.PI / 2, A * 0.23, Math.max(7, A * 0.017), 0, 0.3);
  const sobe = poeira(L, A, largo ? 26 : 14, ['196,176,255', '240,214,160', '150,170,255']);
  let pronta = false;
  const ponto = (b, k) => { const q = 1 - k; return [q * q * b.x + 2 * q * k * b.cx + k * k * b.x2, q * q * b.y + 2 * q * k * b.cy + k * k * b.y2]; };
  return (g, t, dt) => {
    // Enquanto cresce, a árvore é redesenhada inteira; pronta, fica guardada no papel.
    if (!pronta) {
      p.clearRect(0, 0, L, A);
      pronta = true;
      for (const b of galhos) {
        const k = limitar((t - b.inicio) / b.dura);
        if (k < 1) pronta = false;
        if (k <= 0) continue;
        for (const [gordo, alfa] of [[4.5, 0.05], [1, 0.5]]) {
          p.strokeStyle = b.nivel < 4 ? `rgba(160,142,230,${alfa})` : `rgba(206,190,240,${alfa})`;
          p.lineWidth = Math.max(0.7, b.esp * gordo);
          p.beginPath(); p.moveTo(b.x, b.y);
          for (let i = 1; i <= 8; i++) p.lineTo(...ponto(b, k * (i / 8)));
          p.stroke();
        }
      }
    }
    g.ceu.globalAlpha = 0.5 + 0.1 * Math.sin(t * 0.6);
    g.ceu.drawImage(papel, 0, 0, L, A);
    for (const q of pontas) {
      if (t < q.quando) continue;
      luz(g.ceu, q.x + Math.sin(t * 0.5 + q.f) * 2, q.y + Math.cos(t * 0.4 + q.f) * 1.5, q.r, q.cor, suave((t - q.quando) / 0.8) * (0.42 + 0.34 * Math.sin(t * 1.1 + q.f)));
    }
    sobe(g.frente, t, dt, suave((t - 1) / 3));
  };
}

// ---------- Enso: um sol vermelho sobe, o pincel fecha o círculo, e espíritos são puxados para dentro ----------
function enso(L, A) {
  const largo = L > A, R = Math.min(L, A) * (largo ? 0.28 : 0.34);
  const cx = L * (largo ? 0.64 : 0.5), cy = A * (largo ? 0.4 : 0.36);
  const papel = telinha(L, A), p = papel.getContext('2d');
  const cerdas = varios(30, i => ({ r: R + (i / 29 - 0.5) * R * 0.17 + entre(-2, 2), a0: -2.35 + entre(-0.07, 0.07), fim: 5.75 + entre(-0.75, 0.16),
    alfa: entre(0.07, 0.24), esp: entre(0.8, 2.8), torto: entre(-0.4, 0.4), ate: 0 }));
  const espiritos = varios(largo ? 16 : 10, () => ({ a: entre(0, VOLTA), v: entre(0.055, 0.1), u: Math.random(), giro: entre(2.2, 4.2) * (Math.random() < 0.5 ? -1 : 1), r: entre(11, 19), f: entre(0, 6) }));
  const lugar = (e, u) => {
    const ang = e.a + e.giro * u, d = (1 - u) ** 1.25 * Math.max(L, A) * 0.58 + R * 0.12;
    return [cx + Math.cos(ang) * d, cy + Math.sin(ang) * d * 0.8 + Math.sin(u * 22 + e.f) * 5];
  };
  return (g, t, dt) => {
    const nasce = suave(t / 3.2);
    const ys = cy + (1 - nasce) * A * 0.34;
    luz(g.ceu, cx, ys, R * 2.5, '196,52,40', 0.36 * nasce);
    g.ceu.globalAlpha = 0.5 * nasce;
    const disco = g.ceu.createLinearGradient(0, ys - R, 0, ys + R);
    disco.addColorStop(0, 'rgba(176,44,38,.85)'); disco.addColorStop(1, 'rgba(96,20,30,.25)');
    g.ceu.fillStyle = disco;
    g.ceu.beginPath(); g.ceu.arc(cx, ys, R * 0.78, 0, VOLTA); g.ceu.fill();

    // O pincel: cada cerda começa e acaba num ponto um pouco diferente, e a tinta seca no fim do traço.
    const feito = suave((t - 0.7) / 2.3);
    for (const c of cerdas) {
      const alvo = c.fim * feito;
      while (c.ate < alvo) {
        const a1 = c.ate, a2 = Math.min(alvo, c.ate + 0.05), seco = 1 - (a1 / c.fim) ** 3 * 0.75;
        const raio = c.r * (1 + 0.018 * Math.sin(a1 * 1.4 + c.torto));
        p.strokeStyle = `rgba(238,216,172,${(c.alfa * seco).toFixed(3)})`; p.lineWidth = c.esp * seco;
        p.beginPath(); p.arc(cx, cy, raio, c.a0 + a1 - 0.002, c.a0 + a2); p.stroke();
        c.ate = a2;
      }
    }
    g.ceu.globalAlpha = 0.72 + 0.1 * Math.sin(t * 0.7);
    g.ceu.drawImage(papel, 0, 0, L, A);

    // Engrenagens finas girando em volta (a máquina por baixo do espírito).
    g.ceu.globalAlpha = suave((t - 2) / 2);
    g.ceu.strokeStyle = 'rgba(130,225,220,.2)'; g.ceu.lineWidth = 1;
    [[0.6, 0.12, [2, 9]], [1.2, -0.06, [38, 10, 4, 10]], [1.34, 0.04, [1, 13]]].forEach(([k, gira, traco]) => {
      g.ceu.setLineDash(traco); g.ceu.lineDashOffset = t * gira * R;
      g.ceu.beginPath(); g.ceu.arc(cx, cy, R * k, 0, VOLTA); g.ceu.stroke();
    });
    g.ceu.setLineDash([]);

    g.meio.globalCompositeOperation = 'lighter';
    for (const e of espiritos) {
      e.u += e.v * dt;
      if (e.u > 1) { e.u -= 1; e.a = entre(0, VOLTA); }
      const forca = Math.sin(limitar(e.u) * Math.PI) * suave((t - 1) / 2);
      for (let j = 7; j >= 0; j--) {
        const u = e.u - j * 0.0075;
        if (u < 0) continue;
        const [x, y] = lugar(e, u);
        luz(g.meio, x, y, e.r * (1 - j / 9) * 1.5, '120,226,216', forca * (j ? 0.26 * (1 - j / 8) : 0.75));
      }
    }
  };
}

// ---------- Olhos: quietude. Pétalas que vão parando no ar, e alguém olhando do escuro ----------
const petalaRosa = () => figura('petala-rosa', 64, 64, g => {
  g.translate(32, 32);
  const c = g.createRadialGradient(0, 12, 2, 0, -4, 30);
  c.addColorStop(0, 'rgba(90,8,18,.95)'); c.addColorStop(0.6, 'rgba(150,22,34,.95)'); c.addColorStop(1, 'rgba(196,52,58,.9)');
  g.fillStyle = c;
  g.beginPath(); g.moveTo(0, 26);
  g.bezierCurveTo(-20, 20, -30, -4, -20, -18); g.bezierCurveTo(-12, -27, -4, -24, 0, -17);
  g.bezierCurveTo(5, -25, 14, -26, 21, -17); g.bezierCurveTo(30, -3, 20, 20, 0, 26); g.fill();
  g.strokeStyle = 'rgba(40,0,8,.3)'; g.lineWidth = 1.2;
  for (const dx of [-9, 0, 9]) { g.beginPath(); g.moveTo(0, 24); g.quadraticCurveTo(dx * 0.7, 4, dx, -14); g.stroke(); }
});
function olhos(L, A) {
  const largo = L > A;
  const petalas = varios(largo ? 22 : 13, () => ({ x: entre(0, L), y: entre(-20, A), r: entre(6, 15), v: entre(16, 36), f: entre(0, 6), gira: entre(-0.8, 0.8), a: entre(0, 6), vira: entre(0.7, 1.7) }));
  const pares = varios(largo ? 4 : 3, i => ({ atraso: 1.4 + i * 3.1, ciclo: 10.5 + i * 2.3, tam: (largo ? 30 : 24) * [1.25, 0.75, 0.9, 0.6][i], n: -1, x: 0, y: 0 }));
  const olho = (g, x, y, w, abre, olhar, lado) => {
    g.save(); g.translate(x, y); g.scale(lado, 1); g.rotate(-0.14);
    const h = w * 0.36 * abre;
    g.beginPath(); g.moveTo(-w / 2, h * 0.3); g.quadraticCurveTo(-w * 0.05, -h * 1.7, w / 2, -w * 0.07); g.quadraticCurveTo(w * 0.08, h * 1.5, -w / 2, h * 0.3); g.clip();
    const iris = g.createRadialGradient(0, 0, 1, 0, 0, w * 0.55);
    iris.addColorStop(0, '#ffe08a'); iris.addColorStop(0.45, '#e09a2e'); iris.addColorStop(1, '#5a2a08');
    g.fillStyle = iris; g.fillRect(-w, -w, w * 2, w * 2);
    g.fillStyle = '#0a0504';
    g.beginPath(); g.ellipse(olhar * lado * w * 0.13, 0, w * 0.055, w * 0.3, 0, 0, VOLTA); g.fill();
    g.restore();
  };
  return (g, t, dt) => {
    brilhar(g.ceu, L * 0.6, A * 0.82, L * 0.7, A * 0.42, '196,92,40', 0.3 * suave(t / 3) * (0.9 + 0.1 * Math.sin(t * 0.5)));
    // O tempo vai ficando devagar.
    const calma = 1 - 0.86 * suave(t / 10);
    g.frente.globalAlpha = 1;
    for (const p of petalas) {
      p.y += p.v * calma * dt; p.x += Math.sin(t * 0.4 + p.f) * 10 * calma * dt; p.a += p.gira * calma * dt; p.f += p.vira * calma * dt;
      if (p.y > A + 20) { p.y = -20; p.x = entre(0, L); }
      g.frente.save(); g.frente.translate(p.x, p.y); g.frente.rotate(p.a); g.frente.scale(Math.max(0.15, Math.abs(Math.cos(p.f))), 1);
      g.frente.globalAlpha = 0.82 * suave(t / 2);
      g.frente.drawImage(petalaRosa(), -p.r, -p.r, p.r * 2, p.r * 2); g.frente.restore();
    }
    for (const q of pares) {
      const agora = t - q.atraso;
      if (agora < 0) continue;
      const n = Math.floor(agora / q.ciclo), c = agora - n * q.ciclo;
      if (n !== q.n) { q.n = n; q.x = L * entre(largo ? 0.28 : 0.15, 0.9); q.y = A * entre(0.8, 0.93); }
      const pisca = 1 - Math.exp(-(((c - 2.9) / 0.1) ** 2)) - Math.exp(-(((c - 3.3) / 0.1) ** 2));
      const abre = suave(c / 0.9) * (1 - suave((c - 6.2) / 0.5)) * limitar(pisca);
      if (abre < 0.03) continue;
      const olhar = suave((c - 1.2) / 0.5) * 2 - 1 + (c > 4.4 ? -2 * suave((c - 4.4) / 0.4) : 0);
      const d = q.tam * 0.95;
      luz(g.frente, q.x, q.y, q.tam * 3, '230,150,50', 0.3 * abre);
      g.frente.globalAlpha = 0.95;
      olho(g.frente, q.x - d, q.y, q.tam, abre, olhar * 0.8, -1); olho(g.frente, q.x + d, q.y, q.tam, abre, olhar * 0.8, 1);
    }
  };
}

// ---------- Velas flutuando, acesas uma a uma ----------
const corpoVela = () => figura('vela', 40, 120, g => {
  const c = g.createLinearGradient(0, 8, 0, 118);
  c.addColorStop(0, '#f6dfb4'); c.addColorStop(0.16, '#d9ae83'); c.addColorStop(0.5, '#6d2a30'); c.addColorStop(1, 'rgba(48,10,20,.5)');
  g.fillStyle = c;
  g.beginPath(); g.moveTo(10, 14); g.quadraticCurveTo(20, 8, 30, 14); g.lineTo(29, 112); g.quadraticCurveTo(20, 118, 11, 112); g.closePath(); g.fill();
  // Cera escorrida e a luz de um lado só.
  g.fillStyle = 'rgba(246,223,180,.75)';
  for (const [x, h] of [[11, 22], [16, 34], [27, 28]]) { g.beginPath(); g.roundRect(x - 2, 12, 4, h, 2); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(24, 16, 6, 96);
  g.strokeStyle = '#2a1408'; g.lineWidth = 2; g.beginPath(); g.moveTo(20, 12); g.lineTo(20, 4); g.stroke();
});
function velas(L, A) {
  const largo = L > A;
  // Perto (grandes, nas bordas e embaixo) e longe (pequenas, entre as árvores).
  const perto = (largo ? [[0.27, 0.9], [0.4, 0.96], [0.56, 0.9], [0.7, 0.97], [0.82, 0.86], [0.965, 0.55], [0.93, 0.8], [0.985, 0.24], [0.6, 0.13], [0.46, 0.66]]
    : [[0.1, 0.9], [0.32, 0.96], [0.74, 0.93], [0.93, 0.72], [0.94, 0.4], [0.06, 0.56], [0.62, 0.24]])
    .map(([x, y], i) => ({ x: x * L, y: y * A, s: entre(0.8, 1.15) * (largo ? 1 : 0.8), f: entre(0, 6), acende: 0.4 + i * 0.28, g: 'frente', k: 1 }));
  const longe = varios(largo ? 18 : 10, i => ({ x: entre(largo ? 0.2 : 0, 1) * L, y: entre(0.16, 0.74) * A, s: entre(0.26, 0.5), f: entre(0, 6), acende: 1.4 + i * 0.22, g: 'meio', k: 0.7 }));
  const todas = [...longe, ...perto];
  const brasas = poeira(L, A, largo ? 20 : 10, ['255,170,80', '255,120,70'], 22);
  return (g, t, dt) => {
    for (const v of todas) {
      const c = g[v.g], chega = suave((t - v.acende + 0.4) / 1.2), fogo = suave((t - v.acende) / 0.7);
      if (chega <= 0) continue;
      const x = v.x + Math.sin(t * 0.35 + v.f) * 7 * v.s, y = v.y + Math.sin(t * 0.55 + v.f * 2) * 9 * v.s + (1 - chega) * 30;
      const treme = 0.86 + 0.09 * Math.sin(t * 8.3 + v.f) * Math.sin(t * 5.1 + v.f * 2) + 0.05 * Math.sin(t * 17 + v.f);
      luz(c, x, y - 12 * v.s, 125 * v.s, '255,150,70', 0.3 * fogo * treme * v.k);
      c.globalAlpha = 0.8 * chega * v.k;
      c.drawImage(corpoVela(), x - 11 * v.s, y - 4 * v.s, 22 * v.s, 66 * v.s);
      if (fogo <= 0) continue;
      const alto = 21 * v.s * fogo * treme, torce = Math.sin(t * 3.1 + v.f) * 2.4 * v.s;
      c.globalAlpha = 0.95 * v.k;
      const cor = c.createLinearGradient(0, y, 0, y - alto);
      cor.addColorStop(0, 'rgba(120,120,255,.55)'); cor.addColorStop(0.22, '#ffcf78'); cor.addColorStop(0.6, '#ffe9b0'); cor.addColorStop(1, 'rgba(255,130,50,.5)');
      c.fillStyle = cor;
      c.beginPath(); c.moveTo(x, y);
      c.bezierCurveTo(x - 6.5 * v.s, y - alto * 0.25, x - 3 * v.s, y - alto * 0.6, x + torce, y - alto);
      c.bezierCurveTo(x + 3 * v.s, y - alto * 0.6, x + 6.5 * v.s, y - alto * 0.25, x, y); c.fill();
      luz(c, x, y - alto * 0.4, 16 * v.s, '255,226,160', 0.6 * fogo * treme * v.k);
    }
    brasas(g.frente, t, dt, suave(t / 3) * 0.9);
  };
}

// ---------- Chuva de cidade grande: holofotes procurando no céu ----------
function chuva(L, A) {
  const gotas = varios(Math.min(230, (L * A) / 5400), () => { const z = Math.random(); return { x: entre(-80, L), y: entre(-A, A), z, v: 620 + z * 780, c: 14 + z * 30, a: 0.12 + z * 0.34 }; });
  let respingos = [];
  const faixo = (g, x, ang, cor, forca) => {
    g.save(); g.translate(x, A * 1.02); g.rotate(ang);
    const D = Math.hypot(L, A);
    const c = g.createLinearGradient(0, 0, D * 0.85, 0);
    c.addColorStop(0, `rgba(${cor},.5)`); c.addColorStop(0.5, `rgba(${cor},.2)`); c.addColorStop(1, `rgba(${cor},0)`);
    g.fillStyle = c;
    for (const w of [0.04, 0.065, 0.09, 0.12]) { g.globalAlpha = 0.2 * forca; g.beginPath(); g.moveTo(0, -4); g.lineTo(D, -D * w); g.lineTo(D, D * w); g.lineTo(0, 4); g.fill(); }
    g.restore();
  };
  return (g, t, dt) => {
    const k = suave(t / 2);
    const acende = t < 0.5 ? 0 : t < 1.1 ? (Math.sin(t * 40) > 0 ? 0.35 : 0.1) : suave((t - 1.1) / 0.8);   // o holofote custa a pegar
    faixo(g.ceu, L * 0.34, -1.35 + 0.4 * Math.sin(t * 0.23), '255,222,150', acende);
    faixo(g.ceu, L * 0.96, -1.9 + 0.32 * Math.sin(t * 0.17 + 2), '150,180,230', acende * 0.75);
    g.frente.strokeStyle = 'rgb(190,205,230)'; g.frente.lineWidth = 1;
    for (const p of gotas) {
      p.y += p.v * dt; p.x += p.v * 0.16 * dt;
      if (p.y > A) {
        if (p.z > 0.55 && respingos.length < 40) respingos.push({ x: p.x, y: A - entre(2, A * 0.07), vida: 0.35 });
        p.y = entre(-120, -10); p.x = entre(-A * 0.2, L);
      }
      g.frente.globalAlpha = p.a * k;
      g.frente.beginPath(); g.frente.moveTo(p.x, p.y); g.frente.lineTo(p.x - p.c * 0.16, p.y - p.c); g.frente.stroke();
    }
    respingos = respingos.filter(s => (s.vida -= dt) > 0);
    for (const s of respingos) {
      const q = 1 - s.vida / 0.35;
      g.frente.globalAlpha = 0.28 * (1 - q) * k;
      g.frente.beginPath(); g.frente.ellipse(s.x, s.y, 2 + q * 8, 0.8 + q * 2.2, 0, 0, VOLTA); g.frente.stroke();
    }
  };
}

// ---------- Véus de seda ondulando pelo céu ----------
function seda(L, A) {
  const largo = L > A, passo = Math.max(14, L / 64), fios = largo ? 24 : 15;
  const aperta = Math.max(1, 950 / L);       // em tela estreita as ondas encurtam, senão o véu vira uma reta
  const veus = [
    { y: 0.2, cor: ['232,120,190', '140,90,230'], v: 0.2, tela: 'ceu' },
    { y: 0.42, cor: ['150,100,240', '240,140,190'], v: -0.17, tela: 'ceu' },
    { y: 0.64, cor: ['245,150,180', '120,80,210'], v: 0.14, tela: 'meio' },
  ];
  const perolas = poeira(L, A, largo ? 30 : 16, ['255,170,215', '200,160,255', '255,225,235'], 12);
  return (g, t, dt) => {
    const abre = suave(t / 3.2) * (L + passo * 2);
    veus.forEach((f, n) => {
      const c = g[f.tela];
      c.globalCompositeOperation = 'lighter';
      const tom = c.createLinearGradient(0, 0, L, 0);
      tom.addColorStop(0, `rgba(${f.cor[0]},.05)`); tom.addColorStop(0.3, `rgba(${f.cor[0]},1)`); tom.addColorStop(0.75, `rgba(${f.cor[1]},1)`); tom.addColorStop(1, `rgba(${f.cor[1]},.1)`);
      c.strokeStyle = tom; c.fillStyle = tom; c.lineWidth = 1.1;
      // O pano é um feixe de fios; a largura respira, como tecido virando de lado no vento.
      const altura = (px, e, x = px * aperta) => A * f.y + Math.sin(x * 0.0023 + t * f.v * 1.4 + n * 2) * A * 0.085 + Math.sin(x * 0.0057 - t * f.v * 2 + n) * A * 0.03
        + e * A * 0.2 * (0.52 + 0.46 * Math.sin(x * 0.003 + t * f.v * 1.8 + n * 1.7)) + Math.sin(e * 5 + x * 0.004 + t * f.v) * A * 0.012;
      for (const [de, ate, alfa] of [[-0.5, 0.5, 0.05], [-0.5, -0.1, 0.06], [0.15, 0.4, 0.05]]) {
        c.globalAlpha = alfa;
        c.beginPath();
        for (let x = -passo; x <= abre; x += passo) c.lineTo(x, altura(x, de));
        for (let x = abre; x >= -passo; x -= passo) c.lineTo(x, altura(x, ate));
        c.fill();
      }
      for (let i = 0; i < fios; i++) {
        const e = i / (fios - 1) - 0.5;
        c.globalAlpha = 0.07 + 0.13 * Math.abs(Math.sin(i * 0.9 + t * 0.3));
        c.beginPath();
        for (let x = -passo; x <= abre; x += passo) c.lineTo(x, altura(x, e));
        c.stroke();
      }
    });
    perolas(g.frente, t, dt, suave((t - 1) / 2));
  };
}

// ---------- Videiras ao amanhecer: crescem pelos lados e pelo chão ----------
const folhaVideira = n => figura(`videira|${n}`, 64, 64, g => {
  g.translate(32, 34);
  const [a, b] = [['#5d7537', '#26391d'], ['#75803a', '#3a4420'], ['#94682f', '#4d2f19'], ['#4a6838', '#1c301d']][n];
  const c = g.createRadialGradient(0, 4, 2, 0, 0, 30);
  c.addColorStop(0, a); c.addColorStop(1, b);
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i <= 120; i++) {
    const ang = Math.PI / 2 + (i / 120) * VOLTA;
    // Cinco pontas rasas e a borda serrilhada; o cabinho entra por um recorte embaixo.
    const doCabo = Math.abs(((ang - Math.PI / 2 + Math.PI * 3) % VOLTA) - Math.PI);
    const r = (22 + 3.4 * Math.cos(5 * (ang - Math.PI / 2) + Math.PI) + 1.5 * Math.cos(30 * ang)) * (1 - 0.55 * Math.exp(-((doCabo / 0.3) ** 2)));
    const x = Math.cos(ang) * r, y = Math.sin(ang) * r * 1.05;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.fill();
  g.strokeStyle = 'rgba(235,225,150,.3)'; g.lineWidth = 1;
  for (let i = 0; i < 5; i++) { const ang = Math.PI / 2 + (i + 0.5) / 5 * VOLTA; g.beginPath(); g.moveTo(0, 8); g.lineTo(Math.cos(ang) * 20, Math.sin(ang) * 20); g.stroke(); }
});
const cacho = () => figura('cacho', 48, 64, g => {
  const uvas = [[12, 14], [24, 12], [36, 14], [17, 24], [30, 24], [12, 22], [36, 24], [20, 34], [29, 35], [24, 45], [24, 25]];
  for (const [x, y] of uvas) {
    const c = g.createRadialGradient(x - 2, y - 2.5, 0.5, x, y, 7.5);
    c.addColorStop(0, '#c07a9c'); c.addColorStop(0.4, '#6d2648'); c.addColorStop(1, '#2c0e22');
    g.fillStyle = c; g.beginPath(); g.arc(x, y, 7, 0, VOLTA); g.fill();
  }
});
function vinhas(L, A) {
  const largo = L > A, rnd = semente(19), k = largo ? 1 : 0.68;
  const ramo = (onde, inicio, dura, n) => {
    const pts = varios(90, i => onde(i / 89));
    const folhas = varios(n, i => {
      const u = 0.04 + (i / n) * 0.96, at = pts[Math.min(89, Math.round(u * 89))], prox = pts[Math.min(89, Math.round(u * 89) + 1)];
      const lado = i % 2 ? 1 : -1, ang = Math.atan2(prox[1] - at[1], prox[0] - at[0]);
      return { x: at[0] - Math.sin(ang) * lado * 9 * k, y: at[1] + Math.cos(ang) * lado * 9 * k, a: ang + lado * 1.25 + (rnd() - 0.5) * 0.7 + Math.PI / 2, s: (17 + rnd() * 19) * k, u, f: rnd() * 6, cor: Math.floor(rnd() * 4), uva: rnd() < 0.3 };
    });
    return { pts, folhas, inicio, dura };
  };
  const ramos = [
    ramo(u => [L - 20 * k - Math.sin(u * 8 + 1) * 24 * k - u * 10, A * (1.02 - u * 0.94)], 0.3, 4.2, largo ? 34 : 24),
    ramo(u => [L * (largo ? 0.235 : 0.03) + Math.sin(u * 7) * 18 * k, A * (1.02 - u * 0.62)], 0.8, 3.4, largo ? 18 : 18),
    ramo(u => [L * (1 - u * 0.78), A - 26 * k - Math.sin(u * 15) * 11 * k - Math.abs(Math.sin(u * 5)) * 14 * k], 0.5, 4.6, largo ? 46 : 18),
    ramo(u => [L - u * L * 0.3, 3 + Math.sin(u * 3.14) * 34 * k + Math.sin(u * 14) * 5], 2.6, 2.6, largo ? 18 : 9),
  ];
  const polen = poeira(L, A, largo ? 34 : 18, ['255,214,130', '255,236,180', '240,180,100'], 9);
  return (g, t, dt) => {
    const sol = suave(t / 4), sx = L * 0.42, sy = A * 0.78;
    brilhar(g.ceu, sx, sy, L * 0.62, A * 0.6, '255,176,96', 0.42 * sol);
    // Raios de sol abrindo devagar.
    g.ceu.fillStyle = 'rgb(255,206,130)';
    for (let i = 0; i < 8; i++) {
      const a = -2.75 + i * 0.33 + Math.sin(t * 0.09 + i) * 0.08, w = 0.045 + 0.02 * Math.sin(t * 0.3 + i * 2), D = Math.max(L, A) * 0.95;
      const c = g.ceu.createRadialGradient(sx, sy, 0, sx, sy, D);
      c.addColorStop(0, 'rgba(255,206,130,1)'); c.addColorStop(1, 'rgba(255,206,130,0)');
      g.ceu.fillStyle = c; g.ceu.globalAlpha = 0.1 * sol;
      g.ceu.beginPath(); g.ceu.moveTo(sx, sy); g.ceu.lineTo(sx + Math.cos(a - w) * D, sy + Math.sin(a - w) * D); g.ceu.lineTo(sx + Math.cos(a + w) * D, sy + Math.sin(a + w) * D); g.ceu.fill();
    }
    const c = g.frente;
    const brisa = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 0.31) * 0.5;
    for (const r of ramos) {
      const u = suave((t - r.inicio) / r.dura);
      if (u <= 0) continue;
      const ate = Math.max(2, Math.ceil(u * 90));
      c.globalAlpha = 0.95; c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = '#3a2616'; c.lineWidth = 4.5 * k;
      c.beginPath(); r.pts.slice(0, ate).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
      c.strokeStyle = 'rgba(190,130,70,.45)'; c.lineWidth = 1.2 * k; c.stroke();
      for (const f of r.folhas) {
        const s = suave((u - f.u) * r.dura / 0.9 + (u >= 1 ? 1 : 0));
        if (s <= 0) continue;
        c.save(); c.translate(f.x, f.y);
        if (f.uva) { c.save(); c.rotate(brisa * 0.05 + Math.sin(t * 0.9 + f.f) * 0.04); c.globalAlpha = 0.95; c.drawImage(cacho(), -f.s * 0.5 * s, 0, f.s * s, f.s * 1.33 * s); c.restore(); }
        c.rotate(f.a + (brisa + Math.sin(t * 1.3 + f.f)) * 0.07); c.scale(s, s); c.globalAlpha = 0.92;
        c.drawImage(folhaVideira(f.cor), -f.s, -f.s * 1.75, f.s * 2, f.s * 2); c.restore();
      }
    }
    polen(g.frente, t, dt, sol);
  };
}

// ---------- Revoada: corvos levantam das árvores, e fogos de raposa correm pelo chão ----------
function ave(g, x, y, s, bate, d) {
  g.beginPath();
  g.moveTo(x + d * s * 0.62, y + s * 0.02);
  g.quadraticCurveTo(x + d * s * 0.3, y - s * 0.2, x - d * s * 0.1, y - s * 0.09);
  g.lineTo(x - d * s * 0.72, y - s * 0.02); g.lineTo(x - d * s * 0.66, y + s * 0.1);
  g.quadraticCurveTo(x, y + s * 0.2, x + d * s * 0.62, y + s * 0.02); g.fill();
  const asa = (px, alt) => {
    g.beginPath(); g.moveTo(x + d * s * 0.22, y - s * 0.06);
    g.quadraticCurveTo(x + d * s * 0.26, y - s * 0.62 * alt, x + px, y - s * 1.05 * alt - s * 0.1);
    g.quadraticCurveTo(x - d * s * 0.28, y - s * 0.5 * alt, x - d * s * 0.26, y); g.fill();
  };
  asa(-d * s * 0.3, bate); asa(d * s * 0.02, bate * 0.82);
}
function corvos(L, A) {
  const largo = L > A, tam = largo ? 1 : 0.75;
  let bando = [], proximo = 4.5;
  const revoada = n => varios(n, () => {
    const d = Math.random() < 0.7 ? 1 : -1;
    return { x: entre(0.15, 0.75) * L, y: entre(0.74, 0.98) * A, vx: d * entre(110, 230), vy: -entre(120, 260), s: entre(13, 34) * tam, f: entre(0, 6), w: entre(8, 12), d, espera: entre(0, 0.9), perto: Math.random() < 0.5 };
  });
  const passagem = n => {
    const d = Math.random() < 0.5 ? 1 : -1, y0 = entre(0.1, 0.5) * A;
    return varios(n, i => ({ x: d > 0 ? -30 - i * 26 : L + 30 + i * 26, y: y0 + entre(-46, 46), vx: d * entre(95, 135), vy: entre(-10, 4), s: entre(14, 32) * tam, f: entre(0, 6), w: entre(6, 8.5), d, espera: 0, perto: i % 3 === 0 }));
  };
  bando = revoada(largo ? 26 : 15);
  const fogos = varios(largo ? 7 : 4, i => ({ x: entre(0.1, 0.95) * L, y: entre(0.84, 0.95) * A, de: null, para: null, k: 1, espera: entre(0, 3), azul: i % 3 === 2, f: entre(0, 6), rastro: [] }));
  return (g, t, dt) => {
    proximo -= dt;
    if (proximo <= 0) { bando.push(...passagem(Math.round(entre(4, largo ? 11 : 6)))); proximo = entre(5, 9); }
    bando = bando.filter(b => b.x > -260 && b.x < L + 260 && b.y > -60);
    for (const b of bando) {
      if ((b.espera -= dt) > 0) continue;
      b.vy += (-18 - b.vy) * dt * 0.35;
      b.x += b.vx * dt; b.y += (b.vy + Math.sin(t * 1.3 + b.f) * 14) * dt;
      const plana = Math.sin(t * 0.8 + b.f) > 0.75 ? 0.15 : 1;
      const c = b.perto ? g.frente : g.ceu;
      c.globalAlpha = b.perto ? 0.92 : 0.8; c.fillStyle = b.perto ? '#040407' : '#0a0c13';
      ave(c, b.x, b.y, b.s, 0.25 + Math.sin(t * b.w + b.f) * 0.75 * plana, b.d);
    }
    const c = g.frente;
    c.globalCompositeOperation = 'lighter';
    for (const r of fogos) {
      // Saltam de um lugar a outro em arco, como se a raposa pulasse.
      if (r.k >= 1) {
        r.espera -= dt;
        if (r.espera <= 0) { r.de = [r.x, r.y]; r.para = [Math.min(L - 10, Math.max(10, r.x + entre(-1, 1) * L * 0.22)), entre(0.84, 0.96) * A]; r.k = 0; r.espera = entre(0.6, 3.2); }
      } else {
        r.k = Math.min(1, r.k + dt / 0.75);
        const e = suave(r.k);
        r.x = r.de[0] + (r.para[0] - r.de[0]) * e; r.y = r.de[1] + (r.para[1] - r.de[1]) * e - Math.sin(e * Math.PI) * A * 0.07;
      }
      r.rastro.unshift([r.x, r.y]); r.rastro.length = Math.min(r.rastro.length, 12);
      const k = suave((t - 1) / 2) * (0.8 + 0.2 * Math.sin(t * 7 + r.f)), cor = r.azul ? '120,170,255' : '255,130,50', miolo = r.azul ? '215,232,255' : '255,220,150';
      r.rastro.forEach(([x, y], j) => luz(c, x, y - j * 1.2, 15 - j, cor, 0.22 * k * (1 - j / 12)));
      luz(c, r.x, r.y, 46, cor, 0.3 * k);
      for (let j = 0; j < 4; j++) luz(c, r.x + Math.sin(t * 6 + j + r.f) * 2, r.y - j * 6, 13 - j * 2.4, j < 2 ? miolo : cor, 0.6 * k);
    }
  };
}

// ---------- Mariposas e sombras roxas que se levantam ----------
const asaMariposa = () => figura('mariposa', 96, 96, g => {
  const forma = (pts) => { g.beginPath(); g.moveTo(0, 46); for (const q of pts) g.bezierCurveTo(...q); g.closePath(); };
  const tom = g.createRadialGradient(6, 46, 4, 40, 40, 70);
  tom.addColorStop(0, '#7a52c4'); tom.addColorStop(0.5, '#33205e'); tom.addColorStop(1, '#120a22');
  const cima = [[18, 16, 60, -2, 90, 6], [92, 26, 70, 46, 34, 54], [20, 56, 8, 52, 0, 46]];
  const baixo = [[16, 50, 50, 50, 62, 62], [66, 78, 44, 94, 30, 86], [14, 78, 4, 60, 0, 46]];
  for (const pts of [baixo, cima]) {
    forma(pts); g.fillStyle = tom; g.fill();
    g.strokeStyle = 'rgba(232,192,110,.95)'; g.lineWidth = 2; g.stroke();
  }
  // Bordado dourado.
  g.strokeStyle = 'rgba(232,192,110,.65)'; g.lineWidth = 1;
  for (const [x, y] of [[78, 14], [72, 28], [56, 40], [50, 70], [34, 78]]) { g.beginPath(); g.moveTo(2, 46); g.quadraticCurveTo(x * 0.5, 46 + (y - 46) * 0.2, x, y); g.stroke(); }
  g.fillStyle = 'rgba(240,206,130,.9)'; g.beginPath(); g.arc(62, 22, 6, 0, VOLTA); g.fill();
  g.fillStyle = '#150a26'; g.beginPath(); g.arc(62, 22, 3, 0, VOLTA); g.fill();
});
function mariposas(L, A) {
  const largo = L > A;
  const bichos = varios(largo ? 8 : 5, i => ({ x: entre(largo ? 0.3 : 0.1, 0.92) * L, y: entre(0.16, 0.8) * A, ax: entre(50, 170) * (largo ? 1 : 0.6), ay: entre(40, 110), f: entre(0, 6), v: entre(0.22, 0.42), s: entre(12, 27) * (largo ? 1 : 0.85), bate: entre(6, 9), chega: 0.5 + i * 0.5, ang: 0, px: 0, py: 0 }));
  const sombras = varios(largo ? 44 : 24, () => ({ x: entre(0, L), y: entre(A * 0.82, A + 60), v: entre(22, 70), r: entre(34, 88), vida: Math.random(), f: entre(0, 6) }));
  const vigias = varios(largo ? 9 : 5, i => ({ x: (largo ? 0.26 + 0.72 * ((i + 0.5) / 9) : (i + 0.5) / 5) * L + entre(-24, 24), y: entre(0.84, 0.95) * A, s: entre(0.7, 1.25), acende: 1.6 + i * 0.35, f: entre(0, 6), ciclo: entre(5, 9) }));
  let po = [];
  return (g, t, dt) => {
    const k = suave(t / 2.5);
    for (const s of sombras) {
      s.y -= s.v * dt; s.vida += dt / 3.4;
      if (s.vida > 1) { s.vida = 0; s.x = entre(0, L); s.y = A + entre(0, 50); }
      const x = s.x + Math.sin(t * 0.8 + s.f + s.vida * 3) * 18, a = Math.sin(limitar(s.vida) * Math.PI) * k;
      luz(s.r > 60 ? g.meio : g.frente, x, s.y, s.r * (1.15 - s.vida * 0.5), '104,52,210', 0.3 * a);
    }
    const c = g.frente;
    for (const q of vigias) {
      const n = t - q.acende;
      if (n < 0) continue;
      const pisca = 1 - Math.exp(-((((n + q.f) % q.ciclo - 2) / 0.12) ** 2));
      const a = suave(n / 0.6) * limitar(pisca) * (0.82 + 0.18 * Math.sin(t * 3 + q.f));
      luz(c, q.x, q.y, 34 * q.s, '150,80,255', 0.42 * a);
      c.globalAlpha = 0.95 * a; c.fillStyle = '#e6d2ff';
      for (const d of [-1, 1]) { c.beginPath(); c.ellipse(q.x + d * 6.5 * q.s, q.y, 4.2 * q.s, 1.5 * q.s, d * -0.38, 0, VOLTA); c.fill(); }
    }
    for (const b of bichos) {
      const n = t - b.chega;
      if (n < 0) continue;
      const x = b.x + Math.sin(n * b.v + b.f) * b.ax + Math.sin(n * b.v * 2.7 + b.f * 2) * b.ax * 0.28;
      const y = b.y + Math.cos(n * b.v * 1.3 + b.f) * b.ay + Math.sin(n * 2.1 + b.f) * 8;
      const alvo = Math.atan2(y - b.py, x - b.px) + Math.PI / 2;
      let dif = ((alvo - b.ang + Math.PI * 3) % VOLTA) - Math.PI;
      if (b.px) b.ang += dif * Math.min(1, dt * 2.2);
      b.px = x; b.py = y;
      const abre = 0.22 + 0.78 * Math.abs(Math.sin(n * b.bate + b.f));
      luz(c, x, y, b.s * 2.3, '150,90,255', 0.3);
      c.save(); c.translate(x, y); c.rotate(b.ang); c.globalAlpha = 0.95 * suave(n / 1.2);
      for (const d of [-1, 1]) { c.save(); c.scale(d * abre, 1); c.drawImage(asaMariposa(), 0, -b.s * 0.95, b.s * 2, b.s * 2); c.restore(); }
      c.fillStyle = '#e0bd78'; c.beginPath(); c.ellipse(0, b.s * 0.12, b.s * 0.1, b.s * 0.46, 0, 0, VOLTA); c.fill();
      c.restore();
      if (Math.random() < dt * 5 && po.length < 70) po.push({ x: x + entre(-6, 6), y, vida: 1, v: entre(6, 18), r: entre(2, 4) });
    }
    po = po.filter(d => (d.vida -= dt / 2.2) > 0);
    for (const d of po) { d.y += d.v * dt; luz(c, d.x, d.y, d.r, '240,206,130', d.vida * 0.7); }
  };
}

// ---------- Campo aberto ao luar: capim, sementes de dente-de-leão e coelhos ----------
const dente = () => figura('dente', 48, 64, g => {
  g.translate(24, 24); g.strokeStyle = 'rgba(240,245,235,.75)'; g.lineWidth = 1;
  for (let i = 0; i < 15; i++) { const a = -Math.PI * 0.98 + (i / 14) * Math.PI * 0.96; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 20, Math.sin(a) * 18); g.stroke(); }
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 27); g.stroke();
  g.fillStyle = 'rgba(190,170,120,.9)'; g.beginPath(); g.ellipse(0, 30, 1.8, 5, 0, 0, VOLTA); g.fill();
});
function coelho(g, x, y, s, fase, d) {
  const pulo = Math.sin(limitar(fase) * Math.PI), o = (a, b, c, e, r = 0) => { g.beginPath(); g.ellipse(a * s, b * s, c * s, e * s, r, 0, VOLTA); g.fill(); };
  g.save(); g.translate(x, y - s * 0.42 - pulo * s * 1.05); g.scale(d, 1);
  if (pulo > 0.03) g.rotate((fase - 0.5) * 0.7);
  o(0, 0, 0.64 + 0.14 * pulo, 0.4); o(-0.36, 0.04, 0.38, 0.38); o(0.64, -0.3, 0.28, 0.24); o(0.86, -0.25, 0.12, 0.12);
  o(-0.76, -0.06, 0.15, 0.15);
  o(0.36, -0.74 + 0.1 * pulo, 0.1, 0.36, -0.22 - pulo * 0.75); o(0.52, -0.78 + 0.1 * pulo, 0.1, 0.37, 0.06 - pulo * 0.7);
  o(0.42 + 0.14 * pulo, 0.34, 0.12, 0.2, 0.4 - pulo * 1.1); o(-0.42 - 0.2 * pulo, 0.38, 0.34, 0.1, pulo * 0.6);
  g.restore();
}
function vale(L, A) {
  const largo = L > A, passo = largo ? 7 : 5, k = largo ? 1 : 0.8;
  const capim = varios(L / passo, i => ({ x: i * passo + entre(-4, 4), h: entre(20, 74) * k, f: entre(0, 6), w: entre(2, 4), tom: escolher(['#10271d', '#183a28', '#1f4a32', '#0e2219']), flor: Math.random() < 0.035 }));
  const sementes = varios(largo ? 24 : 13, () => ({ x: entre(0, L), y: entre(0, A), s: entre(0.32, 0.85), f: entre(0, 6), vx: entre(10, 28), vy: entre(-7, 5) }));
  const vagalumes = poeira(L, A, largo ? 16 : 9, ['190,240,140', '230,250,170'], 7);
  const coelhos = varios(largo ? 2 : 1, i => ({ x: -40 - i * 160, d: 1, s: (largo ? 21 : 16) * (i ? 0.8 : 1), fase: 1, pausa: 1.5 + i * 2.5, saltos: 0 }));
  return (g, t, dt) => {
    const vento = Math.sin(t * 0.6) * 0.6 + Math.sin(t * 0.23 + 1) * 0.7;
    const c = g.frente;
    for (const b of coelhos) {
      if (b.fase < 1) { b.fase += dt / 0.44; b.x += b.d * b.s * 2.5 * (dt / 0.44); if (b.fase >= 1) { b.saltos++; b.pausa = b.saltos % 4 === 0 ? entre(0.8, 2.6) : 0.07; } }
      else if ((b.pausa -= dt) <= 0) {
        b.fase = 0;
        if (b.x > L + 60) b.d = -1; else if (b.x < -240) b.d = 1;
      }
      const y = A - 22 * k;
      luz(c, b.x, y - b.s * 0.6, b.s * 2.6, '220,240,225', 0.2);
      c.globalAlpha = 0.92; c.fillStyle = '#d3dccf';
      coelho(c, b.x, y, b.s, b.fase < 1 ? b.fase : 0, b.d);
    }
    for (const f of capim) {
      const h = f.h * suave((t - (f.x / L) * 1.3) / 1.4);
      if (h < 1) continue;
      const dobra = (vento + Math.sin(t * 1.4 + f.x * 0.013 + f.f * 0.3)) * h * 0.14;
      c.globalAlpha = 0.95; c.fillStyle = f.tom;
      c.beginPath(); c.moveTo(f.x - f.w, A + 4); c.quadraticCurveTo(f.x, A - h * 0.5, f.x + dobra, A - h); c.quadraticCurveTo(f.x + f.w * 0.7, A - h * 0.5, f.x + f.w, A + 4); c.fill();
      if (f.flor) { c.globalAlpha = 0.8; c.save(); c.translate(f.x + dobra, A - h); c.scale(0.5 * k, 0.5 * k); c.fillStyle = 'rgba(235,240,225,.5)'; c.beginPath(); c.arc(0, 0, 13, 0, VOLTA); c.fill(); c.restore(); }
    }
    for (const s of sementes) {
      s.x += (s.vx + vento * 16) * dt; s.y += (s.vy + Math.sin(t * 0.7 + s.f) * 7) * dt;
      if (s.x > L + 30) { s.x = -30; s.y = entre(0, A); } if (s.y < -40) s.y = A; if (s.y > A + 30) s.y = -30;
      c.save(); c.translate(s.x, s.y); c.rotate(Math.sin(t * 0.8 + s.f) * 0.35 + 0.2); c.globalAlpha = (0.35 + 0.5 * s.s) * suave(t / 2);
      c.drawImage(dente(), -24 * s.s, -24 * s.s, 48 * s.s, 64 * s.s); c.restore();
    }
    vagalumes(g.frente, t, dt, suave(t / 3));
  };
}

// ---------- Sala à noite: luzes quentes fora de foco e vapor subindo ----------
const discoFoco = cor => figura(`foco|${cor}`, 96, 96, g => {
  const r = g.createRadialGradient(48, 48, 0, 48, 48, 46);
  r.addColorStop(0, `rgba(${cor},.3)`); r.addColorStop(0.8, `rgba(${cor},.38)`); r.addColorStop(0.93, `rgba(${cor},.62)`); r.addColorStop(1, `rgba(${cor},0)`);
  g.fillStyle = r; g.beginPath(); g.arc(48, 48, 46, 0, VOLTA); g.fill();
});
function cha(L, A) {
  const largo = L > A;
  const focos = varios(largo ? 26 : 15, i => ({ x: entre(largo ? 0.2 : 0, 1) * L, y: entre(0.3, 0.95) * A, r: entre(10, largo ? 54 : 38), f: entre(0, 6), acende: 0.2 + i * 0.11, cor: escolher(['255,190,110', '255,160,90', '255,220,160', '220,130,80']) }));
  const vapores = varios(largo ? 6 : 4, i => ({ x: (largo ? 0.3 + 0.64 * (i / 5) : 0.14 + 0.72 * (i / 3)) * L, h: entre(0.5, 0.78) * A, f: entre(0, 6), v: entre(0.55, 0.85), larg: entre(0.8, 1.3) }));
  return (g, t) => {
    const c = g.ceu;
    c.globalCompositeOperation = 'lighter';
    for (const f of focos) {
      const a = suave((t - f.acende) / 1.4) * (0.34 + 0.12 * Math.sin(t * 0.7 + f.f));
      c.globalAlpha = Math.max(0, a);
      const r = f.r * (0.8 + 0.2 * suave((t - f.acende) / 1.4));
      c.drawImage(discoFoco(f.cor), f.x - r + Math.sin(t * 0.16 + f.f) * 14, f.y - r + Math.cos(t * 0.13 + f.f) * 9, r * 2, r * 2);
    }
    const n = g.frente;
    n.lineWidth = 1.3;
    for (const s of vapores) {
      const h = s.h * suave(t / 3.5);
      if (h < 8) continue;
      const tom = n.createLinearGradient(0, A, 0, A - h);
      tom.addColorStop(0, 'rgba(255,240,220,0)'); tom.addColorStop(0.18, 'rgba(255,240,220,.85)'); tom.addColorStop(0.6, 'rgba(255,240,220,.4)'); tom.addColorStop(1, 'rgba(255,240,220,0)');
      n.strokeStyle = tom;
      for (let i = 0; i < 13; i++) {
        n.globalAlpha = 0.11;
        n.beginPath();
        for (let j = 0; j <= 34; j++) {
          const u = j / 34;
          const x = s.x + Math.sin(u * 6 - t * s.v + s.f + i * 0.1) * (6 + 58 * u) * s.larg + Math.sin(u * 13 - t * s.v * 1.6 + s.f) * 10 * u + (i - 6) * (0.6 + 4.6 * u) * Math.sin(u * 4 + t * 0.4 + s.f);
          const y = A - u * h;
          if (j) n.lineTo(x, y); else n.moveTo(x, y);
        }
        n.stroke();
      }
    }
  };
}

// ---------- Pulso: o traço de um coração no horizonte e bolhas de frasco ----------
function pulso(L, A) {
  const largo = L > A, COMPASSO = largo ? 300 : 190, VEL = COMPASSO / 1.15;   // pixels por batida
  const pico = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
  const ecg = u => 0.09 * pico(u, 0.16, 0.028) - 0.1 * pico(u, 0.265, 0.009) + pico(u, 0.29, 0.011) - 0.24 * pico(u, 0.318, 0.011) + 0.2 * pico(u, 0.48, 0.045);
  const bolhas = varios(largo ? 30 : 18, () => ({ x: entre(0, L), y: entre(0, A * 1.1), r: entre(3, 17), v: entre(14, 40), f: entre(0, 6), cor: Math.random() < 0.8 ? '130,235,200' : '235,190,110' }));
  const y0 = A * 0.66, alto = A * 0.15;
  return (g, t, dt) => {
    const cabeca = (t * VEL) % (L * 1.35), c = g.meio;
    const batida = pico(((cabeca % COMPASSO) / COMPASSO), 0.31, 0.06);
    brilhar(g.ceu, L * 0.6, A * 0.6, L * 0.6, A * 0.5, '60,190,150', 0.2 + 0.16 * batida * suave(t));
    c.lineJoin = 'round';
    // O traço some devagar atrás da cabeça, em pedaços.
    const rabo = L * 0.95, partes = 14;
    for (let p = 0; p < partes; p++) {
      const x1 = cabeca - (p + 1) * (rabo / partes), x2 = cabeca - p * (rabo / partes);
      if (x2 < 0 || x1 > L) continue;
      c.strokeStyle = 'rgb(130,240,200)';
      for (const [w, a] of [[5, 0.12], [1.6, 0.75]]) {
        c.lineWidth = w; c.globalAlpha = a * (1 - p / partes) ** 1.2;
        c.beginPath();
        for (let x = Math.max(0, x1); x <= Math.min(L, x2) + 2; x += 2) {
          const y = y0 - ecg((x % COMPASSO) / COMPASSO) * alto;
          if (x === Math.max(0, x1)) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
    }
    if (cabeca < L) {
      const y = y0 - ecg((cabeca % COMPASSO) / COMPASSO) * alto;
      luz(c, cabeca, y, 26, '150,255,215', 0.6); luz(c, cabeca, y, 8, '235,255,248', 0.95);
    }
    const n = g.frente;
    for (const b of bolhas) {
      b.y -= b.v * dt * (1 + 0.5 * batida);
      if (b.y < -30) { b.y = A + 30; b.x = entre(0, L); }
      const x = b.x + Math.sin(t * 0.9 + b.f) * 10, r = b.r * (1 + 0.07 * batida), a = suave(t / 2);
      luz(n, x, b.y, r * 1.7, b.cor, 0.2 * a);
      n.globalAlpha = 0.5 * a; n.strokeStyle = `rgb(${b.cor})`; n.lineWidth = 1;
      n.beginPath(); n.arc(x, b.y, r, 0, VOLTA); n.stroke();
      n.globalAlpha = 0.75 * a; n.beginPath(); n.arc(x, b.y, r * 0.68, -2.5, -1.7); n.stroke();
    }
  };
}

// ---------- Fadas: luzinhas travessas com rastro de brilho, e cogumelos que acendem ----------
function fada(L, A) {
  const largo = L > A;
  const voam = varios(largo ? 4 : 3, i => ({ f: entre(0, 6) + i * 2, v: entre(0.75, 1.1), s: i ? 0.65 : 1, cor: ['255,214,130', '255,150,205', '130,225,255', '160,255,190'][i] }));
  const lugar = (q, t) => {
    const n = t * q.v;
    return [L * (0.55 + 0.34 * Math.sin(n * 0.41 + q.f) + 0.1 * Math.sin(n * 1.13 + q.f * 2.1)), A * (0.5 + 0.28 * Math.sin(n * 0.57 + q.f * 1.7) + 0.1 * Math.sin(n * 1.71 + q.f))];
  };
  let brilhos = [];
  const cogumelos = varios(largo ? 15 : 8, i => ({ x: (largo ? 0.23 + 0.77 * ((i + 0.5) / 15) : (i + 0.5) / 8) * L + entre(-16, 16), s: entre(13, 33) * (largo ? 1 : 0.8), nasce: 0.6 + i * 0.16, f: entre(0, 6), cor: escolher([['255,140,190', '#c2477f', '#6a1f4d'], ['130,210,255', '#4a86c9', '#1f3a6b'], ['255,200,120', '#c98540', '#6b3a1a'], ['170,255,200', '#4aa97a', '#1c5238']]) }));
  const pula = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2);   // sobe passando um pouco do ponto
  return (g, t, dt) => {
    const c = g.frente;
    for (const m of cogumelos) {
      const k = pula((t - m.nasce) / 0.7);
      if (k <= 0) continue;
      const s = m.s * k, y = A + 2, luzinha = 0.7 + 0.3 * Math.sin(t * 1.3 + m.f);
      luz(c, m.x, y - s * 1.1, s * 2.6, m.cor[0], 0.32 * luzinha);
      c.globalAlpha = 0.95;
      c.fillStyle = '#d8cdb8'; c.beginPath(); c.moveTo(m.x - s * 0.2, y); c.quadraticCurveTo(m.x - s * 0.1, y - s * 0.6, m.x - s * 0.16, y - s); c.lineTo(m.x + s * 0.16, y - s); c.quadraticCurveTo(m.x + s * 0.1, y - s * 0.6, m.x + s * 0.2, y); c.fill();
      const chapeu = c.createLinearGradient(0, y - s * 1.65, 0, y - s * 0.9);
      chapeu.addColorStop(0, m.cor[1]); chapeu.addColorStop(1, m.cor[2]);
      c.fillStyle = chapeu; c.beginPath(); c.moveTo(m.x - s * 0.72, y - s * 0.95); c.bezierCurveTo(m.x - s * 0.6, y - s * 1.85, m.x + s * 0.6, y - s * 1.85, m.x + s * 0.72, y - s * 0.95); c.quadraticCurveTo(m.x, y - s * 0.8, m.x - s * 0.72, y - s * 0.95); c.fill();
      c.fillStyle = 'rgba(255,250,235,.85)';
      for (const [dx, dy, r] of [[-0.3, 1.15, 0.09], [0.08, 1.38, 0.11], [0.38, 1.12, 0.07]]) { c.beginPath(); c.arc(m.x + dx * s, y - dy * s, r * s, 0, VOLTA); c.fill(); }
    }
    c.globalCompositeOperation = 'lighter';
    brilhos = brilhos.filter(b => (b.vida -= dt / b.dura) > 0);
    for (const b of brilhos) {
      b.vy += 16 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      luz(c, b.x, b.y, b.r * (0.5 + b.vida), b.cor, b.vida * (0.45 + 0.55 * Math.abs(Math.sin(t * 7 + b.f))));
    }
    for (const q of voam) {
      const [x, y] = lugar(q, t), a = suave(t / 1.2);
      for (let i = 0; i < 2; i++) if (brilhos.length < 340 && Math.random() < dt * 34) brilhos.push({ x: x + entre(-5, 5), y: y + entre(-5, 5), vx: entre(-14, 14), vy: entre(-16, 10), r: entre(2, 5.5) * q.s, vida: 1, dura: entre(1.2, 2.4), f: entre(0, 6), cor: Math.random() < 0.7 ? q.cor : '255,255,240' });
      luz(c, x, y, 62 * q.s, q.cor, 0.34 * a); luz(c, x, y, 20 * q.s, q.cor, 0.8 * a); luz(c, x, y, 8 * q.s, '255,255,250', a);
      const asa = 0.5 + 0.5 * Math.abs(Math.sin(t * 26 + q.f));
      c.globalAlpha = 0.34 * a; c.fillStyle = `rgb(${q.cor})`;
      for (const d of [-1, 1]) for (const [dy, r, ang] of [[-5, 11, -0.6], [4, 8, 0.5]]) { c.beginPath(); c.ellipse(x + d * 8 * q.s * asa, y + dy * q.s, r * q.s * asa, 4 * q.s, d * ang, 0, VOLTA); c.fill(); }
    }
  };
}

// ---------- Tinta viva: escorre do alto e sobe pelos cantos ----------
function tinta(L, A) {
  const largo = L > A, passo = largo ? 6 : 4;
  const gotas = varios(largo ? 13 : 7, () => ({ x: entre(0, 1) * L, w: entre(10, 22), h: entre(40, 150), v: entre(0.16, 0.34), f: entre(0, 6) }));
  const bracos = varios(largo ? 7 : 4, i => ({ x: (largo ? [1.01, 0.95, 0.88, 0.78, 0.24, 0.32, 0.56] : [1.02, 0.86, -0.02, 0.2])[i] * L, h: entre(0.24, 0.52) * A * ([0, 1].includes(i) ? 1.25 : 0.85), f: entre(0, 6), v: entre(0.4, 0.75), w: entre(14, 28) * (largo ? 1 : 0.75), lado: i < (largo ? 4 : 2) ? -1 : 1 }));
  let caindo = [];
  const borda = (x, t, entra) => {
    const e = (x - 0) / (L * 0.2), d = (L - x) / (L * 0.2);
    let y = 12 + 9 * Math.sin(x * 0.011 + t * 0.3) + 6 * Math.sin(x * 0.027 - t * 0.5) + 74 * Math.exp(-e * e) + 96 * Math.exp(-d * d);
    for (const q of gotas) y += q.h * (0.5 + 0.5 * Math.sin(t * q.v + q.f)) ** 2 * Math.exp(-(((x - q.x) / q.w) ** 2));
    return y * entra;
  };
  return (g, t, dt) => {
    const c = g.frente, entra = suave(t / 2.6);
    // Braços que se enrolam, subindo dos cantos.
    for (const b of bracos) {
      const n = 26, esq = [], dir = [], alto = b.h * suave((t - 0.6) / 3);
      if (alto < 4) continue;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = b.x + b.lado * u * u * 80 + Math.sin(u * 4.2 + t * b.v + b.f) * u * 62, y = A + 12 - u * alto + Math.sin(u * 3 + t * b.v * 1.3) * 8 * u;
        const w = b.w * (1 - u) ** 0.75 + 1;
        esq.push([x - w, y]); dir.push([x + w, y]);
      }
      c.globalAlpha = 0.94; c.fillStyle = '#050409';
      c.beginPath(); esq.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); dir.reverse().forEach(([x, y]) => c.lineTo(x, y)); c.fill();
      c.globalAlpha = 0.5; c.strokeStyle = '#8d78cc'; c.lineWidth = 1.1;
      c.beginPath(); esq.slice(2).forEach(([x, y], i) => (i ? c.lineTo(x + 2, y) : c.moveTo(x + 2, y))); c.stroke();
    }
    // A poça de cima.
    c.globalAlpha = 0.95; c.fillStyle = '#050409';
    c.beginPath(); c.moveTo(0, -4);
    const ys = [];
    for (let x = 0; x <= L + passo; x += passo) { const y = borda(x, t, entra); ys.push([x, y]); c.lineTo(x, y); }
    c.lineTo(L + passo, -4); c.fill();
    c.globalAlpha = 0.5 * entra; c.strokeStyle = '#8d78cc'; c.lineWidth = 1.2;
    c.beginPath(); ys.forEach(([x, y], i) => (i ? c.lineTo(x, y - 2.5) : c.moveTo(x, y - 2.5))); c.stroke();
    // De vez em quando uma gota se solta da ponta.
    if (Math.random() < dt * 0.5 && caindo.length < 5 && t > 3) { const q = escolher(gotas); caindo.push({ x: q.x, y: borda(q.x, t, entra) - 4, v: 10, r: entre(3, 7) }); }
    caindo = caindo.filter(q => q.y < A + 20);
    for (const q of caindo) {
      q.v += 240 * dt; q.y += q.v * dt;
      c.globalAlpha = 0.95; c.fillStyle = '#050409';
      c.beginPath(); c.moveTo(q.x, q.y - q.r * 2.8); c.quadraticCurveTo(q.x + q.r * 1.4, q.y, q.x, q.y + q.r); c.quadraticCurveTo(q.x - q.r * 1.4, q.y, q.x, q.y - q.r * 2.8); c.fill();
      c.globalAlpha = 0.6; c.fillStyle = '#8d78cc'; c.beginPath(); c.arc(q.x - q.r * 0.3, q.y - q.r * 0.2, q.r * 0.2, 0, VOLTA); c.fill();
    }
  };
}

export const TEMAS = {
  arvore: { ceu: ['#07061a', '#110d31', '#211745', '#37245a', '#4f3868'], nevoa: [140, 118, 206], cor: '190,170,255', camadas: ['ceu', 'frente'], criar: arvore },
  enso: { ceu: ['#05080d', '#0a1417', '#122325', '#2a282e', '#55292b'], nevoa: [96, 150, 152], cor: '230,90,70', camadas: ['ceu', 'meio'], criar: enso },
  olhos: { ceu: ['#0a0506', '#15090b', '#280e10', '#471914', '#683018'], nevoa: [150, 74, 54], cor: '230,150,60', camadas: ['ceu', 'frente'], criar: olhos },
  velas: { ceu: ['#070306', '#12060b', '#240a14', '#3c0f1c', '#531a22'], nevoa: [142, 52, 74], cor: '255,170,90', camadas: ['meio', 'frente'], criar: velas },
  chuva: { ceu: ['#05070c', '#0a0f18', '#141b27', '#222936', '#393a42'], nevoa: [112, 124, 148], cor: '255,226,160', camadas: ['ceu', 'frente'], criar: chuva },
  seda: { ceu: ['#0b0414', '#190827', '#2d0f3f', '#4e1950', '#702a56'], nevoa: [206, 108, 178], cor: '255,150,210', camadas: ['ceu', 'meio', 'frente'], criar: seda },
  vinhas: { ceu: ['#141019', '#271724', '#46252a', '#70392a', '#96582f'], nevoa: [206, 150, 96], cor: '255,206,130', camadas: ['ceu', 'frente'], criar: vinhas },
  corvos: { ceu: ['#070c13', '#10202e', '#1d3649', '#324757', '#54555a'], nevoa: [116, 142, 168], cor: '255,150,70', camadas: ['ceu', 'frente'], criar: corvos },
  mariposas: { ceu: ['#06040c', '#0e0820', '#1a1036', '#2f1950', '#452262'], nevoa: [116, 76, 190], cor: '170,110,255', camadas: ['meio', 'frente'], criar: mariposas },
  vale: { ceu: ['#060d10', '#0a1919', '#142e27', '#284332', '#4b5a3a'], nevoa: [124, 172, 134], cor: '200,250,190', camadas: ['frente'], criar: vale },
  cha: { ceu: ['#0a080c', '#161016', '#291b21', '#442d28', '#634432'], nevoa: [172, 138, 106], cor: '255,200,130', camadas: ['ceu', 'frente'], criar: cha },
  pulso: { ceu: ['#040b0d', '#081819', '#0e2927', '#1b3d37', '#36463d'], nevoa: [86, 172, 152], cor: '130,240,200', camadas: ['ceu', 'meio', 'frente'], criar: pulso },
  fada: { ceu: ['#080a18', '#121535', '#222156', '#413068', '#634572'], nevoa: [166, 144, 226], cor: '255,220,160', camadas: ['frente'], criar: fada },
  tinta: { ceu: ['#040407', '#0a0911', '#13111e', '#221c2f', '#33283f'], nevoa: [96, 84, 130], cor: '150,125,215', camadas: ['frente'], criar: tinta },
};

// ---------- A troca de tema ----------
// lugares: { ceu: elemento, meio: elemento } = antes de que camada do fundo a tela entra; "frente" vai por cima.
export function criarTemas(camada, lugares) {
  let L = 1, A = 1, escala = 1, atual = null, saindo = [];

  function montar(nome) {
    const tema = TEMAS[nome];
    const telas = [], g = {};
    for (const onde of tema.camadas) {
      const t = document.createElement('canvas');
      t.className = `fundo-tema fundo-tema-${onde}`;
      if (lugares[onde]) camada.insertBefore(t, lugares[onde]); else camada.append(t);
      telas.push(t);
      g[onde] = t.getContext('2d');
    }
    const feito = { nome, tema, telas, g, t: 0, onda: 0 };
    ajustar(feito);
    return feito;
  }
  function ajustar(x) {
    for (const t of x.telas) { t.width = Math.round(L * escala); t.height = Math.round(A * escala); }
    x.desenhar = x.tema.criar(L, A);
  }
  function pintar(x, dt) {
    x.t += dt;
    for (const c of Object.values(x.g)) { c.setTransform(escala, 0, 0, escala, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, L, A); }
    x.desenhar(x.g, x.t, dt);
    // A onda de luz que abre a troca: um anel que se espalha do alto da ficha.
    if (x.t < 1.8 && x.ondula) {
      const c = x.g.frente || x.g.meio || x.g.ceu, k = x.t / 1.8, R = Math.hypot(L, A) * (0.08 + 0.95 * (1 - (1 - k) ** 2));
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.3 * (1 - k) ** 1.4;
      const r = c.createRadialGradient(L * 0.5, A * 0.3, R * 0.55, L * 0.5, A * 0.3, R);
      r.addColorStop(0, `rgba(${x.tema.cor},0)`); r.addColorStop(0.75, `rgba(${x.tema.cor},.75)`); r.addColorStop(1, `rgba(${x.tema.cor},0)`);
      c.fillStyle = r; c.fillRect(0, 0, L, A);
    }
  }
  const tirar = x => { x.telas.forEach(t => t.remove()); saindo = saindo.filter(y => y !== x); };

  return {
    // parado: quem pede menos movimento recebe a cena pronta, num quadro só.
    mudar(nome, parado) {
      if (!TEMAS[nome]) nome = null;
      if ((atual?.nome || null) === nome) return false;
      if (atual) {
        const velho = atual;
        velho.telas.forEach(t => t.classList.remove('acesa'));
        saindo.push(velho);
        setTimeout(() => tirar(velho), parado ? 0 : 1700);
      }
      atual = nome ? montar(nome) : null;
      for (let i = 0; i < 5; i++) {
        if (atual) document.body.style.setProperty(`--ceu-${i + 1}`, atual.tema.ceu[i]);
        else document.body.style.removeProperty(`--ceu-${i + 1}`);
      }
      if (atual) document.body.dataset.tema = nome; else delete document.body.dataset.tema;
      if (atual) {
        const novo = atual;
        novo.ondula = !parado;
        if (parado) { for (let i = 0; i < 60; i++) pintar(novo, 0.25); }
        // Só acende depois de a tela entrar na página, senão o esmaecer não acontece.
        void novo.telas[0].offsetWidth;
        novo.telas.forEach(t => t.classList.add('acesa'));
      }
      return true;
    },
    quadro(dt) {
      for (const x of saindo) pintar(x, dt);
      if (atual) pintar(atual, dt);
    },
    medir(l, a, e, parado) {
      // No celular, a barra de endereço muda a altura a toda hora: só recomeça se a mudança for de verdade.
      const mudou = Math.abs(l - L) > 2 || Math.abs(a - A) > 140 || e !== escala;
      if (!mudou) return;
      L = l; A = a; escala = e;
      for (const x of atual ? [atual, ...saindo] : saindo) { ajustar(x); if (parado) pintar(x, 0); }
    },
    ativo: () => !!atual,
    nevoa: () => atual?.tema.nevoa || null,
  };
}
