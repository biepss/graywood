// O mapa do Sonhar (aba escondida, #sonhar/mapa). Desde a v150 é um mundo inteiro, gerado por simulação (relevo,
// erosão, rios que descem até o mar, clima, biomas): o continente do esboço do usuário (fragmento 108) é o do meio, com
// as regiões conhecidas na costa norte, e em volta há outros continentes, o gelo do norte, ilhas e vulcões.
// As regiões do esboço: o Jardim das Hespérides (1, a ilha), floresta (4), a intersecção com o chalé (3), floresta (2)
// e o pântano dentro dela. Cada uma é uma linha da tabela "sonhar" (tipo regiao, coluna mapa = a chave abaixo); o que
// mora nela (criaturas, estruturas, lugares) aponta para ela pelo lugar_id.
//
// O desenho é feito em camadas:
//   o mar (sonhomar.js, atrás: ondas, rios e lagos com correnteza, gelo no norte), o terreno pintado (uma imagem
//   pequena do mundo todo e, por cima, ladrilhos nítidos que carregam só onde se olha), a vida (sonhovida.js: árvores
//   que balançam com o vento, fumaça, névoa das cachoeiras, sombras de nuvens), as demarcações e os nomes (SVG que
//   responde ao mouse), a neblina da borda, a hora azul e, por cima dela, o que brilha (lava, janelas, vaga-lumes).
// Clicar numa região aproxima a câmera dela e abre o painel ao lado com o que se sabe de lá.
// O mundo é muito maior que a tela: olha-se em volta arrastando com o mouse ou o dedo, nunca com a rodinha.

import { ligarMarENevoa } from './sonhomar.js?v=150';
import { ligarVida } from './sonhovida.js?v=150';
import { IMAGEM, RETANGULO, PONTOS, retanguloNoMapa, criarMascara, pontoEm, animarIlha } from './sonhoilha.js?v=150';
import * as MUNDO from './sonhomundo.js?v=150';

// O mundo, em unidades: W × H. A ilha de perto continua num quadro de 1600 × 900 (QW × HQ), como a imagem dela foi montada.
const { W, H } = MUNDO;
const QW = 1600, HQ = 900;
const PASTA = './fundo/sonhar/mundo/';
const VERSAO = 'v=150';
let instancia = 0;           // os ids mudam a cada mapa, para dois mapas na tela não se confundirem

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v, total) => `${((v / total) * 100).toFixed(4)}%`;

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

// ---------- A geografia ----------
// O Jardim das Hespérides: a própria imagem da ilha (a do Inkarnate), pequenininha, no mar ao norte; o contorno abaixo
// só serve para o toque e o realce, do tamanho dela.
const JARDIM = MUNDO.JARDIM;
const MINI = retanguloNoMapa(JARDIM, 120);
const CONTORNO_JARDIM = [[-46, 2], [-38, -14], [-18, -22], [6, -20], [26, -24], [44, -14], [50, 2], [40, 16], [18, 20], [-4, 24], [-28, 20], [-42, 12]]
  .map(([x, y]) => [JARDIM[0] + x * 1.22, JARDIM[1] + y * 1.3]);
// As duas linhas tracejadas do esboço (descem até o fim das regiões; só aparecem sobre elas).
const ate = div => [...div, [div[div.length - 1][0], div[div.length - 1][1] + 600]];
const DIVISAS = [ate(MUNDO.DIVISA_A), ate(MUNDO.DIVISA_B)];
// As regiões: a chave (a coluna mapa no banco), o nome até o banco dar outro, a forma (contorno exato da terra de
// cada uma, tirado do mundo gerado), onde vai o nome e para onde a câmera olha (centro e tamanho do recorte).
const F = MUNDO.REGIOES;
const REGIOES = [
  { chave: 'jardim', nome: 'Jardim das Hespérides', d: suave(CONTORNO_JARDIM), toque: 34, rotulo: [JARDIM[0], JARDIM[1] + 60], foco: [JARDIM[0], JARDIM[1] + 30, 340, 220] },
  { chave: 'floresta-4', nome: 'Floresta', ...F['floresta-4'] },
  { chave: 'intersecao', nome: 'A intersecção', ...F.intersecao },
  { chave: 'floresta-2', nome: 'Floresta', ...F['floresta-2'] },
  // o pântano fica dentro da floresta-2 (vem depois, para ficar por cima)
  { chave: 'pantano', nome: 'O Pântano', dentro: 'floresta-2', ...F.pantano },
];
const caixaDe = r => ({ x: r.foco[0], y: r.foco[1], w: r.foco[2], h: r.foco[3] });

// As demarcações e os nomes: a camada que o mouse toca.
function svgRegioes(n, nomeDe) {
  const terras = REGIOES.filter(r => r.chave !== 'jardim').map(r => `<path d="${r.d}"/>`).join('');
  const divisa = pts => `<path d="${suave(pts, false)}" class="sm-divisa-sombra"/><path d="${suave(pts, false)}" class="sm-divisa"/>`;
  const regioes = REGIOES.map(r => {
    const toque = r.toque ? `<ellipse cx="${JARDIM[0]}" cy="${JARDIM[1] + 12}" rx="${r.toque * 2.4}" ry="${r.toque * 1.9}" class="sm-toque"/>` : '';
    return `<g class="sm-regiao" data-chave="${r.chave}" tabindex="0" role="button" aria-label="${esc(nomeDe(r))}">
      <path d="${r.d}" class="sm-toque"/>${toque}
      <path d="${r.d}" class="sm-realce"/>
      <text x="${r.rotulo[0].toFixed(0)}" y="${r.rotulo[1].toFixed(0)}" text-anchor="middle" class="sm-rotulo">${esc(nomeDe(r))}</text>
    </g>`;
  });
  return `<svg class="sm-camada sm-regioes" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
  <defs><clipPath id="sm-so-regioes-${n}">${terras}</clipPath></defs>
  <g class="sm-divisas" clip-path="url(#sm-so-regioes-${n})">${DIVISAS.map(divisa).join('')}</g>
  ${regioes.join('')}
</svg>`;
}

// ---------- O movimento ----------
// Tudo que anda (a câmera e a ilha voando) anda por aqui, quadro a quadro, no mesmo passo em que o mar é desenhado
// (o mar chama passo() antes de se desenhar), para a terra e o mar nunca ficarem um quadro desencontrados.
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

  // Embaixo, o terreno: o mundo todo pequeno (já aparece de longe) e os ladrilhos nítidos por cima, e a ilhota do Jardim.
  const terreno = h('img', { class: 'sm-camada sm-terreno', src: `${PASTA}terreno-base.webp?${VERSAO}`, alt: '', draggable: 'false', decoding: 'async' });
  const ladrilhos = h('div', { class: 'sm-ladrilhos', 'aria-hidden': 'true' });
  const mini = h('img', { class: 'sm-ilha-mini', src: IMAGEM, alt: '', draggable: 'false', decoding: 'async',
    style: `left:${pct(MINI.x, W)};top:${pct(MINI.y, H)};width:${pct(MINI.w, W)}` });
  const camadas = h('div', { class: 'sm-desenho' }, terreno, ladrilhos, mini);
  // Em cima (depois das árvores), as demarcações e os nomes, numa segunda câmera que anda junto com a primeira.
  const camadasCima = h('div', { class: 'sm-desenho' });
  camadasCima.innerHTML = svgRegioes(n, nomeDe);
  const proporcao = `aspect-ratio:${W} / ${H}`;
  const camera = h('div', { class: 'sm-camera', style: proporcao }, camadas);
  const cameraCima = h('div', { class: 'sm-camera sm-camera-cima', style: proporcao }, camadasCima);
  const telaVida = h('canvas', { class: 'sm-vida', 'aria-hidden': 'true' });
  const palco = h('div', { class: 'sm-palco' }, camera, telaVida, cameraCima);
  // O mar, atrás de tudo, e a névoa só na beirada da tela, na frente do mapa (sonhomar.js); o brilho fica sobre a hora azul.
  const telaMar = h('canvas', { class: 'sm-agua', 'aria-hidden': 'true' });
  const telaNevoa = h('canvas', { class: 'sm-nevoa', 'aria-hidden': 'true' });
  const telaBrilho = h('canvas', { class: 'sm-brilho', 'aria-hidden': 'true' });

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
  const porCamera = v => {
    cam = v;
    camera.style.transform = cameraCima.style.transform = comoTransform(v);
    verLadrilhos();
  };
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
  // que cresce até a tela de perto, as duas juntas o caminho todo.
  function alinhada(ret, F2) {
    const b = base(), k = b.w / W, s = F2.width / (ret.w * k);
    return { x: F2.left - b.x - s * ret.x * k, y: F2.top - b.y - s * ret.y * k, s };
  }
  function mirar(r, jaJa = false) {
    const alvo = !r ? camLivre() : PERTO[r.chave] ? PERTO[r.chave].alvo() : alvoDe(r);
    if (jaJa) { andando.delete('camera'); porCamera(alvo); } else andar('camera', cam, alvo, porCamera);
  }
  // Onde começa: as regiões conhecidas no meio da tela (o esboço, como antes); numa tela em pé, na intersecção.
  function comecarOlhar() {
    if (!palco.isConnected || !palco.clientWidth) { requestAnimationFrame(comecarOlhar); return; }
    const cw = camera.offsetWidth, ch = camera.offsetHeight, pw = palco.clientWidth, ph = palco.clientHeight;
    const emPe = matchMedia('(max-aspect-ratio: 1/1)').matches;
    const [cx, cy] = emPe ? MUNDO.INICIO_EM_PE : MUNDO.INICIO;
    olhar = { x: pw / 2 - (cx / W) * cw, y: ph / 2 - (cy / H) * ch };
    prenderOlhar();
    if (!aberta) porCamera(camLivre());
  }
  requestAnimationFrame(comecarOlhar);

  // ---------- Os ladrilhos do terreno ----------
  // O mundo pintado tem 16 × 12 ladrilhos nítidos; só os que aparecem (e uma folga em volta) são carregados, e os que
  // ficaram longe saem da memória quando há muitos. Por baixo deles, a imagem pequena do mundo todo tapa qualquer fresta.
  const T = MUNDO.LADRILHO, EXISTE = new Set(MUNDO.LADRILHOS);
  const LIMITE = matchMedia('(pointer: coarse)').matches ? 30 : 56;
  const carregados = new Map();
  let pedidoLadrilhos = 0;
  function verLadrilhos() { if (!pedidoLadrilhos) pedidoLadrilhos = requestAnimationFrame(atualizarLadrilhos); }
  function atualizarLadrilhos() {
    pedidoLadrilhos = 0;
    if (!palco.isConnected || !camera.offsetWidth) return;
    const p = palco.getBoundingClientRect(), b = base(), k = (b.w / W) * cam.s;
    const u = (sx, sy) => [(sx - b.x - cam.x) / k, (sy - b.y - cam.y) / k];
    const [ux0, uy0] = u(p.left, p.top), [ux1, uy1] = u(p.right, p.bottom);
    const folga = T * 0.35, agora = performance.now(), vistos = new Set();
    for (let ty = Math.max(0, Math.floor((uy0 - folga) / T)); ty <= Math.floor((uy1 + folga) / T); ty++) {
      for (let tx = Math.max(0, Math.floor((ux0 - folga) / T)); tx <= Math.floor((ux1 + folga) / T); tx++) {
        const chave = `${tx}-${ty}`;
        if (!EXISTE.has(chave)) continue;
        vistos.add(chave);
        let l = carregados.get(chave);
        if (!l) {
          const img = h('img', { class: 'sm-ladrilho', alt: '', draggable: 'false', decoding: 'async',
            style: `left:${pct(tx * T, W)};top:${pct(ty * T, H)};width:${pct(T, W)};height:${pct(T, H)}` });
          img.addEventListener('load', () => img.classList.add('pronto'), { once: true });
          img.src = `${PASTA}ladrilhos/${chave}.webp?${VERSAO}`;
          ladrilhos.append(img);
          l = { img, uso: agora };
          carregados.set(chave, l);
        }
        l.uso = agora;
      }
    }
    if (carregados.size > LIMITE) {
      const velhos = [...carregados].filter(([c]) => !vistos.has(c)).sort((a, b2) => a[1].uso - b2[1].uso);
      for (const [c, l] of velhos.slice(0, carregados.size - LIMITE)) { l.img.remove(); carregados.delete(c); }
    }
  }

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
    style: `left:${pct(RETANGULO.x, QW)};top:${pct(RETANGULO.y, HQ)};width:${pct(RETANGULO.w, QW)}` });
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
    return [(RETANGULO.x / QW) * qw, (RETANGULO.y / HQ) * qh, (RETANGULO.w / QW) * qw];
  };
  const ilhaSobre = S => sobre(S, quadroIlha, ...ilhaNoQuadro());
  function ilhaDePerto() {
    const R = raiz.getBoundingClientRect(), [ix, iy, iw] = ilhaNoQuadro();
    return { left: R.left + quadroIlha.offsetLeft + ix, top: R.top + quadroIlha.offsetTop + iy, width: iw };
  }
  const ILHA = {
    alvo: () => alinhada(MINI, ilhaDePerto()),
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
    return [((e.clientX - q.left) / q.width) * QW, ((e.clientY - q.top) / q.height) * HQ];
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
  // o que tem tela de perto, pela chave da região (as outras só aproximam a câmera)
  const PERTO = { jardim: ILHA };

  const raiz = h('div', { class: 'sm-mapa' }, telaMar, palco, ilha, telaNevoa,
    h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }), telaBrilho, ilhaLuz, painel);
  // As texturas da água: a costa (o quanto cada ponto do mar está perto da terra, já com a ilhota) e a água doce.
  const carregar = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  requestAnimationFrame(function ligar() {
    if (!raiz.isConnected) { requestAnimationFrame(ligar); return; }
    Promise.all([pronta, carregar(`${PASTA}costa.webp?${VERSAO}`), carregar(`${PASTA}doce.webp?${VERSAO}`)]).then(([ok, costa, doce]) => {
      if (!raiz.isConnected) return;
      // sem a imagem da costa, o mar a tira do próprio terreno (mais grosseira)
      const imagens = costa ? [] : [{ img: terreno, x: 0, y: 0, w: W, h: H }, ...(ok ? [{ img: imgIlha, ...MINI }] : [])];
      if (!ligarMarENevoa({ telaMar, telaNevoa, mapa: camera, raiz, imagens, W, H, antes: passo, costaPronta: costa, doce, clima: 1,
        ativo: () => !ilhaCheia })) raiz.classList.add('sem-webgl');
      ligarVida({ telaVida, telaBrilho, mapa: camera, raiz, base: PASTA, versao: VERSAO, ativo: () => !ilhaCheia })
        .then(certo => { if (!certo) raiz.classList.add('sem-vida'); });
      if (!ok) return;
      emTerra = criarMascara(imgIlha);
      // o mar da ilha de perto tem ondas do tamanho da ilha grande
      ligarMarENevoa({ telaMar: telaMarIlha, mapa: quadroIlha, raiz, imagens: [{ img: imgIlha, ...RETANGULO }], W: QW, H: HQ, antes: passo,
        ativo: () => ilhaVisivel });
      animarIlha({ telaBaixo: telaFolhas, telaCima: telaLuz, quadro: quadroIlha, raiz, emTerra: (x, y) => emTerra(x, y), ativo: () => ilhaVisivel,
        realce: () => {
          const p = pontoSob || pontoEscolhido;
          return p ? { ponto: p, nome: itens.find(x => x.mapa === p.chave)?.nome || p.nome } : null;
        } });
    });
  });

  // ---------- Abrir e fechar uma região ----------
  const grupos = () => camadasCima.querySelectorAll('.sm-regiao');
  function abrir(chave) {
    const r = REGIOES.find(x => x.chave === chave);
    if (!r) return;
    aberta = r;
    pontoEscolhido = null;
    preencher(r);
    raiz.classList.add('perto');
    for (const g of grupos()) g.classList.toggle('escolhida', g.dataset.chave === chave);
    painel.setAttribute('aria-hidden', 'false');
    // a partida da ilha é tirada antes de a câmera andar, para sair exatamente de onde está agora
    for (const [k, p] of Object.entries(PERTO)) p.mostrar(k === chave);
    mirar(r);
    aoMudar(true);
  }
  function afastar() {
    if (!aberta) return;
    aberta = null;
    pontoEscolhido = null;
    for (const g of grupos()) g.classList.remove('escolhida');
    painel.setAttribute('aria-hidden', 'true');
    // tudo junto: a câmera volta para onde o mapa estava e a ilha encolhe até o lugar dela no mapa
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
    for (const g of grupos()) g.classList.toggle('escolhida', g.dataset.chave === chave);
    mirar(r);
    setTimeout(() => { entrando = false; if (raiz.isConnected) entrar(x, ponto); }, parado ? 0 : DURACAO * 0.7);
    return true;
  }
  camadasCima.addEventListener('click', e => {
    const g = e.target.closest?.('.sm-regiao');
    if (g && !aberta && entrarNa(g.dataset.chave, { x: e.clientX, y: e.clientY })) return;
    if (g) { if (aberta?.chave === g.dataset.chave) afastar(); else abrir(g.dataset.chave); }
    else afastar();
  });
  camadasCima.addEventListener('keydown', e => {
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
