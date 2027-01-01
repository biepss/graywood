// O mural do investigador (abas Objetivos e Investigação): cortiça com papéis pregados, as fotos das
// pessoas envolvidas, cartões de lugar e o fio vermelho ligando uma coisa à outra.
// O quadro é uma mesa sem fim, deitada: ocupa quase a tela toda, arrasta-se o fundo para andar e a roda do
// mouse (ou dois dedos) aproxima e afasta. Os papéis ficam num plano próprio (.mural-quadro) que só muda de
// posição e de escala; a cortiça acompanha, para parecer que ela continua para todo lado.
// As imagens (cortiça, madeira, papéis, pins, fio e selo de cera) são fotos de domínio público / CC0:
// cortiça, madeira e papel da foto, ambientCG; papéis antigos, pin, linha e selo, Wikimedia Commons.
// Este arquivo só cuida do que se vê, do arrastar e do zoom; quem grava é render.js (painelObjetivos e painelInvestigacao).
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

const V = 'v=109';
const FUNDO = 'fundo/mural/';
const PAPEIS = 4;               // papel-1.webp a papel-4.webp
const ANCORA = 15;              // distância (px) do alto do papel até onde o pin entra

const TENTATIVAS = 72;          // quantas arrumações ele experimenta antes de escolher
const PROPORCAO = 1.8;          // o quadro arrumado sozinho fica deitado: largura ≈ 1,8 × altura
const REFERENCIA = 1100;        // lugares gravados antes do zoom eram fração da largura da tela (≤ 1): viram px assim
const ZOOM_MAX = 1.6;
const MARGEM = 90;              // quanto do quadro fica sempre à vista, para ele nunca se perder

const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');

// Número de 0 a 1, sempre o mesmo para a mesma chave: os papéis ficam tortos do mesmo jeito a cada visita.
function sorte(chave, n = 0) {
  let x = 2166136261 ^ n;
  for (const c of String(chave)) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

// Contorno levemente irregular, para a folha não ter corte de régua.
function contorno(chave) {
  const pontos = [];
  const passo = [0, 13, 28, 41, 57, 70, 86, 100];
  const desvio = n => (sorte(chave, n) * 2.4).toFixed(1);
  passo.forEach((p, i) => pontos.push(`${p}% ${desvio(i)}px`));
  passo.slice(1).forEach((p, i) => pontos.push(`calc(100% - ${desvio(20 + i)}px) ${p}%`));
  [...passo].reverse().slice(1).forEach((p, i) => pontos.push(`${p}% calc(100% - ${desvio(40 + i)}px)`));
  [...passo].reverse().slice(1, -1).forEach((p, i) => pontos.push(`${desvio(60 + i)}px ${p}%`));
  return `polygon(${pontos.join(', ')})`;
}

// h: o criador de elementos do render.js.
// acoes: { abrir(id), marcar(id, feito), tempo(id), lugares([{ tipo: 'papel', 'foto' ou 'lugar', id, x, y }]) }.
// Sem marcar e sem lugares, o mural é só de leitura (ainda dá para andar e aproximar).
// tentativas: quantas arrumações experimentar (um quadro com muitas peças pede menos, para não pesar).
// fiosAtras: o fio passa por trás dos papéis (num quadro cheio de fios, o texto continua legível).
// Lugar gravado: x é o meio da peça e y o alto dela, em px do quadro (os antigos, x ≤ 1, eram fração).
export function criarMural({ h, acoes, tentativas = TENTATIVAS, fiosAtras = false }) {
  const itens = h('div', { class: 'mural-itens' });
  const linhas = h('div', { class: 'mural-fios', 'aria-hidden': 'true' });
  const pinos = h('div', { class: 'mural-pinos', 'aria-hidden': 'true' });
  const areas = h('div', { class: 'mural-areas' });   // o quadro dividido por assunto (só na Investigação)
  const quadro = h('div', { class: 'mural-quadro' }, areas, itens, linhas, pinos);
  const luz = h('div', { class: 'mural-luz', 'aria-hidden': 'true' });

  const botao = (rotulo, titulo, acao, classe) => h('button', { type: 'button', class: classe || null, title: titulo, 'aria-label': titulo, onclick: acao }, rotulo);
  const noMeio = () => [vista.clientWidth / 2, vista.clientHeight / 2];
  const botaoMenos = botao('−', 'Afastar', () => zoomEm(...noMeio(), cam.z / 1.35, true));
  const botaoMais = botao('+', 'Aproximar', () => zoomEm(...noMeio(), cam.z * 1.35, true));
  const nivel = h('span', { class: 'mural-zoom-nivel' });
  const botaoTudo = botao('Ver tudo', 'Ver o quadro inteiro', () => { mexeu = false; verTudo(true); }, 'mural-zoom-tudo');
  const controles = h('div', { class: 'mural-zoom', role: 'group', 'aria-label': 'Zoom do quadro' }, botaoMenos, nivel, botaoMais, botaoTudo);
  const dica = h('p', { class: 'mural-dica', 'aria-hidden': 'true' }, 'Arraste o fundo para andar · role ou pince para aproximar');
  const vista = h('div', { class: 'mural-vista', tabindex: '0', role: 'group',
    'aria-label': 'Quadro. Setas andam, + e − aproximam e afastam, 0 mostra tudo.' }, quadro, luz, dica, controles);
  const el = h('div', { class: `mural${fiosAtras ? ' fios-atras' : ''}` }, vista);

  let nos = [];              // { chave, tipo, id, el, pin, w, h, x, y, salvo, foco, feito }
  let fios = [];             // { a, b, el }
  let zonas = [];            // { cor, titulo, el, x, y, w, h }: as áreas do quadro, uma por assunto
  let largura = { marca: '', W: 0 };   // a largura em que o quadro se arruma (só muda quando muda o que está nele)
  const tamanho = { w: 0, h: 0 };      // o tamanho do quadro com tudo dentro
  const cam = { x: 0, y: 0, z: 1 };    // onde o quadro está na janela, e a escala
  let mexeu = false;         // a pessoa já andou ou aproximou: o quadro não volta sozinho para o "ver tudo"
  let estreou = false;       // a entrada (papéis sendo pregados) acontece uma vez só
  let mostrarDepois = null;  // papel a mostrar assim que o quadro estiver arrumado
  let pedido = 0;
  let arrasto = null, pan = null, pinca = null;
  const toques = new Map();
  // As letras do mural (de máquina e à mão) mudam o tamanho dos papéis: espera por elas, mas não muito.
  let letras = false;
  quadro.classList.add('esperando');
  const carregar = Promise.all(['400 16px "Special Elite"', '600 18px "Caveat Variable"'].map(f => document.fonts.load(f))).catch(() => {});
  Promise.race([carregar, new Promise(ok => setTimeout(ok, 2500))]).then(() => {
    letras = true;
    quadro.classList.remove('esperando');
    arrumar();
  });

  const no = chave => nos.find(n => n.chave === chave);

  // ---------- Papéis e fotos ----------

  const listaSub = (sub, nivel = 0) => h('ul', { class: 'papel-lista' }, sub.map(f => h('li', { class: f.feito ? 'feito' : null },
    acoes.marcar && h('input', { type: 'checkbox', checked: f.feito, 'aria-label': `Feito: ${f.titulo}`,
      onchange: e => acoes.marcar(f.id, e.target.checked) }),
    h('button', { type: 'button', class: 'papel-item', onclick: e => { e.stopPropagation(); acoes.abrir(f.id); } }, f.titulo),
    f.sub.length > 0 && nivel < 3 && listaSub(f.sub, nivel + 1))));

  const contar = sub => sub.reduce((n, f) => n + 1 + contar(f.sub), 0);

  function papel(p) {
    const folha = h('div', { class: 'papel-folha', style: `background-image: url("${FUNDO}papel-${1 + Math.floor(sorte(p.id, 7) * PAPEIS)}.webp?${V}"); clip-path: ${contorno('p' + p.id)}` });
    return h('article', {
      class: `m-papel${p.foco ? ' foco' : contar(p.sub) > 5 ? ' largo' : ''}${p.feito ? ' feito' : ''}${p.descartada ? ' descartada' : ''}${p.carimbar ? ' carimbando' : ''}`,
      style: `--giro: ${((sorte(p.id, 1) - .5) * (p.foco ? 2.2 : 4.6)).toFixed(2)}deg`,
      onclick: e => { if (!e.target.closest('button, a, input')) acoes.abrir(p.id); },
    },
      folha,
      h('div', { class: 'papel-texto' },
        (p.foco || p.marca) && h('span', { class: 'papel-andamento' }, p.foco ? 'em andamento' : p.marca),
        h('button', { type: 'button', class: 'papel-titulo', onclick: e => { e.stopPropagation(); acoes.abrir(p.id); } }, p.titulo),
        p.notas && h('p', { class: 'papel-notas' }, p.notas),
        p.sabe && h('span', { class: 'papel-sabe' }, 'já se sabe algo'),
        p.sub.length > 0 && listaSub(p.sub),
        (p.feito || p.quando) && h('div', { class: 'papel-fim' },
          p.quando && !p.carimbo && h('span', { class: 'papel-quando' }, p.quando),
          p.tempo && (p.tempo === 'pôr'
            ? h('button', { type: 'button', class: 'papel-tempo', onclick: e => { e.stopPropagation(); acoes.tempo(p.id); } }, 'Pôr na Linha do tempo')
            : h('a', { class: 'papel-tempo', href: p.tempo }, 'Na Linha do tempo')))),
      // Na Investigação, o fim da pista é um carimbo de tinta; nos Objetivos, o selo de cera.
      p.carimbo ? h('span', { class: `papel-carimbo de-${p.carimbo}` }, p.carimbo) : p.feito && h('img', { class: 'papel-selo', src: `${FUNDO}selo.webp?${V}`, alt: p.selo || 'Concluído', draggable: 'false' }));
  }

  // Cartão de lugar: uma etiqueta datilografada, como as de arquivo.
  function etiqueta(l) {
    return h('a', {
      class: 'm-lugar', href: l.href, title: `Abrir o lugar: ${l.nome}`, draggable: 'false',
      style: `--giro: ${((sorte('l' + l.id, 5) - .5) * 7).toFixed(2)}deg`,
    },
      h('span', { class: 'm-lugar-tipo' }, l.tipo || 'lugar'),
      h('span', { class: 'm-lugar-nome' }, l.nome));
  }

  function polaroide(f) {
    return h('a', {
      class: 'polaroide', href: f.href, title: `Abrir a ficha: ${f.nome}`, draggable: 'false',
      style: `--giro: ${((sorte('f' + f.id, 2) - .5) * 9).toFixed(2)}deg`,
    },
      h('span', { class: 'polaroide-foto' },
        f.url ? h('img', { src: f.url, alt: '', draggable: 'false' }) : h('span', { class: 'polaroide-vazia', 'aria-hidden': 'true' }, f.iniciais),
        f.carimbo && h('span', { class: 'polaroide-carimbo' }, f.carimbo)),
      h('span', { class: 'polaroide-nome' }, f.nome));
  }

  // ---------- Montagem ----------

  const guardadas = new Map();   // polaroides já prontas, para a foto não piscar a cada mudança

  // dados: { papeis: [{ id, titulo, notas, cor, foco, feito, descartada, marca, sabe, selo, quando, tempo, carimbar, sub, x, y }],
  //          fotos: [{ id, nome, iniciais, url, href, carimbo, x, y }], lugares: [{ id, nome, tipo, href, x, y }],
  //          fios: [[chave, chave, { aceso, novo }]], zonas: [{ cor, titulo, nota }] }
  // Com zonas, o quadro é dividido por assunto: cada papel fica na área da cor dele, e cada foto ou lugar na área
  // com que tem mais fios. O que foi pregado à mão continua onde a pessoa pôs.
  // As chaves são "o<id>" para papel, "p<id>" para pessoa e "l<id>" para lugar.
  function desenhar({ papeis, fotos, lugares = [], fios: ligacoes, zonas: assuntos = [] }) {
    const doPin = assuntos.length ? 'cinza' : 'vermelho';   // nas áreas por cor, cinza é pessoa ou lugar
    const pin = cor => h('img', { class: 'pino', src: `${FUNDO}pin-${cor || 'vermelho'}.webp?${V}`, alt: '', draggable: 'false' });
    const salvoDe = x => (x.x != null && x.y != null ? { x: Number(x.x), y: Number(x.y) } : null);
    nos = [
      // O pin do papel tem a cor do papel; o das fotos e dos lugares é vermelho.
      ...papeis.map(p => ({ chave: `o${p.id}`, tipo: 'papel', id: p.id, el: papel(p), pin: pin(p.cor), salvo: salvoDe(p), foco: p.foco, feito: p.feito, cor: p.cor, novo: p.novo })),
      ...fotos.map(f => {
        const marca = JSON.stringify([f.id, f.nome, f.url, f.href, f.carimbo]);
        if (!guardadas.has(marca)) guardadas.set(marca, polaroide(f));
        return { chave: `p${f.id}`, tipo: 'foto', id: f.id, el: guardadas.get(marca), pin: pin(doPin), salvo: salvoDe(f) };
      }),
      ...lugares.map(l => ({ chave: `l${l.id}`, tipo: 'lugar', id: l.id, el: etiqueta(l), pin: pin(doPin), salvo: salvoDe(l) })),
    ];
    nos.forEach((n, i) => {
      n.el.dataset.no = n.chave;
      n.el.style.setProperty('--i', i);
      n.el.classList.remove('acesa', 'arrastando');
      n.pin.style.setProperty('--i', i);
    });
    fios = ligacoes.map(([a, b, modo], i) => ({ a: no(a), b: no(b),
      el: h('div', { class: `fio-vermelho${modo?.aceso ? ' aceso' : ''}${modo?.novo ? ' acendendo' : ''}`, style: `--j: ${i}; background-position-x: ${-Math.floor(sorte(a + b) * 340)}px` }) }))
      .filter(f => f.a && f.b);
    repartir(assuntos);
    quadro.classList.remove('foca');
    itens.replaceChildren(...nos.map(n => n.el));
    pinos.replaceChildren(...nos.map(n => n.pin));
    linhas.replaceChildren(...fios.map(f => f.el));
    vigia.disconnect();
    vigia.observe(vista);
    for (const n of nos) vigia.observe(n.el);
    arrumar();
  }

  // ---------- As áreas por assunto ----------

  function repartir(assuntos) {
    zonas = assuntos.map(a => ({ ...a, el: h('section', { class: `m-area cor-${a.cor}` },
      h('h3', { class: 'm-area-titulo' }, a.titulo), a.nota && h('p', { class: 'm-area-nota' }, a.nota)) }));
    areas.replaceChildren(...zonas.map(z => z.el));
    quadro.classList.toggle('por-assunto', zonas.length > 0);
    if (!zonas.length) return;
    for (const n of nos) {
      if (n.tipo === 'papel') { n.zona = zonas.find(z => z.cor === n.cor) || zonas[zonas.length - 1]; continue; }
      const votos = new Map();
      for (const v of vizinhos(n)) if (v.tipo === 'papel') votos.set(v.cor, (votos.get(v.cor) || 0) + 1);
      // Empate: a área que tem menos gente, para nenhuma ficar lotada.
      const gente = z => nos.filter(x => x.tipo !== 'papel' && x.zona === z).length;
      n.zona = [...zonas].sort((a, b) => (votos.get(b.cor) || 0) - (votos.get(a.cor) || 0) || gente(a) - gente(b))[0];
    }
  }

  // Dentro da área: o título no alto; uma fileira de pistas; as pessoas e os lugares no meio, ao alcance de todas;
  // e as outras pistas embaixo. As áreas se encaixam em três colunas, sempre na mais curta.
  function arrumarAreas() {
    const POR_FILA = 3, COLUNA = 246, MIOLO = 26, ENTRE = 64, TOPO = 148;
    const largo = POR_FILA * COLUNA + MIOLO * 2;
    const colunas = Array(Math.min(3, zonas.length)).fill(40);
    for (const z of zonas) {
      const c = colunas.indexOf(Math.min(...colunas));
      z.x = 40 + c * (largo + ENTRE); z.y = colunas[c]; z.w = largo;
      const meus = nos.filter(n => n.zona === z);
      const pistas = [...meus.filter(n => n.tipo === 'papel' && !n.feito), ...meus.filter(n => n.tipo === 'papel' && n.feito)];
      const gente = meus.filter(n => n.tipo !== 'papel');
      let y = z.y + TOPO;
      const fileira = lista => {
        const sobra = (largo - MIOLO * 2 - lista.length * COLUNA) / 2;
        lista.forEach((n, i) => { n.lugar = { x: z.x + MIOLO + sobra + i * COLUNA + (COLUNA - n.w) / 2, y: y + sorte(n.chave, 4) * 10 }; });
        if (lista.length) y += Math.max(...lista.map(n => n.h)) + 52;
      };
      fileira(pistas.slice(0, POR_FILA));
      // As fotos e os lugares, cada um o mais perto possível do meio das pistas que liga.
      const meio = n => { const v = vizinhos(n).filter(x => x.lugar && x.zona === z); return v.length ? v.reduce((t, x) => t + x.lugar.x + x.w / 2, 0) / v.length : z.x + largo / 2; };
      let fila = [];
      const filas = [fila];
      for (const n of [...gente].sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'foto' ? -1 : 1))) {
        if (fila.length && fila.reduce((t, x) => t + x.w + 26, n.w) > largo - MIOLO * 2) filas.push(fila = []);
        fila.push(n);
      }
      for (const f of filas.filter(f => f.length)) {
        f.sort((a, b) => meio(a) - meio(b));
        const total = f.reduce((t, n) => t + n.w, 0), vao = Math.min(70, (largo - MIOLO * 2 - total) / (f.length + 1));
        let x = z.x + (largo - total - vao * (f.length - 1)) / 2;
        for (const n of f) { n.lugar = { x, y: y + sorte(n.chave, 4) * 12 }; x += n.w + vao; }
        y += Math.max(...f.map(n => n.h)) + 48;
      }
      for (let i = POR_FILA; i < pistas.length; i += POR_FILA) fileira(pistas.slice(i, i + POR_FILA));
      z.h = y - z.y - 14;
      colunas[c] = z.y + z.h + ENTRE;
      Object.assign(z.el.style, { left: `${z.x}px`, top: `${z.y}px`, width: `${z.w}px`, height: `${z.h}px` });
    }
    for (const n of nos) if (n.salvo) n.lugar = pregada(n);
    for (const n of nos) n.fx = .5;
    largura = { marca: 'areas', W: 40 + colunas.length * (largo + ENTRE) - ENTRE + 40 };
    tamanho.minimo = Math.max(...zonas.map(z => z.y + z.h)) + 40;
  }

  // Leva a câmera a uma área e apaga o resto; sem cor, volta ao quadro inteiro. aberta(id) diz quais pistas ficam acesas.
  function destacar({ cor = null, mostra = null } = {}) {
    const z = zonas.find(x => x.cor === cor);
    const fica = n => (!z || n.zona === z || (n.tipo !== 'papel' && vizinhos(n).some(v => v.zona === z))) && (n.tipo !== 'papel' || !mostra || mostra(n.id));
    const vale = new Set(nos.filter(n => n.tipo === 'papel' && fica(n)));
    const ha = !!(z || mostra);
    for (const n of nos) {
      const sim = !ha || vale.has(n) || (n.tipo !== 'papel' && vizinhos(n).some(v => vale.has(v)));
      n.el.classList.toggle('fora', !sim); n.pin.classList.toggle('fora', !sim);
    }
    for (const f of fios) f.el.classList.toggle('fora', ha && ![f.a, f.b].some(n => vale.has(n)));
    for (const x of zonas) x.el.classList.toggle('fora', !!z && x !== z);
    if (!tamanho.w) return;
    if (!z) { mexeu = false; verTudo(true); return; }
    const vw = vista.clientWidth, vh = vista.clientHeight;
    cam.z = Math.min(1.1, (vw - 40) / z.w, (vh - 40) / z.h);
    if (vw < 600) cam.z = Math.max(cam.z, .5);
    cam.x = (vw - z.w * cam.z) / 2 - z.x * cam.z;
    cam.y = Math.max(20, (vh - z.h * cam.z) / 2) - z.y * cam.z;
    mexeu = true;
    aplicar(true);
  }

  // ---------- Onde cada coisa fica ----------

  const vizinhos = n => fios.filter(f => f.a === n || f.b === n).map(f => (f.a === n ? f.b : f.a));

  // Ordem de pregar: primeiro o que está em andamento, depois os objetivos na ordem da lista, cada um
  // seguido do que o fio liga a ele; o que já foi concluído fica por último.
  function emOrdem(semente) {
    const ordem = [], visto = new Set();
    const por = n => {
      if (visto.has(n)) return;
      visto.add(n); ordem.push(n);
      const v = vizinhos(n);
      for (const f of v.filter(x => x.tipo !== 'papel')) por(f);
      for (const o of v.filter(x => x.tipo === 'papel' && !x.feito)) por(o);
    };
    const focos = nos.filter(n => n.foco && !n.feito);
    for (const n of focos) { visto.add(n); ordem.push(n); }
    for (const n of focos) for (const v of vizinhos(n)) if (!v.feito) por(v);
    for (const n of nos) if (n.tipo === 'papel' && !n.feito) por(n);
    for (const n of nos) por(n);
    if (!semente) return ordem;
    // As outras tentativas embaralham um pouco essa ordem (sempre igual para a mesma semente).
    const peso = new Map(ordem.map((n, i) => [n, n.foco ? i : n.feito ? 999 + i : i + (sorte(n.chave, 100 + semente) - .5) * 26 + focos.length]));
    return ordem.sort((a, b) => peso.get(a) - peso.get(b));
  }

  // Onde uma peça já pregada à mão fica (o canto de cima, à esquerda).
  const pregada = n => ({ x: Math.max(4, (n.salvo.x <= 1.5 ? n.salvo.x * REFERENCIA : n.salvo.x) - n.w / 2), y: Math.max(40, n.salvo.y) });

  // Encaixe: cada peça vai para o ponto mais alto que a couber, preferindo ficar perto do que o fio liga
  // a ela e onde o fio não passe por cima do que está escrito. Devolve uma nota (menor é melhor).
  function encaixar(W, semente) {
    const PASSO = Math.max(8, Math.round(W / 170)), vao = 30, entre = 50;
    const peso = [1.1, .5, .25][semente % 3];
    const n = Math.floor(W / PASSO);
    const alto = new Array(n).fill(58);
    // O que a pessoa já pregou fica onde está; o resto se encaixa em volta.
    const fixos = nos.filter(p => p.salvo);
    for (const p of nos) { p.lugar = null; p.fx = .5; }
    for (const p of fixos) p.lugar = pregada(p);
    for (const p of emOrdem(semente)) {
      if (p.lugar) continue;
      const colunas = Math.min(n, Math.ceil((p.w + vao) / PASSO));
      let melhor = null;
      const perto = vizinhos(p).filter(v => v.lugar);
      const prontos = nos.filter(v => v.lugar);
      const presos = fios.filter(f => f.a.lugar && f.b.lugar).map(f => [furo(f.a), furo(f.b)]);
      const torto = (sorte(p.chave, 3) - .5) * 10, baixo = sorte(p.chave, 4) * 18;
      for (let c = 0; c + colunas <= n; c++) {
        let y = 0, vazio = 0;
        for (let k = c; k < c + colunas; k++) y = Math.max(y, alto[k]);
        const x = Math.min(W - p.w - 6, Math.max(6, c * PASSO + vao / 2 + torto));
        for (let bateu = true; bateu;) {
          bateu = false;
          for (const f of fixos) {
            if (x < f.lugar.x + f.w + vao && f.lugar.x < x + p.w + vao && y + baixo < f.lugar.y + f.h + entre && f.lugar.y < y + baixo + p.h + entre) {
              y = f.lugar.y + f.h + entre - baixo + 1;
              bateu = true;
            }
          }
        }
        for (let k = c; k < c + colunas; k++) vazio += y - alto[k];
        p.lugar = { x, y: y + baixo };
        const aqui = furo(p);
        let custo = y + (vazio / colunas) * .55;
        for (const v of perto) custo += Math.hypot(furo(v).x - aqui.x, furo(v).y - aqui.y) * (.4 / perto.length);
        for (const v of perto) {
          const la = furo(v);
          custo += atravessa(aqui, la, p, true) * peso;
          for (const o of prontos) custo += atravessa(aqui, la, o, o === v) * peso;
        }
        for (const [a, b] of presos) custo += atravessa(a, b, p) * peso;
        if (p.foco) custo += Math.abs(x + p.w / 2 - W / 2) * .25;
        if (!melhor || custo < melhor.custo) melhor = { c, custo, lugar: p.lugar };
      }
      p.lugar = melhor.lugar;
      for (let k = melhor.c; k < melhor.c + colunas; k++) alto[k] = p.lugar.y + p.h + entre;
    }
    escolherPinos();
    let nota = Math.max(...alto);
    for (const f of fios) {
      const a = furo(f.a), b = furo(f.b);
      nota += Math.hypot(b.x - a.x, b.y - a.y) * .2;
      for (const x of nos) nota += atravessa(a, b, x, x === f.a || x === f.b) * .9;
    }
    return nota;
  }

  // Onde o pin de uma peça fura a cortiça, e quantos pixels de um fio passam por cima dela
  // (na foto incomoda menos do que no texto). Na peça de onde o fio sai, a beirada de cima não conta.
  const furo = n => ({ x: n.lugar.x + n.w * n.fx, y: n.lugar.y + ANCORA });
  function atravessa(a, b, n, dela = false) {
    if (n.foco) return 0;   // o papel em andamento fica por cima do fio
    const dx = b.x - a.x, dy = b.y - a.y;
    const x0 = n.lugar.x + 6, x1 = n.lugar.x + n.w - 6, y0 = n.lugar.y + (dela ? 24 : 2), y1 = n.lugar.y + n.h;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < .01) { if (a.x < x0 || a.x > x1) return 0; } else {
      const p = (x0 - a.x) / dx, q = (x1 - a.x) / dx;
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    if (Math.abs(dy) < .01) { if (a.y < y0 || a.y > y1) return 0; } else {
      const p = (y0 - a.y) / dy, q = (y1 - a.y) / dy;
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    return t1 > t0 ? (t1 - t0) * Math.hypot(dx, dy) * (n.tipo !== 'foto' ? 2 : dela ? .25 : .9) : 0;
  }

  // O pin fica no meio do papel, a não ser que num dos cantos o fio deixe de riscar o que está escrito.
  function escolherPinos() {
    for (const n of nos) {
      const meus = n.tipo === 'papel' ? fios.filter(f => f.a === n || f.b === n) : [];
      if (!meus.length) continue;
      let melhor = null;
      for (const fx of [.5, .13, .87]) {
        n.fx = fx;
        let custo = fx === .5 ? 0 : 30;
        for (const f of meus) for (const x of nos) custo += atravessa(furo(f.a), furo(f.b), x, x === f.a || x === f.b);
        if (!melhor || custo < melhor.custo) melhor = { fx, custo };
      }
      n.fx = melhor.fx;
    }
  }

  // A largura do quadro deitado: pela área das peças, para ele sair mais largo do que alto. Uma arrumação
  // rápida confere a altura; se ainda ficou em pé, alarga uma vez. Peças pregadas à mão nunca ficam de fora.
  function escolherLargura() {
    const marca = nos.map(n => n.chave).join(' ');
    if (largura.marca === marca) return largura.W;
    const pregadas = nos.filter(n => n.salvo).map(n => pregada(n).x + n.w + 40);
    const area = nos.reduce((s, n) => s + (n.w + 30) * (n.h + 50), 0);
    let W = Math.max(900, Math.round(Math.sqrt(area * 1.35 * PROPORCAO) / 20) * 20, ...pregadas);
    if (!pregadas.length) {
      encaixar(W, 0);
      const H = Math.max(...nos.map(n => n.lugar.y + n.h));
      if (H * PROPORCAO > W * 1.15) W = Math.round(Math.sqrt(W * H * PROPORCAO) / 20) * 20;
    }
    largura = { marca, W };
    return W;
  }

  // Experimenta várias ordens de pregar e fica com a melhor. Só procura de novo quando muda o que está no
  // mural (ou a largura); se um papel só cresceu, usa a mesma ordem, para o mural não se embaralhar inteiro.
  let escolha = { marca: '', semente: 0 };
  function procurar(W) {
    const marca = [W, ...nos.map(n => n.chave + (n.foco ? '*' : '') + (n.feito ? '!' : '')), ...fios.map(f => f.a.chave + f.b.chave)].join(' ');
    if (marca !== escolha.marca) {
      escolha = { marca, semente: 0 };
      if (!nos.some(n => n.salvo)) {
        let menor = Infinity;
        for (let semente = 0; semente < tentativas; semente++) {
          const nota = encaixar(W, semente);
          if (nota < menor) { menor = nota; escolha.semente = semente; }
        }
      }
    }
    encaixar(W, escolha.semente);
    if (nos.some(n => n.salvo)) return;
    // Sobrou espaço de um lado: centraliza o conjunto.
    const esq = Math.min(...nos.map(n => n.lugar.x)), dir = Math.max(...nos.map(n => n.lugar.x + n.w));
    for (const n of nos) n.lugar.x += (W - dir - esq) / 2;
  }

  function arrumar() {
    if (!vista.clientWidth || arrasto || !letras || !nos.length) return;
    for (const n of nos) { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }
    if (zonas.length) arrumarAreas(); else procurar(escolherLargura());
    for (const n of nos) { n.x = n.lugar.x; n.y = n.lugar.y; }
    escolherPinos();
    for (const n of nos) { n.el.style.transformOrigin = `${n.fx * 100}% ${ANCORA}px`; colocar(n); }
    fecharTamanho();
    for (const f of fios) esticar(f);
    if (!mexeu) verTudo(false); else aplicar();
    if (!estreou) { estreou = true; estrear(); }
    if (mostrarDepois != null) { const id = mostrarDepois; mostrarDepois = null; mostrar(id); }
  }

  function fecharTamanho() {
    tamanho.w = Math.ceil(Math.max(largura.W, ...nos.map(n => n.x + n.w + 40)));
    tamanho.h = Math.ceil(Math.max(420, zonas.length ? tamanho.minimo : 0, ...nos.map(n => n.y + n.h + 56)));
    quadro.style.width = `${tamanho.w}px`;
    quadro.style.height = `${tamanho.h}px`;
  }

  function colocar(n) {
    n.el.style.left = `${n.x}px`;
    n.el.style.top = `${n.y}px`;
    n.pin.style.left = `${n.x + n.w * n.fx}px`;
    n.pin.style.top = `${n.y + ANCORA}px`;
  }

  // O fio sai de um pin e chega no outro, logo acima de onde a agulha entra no papel.
  function esticar(f) {
    const ax = f.a.x + f.a.w * f.a.fx - 2, ay = f.a.y + ANCORA - 5;
    const bx = f.b.x + f.b.w * f.b.fx - 2, by = f.b.y + ANCORA - 5;
    f.el.style.width = `${Math.hypot(bx - ax, by - ay).toFixed(1)}px`;
    f.el.style.transform = `translate(${ax.toFixed(1)}px, ${ay.toFixed(1)}px) rotate(${Math.atan2(by - ay, bx - ax).toFixed(4)}rad)`;
  }

  // Mudou o tamanho de um papel (a letra carregou, um item foi marcado): arruma de novo.
  // Mudou o tamanho da janela: só reenquadra (ou arruma, se ainda não tinha dado, com a aba escondida).
  const vigia = new ResizeObserver(mudancas => {
    let refazer = !tamanho.w, janela = false;
    for (const m of mudancas) {
      if (m.target === vista) janela = true;
      else if (nos.some(n => n.el === m.target && (n.w !== m.target.offsetWidth || n.h !== m.target.offsetHeight))) refazer = true;
    }
    if (refazer) {
      if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; arrumar(); });
    } else if (janela && tamanho.w) {
      if (mexeu) aplicar(); else verTudo(false);
    }
  });

  // A chegada: cada papel é pregado no seu lugar e depois os fios se esticam de um pin ao outro.
  // Num quadro cheio os passos encurtam, para a chegada não demorar mais do que uns segundos.
  function estrear() {
    const passoI = Math.min(45, 1300 / nos.length), passoJ = Math.min(70, 1500 / (fios.length || 1));
    const fim = semMovimento.matches ? 0 : 900 + nos.length * passoI + fios.length * passoJ + 900;
    quadro.style.setProperty('--passo-i', `${passoI.toFixed(1)}ms`);
    quadro.style.setProperty('--passo-j', `${passoJ.toFixed(1)}ms`);
    // As pistas resolvidas desde a última visita levam o carimbo depois que tudo chegou, uma de cada vez.
    nos.filter(n => n.novo).forEach((n, k) => {
      const atraso = `${Math.round(fim + k * 320)}ms`;
      n.el.style.setProperty('--atraso', atraso);
      for (const f of fios) if (f.a === n || f.b === n) f.el.style.setProperty('--atraso', atraso);
    });
    acoes.estreou?.();
    if (semMovimento.matches) return;
    quadro.classList.add('chegando');
    setTimeout(() => quadro.classList.remove('chegando'), fim);
  }

  // ---------- Andar e aproximar ----------

  // A escala mínima é a de ver o quadro inteiro (não precisa ir além disso).
  const enquadra = () => Math.min(1, (vista.clientWidth - 32) / tamanho.w, (vista.clientHeight - 32) / tamanho.h);
  const zMin = () => Math.max(.08, Math.min(enquadra(), .6));

  function aplicar(suave = false) {
    const vw = vista.clientWidth, vh = vista.clientHeight, m = Math.min(MARGEM, vw / 3, vh / 3);
    cam.z = Math.min(ZOOM_MAX, Math.max(zMin(), cam.z));
    cam.x = Math.min(vw - m, Math.max(m - tamanho.w * cam.z, cam.x));
    cam.y = Math.min(vh - m, Math.max(m - tamanho.h * cam.z, cam.y));
    vista.classList.toggle('suave', suave && !semMovimento.matches);
    quadro.style.transform = `translate(${cam.x.toFixed(1)}px, ${cam.y.toFixed(1)}px) scale(${cam.z.toFixed(4)})`;
    vista.style.setProperty('--cx', `${cam.x.toFixed(1)}px`);
    vista.style.setProperty('--cy', `${cam.y.toFixed(1)}px`);
    vista.style.setProperty('--cz', cam.z.toFixed(4));
    vista.style.setProperty('--w', `${vw}px`);
    botaoMais.disabled = cam.z >= ZOOM_MAX - .001;
    botaoMenos.disabled = cam.z <= zMin() + .001;
    nivel.textContent = `${Math.round(cam.z * 100)}%`;
  }

  // O quadro inteiro na janela. Num celular, começa um pouco mais perto (dá para afastar).
  function verTudo(suave) {
    if (!tamanho.w || !vista.clientWidth) return;
    const vw = vista.clientWidth, vh = vista.clientHeight;
    cam.z = Math.max(.08, enquadra(), vw < 600 && !suave ? .3 : 0);
    // Cabe na altura: fica no meio. Não cabe (celular): começa pelo alto.
    cam.x = (vw - tamanho.w * cam.z) / 2;
    cam.y = tamanho.h * cam.z <= vh ? (vh - tamanho.h * cam.z) / 2 : 16;
    aplicar(suave);
  }

  // Aproxima ou afasta mantendo parado o ponto (px, py) da janela.
  function zoomEm(px, py, z, suave = false) {
    z = Math.min(ZOOM_MAX, Math.max(zMin(), z));
    const lx = (px - cam.x) / cam.z, ly = (py - cam.y) / cam.z;
    cam.z = z; cam.x = px - lx * z; cam.y = py - ly * z;
    usou();
    aplicar(suave);
  }

  // Leva uma peça para o meio da janela (se ela estiver fora ou quase).
  function mostrarNo(n, suave = true, sempre = false) {
    const vw = vista.clientWidth, vh = vista.clientHeight;
    const sx = cam.x + n.x * cam.z, sy = cam.y + n.y * cam.z, sw = n.w * cam.z, sh = n.h * cam.z;
    if (!sempre && sx > 20 && sy > 20 && sx + sw < vw - 20 && sy + Math.min(sh, vh / 2) < vh - 20) return;
    cam.x = vw / 2 - (n.x + n.w / 2) * cam.z;
    cam.y = vh / 2 - (n.y + Math.min(n.h, vh / cam.z) / 2) * cam.z;
    mexeu = true;
    aplicar(suave);
  }

  // Para o render.js: mostrar um papel (o que acabou de ganhar o selo, por exemplo).
  function mostrar(id) {
    const n = no(`o${id}`);
    if (!n) return;
    if (!tamanho.w || n.x == null) { mostrarDepois = id; return; }
    if (cam.z < .75) cam.z = Math.min(.9, ZOOM_MAX);
    mostrarNo(n, true, true);
    vista.scrollIntoView({ block: 'nearest', behavior: semMovimento.matches ? 'auto' : 'smooth' });
  }

  const usou = () => { mexeu = true; vista.classList.add('usada'); };
  const logico = e => {
    const r = vista.getBoundingClientRect();
    return { x: (e.clientX - r.left - cam.x) / cam.z, y: (e.clientY - r.top - cam.y) / cam.z };
  };

  // A roda aproxima e afasta. Só quando o quadro está inteiro na tela (senão a página rola, para ninguém
  // ficar preso ao passar por ele), e no limite do zoom a roda volta a rolar a página.
  vista.addEventListener('wheel', e => {
    if (!tamanho.w) return;
    const r = vista.getBoundingClientRect();
    if (r.top < -8 || r.bottom > innerHeight + 8) return;
    const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    const z = Math.min(ZOOM_MAX, Math.max(zMin(), cam.z * Math.exp(-dy * (e.ctrlKey ? .01 : .0018))));
    if (Math.abs(z - cam.z) < .0005) return;
    e.preventDefault();
    zoomEm(e.clientX - r.left, e.clientY - r.top, z);
  }, { passive: false });

  // Teclado, com o quadro em foco: setas andam, + e − aproximam, 0 mostra tudo.
  vista.addEventListener('keydown', e => {
    if (e.target !== vista || e.altKey || e.ctrlKey || e.metaKey) return;
    const andar = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (andar) { cam.x += andar[0]; cam.y += andar[1]; usou(); aplicar(); }
    else if (e.key === '+' || e.key === '=') zoomEm(...noMeio(), cam.z * 1.25, true);
    else if (e.key === '-' || e.key === '_') zoomEm(...noMeio(), cam.z / 1.25, true);
    else if (e.key === '0') { mexeu = false; verTudo(true); }
    else return;
    e.preventDefault();
  });

  // ---------- Passar o mouse: acende o que o fio liga ----------

  function acender(n) {
    const ligados = n ? vizinhos(n) : [];
    quadro.classList.toggle('foca', ligados.length > 0);
    for (const x of nos) x.el.classList.toggle('acesa', x === n || ligados.includes(x));
    for (const f of fios) f.el.classList.toggle('acesa', f.a === n || f.b === n);
  }
  const doEvento = e => no(e.target.closest?.('[data-no]')?.dataset.no);
  const ocupado = () => arrasto?.andou || pan?.andou || pinca;
  vista.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !ocupado()) acender(doEvento(e)); });
  vista.addEventListener('pointerleave', () => { if (!ocupado()) acender(null); });
  // Com o teclado, a peça que ganha o foco acende e vem para a vista.
  vista.addEventListener('focusin', e => {
    const n = doEvento(e);
    acender(n);
    if (n && n.x != null && e.target.matches(':focus-visible')) mostrarNo(n);
  });
  vista.addEventListener('focusout', () => acender(null));

  // A luz do lampião acompanha o mouse; sem mouse, fica parada no alto do quadro.
  let pedidoLuz = 0;
  vista.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || pedidoLuz || semMovimento.matches) return;
    pedidoLuz = requestAnimationFrame(() => {
      pedidoLuz = 0;
      const r = vista.getBoundingClientRect();
      luz.style.setProperty('--lx', `${e.clientX - r.left}px`);
      luz.style.setProperty('--ly', `${e.clientY - r.top}px`);
    });
  });

  // ---------- Arrastar: o fundo anda; um papel ou uma foto (com mouse) muda de lugar ----------
  // No toque, um dedo anda pelo quadro e dois aproximam; tocar sem arrastar abre a peça.

  let engolirClique = false;
  vista.addEventListener('dragstart', e => e.preventDefault());
  // Prende o ponteiro ao quadro enquanto arrasta (se o navegador já o soltou, segue sem prender).
  const capturar = id => { try { vista.setPointerCapture(id); } catch { /* ponteiro já solto */ } };

  function comecarPinca() {
    const [a, b] = [...toques.values()];
    const r = vista.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    pinca = { d0: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)), z0: cam.z, lx: (mx - cam.x) / cam.z, ly: (my - cam.y) / cam.z };
    pan = null;
    if (arrasto) soltarPapel({ pointerId: arrasto.id, type: 'pointercancel' });
    usou();
  }
  function moverPinca() {
    const [a, b] = [...toques.values()];
    if (!a || !b) return;
    const r = vista.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    cam.z = Math.min(ZOOM_MAX, Math.max(zMin(), pinca.z0 * Math.hypot(b.x - a.x, b.y - a.y) / pinca.d0));
    cam.x = mx - pinca.lx * cam.z;
    cam.y = my - pinca.ly * cam.z;
    aplicar();
  }

  vista.addEventListener('pointerdown', e => {
    engolirClique = false;
    if (e.button || e.target.closest('.mural-zoom, input, select, textarea')) return;
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 2) { comecarPinca(); return; }
    if (toques.size > 2) return;
    const n = doEvento(e);
    if (n && acoes.lugares && e.pointerType !== 'touch' && n.x != null) {
      const p = logico(e);
      arrasto = { n, id: e.pointerId, dx: p.x - n.x, dy: p.y - n.y, x0: e.clientX, y0: e.clientY, andou: false };
      return;
    }
    pan = { id: e.pointerId, x0: e.clientX, y0: e.clientY, cx: cam.x, cy: cam.y, andou: false };
  });

  vista.addEventListener('pointermove', e => {
    if (toques.has(e.pointerId)) toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinca) { if (toques.size >= 2) moverPinca(); return; }
    if (arrasto && e.pointerId === arrasto.id) { moverPapel(e); return; }
    if (!pan || e.pointerId !== pan.id) return;
    if (!pan.andou) {
      if (Math.hypot(e.clientX - pan.x0, e.clientY - pan.y0) < 6) return;
      pan.andou = true;
      capturar(e.pointerId);
      vista.classList.add('mural-movendo');
      acender(null);
      usou();
    }
    cam.x = pan.cx + e.clientX - pan.x0;
    cam.y = pan.cy + e.clientY - pan.y0;
    aplicar();
  });

  function moverPapel(e) {
    const n = arrasto.n;
    if (!arrasto.andou) {
      if (Math.hypot(e.clientX - arrasto.x0, e.clientY - arrasto.y0) < 6) return;
      arrasto.andou = true;
      capturar(e.pointerId);
      vista.classList.add('mural-movendo');
      acender(null);
      n.el.classList.add('arrastando');
      itens.append(n.el);     // o papel que se arrasta passa por cima dos outros
    }
    const p = logico(e);
    n.x = Math.max(4, p.x - arrasto.dx);
    n.y = Math.max(40, p.y - arrasto.dy);
    colocar(n);
    for (const f of fios) if (f.a === n || f.b === n) esticar(f);
    // A mesa cresce para onde a peça for.
    if (n.x + n.w + 40 > tamanho.w || n.y + n.h + 56 > tamanho.h) {
      tamanho.w = Math.max(tamanho.w, Math.ceil(n.x + n.w + 40));
      tamanho.h = Math.max(tamanho.h, Math.ceil(n.y + n.h + 56));
      quadro.style.width = `${tamanho.w}px`;
      quadro.style.height = `${tamanho.h}px`;
    }
    // Perto da beirada da janela, o quadro anda junto.
    const r = vista.getBoundingClientRect(), B = 40;
    const vx = e.clientX < r.left + B ? 14 : e.clientX > r.right - B ? -14 : 0;
    const vy = e.clientY < r.top + B ? 14 : e.clientY > r.bottom - B ? -14 : 0;
    if (vx || vy) { cam.x += vx; cam.y += vy; aplicar(); }
  }

  function soltarPapel(e) {
    const { n, andou } = arrasto;
    arrasto = null;
    if (!andou) return;
    engolirClique = e.type === 'pointerup';
    vista.classList.remove('mural-movendo');
    n.el.classList.remove('arrastando');
    fecharTamanho();
    aplicar();
    // Depois que se mexe em um, todos ficam onde estão: o mural não se arruma mais sozinho por baixo.
    // (No quadro por assunto não é preciso: cada um tem a sua vaga, e só o que se mexeu muda.)
    const mudou = nos.filter(x => x === n || (!x.salvo && !zonas.length));
    for (const x of mudou) x.salvo = { x: Math.round(x.x + x.w / 2), y: Math.round(x.y) };
    acoes.lugares(mudou.map(x => ({ tipo: x.tipo, id: x.id, ...x.salvo })));
  }

  const soltar = e => {
    toques.delete(e.pointerId);
    if (pinca) {
      if (toques.size < 2) { pinca = null; engolirClique = true; }
      return;
    }
    if (arrasto && e.pointerId === arrasto.id) { soltarPapel(e); return; }
    if (pan && e.pointerId === pan.id) {
      if (pan.andou) { engolirClique = e.type === 'pointerup'; vista.classList.remove('mural-movendo'); }
      pan = null;
    }
  };
  vista.addEventListener('pointerup', soltar);
  vista.addEventListener('pointercancel', soltar);
  // Soltar o papel (ou o fundo) depois de arrastar não pode abrir a ficha nem o objetivo.
  vista.addEventListener('click', e => { if (engolirClique) { engolirClique = false; e.preventDefault(); e.stopPropagation(); } }, true);

  return { el, desenhar, mostrar, destacar, papel: id => no(`o${id}`)?.el };
}
