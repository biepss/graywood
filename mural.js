// O mural do investigador (abas Objetivos e Investigação): cortiça com papéis pregados, as fotos das
// pessoas envolvidas, cartões de lugar e o fio vermelho ligando uma coisa à outra.
// As imagens (cortiça, madeira, papéis, pins, fio e selo de cera) são fotos de domínio público / CC0:
// cortiça, madeira e papel da foto, ambientCG; papéis antigos, pin, linha e selo, Wikimedia Commons.
// Este arquivo só cuida do que se vê e do arrastar; quem grava é render.js (painelObjetivos e painelInvestigacao).
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

const V = 'v=109';
const FUNDO = 'fundo/mural/';
const PAPEIS = 4;               // papel-1.webp a papel-4.webp
const ANCORA = 15;              // distância (px) do alto do papel até onde o pin entra
const LARGURA_MOVER = 700;      // abaixo disso o mural se arruma sozinho e não dá para arrastar

const TENTATIVAS = 72;          // quantas arrumações ele experimenta antes de escolher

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
// Sem marcar e sem lugares, o mural é só de leitura.
// tentativas: quantas arrumações experimentar (um quadro com muitas peças pede menos, para não pesar).
// fiosAtras: o fio passa por trás dos papéis (num quadro cheio de fios, o texto continua legível).
export function criarMural({ h, acoes, tentativas = TENTATIVAS, fiosAtras = false }) {
  const itens = h('div', { class: 'mural-itens' });
  const linhas = h('div', { class: 'mural-fios', 'aria-hidden': 'true' });
  const pinos = h('div', { class: 'mural-pinos', 'aria-hidden': 'true' });
  const luz = h('div', { class: 'mural-luz', 'aria-hidden': 'true' });
  const quadro = h('div', { class: 'mural-quadro' }, itens, linhas, pinos, luz);
  const el = h('div', { class: `mural${fiosAtras ? ' fios-atras' : ''}` }, quadro);

  let nos = [];              // { chave, tipo, id, el, pin, w, h, x, y, salvo, foco, feito }
  let fios = [];             // { a, b, el }
  let larguraUsada = 0;
  let estreou = false;       // a entrada (papéis sendo pregados) acontece uma vez só
  let pedido = 0;
  let arrasto = null;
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
        p.sub.length > 0 && listaSub(p.sub),
        (p.feito || p.quando) && h('div', { class: 'papel-fim' },
          p.quando && h('span', { class: 'papel-quando' }, p.quando),
          p.tempo && (p.tempo === 'pôr'
            ? h('button', { type: 'button', class: 'papel-tempo', onclick: e => { e.stopPropagation(); acoes.tempo(p.id); } }, 'Pôr na Linha do tempo')
            : h('a', { class: 'papel-tempo', href: p.tempo }, 'Na Linha do tempo')))),
      p.feito && h('img', { class: 'papel-selo', src: `${FUNDO}selo.webp?${V}`, alt: p.selo || 'Concluído', draggable: 'false' }));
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

  // dados: { papeis: [{ id, titulo, notas, cor, foco, feito, descartada, marca, selo, quando, tempo, carimbar, sub, x, y }],
  //          fotos: [{ id, nome, iniciais, url, href, carimbo, x, y }], lugares: [{ id, nome, tipo, href, x, y }],
  //          fios: [[chave, chave]] }
  // As chaves são "o<id>" para papel, "p<id>" para pessoa e "l<id>" para lugar.
  function desenhar({ papeis, fotos, lugares = [], fios: ligacoes }) {
    const pin = cor => h('img', { class: 'pino', src: `${FUNDO}pin-${cor || 'vermelho'}.webp?${V}`, alt: '', draggable: 'false' });
    const salvoDe = x => (x.x != null && x.y != null ? { x: Number(x.x), y: Number(x.y) } : null);
    nos = [
      // O pin do papel tem a cor do papel; o das fotos e dos lugares é vermelho.
      ...papeis.map(p => ({ chave: `o${p.id}`, tipo: 'papel', id: p.id, el: papel(p), pin: pin(p.cor), salvo: salvoDe(p), foco: p.foco, feito: p.feito })),
      ...fotos.map(f => {
        const marca = JSON.stringify([f.id, f.nome, f.url, f.href, f.carimbo]);
        if (!guardadas.has(marca)) guardadas.set(marca, polaroide(f));
        return { chave: `p${f.id}`, tipo: 'foto', id: f.id, el: guardadas.get(marca), pin: pin('vermelho'), salvo: salvoDe(f) };
      }),
      ...lugares.map(l => ({ chave: `l${l.id}`, tipo: 'lugar', id: l.id, el: etiqueta(l), pin: pin('vermelho'), salvo: salvoDe(l) })),
    ];
    nos.forEach((n, i) => {
      n.el.dataset.no = n.chave;
      n.el.style.setProperty('--i', i);
      n.el.classList.remove('acesa', 'arrastando');
      n.pin.style.setProperty('--i', i);
    });
    fios = ligacoes.map(([a, b], i) => ({ a: no(a), b: no(b),
      el: h('div', { class: 'fio-vermelho', style: `--j: ${i}; background-position-x: ${-Math.floor(sorte(a + b) * 340)}px` }) }))
      .filter(f => f.a && f.b);
    quadro.classList.remove('foca');
    itens.replaceChildren(...nos.map(n => n.el));
    pinos.replaceChildren(...nos.map(n => n.pin));
    linhas.replaceChildren(...fios.map(f => f.el));
    vigia.disconnect();
    vigia.observe(quadro);
    for (const n of nos) vigia.observe(n.el);
    arrumar();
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

  // Encaixe: cada peça vai para o ponto mais alto que a couber, preferindo ficar perto do que o fio liga
  // a ela e onde o fio não passe por cima do que está escrito. Devolve uma nota (menor é melhor).
  function encaixar(W, estreito, semente) {
    const PASSO = 8, vao = estreito ? 12 : 30, entre = estreito ? 38 : 50;
    const peso = estreito ? 0 : [1.1, .5, .25][semente % 3];   // no celular o fio passa por trás dos papéis
    const n = Math.floor(W / PASSO);
    const alto = new Array(n).fill(estreito ? 46 : 58);
    // O que a pessoa já pregou fica onde está; o resto se encaixa em volta.
    const fixos = estreito ? [] : nos.filter(p => p.salvo);
    for (const p of nos) { p.lugar = null; p.fx = .5; }
    for (const p of fixos) p.lugar = { x: Math.min(W - p.w - 4, Math.max(4, p.salvo.x * W - p.w / 2)), y: Math.max(40, p.salvo.y) };
    for (const p of emOrdem(semente)) {
      if (p.lugar) continue;
      const colunas = Math.min(n, Math.ceil((p.w + vao) / PASSO));
      let melhor = null;
      const perto = vizinhos(p).filter(v => v.lugar);
      const prontos = nos.filter(v => v.lugar);
      const presos = fios.filter(f => f.a.lugar && f.b.lugar).map(f => [furo(f.a), furo(f.b)]);
      const torto = estreito ? 0 : (sorte(p.chave, 3) - .5) * 10, baixo = sorte(p.chave, 4) * (estreito ? 8 : 18);
      for (let c = 0; c + colunas <= n; c++) {
        if (estreito && c && c + colunas < n) continue;   // no celular, só encostado num dos lados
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
        if (peso) {
          for (const v of perto) {
            const la = furo(v);
            custo += atravessa(aqui, la, p, true) * peso;
            for (const o of prontos) custo += atravessa(aqui, la, o, o === v) * peso;
          }
          for (const [a, b] of presos) custo += atravessa(a, b, p) * peso;
        }
        if (p.foco) custo += Math.abs(x + p.w / 2 - W / 2) * .25;
        if (!melhor || custo < melhor.custo) melhor = { c, custo, lugar: p.lugar };
      }
      p.lugar = melhor.lugar;
      for (let k = melhor.c; k < melhor.c + colunas; k++) alto[k] = p.lugar.y + p.h + entre;
    }
    if (!estreito) escolherPinos();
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

  // Experimenta várias ordens de pregar e fica com a melhor. Só procura de novo quando muda o que está no
  // mural (ou a largura); se um papel só cresceu, usa a mesma ordem, para o mural não se embaralhar inteiro.
  let escolha = { marca: '', semente: 0 };
  function procurar(W, estreito) {
    const marca = [W, ...nos.map(n => n.chave + (n.foco ? '*' : '') + (n.feito ? '!' : '')), ...fios.map(f => f.a.chave + f.b.chave)].join(' ');
    if (marca !== escolha.marca) {
      escolha = { marca, semente: 0 };
      if (!estreito && !nos.some(n => n.salvo)) {
        let menor = Infinity;
        for (let semente = 0; semente < tentativas; semente++) {
          const nota = encaixar(W, estreito, semente);
          if (nota < menor) { menor = nota; escolha.semente = semente; }
        }
      }
    }
    encaixar(W, estreito, escolha.semente);
    if (!estreito && nos.some(n => n.salvo)) return;
    // Sobrou espaço de um lado: centraliza o conjunto.
    const esq = Math.min(...nos.map(n => n.lugar.x)), dir = Math.max(...nos.map(n => n.lugar.x + n.w));
    for (const n of nos) n.lugar.x += (W - dir - esq) / 2;
  }

  function arrumar() {
    const W = quadro.clientWidth;
    if (!W || arrasto || !letras || !nos.length) return;
    const estreito = W < LARGURA_MOVER;
    larguraUsada = W;
    el.classList.toggle('estreito', estreito);
    quadro.style.setProperty('--w', `${W}px`);
    for (const n of nos) { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }
    procurar(W, estreito);
    for (const n of nos) { n.x = n.lugar.x; n.y = n.lugar.y; }
    if (!estreito) escolherPinos();
    for (const n of nos) { n.el.style.transformOrigin = `${n.fx * 100}% ${ANCORA}px`; colocar(n); }
    fecharAltura();
    for (const f of fios) esticar(f);
    if (!estreou) { estreou = true; estrear(); }
  }

  function fecharAltura() {
    quadro.style.height = `${Math.ceil(Math.max(420, ...nos.map(n => n.y + n.h + 56)))}px`;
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

  // Mudou a largura da tela, ou o tamanho de um papel (a letra carregou, um item foi marcado): arruma de novo.
  const vigia = new ResizeObserver(mudancas => {
    const importa = mudancas.some(m => (m.target === quadro ? quadro.clientWidth !== larguraUsada
      : nos.some(n => n.el === m.target && (n.w !== m.target.offsetWidth || n.h !== m.target.offsetHeight))));
    if (!importa || pedido) return;
    pedido = requestAnimationFrame(() => { pedido = 0; arrumar(); });
  });

  // A chegada: cada papel é pregado no seu lugar e depois os fios se esticam de um pin ao outro.
  function estrear() {
    if (semMovimento.matches) return;
    quadro.classList.add('chegando');
    setTimeout(() => quadro.classList.remove('chegando'), 900 + nos.length * 45 + fios.length * 70 + 900);
  }

  // ---------- Passar o mouse: acende o que o fio liga ----------

  function acender(n) {
    const ligados = n ? vizinhos(n) : [];
    quadro.classList.toggle('foca', ligados.length > 0);
    for (const x of nos) x.el.classList.toggle('acesa', x === n || ligados.includes(x));
    for (const f of fios) f.el.classList.toggle('acesa', f.a === n || f.b === n);
  }
  const doEvento = e => no(e.target.closest?.('[data-no]')?.dataset.no);
  quadro.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !arrasto) acender(doEvento(e)); });
  quadro.addEventListener('pointerleave', () => { if (!arrasto) acender(null); });
  quadro.addEventListener('focusin', e => acender(doEvento(e)));
  quadro.addEventListener('focusout', () => acender(null));

  // A luz do lampião acompanha o mouse; sem mouse, fica parada no alto do mural.
  let pedidoLuz = 0;
  quadro.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || pedidoLuz || semMovimento.matches) return;
    pedidoLuz = requestAnimationFrame(() => {
      pedidoLuz = 0;
      const r = quadro.getBoundingClientRect();
      luz.style.setProperty('--lx', `${e.clientX - r.left}px`);
      luz.style.setProperty('--ly', `${e.clientY - r.top}px`);
    });
  });

  // ---------- Arrastar ----------

  let engolirClique = false;
  quadro.addEventListener('dragstart', e => e.preventDefault());
  quadro.addEventListener('pointerdown', e => {
    engolirClique = false;
    if (!acoes.lugares || e.button || e.pointerType === 'touch' || quadro.clientWidth < LARGURA_MOVER) return;
    if (e.target.closest('input')) return;
    const n = doEvento(e);
    if (!n) return;
    const r = quadro.getBoundingClientRect();
    arrasto = { n, id: e.pointerId, dx: e.clientX - r.left - n.x, dy: e.clientY - r.top - n.y, x0: e.clientX, y0: e.clientY, andou: false };
  });
  quadro.addEventListener('pointermove', e => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    if (!arrasto.andou) {
      if (Math.hypot(e.clientX - arrasto.x0, e.clientY - arrasto.y0) < 6) return;
      arrasto.andou = true;
      quadro.setPointerCapture(e.pointerId);
      quadro.classList.add('mural-movendo');
      acender(null);
      arrasto.n.el.classList.add('arrastando');
      itens.append(arrasto.n.el);     // o papel que se arrasta passa por cima dos outros
    }
    const r = quadro.getBoundingClientRect(), n = arrasto.n;
    n.x = Math.min(quadro.clientWidth - n.w - 4, Math.max(4, e.clientX - r.left - arrasto.dx));
    n.y = Math.max(40, e.clientY - r.top - arrasto.dy);
    colocar(n);
    for (const f of fios) if (f.a === n || f.b === n) esticar(f);
    if (n.y + n.h + 56 > quadro.clientHeight) quadro.style.height = `${n.y + n.h + 56}px`;
    // Perto da beirada da tela, a página anda junto.
    if (e.clientY > innerHeight - 50) scrollBy(0, 14); else if (e.clientY < 90) scrollBy(0, -14);
  });
  const soltar = e => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const { n, andou } = arrasto;
    arrasto = null;
    if (!andou) return;
    engolirClique = e.type === 'pointerup';
    quadro.classList.remove('mural-movendo');
    n.el.classList.remove('arrastando');
    fecharAltura();
    // Depois que se mexe em um, todos ficam onde estão: o mural não se arruma mais sozinho por baixo.
    const mudou = nos.filter(x => x === n || !x.salvo);
    for (const x of mudou) x.salvo = { x: Number(((x.x + x.w / 2) / quadro.clientWidth).toFixed(4)), y: Math.round(x.y) };
    acoes.lugares(mudou.map(x => ({ tipo: x.tipo, id: x.id, ...x.salvo })));
  };
  quadro.addEventListener('pointerup', soltar);
  quadro.addEventListener('pointercancel', soltar);
  // Soltar o papel não pode abrir a ficha nem o objetivo.
  quadro.addEventListener('click', e => { if (engolirClique) { engolirClique = false; e.preventDefault(); e.stopPropagation(); } }, true);

  return { el, desenhar, papel: id => no(`o${id}`)?.el };
}
