// O mapa do Sonhar (aba escondida, #sonhar/mapa), desenhado pelo esboço do usuário (fragmento 108), no jeito
// dos mapas do Inkarnate: terreno pintado com relevo, praia, água rasa clareando perto da costa e mar fundo.
// As regiões do esboço: o Jardim das Hespérides (1, a ilha), floresta (4), a intersecção com o chalé (3) e
// floresta (2). Cada uma é uma linha da tabela "sonhar" (tipo regiao, coluna mapa = a chave abaixo); o que mora
// nela (criaturas, estruturas, lugares) aponta para ela pelo lugar_id.
//
// O desenho é feito em camadas, para o mar se mexer sem refazer o terreno (que é pesado):
//   o mar e a corrente (HTML), o terreno (SVG parado), a espuma e o brilho das ondas (SVGs leves, animados),
//   as demarcações e os nomes (SVG que responde ao mouse) e a neblina que cerca a borda do mapa.
// Clicar numa região aproxima a câmera dela e abre o painel ao lado com o que se sabe de lá.

const W = 1600, H = 900;
const K = W / 1152;          // o esboço tem 1152 × 648
let instancia = 0;           // os ids dos filtros mudam a cada mapa, para dois mapas na tela não se confundirem

const P = pts => pts.map(([x, y]) => [x * K, y * K]);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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
const reta = pts => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

function dentro([x, y], poli) {
  let sim = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sim = !sim;
  }
  return sim;
}

// ---------- A geografia (do esboço) ----------
// O litoral, ponto a ponto como no esboço (da esquerda para a direita); a terra fica embaixo dele.
const LITORAL = P([[-40, 262], [0, 256], [50, 250], [100, 240], [155, 227], [220, 218], [270, 223], [310, 224], [335, 234],
  [350, 254], [372, 263], [392, 276], [440, 276], [490, 290], [522, 294], [548, 304], [572, 320], [588, 346], [584, 378],
  [578, 410], [600, 432], [634, 452], [658, 478], [692, 500], [740, 505], [792, 506], [826, 520], [880, 537], [940, 546],
  [968, 534], [1002, 527], [1034, 532], [1056, 545], [1094, 558], [1122, 582], [1142, 612], [1160, 646], [1190, 700]]);
const FUNDO = 700 * K;
const TERRA = [...LITORAL, [1700, FUNDO], [-100, FUNDO], [-100, LITORAL[0][1]]];
// As duas linhas tracejadas do esboço: entre a floresta 4 e a intersecção, e entre a intersecção e a floresta 2.
const DIVISA_A = P([[350, 254], [362, 290], [363, 350], [345, 400], [335, 460], [355, 515], [375, 545], [370, 600], [372, 700]]);
const DIVISA_B = P([[826, 520], [838, 548], [830, 575], [827, 605], [831, 635], [836, 700]]);
// O Jardim das Hespérides: no esboço, um risco pequeno no alto à direita. Aqui um pouco maior, para se ver.
const JARDIM = [878 * K, 84 * K];
const CONTORNO_JARDIM = [[-46, 2], [-38, -14], [-18, -22], [6, -20], [26, -24], [44, -14], [50, 2], [40, 16], [18, 20], [-4, 24], [-28, 20], [-42, 12]]
  .map(([x, y]) => [JARDIM[0] + x, JARDIM[1] + y]);
// Onde o mapa começa numa tela em pé: a intersecção (3), entre as duas florestas.
const CENTRO = 610 * K;

const costaAte = (de, ate) => LITORAL.filter(([x]) => x >= de - 0.01 && x <= ate + 0.01);
const [xA, xB] = [DIVISA_A[0][0], DIVISA_B[0][0]];
// As regiões: a chave (a coluna mapa no banco), o nome até o banco dar outro, a forma e onde vai o nome.
const REGIOES = [
  { chave: 'jardim', nome: 'Jardim das Hespérides', forma: CONTORNO_JARDIM, toque: 34, rotulo: [JARDIM[0], JARDIM[1] + 60], foco: [JARDIM[0], JARDIM[1] + 30, 340, 220] },
  { chave: 'floresta-4', nome: 'Floresta', forma: [...costaAte(-Infinity, xA), ...DIVISA_A.slice(1), [-100, FUNDO]], rotulo: P([[170, 420]])[0], foco: [...P([[190, 380]])[0], 520, 380] },
  { chave: 'intersecao', nome: 'A intersecção', forma: [...costaAte(xA, xB), ...DIVISA_B.slice(1), ...[...DIVISA_A].reverse().slice(0, -1)], rotulo: P([[520, 470]])[0], foco: [...P([[560, 440]])[0], 640, 420] },
  { chave: 'floresta-2', nome: 'Floresta', forma: [...costaAte(xB, Infinity), ...[...DIVISA_B].reverse().slice(0, -1)], rotulo: P([[990, 610]])[0], foco: [...P([[1000, 610]])[0], 460, 330] },
];
// Para onde a câmera olha em cada região (o centro e o tamanho do recorte): o miolo dela, com um pouco do mar.
const caixaDe = r => ({ x: r.foco[0], y: r.foco[1], w: r.foco[2], h: r.foco[3] });

// ---------- As camadas do desenho ----------
const caminhosDaCosta = () => ({ costa: suave(LITORAL, false), jardim: suave(CONTORNO_JARDIM) });
const filtroCosta = id => `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="11" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="r" scale="16" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;

// O terreno, parado: água rasa, a terra pintada, a praia e o contorno.
function svgTerra(n) {
  const { costa, jardim } = caminhosDaCosta();
  const terra = `${costa}L1700 ${FUNDO.toFixed(0)}L-100 ${FUNDO.toFixed(0)}Z`;
  const formas = `<path d="${terra}"/><path d="${jardim}"/>`;
  const linhas = (largura, cor, opacidade, extra = '') =>
    `<g fill="none" stroke="${cor}" stroke-width="${largura}" stroke-linejoin="round" opacity="${opacidade}" ${extra}><path d="${costa}"/><path d="${jardim}"/></g>`;
  return `<svg class="sm-camada sm-terra" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <clipPath id="sm-so-terra-${n}">${formas}</clipPath>
    <filter id="sm-terreno-${n}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".0045" numOctaves="5" seed="8" result="manchas"/>
      <feColorMatrix in="manchas" values=".62 0 0 0 .05  .66 0 0 0 .12  .30 0 0 0 .05  0 0 0 0 1" result="cor"/>
      <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="6" seed="3" result="alturas"/>
      <feDiffuseLighting in="alturas" surfaceScale="5" diffuseConstant="1.15" lighting-color="#ffffff" result="luz">
        <feDistantLight azimuth="235" elevation="48"/>
      </feDiffuseLighting>
      <feBlend in="cor" in2="luz" mode="multiply" result="pintado"/>
      <feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed="5" result="grao"/>
      <feColorMatrix in="grao" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .5 0" result="grao2"/>
      <feBlend in="grao2" in2="pintado" mode="overlay" result="final"/>
      <feComposite in="final" in2="SourceGraphic" operator="in"/>
    </filter>
    ${filtroCosta(`sm-costa-${n}`)}
    <filter id="sm-borra-g-${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="sm-borra-m-${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="sm-borra-p-${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4"/></filter>
  </defs>
  <g filter="url(#sm-costa-${n})">
    ${linhas(170, '#3f7fa8', '.22', `filter="url(#sm-borra-g-${n})"`)}
    ${linhas(80, '#5a9cbf', '.28', `filter="url(#sm-borra-g-${n})"`)}
    ${linhas(26, '#8cc3d8', '.35', `filter="url(#sm-borra-m-${n})"`)}
    <g filter="url(#sm-terreno-${n})" fill="#000">${formas}</g>
    <g clip-path="url(#sm-so-terra-${n})">
      ${linhas(30, '#1d2a1b', '.4', `filter="url(#sm-borra-m-${n})"`)}
      ${linhas(9, '#d6c596', '.7', `filter="url(#sm-borra-p-${n})"`)}
    </g>
    ${linhas(1.6, '#2b2a22', '.75')}
  </g>
</svg>`;
}

// A espuma na beira, sozinha numa camada: ela "respira" sem mexer no terreno.
function svgEspuma(n) {
  const { costa, jardim } = caminhosDaCosta();
  return `<svg class="sm-camada sm-espuma" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
  <defs>${filtroCosta(`sm-costa-e-${n}`)}<filter id="sm-borra-e-${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter></defs>
  <g filter="url(#sm-costa-e-${n})"><g fill="none" stroke="#eef7f8" stroke-width="5.5" stroke-linejoin="round" filter="url(#sm-borra-e-${n})">
    <path d="${costa}"/><path d="${jardim}"/></g></g>
</svg>`;
}

// O brilho das ondas: riscos curtos no mar aberto que acendem e somem, cada um no seu tempo.
function svgOndas() {
  const rnd = sorteio(5001), riscos = [];
  for (let i = 0; riscos.length < 70 && i < 2000; i++) {
    const x = rnd() * W, y = rnd() * H;
    if ([[0, 0], [0, 70], [60, 40], [-60, 40]].some(([dx, dy]) => dentro([x + dx, y + dy], TERRA))) continue;
    if (Math.hypot(x - JARDIM[0], y - JARDIM[1]) < 110) continue;
    const l = 10 + rnd() * 18, tempo = 5 + rnd() * 6;
    riscos.push(`<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(l / 2).toFixed(1)} -${(l / 6).toFixed(1)} ${l.toFixed(1)} 0" style="animation-duration:${tempo.toFixed(1)}s;animation-delay:-${(rnd() * tempo).toFixed(1)}s"/>`);
  }
  return `<svg class="sm-camada sm-ondas" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
  <g fill="none" stroke="#d6e6ff" stroke-width="1.6" stroke-linecap="round">${riscos.join('')}</g>
</svg>`;
}

// As demarcações e os nomes: a camada que o mouse toca.
function svgRegioes(n, nomeDe) {
  const { costa, jardim } = caminhosDaCosta();
  const terra = `${costa}L1700 ${FUNDO.toFixed(0)}L-100 ${FUNDO.toFixed(0)}Z`;
  const divisa = pts => `<path d="${suave(pts, false)}" class="sm-divisa-sombra"/><path d="${suave(pts, false)}" class="sm-divisa"/>`;
  const regioes = REGIOES.map(r => {
    const forma = r.chave === 'jardim' ? jardim : reta(r.forma);
    const toque = r.toque ? `<ellipse cx="${JARDIM[0]}" cy="${JARDIM[1] + 12}" rx="${r.toque * 2.4}" ry="${r.toque * 1.9}" class="sm-toque"/>` : '';
    return `<g class="sm-regiao" data-chave="${r.chave}" tabindex="0" role="button" aria-label="${esc(nomeDe(r))}">
      <path d="${forma}" class="sm-toque"/>${toque}
      <path d="${forma}" class="sm-realce" clip-path="url(#sm-so-terra-r-${n})"/>
      <text x="${r.rotulo[0].toFixed(0)}" y="${r.rotulo[1].toFixed(0)}" text-anchor="middle" class="sm-rotulo">${esc(nomeDe(r))}</text>
    </g>`;
  });
  return `<svg class="sm-camada sm-regioes" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
  <defs><clipPath id="sm-so-terra-r-${n}"><path d="${terra}"/><path d="${jardim}"/></clipPath></defs>
  <g class="sm-divisas" clip-path="url(#sm-so-terra-r-${n})">${divisa(DIVISA_A)}${divisa(DIVISA_B)}</g>
  ${regioes.join('')}
</svg>`;
}

// A borda do mundo: um anel de neblina em volta do mapa, de beirada irregular, que avança um pouco sobre ele.
// A caixa da neblina é 220% do mapa (sobra 60% de cada lado), por isso a vista vai de -60% a 160%.
function svgLimite(n) {
  const [x0, y0, w, h] = [-0.6 * W, -0.6 * H, 2.2 * W, 2.2 * H];
  return `<svg viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
  <defs><filter id="sm-beira-${n}" filterUnits="userSpaceOnUse" x="${x0}" y="${y0}" width="${w}" height="${h}">
    <feTurbulence type="fractalNoise" baseFrequency=".0045 .006" numOctaves="4" seed="21" result="r"/>
    <feDisplacementMap in="SourceGraphic" in2="r" scale="150" xChannelSelector="R" yChannelSelector="G" result="torto"/>
    <feGaussianBlur in="torto" stdDeviation="26"/>
  </filter></defs>
  <path filter="url(#sm-beira-${n})" fill-rule="evenodd" fill="#9aaad2"
    d="M${x0} ${y0}h${w}v${h}h${-w}Z M70 55h${W - 140}v${H - 110}h${-(W - 140)}Z"/>
</svg>`;
}

// ---------- O mapa ----------
// regioes: as linhas tipo regiao do banco; itens: todo o Sonhar (para achar o que mora em cada região);
// hrefDe(x): para onde leva clicar numa criatura ou num lugar.
export function criarMapa({ h, regioes = [], itens = [], hrefDe = () => null }) {
  const n = ++instancia;
  const linhaDe = r => regioes.find(x => x.mapa === r.chave) || null;
  const nomeDe = r => linhaDe(r)?.nome || r.nome;

  const camadas = h('div', { class: 'sm-desenho' });
  camadas.innerHTML = svgTerra(n) + svgEspuma(n) + svgOndas() + svgRegioes(n, nomeDe);
  const camera = h('div', { class: 'sm-camera' },
    h('div', { class: 'sm-mar', 'aria-hidden': 'true' }, h('div', { class: 'sm-corrente' }), h('div', { class: 'sm-corrente sm-corrente-2' })),
    camadas,
    // A neblina que cerca a borda do mapa: o mundo acaba ali.
    h('div', { class: 'sm-limite', 'aria-hidden': 'true' }, h('div', { class: 'sm-limite-anel' }),
      h('div', { class: 'sm-limite-nuvens' }, h('div', { class: 'sm-limite-a' }), h('div', { class: 'sm-limite-b' }))));
  camera.querySelector('.sm-limite-anel').innerHTML = svgLimite(n);
  const palco = h('div', { class: 'sm-palco' }, camera);

  // ---------- O painel do lado ----------
  const fechar = h('button', { type: 'button', class: 'sm-fechar', 'aria-label': 'Fechar e afastar o mapa' }, '×');
  const conteudo = h('div', { class: 'sm-painel-dentro' });
  const painel = h('aside', { class: 'sm-painel', 'aria-hidden': 'true', 'aria-label': 'O que há nesta região' }, fechar, conteudo);
  const lista = (titulo, coisas, vazio, item) => h('section', { class: 'sm-secao' },
    h('h3', null, titulo),
    coisas.length ? h('ul', null, coisas.map(item)) : h('p', { class: 'sm-vazio' }, vazio));
  function preencher(r) {
    const linha = linhaDe(r);
    const de = tipo => (linha ? itens.filter(x => x.tipo === tipo && Number(x.lugar_id) === Number(linha.id)) : []);
    const ligacao = x => { const href = hrefDe(x); return href ? h('a', { href }, x.nome) : h('span', null, x.nome); };
    const paragrafos = String(linha?.texto || '').split(/\n\s*\n/).filter(t => t.trim());
    const lugares = de('lugar');
    conteudo.replaceChildren(...[
      h('p', { class: 'sm-painel-tipo' }, r.chave === 'jardim' ? 'Ilha do Sonhar' : 'Região do Sonhar'),
      h('h2', null, nomeDe(r)),
      paragrafos.length ? h('div', { class: 'sm-explica' }, paragrafos.map(t => h('p', null, t)))
        : h('p', { class: 'sm-vazio' }, 'Ainda não há uma explicação para este lugar.'),
      lista('Estruturas', de('estrutura'), 'Nenhuma estrutura anotada ainda.', x => h('li', null, ligacao(x), x.texto && h('span', { class: 'sm-nota' }, x.texto))),
      lugares.length > 0 && lista('Lugares', lugares, '', x => h('li', null, ligacao(x))),
      lista('Criaturas', de('criatura'), 'Nenhuma criatura vista aqui ainda.', x => h('li', null, ligacao(x),
        h('span', { class: `sm-natureza de-${x.natureza === 'pesadelo' ? 'pesadelo' : 'sonho'}` }, x.natureza === 'pesadelo' ? 'pesadelo' : 'sonho')))].filter(Boolean));
    conteudo.scrollTop = 0;
  }

  // ---------- A câmera ----------
  const raiz = h('div', { class: 'sm-mapa' }, palco, h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }), painel);
  let aberta = null;
  const deLado = () => matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches ? 'baixo' : 'lado';
  // Onde a câmera está sem zoom: a caixa do mapa na tela, sem a transformação.
  function base() {
    const p = palco.getBoundingClientRect();
    return { x: p.left + camera.offsetLeft - palco.scrollLeft, y: p.top + camera.offsetTop - palco.scrollTop, w: camera.offsetWidth, h: camera.offsetHeight };
  }
  function mirar(r) {
    if (!r) { camera.style.transform = ''; return; }
    const b = base(), s = b.w / W, c = caixaDe(r);
    const lado = deLado();
    const area = lado === 'lado'
      ? { x0: 0, x1: innerWidth - painel.offsetWidth - 24, y0: 0, y1: innerHeight }
      : { x0: 0, x1: innerWidth, y0: 56, y1: innerHeight - painel.offsetHeight };
    const aw = area.x1 - area.x0, ah = area.y1 - area.y0;
    const z = Math.max(1.3, Math.min(2.8, Math.min((aw * 0.86) / (c.w * s), (ah * 0.86) / (c.h * s))));
    const tx = (area.x0 + aw / 2) - b.x - z * c.x * s, ty = (area.y0 + ah / 2) - b.y - z * c.y * s;
    camera.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${z.toFixed(3)})`;
  }
  function abrir(chave) {
    const r = REGIOES.find(x => x.chave === chave);
    if (!r) return;
    aberta = r;
    preencher(r);
    raiz.classList.add('perto');
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.toggle('escolhida', g.dataset.chave === chave);
    painel.setAttribute('aria-hidden', 'false');
    mirar(r);
  }
  function afastar() {
    if (!aberta) return;
    aberta = null;
    raiz.classList.remove('perto');
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.remove('escolhida');
    painel.setAttribute('aria-hidden', 'true');
    mirar(null);
  }
  camadas.addEventListener('click', e => {
    const g = e.target.closest?.('.sm-regiao');
    if (g) { if (aberta?.chave === g.dataset.chave) afastar(); else abrir(g.dataset.chave); }
    else afastar();
  });
  camadas.addEventListener('keydown', e => {
    const g = e.target.closest?.('.sm-regiao');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrir(g.dataset.chave); }
  });
  palco.addEventListener('click', e => { if (e.target === palco || e.target.closest?.('.sm-mar, .sm-limite')) afastar(); });
  fechar.addEventListener('click', afastar);
  // Esc fecha o painel antes de sair do mapa.
  const teclaEsc = e => {
    if (!raiz.isConnected) { document.removeEventListener('keydown', teclaEsc, true); return; }
    if (e.key === 'Escape' && aberta) { e.preventDefault(); e.stopImmediatePropagation(); afastar(); }
  };
  document.addEventListener('keydown', teclaEsc, true);
  addEventListener('resize', () => { if (aberta && raiz.isConnected) mirar(aberta); });

  // Em tela em pé o mapa rola para os lados: começa na intersecção, entre as duas florestas.
  const centrar = () => {
    if (!palco.isConnected) { requestAnimationFrame(centrar); return; }
    const sobra = palco.scrollWidth - palco.clientWidth;
    if (sobra > 0) palco.scrollLeft = Math.max(0, Math.min(sobra, camera.offsetLeft + (CENTRO / W) * camera.offsetWidth - palco.clientWidth / 2));
  };
  requestAnimationFrame(centrar);
  return raiz;
}
