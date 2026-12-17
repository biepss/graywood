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

import { ligarMarENevoa } from './sonhomar.js?v=126';
import { IMAGEM, RETANGULO, PONTOS, retanguloNoMapa, criarMascara, pontoEm, animarIlha } from './sonhoilha.js?v=126';
import { IW, IH, prepararFloresta, carregarAgua, animarFloresta } from './sonhofloresta.js?v=126';

const W = 1600, H = 900;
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
const FUNDO = 700 * K;
// As duas linhas tracejadas do esboço: entre a floresta 4 e a intersecção, e entre a intersecção e a floresta 2.
const DIVISA_A = P([[350, 254], [362, 290], [363, 350], [345, 400], [335, 460], [355, 515], [375, 545], [370, 600], [372, 700]]);
const DIVISA_B = P([[826, 520], [838, 548], [830, 575], [827, 605], [831, 635], [836, 700]]);
// O Jardim das Hespérides: no esboço, um risco pequeno no alto à direita. No mapa ele é a própria imagem da ilha
// (a do Inkarnate), pequenininha; o contorno abaixo só serve para o toque e o realce, do tamanho dela.
const JARDIM = [878 * K, 84 * K];
const LARGURA_MINI = 120;
const MINI = retanguloNoMapa(JARDIM, LARGURA_MINI);
const CONTORNO_JARDIM = [[-46, 2], [-38, -14], [-18, -22], [6, -20], [26, -24], [44, -14], [50, 2], [40, 16], [18, 20], [-4, 24], [-28, 20], [-42, 12]]
  .map(([x, y]) => [JARDIM[0] + x * 1.22, JARDIM[1] + y * 1.3]);
// O pedaço da floresta da direita (a imagem do Inkarnate) também aparece no mapa, no meio da floresta-2, pequeno.
const MINI_FLORESTA = { x: 1222, y: 834 - (90 * IH) / IW, w: 180, h: (180 * IH) / IW };
// Onde o mapa começa numa tela em pé: a intersecção (3), entre as duas florestas.
const CENTRO = 610 * K;

const costaAte = (de, ate) => LITORAL.filter(([x]) => x >= de - 0.01 && x <= ate + 0.01);
const [xA, xB] = [DIVISA_A[0][0], DIVISA_B[0][0]];
// As regiões: a chave (a coluna mapa no banco), o nome até o banco dar outro, a forma e onde vai o nome.
const REGIOES = [
  { chave: 'jardim', nome: 'Jardim das Hespérides', forma: CONTORNO_JARDIM, toque: 34, rotulo: [JARDIM[0], JARDIM[1] + 60], foco: [JARDIM[0], JARDIM[1] + 30, 340, 220] },
  { chave: 'floresta-4', nome: 'Floresta', forma: [...costaAte(-Infinity, xA), ...DIVISA_A.slice(1), [-100, FUNDO]], rotulo: P([[170, 420]])[0], foco: [...P([[190, 380]])[0], 520, 380] },
  { chave: 'intersecao', nome: 'A intersecção', forma: [...costaAte(xA, xB), ...DIVISA_B.slice(1), ...[...DIVISA_A].reverse().slice(0, -1)], rotulo: P([[520, 470]])[0], foco: [...P([[560, 440]])[0], 640, 420] },
  { chave: 'floresta-2', nome: 'Floresta', forma: [...costaAte(xB, Infinity), ...[...DIVISA_B].reverse().slice(0, -1)], rotulo: [1498, 852], foco: [...P([[1000, 610]])[0], 460, 330] },
];
// Para onde a câmera olha em cada região (o centro e o tamanho do recorte): o miolo dela, com um pouco do mar.
const caixaDe = r => ({ x: r.foco[0], y: r.foco[1], w: r.foco[2], h: r.foco[3] });

// ---------- As camadas do desenho ----------
const caminhosDaCosta = () => ({ costa: suave(LITORAL, false), jardim: suave(CONTORNO_JARDIM) });
const filtroCosta = id => `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="11" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="r" scale="16" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;

// O terreno, parado: a terra pintada, a praia e o contorno (a água é o mar de sonhomar.js, por baixo).
function svgTerra(n) {
  const { costa } = caminhosDaCosta();
  const terra = `${costa}L1700 ${FUNDO.toFixed(0)}L-100 ${FUNDO.toFixed(0)}Z`;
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

// ---------- O mapa ----------
// regioes: as linhas tipo regiao do banco; itens: todo o Sonhar (para achar o que mora em cada região);
// hrefDe(x): para onde leva clicar numa criatura ou num lugar.
export function criarMapa({ h, regioes = [], itens = [], hrefDe = () => null }) {
  const n = ++instancia;
  const linhaDe = r => regioes.find(x => x.mapa === r.chave) || null;
  const nomeDe = r => linhaDe(r)?.nome || r.nome;

  const camadas = h('div', { class: 'sm-desenho' });
  camadas.innerHTML = svgTerra(n) + svgRegioes(n, nomeDe);
  // a ilhota do Jardim: a imagem da ilha, pequena, entre o terreno e as demarcações
  const pct = (v, total) => `${((v / total) * 100).toFixed(3)}%`;
  const mini = h('img', { class: 'sm-ilha-mini', src: IMAGEM, alt: '', draggable: 'false', decoding: 'async',
    style: `left:${pct(MINI.x, W)};top:${pct(MINI.y, H)};width:${pct(MINI.w, W)}` });
  camadas.insertBefore(mini, camadas.querySelector('.sm-regioes'));
  // e o pedaço da floresta da direita (desenhado quando a imagem carrega, com as bordas sumindo no terreno)
  const miniFloresta = h('canvas', { class: 'sm-floresta-mini', 'aria-hidden': 'true',
    style: `left:${pct(MINI_FLORESTA.x, W)};top:${pct(MINI_FLORESTA.y, H)};width:${pct(MINI_FLORESTA.w, W)};height:${pct(MINI_FLORESTA.h, H)}` });
  camadas.insertBefore(miniFloresta, camadas.querySelector('.sm-regioes'));
  // O mapa ocupa a tela inteira (corta um pouco o que sobra); a câmera é o que se move ao aproximar.
  const camera = h('div', { class: 'sm-camera' }, camadas);
  const palco = h('div', { class: 'sm-palco' }, camera);
  // O mar, atrás de tudo, e a névoa só na beirada da tela, na frente do mapa (sonhomar.js).
  const telaMar = h('canvas', { class: 'sm-agua', 'aria-hidden': 'true' });
  const telaNevoa = h('canvas', { class: 'sm-nevoa', 'aria-hidden': 'true' });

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

  // ---------- O Jardim das Hespérides de perto (sonhoilha.js) ----------
  // Ao abrir o Jardim, a câmera vai até a ilhota e, no meio do caminho, a ilha de perto sai dela crescendo (é a
  // mesma imagem, então parece a câmera chegando). Por cima da imagem: as folhas caindo; por cima da hora azul:
  // a luz da árvore dourada, os brilhos e o realce dos pontos clicáveis.
  const fotoIlha = h('img', { class: 'sm-ilha-foto', src: IMAGEM, alt: '', draggable: 'false', decoding: 'async',
    style: `left:${pct(RETANGULO.x, W)};top:${pct(RETANGULO.y, H)};width:${pct(RETANGULO.w, W)}` });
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
  let ilhaVisivel = false, ilhaCheia = false, esperaIlha = 0, esperaCamera = 0, pontoSob = null, pontoEscolhido = null;

  // De onde a ilha de perto sai (ou para onde volta): a ilhota do mapa onde ela fica quando a câmera para
  // (assim a ilha cresce do mesmo lugar para onde a ilhota está indo, sem as duas se separarem no caminho).
  function ondeParaAIlhota() {
    if (!alvoCamera) return mini.getBoundingClientRect();
    const b = base(), s = b.w / W, { tx, ty, z } = alvoCamera;
    return { left: b.x + tx + z * MINI.x * s, top: b.y + ty + z * MINI.y * s, width: z * MINI.w * s };
  }
  function voo() {
    const R = raiz.getBoundingClientRect(), S = ondeParaAIlhota();
    const qx = quadroIlha.offsetLeft, qy = quadroIlha.offsetTop, qw = quadroIlha.offsetWidth, qh = quadroIlha.offsetHeight;
    const fx = qx + (RETANGULO.x / W) * qw, fy = qy + (RETANGULO.y / H) * qh, fw = (RETANGULO.w / W) * qw;
    if (!S.width || !fw) return;
    const s = S.width / fw, tx = S.left - R.left - qx - s * (fx - qx), ty = S.top - R.top - qy - s * (fy - qy);
    raiz.style.setProperty('--ilha-de', `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(4)})`);
  }
  function mostrarIlha(sim) {
    clearTimeout(esperaIlha);
    if (sim) {
      ilhaVisivel = true;
      esperaIlha = setTimeout(() => {
        raiz.classList.remove('voa');
        voo();
        void quadroIlha.offsetWidth;            // o navegador guarda o ponto de partida antes de voar
        raiz.classList.add('voa', 'na-ilha');
        esperaIlha = setTimeout(() => { ilhaCheia = true; raiz.classList.remove('voa'); }, 1250);
      }, 950);
    } else {
      ilhaCheia = false;
      if (!raiz.classList.contains('na-ilha')) { ilhaVisivel = false; return; }
      voo();
      raiz.classList.add('voa');
      raiz.classList.remove('na-ilha');
      esperaIlha = setTimeout(() => { ilhaVisivel = false; raiz.classList.remove('voa'); }, 1150);
    }
  }
  function escolherPonto(p) {
    if (!p) return;
    pontoEscolhido = p;
    preencherPonto(p);
  }
  const naIlha = e => {
    const q = quadroIlha.getBoundingClientRect();
    return [((e.clientX - q.left) / q.width) * W, ((e.clientY - q.top) / q.height) * H];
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

  // ---------- A floresta da direita de perto (sonhofloresta.js) ----------
  // Ao abrir a floresta-2, a câmera vai até o pedaço que aparece no mapa e ele cresce até a tela de perto, cercado
  // de névoa (a floresta continua para os lados) e de um fundo borrado da própria mata.
  const fotoFloresta = h('canvas', { class: 'sm-floresta-foto', 'aria-hidden': 'true' });
  const fundoFloresta = h('canvas', { class: 'sm-floresta-fundo', 'aria-hidden': 'true' });
  const telaPetalas = h('canvas', { class: 'sm-ilha-vida', 'aria-hidden': 'true' });
  const quadroFloresta = h('div', { class: 'sm-floresta-quadro' }, fotoFloresta, telaPetalas);
  const telaNevoaFloresta = h('canvas', { class: 'sm-floresta-nevoa', 'aria-hidden': 'true' });
  const floresta = h('div', { class: 'sm-floresta', 'aria-label': 'Um pedaço da floresta do leste, de perto' },
    fundoFloresta, quadroFloresta, telaNevoaFloresta);
  let florestaVisivel = false, florestaCheia = false, esperaFloresta = 0, florestaLigada = false;
  // a floresta é preparada logo que o mapa abre (quando o navegador está à toa), para já estar pronta no clique
  let florestaPronta = null;
  const prepararAFloresta = () => (florestaPronta ||= prepararFloresta(fotoFloresta, fundoFloresta, miniFloresta));
  function vooFloresta() {
    const R = raiz.getBoundingClientRect();
    let S;
    if (alvoCamera) {
      const b = base(), s = b.w / W, { tx, ty, z } = alvoCamera;
      S = { left: b.x + tx + z * MINI_FLORESTA.x * s, top: b.y + ty + z * MINI_FLORESTA.y * s, width: z * MINI_FLORESTA.w * s };
    } else S = miniFloresta.getBoundingClientRect();
    const qw = quadroFloresta.offsetWidth;
    if (!qw) return;
    const s = S.width / qw;
    raiz.style.setProperty('--floresta-de', `translate(${(S.left - R.left - quadroFloresta.offsetLeft).toFixed(1)}px, ${(S.top - R.top - quadroFloresta.offsetTop).toFixed(1)}px) scale(${s.toFixed(4)})`);
  }
  function mostrarFloresta(sim) {
    clearTimeout(esperaFloresta);
    if (sim) {
      if (!florestaLigada) {
        florestaLigada = true;
        prepararAFloresta();
        carregarAgua().then(agua => animarFloresta({ telaPerto: telaPetalas, telaNevoa: telaNevoaFloresta, quadro: quadroFloresta, camada: floresta,
          raiz, agua, ativo: () => florestaVisivel }));
      }
      florestaVisivel = true;
      esperaFloresta = setTimeout(() => {
        raiz.classList.remove('voa');
        vooFloresta();
        void quadroFloresta.offsetWidth;
        raiz.classList.add('voa', 'na-floresta');
        esperaFloresta = setTimeout(() => { florestaCheia = true; raiz.classList.remove('voa'); }, 1250);
      }, 950);
    } else {
      florestaCheia = false;
      if (!raiz.classList.contains('na-floresta')) { florestaVisivel = false; return; }
      vooFloresta();
      raiz.classList.add('voa');
      raiz.classList.remove('na-floresta');
      esperaFloresta = setTimeout(() => { florestaVisivel = false; raiz.classList.remove('voa'); }, 1150);
    }
  }
  floresta.addEventListener('click', e => {
    // fora do pedaço (na névoa e na mata borrada) afasta; dentro dele, nada por enquanto
    const q = quadroFloresta.getBoundingClientRect();
    if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom) afastar();
  });

  const raiz = h('div', { class: 'sm-mapa' }, telaMar, palco, ilha, floresta, telaNevoa, h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }), ilhaLuz, painel);
  const { costa, jardim } = caminhosDaCosta();
  const terraFirme = `${costa}L1700 ${FUNDO.toFixed(0)}L-100 ${FUNDO.toFixed(0)}Z`;
  requestAnimationFrame(function ligar() {
    if (!raiz.isConnected) { requestAnimationFrame(ligar); return; }
    prepararAFloresta();   // já aparece no mapa
    pronta.then(ok => {
      if (!raiz.isConnected) return;
      // o mar do mapa grande (a costa e a ilhota) e o mar da ilha de perto (parado até ela aparecer)
      const ilhota = ok ? { caminhos: [terraFirme], imagens: [{ img: imgIlha, ...MINI }] } : { caminhos: [terraFirme, jardim], imagens: [] };
      if (!ligarMarENevoa({ telaMar, telaNevoa, mapa: camera, raiz, ...ilhota, W, H, ativo: () => !ilhaCheia && !florestaCheia })) raiz.classList.add('sem-webgl');
      if (!ok) return;
      emTerra = criarMascara(imgIlha);
      ligarMarENevoa({ telaMar: telaMarIlha, mapa: quadroIlha, raiz, caminhos: [], imagens: [{ img: imgIlha, ...RETANGULO }], W, H, ativo: () => ilhaVisivel });
      animarIlha({ telaBaixo: telaFolhas, telaCima: telaLuz, quadro: quadroIlha, raiz, emTerra: (x, y) => emTerra(x, y), ativo: () => ilhaVisivel,
        realce: () => {
          const p = pontoSob || pontoEscolhido;
          return p ? { ponto: p, nome: itens.find(x => x.mapa === p.chave)?.nome || p.nome } : null;
        } });
    });
  });

  // ---------- A câmera ----------
  let aberta = null, alvoCamera = null;
  const deLado = () => matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches ? 'baixo' : 'lado';
  // Onde a câmera está sem zoom: a caixa do mapa na tela, sem a transformação.
  function base() {
    const p = palco.getBoundingClientRect();
    return { x: p.left + camera.offsetLeft - palco.scrollLeft, y: p.top + camera.offsetTop - palco.scrollTop, w: camera.offsetWidth, h: camera.offsetHeight };
  }
  function mirar(r) {
    if (!r) { camera.style.transform = ''; alvoCamera = null; return; }
    const b = base(), s = b.w / W, c = caixaDe(r);
    const lado = deLado();
    const area = lado === 'lado'
      ? { x0: 0, x1: innerWidth - painel.offsetWidth - 24, y0: 0, y1: innerHeight }
      : { x0: 0, x1: innerWidth, y0: 56, y1: innerHeight - painel.offsetHeight };
    const aw = area.x1 - area.x0, ah = area.y1 - area.y0;
    const z = Math.max(1.3, Math.min(2.8, Math.min((aw * 0.86) / (c.w * s), (ah * 0.86) / (c.h * s))));
    // A câmera não passa da beira do mapa: a tela fica sempre coberta por ele.
    const p = palco.getBoundingClientRect(), entre = (v, a, b) => Math.min(Math.max(v, a), b);
    const tx = entre((area.x0 + aw / 2) - b.x - z * c.x * s, p.right - b.x - z * b.w, p.left - b.x);
    const ty = entre((area.y0 + ah / 2) - b.y - z * c.y * s, p.bottom - b.y - z * b.h, p.top - b.y);
    alvoCamera = { tx: +tx.toFixed(1), ty: +ty.toFixed(1), z: +z.toFixed(3) };
    camera.style.transform = `translate(${alvoCamera.tx}px, ${alvoCamera.ty}px) scale(${alvoCamera.z})`;
  }
  function abrir(chave) {
    const r = REGIOES.find(x => x.chave === chave);
    if (!r) return;
    clearTimeout(esperaCamera);
    aberta = r;
    pontoEscolhido = null;
    preencher(r);
    raiz.classList.add('perto');
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.toggle('escolhida', g.dataset.chave === chave);
    painel.setAttribute('aria-hidden', 'false');
    mirar(r);
    mostrarIlha(chave === 'jardim');
    mostrarFloresta(chave === 'floresta-2');
  }
  function afastar() {
    if (!aberta) return;
    aberta = null;
    pontoEscolhido = null;
    for (const g of camadas.querySelectorAll('.sm-regiao')) g.classList.remove('escolhida');
    painel.setAttribute('aria-hidden', 'true');
    // da ilha de perto: primeiro ela volta a ser a ilhota, depois a câmera se afasta
    const daIlha = raiz.classList.contains('na-ilha') || raiz.classList.contains('na-floresta');
    mostrarIlha(false);
    mostrarFloresta(false);
    clearTimeout(esperaCamera);
    esperaCamera = setTimeout(() => { raiz.classList.remove('perto'); mirar(null); }, daIlha ? 1000 : 0);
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
  palco.addEventListener('click', e => { if (e.target === palco) afastar(); });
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
    if (!matchMedia('(max-aspect-ratio: 1/1)').matches) return;
    const sobra = palco.scrollWidth - palco.clientWidth;
    if (sobra > 0) palco.scrollLeft = Math.max(0, Math.min(sobra, camera.offsetLeft + (CENTRO / W) * camera.offsetWidth - palco.clientWidth / 2));
  };
  requestAnimationFrame(centrar);
  return raiz;
}
