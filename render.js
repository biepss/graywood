// Monta todas as abas a partir dos dados do banco.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

const CATEGORIAS = {
  perfil: 'Perfil',
  historia: 'Histórias',
  obsidiana: 'Textos de obsidiana',
  nucleo: 'Fichas do núcleo',
  linha_do_tempo: 'Linha do tempo',
  regras: 'Regras do servidor',
};

// Seções da ficha, na ordem em que aparecem. A primeira coluna é o nome da seção no banco.
const SECOES_FICHA = [
  ['Quem é', 'quem', 'Origem, ofício, propósito e família'],
  ['Aparência', 'aparencia', 'Corpo, rosto, marcas e cheiro'],
  ['Psicológico', 'psicologico', 'Personalidade, medos e o que cada termo quer dizer'],
  ['Gostos e símbolos', 'gostos', 'Cores, comidas, lugares, manias e memórias'],
  ['Combate', 'combate', 'Como luta e com o quê'],
  ['Segredos', 'segredos', 'Informações reservadas ao mestre'],
  ['Intimidade', 'intimidade', 'Conteúdo +18'],
];

const estado = { d: null, fotos: null, mapaFotos: new Map(), raiz: null };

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

const protagonista = () => estado.d.pessoas.find(p => p.grupo === 'Protagonista') || estado.d.pessoas[0];
const ehProtagonista = p => p && p.id === protagonista()?.id;
const linkPessoa = p => (ehProtagonista(p) ? '#visao' : `#pessoa/${p.id}`);
const iniciais = nome => String(nome).replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
// Nomes pelos quais a pessoa aparece nos textos: o primeiro nome (sem títulos como "Mestre")
// e o que estiver entre parênteses. "Maria (Daphne)" vira Maria e Daphne.
const TITULOS = new Set(['mestre', 'seu', 'dona', 'senhor', 'senhora', 'sir', 'lady', 'lorde']);
const nomesDe = p => {
  const nome = String(p.nome);
  const fora = nome.replace(/\(.*?\)/g, ' ').split(/[^\p{L}]+/u).filter(Boolean);
  const primeiro = fora.find(s => !TITULOS.has(s.toLowerCase()));
  const dentro = [...nome.matchAll(/\(([^)]*)\)/g)].flatMap(m => m[1].split(/[^\p{L}]+/u));
  return [primeiro, ...dentro].filter(s => s && s.length > 3);
};

// ---------- Fotos ----------

// Fotos da pessoa, já com legenda e seção (tabela fotos_legendas), na ordem de exibição:
// a foto de perfil primeiro. Vale a última escolhida no site; se não houver, a marcada na tabela.
function fotosDe(p) {
  const legendas = new Map(estado.d.fotos_legendas.filter(l => l.pessoa_id === p.id).map(l => [l.arquivo, l]));
  const lista = (estado.mapaFotos.get(p.id) || []).map(f => {
    const l = legendas.get(f.base) || {};
    return { ...f, legenda: l.legenda || '', secao: l.secao || null, ordem: l.ordem ?? 9999, perfilPadrao: !!l.perfil };
  });
  const escolhida = lista.filter(f => f.perfil).sort((a, b) => b.tempo - a.tempo)[0]
    || lista.find(f => f.perfilPadrao);
  const resto = lista.filter(f => f !== escolhida).sort((a, b) => a.ordem - b.ordem || a.tempo - b.tempo);
  return escolhida ? [escolhida, ...resto] : resto;
}

async function executarFoto(aviso, texto, acao) {
  if (aviso) aviso.textContent = texto;
  try {
    await acao();
    estado.mapaFotos = await estado.fotos.carregar();
    redesenharPessoas();
    mostrarRota(false);
  } catch (erro) {
    if (aviso) aviso.textContent = 'Não deu certo: ' + erro.message;
    else alert('Não deu certo: ' + erro.message);
  }
}

function botaoPerfil(p, foto, aviso, depois) {
  return h('button', { type: 'button', class: 'discreto', onclick: () => {
    depois?.();
    executarFoto(aviso, 'Trocando a foto de perfil…', () => estado.fotos.tornarCapa(p.id, foto.caminho));
  } }, 'Usar como foto de perfil');
}

// Galeria em tela cheia: setas ou teclado para navegar, Esc para fechar.
function abrirGaleria(p, lista, inicio) {
  let i = inicio;
  const perfil = fotosDe(p)[0];
  const imagem = h('img', { class: 'galeria-imagem', alt: '' });
  const legenda = h('p', { class: 'galeria-legenda' });
  const acoes = h('div', { class: 'galeria-acoes' });
  const fechar = () => { caixa.remove(); document.removeEventListener('keydown', teclas); };
  const ir = passo => { i = (i + passo + lista.length) % lista.length; mostrar(); };
  const mostrar = () => {
    const f = lista[i];
    imagem.src = f.url;
    imagem.alt = f.legenda || `Foto de ${p.nome}`;
    legenda.replaceChildren(
      f.secao && h('span', { class: 'etiqueta' }, f.secao),
      f.legenda || '',
      h('span', { class: 'galeria-conta' }, ` ${i + 1} de ${lista.length}`));
    acoes.replaceChildren(f.caminho === perfil?.caminho
      ? h('span', { class: 'etiqueta perfil' }, 'Foto de perfil')
      : estado.fotos && botaoPerfil(p, f, null, fechar));
  };
  const teclas = e => {
    if (e.key === 'Escape') fechar();
    if (e.key === 'ArrowRight') ir(1);
    if (e.key === 'ArrowLeft') ir(-1);
  };
  const caixa = h('div', { class: 'galeria-tela', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Fotos de ${p.nome}`,
    onclick: e => { if (e.target === caixa) fechar(); } },
    h('button', { type: 'button', class: 'galeria-fechar', 'aria-label': 'Fechar', onclick: fechar }, '×'),
    lista.length > 1 && h('button', { type: 'button', class: 'galeria-seta esquerda', 'aria-label': 'Anterior', onclick: () => ir(-1) }, '‹'),
    h('figure', null, imagem, h('figcaption', null, legenda, acoes)),
    lista.length > 1 && h('button', { type: 'button', class: 'galeria-seta direita', 'aria-label': 'Próxima', onclick: () => ir(1) }, '›'));
  document.addEventListener('keydown', teclas);
  document.body.append(caixa);
  mostrar();
  caixa.querySelector('.galeria-fechar').focus();
}

// Miniaturas clicáveis que abrem a galeria na foto escolhida.
function faixaFotos(p, lista, todas, classe = 'faixa-fotos') {
  return h('div', { class: classe }, lista.map(f => h('button', { type: 'button', class: 'miniatura',
    onclick: () => abrirGaleria(p, todas, todas.indexOf(f)) },
    h('img', { src: f.url, alt: f.legenda || `Foto de ${p.nome}`, loading: 'lazy' }),
    f.legenda && h('span', { class: 'miniatura-legenda' }, f.legenda))));
}

function retrato(p, classe, href) {
  const todas = fotosDe(p);
  const capa = todas[0];
  if (capa && classe === 'retrato') {
    return h('button', { type: 'button', class: 'retrato-botao', title: 'Ver fotos', onclick: () => abrirGaleria(p, todas, 0) },
      h('img', { class: classe, src: capa.url, alt: `Retrato de ${p.nome}` }));
  }
  if (capa) return h('img', { class: classe, src: capa.url, alt: `Retrato de ${p.nome}`, loading: 'lazy' });
  return h(href ? 'a' : 'span', { class: `${classe} vazio`, href, title: href ? 'Adicionar foto' : null, 'aria-hidden': href ? null : 'true' },
    iniciais(p.nome));
}

// ---------- Ficha de uma pessoa ----------

function itemCampo(c) {
  return h('div', { class: 'campo' },
    h('dt', null, c.campo),
    h('dd', null, c.valor,
      c.explicacao && h('div', { class: 'explica' }, h('p', { class: 'explica-rotulo' }, 'O que isso quer dizer'), paragrafos(c.explicacao)),
      fontes(c.fontes)));
}

function itemTraco(c) {
  const n = Math.max(0, Math.min(100, parseInt(c.valor, 10) || 0));
  return h('div', { class: 'traco-bloco' },
    h('div', { class: 'traco' },
      h('span', { class: 'traco-nome' }, c.campo),
      h('span', { class: 'barra', role: 'img', 'aria-label': `${c.campo}: ${n} de 100` },
        h('span', { class: 'barra-cheia', style: `width:${n}%` })),
      h('span', { class: 'traco-valor' }, String(n))),
    c.explicacao && h('div', { class: 'explica' }, paragrafos(c.explicacao)));
}

// Campos com valor numérico (0 a 100) viram barras; os vizinhos ficam juntos num bloco.
function listaCampos(campos) {
  const saida = [];
  let texto = [];
  let numeros = [];
  const fechar = () => {
    if (texto.length) saida.push(h('dl', { class: 'campos ficha-campos' }, texto.map(itemCampo)));
    if (numeros.length) saida.push(h('div', { class: 'bloco tracos' }, h('h3', null, 'Escalas de 0 a 100'), numeros.map(itemTraco),
      fontes([...new Set(numeros.flatMap(c => c.fontes || []))])));
    texto = []; numeros = [];
  };
  for (const c of campos) {
    const numerico = /^\d{1,3}$/.test(String(c.valor).trim());
    if (numerico && texto.length) fechar();
    if (!numerico && numeros.length) fechar();
    (numerico ? numeros : texto).push(c);
  }
  fechar();
  return saida;
}

function itemEvento(e) {
  return h('li', { class: `evento${e.certeza === 'hipótese' ? ' hipotese' : ''}` },
    h('div', { class: 'quando' }, e.quando || (e.ano ?? '')),
    h('div', { class: 'evento-corpo' },
      h('h3', null, e.titulo, e.certeza === 'hipótese' && h('span', { class: 'etiqueta' }, 'hipótese')),
      e.descricao && h('p', null, e.descricao),
      e.lugar && h('p', { class: 'lugar' }, e.lugar),
      fontes(e.fontes)));
}

function montarSecoes(p, campos) {
  const d = estado.d;
  const secoes = [];
  const conhecidas = new Set(SECOES_FICHA.map(([nome]) => nome));
  const extras = [...new Set(campos.map(c => c.secao))].filter(s => !conhecidas.has(s));
  for (const [nome, chave, descricao] of [...SECOES_FICHA, ...extras.map((s, i) => [s, `extra-${i}`, ''])]) {
    const daSecao = campos.filter(c => c.secao === nome);
    if (!daSecao.length) continue;
    secoes.push({ chave, titulo: nome, descricao, quantos: daSecao.length, adulto: chave === 'intimidade',
      conteudo: () => {
        const todas = fotosDe(p);
        const daqui = todas.filter(f => f.secao === nome);
        return [daqui.length > 0 && faixaFotos(p, daqui, todas, 'fotos-secao'), listaCampos(daSecao)];
      } });
  }

  const relacoes = d.relacoes.filter(r => r.origem_id === p.id || r.destino_id === p.id);
  if (relacoes.length) secoes.push({ chave: 'relacoes', titulo: 'Relações', descricao: 'Com quem se liga e como', quantos: relacoes.length,
    conteudo: () => h('ul', { class: 'relacoes ficha-relacoes' }, relacoes.map(r => {
      const outro = d.pessoas.find(x => x.id === (r.origem_id === p.id ? r.destino_id : r.origem_id));
      return h('li', null,
        outro ? h('a', { href: linkPessoa(outro), class: 'rel-pessoa' }, retrato(outro, 'mini'), outro.nome) : '?',
        h('div', null, h('b', null, r.natureza), r.periodo && h('span', { class: 'periodo' }, ` (${r.periodo})`)),
        r.descricao && h('div', { class: 'rel-desc' }, r.descricao),
        fontes(r.fontes));
    })) });

  const nomes = nomesDe(p);
  const cita = texto => nomes.some(n => String(texto || '').includes(n));
  const eventos = ehProtagonista(p) ? d.eventos : d.eventos.filter(e => cita(e.titulo) || cita(e.descricao) || cita(e.lugar));
  if (eventos.length) secoes.push({ chave: 'tempo', titulo: 'Linha do tempo', descricao: 'Onde aparece na história', quantos: eventos.length,
    conteudo: () => h('ol', { class: 'linha' }, eventos.map(itemEvento)) });

  const obsidianas = ehProtagonista(p) ? [] : d.obsidianas.filter(o => (o.pessoas || []).some(cita));
  if (obsidianas.length) secoes.push({ chave: 'obsidianas', titulo: 'Obsidianas', descricao: 'Fragmentos ligados a ela ou a ele', quantos: obsidianas.length,
    conteudo: () => h('div', { class: 'grade' }, obsidianas.map(cartaoObsidiana)) });

  secoes.push({ chave: 'fotos', titulo: 'Fotos', descricao: 'Retratos e imagens', quantos: fotosDe(p).length,
    conteudo: () => secaoFotos(p) });

  const ids = [...new Set([...(p.fontes || []), ...campos.flatMap(c => c.fontes || [])])].sort((a, b) => a - b);
  const textos = ids.map(id => d.fragmentos.find(f => Number(f.id) === Number(id))).filter(Boolean);
  if (textos.length) secoes.push({ chave: 'textos', titulo: 'Textos de origem', descricao: 'Os registros do Arquivo', quantos: textos.length,
    conteudo: () => h('ul', { class: 'textos-origem' }, textos.map(f => h('li', null,
      h('a', { href: `#arquivo/${Number(f.id)}` }, `nº ${f.id}`), ' · ', f.assunto || 'Sem assunto'))) });
  // O conteúdo +18 fica sempre por último.
  return [...secoes.filter(s => !s.adulto), ...secoes.filter(s => s.adulto)];
}

function secaoFotos(p) {
  const lista = fotosDe(p);
  const aviso = h('p', { class: 'contador', role: 'status' });
  if (!estado.fotos) return h('p', { class: 'intro' }, 'As fotos não estão disponíveis aqui.');

  const entrada = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'esconder' });
  entrada.addEventListener('change', () => {
    const arquivos = [...entrada.files];
    if (arquivos.length) executarFoto(aviso, `Enviando ${arquivos.length} foto(s)…`, async () => {
      for (const [n, arquivo] of arquivos.entries()) {
        aviso.textContent = `Enviando ${n + 1} de ${arquivos.length}…`;
        await estado.fotos.enviar(p.id, arquivo);
      }
    });
  });

  return [
    h('p', { class: 'intro' }, 'Clique numa foto para vê-la grande. A foto de perfil aparece no topo da ficha e na lista de pessoas. As fotos ficam guardadas só para o seu usuário.'),
    h('label', { class: 'botao' }, 'Adicionar fotos', entrada),
    aviso,
    lista.length ? h('div', { class: 'galeria' }, lista.map((f, i) => h('figure', { class: 'foto' },
      h('button', { type: 'button', class: 'miniatura', onclick: () => abrirGaleria(p, lista, i) },
        h('img', { src: f.url, alt: f.legenda || `Foto ${i + 1} de ${p.nome}`, loading: 'lazy' })),
      h('figcaption', null,
        f.legenda && h('span', { class: 'foto-legenda' }, f.legenda),
        h('span', { class: 'foto-acoes' },
          i === 0 ? h('span', { class: 'etiqueta perfil' }, 'Foto de perfil') : botaoPerfil(p, f, aviso),
          f.secao && h('span', { class: 'etiqueta' }, f.secao),
          h('button', { type: 'button', class: 'discreto', onclick: () => {
            if (confirm('Apagar esta foto? Não dá para desfazer.')) executarFoto(aviso, 'Apagando…', () => estado.fotos.apagar(f.caminho));
          } }, 'Apagar'))))))
      : h('p', { class: 'contador' }, 'Nenhuma foto ainda.'),
  ];
}

function paginaPessoa(p, sub, base) {
  const d = estado.d;
  const linhas = d.perfil.filter(l => Number(l.pessoa_id ?? protagonista().id) === p.id);
  const epigrafe = linhas.find(l => l.secao === 'Epígrafe');
  const campos = linhas.filter(l => l.secao !== 'Epígrafe');
  const secoes = montarSecoes(p, campos);
  const atual = secoes.find(s => s.chave === sub);

  const chips = [p.situacao, ...linhas.map(l => l.destaque)].filter(Boolean);
  const topo = h('header', { class: 'ficha-topo' },
    retrato(p, 'retrato', `${base}/fotos`),
    h('div', { class: 'ficha-titulo' },
      h('h1', null, p.nome),
      p.papel && !ehProtagonista(p) && h('p', { class: 'ficha-papel' }, p.papel),
      epigrafe && h('blockquote', null, epigrafe.valor),
      chips.length > 0 && h('ul', { class: 'chips' }, chips.map(t => h('li', null, t)))));

  const voltar = atual
    ? h('a', { class: 'voltar', href: base }, `← Ficha de ${p.nome}`)
    : !ehProtagonista(p) && h('a', { class: 'voltar', href: '#pessoas' }, '← Pessoas');

  if (atual) {
    const pilulas = h('nav', { class: 'sub-abas', 'aria-label': 'Partes da ficha' }, secoes.map(s =>
      h('a', { href: `${base}/${s.chave}`, 'aria-current': s === atual ? 'page' : null }, s.titulo)));
    return [voltar, topo, pilulas,
      h('section', { class: 'secao-ficha' }, h('h2', null, atual.titulo, atual.adulto && ' (+18)'), atual.conteudo())];
  }

  const resumo = (p.descricao || p.para_ele) && h('div', { class: 'resumo' },
    p.descricao && h('p', null, p.descricao),
    p.para_ele && h('p', { class: 'para-ele' }, h('b', null, `Para ${protagonista().nome.split(' ')[0]}: `), p.para_ele),
    fontes(p.fontes));
  const cartoes = h('div', { class: 'grade-secoes' }, secoes.map(s =>
    h('a', { class: `cartao-secao${s.adulto ? ' adulto' : ''}`, href: `${base}/${s.chave}` },
      h('strong', null, s.titulo, s.adulto && h('span', { class: 'etiqueta' }, '+18')),
      s.descricao && h('span', { class: 'papel' }, s.descricao),
      h('span', { class: 'quantos' }, s.quantos ? `${s.quantos} ${s.quantos === 1 ? 'item' : 'itens'}` : 'vazio'))));
  const todas = fotosDe(p);
  const vitrine = todas.length > 1 && h('div', { class: 'vitrine' },
    faixaFotos(p, todas.slice(1, 7), todas),
    h('a', { href: `${base}/fotos`, class: 'ver-todas' }, `Ver todas as fotos (${todas.length})`));
  return [voltar, topo, resumo, vitrine, h('p', { class: 'intro' }, 'Escolha uma parte da ficha para abrir.'), cartoes];
}

// ---------- Pessoas ----------

function painelPessoas() {
  const d = estado.d;
  const visiveis = d.pessoas.filter(p => !ehProtagonista(p));
  const grupos = [];
  // O núcleo vem primeiro; os outros grupos seguem a ordem do banco.
  const ordenados = [...agrupar(visiveis, 'grupo')].sort(([a], [b]) => (b === 'O núcleo') - (a === 'O núcleo'));
  for (const [grupo, pessoas] of ordenados) {
    grupos.push(h('h3', { class: 'grupo' }, grupo));
    grupos.push(h('div', { class: 'grade' }, pessoas.map(p => h('a', { class: 'cartao pessoa-link', href: `#pessoa/${p.id}` },
      retrato(p, 'mini'),
      h('div', null,
        h('strong', null, p.nome),
        p.situacao && h('span', { class: `situacao ${p.situacao.toLowerCase()}` }, p.situacao),
        p.papel && h('span', { class: 'papel' }, p.papel))))));
  }
  return painel('pessoas', 'Pessoas', 'Clique em alguém para abrir a ficha completa.', grupos);
}

function redesenharPessoas() {
  const antigo = document.getElementById('painel-pessoas');
  if (antigo) antigo.replaceWith(painelPessoas());
}

// ---------- Linha do tempo, lugares, obsidianas ----------

function painelTempo(d) {
  return painel('tempo', 'Linha do tempo',
    'Do mais antigo ao mais recente. Itens tracejados ainda são hipóteses.',
    h('ol', { class: 'linha' }, d.eventos.map(itemEvento)));
}

function painelLugares(d) {
  return painel('lugares', 'Lugares', null,
    h('div', { class: 'grade' }, d.lugares.map(l => h('article', { class: 'cartao' },
      h('h3', null, l.nome),
      l.tipo && h('p', { class: 'papel' }, l.tipo),
      l.descricao && h('p', null, l.descricao),
      fontes(l.fontes)))));
}

function cartaoObsidiana(o) {
  return h('article', { class: 'cartao obsidiana' },
    h('p', { class: 'numero' }, `Fragmento ${o.ordem}`),
    h('h3', null, o.titulo),
    o.tema && h('p', { class: 'tema' }, o.tema),
    o.manifestacao && h('p', null, h('b', null, 'Como chegou: '), o.manifestacao),
    o.pessoas?.length > 0 && h('p', null, h('b', null, 'Ligado a: '), o.pessoas.join(', ')),
    o.fragmento_id && h('p', { class: 'fontes' }, h('a', { href: `#arquivo/${Number(o.fragmento_id)}` }, 'Ler o texto completo')));
}

function painelObsidianas(d) {
  return painel('obsidianas', 'Obsidianas',
    'Três Fragmentos levam a uma Lapidação; só o próprio personagem vê a forma deles. A ordem abaixo é a de envio e ainda precisa ser confirmada.',
    h('div', { class: 'grade' }, d.obsidianas.map(cartaoObsidiana)));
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

// ---------- Dúvidas e conclusões ----------

function painelDuvidas(d) {
  const abertas = d.pendencias.filter(p => !p.resolvida);
  return painel('duvidas', 'Dúvidas em aberto',
    'Perguntas e contradições que apareceram nos textos. Responda quando quiser, sem pressa.',
    h('ol', { class: 'duvidas' }, abertas.map(p => h('li', null,
      h('strong', null, p.pergunta),
      p.contexto && h('p', null, p.contexto),
      fontes(p.fontes)))));
}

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
let abas = [];

export function desenharTudo(dados, raiz, opcoes = {}) {
  const d = {
    perfil: [], pessoas: [], relacoes: [], lugares: [], eventos: [],
    obsidianas: [], pendencias: [], conclusoes: [], fragmentos: [], fotos_legendas: [], ...dados,
  };
  estado.d = d;
  estado.raiz = raiz;
  estado.fotos = opcoes.fotos || null;
  estado.mapaFotos = opcoes.mapaFotos || new Map();

  const nomeProtagonista = protagonista()?.nome.split(' ')[0] || 'Visão geral';
  abas = [
    ['visao', nomeProtagonista], ['tempo', 'Linha do tempo'], ['pessoas', 'Pessoas'], ['lugares', 'Lugares'],
    ['obsidianas', 'Obsidianas'], ['arquivo', 'Arquivo'], ['duvidas', 'Dúvidas'], ['conclusoes', 'Conclusões'],
  ];
  const contagem = {
    pessoas: d.pessoas.filter(p => !ehProtagonista(p)).length,
    lugares: d.lugares.length,
    obsidianas: d.obsidianas.length,
    arquivo: d.fragmentos.length,
    duvidas: d.pendencias.filter(p => !p.resolvida).length,
  };

  const nav = h('nav', { class: 'abas', 'aria-label': 'Seções' }, abas.map(([id, rotulo]) =>
    h('a', { href: `#${id}`, 'data-aba': id }, rotulo,
      contagem[id] ? h('span', { class: 'contagem' }, String(contagem[id])) : null)));

  const ficha = h('section', { id: 'painel-ficha', class: 'painel ficha', hidden: true });
  raiz.replaceChildren(nav, ficha, painelTempo(d), painelPessoas(), painelLugares(d),
    painelObsidianas(d), painelArquivo(d), painelDuvidas(d), painelConclusoes(d));

  if (!ouvindo) {
    window.addEventListener('hashchange', () => mostrarRota(true));
    ouvindo = true;
  }
  mostrarRota(false);
}

function mostrarRota(rolar) {
  const [aba, alvo, sub] = decodeURIComponent(location.hash.slice(1)).split('/');
  let painelAtivo = abas.some(([id]) => id === aba) ? aba : 'visao';
  let abaMarcada = painelAtivo;

  if (aba === 'pessoa' || painelAtivo === 'visao') {
    const pessoa = aba === 'pessoa' ? estado.d.pessoas.find(p => p.id === Number(alvo)) : protagonista();
    const ficha = document.getElementById('painel-ficha');
    if (pessoa) {
      const base = ehProtagonista(pessoa) ? '#visao' : `#pessoa/${pessoa.id}`;
      ficha.replaceChildren(...paginaPessoa(pessoa, aba === 'pessoa' ? sub : alvo, base).filter(Boolean));
    } else {
      ficha.replaceChildren(h('p', { class: 'intro' }, 'Pessoa não encontrada.'), h('a', { href: '#pessoas' }, '← Pessoas'));
    }
    painelAtivo = 'ficha';
    abaMarcada = pessoa && !ehProtagonista(pessoa) ? 'pessoas' : 'visao';
  }

  for (const p of document.querySelectorAll('.painel')) p.hidden = p.id !== `painel-${painelAtivo}`;
  for (const a of document.querySelectorAll('.abas a')) {
    if (a.dataset.aba === abaMarcada) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (painelAtivo === 'arquivo' && alvo) {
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
