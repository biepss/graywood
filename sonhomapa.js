// O mapa do Sonhar (aba escondida, #sonhar/mapa). Desde a v151 é o continente feito no Inkarnate, com os nomes já pintados.
// As regiões clicáveis: o Jardim das Hespérides (a ilha), o Vale Verde, a Floresta do Leste e o Pântano. Cada uma é uma linha
// da tabela "sonhar" (coluna mapa = a chave abaixo); o que mora nela (criaturas, estruturas, lugares) aponta para ela
// pelo lugar_id. A antiga "intersecao" continua no banco, mas não é mais um lugar do mapa (pedido do usuário).
//
// O desenho é feito em camadas: o mapa (uma imagem pequena dele todo e, por cima, ladrilhos nítidos que carregam só onde se
// olha), a ilha do Jardim, o movimento leve (sonhovivo.js: a água, a lava, a sombra das nuvens, a névoa) e as regiões, que
// respondem ao mouse. Clicar numa região aproxima a câmera dela e abre o painel ao lado com o que se sabe de lá.
// Olha-se em volta arrastando; a rodinha do mouse (ou dois dedos) aproxima e afasta.

import { ligarMarENevoa } from './sonhomar.js?v=165';
import { ligarMovimento } from './sonhovivo.js?v=165';
import { IMAGEM, RETANGULO, PONTOS, retanguloNoMapa, criarMascara, pontoEm, animarIlha } from './sonhoilha.js?v=165';
import * as MUNDO from './sonhomundo.js?v=165';

// O mundo, em unidades: W × H. A ilha de perto continua num quadro de 1600 × 900 (QW × HQ), como a imagem dela foi montada.
const { W, H } = MUNDO;
const QW = 1600, HQ = 900;
const PASTA = './fundo/sonhar/continente/';
const VERSAO = 'v=164';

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
// O Jardim das Hespérides: a própria imagem da ilha (a do Inkarnate), pequenininha, no mar ao norte.
const JARDIM = MUNDO.JARDIM;
// Como as duas florestas (que no banco se chamam só "Floresta") estão escritas no mapa.
export const NOMES_DO_MAPA = { 'floresta-4': 'Vale Verde', 'floresta-2': 'Floresta do Leste' };
const MINI = retanguloNoMapa(JARDIM, MUNDO.LARGURA_JARDIM);
// As regiões: a chave (a coluna mapa no banco), o nome como está pintado no mapa, a forma e para onde a câmera olha.
const F = MUNDO.REGIOES;
const terra = chave => ({ d: suave(F[chave].pontos), foco: F[chave].foco });
const REGIOES = [
  { chave: 'jardim', nome: 'Jardim das Hespérides', d: suave(MUNDO.CONTORNO_JARDIM), foco: [JARDIM[0], JARDIM[1], 900, 560] },
  { chave: 'floresta-4', nome: NOMES_DO_MAPA['floresta-4'], ...terra('floresta-4') },
  { chave: 'floresta-2', nome: NOMES_DO_MAPA['floresta-2'], ...terra('floresta-2') },
  { chave: 'pantano', nome: 'Pântano', ...terra('pantano') },
  // só uma porta para a cena; o nome não está pintado no mapa, então é escrito aqui
  { chave: 'casa-no-riacho', nome: 'Casa no riacho', ...terra('casa-no-riacho'), porta: true, letreiro: [2330, 3345] },
];
const caixaDe = r => ({ x: r.foco[0], y: r.foco[1], w: r.foco[2], h: r.foco[3] });

// As regiões: a camada que o mouse toca (invisível até o mouse passar; os nomes já estão no desenho).
function svgRegioes(nomeDe, regioes) {
  return `<svg class="sm-camada sm-regioes" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${regioes.map(r =>
    `<g class="sm-regiao${r.porta ? ' sm-porta' : ''}" data-chave="${r.chave}" tabindex="0" role="button" aria-label="${esc(nomeDe(r))}"><path d="${r.d}" class="sm-toque"/><path d="${r.d}" class="sm-realce"/>${r.letreiro ? `<text x="${r.letreiro[0]}" y="${r.letreiro[1]}" class="sm-letreiro">${esc(nomeDe(r))}</text>` : ''}</g>`).join('')}</svg>`;
}

// ---------- O movimento ----------
// Tudo que anda (a câmera e a ilha voando) anda por aqui, quadro a quadro, no mesmo passo em que a água é desenhada
// (ela chama passo() antes de se desenhar), para o mapa e a água nunca ficarem um quadro desencontrados.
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
// A rodinha: a câmera alcança a aproximação pedida depressa e freia no fim.
const FREIO = x => 1 - (1 - x) ** 3;
const CHEIO = { x: 0, y: 0, s: 1 };
const comoTransform = v => `translate(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px) scale(${v.s.toFixed(5)})`;

// ---------- O mapa ----------
// regioes: as linhas tipo regiao do banco; itens: todo o Sonhar (para achar o que mora em cada região);
// hrefDe(x): para onde leva clicar numa criatura ou num lugar; aoMudar(aberto): avisa quando uma região abre ou
// fecha (o Sonhar mostra então o "voltar" no alto). O elemento devolvido tem .voltar(): um passo para trás.
// entrar(x, ponto): uma região do banco que tem um lugar com mapa "porta-<região>" (ex.: o Vale Verde, porta-floresta-4) não abre o
// painel: a câmera vai até ela e o lugar se abre em tela cheia, rasgando de onde se clicou.
export function criarMapa({ h, regioes = [], itens = [], hrefDe = () => null, aoMudar = () => {}, entrar = null }) {
  // (o pântano não é uma região no banco: é o lugar "O Pântano", que tem mapa = 'pantano'; ele não tem mais cena, mas o
  // texto dele continua no painel da região)
  const linhaDe = r => regioes.find(x => x.mapa === r.chave) || itens.find(x => x.mapa === r.chave) || null;
  const nomeDe = r => r.nome;
  // A região que é uma porta: um lugar ou uma estrutura com mapa = "porta-<região>" (o "mapa" não se repete no banco).
  const entradaDe = chave => (entrar && itens.find(x => ['lugar', 'estrutura'].includes(x.tipo) && x.mapa === `porta-${chave}`)) || null;
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Embaixo, o mapa: ele todo pequeno (já aparece de longe) e os ladrilhos nítidos por cima, e a ilha do Jardim.
  const terreno = h('img', { class: 'sm-camada sm-terreno', src: `${PASTA}inteiro.webp?${VERSAO}`, alt: '', draggable: 'false', decoding: 'async' });
  // Se a imagem chegou cortada (a conexão caiu no meio), o navegador guarda a cópia ruim e o mapa ficaria em branco: busca outra vez, com outro endereço.
  terreno.decode().catch(() => { terreno.src = `${PASTA}inteiro.webp?${VERSAO}&denovo=${Date.now()}`; });
  const ladrilhos = h('div', { class: 'sm-ladrilhos', 'aria-hidden': 'true' });
  const mini = h('img', { class: 'sm-ilha-mini', src: IMAGEM, alt: '', draggable: 'false', decoding: 'async',
    style: `left:${pct(MINI.x, W)};top:${pct(MINI.y, H)};width:${pct(MINI.w, W)}` });
  const camadas = h('div', { class: 'sm-desenho' }, terreno, ladrilhos, mini);
  // Em cima (depois do movimento), as regiões, numa segunda câmera que anda junto com a primeira.
  const camadasCima = h('div', { class: 'sm-desenho' });
  camadasCima.innerHTML = svgRegioes(nomeDe, REGIOES.filter(r => !r.porta || entradaDe(r.chave)));
  const proporcao = `aspect-ratio:${W} / ${H}`;
  const camera = h('div', { class: 'sm-camera', style: proporcao }, camadas);
  const cameraCima = h('div', { class: 'sm-camera sm-camera-cima', style: proporcao }, camadasCima);
  const telaVivo = h('canvas', { class: 'sm-vivo', 'aria-hidden': 'true' });
  const palco = h('div', { class: 'sm-palco' }, camera, telaVivo, cameraCima);
  // A névoa na beirada da tela só aparece com a ilha do Jardim de perto (sonhomar.js).
  const telaNevoa = h('canvas', { class: 'sm-nevoa', 'aria-hidden': 'true' });

  // ---------- O motor do movimento ----------
  const andando = new Map();
  let laco = 0;
  function andar(chave, de, para, aplicar, fim, dur = DURACAO, curva = SUAVE) {
    andando.set(chave, { de: { ...de }, para, aplicar, fim, curva, t0: performance.now(), dur: parado ? 1 : dur });
    if (!laco) laco = requestAnimationFrame(rodar);
  }
  function passo(agora = performance.now()) {
    for (const [chave, a] of andando) {
      const f = Math.min(1, Math.max(0, (agora - a.t0) / a.dur)), e = a.curva(f);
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
    const de = tipo => (linha ? itens.filter(x => x.tipo === tipo && !x.oculto && Number(x.lugar_id) === Number(linha.id)) : []);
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
  // O quanto dá para aproximar: até um pouco além do tamanho em que o mapa foi desenhado.
  const maximo = () => Math.max(2, (W * 1.35) / camera.offsetWidth);
  // A câmera parada onde o mapa foi arrastado e aproximado (sempre cobrindo a tela).
  function prenderOlhar() {
    olhar.s = entre(olhar.s, 1, maximo());
    olhar.x = entre(olhar.x, Math.min(0, palco.clientWidth - camera.offsetWidth * olhar.s), 0);
    olhar.y = entre(olhar.y, Math.min(0, palco.clientHeight - camera.offsetHeight * olhar.s), 0);
  }
  const camLivre = () => (olhar ? { ...olhar } : { ...CHEIO });
  // Aproxima (fator > 1) ou afasta com o ponto (px, py) da tela parado no lugar.
  function aproximar(px, py, fator, jaJa = false) {
    const b = base(), s = entre(olhar.s * fator, 1, maximo()), f = s / olhar.s, qx = px - b.x, qy = py - b.y;
    olhar = { x: qx - (qx - olhar.x) * f, y: qy - (qy - olhar.y) * f, s };
    prenderOlhar();
    if (jaJa) { andando.delete('camera'); porCamera(camLivre()); } else andar('camera', cam, camLivre(), porCamera, null, 260, FREIO);
  }
  // Para onde a câmera vai para mostrar uma região (o miolo dela, sem passar da beira do mapa).
  function alvoDe(r) {
    const b = base(), k = b.w / W, c = caixaDe(r);
    const area = deLado() === 'lado'
      ? { x0: 0, x1: innerWidth - painel.offsetWidth - 24, y0: 0, y1: innerHeight }
      : { x0: 0, x1: innerWidth, y0: 56, y1: innerHeight - painel.offsetHeight };
    const aw = area.x1 - area.x0, ah = area.y1 - area.y0;
    const s = entre(Math.min((aw * 0.8) / (c.w * k), (ah * 0.8) / (c.h * k)), 1.3, maximo());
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
  // Onde começa: o mapa cobrindo a tela, com o norte do continente (os lugares com nome) à vista.
  function comecarOlhar() {
    if (!palco.isConnected || !palco.clientWidth) { requestAnimationFrame(comecarOlhar); return; }
    const cw = camera.offsetWidth, ch = camera.offsetHeight, [cx, cy] = MUNDO.INICIO;
    olhar = { x: palco.clientWidth / 2 - (cx / W) * cw, y: palco.clientHeight / 2 - (cy / H) * ch, s: 1 };
    prenderOlhar();
    if (!aberta) porCamera(camLivre());
  }
  requestAnimationFrame(comecarOlhar);

  // ---------- Os ladrilhos do mapa ----------
  // Conforme se aproxima, entram ladrilhos mais nítidos (NIVEIS), só os que aparecem e uma folga em volta; os que ficaram
  // longe saem da memória quando há muitos. Por baixo deles, a imagem pequena do mapa todo tapa qualquer fresta.
  const LIMITE = matchMedia('(pointer: coarse)').matches ? 18 : 36;
  const SOBRA = 3;       // cada ladrilho entra um fio em cima do vizinho, para a emenda não aparecer
  const carregados = new Map();
  let pedidoLadrilhos = 0;
  function verLadrilhos() { if (!pedidoLadrilhos) pedidoLadrilhos = requestAnimationFrame(atualizarLadrilhos); }
  function atualizarLadrilhos() {
    pedidoLadrilhos = 0;
    if (!palco.isConnected || !camera.offsetWidth) return;
    const p = palco.getBoundingClientRect(), b = base(), k = (b.w / W) * cam.s;
    const nitidez = k * Math.min(devicePixelRatio || 1, 2), nivel = MUNDO.NIVEIS.findLast(o => nitidez > o[2]);
    if (!nivel) return;
    const [pasta, lados] = nivel, T = W / lados, folga = T * 0.2, agora = performance.now(), vistos = new Set();
    const ate = v => entre(Math.floor(v / T), 0, lados - 1);
    const x0 = ate((p.left - b.x - cam.x) / k - folga), x1 = ate((p.right - b.x - cam.x) / k + folga);
    const y0 = ate((p.top - b.y - cam.y) / k - folga), y1 = ate((p.bottom - b.y - cam.y) / k + folga);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const chave = `${pasta}/${tx}-${ty}`;
      vistos.add(chave);
      let l = carregados.get(chave);
      if (!l) {
        const img = h('img', { class: 'sm-ladrilho', alt: '', draggable: 'false', decoding: 'async',
          style: `left:${pct(tx * T, W)};top:${pct(ty * T, H)};width:${pct(T + SOBRA, W)};height:${pct(T + SOBRA, H)};z-index:${pasta}` });
        img.addEventListener('load', () => img.classList.add('pronto'), { once: true });
        img.addEventListener('error', () => { img.remove(); carregados.delete(chave); }, { once: true });   // a rede falhou: tenta de novo no próximo passo
        img.src = `${PASTA}${chave}.webp?${VERSAO}`;
        ladrilhos.append(img);
        carregados.set(chave, l = { img });
      }
      l.uso = agora;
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

  const raiz = h('div', { class: 'sm-mapa' }, palco, ilha, telaNevoa,
    h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }), ilhaLuz, painel);
  const carregar = src => new Promise(certo => { const i = new Image(); i.onload = () => certo(i); i.onerror = () => certo(null); i.src = src; });
  requestAnimationFrame(function ligar() {
    if (!raiz.isConnected) { requestAnimationFrame(ligar); return; }
    Promise.all([pronta, carregar(`${PASTA}movimento.webp?${VERSAO}`)]).then(([ok, mascara]) => {
      if (!raiz.isConnected) return;
      if (mascara) ligarMovimento({ tela: telaVivo, mascara, mapa: camera, raiz, lado: W, antes: passo, ativo: () => !ilhaCheia });
      if (!ok) return;
      emTerra = criarMascara(imgIlha);
      // o mar da ilha de perto tem ondas do tamanho da ilha grande
      ligarMarENevoa({ telaMar: telaMarIlha, telaNevoa, mapa: quadroIlha, raiz, imagens: [{ img: imgIlha, ...RETANGULO }], W: QW, H: HQ, antes: passo,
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

  // ---------- Arrastar para olhar, rodinha ou dois dedos para aproximar ----------
  // Só depois de andar uns pixels conta como arrastar, e aí o clique que vem ao soltar não abre a região onde o mouse parou.
  let puxando = null, acabouDeArrastar = false;
  const dedos = new Map();     // os ponteiros encostados no mapa (dois = pinça)
  const segurar = (id, x, y, andou) => { puxando = { id, x, y, ox: olhar.x, oy: olhar.y, andou }; };
  function comecouArrasto(id) {
    try { palco.setPointerCapture(id); } catch { /* o dedo já saiu */ }
    raiz.classList.add('arrastando');
    // se a rodinha ainda estava andando, continua de onde a câmera está
    if (andando.delete('camera')) { olhar = { ...cam }; puxando.ox = olhar.x; puxando.oy = olhar.y; }
  }
  palco.addEventListener('pointerdown', e => {
    if (aberta || !olhar || (e.pointerType === 'mouse' && e.button !== 0)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 1) segurar(e.pointerId, e.clientX, e.clientY, false);
    else if (dedos.size === 2) { puxando = null; for (const id of dedos.keys()) { try { palco.setPointerCapture(id); } catch { /* o dedo já saiu */ } } }
  });
  palco.addEventListener('pointermove', e => {
    const d = dedos.get(e.pointerId);
    if (!d) return;
    if (dedos.size === 2) {
      const outro = [...dedos].find(([id]) => id !== e.pointerId)[1];
      const antes = Math.hypot(d.x - outro.x, d.y - outro.y), mx = (d.x + outro.x) / 2, my = (d.y + outro.y) / 2;
      d.x = e.clientX; d.y = e.clientY;
      const depois = Math.hypot(d.x - outro.x, d.y - outro.y), nx = (d.x + outro.x) / 2, ny = (d.y + outro.y) / 2;
      olhar.x += nx - mx; olhar.y += ny - my;
      if (antes > 8) aproximar(nx, ny, depois / antes, true);
      acabouDeArrastar = true;
      return;
    }
    d.x = e.clientX; d.y = e.clientY;
    if (!puxando || e.pointerId !== puxando.id) return;
    const dx = e.clientX - puxando.x, dy = e.clientY - puxando.y;
    if (!puxando.andou) {
      if (Math.hypot(dx, dy) < 6) return;
      puxando.andou = true;
      comecouArrasto(e.pointerId);
    }
    olhar.x = puxando.ox + dx; olhar.y = puxando.oy + dy;
    prenderOlhar(); porCamera(camLivre());
  });
  const soltar = e => {
    if (!dedos.delete(e.pointerId)) return;
    if (puxando?.andou) acabouDeArrastar = true;
    if (acabouDeArrastar && !dedos.size) setTimeout(() => { acabouDeArrastar = false; }, 0);
    puxando = null;
    // da pinça sobra um dedo: ele continua arrastando
    if (dedos.size === 1) { const [id, d] = [...dedos][0]; segurar(id, d.x, d.y, true); } else raiz.classList.remove('arrastando');
  };
  palco.addEventListener('pointerup', soltar);
  palco.addEventListener('pointercancel', soltar);
  // A rodinha aproxima onde o cursor está; com uma região aberta, afastar volta para o mapa.
  palco.addEventListener('wheel', e => {
    e.preventDefault();
    if (!olhar || puxando?.andou || entrando) return;
    if (aberta) { if (e.deltaY > 0) afastar(); return; }
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    aproximar(e.clientX, e.clientY, Math.exp(entre(-d, -240, 240) * (e.ctrlKey ? 0.01 : 0.0021)));
  }, { passive: false });
  raiz.addEventListener('click', e => { if (acabouDeArrastar) { acabouDeArrastar = false; e.preventDefault(); e.stopPropagation(); } }, true);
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
