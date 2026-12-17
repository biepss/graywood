// O mapa do Sonhar (aba escondida, #sonhar/mapa), desenhado para o site a pedido do usuário (fragmento 107):
// uma ilha pequena no meio do oceano (a Ilha das Hespérides) e, bem longe dela, a terra firme, com uma floresta de
// cada lado, um chalé no meio de frente para o oceano e o pântano ligado a uma das florestas.
// Só as porções de terra, sem estradas nem cidades. Nas beiradas, neblina; por cima de tudo, a luz da hora azul.
// As árvores, as poças e as ondas saem de um sorteio com semente fixa: o mapa é sempre o mesmo.

const W = 1600, H = 1000;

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

// Uma curva suave que passa por todos os pontos (Catmull-Rom virando curvas de Bézier).
function suave(pts, fechada = true) {
  const n = pts.length, p = i => pts[fechada ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < (fechada ? n : n - 1); i++) {
    const [x0, y0] = p(i - 1), [x1, y1] = p(i), [x2, y2] = p(i + 1), [x3, y3] = p(i + 2);
    d += `C${(x1 + (x2 - x0) / 6).toFixed(1)} ${(y1 + (y2 - y0) / 6).toFixed(1)} ${(x2 - (x3 - x1) / 6).toFixed(1)} ${(y2 - (y3 - y1) / 6).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return fechada ? `${d}Z` : d;
}

function dentro([x, y], poli) {
  let sim = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sim = !sim;
  }
  return sim;
}

// Pontos espalhados dentro de uma forma, sem ficarem colados.
function espalhar(poli, quantos, distancia, rnd) {
  const xs = poli.map(p => p[0]), ys = poli.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pontos = [];
  for (let tentativa = 0; tentativa < quantos * 30 && pontos.length < quantos; tentativa++) {
    const pt = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
    if (dentro(pt, poli) && pontos.every(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) > distancia)) pontos.push(pt);
  }
  return pontos.sort((a, b) => a[1] - b[1]);
}

// ---------- A geografia ----------
// A terra firme: o litoral sobe da esquerda, embaixo, até a direita, no alto; a terra fica à direita dele.
const TERRA = [[700, 1080], [770, 980], [840, 900], [905, 830], [955, 760], [995, 690], [1030, 620], [1060, 562], [1095, 522],
  [1140, 492], [1172, 442], [1202, 380], [1236, 310], [1270, 240], [1300, 170], [1330, 100], [1360, 30], [1390, -60],
  [1700, -60], [1700, 1080]];
// A floresta do lado de baixo do chalé e a do lado de cima, que segue terra adentro até o pântano.
const FLORESTA_A = [[872, 935], [925, 868], [972, 800], [1012, 732], [1044, 684], [1080, 655], [1125, 690], [1150, 770], [1140, 865], [1105, 965], [1045, 1045], [935, 1060]];
const FLORESTA_B = [[1178, 478], [1210, 412], [1244, 342], [1278, 272], [1308, 202], [1338, 132], [1368, 62], [1440, 40], [1470, 150], [1440, 262], [1395, 350], [1340, 432], [1272, 492], [1212, 510]];
const PANTANO = [[1352, 455], [1405, 365], [1450, 270], [1480, 170], [1545, 150], [1612, 190], [1640, 330], [1625, 560], [1560, 650], [1468, 668], [1390, 615], [1350, 540]];
const CHALE = [1116, 548];
const ILHA = [330, 285];
const ROTULO_PANTANO = [1488, 448];
function contornoDaIlha(rnd) {
  const pts = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2, r = 50 + rnd() * 22 + (Math.cos(a * 2) > 0.4 ? 10 : 0);
    pts.push([ILHA[0] + Math.cos(a) * r * 1.25, ILHA[1] + Math.sin(a) * r * 0.85]);
  }
  return pts;
}

// Uma árvore vista de cima: a sombra para o lado de baixo, a copa em dois tons e um brilho frio no alto.
function arvore([x, y], rnd, tom = 0) {
  const r = 8.5 + rnd() * 5.5, ox = (rnd() - 0.5) * 2;
  const escura = ['#17262d', '#1a2b30', '#15232a'][Math.floor(rnd() * 3)];
  const clara = tom ? '#2d3f40' : ['#2a3f47', '#2c424a', '#283b43'][Math.floor(rnd() * 3)];
  return `<g class="sm-arvore"><ellipse cx="${(x + r * 0.35).toFixed(1)}" cy="${(y + r * 0.45).toFixed(1)}" rx="${(r * 1.05).toFixed(1)}" ry="${(r * 0.8).toFixed(1)}" fill="#0b1520" opacity=".55"/>` +
    `<circle cx="${(x + ox).toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${escura}"/>` +
    `<circle cx="${(x + ox - r * 0.22).toFixed(1)}" cy="${(y - r * 0.2).toFixed(1)}" r="${(r * 0.72).toFixed(1)}" fill="${clara}"/>` +
    `<circle cx="${(x + ox - r * 0.4).toFixed(1)}" cy="${(y - r * 0.42).toFixed(1)}" r="${(r * 0.3).toFixed(1)}" fill="#5b7282" opacity=".2"/></g>`;
}

function desenharSvg() {
  const rnd = sorteio(5001);
  const terra = suave(TERRA.slice(1, -2), false);
  const terraFechada = `${suave(TERRA.slice(0, -1), false)}L1700 1080Z`;
  const ilha = suave(contornoDaIlha(rnd));
  const pantano = suave(PANTANO);
  const florestaA = suave(FLORESTA_A), florestaB = suave(FLORESTA_B);

  // Ondas soltas no mar aberto: só onde não há terra por perto.
  const ondas = [];
  for (let i = 0; ondas.length < 46 && i < 600; i++) {
    const x = rnd() * W, y = rnd() * H;
    if (dentro([x + 60, y], TERRA) || dentro([x, y - 50], TERRA) || Math.hypot(x - ILHA[0], y - ILHA[1]) < 140) continue;
    const l = 14 + rnd() * 22;
    ondas.push(`<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(l / 2).toFixed(0)} -${(l / 5).toFixed(0)} ${l.toFixed(0)} 0" />`);
  }
  // As árvores: as duas florestas, umas poucas na ilha e as mortas, ralas, que entram no pântano.
  const arvores = [
    ...espalhar(FLORESTA_A, 230, 12.5, rnd).map(p => arvore(p, rnd)),
    ...espalhar(FLORESTA_B, 230, 12.5, rnd).map(p => arvore(p, rnd)),
    ...espalhar(contornoDaIlha(sorteio(9)).map(([x, y]) => [ILHA[0] + (x - ILHA[0]) * 0.55, ILHA[1] + (y - ILHA[1]) * 0.5]), 7, 13, rnd).map(p => arvore(p, rnd, 1)),
  ];
  const mortas = espalhar(PANTANO, 22, 34, rnd).map(([x, y]) =>
    `<g class="sm-morta"><circle cx="${(x + 3).toFixed(1)}" cy="${(y + 4).toFixed(1)}" r="6" fill="#0b1520" opacity=".45"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#26332f"/></g>`);
  // O pântano: lama, poças com reflexo do céu e juncos.
  const pocas = espalhar(PANTANO.map(([x, y]) => [x + (1500 - x) * 0.14, y + (420 - y) * 0.14]), 16, 38, rnd).map(([x, y]) => {
    const rx = 12 + rnd() * 20, ry = 6 + rnd() * 9, a = (rnd() * 40 - 20).toFixed(0);
    return `<g transform="rotate(${a} ${x.toFixed(0)} ${y.toFixed(0)})"><ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="#142844"/>` +
      `<ellipse cx="${(x - rx * 0.25).toFixed(1)}" cy="${(y - ry * 0.3).toFixed(1)}" rx="${(rx * 0.45).toFixed(1)}" ry="${(ry * 0.22).toFixed(1)}" fill="#9fb4e8" opacity=".28"/></g>`;
  });
  const juncos = espalhar(PANTANO, 90, 9, rnd).map(([x, y]) => {
    const a = (rnd() - 0.5) * 5;
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l${a.toFixed(1)} -9M${(x + 3).toFixed(1)} ${(y + 1).toFixed(1)}l${(a + 2).toFixed(1)} -7" />`;
  });
  const [cx, cy] = CHALE;

  return `<svg class="sm-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="sm-titulo">
  <title id="sm-titulo">Mapa do Sonhar: a Ilha das Hespérides no meio do oceano e, longe dela, a terra firme, com uma floresta de cada lado do chalé e o pântano</title>
  <defs>
    <linearGradient id="sm-mar" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#20356c"/><stop offset=".55" stop-color="#132552"/><stop offset="1" stop-color="#0b1636"/>
    </linearGradient>
    <radialGradient id="sm-raso" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5d86c4" stop-opacity=".5"/><stop offset="1" stop-color="#5d86c4" stop-opacity="0"/></radialGradient>
    <linearGradient id="sm-chao" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#46585c"/><stop offset=".5" stop-color="#3a4b50"/><stop offset="1" stop-color="#2c3a40"/>
    </linearGradient>
    <radialGradient id="sm-clareira" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5d7170" stop-opacity=".85"/><stop offset="1" stop-color="#5d7170" stop-opacity="0"/></radialGradient>
    <radialGradient id="sm-luz" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd38a" stop-opacity=".95"/><stop offset=".35" stop-color="#ffb35c" stop-opacity=".35"/><stop offset="1" stop-color="#ff9a3d" stop-opacity="0"/></radialGradient>
    <filter id="sm-costa" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency=".016" numOctaves="4" seed="11" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="r" scale="30" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="sm-borra" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
    <filter id="sm-grao" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="3" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 .75  0 0 0 0 .8  0 0 0 0 .95  0 0 0 -1.4 .9"/>
    </filter>
    <filter id="sm-manchas" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".006 .009" numOctaves="3" seed="21"/>
      <feColorMatrix values="0 0 0 0 .02  0 0 0 0 .05  0 0 0 0 .16  0 0 0 1.5 -.62"/>
    </filter>
    <clipPath id="sm-so-terra"><path d="${terraFechada}"/><path d="${ilha}"/></clipPath>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#sm-mar)"/>
  <rect width="${W}" height="${H}" filter="url(#sm-manchas)" opacity=".5"/>
  <g class="sm-ondas" fill="none" stroke="#a9c0f0" stroke-width="1.6" stroke-linecap="round" opacity=".22">${ondas.join('')}</g>

  <g filter="url(#sm-costa)">
    <g fill="none" stroke="#4f78b8" stroke-linejoin="round">
      <path d="${terra}" stroke-width="150" opacity=".1"/><path d="${terra}" stroke-width="80" opacity=".14"/><path d="${terra}" stroke-width="34" opacity=".2"/>
      <path d="${ilha}" stroke-width="110" opacity=".1"/><path d="${ilha}" stroke-width="56" opacity=".16"/><path d="${ilha}" stroke-width="22" opacity=".22"/>
    </g>
    <g fill="none" stroke="#c6d4f2" stroke-width="1.3" stroke-dasharray="2 9" stroke-linecap="round" opacity=".35">
      <path d="${terra}" transform="translate(-26 -22)"/><path d="${terra}" transform="translate(-58 -50)" opacity=".6"/>
    </g>
    <path d="${terraFechada}" fill="url(#sm-chao)"/>
    <path d="${ilha}" fill="url(#sm-chao)"/>
    <path d="${terra}" fill="none" stroke="#9aa3b4" stroke-width="7" opacity=".38"/>
    <path d="${ilha}" fill="none" stroke="#9aa3b4" stroke-width="6" opacity=".42"/>
  </g>

  <g clip-path="url(#sm-so-terra)">
    <ellipse cx="${cx + 120}" cy="${cy + 70}" rx="210" ry="170" fill="url(#sm-clareira)"/>
    <ellipse cx="${ILHA[0] - 6}" cy="${ILHA[1] - 4}" rx="60" ry="40" fill="url(#sm-clareira)" opacity=".7"/>
    <path d="${florestaA}" fill="#1f3036" opacity=".75" filter="url(#sm-borra)"/>
    <path d="${florestaB}" fill="#1f3036" opacity=".75" filter="url(#sm-borra)"/>
    <path d="${pantano}" fill="#2a3532" opacity=".9" filter="url(#sm-borra)"/>
    <g>${pocas.join('')}</g>
    <g class="sm-juncos" fill="none" stroke="#56685a" stroke-width="1.2" stroke-linecap="round" opacity=".7">${juncos.join('')}</g>
    <g>${mortas.join('')}</g>
    <g>${arvores.join('')}</g>
  </g>

  <g class="sm-chale" transform="translate(${cx} ${cy}) rotate(-24)">
    <ellipse cx="6" cy="10" rx="22" ry="14" fill="#0b1520" opacity=".5"/>
    <rect x="-15" y="-9" width="30" height="20" rx="1.5" fill="#5f6272"/>
    <path d="M-18 -9L0 -22L18 -9Z" fill="#2c2735"/>
    <path d="M0 -22L18 -9L0 -9Z" fill="#3a3445" opacity=".7"/>
    <rect x="7" y="-21" width="4.5" height="8" fill="#3b3644"/>
    <rect class="sm-janela" x="-8" y="-4" width="6" height="6" fill="#ffcf7a"/>
    <rect class="sm-janela" x="3" y="-4" width="6" height="6" fill="#ffcf7a"/>
  </g>
  <circle class="sm-brilho" cx="${cx}" cy="${cy - 2}" r="40" fill="url(#sm-luz)"/>
  <path class="sm-fumaca" d="M${cx + 6} ${cy - 24}c-6 -12 8 -18 2 -32s6 -18 4 -28" fill="none" stroke="#c9d3ee" stroke-width="2.4" stroke-linecap="round" opacity=".35"/>

  <rect width="${W}" height="${H}" filter="url(#sm-grao)" opacity=".18" style="mix-blend-mode: overlay"/>

  <g class="sm-rotulos">
    <text x="${ILHA[0]}" y="${ILHA[1] + 112}" text-anchor="middle" class="sm-rotulo">Ilha das Hespérides</text>
    <a class="sm-ir" data-lugar="pantano"><text x="${ROTULO_PANTANO[0]}" y="${ROTULO_PANTANO[1]}" text-anchor="middle" class="sm-rotulo">O Pântano</text></a>
  </g>
</svg>`;
}

// O mapa inteiro: o desenho, a luz da hora azul por cima e a neblina nas beiradas.
// hrefDe(chave) diz para onde vai cada nome do mapa que é um lugar do Sonhar (ou null).
export function criarMapa({ h, hrefDe }) {
  const desenho = h('div', { class: 'sm-desenho' });
  desenho.innerHTML = desenharSvg();
  for (const a of desenho.querySelectorAll('a[data-lugar]')) {
    const href = hrefDe(a.dataset.lugar);
    if (href) { a.setAttribute('href', href); a.setAttribute('aria-label', `Entrar n${a.textContent.trim().startsWith('O ') ? 'o' : 'a'} ${a.textContent.trim().replace(/^[OA] /, '')}`); }
    else a.replaceWith(...a.childNodes);
  }
  // Em tela em pé o mapa rola para os lados: começa no chalé, de frente para o mar.
  const centrar = () => {
    if (!desenho.isConnected) { requestAnimationFrame(centrar); return; }
    const sobra = desenho.scrollWidth - desenho.clientWidth;
    if (sobra > 0) desenho.scrollLeft = Math.max(0, Math.min(sobra, (CHALE[0] / W) * desenho.scrollWidth - desenho.clientWidth / 2));
  };
  requestAnimationFrame(centrar);
  return h('div', { class: 'sm-mapa' },
    desenho,
    h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }),
    h('div', { class: 'sm-neblina', 'aria-hidden': 'true' }, h('div', { class: 'sm-neblina-a' }), h('div', { class: 'sm-neblina-b' })),
    h('div', { class: 'sm-borda', 'aria-hidden': 'true' }));
}
