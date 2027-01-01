// A página Cultivação (v179): abre pela palavra embaixo da foto do Vesper e ocupa a tela toda. Os textos vêm da tabela
// "cultivo" do banco (só o dono lê; o site é público, então nada deles fica aqui). O desenho é de cultivocena.js.
//
// Endereços: #cultivacao (abertura na primeira vez, depois o corpo inteiro) e #cultivacao/<parte>.
import { criarCena } from './cultivocena.js?v=181';

const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');
// Os quadros dos dois lados, os nomes em cima do corpo (onde cada um aparece, em partes da tela) e o caminho da energia.
const QUADROS = { esquerda: ['O corpo', ['raiz', 'dantian', 'nucleo', 'yang', 'meridianos']], direita: ['O Sonhar', ['metodo', 'companhia', 'dao']] };
const NO_CORPO = { dao: 'e', raiz: 'e', yang: 'e', companhia: 'e', metodo: 'd', meridianos: 'd', nucleo: 'd', dantian: 'd' };
const CAMINHO = [['raiz', 'Absorve'], ['dantian', 'Reúne'], ['nucleo', 'Condensa'], ['meridianos', 'Percorre']];
const ICONES = ['dao', 'raiz', 'nucleo', 'meridianos', 'dantian', 'yang', 'metodo', 'companhia'];

export function criarCultivo({ h, lista, textoMarcado, sair }) {
  const partes = [...lista].sort((a, b) => a.ordem - b.ordem), achar = c => partes.find(p => p.chave === c);
  let cena = null, estado = 'fechado', atual = null, jaVisto = false, aberto = false, animando = null;

  const tela = h('div', { class: 'cultivo-tela', 'aria-hidden': 'true' });
  const icone = c => h('i', { class: 'cultivo-icone', 'aria-hidden': 'true', style: `--n:${ICONES.indexOf(c)}` });
  const voltar = h('button', { type: 'button', class: 'cultivo-voltar', onclick: () => sair() }, '← Vesper');
  const corpoInteiro = h('a', { class: 'cultivo-inteiro', href: '#cultivacao/corpo' }, '← Voltar ao corpo inteiro');

  const abertura = h('div', { class: 'cultivo-abertura' },
    h('h1', { 'aria-label': 'Cultivação' }, [...'Cultivação'].map((l, i) => h('span', { style: `--i:${i}`, 'aria-hidden': 'true' }, l))),
    achar('introducao') && h('p', null, achar('introducao').resumo),
    h('div', { class: 'cultivo-abertura-botoes' },
      h('button', { type: 'button', class: 'cultivo-comecar', onclick: () => { jaVisto = true; location.hash = '#cultivacao/corpo'; } }, 'Começar'),
      achar('introducao') && h('button', { type: 'button', class: 'cultivo-discreto', onclick: () => { jaVisto = true; location.hash = '#cultivacao/introducao'; } }, 'Ler a introdução')));

  // No computador: um quadro de cada lado, com o resumo de cada parte, e os nomes em cima do corpo, com um fio até o lugar.
  const luzes = chave => ({ href: `#cultivacao/${chave}`, 'data-chave': chave, onpointerenter: () => acender(chave), onpointerleave: () => acender(null), onfocus: () => acender(chave), onblur: () => acender(null) });
  const linha = c => achar(c) && h('a', { class: 'cultivo-linha', ...luzes(c) }, icone(c), h('span', null, h('strong', null, achar(c).nome), h('small', null, achar(c).lugar), h('small', { class: 'longo' }, achar(c).resumo)));
  const quadro = ([titulo, chaves]) => h('section', { class: 'cultivo-quadro' }, h('h2', null, titulo), chaves.map(linha));
  const nomes = h('div', { class: 'cultivo-nomes' },
    h('div', { class: 'cultivo-lado esquerda' },
      achar('introducao') && h('a', { class: 'cultivo-quadro cultivo-intro', href: '#cultivacao/introducao' }, h('h1', null, 'Cultivação'), h('p', null, achar('introducao').resumo)),
      quadro(QUADROS.esquerda)),
    h('div', { class: 'cultivo-lado direita' }, quadro(QUADROS.direita),
      h('section', { class: 'cultivo-quadro cultivo-caminho' }, h('h2', null, 'O caminho da energia'), h('div', null, CAMINHO.filter(([c]) => achar(c)).map(([c, faz]) => h('a', luzes(c), icone(c), h('strong', null, faz), h('small', null, achar(c).nome.split(' ')[0])))))),
    Object.keys(NO_CORPO).filter(achar).map(c => h('a', { class: `cultivo-nome no-${c} ${NO_CORPO[c]}`, tabindex: '-1', ...luzes(c) }, h('strong', null, achar(c).nome))));
  const fileira = h('nav', { class: 'cultivo-partes', 'aria-label': 'Partes do cultivo' }, partes.map(p => h('a', { href: `#cultivacao/${p.chave}`, 'data-chave': p.chave }, p.nome)));
  const painel = h('article', { class: 'cultivo-painel', 'aria-live': 'polite' });
  const dica = h('div', { class: 'cultivo-dica', 'aria-hidden': 'true' });
  const anel = h('div', { class: 'cultivo-anel', 'aria-hidden': 'true' });
  const raiz = h('section', { class: 'cultivo', 'aria-label': 'Cultivação', tabindex: '-1', hidden: true }, tela, h('div', { class: 'cultivo-sombra' }), nomes, painel, abertura, fileira, h('div', { class: 'cultivo-topo' }, corpoInteiro, voltar), dica);
  raiz.cena = () => cena;      // para conferir nos testes
  document.body.append(raiz, anel);
  anel.hidden = true;

  let aceso = null;
  function acender(chave) { aceso = chave; for (const a of nomes.querySelectorAll('[data-chave]')) a.classList.toggle('aceso', a.dataset.chave === chave); cena?.realcar(chave); ligarFios(); }

  // O próprio desenho também responde: a parte debaixo do mouse acende, e o clique (ou o toque) abre o texto dela.
  function apontada(e, folga) { const c = estado === 'corpo' || estado === 'parte' ? cena?.qual(e.clientX, e.clientY, folga) : null; return c && c !== atual && achar(c) ? c : null; }
  function apontar(c, e) {
    if (c !== aceso) acender(c);
    tela.style.cursor = c ? 'pointer' : '';
    // O nome acompanha o mouse quando não está escrito ao lado do corpo.
    const mostra = c && (estado === 'parte' || !nomes.querySelector('.cultivo-nome')?.offsetWidth);
    dica.classList.toggle('visivel', !!mostra);
    if (mostra) { dica.textContent = achar(c).nome; dica.style.transform = `translate(${Math.round(e.clientX + 18)}px, ${Math.round(e.clientY + 14)}px)`; }
  }
  tela.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') apontar(apontada(e), e); });
  tela.addEventListener('pointerleave', () => apontar(null));
  tela.addEventListener('click', e => { const c = apontada(e, e.pointerType === 'mouse' ? 9 : 16); if (c) location.hash = `#cultivacao/${c}`; });
  function ligarFios() {
    if (!cena) return;
    if (estado !== 'corpo' || !nomes.offsetWidth) { cena.ligarNomes([]); return; }
    cena.ligarNomes([...nomes.querySelectorAll('.cultivo-nome')].map(a => {
      const r = a.getBoundingClientRect(), dir = a.classList.contains('d');
      return { chave: a.dataset.chave, x: dir ? r.left - 8 : r.right + 8, y: r.top + 12, aceso: a.dataset.chave === aceso };
    }));
  }

  // O texto de uma parte: o resumo ao lado do corpo e, no botão, o texto inteiro.
  function encherPainel(p) {
    const i = partes.indexOf(p), vizinho = d => partes[(i + d + partes.length) % partes.length];
    const inteiro = h('div', { class: 'cultivo-inteiro-texto', id: 'cultivo-texto', hidden: true }, textoMarcado(p.texto));
    const botao = h('button', { type: 'button', class: 'cultivo-ler', 'aria-expanded': 'false', 'aria-controls': 'cultivo-texto', onclick: () => {
      const abre = inteiro.hidden;
      inteiro.hidden = !abre; painel.classList.toggle('lendo', abre); raiz.classList.toggle('lendo', abre);
      botao.textContent = abre ? 'Fechar o texto' : 'Ler o texto inteiro'; botao.setAttribute('aria-expanded', String(abre));
      if (!abre) painel.scrollTop = 0;
      enquadrar();
    } }, 'Ler o texto inteiro');
    painel.classList.remove('lendo'); raiz.classList.remove('lendo');
    painel.replaceChildren(...[
      ICONES.includes(p.chave) && icone(p.chave),
      p.subtitulo && h('p', { class: 'cultivo-sub' }, p.subtitulo),
      h('h2', null, p.nome),
      p.lugar && h('p', { class: 'cultivo-lugar' }, h('b', null, 'Onde fica: '), p.lugar),
      h('p', { class: 'cultivo-resumo' }, p.resumo), botao, inteiro,
      h('div', { class: 'cultivo-vizinhos' }, h('a', { href: `#cultivacao/${vizinho(-1).chave}` }, `‹ ${vizinho(-1).nome}`), h('a', { class: 'cultivo-volta', href: '#cultivacao/corpo' }, 'Voltar ao corpo'), h('a', { href: `#cultivacao/${vizinho(1).chave}` }, `${vizinho(1).nome} ›`)),
    ].filter(Boolean));
    painel.scrollTop = 0;
    painel.classList.remove('chega'); void painel.offsetWidth; painel.classList.add('chega');
  }

  // Onde o corpo fica na tela: no meio, ou abrindo espaço para o texto.
  function enquadrar() {
    if (!cena) return;
    const estreito = innerWidth < 820;
    if (estado === 'parte') cena.focar(atual, estreito ? { x: 0.5, y: raiz.classList.contains('lendo') ? 0.14 : 0.27 } : { x: 0.33, y: 0.48 });
    else if (estado === 'corpo') cena.focar('corpo', { x: 0.5, y: estreito ? 0.46 : 0.48 });
    else cena.focar('dormente', { x: 0.5, y: 0.48 });
  }

  function mostrar(chave) {
    const p = achar(chave);
    atual = p ? chave : null;
    estado = p ? 'parte' : chave === 'corpo' || jaVisto ? 'corpo' : 'abertura';
    raiz.dataset.estado = estado;
    abertura.inert = estado !== 'abertura'; nomes.inert = estado !== 'corpo'; painel.inert = estado !== 'parte'; fileira.inert = estado === 'abertura';
    corpoInteiro.hidden = estado !== 'parte'; voltar.textContent = estado === 'parte' ? 'Fechar' : '← Vesper';
    for (const a of fileira.children) { if (a.dataset.chave === atual) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
    const marcado = fileira.querySelector('[aria-current]');
    if (marcado && fileira.scrollWidth > fileira.clientWidth) fileira.scrollTo({ left: marcado.offsetLeft - (fileira.clientWidth - marcado.offsetWidth) / 2, behavior: 'smooth' });
    if (p) { jaVisto = true; encherPainel(p); }
    if (estado === 'abertura') cena.desmanchar(); else cena.formar(false);
    apontar(null); acender(null); enquadrar();
  }

  // A mudança de página: um círculo de luz nasce na palavra e cresce até virar o outro lugar; na volta, ele se fecha nela.
  async function circulo(de, abrindo) {
    animando?.();
    const r = de?.getBoundingClientRect(), x = r?.width ? r.left + r.width / 2 : innerWidth / 2, y = r?.width ? limitar(r.top + r.height / 2, 0, innerHeight) : innerHeight / 2;
    const raio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 20;
    if (poucoMovimento.matches || document.hidden) return;
    const opcoes = { duration: abrindo ? 1250 : 950, easing: abrindo ? 'cubic-bezier(.6, .02, .25, 1)' : 'cubic-bezier(.5, 0, .3, 1)', fill: 'both' };
    const pequeno = `circle(0px at ${x}px ${y}px)`, grande = `circle(${raio}px at ${x}px ${y}px)`, quadros = abrindo ? [pequeno, grande] : [grande, pequeno];
    Object.assign(anel.style, { left: `${x - raio}px`, top: `${y - raio}px`, width: `${raio * 2}px`, height: `${raio * 2}px` });
    anel.hidden = false;
    const a = raiz.animate({ clipPath: quadros }, opcoes), b = anel.animate({ transform: abrindo ? ['scale(0)', 'scale(1)'] : ['scale(1)', 'scale(0)'], opacity: abrindo ? [1, 1, 0.2] : [0.2, 1, 1] }, opcoes);
    animando = () => { a.cancel(); b.cancel(); anel.hidden = true; animando = null; };
    const meu = animando;
    await a.finished.catch(() => {});
    if (animando === meu) meu();
  }
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

  async function abrir(chave, origem) {
    cena ||= criarCena(tela);
    if (aberto) { mostrar(chave); return; }
    aberto = true;
    raiz.hidden = false; raiz.classList.remove('saindo');
    cena.desmanchar(); cena.ligar(); mostrar(chave);
    document.documentElement.classList.add('indo-cultivo');
    await circulo(origem, true);
    if (!aberto) return;
    // A página de baixo e o fundo dela descansam enquanto esta está aberta.
    document.documentElement.classList.remove('indo-cultivo'); document.documentElement.classList.add('no-cultivo');
    dispatchEvent(new CustomEvent('sonhar', { detail: { aberto: true } }));
    raiz.focus({ preventScroll: true });
    ligarFios();
  }
  // A página de baixo já foi redesenhada quando isto roda; destino é a palavra para onde a luz volta.
  async function fechar(destino) {
    if (!aberto) return;
    aberto = false;
    document.documentElement.classList.remove('no-cultivo', 'indo-cultivo');
    dispatchEvent(new CustomEvent('sonhar', { detail: { aberto: false } }));
    raiz.classList.add('saindo');
    await circulo(destino?.(), false);
    if (aberto) return;
    raiz.hidden = true; cena.desligar(); estado = 'fechado';
  }

  addEventListener('resize', () => { if (aberto) { enquadrar(); ligarFios(); } });
  document.fonts?.ready.then(() => aberto && ligarFios());
  const aoTeclar = e => {
    if (!aberto || !raiz.isConnected || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape') { if (estado === 'parte') location.hash = '#cultivacao/corpo'; else sair(); }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && estado !== 'abertura') {
      const i = atual ? partes.findIndex(p => p.chave === atual) : e.key === 'ArrowRight' ? -1 : 0;
      location.hash = `#cultivacao/${partes[(i + (e.key === 'ArrowRight' ? 1 : -1) + partes.length) % partes.length].chave}`;
    } else return;
    e.preventDefault();
  };
  addEventListener('keydown', aoTeclar);

  return { abrir, fechar, aberto: () => aberto, cena: () => cena,
    remover() { aberto = false; cena?.desligar(); removeEventListener('keydown', aoTeclar); document.documentElement.classList.remove('no-cultivo', 'indo-cultivo'); raiz.remove(); anel.remove(); } };
}
