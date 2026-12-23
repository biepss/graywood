// O mapa do Sonhar (aba escondida, #sonhar/mapa), desenhado pelo esboço do usuário (fragmento 108), no jeito
// dos mapas do Inkarnate: terreno pintado com relevo, praia, água rasa clareando perto da costa e mar fundo.
// As regiões do esboço: o Jardim das Hespérides (1, a ilha), floresta (4), a intersecção com o chalé (3) e
// floresta (2). Cada uma é uma linha da tabela "sonhar" (tipo regiao, coluna mapa = a chave abaixo); o que mora
// nela (criaturas, estruturas, lugares) aponta para ela pelo lugar_id.
//
// O desenho é feito em camadas, para o mar se mexer sem refazer o terreno (que é pesado):
//   o mar (sonhomar.js, atrás), o terreno (uma imagem pronta, TERRENO), as demarcações e os nomes (SVG que responde ao
//   mouse) e a neblina que cerca a borda da tela.
// Clicar numa região aproxima a câmera dela e abre o painel ao lado com o que se sabe de lá.
// O mapa é maior que a tela (mais terra ao sul, onde fica o pântano): olha-se em volta arrastando com o mouse ou o
// dedo, nunca com a rodinha.

import { ligarMarENevoa } from './sonhomar.js?v=149';
import { IMAGEM, RETANGULO, PONTOS, retanguloNoMapa, criarMascara, pontoEm, animarIlha } from './sonhoilha.js?v=149';
import { IW, IH, prepararFloresta, carregarAgua, animarFloresta } from './sonhofloresta.js?v=149';
import { prepararPantano, carregarAguaDoPantano, animarPantano } from './sonhopantano.js?v=149';

// O mapa: 1600 de largura e 1360 de altura (os 900 de cima são o esboço; o resto é a terra que desce para o sul).
// A ilha de perto continua num quadro de 1600 × 900 (HQ), como a imagem dela foi montada.
const W = 1600, H = 1360, HQ = 900;
const K = W / 1152;          // o esboço tem 1152 × 648
let instancia = 0;           // os ids dos filtros mudam a cada mapa, para dois mapas na tela não se confundirem

const P = pts => pts.map(([x, y]) => [x * K, y * K]);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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

// ---------- A geografia (do esboço) ----------
// O litoral, ponto a ponto como no esboço (da esquerda para a direita); a terra fica embaixo dele.
const LITORAL = P([[-40, 262], [0, 256], [50, 250], [100, 240], [155, 227], [220, 218], [270, 223], [310, 224], [335, 234],
  [350, 254], [372, 263], [392, 276], [440, 276], [490, 290], [522, 294], [548, 304], [572, 320], [588, 346], [584, 378],
  [578, 410], [600, 432], [634, 452], [658, 478], [692, 500], [740, 505], [792, 506], [826, 520], [880, 537], [940, 546],
  [968, 534], [1002, 527], [1034, 532], [1056, 545], [1094, 558], [1122, 582], [1142, 612], [1160, 646], [1190, 700]]);
// A costa do sul (já em unidades do mapa): a terra desce passando da borda da direita e volta pelo sul até a
// esquerda, com o mar embaixo. As pontas ficam fora da tela.
const COSTA_SUL = [[1700, 1090], [1662, 1196], [1588, 1252], [1480, 1244], [1392, 1270], [1296, 1258], [1210, 1226], [1128, 1190],
  [1046, 1206], [962, 1176], [872, 1146], [790, 1164], [702, 1192], [608, 1178], [522, 1138], [432, 1116], [342, 1134], [252, 1168],
  [160, 1156], [70, 1126], [-20, 1138], [-100, 1118], [-160, 1060]];
const FUNDO = H + 70;
// As duas linhas tracejadas do esboço: entre a floresta 4 e a intersecção, e entre a intersecção e a floresta 2
// (descem até o mar do sul; o que passa da costa some, porque só se desenha sobre a terra).
const DIVISA_A = P([[350, 254], [362, 290], [363, 350], [345, 400], [335, 460], [355, 515], [375, 545], [370, 600], [372, 690], [360, 770], [372, 850], [366, FUNDO / K]]);
const DIVISA_B = P([[826, 520], [838, 548], [830, 575], [827, 605], [831, 635], [836, 700], [828, 770], [840, 850], [834, FUNDO / K]]);
// O Jardim das Hespérides: no esboço, um risco pequeno no alto à direita. No mapa ele é a própria imagem da ilha
// (a do Inkarnate), pequenininha; o contorno abaixo só serve para o toque e o realce, do tamanho dela.
const JARDIM = [878 * K, 84 * K];
const LARGURA_MINI = 120;
const MINI = retanguloNoMapa(JARDIM, LARGURA_MINI);
const CONTORNO_JARDIM = [[-46, 2], [-38, -14], [-18, -22], [6, -20], [26, -24], [44, -14], [50, 2], [40, 16], [18, 20], [-4, 24], [-28, 20], [-42, 12]]
  .map(([x, y]) => [JARDIM[0] + x * 1.22, JARDIM[1] + y * 1.3]);
// O pedaço da floresta da direita (a imagem do Inkarnate) também aparece no mapa, no meio da floresta-2, pequeno.
const MINI_FLORESTA = { x: 1222, y: 834 - (90 * IH) / IW, w: 180, h: (180 * IH) / IW };
// E o pântano, ainda na floresta-2, mais para baixo, logo abaixo do pedaço da floresta.
const MINI_PANTANO = { x: 1232, y: 948, w: 180, h: (180 * IH) / IW };
// Onde o mapa começa numa tela em pé: a intersecção (3), entre as duas florestas.
const CENTRO = 610 * K;

const costaAte = (de, ate) => LITORAL.filter(([x]) => x >= de - 0.01 && x <= ate + 0.01);
const [xA, xB] = [DIVISA_A[0][0], DIVISA_B[0][0]];
// As regiões: a chave (a coluna mapa no banco), o nome até o banco dar outro, a forma e onde vai o nome.
const REGIOES = [
  { chave: 'jardim', nome: 'Jardim das Hespérides', forma: CONTORNO_JARDIM, toque: 34, rotulo: [JARDIM[0], JARDIM[1] + 60], foco: [JARDIM[0], JARDIM[1] + 30, 340, 220] },
  { chave: 'floresta-4', nome: 'Floresta', forma: [...costaAte(-Infinity, xA), ...DIVISA_A.slice(1), [-100, FUNDO]], rotulo: P([[170, 420]])[0], foco: [...P([[190, 380]])[0], 520, 380] },
  { chave: 'intersecao', nome: 'A intersecção', forma: [...costaAte(xA, xB), ...DIVISA_B.slice(1), ...[...DIVISA_A].reverse().slice(0, -1)], rotulo: P([[520, 470]])[0], foco: [...P([[560, 440]])[0], 640, 420] },
  { chave: 'floresta-2', nome: 'Floresta', forma: [...costaAte(xB, Infinity), [1700, FUNDO], ...[...DIVISA_B].reverse().slice(0, -1)], rotulo: [1498, 852], foco: [...P([[1000, 610]])[0], 460, 330] },
  // o pântano fica dentro da floresta-2: a área dele é o próprio pedaço no mapa (vem depois, para ficar por cima)
  { chave: 'pantano', nome: 'O Pântano', dentro: 'floresta-2',
    forma: [[MINI_PANTANO.x + 14, MINI_PANTANO.y + 10], [MINI_PANTANO.x + MINI_PANTANO.w - 14, MINI_PANTANO.y + 10],
      [MINI_PANTANO.x + MINI_PANTANO.w - 14, MINI_PANTANO.y + MINI_PANTANO.h - 10], [MINI_PANTANO.x + 14, MINI_PANTANO.y + MINI_PANTANO.h - 10]],
    rotulo: [MINI_PANTANO.x + MINI_PANTANO.w / 2, MINI_PANTANO.y + MINI_PANTANO.h + 30],
    foco: [MINI_PANTANO.x + MINI_PANTANO.w / 2, MINI_PANTANO.y + MINI_PANTANO.h / 2, 440, 320] },
];
// Para onde a câmera olha em cada região (o centro e o tamanho do recorte): o miolo dela, com um pouco do mar.
const caixaDe = r => ({ x: r.foco[0], y: r.foco[1], w: r.foco[2], h: r.foco[3] });

// ---------- As camadas do desenho ----------
// a costa inteira: do oeste pelo norte até o leste, descendo e voltando pelo sul (fecha por fora da tela, à esquerda)
const caminhosDaCosta = () => ({ costa: suave([...LITORAL, ...COSTA_SUL], false), jardim: suave(CONTORNO_JARDIM) });
const filtroCosta = id => `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="11" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="r" scale="16" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;

// O terreno, parado: a terra pintada, a praia e o contorno (a água é o mar de sonhomar.js, por baixo).
export const desenhoDoTerreno = () => svgTerra('foto');   // para gerar a imagem pronta do terreno (veja TERRENO)
function svgTerra(n) {
  const { costa } = caminhosDaCosta();
  const terra = `${costa}Z`;
  const formas = `<path d="${terra}"/>`;   // (o Jardim é a imagem, à parte)
  const linhas = (largura, cor, opacidade, extra = '') =>
    `<g fill="none" stroke="${cor}" stroke-width="${largura}" stroke-linejoin="round" opacity="${opacidade}" ${extra}><path d="${costa}"/></g>`;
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
    <filter id="sm-borra-m-${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="sm-borra-p-${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4"/></filter>
  </defs>
  <g filter="url(#sm-costa-${n})">
    <g filter="url(#sm-terreno-${n})" fill="#000">${formas}</g>
    <g clip-path="url(#sm-so-terra-${n})">
      ${linhas(30, '#1d2a1b', '.4', `filter="url(#sm-borra-m-${n})"`)}
      ${linhas(9, '#d6c596', '.7', `filter="url(#sm-borra-p-${n})"`)}
    </g>
    ${linhas(1.6, '#2b2a22', '.75')}
  </g>
</svg>`;
}

// As demarcações e os nomes: a camada que o mouse toca.
function svgRegioes(n, nomeDe) {
  const { costa, jardim } = caminhosDaCosta();
  const terra = `${costa}Z`;
  const divisa = pts => `<path d="${suave(pts, false)}" class="sm-divisa-sombra"/><path d="${suave(pts, false)}" class="sm-divisa"/>`;
  const regioes = REGIOES.map(r => {
    const forma = r.chave === 'jardim' ? jardim : reta(r.forma);
    const toque = r.toque ? `<ellipse cx="${JARDIM[0]}" cy="${JARDIM[1] + 12}" rx="${r.toque * 2.4}" ry="${r.toque * 1.9}" class="sm-toque"/>` : '';
    return `<g class="sm-regiao" data-chave="${r.chave}" tabindex="0" role="button" aria-label="${esc(nomeDe(r))}">
      <path d="${forma}" class="sm-toque" ${r.chave === 'jardim' ? '' : `clip-path="url(#sm-so-terra-r-${n})"`}/>${toque}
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

// ---------- O terreno pronto ----------
// O terreno do mapa é uma imagem pronta (fundo/sonhar/terreno.webp, 3200 × 2720, mar transparente), tirada do desenho
// de svgTerra. Antes ele era o próprio SVG, mas os filtros dele são pesados: ao aproximar, o navegador redesenhava o
// terreno aos pedaços e o mar aparecia por baixo. A imagem também ensina ao mar onde está a costa exata.
// Para refazer a imagem (se a costa mudar): uma página com <link sonhar.css> e um <div> do tamanho da janela com
// desenhoDoTerreno() dentro, fotografada pelo Edge sem janela: --headless=new --disable-gpu
// --default-background-color=00000000 --window-size=3200,2720 --screenshot; e depois convertida para webp.
export const TERRENO = './fundo/sonhar/terreno.webp?v=149';

// ---------- O movimento ----------
// Tudo que anda (a câmera, a ilha e os pedaços de perto voando) anda por aqui, quadro a quadro, no mesmo passo em que
// o mar é desenhado (o mar chama passo() antes de se desenhar). Com as animações do CSS, a terra andava por conta
// própria e o mar vinha atrás, um quadro desencontrado: dava para ver que ele estava por baixo.
function curvaBezier(x1, y1, x2, y2) {
  const B = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return x => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 22; i++) { t = (lo + hi) / 2; if (B(t, x1, x2) < x) lo = t; else hi = t; }
    return B(t, y1, y2);
  };
}
const SUAVE = curvaBezier(0.62, 0, 0.2, 1);
const DURACAO = 1600;
const CHEIO = { x: 0, y: 0, s: 1 };
const comoTransform = v => `translate(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px) scale(${v.s.toFixed(5)})`;

// ---------- O mapa ----------
// regioes: as linhas tipo regiao do banco; itens: todo o Sonhar (para achar o que mora em cada região);
// hrefDe(x): para onde leva clicar numa criatura ou num lugar; aoMudar(aberto): avisa quando uma região abre ou
// fecha (o Sonhar mostra então o "voltar" no alto). O elemento devolvido tem .voltar(): um passo para trás.
// entrar(x, ponto): uma região do banco que tem um lugar com mapa "porta-<região>" (ex.: o Vale Verde, porta-floresta-4) não abre o
// painel: a câmera vai até ela e o lugar se abre em tela cheia, rasgando de onde se clicou.
export function criarMapa({ h, regioes = [], itens = [], hrefDe = () => null, aoMudar = () => {}, entrar = null }) {
  const n = ++instancia;
  // (o pântano não é uma região no banco: é o lugar "O Pântano", que tem mapa = 'pantano')
  const linhaDe = r => regioes.find(x => x.mapa === r.chave) || itens.find(x => x.mapa === r.chave) || null;
  const nomeDe = r => linhaDe(r)?.nome || r.nome;
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const camadas = h('div', { class: 'sm-desenho' });
  camadas.innerHTML = svgRegioes(n, nomeDe);
  const terreno = h('img', { class: 'sm-camada sm-terreno', src: TERRENO, alt: '', draggable: 'false', decoding: 'async' });
  // se a imagem não vier, o terreno volta a ser desenhado na hora
  terreno.addEventListener('error', () => { const t = h('div'); t.innerHTML = svgTerra(n); terreno.replaceWith(t.firstElementChild); }, { once: true });
  camadas.prepend(terreno);
  // a ilhota do Jardim: a imagem da ilha, pequena, entre o terreno e as demarcações
  const pct = (v, total) => `${((v / total) * 100).toFixed(3)}%`;
  const mini = h('img', { class: 'sm-ilha-mini', src: IMAGEM, alt: '', draggable: 'false', decoding: 'async',
    style: `left:${pct(MINI.x, W)};top:${pct(MINI.y, H)};width:${pct(MINI.w, W)}` });
  camadas.insertBefore(mini, camadas.querySelector('.sm-regioes'));
  // (os pedaços da floresta e do pântano entram aqui também, mais abaixo, em criarPedaco)
  // O mapa cobre a tela inteira e sobra para os lados ou para baixo; a câmera é o que se move ao arrastar e ao aproximar.
  const camera = h('div', { class: 'sm-camera', style: `aspect-ratio:${W} / ${H}` }, camadas);
  const palco = h('div', { class: 'sm-palco' }, camera);
  // O mar, atrás de tudo, e a névoa só na beirada da tela, na frente do mapa (sonhomar.js).
  const telaMar = h('canvas', { class: 'sm-agua', 'aria-hidden': 'true' });
  const telaNevoa = h('canvas', { class: 'sm-nevoa', 'aria-hidden': 'true' });

  // ---------- O motor do movimento ----------
  const andando = new Map();
  let laco = 0;
  function andar(chave, de, para, aplicar, fim) {
    andando.set(chave, { de: { ...de }, para, aplicar, fim, t0: performance.now(), dur: parado ? 1 : DURACAO });
    if (!laco) laco = requestAnimationFrame(rodar);
  }
  function passo(agora = performance.now()) {
    for (const [chave, a] of andando) {
      const f = Math.min(1, Math.max(0, (agora - a.t0) / a.dur)), e = SUAVE(f);
      a.aplicar({ x: a.de.x + (a.para.x - a.de.x) * e, y: a.de.y + (a.para.y - a.de.y) * e, s: a.de.s + (a.para.s - a.de.s) * e });
      if (f >= 1) { andando.delete(chave); a.fim?.(); }
    }
  }
  function rodar(agora) { laco = 0; passo(agora); if (andando.size && raiz.isConnected) laco = requestAnimationFrame(rodar); }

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
      h('p', { class: 'sm-painel-tipo' }, r.chave === 'jardim' ? 'Ilha do Sonhar' : r.dentro ? 'Na floresta do leste' : 'Região do Sonhar'),
      h('h2', null, nomeDe(r)),
      paragrafos.length ? h('div', { class: 'sm-explica' }, paragrafos.map(t => h('p', null, t)))
        : h('p', { class: 'sm-vazio' }, 'Ainda não há uma explicação para este lugar.'),
      lista('Estruturas', de('estrutura'), 'Nenhuma estrutura anotada ainda.', x => h('li', null,
        // uma estrutura que tem lugar no desenho da ilha leva até ela
        PONTOS.some(p => p.chave === x.mapa) ? h('button', { type: 'button', class: 'sm-ir-ponto', 'data-ponto': x.mapa }, x.nome) : ligacao(x),
        x.texto && h('span', { class: 'sm-nota' }, x.texto))),
      lugares.length > 0 && lista('Lugares', lugares, '', x => h('li', null, ligacao(x))),
      lista('Criaturas', de('criatura'), 'Nenhuma criatura vista aqui ainda.', x => h('li', null, ligacao(x),
        h('span', { class: `sm-natureza de-${x.natureza === 'pesadelo' ? 'pesadelo' : 'sonho'}` }, x.natureza === 'pesadelo' ? 'pesadelo' : 'sonho')))].filter(Boolean));
    conteudo.scrollTop = 0;
  }
  // Um ponto da ilha (a árvore, o lago): o que se sabe dele e o que vive ali, com a volta para a região.
  function preencherPonto(p) {
    const linha = itens.find(x => x.mapa === p.chave) || null;
    const paragrafos = String(linha?.texto || '').split(/\n\s*\n/).filter(t => t.trim());
    const daqui = linha ? itens.filter(x => x.tipo === 'criatura' && Number(x.lugar_id) === Number(linha.id)) : [];
    const ligacao = x => { const href = hrefDe(x); return href ? h('a', { href }, x.nome) : h('span', null, x.nome); };
    conteudo.replaceChildren(...[
      h('button', { type: 'button', class: 'sm-voltar' }, `← ${aberta ? nomeDe(aberta) : 'Voltar'}`),
      h('p', { class: 'sm-painel-tipo' }, aberta ? nomeDe(aberta) : 'Ilha do Sonhar'),
      h('h2', null, linha?.nome || p.nome),
      paragrafos.length ? h('div', { class: 'sm-explica' }, paragrafos.map(t => h('p', null, t)))
        : h('p', { class: 'sm-vazio' }, 'Ainda não há nada anotado sobre este lugar.'),
      daqui.length > 0 && lista('Criaturas', daqui, '', x => h('li', null, ligacao(x)))].filter(Boolean));
    conteudo.scrollTop = 0;
  }
  conteudo.addEventListener('click', e => {
    const ir = e.target.closest?.('[data-ponto]');
    if (ir) { escolherPonto(PONTOS.find(p => p.chave === ir.dataset.ponto)); return; }
    if (e.target.closest?.('.sm-voltar') && aberta) { pontoEscolhido = null; preencher(aberta); }
  });

  // ---------- A câmera ----------
  let aberta = null, cam = { ...CHEIO }, olhar = null;
  const entre = (v, a, b) => Math.min(Math.max(v, a), b);
  const deLado = () => matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches ? 'baixo' : 'lado';
  const porCamera = v => { cam = v; camera.style.transform = comoTransform(v); };
  // Onde a câmera está sem zoom e sem arrastar: a caixa do mapa na tela, sem a transformação.
  function base() {
    const p = palco.getBoundingClientRect();
    return { x: p.left + camera.offsetLeft, y: p.top + camera.offsetTop, w: camera.offsetWidth, h: camera.offsetHeight };
  }
  // Um retângulo do mapa (em unidades do desenho) na tela, com a câmera em v.
  function naTela(ret, v = cam) {
    const b = base(), k = b.w / W;
    return { left: b.x + v.x + v.s * ret.x * k, top: b.y + v.y + v.s * ret.y * k, width: v.s * ret.w * k };
  }
  // A câmera parada onde o mapa foi arrastado (sempre cobrindo a tela).
  function prenderOlhar() {
    olhar.x = entre(olhar.x, Math.min(0, palco.clientWidth - camera.offsetWidth), 0);
    olhar.y = entre(olhar.y, Math.min(0, palco.clientHeight - camera.offsetHeight), 0);
  }
  const camLivre = () => (olhar ? { x: olhar.x, y: olhar.y, s: 1 } : { ...CHEIO });
  // Para onde a câmera vai para mostrar uma região (o miolo dela, sem passar da beira do mapa).
  function alvoDe(r) {
    const b = base(), k = b.w / W, c = caixaDe(r);
    const area = deLado() === 'lado'
      ? { x0: 0, x1: innerWidth - painel.offsetWidth - 24, y0: 0, y1: innerHeight }
      : { x0: 0, x1: innerWidth, y0: 56, y1: innerHeight - painel.offsetHeight };
    const aw = area.x1 - area.x0, ah = area.y1 - area.y0;
    const s = Math.max(1.3, Math.min(2.8, Math.min((aw * 0.86) / (c.w * k), (ah * 0.86) / (c.h * k))));
    const p = palco.getBoundingClientRect();
    return {
      x: entre((area.x0 + aw / 2) - b.x - s * c.x * k, p.right - b.x - s * b.w, p.left - b.x),
      y: entre((area.y0 + ah / 2) - b.y - s * c.y * k, p.bottom - b.y - s * b.h, p.top - b.y), s };
  }
  // A câmera que põe um retângulo do mapa (ret) exatamente sobre F, um retângulo na tela: é como ela acompanha a ilha
  // (ou o pedaço) que cresce até a tela de perto, os dois juntos o caminho todo.
  function alinhada(ret, F) {
    const b = base(), k = b.w / W, s = F.width / (ret.w * k);
    return { x: F.left - b.x - s * ret.x * k, y: F.top - b.y - s * ret.y * k, s };
  }
  function mirar(r, jaJa = false) {
    const alvo = !r ? camLivre() : PERTO[r.chave] ? PERTO[r.chave].alvo() : alvoDe(r);
    if (jaJa) { andando.delete('camera'); porCamera(alvo); } else andar('camera', cam, alvo, porCamera);
  }
  // Onde começa: a faixa do esboço (os 900 de cima) no meio da tela, como antes; numa tela em pé, na intersecção,
  // entre as duas florestas.
  function comecarOlhar() {
    if (!palco.isConnected || !palco.clientWidth) { requestAnimationFrame(comecarOlhar); return; }
    const cw = camera.offsetWidth, pw = palco.clientWidth, ph = palco.clientHeight;
    const emPe = matchMedia('(max-aspect-ratio: 1/1)').matches;
    olhar = { x: emPe ? pw / 2 - (CENTRO / W) * cw : (pw - cw) / 2, y: (ph - (cw * HQ) / W) / 2 };
    prenderOlhar();
    if (!aberta) porCamera(camLivre());
  }
  requestAnimationFrame(comecarOlhar);

  // A transformação de um quadro de perto que põe a imagem dele exatamente sobre S (um retângulo na tela).
  // ix, iy, iw: onde a imagem fica dentro do quadro (em pixels, com o quadro parado).
  function sobre(S, quadro, ix, iy, iw) {
    const R = raiz.getBoundingClientRect(), s = S.width / iw;
    return { x: S.left - R.left - quadro.offsetLeft - s * ix, y: S.top - R.top - quadro.offsetTop - s * iy, s };
  }

  // ---------- O Jardim das Hespérides de perto (sonhoilha.js) ----------
  // Uma aproximação só (v129, pedido do usuário): no clique, a ilha de perto (já animada) aparece exatamente sobre a
  // ilhota, que é a mesma imagem, e cresce até a tela de perto; a câmera do mapa vai junto, presa a ela, então o mapa e
  // o mar em volta crescem do mesmo jeito. Só quando chega, o mar da ilha (com as ondas batendo na costa dela) entra
  // devagar no lugar do mar do mapa. Na volta, o mesmo caminho ao contrário.
  // Por cima da imagem: as folhas caindo; por cima da hora azul: a luz da árvore dourada, os brilhos e o realce dos
  // pontos clicáveis.
  const fotoIlha = h('img', { class: 'sm-ilha-foto', src: IMAGEM, alt: '', draggable: 'false', decoding: 'async',
    style: `left:${pct(RETANGULO.x, W)};top:${pct(RETANGULO.y, HQ)};width:${pct(RETANGULO.w, W)}` });
  const telaFolhas = h('canvas', { class: 'sm-ilha-vida', 'aria-hidden': 'true' });
  const telaLuz = h('canvas', { class: 'sm-ilha-vida', 'aria-hidden': 'true' });
  const quadroIlha = h('div', { class: 'sm-ilha-quadro' }, fotoIlha, telaFolhas);
  const quadroLuz = h('div', { class: 'sm-ilha-quadro' }, telaLuz);
  const telaMarIlha = h('canvas', { class: 'sm-agua', 'aria-hidden': 'true' });
  const ilha = h('div', { class: 'sm-ilha', 'aria-label': 'O Jardim das Hespérides de perto' }, telaMarIlha, quadroIlha);
  const ilhaLuz = h('div', { class: 'sm-ilha-luz', 'aria-hidden': 'true' }, quadroLuz);
  // a imagem carregada uma vez: para o mar saber onde há terra e para as folhas saberem se caíram na água
  const imgIlha = new Image();
  imgIlha.src = IMAGEM;
  const pronta = imgIlha.decode().then(() => true, () => false);
  let emTerra = () => true;
  let ilhaVisivel = false, ilhaCheia = false, pontoSob = null, pontoEscolhido = null, ilhaAgora = { ...CHEIO }, esperaIlha = 0;
  const porIlha = v => { ilhaAgora = v; quadroIlha.style.transform = quadroLuz.style.transform = comoTransform(v); };
  // onde a imagem da ilha fica dentro do quadro (parado) e onde ela fica na tela quando a ilha está de perto
  const ilhaNoQuadro = () => {
    const qw = quadroIlha.offsetWidth, qh = quadroIlha.offsetHeight;
    return [(RETANGULO.x / W) * qw, (RETANGULO.y / HQ) * qh, (RETANGULO.w / W) * qw];
  };
  const ilhaSobre = S => sobre(S, quadroIlha, ...ilhaNoQuadro());
  function ilhaDePerto() {
    const R = raiz.getBoundingClientRect(), [ix, iy, iw] = ilhaNoQuadro();
    return { left: R.left + quadroIlha.offsetLeft + ix, top: R.top + quadroIlha.offsetTop + iy, width: iw };
  }
  const ILHA = {
    alvo: () => alinhada(MINI, ilhaDePerto()),
    cheio: () => ilhaCheia,
    aberto: () => raiz.classList.contains('na-ilha'),
    mostrar(sim) {
      clearTimeout(esperaIlha);
      if (sim) {
        if (!raiz.classList.contains('na-ilha')) porIlha(ilhaSobre(mini.getBoundingClientRect()));
        ilhaVisivel = true;
        raiz.classList.add('na-ilha');
        andar('ilha', ilhaAgora, CHEIO, porIlha, () => {
          raiz.classList.add('ilha-assentada');
          esperaIlha = setTimeout(() => { ilhaCheia = true; }, 550);
        });
      } else {
        ilhaCheia = false;
        raiz.classList.remove('ilha-assentada');
        if (!raiz.classList.contains('na-ilha')) return;
        andar('ilha', ilhaAgora, ilhaSobre(naTela(MINI, camLivre())), porIlha, () => { raiz.classList.remove('na-ilha'); ilhaVisivel = false; });
      }
    },
  };
  function escolherPonto(p) {
    if (!p) return;
    pontoEscolhido = p;
    preencherPonto(p);
  }
  const naIlha = e => {
    const q = quadroIlha.getBoundingClientRect();
    return [((e.clientX - q.left) / q.width) * W, ((e.clientY - q.top) / q.height) * HQ];
  };
  ilha.addEventListener('click', e => {
    // um ponto abre o que se sabe dele; o mar em volta afasta; o resto da ilha não faz nada
    const [x, y] = naIlha(e), p = pontoEm(x, y);
    if (p) escolherPonto(p);
    else if (!emTerra(x, y)) afastar();
  });
  ilha.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const [x, y] = naIlha(e);
    pontoSob = pontoEm(x, y);
    ilha.classList.toggle('sobre-ponto', !!pontoSob);
  });
  ilha.addEventListener('pointerleave', () => { pontoSob = null; ilha.classList.remove('sobre-ponto'); });

  // ---------- Os pedaços de perto: a floresta da direita (sonhofloresta.js) e o pântano (sonhopantano.js) ----------
  // Cada um aparece no mapa, pequeno, com as bordas sumindo no terreno. Ao abrir a região dele, o pedaço cresce do
  // lugar dele no mapa até a tela de perto (uma aproximação só, como o Jardim), cercado de névoa (a mata continua para
  // os lados) e de um fundo borrado dele mesmo. Não há pontos para clicar dentro deles.
  function criarPedaco({ nome, rotulo, ret, preparar, carregarAgua: agua, animar }) {
    const miniPedaco = h('canvas', { class: `sm-pedaco-mini de-${nome}`, 'aria-hidden': 'true',
      style: `left:${pct(ret.x, W)};top:${pct(ret.y, H)};width:${pct(ret.w, W)};height:${pct(ret.h, H)}` });
    camadas.insertBefore(miniPedaco, camadas.querySelector('.sm-regioes'));
    const foto = h('canvas', { class: 'sm-pedaco-foto', 'aria-hidden': 'true' });
    const fundo = h('canvas', { class: 'sm-pedaco-fundo', 'aria-hidden': 'true' });
    const vida = h('canvas', { class: 'sm-ilha-vida', 'aria-hidden': 'true' });
    const quadro = h('div', { class: 'sm-pedaco-quadro' }, foto, vida);
    const telaNevoaPerto = h('canvas', { class: 'sm-pedaco-nevoa', 'aria-hidden': 'true' });
    const camada = h('div', { class: `sm-pedaco de-${nome}`, 'aria-label': rotulo }, fundo, quadro, telaNevoaPerto);
    let visivel = false, cheio = false, ligado = false, pronto = null, agora = { ...CHEIO }, espera = 0;
    // preparado logo que o mapa abre, para já aparecer no mapa e estar pronto no clique
    const prepararJa = () => (pronto ||= preparar(foto, fundo, miniPedaco));
    const por = v => { agora = v; quadro.style.transform = comoTransform(v); };
    const pedacoSobre = S => sobre(S, quadro, 0, 0, quadro.offsetWidth);
    function dePerto() {
      const R = raiz.getBoundingClientRect();
      return { left: R.left + quadro.offsetLeft, top: R.top + quadro.offsetTop, width: quadro.offsetWidth };
    }
    // como a ilha: o pedaço sai de onde está no mapa e cresce com a câmera presa a ele; a mata borrada e a névoa em
    // volta só entram quando ele chega
    function mostrar(sim) {
      clearTimeout(espera);
      if (sim) {
        if (!ligado) {
          ligado = true;
          prepararJa();
          agua().then(a => animar({ telaPerto: vida, telaNevoa: telaNevoaPerto, quadro, camada, raiz, agua: a, ativo: () => visivel }));
        }
        if (!camada.classList.contains('aberto')) por(pedacoSobre(miniPedaco.getBoundingClientRect()));
        visivel = true;
        camada.classList.add('aberto');
        andar(nome, agora, CHEIO, por, () => {
          camada.classList.add('assentado');
          espera = setTimeout(() => { cheio = true; }, 550);
        });
      } else {
        cheio = false;
        camada.classList.remove('assentado');
        if (!camada.classList.contains('aberto')) return;
        andar(nome, agora, pedacoSobre(naTela(ret, camLivre())), por, () => { camada.classList.remove('aberto'); visivel = false; });
      }
    }
    camada.addEventListener('click', e => {
      // fora do pedaço (na névoa e na mata borrada) afasta; dentro dele, nada
      const q = quadro.getBoundingClientRect();
      if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom) afastar();
    });
    return { camada, preparar: prepararJa, mostrar, alvo: () => alinhada(ret, dePerto()), cheio: () => cheio,
      aberto: () => camada.classList.contains('aberto') };
  }
  const PEDACOS = {
    'floresta-2': criarPedaco({ nome: 'floresta', rotulo: 'Um pedaço da floresta do leste, de perto', ret: MINI_FLORESTA,
      preparar: prepararFloresta, carregarAgua: () => carregarAgua(), animar: animarFloresta }),
    pantano: criarPedaco({ nome: 'pantano', rotulo: 'O pântano, de perto', ret: MINI_PANTANO,
      preparar: prepararPantano, carregarAgua: carregarAguaDoPantano, animar: animarPantano }),
  };
  const pedacos = Object.values(PEDACOS);
  // o que tem tela de perto, pela chave da região
  const PERTO = { jardim: ILHA, ...PEDACOS };

  const raiz = h('div', { class: 'sm-mapa' }, telaMar, palco, ilha, ...pedacos.map(p => p.camada), telaNevoa,
    h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }), ilhaLuz, painel);
  const { costa, jardim } = caminhosDaCosta();
  const terraFirme = `${costa}Z`;
  // a imagem do terreno, carregada uma vez também para o mar (a costa dele vem dela, com cada curva do desenho)
  const imgTerreno = new Image();
  imgTerreno.src = TERRENO;
  const terrenoPronto = imgTerreno.decode().then(() => true, () => false);
  requestAnimationFrame(function ligar() {
    if (!raiz.isConnected) { requestAnimationFrame(ligar); return; }
    for (const p of pedacos) p.preparar();   // já aparecem no mapa
    Promise.all([pronta, terrenoPronto]).then(([ok, temTerreno]) => {
      if (!raiz.isConnected) return;
      // o mar do mapa grande (a costa e a ilhota) e o mar da ilha de perto (parado até ela aparecer)
      const caminhos = temTerreno ? [] : [terraFirme], imagens = temTerreno ? [{ img: imgTerreno, x: 0, y: 0, w: W, h: H }] : [];
      if (ok) imagens.push({ img: imgIlha, ...MINI }); else caminhos.push(jardim);
      if (!ligarMarENevoa({ telaMar, telaNevoa, mapa: camera, raiz, caminhos, imagens, W, H, antes: passo,
        ativo: () => !ilhaCheia && !pedacos.some(p => p.cheio()) })) raiz.classList.add('sem-webgl');
      if (!ok) return;
      emTerra = criarMascara(imgIlha);
      // o mar da ilha de perto tem ondas do tamanho da ilha grande (na escala do mapa ficavam enormes e o mar parecia parado)
      ligarMarENevoa({ telaMar: telaMarIlha, mapa: quadroIlha, raiz, caminhos: [], imagens: [{ img: imgIlha, ...RETANGULO }], W, H: HQ, antes: passo,
        ativo: () => ilhaVisivel });
      animarIlha({ telaBaixo: telaFolhas, telaCima: telaLuz, quadro: quadroIlha, raiz, emTerra: (x, y) => emTerra(x, y), ativo: () => ilhaVisivel,
        realce: () => {
          const p = pontoSob || pontoEscolhido;
          return p ? { ponto: p, nome: itens.find(x => x.mapa === p.chave)?.nome || p.nome } : null;
        } });
    });
  });

  // ---------- Abrir e fechar uma região ----------
  function abrir(chave) {
    const r = REGIOES.find(x => x.chave === chave);
    if (!r) return;
    aberta = r;
    pontoEscolhido = null;
    preencher(r);
    raiz.classList.add('perto');
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.toggle('escolhida', g.dataset.chave === chave);
    painel.setAttribute('aria-hidden', 'false');
    // a partida da ilha (ou do pedaço) é tirada antes de a câmera andar, para sair exatamente de onde está agora
    for (const [k, p] of Object.entries(PERTO)) p.mostrar(k === chave);
    mirar(r);
    aoMudar(true);
  }
  function afastar() {
    if (!aberta) return;
    aberta = null;
    pontoEscolhido = null;
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.remove('escolhida');
    painel.setAttribute('aria-hidden', 'true');
    // tudo junto: a câmera volta para onde o mapa estava e o que estava de perto encolhe até o lugar dele no mapa
    for (const p of Object.values(PERTO)) p.mostrar(false);
    raiz.classList.remove('perto');
    mirar(null);
    aoMudar(false);
  }
  // Um passo para trás: de um ponto da ilha volta para a ilha; de uma região, volta para o mapa.
  raiz.voltar = () => {
    if (aberta && pontoEscolhido) { pontoEscolhido = null; preencher(aberta); }
    else afastar();
  };
  // A região que é uma porta: um lugar com mapa = "porta-<região>" (o "mapa" não se repete no banco). Só as regiões
  // do banco; o pântano, que é um lugar, continua abrindo o painel.
  const entradaDe = chave => (entrar && regioes.some(x => x.mapa === chave)
    ? itens.find(x => x.tipo === 'lugar' && x.mapa === `porta-${chave}`) || null : null);
  let entrando = false;
  function entrarNa(chave, ponto) {
    const x = entradaDe(chave), r = REGIOES.find(o => o.chave === chave);
    if (!x || !r || entrando) return false;
    entrando = true;
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.toggle('escolhida', g.dataset.chave === chave);
    mirar(r);
    setTimeout(() => { entrando = false; if (raiz.isConnected) entrar(x, ponto); }, parado ? 0 : DURACAO * 0.7);
    return true;
  }
  camadas.addEventListener('click', e => {
    const g = e.target.closest?.('.sm-regiao');
    if (g && !aberta && entrarNa(g.dataset.chave, { x: e.clientX, y: e.clientY })) return;
    if (g) { if (aberta?.chave === g.dataset.chave) afastar(); else abrir(g.dataset.chave); }
    else afastar();
  });
  camadas.addEventListener('keydown', e => {
    const g = e.target.closest?.('.sm-regiao');
    if (g && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const ret = g.getBoundingClientRect();
      if (!entrarNa(g.dataset.chave, { x: ret.left + ret.width / 2, y: ret.top + ret.height / 2 })) abrir(g.dataset.chave);
    }
  });
  palco.addEventListener('click', e => { if (e.target === palco) afastar(); });
  fechar.addEventListener('click', afastar);

  // ---------- Arrastar para olhar ----------
  // Segurar e puxar (mouse ou dedo) move o mapa; a rodinha não faz nada. Só depois de andar uns pixels conta como
  // arrastar, e aí o clique que vem ao soltar não abre a região onde o mouse parou.
  let puxando = null, acabouDeArrastar = false;
  palco.addEventListener('pointerdown', e => {
    if (aberta || !olhar || (e.pointerType === 'mouse' && e.button !== 0)) return;
    puxando = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: olhar.x, oy: olhar.y, andou: false };
  });
  palco.addEventListener('pointermove', e => {
    if (!puxando || e.pointerId !== puxando.id) return;
    const dx = e.clientX - puxando.x, dy = e.clientY - puxando.y;
    if (!puxando.andou) {
      if (Math.hypot(dx, dy) < 6) return;
      puxando.andou = true;
      try { palco.setPointerCapture(e.pointerId); } catch { /* o dedo já saiu */ }
      raiz.classList.add('arrastando');
      andando.delete('camera');
    }
    olhar.x = puxando.ox + dx; olhar.y = puxando.oy + dy;
    prenderOlhar(); porCamera(camLivre());
  });
  const soltar = e => {
    if (!puxando || e.pointerId !== puxando.id) return;
    if (puxando.andou) { acabouDeArrastar = true; setTimeout(() => { acabouDeArrastar = false; }, 0); }
    puxando = null;
    raiz.classList.remove('arrastando');
  };
  palco.addEventListener('pointerup', soltar);
  palco.addEventListener('pointercancel', soltar);
  raiz.addEventListener('click', e => { if (acabouDeArrastar) { acabouDeArrastar = false; e.preventDefault(); e.stopPropagation(); } }, true);
  palco.addEventListener('wheel', e => e.preventDefault(), { passive: false });
  palco.addEventListener('dragstart', e => e.preventDefault());

  // Esc dá um passo para trás antes de sair do mapa.
  const teclaEsc = e => {
    if (!raiz.isConnected) { document.removeEventListener('keydown', teclaEsc, true); return; }
    if (e.key === 'Escape' && aberta) { e.preventDefault(); e.stopImmediatePropagation(); raiz.voltar(); }
  };
  document.addEventListener('keydown', teclaEsc, true);
  addEventListener('resize', () => {
    if (!raiz.isConnected || !olhar) return;
    prenderOlhar();
    mirar(aberta, true);
    if (raiz.classList.contains('na-ilha')) { andando.delete('ilha'); porIlha(CHEIO); }
  });
  return raiz;
}
