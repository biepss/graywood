// Monta todas as abas a partir dos dados do banco.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

const ABAS = [
  ['visao', 'Visão geral'],
  ['tempo', 'Linha do tempo'],
  ['pessoas', 'Pessoas'],
  ['lugares', 'Lugares'],
  ['obsidianas', 'Obsidianas'],
  ['arquivo', 'Arquivo'],
  ['duvidas', 'Dúvidas'],
  ['conclusoes', 'Conclusões'],
];

const CATEGORIAS = {
  perfil: 'Perfil',
  historia: 'Histórias',
  obsidiana: 'Textos de obsidiana',
  nucleo: 'Fichas do núcleo',
  linha_do_tempo: 'Linha do tempo',
  regras: 'Regras do servidor',
};

function h(tag, atributos, ...filhos) {
  const el = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos || {})) {
    if (valor == null || valor === false) continue;
    if (nome === 'class') el.className = valor;
    else if (nome.startsWith('on')) el.addEventListener(nome.slice(2), valor);
    else el.setAttribute(nome, valor === true ? '' : valor);
  }
  for (const filho of filhos.flat(Infinity)) {
    if (filho == null || filho === false || filho === '') continue;
    el.append(filho instanceof Node ? filho : String(filho));
  }
  return el;
}

function paragrafos(texto) {
  return String(texto || '').split(/\n\s*\n/).map(trecho => h('p', null, trecho));
}

function fontes(ids) {
  if (!ids || !ids.length) return null;
  return h('p', { class: 'fontes' }, 'Fontes: ',
    ids.map((id, i) => [i ? ', ' : '', h('a', { href: `#arquivo/${Number(id)}` }, `nº ${Number(id)}`)]));
}

function agrupar(lista, chave) {
  const grupos = new Map();
  for (const item of lista) {
    const k = item[chave] || 'Outros';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(item);
  }
  return grupos;
}

function painel(id, titulo, introducao, ...conteudo) {
  return h('section', { id: `painel-${id}`, class: 'painel', hidden: true },
    titulo && h('h2', null, titulo),
    introducao && h('p', { class: 'intro' }, introducao),
    conteudo);
}

// ---------- Visão geral ----------

function painelVisao(d) {
  const valor = (secao, campo) => d.perfil.find(p => p.secao === secao && p.campo === campo)?.valor;
  const nome = valor('Identidade', 'Nome') || 'Personagem';
  const epigrafe = d.perfil.find(p => p.secao === 'Epígrafe')?.valor;
  const apego = valor('Personalidade', 'Apego');
  const destaques = [
    valor('Personalidade', 'MBTI'),
    valor('Personalidade', 'Eneagrama'),
    apego && `Apego ${apego.toLowerCase()}`,
    valor('Identidade', 'Altura'),
    valor('Essência', 'Hora do dia'),
  ].filter(Boolean);

  const heroi = h('div', { class: 'heroi' },
    h('h1', null, nome),
    epigrafe && h('blockquote', null, epigrafe),
    h('ul', { class: 'chips' }, destaques.map(t => h('li', null, t))));

  const secoes = agrupar(d.perfil.filter(p => p.secao !== 'Epígrafe'), 'secao');
  const blocos = [];
  for (const [secao, campos] of secoes) {
    if (secao.startsWith('Traços')) {
      blocos.push(h('div', { class: 'bloco' }, h('h3', null, secao),
        campos.map(c => {
          const n = Math.max(0, Math.min(100, parseInt(c.valor, 10) || 0));
          return h('div', { class: 'traco' },
            h('span', { class: 'traco-nome' }, c.campo),
            h('span', { class: 'barra', role: 'img', 'aria-label': `${c.campo}: ${n} de 100` },
              h('span', { class: 'barra-cheia', style: `width:${n}%` })),
            h('span', { class: 'traco-valor' }, String(n)));
        }),
        fontes([...new Set(campos.flatMap(c => c.fontes))])));
      continue;
    }
    const lista = h('dl', { class: 'campos' }, campos.map(c => h('div', { class: 'campo' },
      h('dt', null, c.campo), h('dd', null, c.valor, fontes(c.fontes)))));
    blocos.push(secao === 'Intimidade'
      ? h('details', { class: 'bloco' }, h('summary', null, h('h3', null, secao, ' (+18)')), lista)
      : h('div', { class: 'bloco' }, h('h3', null, secao), lista));
  }
  return painel('visao', null, null, heroi, h('div', { class: 'grade-blocos' }, blocos));
}

// ---------- Linha do tempo ----------

function painelTempo(d) {
  const itens = d.eventos.map(e => h('li', { class: `evento${e.certeza === 'hipótese' ? ' hipotese' : ''}` },
    h('div', { class: 'quando' }, e.quando || (e.ano ?? '')),
    h('div', { class: 'evento-corpo' },
      h('h3', null, e.titulo, e.certeza === 'hipótese' && h('span', { class: 'etiqueta' }, 'hipótese')),
      e.descricao && h('p', null, e.descricao),
      e.lugar && h('p', { class: 'lugar' }, e.lugar),
      fontes(e.fontes))));
  return painel('tempo', 'Linha do tempo',
    'Do mais antigo ao mais recente. Itens tracejados ainda são hipóteses.',
    h('ol', { class: 'linha' }, itens));
}

// ---------- Pessoas ----------

function painelPessoas(d) {
  const porId = new Map(d.pessoas.map(p => [p.id, p]));
  const visiveis = d.pessoas.filter(p => p.grupo !== 'Protagonista');
  const grupos = [];
  // O núcleo de Vesper vem primeiro; os outros grupos seguem a ordem do banco.
  const ordenados = [...agrupar(visiveis, 'grupo')].sort(([a], [b]) => (b === 'O núcleo') - (a === 'O núcleo'));
  for (const [grupo, pessoas] of ordenados) {
    grupos.push(h('h3', { class: 'grupo' }, grupo));
    grupos.push(h('div', { class: 'grade' }, pessoas.map(p => {
      const relacoes = d.relacoes.filter(r => r.origem_id === p.id || r.destino_id === p.id);
      return h('details', { class: 'cartao pessoa', id: `pessoa-${p.id}` },
        h('summary', null,
          h('strong', null, p.nome),
          p.situacao && h('span', { class: `situacao ${p.situacao.toLowerCase()}` }, p.situacao),
          p.papel && h('span', { class: 'papel' }, p.papel)),
        p.descricao && h('p', null, p.descricao),
        p.para_ele && h('p', { class: 'para-ele' }, h('b', null, 'Para ele: '), p.para_ele),
        relacoes.length > 0 && h('ul', { class: 'relacoes' }, relacoes.map(r => {
          const outro = porId.get(r.origem_id === p.id ? r.destino_id : r.origem_id);
          return h('li', null,
            h('b', null, r.natureza), ' · ', outro ? outro.nome : '?',
            r.periodo && h('span', { class: 'periodo' }, ` (${r.periodo})`),
            r.descricao && h('div', { class: 'rel-desc' }, r.descricao));
        })),
        fontes(p.fontes));
    })));
  }
  return painel('pessoas', 'Pessoas', 'Clique num nome para abrir a ficha e as relações.', grupos);
}

// ---------- Lugares ----------

function painelLugares(d) {
  return painel('lugares', 'Lugares', null,
    h('div', { class: 'grade' }, d.lugares.map(l => h('article', { class: 'cartao' },
      h('h3', null, l.nome),
      l.tipo && h('p', { class: 'papel' }, l.tipo),
      l.descricao && h('p', null, l.descricao),
      fontes(l.fontes)))));
}

// ---------- Obsidianas ----------

function painelObsidianas(d) {
  const cartoes = d.obsidianas.map(o => h('article', { class: 'cartao obsidiana' },
    h('p', { class: 'numero' }, `Fragmento ${o.ordem}`),
    h('h3', null, o.titulo),
    o.tema && h('p', { class: 'tema' }, o.tema),
    o.manifestacao && h('p', null, h('b', null, 'Como chegou: '), o.manifestacao),
    o.pessoas?.length > 0 && h('p', null, h('b', null, 'Ligado a: '), o.pessoas.join(', ')),
    o.fragmento_id && h('p', { class: 'fontes' }, h('a', { href: `#arquivo/${Number(o.fragmento_id)}` }, 'Ler o texto completo'))));
  return painel('obsidianas', 'Obsidianas',
    'Três Fragmentos levam a uma Lapidação; só o próprio personagem vê a forma deles. A ordem abaixo é a de envio e ainda precisa ser confirmada.',
    h('div', { class: 'grade' }, cartoes));
}

// ---------- Arquivo ----------

function painelArquivo(d) {
  let categoria = 'todas';
  const busca = h('input', { type: 'search', placeholder: 'Procurar nos textos', class: 'busca' });
  const contador = h('p', { class: 'contador' });
  const itens = d.fragmentos.map(f => {
    const el = h('details', { class: 'cartao fragmento', id: `f${f.id}` },
      h('summary', null,
        h('span', { class: 'numero' }, `nº ${f.id}`),
        h('strong', null, f.assunto || 'Sem assunto'),
        f.categoria && h('span', { class: 'papel' }, CATEGORIAS[f.categoria] || f.categoria)),
      f.observacoes && h('p', { class: 'nota' }, h('b', null, 'Nota: '), f.observacoes),
      h('div', { class: 'texto' }, f.conteudo));
    el.dataset.categoria = f.categoria || '';
    el.dataset.busca = `${f.assunto} ${f.conteudo} ${(f.mencionados || []).join(' ')}`.toLowerCase();
    return el;
  });

  const chips = h('div', { class: 'filtros' });
  const aplicar = () => {
    const termo = busca.value.trim().toLowerCase();
    let visiveis = 0;
    for (const el of itens) {
      const mostra = (categoria === 'todas' || el.dataset.categoria === categoria) && el.dataset.busca.includes(termo);
      el.hidden = !mostra;
      if (mostra) visiveis++;
    }
    contador.textContent = `${visiveis} de ${itens.length} registros`;
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.valor === categoria));
  };
  for (const [valor, rotulo] of [['todas', 'Tudo'], ...Object.entries(CATEGORIAS)]) {
    const botao = h('button', { type: 'button', class: 'chip' }, rotulo);
    botao.dataset.valor = valor;
    botao.addEventListener('click', () => { categoria = valor; aplicar(); });
    chips.append(botao);
  }
  busca.addEventListener('input', aplicar);
  aplicar();

  const secao = painel('arquivo', 'Arquivo', 'Tudo o que você mandou, guardado do jeito que veio.',
    chips, busca, contador, h('div', { class: 'lista' }, itens));
  secao.limparFiltros = () => { categoria = 'todas'; busca.value = ''; aplicar(); };
  return secao;
}

// ---------- Dúvidas ----------

function painelDuvidas(d) {
  const abertas = d.pendencias.filter(p => !p.resolvida);
  return painel('duvidas', 'Dúvidas em aberto',
    'Perguntas e contradições que apareceram nos textos. Responda quando quiser, sem pressa.',
    h('ol', { class: 'duvidas' }, abertas.map(p => h('li', null,
      h('strong', null, p.pergunta),
      p.contexto && h('p', null, p.contexto),
      fontes(p.fontes)))));
}

// ---------- Conclusões ----------

function painelConclusoes(d) {
  return painel('conclusoes', 'Conclusões',
    'A leitura do Claude sobre o personagem, de fora. Não são fatos da história: são interpretações e hipóteses, para você concordar, discordar ou usar como quiser.',
    h('div', { class: 'conclusoes' }, d.conclusoes.map(c => h('article', { class: 'conclusao' },
      h('p', { class: 'tipo' }, c.tipo),
      h('h3', null, c.titulo),
      paragrafos(c.corpo),
      fontes(c.fontes)))));
}

// ---------- Navegação ----------

let ouvindo = false;

export function desenharTudo(dados, raiz) {
  const d = {
    perfil: [], pessoas: [], relacoes: [], lugares: [], eventos: [],
    obsidianas: [], pendencias: [], conclusoes: [], fragmentos: [], ...dados,
  };
  const abertas = d.pendencias.filter(p => !p.resolvida).length;
  const contagem = {
    pessoas: d.pessoas.filter(p => p.grupo !== 'Protagonista').length,
    lugares: d.lugares.length,
    obsidianas: d.obsidianas.length,
    arquivo: d.fragmentos.length,
    duvidas: abertas,
  };

  const nav = h('nav', { class: 'abas', 'aria-label': 'Seções' }, ABAS.map(([id, rotulo]) =>
    h('a', { href: `#${id}`, 'data-aba': id }, rotulo,
      contagem[id] ? h('span', { class: 'contagem' }, String(contagem[id])) : null)));

  const paineis = [painelVisao(d), painelTempo(d), painelPessoas(d), painelLugares(d),
    painelObsidianas(d), painelArquivo(d), painelDuvidas(d), painelConclusoes(d)];
  raiz.replaceChildren(nav, ...paineis);

  if (!ouvindo) {
    window.addEventListener('hashchange', () => irPara(true));
    ouvindo = true;
  }
  irPara(false);
}

function irPara(rolar) {
  const [aba, alvo] = decodeURIComponent(location.hash.slice(1)).split('/');
  const atual = ABAS.some(([id]) => id === aba) ? aba : 'visao';
  for (const p of document.querySelectorAll('.painel')) p.hidden = p.id !== `painel-${atual}`;
  for (const a of document.querySelectorAll('.abas a')) {
    if (a.dataset.aba === atual) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (atual === 'arquivo' && alvo) {
    const el = document.getElementById(`f${Number(alvo)}`);
    if (el) {
      document.getElementById('painel-arquivo').limparFiltros?.();
      el.open = true;
      el.scrollIntoView({ block: 'start' });
      return;
    }
  }
  if (rolar) window.scrollTo({ top: 0 });
}
