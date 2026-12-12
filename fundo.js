// Fundo: Graywood ao entardecer. Um céu de crepúsculo com estrelas e a lua na fase do dia,
// sobre uma floresta cinzenta em três camadas (longe, meio e perto), com névoa entre elas.
// Ao rolar a página ou mexer o mouse, as camadas andam em velocidades diferentes (profundidade).
//
// O fundo acompanha o dia de hoje da história (evento "clima", vindo do calendário):
//   Inverno: flocos macios caindo.   Primavera: pétalas de cerejeira no vento.
//   Verão: vaga-lumes piscando.       Outono: folhas de verdade (fotos recortadas) caindo e virando.
//   A lua ilumina a cena: na Cheia a névoa e as copas ficam prateadas; na Nova aparecem mais estrelas.
//   Dia importante: mais estrelas cadentes. Dia de sangue (lua de sangue, noite de sangue): lua vermelha.
// Com a ficha de uma pessoa aberta, a névoa ganha a cor da foto dela (evento "cor-fundo").
// A névoa é desenhada pela placa de vídeo (WebGL); sem ela, voltam as manchas de névoa em CSS.
// Quem pede ao sistema menos movimento recebe o fundo parado.
// Ao clicar numa subaba, um sopro de poeira sai do botão (evento "sonho" com as coordenadas do clique).
// Certas fichas têm uma cena própria, em vídeo (evento "tema-fundo"; os vídeos ficam em temas.js).

import { criarTemas } from './temas.js?v=102';

const parado = matchMedia('(prefers-reduced-motion: reduce)');

const camada = document.createElement('div');
camada.className = 'fundo-sonho';
camada.setAttribute('aria-hidden', 'true');
const criarTela = classe => { const t = document.createElement('canvas'); t.className = classe; return t; };
const estrelasA = criarTela('fundo-estrelas fundo-estrelas-a');
const estrelasB = criarTela('fundo-estrelas fundo-estrelas-b');
// O céu de verdade: estrelas e Via Láctea de uma foto (Unsplash, licença livre), com o fundo da foto
// tirado (fica preto, e o preto some no modo "tela" do CSS). Chega depois da página.
const ceuFoto = document.createElement('div');
ceuFoto.className = 'fundo-ceu-foto';
{
  const img = new Image();
  img.onload = () => { ceuFoto.style.backgroundImage = `url(${img.src})`; ceuFoto.classList.add('pronta'); };
  img.src = 'fundo/ceu-estrelas.webp?v=102';
}
const telaLua = criarTela('fundo-lua');
const telaNuvens = criarTela('fundo-nuvens');     // nuvens passando pela lua (e o anel de gelo)
const telaNevoa = criarTela('fundo-nevoa-gl');
const nevoasCss = [1, 2, 3].map(n => { const d = document.createElement('div'); d.className = `nevoa nevoa-${n}`; return d; });
const florestas = [0, 1, 2].map(i => criarTela(`fundo-arvores fundo-arvores-${i}`));
const faixas = [1, 2].map(i => { const d = document.createElement('div'); d.className = `nevoa-baixa nevoa-baixa-${i}`; return d; });
const tela = criarTela('fundo-poeira');
const telaAtras = criarTela('fundo-poeira-atras');     // o que cai longe passa atrás das árvores da frente
camada.append(ceuFoto, estrelasA, estrelasB, telaLua, telaNuvens, telaNevoa, ...nevoasCss,
  florestas[0], faixas[0], florestas[1], faixas[1], telaAtras, florestas[2], tela);
document.body.prepend(camada);
const temas = criarTemas(camada, florestas[0]);

const pincel = tela.getContext('2d');
const pincelAtras = telaAtras.getContext('2d');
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

// ---------- As estações: o que cai do céu ----------
// Tudo tem profundidade (z: 0 longe, 1 perto). Longe: pequeno, lento, apagado pela névoa e desenhado
// ATRÁS das árvores da frente (tela de trás). Perto: grande, rápido e desfocado, como numa foto.
// Um vento com rajadas empurra tudo; o que é leve (pétala, folha) sente mais.
//   Inverno: flocos macios (redondos e desfocados, não o desenho de seis braços).
//   Primavera: pétalas de cerejeira translúcidas que viram no ar.
//   Verão: vaga-lumes que acendem e apagam no ritmo dos de verdade (lampejo, escuro, às vezes duplo).
//   Outono: folhas de verdade (fotos recortadas, frente e verso) caindo em zigue-zague e girando.

// Vento: brisa que muda devagar + rajadas de vez em quando (pixels por segundo, para a direita).
function vento(t) {
  const brisa = 10 + 9 * Math.sin(t * 0.05) + 6 * Math.sin(t * 0.13 + 1.3);
  const rajada = Math.max(0, Math.sin(t * 0.21) * Math.sin(t * 0.037 + 2)) ** 2 * 70;
  return brisa + rajada;
}

// Figurinhas feitas uma vez e só copiadas: floco macio, brilho do vaga-lume, pétala (frente e verso).
const figuras = new Map();
function figura(nome, fazer, lado = 64) {
  if (figuras.has(nome)) return figuras.get(nome);
  const t = document.createElement('canvas');
  t.width = t.height = lado;
  fazer(t.getContext('2d'), lado);
  figuras.set(nome, t);
  return t;
}
const floco = () => figura('floco', (g, l) => {
  const r = g.createRadialGradient(l / 2, l / 2, 0, l / 2, l / 2, l / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.85)');
  r.addColorStop(0.7, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, l, l);
});
const brilhoVagalume = () => figura('vagalume', (g, l) => {
  const r = g.createRadialGradient(l / 2, l / 2, 0, l / 2, l / 2, l / 2);
  r.addColorStop(0, 'rgba(250,255,210,1)'); r.addColorStop(0.08, 'rgba(225,255,140,.95)');
  r.addColorStop(0.25, 'rgba(190,240,90,.35)'); r.addColorStop(0.6, 'rgba(160,220,70,.08)'); r.addColorStop(1, 'rgba(160,220,70,0)');
  g.fillStyle = r; g.fillRect(0, 0, l, l);
}, 96);
// Pétala de cerejeira: base estreita, ponta larga com o cortezinho, rosa na borda e quase branca no meio,
// um pouco transparente (a luz passa) e um vinco no centro. O verso é mais claro e opaco.
function petala(tom, verso) {
  return figura(`petala|${tom}|${verso}`, (g, l) => {
    const [r, gr, b] = tom.split(',').map(Number);
    g.translate(l / 2, l / 2);
    const forma = () => {
      g.beginPath();
      g.moveTo(0, 26);
      g.bezierCurveTo(-10, 18, -22, 0, -19, -16);
      g.bezierCurveTo(-16, -26, -6, -27, -2, -21);
      g.lineTo(0, -17);
      g.lineTo(2, -21);
      g.bezierCurveTo(6, -27, 16, -26, 19, -16);
      g.bezierCurveTo(22, 0, 10, 18, 0, 26);
      g.closePath();
    };
    const c = g.createRadialGradient(0, 14, 2, 0, -4, 30);
    const k = verso ? 1.06 : 1;
    c.addColorStop(0, `rgba(${Math.min(255, 250 * k)},${Math.min(255, 238 * k)},${Math.min(255, 240 * k)},${verso ? 0.92 : 0.86})`);
    c.addColorStop(1, `rgba(${r},${gr},${b},${verso ? 0.9 : 0.78})`);
    forma(); g.fillStyle = c; g.fill();
    g.save(); forma(); g.clip();
    g.strokeStyle = `rgba(${r * 0.8 | 0},${gr * 0.7 | 0},${b * 0.75 | 0},.28)`; g.lineWidth = 1;
    for (const dx of [-7, 0, 7]) { g.beginPath(); g.moveTo(0, 24); g.quadraticCurveTo(dx * 0.6, 2, dx, -18); g.stroke(); }
    g.restore();
  });
}
// Versões desfocadas (para o que passa perto da câmera), feitas uma vez por figura.
function desfocada(fig, raio) {
  const chave = fig;
  if (!desfocada.cache) desfocada.cache = new Map();
  let porRaio = desfocada.cache.get(chave);
  if (!porRaio) desfocada.cache.set(chave, porRaio = new Map());
  if (porRaio.has(raio)) return porRaio.get(raio);
  const folga = Math.ceil(raio * 3);
  const t = document.createElement('canvas');
  t.width = fig.width + folga * 2; t.height = fig.height + folga * 2;
  const g = t.getContext('2d');
  g.filter = `blur(${raio}px)`;
  g.drawImage(fig, folga, folga);
  const r = { tela: t, folga };
  porRaio.set(raio, r);
  return r;
}

// Folhas de verdade: uma folha de figurinhas (fundo/folhas.webp), cada uma num quadrado de 128 px;
// linha de cima a frente, linha de baixo o verso.
const FOLHA_CEL = 128;
let folhasFoto = null;           // [{ frente, verso }] em telinhas separadas
{
  const img = new Image();
  img.onload = () => {
    const n = Math.round(img.naturalWidth / FOLHA_CEL);
    folhasFoto = Array.from({ length: n }, (_, i) => {
      const corta = linha => {
        const t = document.createElement('canvas');
        t.width = t.height = FOLHA_CEL;
        t.getContext('2d').drawImage(img, i * FOLHA_CEL, linha * FOLHA_CEL, FOLHA_CEL, FOLHA_CEL, 0, 0, FOLHA_CEL, FOLHA_CEL);
        return t;
      };
      return { frente: corta(0), verso: corta(1) };
    });
  };
  img.src = 'fundo/folhas.webp?v=102';
}

const ESTACOES = {
  Inverno: {
    densidade: 3800, maximo: 260,
    nasce: (y, zz) => {
      const z = zz ?? Math.random() ** 1.3;
      return { z, y: y ?? sortear(-10, altura), r: 1.1 + z * 3.8 + (z > 0.9 ? sortear(0, 4) : 0),
        desce: 18 + z * 52, leve: 0.5 + 0.5 * Math.random(), balanco: sortear(6, 18) * (0.4 + z), alfa: 0.5 + 0.45 * z };
    },
  },
  Primavera: {
    densidade: 13000, maximo: 80,
    nasce: (y, zz) => {
      const z = zz ?? Math.random() ** 1.3;
      return { z, y: y ?? sortear(-20, altura), r: 4 + z * 10, desce: 14 + z * 24, leve: 1.3 + Math.random() * 0.6,
        balanco: sortear(14, 36), giro: sortear(-1.6, 1.6), angulo: sortear(0, 6.28), vira: sortear(1.6, 3.6),
        tom: escolher(['236,170,196', '242,190,210', '226,160,190']) };
    },
  },
  'Verão': {
    densidade: 20000, maximo: 54,
    nasce: (y, zz) => {
      const z = zz ?? Math.random() ** 1.2;
      return { z, y: sortear(altura * 0.35, altura * 0.98), r: 1.2 + z * 2.6, rumo: sortear(0, 6.28), vel: sortear(6, 18),
        periodo: sortear(3, 7.5), duplo: Math.random() < 0.3, relogio: sortear(0, 7) };
    },
  },
  Outono: {
    densidade: 30000, maximo: 36,
    nasce: (y, zz) => {
      const z = zz ?? Math.random() ** 1.3;
      return { z, y: y ?? sortear(-40, altura), r: 9 + z * 26, desce: 26 + z * 44, leve: 1 + Math.random() * 0.5,
        balanco: sortear(30, 70) * (0.5 + z), giro: sortear(-1.2, 1.2), angulo: sortear(0, 6.28), vira: sortear(0.8, 2.4),
        qual: Math.floor(Math.random() * 64) };
    },
  },
};

function pedaco(y, z) {
  const e = ESTACOES[clima?.estacao];
  return e ? { x: sortear(-60, largura), vx: 0, fase: sortear(0, 6.28), ritmo: sortear(0.3, 0.8), ...e.nasce(y, z) } : null;
}
function repovoar(tudo) {
  const e = ESTACOES[clima?.estacao];
  if (!e) { caindo = []; return; }
  const quantos = Math.round(Math.min(e.maximo, Math.max(10, (largura * altura) / e.densidade)));
  if (tudo) caindo = [];
  caindo = caindo.slice(0, quantos);
  while (caindo.length < quantos) caindo.push(pedaco());
  caindo.sort((a, b) => a.z - b.z);              // o de longe é desenhado primeiro
}

// Onde desenhar: o que está longe vai para a tela de trás (atrás das árvores da frente).
const LONGE = 0.42;
function desenharPedaco(p, t, dt) {
  const est = clima.estacao;
  const g = p.z < LONGE ? pincelAtras : pincel;
  const nevoa = p.z < LONGE ? 0.55 + p.z : 1;     // longe, a névoa apaga um pouco

  if (est === 'Verão') {
    // Vaga-lume: voo lento que muda de rumo aos poucos; pisca com lampejo (sobe rápido, desce devagar).
    p.rumo += sortear(-1.2, 1.2) * dt;
    p.x += Math.cos(p.rumo) * p.vel * dt; p.y += Math.sin(p.rumo) * p.vel * 0.6 * dt;
    if (p.x < -30) p.x = largura + 30; if (p.x > largura + 30) p.x = -30;
    if (p.y < altura * 0.3) p.rumo = Math.abs(p.rumo) % Math.PI; if (p.y > altura) p.rumo = -Math.abs(p.rumo) % Math.PI;
    p.relogio = (p.relogio + dt) % p.periodo;
    const lampejo = s => (s < 0 ? 0 : s < 0.12 ? s / 0.12 : s < 0.3 ? 1 : s < 0.9 ? 1 - (s - 0.3) / 0.6 : 0);
    let luz = lampejo(p.relogio);
    if (p.duplo) luz = Math.max(luz, 0.8 * lampejo(p.relogio - 1.0));
    if (luz <= 0.01) return;
    const lado = p.r * 16 * (0.7 + 0.3 * luz);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = Math.min(1, luz * (0.35 + 0.65 * p.z) * nevoa);
    g.drawImage(brilhoVagalume(), p.x - lado / 2, p.y - lado / 2, lado, lado);
    g.restore();
    return;
  }

  // O que cai: o vento puxa (com inércia), o balanço vai e vem, e o que é leve sente mais.
  const alvo = vento(t) * p.leve * (0.4 + 0.6 * p.z);
  p.vx += (alvo - p.vx) * Math.min(1, dt * 1.2);
  p.x += (p.vx + Math.cos(t * p.ritmo + p.fase) * p.balanco * p.ritmo) * dt;
  // Folha e pétala freiam nas pontas do zigue-zague (como uma folha de verdade caindo).
  const freia = est === 'Inverno' ? 1 : 0.45 + 0.55 * Math.abs(Math.cos(t * p.ritmo + p.fase));
  p.y += p.desce * freia * dt;
  if (p.y > altura + 40 || p.x > largura + 80) {
    // Renasce lá em cima com a mesma profundidade (a ordem de desenho, de longe para perto, não muda).
    Object.assign(p, pedaco(-30, p.z), { x: sortear(-largura * 0.4, largura), vx: p.vx });
    return;
  }

  if (est === 'Inverno') {
    const perto = p.z > 0.86;                    // passando rente à câmera: grande e desfocado
    const lado = p.r * (perto ? 4.2 : 2.6);
    g.globalAlpha = p.alfa * nevoa * (perto ? 0.45 : 1);
    g.drawImage(floco(), p.x - lado / 2, p.y - lado / 2, lado, lado);
    g.globalAlpha = 1;
    return;
  }

  // Pétala ou folha: gira no plano e vira no ar (de frente, de lado, o verso).
  p.angulo += p.giro * dt;
  const virada = Math.cos(t * p.vira + p.fase);
  const achata = Math.max(0.08, Math.abs(virada));
  let fig;
  if (est === 'Outono') {
    if (!folhasFoto) return;
    const f = folhasFoto[p.qual % folhasFoto.length];
    fig = virada >= 0 ? f.frente : f.verso;
  } else {
    fig = petala(p.tom, virada < 0);
  }
  const borrao = p.z > 0.85 ? Math.round((p.z - 0.85) * 30) : 0;     // perto da câmera: fora de foco
  const lado = p.r * 2;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.angulo);
  g.scale(achata, 1);
  g.globalAlpha = nevoa * (0.6 + 0.4 * achata) * (est === 'Outono' ? 1 : 0.9);
  if (borrao) {
    const d = desfocada(fig, borrao);
    const k = lado / fig.width;
    g.drawImage(d.tela, -lado / 2 - d.folga * k, -lado / 2 - d.folga * k, d.tela.width * k, d.tela.height * k);
  } else {
    g.drawImage(fig, -lado / 2, -lado / 2, lado, lado);
  }
  g.restore();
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
      // No tamanho original (1024 x 512): a cor é lida com suavização (bilinear) e o disco é desenhado
      // no dobro do tamanho e reduzido, então as crateras ficam nítidas sem "chuviscar".
      const t = document.createElement('canvas');
      t.width = img.naturalWidth || 1024; t.height = img.naturalHeight || 512;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, t.width, t.height);
      texturaLua = { dados: g.getImageData(0, 0, t.width, t.height).data, largura: t.width, altura: t.height };
      desenharLua();
    } catch (erro) { console.warn('Lua: sem textura', erro); }
  };
  img.src = 'lua.jpg?v=102';
}

function desenharLuaReal(g, c, R, p, dpr) {
  const SS = 2;                                   // desenha no dobro e reduz (bordas e crateras mais limpas)
  const Rp = Math.max(8, Math.round(R * dpr * SS));
  const lado = Rp * 2 + 2;
  const quadro = new ImageData(lado, lado);
  const saida = quadro.data;
  const { dados, largura: TL, altura: TA } = texturaLua;
  const ang = p * 2 * Math.PI;
  // A fase inclinada: ao entardecer o sol já se pôs, então a parte acesa aponta para baixo, na direção
  // do horizonte (a crescente aparece "deitada", como um sorriso). INCLINA é o quanto ela desce.
  const INCLINA = 0.62;                           // ~35 graus
  const lado2d = Math.sin(ang);
  const Lx = lado2d * Math.cos(INCLINA), Ly = Math.abs(lado2d) * Math.sin(INCLINA), Lz = -Math.cos(ang);
  const sangue = !!clima?.sangue;
  const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const [kr, kg, kb] = sangue ? [1.25, 0.42, 0.34] : [1.05, 1.03, 1.1];
  const [br, bg, bb] = sangue ? [24, 9, 13] : [12, 13, 25];
  const cor = [0, 0, 0];
  // Cor do mapa com suavização entre os quatro pontos vizinhos (a longitude dá a volta).
  const ler = (u, v) => {
    const x = u * TL - 0.5, y = Math.min(TA - 1.001, Math.max(0, v * TA - 0.5));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const xa = ((x0 % TL) + TL) % TL, xb = (xa + 1) % TL, ya = y0, yb = Math.min(TA - 1, y0 + 1);
    for (let k = 0; k < 3; k++) {
      const a = dados[(ya * TL + xa) * 4 + k], b = dados[(ya * TL + xb) * 4 + k];
      const c2 = dados[(yb * TL + xa) * 4 + k], d = dados[(yb * TL + xb) * 4 + k];
      cor[k] = (a * (1 - fx) + b * fx) * (1 - fy) + (c2 * (1 - fx) + d * fx) * fy;
    }
  };
  for (let py = 0; py < lado; py++) {
    const ny = (py + 0.5 - Rp - 1) / Rp;
    for (let px = 0; px < lado; px++) {
      const nx = (px + 0.5 - Rp - 1) / Rp;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1.02) continue;
      const borda = Math.min(1, Math.max(0, (1 - Math.sqrt(d2)) * Rp + 0.5));   // contorno sem serrilhado
      const nz = Math.sqrt(Math.max(0, 1 - d2));
      const lon = Math.atan2(nx, nz), lat = Math.asin(Math.max(-1, Math.min(1, -ny)));
      ler(0.5 + lon / (2 * Math.PI), 0.5 - lat / Math.PI);
      const luz = nx * Lx + ny * Ly + nz * Lz;
      const acesa = suave(-0.04, 0.1, luz);
      // A lua cheia parece plana (a poeira reflete por igual), por isso pouca sombra dentro da parte acesa.
      const brilho = acesa * (0.8 + 0.2 * Math.max(0, luz)) * (0.82 + 0.18 * nz) + 0.05;
      const o = (py * lado + px) * 4;
      // Lua de sangue: a luz que chega é a do pôr do sol filtrada pela terra (vermelha); a parte escura também avermelha.
      const fundoSangue = sangue ? 0.32 * (1 - acesa) : 0;
      // A parte escura é um disco opaco da cor do céu noturno: a lua tapa as estrelas que estão atrás dela.
      const escura = 1 - acesa;
      saida[o] = Math.min(255, cor[0] * (brilho + fundoSangue) * kr + br * escura);
      saida[o + 1] = Math.min(255, cor[1] * (brilho + fundoSangue * 0.25) * kg + bg * escura);
      saida[o + 2] = Math.min(255, cor[2] * (brilho + fundoSangue * 0.25) * kb + bb * escura);
      saida[o + 3] = 255 * borda;
    }
  }
  const disco = document.createElement('canvas');
  disco.width = disco.height = lado;
  disco.getContext('2d').putImageData(quadro, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const centro = c * dpr, final = lado / SS;
  g.drawImage(disco, centro - final / 2, centro - final / 2, final, final);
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

// ---------- Nuvens passando pela lua (e o anel de gelo) ----------
// Uma tela maior que a lua, centrada nela. As nuvens são ruído fractal (feito uma vez, dá a volta na
// horizontal) e atravessam devagar, empurradas pelo vento. À noite só se vê nuvem perto da lua: ali ela
// fica prateada, com as bordas finas mais acesas (por onde a luz passa); longe da lua ela some no escuro.
// No inverno, em algumas noites de lua quase cheia, aparece o anel de gelo (cristais de gelo no ar).
const pincelNuvens = telaNuvens.getContext('2d');
let nuvemCorpo = null, nuvemBorda = null, nuvemX = 0;
const nuvemTam = { L: 0, A: 0, R: 0 };
const NUVEM_L = 640, NUVEM_A = 200;

function fazerNuvens() {
  const sem = semente(77);
  const grades = [4, 8, 16, 32, 64].map(per => {
    const alt = Math.ceil(per * NUVEM_A / NUVEM_L) + 2;
    const g = new Float32Array(per * alt);
    for (let i = 0; i < g.length; i++) g[i] = sem();
    return { per, alt, g };
  });
  const corpo = new ImageData(NUVEM_L, NUVEM_A), borda = new ImageData(NUVEM_L, NUVEM_A);
  for (let y = 0; y < NUVEM_A; y++) {
    const faixa = Math.sin(Math.PI * y / NUVEM_A) ** 0.7;          // some em cima e embaixo
    for (let x = 0; x < NUVEM_L; x++) {
      let v = 0, amp = 0.5, soma = 0;
      for (const { per, alt, g } of grades) {
        const fx = (x / NUVEM_L) * per, fy = (y / NUVEM_L) * per;
        const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const xa = x0 % per, xb = (x0 + 1) % per, ya = Math.min(alt - 1, y0), yb = Math.min(alt - 1, y0 + 1);
        const a = g[ya * per + xa], b = g[ya * per + xb], c = g[yb * per + xa], d = g[yb * per + xb];
        v += amp * ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy);
        soma += amp; amp *= 0.5;
      }
      v /= soma;
      // Céu quase sempre limpo: só os pedaços mais densos do ruído viram nuvem.
      const dens = Math.min(1, Math.max(0, (v - 0.55) / 0.2)) * faixa;
      const o = (y * NUVEM_L + x) * 4;
      corpo.data[o] = 20; corpo.data[o + 1] = 21; corpo.data[o + 2] = 33;
      corpo.data[o + 3] = 255 * Math.min(0.88, dens * 1.1);        // a mais grossa ainda deixa a lua aparecer um pouco
      const fina = dens * (1 - dens) * 4;                          // borda: onde a nuvem é fina
      borda.data[o] = borda.data[o + 1] = borda.data[o + 2] = 255;
      borda.data[o + 3] = 255 * Math.min(1, fina * 0.9 + dens * 0.2);
    }
  }
  const tela = img => { const t = document.createElement('canvas'); t.width = NUVEM_L; t.height = NUVEM_A; t.getContext('2d').putImageData(img, 0, 0); return t; };
  nuvemCorpo = tela(corpo); nuvemBorda = tela(borda);
}

// Anel de gelo: só no inverno, com a lua quase cheia, e não em todas as noites.
function temAnelDeGelo() {
  if (!clima || clima.estacao !== 'Inverno' || clima.sangue || luzDaLua() < 0.8) return false;
  return (Number(clima.dia) || 1) % 3 !== 1;
}

function medirNuvens() {
  const r = telaLua.getBoundingClientRect();
  if (!r.width) return;
  const L = Math.round(r.width * 4.4), A = Math.round(r.width * 3);
  Object.assign(telaNuvens.style, {
    width: `${L}px`, height: `${A}px`,
    left: `${Math.round(r.left + r.width / 2 - L / 2)}px`, top: `${Math.round(r.top + r.height / 2 - A / 2)}px`,
  });
  telaNuvens.width = L; telaNuvens.height = A;                 // nuvem é macia: não precisa de mais pixels
  Object.assign(nuvemTam, { L, A, R: r.width * 0.2 });
}

function desenharNuvens(dt, t) {
  const { L, A, R } = nuvemTam, g = pincelNuvens;
  if (!L) return;
  g.clearRect(0, 0, L, A);
  if (!clima) return;
  if (!nuvemCorpo) fazerNuvens();
  const cx = L / 2, cy = A / 2;
  const luz = corDaLuz().join(','), forca = 0.2 + 0.8 * luzDaLua();

  // Andam com o vento (devagar: estão bem longe), dando a volta.
  nuvemX = (nuvemX + (3 + vento(t) * 0.1) * dt) % NUVEM_L;
  const esc = (A / NUVEM_A) * 1.2;
  const w = NUVEM_L * esc, h = NUVEM_A * esc, y0 = cy - h / 2;
  const x0 = -((nuvemX * esc) % w);
  for (let x = x0; x < L; x += w) g.drawImage(nuvemCorpo, x, y0, w, h);
  // A luz da lua por trás: clareia as nuvens perto dela...
  g.globalCompositeOperation = 'source-atop';
  const brilho = g.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 6);
  brilho.addColorStop(0, `rgba(${luz},${0.7 * forca})`);
  brilho.addColorStop(0.3, `rgba(${luz},${0.3 * forca})`);
  brilho.addColorStop(1, `rgba(${luz},0)`);
  g.fillStyle = brilho; g.fillRect(0, 0, L, A);
  // ... e acende as bordas finas (o contorno prateado).
  g.globalAlpha = 0.45 * forca;
  for (let x = x0; x < L; x += w) g.drawImage(nuvemBorda, x, y0, w, h);
  g.globalAlpha = 1;
  // Longe da lua a nuvem some (e a tela não tem borda).
  g.globalCompositeOperation = 'destination-in';
  const perto = g.createRadialGradient(cx, cy, R * 1.5, cx, cy, Math.min(L, A) / 2);
  perto.addColorStop(0, 'rgba(0,0,0,1)'); perto.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = perto; g.fillRect(0, 0, L, A);
  g.globalCompositeOperation = 'source-over';

  // Anel de gelo: fino, avermelhado por dentro e azulado por fora, bem fraco; fica atrás das nuvens.
  if (temAnelDeGelo()) {
    const raio = R * 5.2;
    g.globalCompositeOperation = 'destination-over';
    for (const [dr, cor, a] of [[-R * 0.16, '255,196,160', 0.06], [0, '232,234,246', 0.09], [R * 0.18, '186,202,255', 0.05]]) {
      g.strokeStyle = `rgba(${cor},${a})`; g.lineWidth = R * 0.26;
      g.beginPath(); g.arc(cx, cy, raio + dr, 0, 6.2832); g.stroke();
    }
    // O céu dentro do anel fica um pouco mais claro.
    const dentro = g.createRadialGradient(cx, cy, R, cx, cy, raio);
    dentro.addColorStop(0, 'rgba(220,226,245,0.05)'); dentro.addColorStop(1, 'rgba(220,226,245,0.015)');
    g.fillStyle = dentro; g.beginPath(); g.arc(cx, cy, raio - R * 0.2, 0, 6.2832); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
}

// ---------- O céu: estrelas ----------
// Desenhadas uma vez, em duas telas que piscam fora de compasso (o CSS faz a cintilação).
// Na Lua Nova aparecem quase todas; na Cheia, o céu claro apaga as mais fracas.
function desenharEstrelas() {
  const rnd = semente(11);
  // Poucas, só para cintilar por cima das estrelas da foto.
  const quantas = Math.round(Math.min(180, (largura * altura) / 7000));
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
// Três fotos de verdade (Unsplash, licença livre), transformadas em máscara: a árvore é opaca e a
// névoa/céu da foto é transparente. Aqui cada uma é pintada de noite: a névoa da própria foto vira
// névoa iluminada pela lua (na cor da estação, do sangue ou da pessoa) e a árvore fica escura.
//   Longe: morros com pinheiros na névoa.  Meio: pinheiros em camadas de névoa.  Perto: silhuetas nítidas.
// As fotos cobrem a largura sem repetir; a de longe e a do meio cortam o alto (só névoa), a de perto corta o chão.
const CAMADAS = [
  { foto: 'fundo/arvores-longe.webp', arvore: [44, 40, 64], nevoa: 0.62, nevoaMax: 0.55, amin: 0.34, amax: 0.46, amaxLargo: 0.60, corta: 'alto', mouse: 8, rola: 0.006, max: 10 },
  { foto: 'fundo/arvores-meio.webp', arvore: [19, 18, 30], nevoa: 0.52, nevoaMax: 0.62, amin: 0.40, amax: 0.52, amaxLargo: 0.66, corta: 'alto', mouse: 18, rola: 0.014, max: 22 },
  { foto: 'fundo/arvores-perto.webp', arvore: [7, 7, 10], nevoa: 0, nevoaMax: 0, amin: 0.30, amax: 0.44, amaxLargo: 0.55, corta: 'chao', mouse: 32, rola: 0.025, max: 36 },
];
const SOBRA = 48;           // pixels a mais de cada lado, para o deslocamento com o mouse
const tinta = document.createElement('canvas');      // tela de rascunho para pintar a máscara

// As fotos chegam depois da página (não atrasam a entrada); cada camada aparece suavemente quando chega.
const fotos = CAMADAS.map((c, i) => {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { desenharFloresta(); florestas[i].classList.add('pronta'); };
  img.src = `${c.foto}?v=102`;
  return img;
});

function desenharFloresta() {
  const luz = corDaLuz(), forca = 0.12 + 0.88 * luzDaLua();
  const brilhoNevoa = 0.78 + 0.4 * luzDaLua();
  CAMADAS.forEach((c, i) => {
    const img = fotos[i], t = florestas[i];
    if (!img.complete || !img.naturalWidth) return;
    const L = largura + SOBRA * 2;
    const k = Math.max(L / img.naturalWidth, (altura * c.amin) / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    // Em tela larga (computador) a foto é esticada pela largura e cortada; ali as camadas sobem mais,
    // senão a da frente tampa a do meio e quase não se vê floresta.
    const A = Math.round(Math.min(h, altura * (largura / altura > 1.2 ? c.amaxLargo : c.amax)));
    t.style.width = `${L}px`; t.style.height = `${A}px`; t.style.left = `${-SOBRA}px`;
    t.width = Math.round(L * escala); t.height = Math.round(A * escala);
    const g = t.getContext('2d');
    g.setTransform(escala, 0, 0, escala, 0, 0);
    g.clearRect(0, 0, L, A);
    const x0 = (L - w) / 2, y0 = c.corta === 'alto' ? A - h : 0;

    // A névoa da camada: some no alto, cheia do meio para baixo (esconde o pé da camada de trás).
    if (c.nevoa) {
      const neb = corNevoaAtual.map(v => Math.round(Math.min(255, v * c.nevoa * brilhoNevoa))).join(',');
      const gr = g.createLinearGradient(0, 0, 0, A);
      gr.addColorStop(0, `rgba(${neb},0)`);
      gr.addColorStop(0.15, `rgba(${neb},0)`);
      gr.addColorStop(0.45, `rgba(${neb},${(c.nevoaMax * 0.45).toFixed(2)})`);
      gr.addColorStop(0.75, `rgba(${neb},${c.nevoaMax})`);
      gr.addColorStop(1, `rgba(${neb},${c.nevoaMax})`);
      g.fillStyle = gr; g.fillRect(0, 0, L, A);
    }

    // As árvores: a máscara pintada da cor da camada, com a luz da lua batendo de cima e da direita.
    tinta.width = t.width; tinta.height = t.height;
    const p = tinta.getContext('2d');
    p.setTransform(escala, 0, 0, escala, 0, 0);
    p.clearRect(0, 0, L, A);
    p.drawImage(img, x0, y0, w, h);
    p.globalCompositeOperation = 'source-in';
    p.fillStyle = `rgb(${c.arvore.join(',')})`; p.fillRect(0, 0, L, A);
    p.globalCompositeOperation = 'source-atop';
    const lado = p.createLinearGradient(L, 0, 0, 0);
    lado.addColorStop(0, `rgba(${luz.join(',')},${(0.07 + 0.03 * i) * forca})`);
    lado.addColorStop(0.6, `rgba(${luz.join(',')},0)`);
    p.fillStyle = lado; p.fillRect(0, 0, L, A);
    const cima = p.createLinearGradient(0, 0, 0, A);
    cima.addColorStop(0, `rgba(${luz.join(',')},${0.08 * forca})`);
    cima.addColorStop(0.5, `rgba(${luz.join(',')},0)`);
    p.fillStyle = cima; p.fillRect(0, 0, L, A);
    if (c.corta === 'alto') {
      // Onde a foto foi cortada em cima, as árvores somem aos poucos no céu (sem linha reta).
      p.globalCompositeOperation = 'destination-in';
      const topo = p.createLinearGradient(0, 0, 0, A * 0.3);
      topo.addColorStop(0, 'rgba(0,0,0,0)');
      topo.addColorStop(1, 'rgba(0,0,0,1)');
      p.fillStyle = topo; p.fillRect(0, 0, L, A);
    }
    p.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(tinta, 0, 0);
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
  const doTema = temas.nevoa(), cor = doTema || corPessoa;      // o tema da ficha manda mais que a foto
  if (!cor) return [a, b];
  const mistura = (c, k) => c.map((v, i) => v * (1 - k) + cor[i] * k);
  return doTema ? [mistura(a, 0.8), mistura(b, 0.65)] : [mistura(a, 0.55), mistura(b, 0.4)];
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
let cadentes = [], proximaCadente = 0, quadroN = 0;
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
  temas.mover(-par.x * 20);
}

// ---------- Tamanho e quadro a quadro ----------
function medir() {
  escala = Math.min(window.devicePixelRatio || 1, 1.5);
  largura = innerWidth; altura = innerHeight;
  for (const t of [tela, telaAtras]) { t.width = Math.round(largura * escala); t.height = Math.round(altura * escala); }
  pincel.setTransform(escala, 0, 0, escala, 0, 0);
  pincelAtras.setTransform(escala, 0, 0, escala, 0, 0);
  // Com a estação no ar, a poeira dourada diminui para não embolar.
  const base = Math.round(Math.min(42, Math.max(14, (largura * altura) / 38000)));
  const quantos = clima ? Math.round(base * 0.5) : base;
  // No celular a barra de endereço muda a altura a toda hora: mantém os grãos que já existem.
  poeira = poeira.slice(0, quantos);
  while (poeira.length < quantos) poeira.push(grao());
  repovoar(false);
  desenharLua();
  medirNuvens();
  if (parado.matches) desenharNuvens(0, 0);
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
  pincelAtras.clearRect(0, 0, largura, altura);
  // Com o vídeo de uma ficha cobrindo o céu, só as árvores (se ficaram na frente) e o mouse se mexem.
  if (temas.cobre()) {
    if (andarCorNevoa(dt) && temas.floresta() && !(quadroN++ % 4)) desenharFloresta();
    andarProfundidade(dt);
    sopros = [];
    return;
  }
  if (andarCorNevoa(dt) && !(quadroN++ % 4)) desenharFloresta();
  nevoaGL?.desenhar(t);
  vigiarDesempenho(dt);
  andarProfundidade(dt);
  desenharNuvens(dt, t);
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
let dormindo = false;       // a parte escondida do site está aberta por cima: o fundo descansa
const conferir = () => (parado.matches || dormindo ? desligar() : ligar());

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
addEventListener('sonhar', e => {
  dormindo = !!e.detail?.aberto;
  conferir();
  for (const v of document.querySelectorAll('.fundo-sonho video')) { if (dormindo) v.pause(); else v.play().catch(() => {}); }
});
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
// A cena da ficha aberta entra e sai (temas.js); a névoa vai junto para a cor dela.
addEventListener('tema-fundo', e => {
  if (!temas.mudar(e.detail?.tema || null, parado.matches || !rodando)) return;
  if (parado.matches || !rodando) { [corNevoaAtual, corNevoa2Atual] = corNevoaAlvo().map(c => [...c]); andarCorNevoa(1); desenharFloresta(); nevoaGL?.desenhar(40); }
});
addEventListener('cor-fundo', e => {
  const cor = e.detail?.cor;
  const antes = String(corPessoa);
  corPessoa = cor ? String(cor).split(',').map(Number) : null;
  if (parado.matches || !rodando) { [corNevoaAtual, corNevoa2Atual] = corNevoaAlvo().map(c => [...c]); andarCorNevoa(1); desenharFloresta(); nevoaGL?.desenhar(40); }
});

// Antes do login o calendário não carrega: vale o último clima visto neste navegador.
try { mudarClima(JSON.parse(localStorage.getItem('graywood-clima'))); } catch { /* sem clima guardado */ }
medir();
conferir();
// A foto da lua é buscada depois que o site abriu, para não atrasar a entrada.
const depoisDeAbrir = fn => (document.readyState === 'complete' ? setTimeout(fn, 800) : addEventListener('load', () => setTimeout(fn, 800), { once: true }));
depoisDeAbrir(carregarTexturaLua);
