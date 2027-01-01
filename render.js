// Monta todas as abas a partir dos dados do banco.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

import { tocarSonho, tocarAba, tocarPassagem, tocarDespertar, somLigado, alternarSom, aoMudarSom } from './sonho.js?v=183';
import { montarCalendario, MESES } from './calendario.js?v=183';
import { montarCompras } from './compras.js?v=183';
import { painelFichaJogo } from './fichajogo.js?v=183';
import { painelFinancas } from './financas.js?v=183';
import * as musica from './musica.js?v=183';
import { ICONES } from './icones.js?v=183';
import { ligarCartas, corDaFoto, animarLista, zoomDaMiniatura } from './efeitos.js?v=183';
import { painelMapa } from './mapa.js?v=183';
import { criarMural } from './mural.js?v=183';
import { atravessar, regressar, aquecer, emPassagem } from './nevoa.js?v=183';
import { criarSonhar } from './sonhar.js?v=183';
import { perguntar, avisarNaTela } from './pergunta.js?v=183';
import { painelJornais } from './jornais.js?v=183';
import { letreiroDoVesper } from './letreiro.js?v=183';
import { cortarFoto } from './corte.js?v=183';
import { criarCultivo } from './cultivo.js?v=183';

const CATEGORIAS = {
  perfil: 'Perfil',
  historia: 'Histórias',
  obsidiana: 'Textos de obsidiana',
  nucleo: 'Fichas do núcleo',
  linha_do_tempo: 'Linha do tempo',
  regras: 'Regras do servidor',
  poderes: 'Poderes',
  objetivos: 'Objetivos',
  respostas: 'Respostas às dúvidas',
  sessoes: 'Sessões',
  ficha: 'Ficha de jogo',
  mundo: 'Mundo e mapa',
};

// Seções da ficha, na ordem em que aparecem. A primeira coluna é o nome da seção no banco.
const SECOES_FICHA = [
  ['Quem é', 'quem', 'Origem, ofício, propósito e família'],
  ['Aparência', 'aparencia', 'Corpo, rosto, marcas e cheiro'],
  ['Psicológico', 'psicologico', 'Personalidade, medos e o que cada termo quer dizer'],
  ['Gostos e símbolos', 'gostos', 'Cores, comidas, lugares, manias e memórias'],
  ['Combate', 'combate', 'Como luta e com o quê'],
  ['Poderes', 'poderes', 'Os dons de cada Obsidiana'],
  ['Habilidades', 'habilidades', 'O que faz em combate'],
  ['Restrições', 'restricoes', 'O que cada uma segura'],
  ['Segredos', 'segredos', 'Informações reservadas ao mestre'],
  ['Intimidade', 'intimidade', 'Conteúdo +18'],
];

const estado = { d: null, fotos: null, vinculos: null, mapaFotos: new Map(), aoMudarFotos: [], raiz: null };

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

// As fontes continuam guardadas no banco (coluna "fontes" de cada tabela), mas não
// aparecem na tela: o usuário pediu para escondê-las. Troque para true para mostrar de novo.
const MOSTRAR_FONTES = false;

function fontes(ids) {
  if (!MOSTRAR_FONTES || !ids || !ids.length) return null;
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
// Zona do mapa ligada a um lugar (mapa_zonas.lugar_id), para o atalho "Ver no mapa".
const zonaDoLugar = l => estado.d.mapa_zonas.find(z => z.lugar_id != null && Number(z.lugar_id) === Number(l.id));
const linkPessoa = p => (ehProtagonista(p) ? '#visao' : `#pessoa/${p.id}`);
const iniciais = nome => String(nome).replace(/\(.*?\)/g, '').trim().split(/[\s/]+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
// Nomes pelos quais a pessoa aparece nos textos: o primeiro nome (sem títulos como "Mestre")
// e o que estiver entre parênteses. "Maria (Daphne)" vira Maria e Daphne.
// Uma ficha com vários nomes separados por "/" conta cada um: "Penélope / Calypso / Kali".
const TITULOS = new Set(['mestre', 'seu', 'dona', 'senhor', 'senhora', 'sir', 'lady', 'lorde']);
const nomesDe = p => String(p.nome).split('/').flatMap(parte => {
  const fora = parte.replace(/\(.*?\)/g, ' ').split(/[^\p{L}]+/u).filter(Boolean);
  const primeiro = fora.find(s => !TITULOS.has(s.toLowerCase()));
  const dentro = [...parte.matchAll(/\(([^)]*)\)/g)].flatMap(m => m[1].split(/[^\p{L}]+/u));
  return [primeiro, ...dentro];
}).filter(s => s && s.length > 3);

// As partes de uma ficha com vários nomes, cada uma com uma chave simples para as fotos
// ("Penélope" vira "penelope"). Ficha de um nome só não tem partes.
const chaveDe = nome => String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const partesDe = p => {
  const nomes = String(p.nome).split('/').map(s => s.trim()).filter(Boolean);
  return nomes.length > 1 ? nomes.map(nome => ({ nome, chave: chaveDe(nome) })) : [];
};

// ---------- Fotos ----------

// Fotos da pessoa, já com legenda e seção (tabela fotos_legendas), na ordem de exibição:
// a foto de perfil primeiro. Vale a última escolhida no site; se não houver, a marcada na tabela.
function fotosDe(p) {
  const legendas = new Map(estado.d.fotos_legendas.filter(l => l.pessoa_id === p.id).map(l => [l.arquivo, l]));
  const lista = (estado.mapaFotos.get(p.id) || []).map(f => {
    const marca = /^([a-z0-9]+)--(.*)$/.exec(f.base || '');
    const l = legendas.get(f.base) || (marca && legendas.get(marca[2])) || {};
    return { ...f, quem: marca ? marca[1] : null, legenda: l.legenda || '', secao: l.secao || null, ordem: l.ordem ?? 9999, perfilPadrao: !!l.perfil };
  });
  // Ao baixar ou salvar, a foto vem com o nome da pessoa: "Maria (Daphne) 3.webp".
  // O armazenamento manda esse nome quando o endereço leva "&download=<nome>".
  const partes = partesDe(p);
  const contagem = new Map();
  for (const f of [...lista].sort((a, b) => a.tempo - b.tempo)) {
    const n = (contagem.get(f.quem) || 0) + 1;
    contagem.set(f.quem, n);
    const quem = partes.find(x => x.chave === f.quem)?.nome || p.nome;
    const ext = (/\.(\w+)$/.exec(f.nome || f.caminho) || [, 'webp'])[1];
    f.nomeBaixar = `${quem} ${n}.${ext}`.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
    if (/^https?:/.test(f.url) && f.url.includes('?')) f.url += `&download=${encodeURIComponent(f.nomeBaixar)}`;
  }
  const escolhida = lista.filter(f => f.perfil).sort((a, b) => b.tempo - a.tempo)[0]
    || lista.find(f => f.perfilPadrao);
  const resto = lista.filter(f => f !== escolhida).sort((a, b) => a.ordem - b.ordem || a.tempo - b.tempo);
  return escolhida ? [escolhida, ...resto] : resto;
}

// O endereço da foto como ela aparece no perfil: o corte escolhido pelo dono (corte.js) ou, sem ele, a foto inteira.
const urlPerfil = f => f?.corte?.url || f?.url || null;

// ---------- Nomes dos arquivos de foto ----------
// Cada foto leva o nome da pessoa: "1-<hora>-maria-daphne-3.webp". Numa ficha com vários nomes,
// o de quem é a foto vai na frente: "1-<hora>-kali--kali-2.webp". Fotos cujo nome já começa com o
// da pessoa (como as que o Claude nomeia para as legendas) e fotos com legenda ficam como estão.

// "Maria (Daphne)" vira "maria-daphne".
const nomeDeArquivo = nome => String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

// Tipo (0 = perfil), hora, de quem, nome e extensão de um caminho como "pessoa-27/1-17963-kali--x.webp".
function partesDoCaminho(caminho) {
  const m = /^([01])-(\d+)-(?:([a-z0-9]+)--)?(.+?)\.(\w+)$/.exec(caminho.split('/').pop());
  return m && { tipo: m[1], hora: m[2], quem: m[3] || null, base: m[4], ext: m[5] };
}

// Nomes já usados nas fotos de uma pessoa, e o próximo livre para um prefixo ("sarah" -> "sarah-4").
const nomesUsados = p => new Set((estado.mapaFotos.get(p.id) || [])
  .map(f => partesDoCaminho(f.caminho)).filter(Boolean).map(x => `${x.quem || ''}|${x.base}`));
function proximoNome(usados, quem, prefixo) {
  let n = 1;
  while (usados.has(`${quem || ''}|${prefixo}-${n}`)) n++;
  usados.add(`${quem || ''}|${prefixo}-${n}`);
  return `${prefixo}-${n}`;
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
    else avisarNaTela('Não deu certo', erro.message);
  }
}

// Os botões do perfil para uma foto. Escolher a foto de perfil já abre o corte; a que está em uso ganha "Ajustar corte".
// Numa ficha com vários nomes, a primeira foto de cada nome aparece no Núcleo: ela também pode ser cortada.
function botoesPerfil(p, foto, aviso, depois) {
  const todas = fotosDe(p), ehCapa = foto.caminho === todas[0]?.caminho;
  const daParte = !!foto.quem && todas.find(f => f.quem === foto.quem)?.caminho === foto.caminho;
  const abrir = virarCapa => async () => {
    depois?.();
    const corte = await cortarFoto({ nome: p.nome, corte: foto.corte, baixar: () => estado.fotos.baixar(foto.caminho) });
    if (corte === undefined || (corte === null && !virarCapa && !foto.corte)) return;
    executarFoto(aviso, 'Salvando a foto de perfil…', () => estado.fotos.salvarCorte(p.id, foto.caminho, corte, virarCapa));
  };
  return [
    ehCapa ? h('span', { class: 'etiqueta perfil' }, 'Foto de perfil')
      : estado.fotos && h('button', { type: 'button', class: 'discreto', onclick: abrir(true) }, 'Usar como foto de perfil'),
    estado.fotos && (ehCapa || daParte) && h('button', { type: 'button', class: 'discreto', onclick: abrir(false) }, 'Ajustar corte'),
  ].filter(Boolean);
}

// Baixa a foto já com o nome da pessoa (o endereço da foto traz o nome; ver fotosDe).
const botaoBaixar = f => !estado.visita && f.nomeBaixar && h('a', {
  class: 'discreto botao-baixar', href: f.url, download: f.nomeBaixar, title: `Baixar como "${f.nomeBaixar}"`,
}, 'Baixar');

// Galeria em tela cheia: setas ou teclado para navegar, Esc para fechar.
// "origem" é a miniatura clicada: a foto cresce a partir dela e, ao fechar, volta para ela.
function abrirGaleria(p, lista, inicio, origem) {
  let i = inicio;
  const imagem = h('img', { class: 'galeria-imagem', alt: '' });
  const legenda = h('p', { class: 'galeria-legenda' });
  const acoes = h('div', { class: 'galeria-acoes' });
  let fecharAnimado = null, fechando = false;
  const remover = () => { caixa.remove(); document.removeEventListener('keydown', teclas); };
  // Depois de navegar para outra foto, a miniatura de origem já não é a mesma: fecha sem voltar.
  const fechar = () => {
    if (fechando) return;
    fechando = true;
    if (fecharAnimado && i === inicio) fecharAnimado(remover); else remover();
  };
  const ir = passo => { i = (i + passo + lista.length) % lista.length; mostrar(); };
  const mostrar = () => {
    const f = lista[i];
    imagem.src = f.url;
    imagem.alt = f.legenda || `Foto de ${p.nome}`;
    // replaceChildren escreveria "null" na tela para um item vazio, por isso o filter.
    legenda.replaceChildren(...[
      f.secao && h('span', { class: 'etiqueta' }, f.secao),
      f.legenda,
      h('span', { class: 'galeria-conta' }, ` ${i + 1} de ${lista.length}`)].filter(Boolean));
    acoes.replaceChildren(...[...botoesPerfil(p, f, null, fechar), botaoBaixar(f)].filter(Boolean));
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
  fecharAnimado = zoomDaMiniatura(origem, imagem, caixa);
  caixa.querySelector('.galeria-fechar').focus();
}

// A imagem dentro do botão clicado (de onde a foto grande vai crescer).
const fotoDoClique = e => e.currentTarget.querySelector('img') || e.currentTarget;

// Miniaturas clicáveis que abrem a galeria na foto escolhida.
function faixaFotos(p, lista, todas, classe = 'faixa-fotos') {
  return h('div', { class: classe }, lista.map(f => h('button', { type: 'button', class: 'miniatura',
    onclick: e => abrirGaleria(p, todas, todas.indexOf(f), fotoDoClique(e)) },
    h('img', { src: f.url, alt: f.legenda || `Foto de ${p.nome}`, loading: 'lazy' }),
    f.legenda && h('span', { class: 'miniatura-legenda' }, f.legenda))));
}

function retrato(p, classe, href) {
  const todas = fotosDe(p);
  const capa = todas[0];
  if (capa && classe === 'retrato') {
    return h('button', { type: 'button', class: 'retrato-botao', title: 'Ver fotos', onclick: e => abrirGaleria(p, todas, 0, fotoDoClique(e)) },
      h('img', { class: classe, src: urlPerfil(capa), alt: `Retrato de ${p.nome}` }));
  }
  if (capa) return h('img', { class: classe, src: urlPerfil(capa), alt: `Retrato de ${p.nome}`, loading: 'lazy' });
  return h(href ? 'a' : 'span', { class: `${classe} vazio`, href, title: href && !estado.visita ? 'Adicionar foto' : null, 'aria-hidden': href ? null : 'true' },
    iniciais(p.nome));
}

// ---------- Ficha de uma pessoa ----------

// Explicações longas mostram o começo e guardam o resto atrás de "Continuar lendo".
function explicacao(texto, rotulo) {
  const partes = paragrafos(texto);
  const visiveis = partes.length > 3 ? partes.slice(0, 2) : partes;
  const resto = partes.slice(visiveis.length);
  return h('div', { class: 'explica' },
    rotulo && h('p', { class: 'explica-rotulo' }, rotulo),
    visiveis,
    resto.length > 0 && h('details', { class: 'explica-mais' },
      h('summary', null, h('span', { class: 'abrir' }, 'Continuar lendo'), h('span', { class: 'fechar' }, 'Mostrar menos')),
      resto));
}

// origem 'entrelinhas': leitura do Claude a partir do subtexto, não algo dito no texto.
// A explicação, nesse caso, conta de onde a leitura saiu.
function itemCampo(c) {
  const lida = c.origem === 'entrelinhas';
  return h('div', { class: lida ? 'campo entrelinha' : 'campo' },
    h('dt', null, c.campo, lida && h('span', { class: 'etiqueta entrelinhas', title: 'Leitura do Claude a partir do subtexto' }, 'nas entrelinhas')),
    h('dd', null, c.valor,
      c.explicacao && explicacao(c.explicacao, lida ? 'De onde tirei isso' : 'O que isso quer dizer'),
      fontes(c.fontes)));
}

// Links para as leituras do Claude (aba Conclusões) ligadas a uma parte da ficha.
function leiturasDaSecao(p, secao) {
  const lista = estado.d.conclusoes.filter(c => Number(c.pessoa_id) === p.id && c.secao === secao);
  if (!lista.length) return null;
  return h('aside', { class: 'leituras' },
    h('p', { class: 'explica-rotulo' }, 'Leituras do Claude sobre esta parte'),
    h('p', { class: 'leituras-aviso' }, 'Interpretações, não fatos da história. Ficam na aba Conclusões.'),
    h('ul', null, lista.map(c => h('li', null,
      h('a', { href: `#conclusoes/${Number(c.id)}` }, c.titulo),
      c.tipo && h('span', { class: 'etiqueta' }, c.tipo)))));
}

function itemTraco(c) {
  const n = Math.max(0, Math.min(100, parseInt(c.valor, 10) || 0));
  return h('div', { class: 'traco-bloco' },
    h('div', { class: 'traco' },
      h('span', { class: 'traco-nome' }, c.campo),
      h('span', { class: 'barra', role: 'img', 'aria-label': `${c.campo}: ${n} de 100` },
        h('span', { class: 'barra-cheia', style: `width:${n}%` })),
      h('span', { class: 'traco-valor' }, String(n))),
    c.explicacao && explicacao(c.explicacao));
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

// Cada evento começa fechado: só a data e o título. Clicar no título abre o texto e o lugar.
let contadorEvento = 0;
function abrirEvento(li, abrir) {
  li.classList.toggle('aberto', abrir);
  li.querySelector('.evento-abrir')?.setAttribute('aria-expanded', String(abrir));
}
function itemEvento(e) {
  const etiqueta = e.certeza === 'hipótese' && h('span', { class: 'etiqueta' }, 'hipótese');
  const detalhe = [e.descricao && h('p', null, e.descricao), e.lugar && h('p', { class: 'lugar' }, e.lugar), fontes(e.fontes)].filter(Boolean);
  const idDetalhe = `evento-detalhe-${++contadorEvento}`;
  const li = h('li', { class: `evento${e.certeza === 'hipótese' ? ' hipotese' : ''}`, 'data-evento': e.id },
    h('div', { class: 'quando' }, e.quando || (e.ano ?? '')),
    h('div', { class: 'evento-corpo' },
      h('h3', null, detalhe.length
        ? h('button', { type: 'button', class: 'evento-abrir', 'aria-expanded': 'false', 'aria-controls': idDetalhe,
            onclick: () => abrirEvento(li, !li.classList.contains('aberto')) },
            h('span', { class: 'evento-seta', 'aria-hidden': 'true' }), h('span', null, e.titulo), etiqueta)
        : [e.titulo, etiqueta]),
      // O miolo fica numa caixa própria: assim o detalhe abre e fecha deslizando (CSS).
      detalhe.length > 0 && h('div', { class: 'evento-detalhe', id: idDetalhe }, h('div', { class: 'evento-detalhe-dentro' }, detalhe))));
  return li;
}

// Um trecho da Linha do tempo (o marco e os eventos que vêm depois dele, até o próximo marco).
// Fechado, mostra só o marco; aberto, a lista de títulos.
function abrirTrecho(marco, abrir) {
  marco.classList.toggle('aberto', abrir);
  marco.querySelector('.trecho-abrir')?.setAttribute('aria-expanded', String(abrir));
  // Ao abrir, os eventos chegam um atrás do outro (--i dá o atraso de cada um).
  let i = 0;
  for (let el = marco.nextElementSibling; el && !el.classList.contains('trecho-marco'); el = el.nextElementSibling) {
    el.hidden = !abrir;
    if (abrir) el.style.setProperty('--i', Math.min(i++, 12));
  }
}

// Botão "Abrir todos / Fechar todos" de uma lista de eventos (abre também os trechos).
function botaoAbrirTodos(lista) {
  const botao = h('button', { type: 'button', class: 'discreto abrir-todos', onclick: () => {
    const abrir = botao.textContent === 'Abrir todos';
    for (const marco of lista.querySelectorAll('.trecho-marco')) abrirTrecho(marco, abrir);
    for (const li of lista.querySelectorAll('.evento')) abrirEvento(li, abrir);
    botao.textContent = abrir ? 'Fechar todos' : 'Abrir todos';
  } }, 'Abrir todos');
  return botao;
}

// ---------- O visitante (segundo login, v180) ----------
// Na página de qualquer pessoa, e na do Vesper, só as fotos abrem; o resto aparece borrado. O texto de verdade não está
// embaixo do borrão: o banco não manda. O que se vê ali é um enchimento igual para todo mundo.
// Segredos, Intimidade, Restrições e Habilidades nem aparecem na lista, para não dizer quem tem.
const SECOES_DA_VISITA = [...SECOES_FICHA.filter(([, chave]) => !['habilidades', 'restricoes', 'segredos', 'intimidade'].includes(chave)),
  ['Relações', 'relacoes', 'Com quem se liga e como'], ['Linha do tempo', 'tempo', 'Onde aparece na história']];
const ENCHIMENTO = ['Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure.',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.'];
const veu = (linhas = 4) => h('div', { class: 'veu' },
  h('div', { class: 'veu-texto', 'aria-hidden': 'true' }, Array.from({ length: linhas }, (_, i) =>
    h('div', null, h('b', null, ['Lorem ipsum', 'Dolor sit', 'Consectetur', 'Adipiscing'][i % 4]), h('p', null, ENCHIMENTO[i % 4])))),
  h('p', { class: 'veu-aviso' }, 'Esta parte é reservada'));

function montarSecoes(p, campos) {
  if (estado.visita) return [
    ...SECOES_DA_VISITA.map(([titulo, chave, descricao]) => ({ chave, titulo, descricao, fechada: true, conteudo: () => veu() })),
    { chave: 'fotos', titulo: 'Fotos', descricao: 'Retratos e imagens', quantos: fotosDe(p).length, conteudo: () => secaoFotos(p) }];
  const d = estado.d;
  const secoes = [];
  const conhecidas = new Set(SECOES_FICHA.map(([nome]) => nome));
  const extras = [...new Set(campos.map(c => c.secao))].filter(s => !conhecidas.has(s));
  for (const [nome, chave, descricao] of [...SECOES_FICHA, ...extras.map((s, i) => [s, `extra-${i}`, ''])]) {
    const daSecao = campos.filter(c => c.secao === nome);
    const poderes = chave === 'poderes' ? d.poderes.filter(x => Number(x.pessoa_id) === p.id) : [];
    const restricoes = chave === 'restricoes' ? (d.restricoes || []).filter(x => Number(x.pessoa_id) === p.id) : [];
    const habilidades = chave === 'habilidades' ? (d.habilidades || []).filter(x => Number(x.pessoa_id) === p.id) : [];
    if (!daSecao.length && !poderes.length && !restricoes.length && !habilidades.length) continue;
    // Nas Restrições, a conta é só a delas; o pacto e o resto ficam embaixo, sem entrar no número.
    secoes.push({ chave, titulo: nome, descricao, quantos: restricoes.length || daSecao.length + poderes.length + habilidades.length, adulto: chave === 'intimidade',
      conteudo: () => {
        const todas = fotosDe(p);
        const daqui = todas.filter(f => f.secao === nome);
        return [daqui.length > 0 && faixaFotos(p, daqui, todas, 'fotos-secao'), restricoes.length > 0 && listaRestricoes(restricoes),
          habilidades.length > 0 && listaHabilidades(habilidades), listaCampos(daSecao),
          poderes.length > 0 && listaPoderes(p, poderes), leiturasDaSecao(p, nome)];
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
    conteudo: () => {
      const lista = h('ol', { class: 'linha' }, eventos.map(itemEvento));
      return [h('div', { class: 'tempo-acoes' }, botaoAbrirTodos(lista)), lista];
    } });

  const obsidianas = ehProtagonista(p) ? [] : d.obsidianas.filter(o => (o.pessoas || []).some(cita));
  if (obsidianas.length) secoes.push({ chave: 'obsidianas', titulo: 'Obsidianas', descricao: 'Fragmentos ligados a ela ou a ele', quantos: obsidianas.length,
    conteudo: () => h('div', { class: 'grade' }, obsidianas.map(cartaoObsidiana)) });

  secoes.push({ chave: 'fotos', titulo: 'Fotos', descricao: 'Retratos e imagens', quantos: fotosDe(p).length,
    conteudo: () => secaoFotos(p) });

  const ids = [...new Set([...(p.fontes || []), ...campos.flatMap(c => c.fontes || [])])].sort((a, b) => a - b);
  const textos = ids.map(id => d.fragmentos.find(f => Number(f.id) === Number(id))).filter(Boolean);
  if (MOSTRAR_FONTES && textos.length) secoes.push({ chave: 'textos', titulo: 'Textos de origem', descricao: 'Os registros do Arquivo', quantos: textos.length,
    conteudo: () => h('ul', { class: 'textos-origem' }, textos.map(f => h('li', null,
      h('a', { href: `#arquivo/${Number(f.id)}` }, `nº ${f.id}`), ' · ', f.assunto || 'Sem assunto'))) });
  // O conteúdo +18 fica sempre por último.
  return [...secoes.filter(s => !s.adulto), ...secoes.filter(s => s.adulto)];
}

// ---------- Restrições ----------
// Tabela "restricoes": cada uma é um selo preso à corrente, da maior para a zero. A marcada como "atual" é a de hoje;
// os selos acima dela já se abriram (corrente partida) e os de baixo continuam fechados.
// O que a história não contou fica vazio no banco e aparece como "Ainda não contado".
function listaRestricoes(lista) {
  const ordenadas = [...lista].sort((a, b) => b.numero - a.numero);
  const hoje = ordenadas.find(r => r.atual)?.numero ?? null;
  const dado = (rotulo, texto) => h('div', null, h('dt', null, rotulo),
    h('dd', { class: texto ? null : 'nao-contado' }, texto || 'Ainda não contado'));
  return h('ol', { class: 'restricoes' }, ordenadas.map(r => {
    const situacao = hoje == null ? null : r.numero === hoje ? 'hoje' : r.numero > hoje ? 'aberta' : 'fechada';
    return h('li', { class: `restricao ${situacao || ''}`, 'aria-current': situacao === 'hoje' ? 'true' : null },
      h('div', { class: 'restricao-corrente', 'aria-hidden': 'true' }, h('span', { class: 'restricao-selo' }, String(r.numero))),
      h('div', { class: 'restricao-corpo' },
        h('h3', null, h('span', { class: 'esconder' }, `Restrição ${r.numero}: `), r.titulo,
          situacao && h('span', { class: 'restricao-situacao' }, { hoje: 'Em vigor hoje', aberta: 'Já aberta', fechada: 'Ainda fechada' }[situacao])),
        h('p', { class: r.libera ? null : 'nao-contado' }, r.libera || 'Ainda não contado'),
        h('dl', null, dado('Continua preso', r.segura), dado('Quem solta', r.soltura), dado('Custo ou risco', r.risco)),
        r.entrelinhas && h('div', { class: 'restricao-lida' },
          h('p', null, h('span', { class: 'etiqueta entrelinhas', title: 'Leitura do Claude a partir do subtexto' }, 'nas entrelinhas'), r.entrelinhas),
          r.entrelinhas_porque && h('details', null, h('summary', null, 'De onde tirei isso'), h('p', null, r.entrelinhas_porque))),
        fontes(r.fontes)));
  }));
}

// ---------- Habilidades ----------
// Tabela "habilidades": o que a pessoa sabe fazer em combate, separado por grupo (ex.: de dentro do Vesper, do lado de fora).
function listaHabilidades(lista) {
  const ordenadas = [...lista].sort((a, b) => a.ordem - b.ordem);
  const dado = (rotulo, texto) => texto && h('div', null, h('dt', null, rotulo), h('dd', null, texto));
  return [...agrupar(ordenadas, 'grupo')].map(([grupo, itens]) => h('section', { class: 'habilidades-grupo' },
    h('h3', { class: 'grupo' }, grupo),
    h('ul', { class: 'habilidades' }, itens.map(x => h('li', { class: 'habilidade' },
      h('h4', null, x.nome, x.acao && h('span', { class: 'habilidade-acao' }, x.acao)),
      h('p', null, x.faz),
      (x.onde || x.custo || x.limite) && h('dl', null, dado('Onde', x.onde), dado('Custo', x.custo), dado('Atenção', x.limite)),
      x.mais && h('details', { class: 'habilidade-mais' }, h('summary', null, 'Com mais mana'),
        h('ul', null, x.mais.split('\n').filter(Boolean).map(l => h('li', null, emLinha(l))))),
      fontes(x.fontes))))));
}

// ---------- Poderes ----------

// **negrito** e _itálico_ dentro de uma linha (sempre como texto, nunca HTML).
function emLinha(texto) {
  return String(texto).split(/(\*\*[^*]+\*\*|(?<![\p{L}\d])_[^_]+_(?![\p{L}\d]))/u).map((parte, i) => {
    if (i % 2 === 0) return parte;
    return parte.startsWith('**') ? h('b', null, parte.slice(2, -2)) : h('i', null, parte.slice(1, -1));
  });
}

// Marcação simples dos textos de poderes: "### " abre um subtítulo, linhas começando
// com | formam uma tabela (a primeira é o cabeçalho) e uma linha em branco separa parágrafos.
function textoMarcado(texto) {
  const linhas = String(texto || '').split('\n').map(l => l.trim());
  const especial = l => l.startsWith('### ') || l.startsWith('|');
  const celulas = l => l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const saida = [];
  let i = 0;
  while (i < linhas.length) {
    const linha = linhas[i];
    if (!linha) { i++; continue; }
    if (linha.startsWith('### ')) { saida.push(h('h5', { class: 'poder-titulo' }, linha.slice(4))); i++; continue; }
    if (linha.startsWith('|')) {
      const tabela = [];
      while (i < linhas.length && linhas[i].startsWith('|')) tabela.push(celulas(linhas[i++]));
      const [cabeca, ...resto] = tabela;
      const corpo = resto.filter(r => !r.every(c => /^:?-{3,}:?$/.test(c)));
      saida.push(h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
        h('thead', null, h('tr', null, cabeca.map(c => h('th', null, emLinha(c))))),
        h('tbody', null, corpo.map(r => h('tr', null, r.map(c => h('td', null, emLinha(c)))))))));
      continue;
    }
    const partes = [];
    while (i < linhas.length && linhas[i] && !especial(linhas[i])) partes.push(linhas[i++]);
    saida.push(h('p', null, emLinha(partes.join(' '))));
  }
  return saida;
}

function listaPoderes(p, poderes) {
  const ordenados = [...poderes].sort((a, b) => (a.obsidiana ?? 99) - (b.obsidiana ?? 99) || a.ordem - b.ordem);
  const ir = id => document.getElementById(`poder-${id}`)?.scrollIntoView({ block: 'start', behavior: poucoMovimento.matches ? 'auto' : 'smooth' });
  return [
    h('nav', { class: 'poderes-sumario', 'aria-label': 'Ir para um poder' }, ordenados.map(x =>
      h('button', { type: 'button', class: 'chip', onclick: () => ir(Number(x.id)) }, x.nome))),
    [...agrupar(ordenados, 'obsidiana')].map(([n, lista]) => h('section', { class: 'obsidiana-grupo' },
      // Sem Obsidiana = categoria Raça (o que não cabe em nenhuma outra, pela regra do usuário).
      h('h3', { class: 'grupo' }, n === 'Outros' ? 'Raça' : `Obsidiana ${n}`),
      lista.map(x => h('article', { class: 'poder', id: `poder-${Number(x.id)}` },
        h('h4', null, x.nome),
        x.subtitulo && h('p', { class: 'poder-sub' }, x.subtitulo),
        textoMarcado(x.texto),
        x.especial === 'vinculos' && painelVinculos(p),
        fontes(x.fontes))))),
  ];
}

// Filho dos sonhos: as categorias de vínculo e a lista (editável) de quem ele tem vínculo.
function painelVinculos(p) {
  const d = estado.d;
  const api = estado.vinculos;
  const caixa = h('div', { class: 'vinculos' });
  const categorias = [...d.vinculo_categorias].sort((a, b) => a.ordem - b.ordem);
  const categoria = id => categorias.find(c => Number(c.id) === Number(id));
  const rotulo = c => `${c.emoji ? c.emoji + ' ' : ''}${c.nome}`;
  const idLista = `nomes-vinculo-${p.id}`;

  const desenhar = (mensagem = '') => {
    const meus = d.vinculos.filter(v => Number(v.pessoa_id) === p.id);
    const status = h('p', { class: 'contador', role: 'status' }, mensagem);
    const executar = async (texto, acao, feito) => {
      status.textContent = texto;
      for (const el of caixa.querySelectorAll('input, select, button')) el.disabled = true;
      try {
        await acao();
        d.vinculos = await api.carregar();
        desenhar(feito);
        estado.aoMudarVinculos?.(); // a ficha de jogo refaz as contas (benefícios dos vínculos)
      } catch (erro) {
        desenhar('Não deu certo: ' + erro.message);
      }
    };
    const escolha = (atual, aoMudar, rotuloAcessivel) => h('select', { 'aria-label': rotuloAcessivel, disabled: !api, onchange: aoMudar },
      h('option', { value: '' }, '— escolher —'),
      categorias.map(c => h('option', { value: String(c.id), selected: Number(atual) === Number(c.id) }, rotulo(c))));
    const qualCategoria = valor => (valor ? Number(valor) : null);

    const linhas = meus.map(v => h('tr', null,
      h('td', null, h('input', { type: 'text', value: v.nome, list: idLista, 'aria-label': 'Nome', disabled: !api, maxlength: 120,
        onchange: e => {
          const nome = e.target.value.trim();
          if (!nome) { e.target.value = v.nome; return; }
          executar('Salvando…', () => api.mudar(v.id, { nome }), 'Salvo.');
        } })),
      h('td', null, escolha(v.categoria_id, e =>
        executar('Salvando…', () => api.mudar(v.id, { categoria_id: qualCategoria(e.target.value) }), 'Salvo.'), `Categoria de ${v.nome}`)),
      h('td', { class: 'vinculo-beneficio' }, categoria(v.categoria_id)?.beneficio || '—'),
      h('td', null, api && h('button', { type: 'button', class: 'discreto', 'aria-label': `Tirar ${v.nome} da lista`,
        onclick: async () => {
          if (await perguntar({ titulo: `Tirar ${v.nome} da lista de vínculos?`, sim: 'Tirar', perigo: true })) {
            executar('Removendo…', () => api.remover(v.id), `${v.nome} saiu da lista.`);
          }
        } }, 'Remover'))));

    const novoNome = h('input', { type: 'text', placeholder: 'Nome de alguém', list: idLista, 'aria-label': 'Nome da nova pessoa', maxlength: 120 });
    const novaCategoria = escolha(null, null, 'Categoria da nova pessoa');
    const adicionar = () => {
      const nome = novoNome.value.trim();
      if (!nome) { status.textContent = 'Escreva um nome primeiro.'; novoNome.focus(); return; }
      executar('Adicionando…', () => api.adicionar({ pessoa_id: p.id, nome, categoria_id: qualCategoria(novaCategoria.value) }), `${nome} entrou na lista.`);
    };
    novoNome.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });

    caixa.replaceChildren(
      h('h5', { class: 'poder-titulo' }, 'Categorias de vínculo'),
      h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
        h('thead', null, h('tr', null, h('th', null, 'Categoria'), h('th', null, 'Benefício'), h('th', null, 'Ideia temática'), h('th', null, 'Quem'))),
        h('tbody', null, categorias.map(c => {
          const quem = meus.filter(v => Number(v.categoria_id) === Number(c.id)).map(v => v.nome);
          return h('tr', null, h('td', { class: 'nowrap' }, rotulo(c)), h('td', null, c.beneficio), h('td', null, c.ideia || ''),
            h('td', { class: quem.length ? 'vinculo-quem' : 'vazio' }, quem.length ? quem.join(', ') : '—'));
        })))),
      h('h5', { class: 'poder-titulo' }, 'Com quem ele tem vínculo'),
      h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela vinculos-tabela' },
        h('thead', null, h('tr', null, h('th', null, 'Pessoa'), h('th', null, 'Categoria'), h('th', null, 'Benefício'), h('th', null, h('span', { class: 'esconder' }, 'Ações')))),
        h('tbody', null, linhas.length ? linhas : h('tr', null, h('td', { colspan: 4, class: 'vazio' }, 'Ninguém ainda.'))),
        api && h('tfoot', null, h('tr', null,
          h('td', null, novoNome), h('td', null, novaCategoria), h('td', { colspan: 2 },
            h('button', { type: 'button', class: 'botao', onclick: adicionar }, 'Adicionar')))))),
      h('datalist', { id: idLista }, d.pessoas.filter(x => x.id !== p.id).map(x => h('option', { value: x.nome }))),
      api && status);
  };
  desenhar();
  return caixa;
}

// Numa ficha com vários nomes, a galeria tem uma subaba para cada um (e "Todas").
const filtroFotos = new Map();

function secaoFotos(p) {
  const todas = fotosDe(p);
  const partes = partesDe(p);
  const filtro = partes.some(x => x.chave === filtroFotos.get(p.id)) ? filtroFotos.get(p.id) : '';
  const parte = partes.find(x => x.chave === filtro);
  const lista = filtro ? todas.filter(f => f.quem === filtro) : todas;
  const aviso = h('p', { class: 'contador', role: 'status' });
  const so = estado.visita;   // visitante: só olha
  if (!estado.fotos && !so) return h('p', { class: 'intro' }, 'As fotos não estão disponíveis aqui.');

  const entrada = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'esconder' });
  entrada.addEventListener('change', () => {
    const arquivos = [...entrada.files];
    if (arquivos.length) executarFoto(aviso, `Enviando ${arquivos.length} foto(s)…`, async () => {
      // Toda foto nova chega com o nome da pessoa (ou da parte aberta da ficha) e o próximo número livre.
      const usados = nomesUsados(p);
      const prefixo = filtro || nomeDeArquivo(p.nome);
      for (const [n, arquivo] of arquivos.entries()) {
        aviso.textContent = `Enviando ${n + 1} de ${arquivos.length}…`;
        await estado.fotos.enviar(p.id, arquivo, filtro || null, proximoNome(usados, filtro || null, prefixo));
      }
    });
  });

  const abas = partes.length > 0 && h('div', { class: 'fotos-abas', role: 'tablist', 'aria-label': 'De quem são as fotos' },
    [{ chave: '', nome: 'Todas' }, ...partes].map(x => {
      const quantas = x.chave ? todas.filter(f => f.quem === x.chave).length : todas.length;
      return h('button', { type: 'button', role: 'tab', class: 'chip', 'aria-selected': String(x.chave === filtro),
        onclick: () => { if (x.chave !== filtro) { filtroFotos.set(p.id, x.chave); tocarAba(partes.indexOf(x) + 1); mostrarRota(false); } } },
        x.nome, h('span', { class: 'fotos-abas-conta' }, String(quantas)));
    }));

  const deQuem = f => h('select', { class: 'foto-quem', 'aria-label': 'De quem é esta foto',
    onchange: e => executarFoto(aviso, 'Mudando…', () => estado.fotos.marcar(p.id, f.caminho, e.target.value || null)) },
    h('option', { value: '' }, '— de quem? —'),
    partes.map(x => h('option', { value: x.chave, selected: f.quem === x.chave }, x.nome)));

  return [
    h('p', { class: 'intro' }, so ? 'Clique numa foto para vê-la grande.' : 'Clique numa foto para vê-la grande. A foto de perfil aparece no topo da ficha, na lista de pessoas, no Núcleo e nos murais; em "Ajustar corte" você escolhe o pedaço que aparece, sem mexer na original. As fotos ficam guardadas só para o seu usuário.'),
    abas,
    !so && h('label', { class: 'botao' }, parte ? `Adicionar fotos de ${parte.nome}` : 'Adicionar fotos', entrada),
    aviso,
    lista.length ? h('div', { class: 'galeria' }, lista.map((f, i) => h('figure', { class: 'foto' },
      h('button', { type: 'button', class: 'miniatura', onclick: e => abrirGaleria(p, lista, i, fotoDoClique(e)) },
        h('img', { src: f.url, alt: f.legenda || `Foto ${i + 1} de ${parte ? parte.nome : p.nome}`, loading: 'lazy' })),
      h('figcaption', null,
        f.legenda && h('span', { class: 'foto-legenda' }, f.legenda),
        h('span', { class: 'foto-acoes' },
          botoesPerfil(p, f, aviso),
          f.secao && h('span', { class: 'etiqueta' }, f.secao),
          !so && partes.length > 0 && deQuem(f),
          botaoBaixar(f),
          !so && h('button', { type: 'button', class: 'discreto', onclick: async () => {
            if (await perguntar({ titulo: 'Apagar esta foto?', texto: f.legenda || '', sim: 'Apagar', perigo: true, irreversivel: true })) {
              executarFoto(aviso, 'Apagando…', () => estado.fotos.apagar(f.caminho));
            }
          } }, 'Apagar'))))))
      : h('p', { class: 'contador' }, parte ? `Nenhuma foto de ${parte.nome} ainda.` : 'Nenhuma foto ainda.'),
  ];
}

// ---------- Cena de fundo da ficha (só o Núcleo) ----------
// A tabela "temas" diz a cena do fundo de cada um; com a ficha aberta, ela entra (temas.js). O botão na ficha liga e
// desliga as cenas. A música própria de cada pessoa saiu na v180, a pedido do usuário: no site toca só a playlist
// (as músicas antigas continuam guardadas na tabela, sem uso).
const CHAVE_TEMAS = 'graywood-temas';
const temasLigados = () => localStorage.getItem(CHAVE_TEMAS) !== 'nao';
const temaDe = p => estado.d.temas.find(t => Number(t.pessoa_id) === p.id);

function entrarNoTema(p) {
  const t = p && temasLigados() ? temaDe(p) : null;
  window.dispatchEvent(new CustomEvent('tema-fundo', { detail: { tema: t?.fundo || null } }));
  musica.pedirTema(null);   // quem volta do Sonhar volta para a playlist
}

function temaDaFicha(p) {
  if (!temaDe(p)?.fundo) return null;
  const botao = h('button', { type: 'button', class: 'tema-botao', onclick: () => {
    localStorage.setItem(CHAVE_TEMAS, temasLigados() ? 'nao' : 'sim');
    entrarNoTema(p);
    marcar();
  } });
  const caixa = h('div', { class: 'ficha-tema' }, botao);
  const marcar = () => {
    botao.setAttribute('aria-pressed', String(temasLigados()));
    botao.textContent = temasLigados() ? 'Cena de fundo ligada' : 'Cena de fundo desligada';
    caixa.classList.toggle('apagado', !temasLigados());
  };
  marcar();
  return caixa;
}

// O Vesper é o último Hellsing: na página dele o sobrenome escondido queima no fim do nome (pedido do usuário).
// É só o título: no banco o nome continua "Vesper Graywood".
// A letra é dele: letreiro.js.
const nomeNoTitulo = p => (ehProtagonista(p) ? letreiroDoVesper(p.nome, 'Hellsing') : p.nome);

function paginaPessoa(p, sub, base) {
  const d = estado.d;
  const linhas = d.perfil.filter(l => Number(l.pessoa_id ?? protagonista().id) === p.id);
  const epigrafe = linhas.find(l => l.secao === 'Epígrafe');
  const campos = linhas.filter(l => l.secao !== 'Epígrafe');
  const secoes = montarSecoes(p, campos);
  const atual = secoes.find(s => s.chave === sub);

  const nivel = nivelNoNucleo(p);
  const chips = [nivel && `Núcleo · ${NOMES_CIRCULO[nivel].toLowerCase()}`, situacaoVisivel(p.situacao), ...linhas.map(l => l.destaque)].filter(Boolean);
  const topo = h('header', { class: 'ficha-topo' },
    // Embaixo da foto do Vesper, a palavra que abre a página do cultivo dele (cultivo.js).
    ehProtagonista(p) && estado.cultivo
      ? h('div', { class: 'retrato-coluna' }, retrato(p, 'retrato', `${base}/fotos`), h('a', { class: 'palavra-cultivo', href: '#cultivacao' }, 'Cultivação'))
      : retrato(p, 'retrato', `${base}/fotos`),
    h('div', { class: 'ficha-titulo' },
      h('h1', null, seloVilao(p), nomeNoTitulo(p)),
      p.papel && !ehProtagonista(p) && h('p', { class: 'ficha-papel' }, p.papel),
      epigrafe && h('blockquote', null, epigrafe.valor),
      chips.length > 0 && h('ul', { class: 'chips' }, chips.map(t => h('li', null, t))),
      !estado.visita && (nivel || ehProtagonista(p)) && temaDaFicha(p)));

  const voltar = !ehProtagonista(p) && h('a', { class: 'voltar', href: '#pessoas' }, '← Pessoas');

  let corpo;
  if (atual) {
    corpo = h('section', { class: 'secao-ficha' }, h('h2', null, atual.titulo, atual.adulto && ' (+18)'), atual.conteudo());
  } else {
    const resumo = (p.descricao || p.para_ele) && h('div', { class: 'resumo' },
      p.descricao && h('p', null, p.descricao),
      p.para_ele && h('p', { class: 'para-ele' }, h('b', null, `Para ${protagonista().nome.split(' ')[0]}: `), p.para_ele),
      fontes(p.fontes));
    const cartoes = h('div', { class: 'grade-secoes' }, secoes.map((s, i) =>
      h('a', { class: `cartao-secao carta${s.adulto ? ' adulto' : ''}`, href: `${base}/${s.chave}`, style: `--i:${i}`, onclick: e => entrarNoSonho(e, i + 1) },
        h('strong', null, s.titulo, s.adulto && h('span', { class: 'etiqueta' }, '+18')),
        s.descricao && h('span', { class: 'papel' }, s.descricao),
        h('span', { class: 'quantos' }, s.fechada ? 'reservado' : s.quantos ? `${s.quantos} ${s.quantos === 1 ? 'item' : 'itens'}` : 'vazio'))));
    const todas = fotosDe(p);
    const vitrine = todas.length > 1 && h('div', { class: 'vitrine' },
      faixaFotos(p, todas.slice(1, 7), todas),
      h('a', { href: `${base}/fotos`, class: 'ver-todas' }, `Ver todas as fotos (${todas.length})`));
    // Para o visitante, a visão geral do Vesper abre; a das outras pessoas fica borrada, com as fotos à vista.
    corpo = estado.visita && !ehProtagonista(p) ? [vitrine, veu(3)]
      : [resumo, vitrine, h('p', { class: 'intro' }, 'Escolha uma parte da ficha, aqui ou na lateral.'), cartoes];
  }

  // A cor da foto de perfil tinge a ficha (brilho do retrato, chips, orbe). Sem foto, fica o dourado de sempre.
  // (A foto grande e desfocada atrás do topo saiu, a pedido do usuário.)
  const capa = fotosDe(p)[0];
  const layout = h('div', { class: `ficha-layout${capa ? ' com-fundo' : ''}` },
    h('div', { class: 'ficha-cabeca' }, voltar, topo),
    trilho(secoes, atual, base),
    h('div', { class: 'ficha-corpo' }, corpo));
  // A cor da foto também tinge a névoa do fundo (fundo.js, evento "cor-fundo") enquanto a ficha está aberta.
  if (capa) corDaFoto(urlPerfil(capa)).then(cor => {
    if (cor) layout.style.setProperty('--cor-pessoa', cor);
    if (layout.isConnected && !layout.closest('.painel')?.hidden) window.dispatchEvent(new CustomEvent('cor-fundo', { detail: { cor: cor || null } }));
  });
  else window.dispatchEvent(new CustomEvent('cor-fundo', { detail: { cor: null } }));
  return [layout];
}

// A lateral com as partes da ficha. O "orbe" marca a parte aberta e, nos navegadores
// que têm transições de página, desliza pelo fio até a nova parte.
function trilho(secoes, atual, base) {
  const itens = [{ chave: null, titulo: 'Visão geral' }, ...secoes];
  return h('nav', { class: 'trilho', 'aria-label': 'Partes da ficha' },
    h('ul', null, itens.map((s, i) => {
      const ativo = s.chave ? s === atual : !atual;
      return h('li', null, h('a', {
        href: s.chave ? `${base}/${s.chave}` : base,
        class: s.adulto ? 'adulto' : null,
        'aria-current': ativo ? 'page' : null,
        onclick: e => entrarNoSonho(e, i),
      },
      h('span', { class: 'trilho-nome' }, s.titulo),
      s.adulto && h('span', { class: 'etiqueta' }, '+18'),
      s.quantos != null && h('span', { class: 'trilho-quantos' }, String(s.quantos)),
      ativo && h('span', { class: 'orbe', 'aria-hidden': 'true' })));
    })));
}

// Som de sonho e um sopro de poeira de luz saindo do botão clicado.
function entrarNoSonho(evento, indice) {
  const botao = evento.currentTarget;
  if (botao.getAttribute('aria-current') === 'page') return;
  tocarSonho(indice);
  const caixa = botao.getBoundingClientRect();
  const x = evento.clientX || caixa.left + caixa.width / 2;
  const y = evento.clientY || caixa.top + caixa.height / 2;
  window.dispatchEvent(new CustomEvent('sonho', { detail: { x, y } }));
}

// ---------- Pessoas ----------

// Grupos escondidos da aba Pessoas a pedido do usuário. As fichas continuam no banco
// e abrem pelos links de outras páginas; para mostrar de novo, tire o nome daqui.
// Vargradia volta a aparecer quando entrar a próxima pessoa de lá (pedido do usuário).
const GRUPOS_OCULTOS = new Set(['A loja do pai', 'Vargradia']);
// Escondidos só na lista da aba Pessoas (v177, pedido do usuário): no resto do site continuam iguais.
const OCULTOS_EM_PESSOAS = new Set([...GRUPOS_OCULTOS, 'Família da Veroniqué']);
// Grupos que aparecem mesmo sem ninguém cadastrado ainda (pedido do usuário).
// Para pôr alguém num deles, a pessoa precisa ter exatamente esse nome na coluna grupo.
const GRUPOS_FIXOS = ['Família da Sarah'];

// A busca da aba Pessoas: qualquer pedaço do nome, sem ligar para acento, maiúscula ou sinais ("rekno" acha "Rek'no").
// Também procura nos outros nomes da pessoa (coluna outros_nomes: "Valthar" acha o Malashar).
// O texto fica guardado aqui porque a aba é refeita quando uma foto muda.
let textoBuscaPessoas = '';
const semSinais = texto => String(texto).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’`]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function combinaCom(texto) {
  const procurado = semSinais(texto);
  // Só sinais ("???", o homem da máscara rachada): compara do jeito que foi escrito.
  return procurado ? nome => semSinais(nome).includes(procurado) : nome => String(nome).includes(texto.trim());
}

function painelPessoas() {
  const d = estado.d;
  const visiveis = d.pessoas.filter(p => !ehProtagonista(p) && !OCULTOS_EM_PESSOAS.has(p.grupo));
  const grupos = [];
  // O núcleo vem primeiro, a Família da Sarah e o grupo de Vesper logo depois;
  // os outros seguem a ordem do banco.
  const PRIMEIROS = ['O núcleo', 'Família da Sarah', 'O grupo'];
  const posicao = g => (PRIMEIROS.includes(g) ? PRIMEIROS.indexOf(g) : PRIMEIROS.length);
  const porGrupo = agrupar(visiveis, 'grupo');
  for (const g of GRUPOS_FIXOS) if (!porGrupo.has(g)) porGrupo.set(g, []);
  const ordenados = [...porGrupo].sort(([a], [b]) => posicao(a) - posicao(b));
  // Para a busca: cada cartão com a pessoa dele, e cada título (de grupo ou de nível) com os cartões que ficam embaixo.
  const fichas = [], titulos = [];
  const cartoes = (pessoas, ...acima) => {
    const itens = pessoas.map((p, i) => {
      const tambem = h('span', { class: 'papel tambem', hidden: true });
      const cartao = h('a', { class: 'cartao pessoa-link carta', href: `#pessoa/${p.id}`, style: `--i:${Math.min(i, 14)}` },
        retrato(p, 'mini'),
        h('div', null,
          h('strong', null, seloVilao(p), p.nome),
          situacaoVisivel(p.situacao) && h('span', { class: `situacao ${/^mort[oa]\b/i.test(p.situacao) ? 'morto' : ''}` }, situacaoVisivel(p.situacao)),
          tambem,
          p.papel && h('span', { class: 'papel' }, p.papel)));
      const ficha = { p, cartao, tambem };
      fichas.push(ficha);
      return ficha;
    });
    const grade = h('div', { class: 'grade' }, itens.map(x => x.cartao));
    for (const el of [grade, ...acima]) titulos.push({ el, itens });
    return grade;
  };
  for (const [grupo, pessoas] of ordenados) {
    const titulo = h('h3', { class: 'grupo' }, grupo);
    grupos.push(titulo);
    if (!pessoas.length) {
      const ninguem = h('p', { class: 'papel' }, 'Ninguém cadastrado aqui ainda.');
      grupos.push(ninguem);
      titulos.push({ el: titulo, itens: [] }, { el: ninguem, itens: [] });
      continue;
    }
    if (grupo !== 'O núcleo') { grupos.push(cartoes(pessoas, titulo)); continue; }
    // O núcleo vem separado por nível, como nos círculos da aba Núcleo.
    const antes = fichas.length;
    for (const nivel of [1, 2, 3, null]) {
      const deste = pessoas.filter(p => nivelNoNucleo(p) === nivel);
      if (!deste.length) continue;
      const subtitulo = h('h4', { class: 'subgrupo' }, nivel ? NOMES_CIRCULO[nivel] : 'Ainda sem nível');
      grupos.push(subtitulo, cartoes(deste, subtitulo));
    }
    titulos.push({ el: titulo, itens: fichas.slice(antes) });
  }

  const campo = h('input', { type: 'search', class: 'pessoas-busca-campo', 'aria-label': 'Procurar uma pessoa pelo nome', placeholder: 'Procurar pelo nome',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' });
  const limpar = h('button', { type: 'button', class: 'pessoas-busca-limpar', 'aria-label': 'Limpar a busca', title: 'Limpar', hidden: true,
    onclick: () => { campo.value = ''; filtrar(); campo.focus(); } }, '×');
  const aviso = h('p', { class: 'esconder', role: 'status' });
  const achados = () => fichas.filter(x => !x.cartao.hidden);
  function filtrar() {
    textoBuscaPessoas = campo.value;
    const buscando = !!campo.value.trim(), combina = combinaCom(campo.value);
    for (const x of fichas) {
      const peloNome = !buscando || combina(x.p.nome);
      const outro = peloNome ? null : (x.p.outros_nomes || []).find(combina);
      x.cartao.hidden = !peloNome && !outro;
      x.tambem.hidden = !outro;
      x.tambem.textContent = outro ? `também ${outro}` : '';
    }
    for (const { el, itens } of titulos) el.hidden = buscando && itens.every(x => x.cartao.hidden);
    limpar.hidden = !campo.value;
    const n = achados().length;
    aviso.textContent = !buscando ? '' : !n ? 'Ninguém com esse nome.' : n === 1 ? '1 pessoa' : `${n} pessoas`;
    aviso.className = buscando && !n ? 'pessoas-busca-vazia' : 'esconder';
  }
  campo.addEventListener('input', () => {
    // Quem já está na tela não "chega" de novo a cada letra; a chegada volta quando a aba reabre (mostrarRota).
    secao.classList.add('ja-chegou');
    filtrar();
  });
  campo.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && campo.value) { e.preventDefault(); campo.value = ''; filtrar(); }
    if (e.key === 'Enter') {
      e.preventDefault();
      const sobrou = achados();
      if (campo.value.trim() && sobrou.length === 1) { campo.blur(); sobrou[0].cartao.click(); }
    }
  });
  const busca = h('div', { class: 'pessoas-busca', role: 'search' },
    s('svg', { class: 'pessoas-busca-lupa', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      s('circle', { cx: 10.5, cy: 10.5, r: 6 }), s('path', { d: 'M15 15l5.5 5.5' })),
    campo, limpar);
  const secao = painel('pessoas', 'Pessoas', estado.visita ? 'Clique em alguém para ver as fotos.' : 'Clique em alguém para abrir a ficha completa.', busca, aviso, grupos);
  if (textoBuscaPessoas) { campo.value = textoBuscaPessoas; filtrar(); }
  return secao;
}

function redesenharPessoas() {
  const antigo = document.getElementById('painel-pessoas');
  if (antigo) antigo.replaceWith(painelPessoas());
  // O Núcleo e os murais também mostram as fotos de perfil.
  for (const atualizar of estado.aoMudarFotos) atualizar();
}

// ---------- Linha do tempo, lugares, obsidianas ----------

// Divide os eventos (já na ordem da história) em trechos para a régua. Um evento sem ano fica
// no trecho do evento anterior; um ano novo, ou um mês novo dentro do mesmo ano, abre outro trecho.
// O que vem antes do primeiro ano conhecido vira "Antes de <ano>".
function trechosDoTempo(eventos) {
  const trechos = [];
  let atual = null;
  for (const e of eventos) {
    const ano = e.ano == null ? null : Number(e.ano);
    const mes = e.mes == null ? null : Number(e.mes);
    const novo = !atual || (ano != null && (ano !== atual.ano || (mes != null && mes !== atual.mes)));
    if (novo) {
      atual = { ano, mes, eventos: [] };
      trechos.push(atual);
    }
    atual.eventos.push(e);
  }
  const primeiroAno = trechos.find(t => t.ano != null)?.ano;
  trechos.forEach((t, i) => {
    t.chave = `trecho-${i}`;
    t.nome = t.ano == null ? (primeiroAno ? `Antes de ${primeiroAno}` : 'Sem data')
      : t.mes ? `${MESES[t.mes - 1]?.[0] || `Mês ${t.mes}`} ${t.ano}` : String(t.ano);
  });
  return trechos;
}

const rolarSuave = () => (poucoMovimento.matches ? 'auto' : 'smooth');

function painelTempo(d) {
  const trechos = trechosDoTempo(d.eventos);
  const regua = h('nav', { class: 'regua', 'aria-label': 'Régua da linha do tempo' },
    trechos.map(t => h('div', { class: 'regua-trecho', 'data-trecho': t.chave, style: `flex-grow: ${t.eventos.length}` },
      h('button', { type: 'button', class: 'regua-nome',
        onclick: () => {
          const marco = document.getElementById(t.chave);
          if (!marco) return;
          abrirTrecho(marco, true);
          fixarTrecho(t.chave);
          marco.scrollIntoView({ block: 'start', behavior: rolarSuave() });
        } },
        t.nome, h('span', { class: 'regua-quantos' }, t.eventos.length)),
      h('div', { class: 'regua-barra' }, t.eventos.map(e =>
        h('a', { href: `#tempo/${Number(e.id)}`, onclick: () => fixarTrecho(t.chave),
          class: `regua-marca${e.certeza === 'hipótese' ? ' hipotese' : ''}`,
          title: `${e.quando || e.ano || ''} · ${e.titulo}`, 'aria-label': e.titulo }))))));
  // Os trechos começam fechados: só o nome e quantos eventos tem.
  const lista = h('ol', { class: 'linha' }, trechos.map(t => {
    const marco = h('li', { class: 'trecho-marco', id: t.chave },
      h('button', { type: 'button', class: 'trecho-abrir', 'aria-expanded': 'false',
          onclick: () => abrirTrecho(marco, !marco.classList.contains('aberto')) },
        h('span', { class: 'trecho-nome' }, t.nome),
        h('span', { class: 'trecho-quantos' }, h('span', { class: 'evento-seta', 'aria-hidden': 'true' }),
          `${t.eventos.length} ${t.eventos.length > 1 ? 'eventos' : 'evento'}`)));
    const itens = t.eventos.map(itemEvento);
    for (const li of itens) li.hidden = true;
    return [marco, itens];
  }));
  return painel('tempo', 'Linha do tempo', null, // o usuário pediu a aba sem texto de explicação
    regua, h('div', { class: 'tempo-acoes' }, botaoAbrirTodos(lista)), lista);
}

// Ao rolar a linha do tempo, acende na régua o trecho que está na tela: o do último marco que
// passou de uma linha de leitura, logo abaixo da régua. Depois de um clique na régua, o
// trecho clicado fica aceso enquanto a página corre até ele.
let trechoFixo = null;
let fixoAte = 0;
function fixarTrecho(chave) {
  trechoFixo = chave;
  fixoAte = performance.now() + 1500;
  pintarTrecho(chave);
}
function pintarTrecho(chave) {
  let aceso = null;
  for (const t of document.querySelectorAll('#painel-tempo .regua-trecho')) {
    t.classList.toggle('ativo', t.dataset.trecho === chave);
    if (t.dataset.trecho === chave) aceso = t;
  }
  // No celular a régua corre para o lado: mantém o trecho aceso à vista.
  const regua = aceso?.parentElement;
  if (regua && regua.scrollWidth > regua.clientWidth) {
    const esq = aceso.getBoundingClientRect().left - regua.getBoundingClientRect().left + regua.scrollLeft;
    if (esq < regua.scrollLeft || esq + aceso.offsetWidth > regua.scrollLeft + regua.clientWidth) regua.scrollLeft = esq - 12;
  }
}
function acenderTrecho() {
  const painelEl = document.getElementById('painel-tempo');
  if (!painelEl || painelEl.hidden) return;
  if (trechoFixo && performance.now() < fixoAte) return pintarTrecho(trechoFixo);
  const fundoRegua = painelEl.querySelector('.regua')?.getBoundingClientRect().bottom || 0;
  const limite = fundoRegua + 110;
  let ativo = painelEl.querySelector('.trecho-marco')?.id;
  for (const marco of painelEl.querySelectorAll('.trecho-marco')) {
    if (marco.getBoundingClientRect().top <= limite) ativo = marco.id; else break;
  }
  pintarTrecho(ativo);
}
let pedidoTrecho = 0;
addEventListener('scroll', () => {
  cancelAnimationFrame(pedidoTrecho);
  pedidoTrecho = requestAnimationFrame(acenderTrecho);
}, { passive: true });

// Lugares por grupo (coluna regiao, na ordem abaixo). Um lugar com pai_id aparece dentro do
// cartão do lugar onde fica (a taberna dentro de Vargradia). "marca" é a etiqueta do cartão.
const ORDEM_REGIOES = ['A jornada agora', 'Continente de Vargradia', 'Outros lugares', 'Planos'];

function painelLugares(d) {
  const porOrdem = (a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.id - b.id;
  const ids = new Set(d.lugares.map(l => l.id));
  const filhos = l => d.lugares.filter(x => Number(x.pai_id) === l.id).sort(porOrdem);
  const topo = d.lugares.filter(l => !l.pai_id || !ids.has(Number(l.pai_id))).sort(porOrdem);
  const regioes = agrupar(topo, 'regiao');
  const nomes = [...ORDEM_REGIOES.filter(r => regioes.has(r)), ...[...regioes.keys()].filter(r => !ORDEM_REGIOES.includes(r))];
  const rotulo = r => (r === 'Outros' ? 'Sem grupo' : r); // "Outros" = lugar sem regiao (agrupar)

  const cartao = l => h('article', { class: 'cartao lugar', id: `lugar-${Number(l.id)}` },
    h('div', { class: 'lugar-topo' }, h('h3', null, l.nome), l.marca && h('span', { class: 'lugar-marca' }, l.marca)),
    l.tipo && h('p', { class: 'papel' }, l.tipo),
    l.descricao && h('p', null, l.descricao),
    zonaDoLugar(l) && h('a', { class: 'lugar-no-mapa', href: `#mapa/${zonaDoLugar(l).numero}` }, 'Ver no mapa →'),
    filhos(l).length > 0 && h('div', { class: 'lugar-dentro' },
      h('p', { class: 'lugar-dentro-titulo' }, `Em ${l.nome}`),
      filhos(l).map(f => h('div', { class: 'lugar-filho' },
        h('h4', null, f.nome, f.tipo && h('span', { class: 'lugar-tipo' }, f.tipo)),
        f.descricao && h('p', null, f.descricao)))),
    fontes(l.fontes));

  return painel('lugares', 'Lugares', null,
    h('nav', { class: 'lugares-sumario', 'aria-label': 'Grupos de lugares' }, nomes.map(r =>
      h('button', { type: 'button', class: 'chip', onclick: () => document.getElementById(`regiao-${chaveDe(r)}`)
        ?.scrollIntoView({ block: 'start', behavior: poucoMovimento.matches ? 'auto' : 'smooth' }) }, rotulo(r)))),
    nomes.map(r => h('section', { class: 'lugares-grupo', id: `regiao-${chaveDe(r)}` },
      h('h3', { class: 'grupo' }, rotulo(r)),
      h('div', { class: r === 'A jornada agora' ? 'grade lugares-jornada' : 'grade' }, regioes.get(r).map(cartao)))));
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
    'Três Fragmentos levam a uma Lapidação; só o próprio personagem vê a forma deles. A Lapidação acontece no RP, em corpo, mente e alma; os textos trazem em metáforas os aspectos psicológicos de Vesper. A ordem abaixo é a de envio.',
    h('div', { class: 'grade' }, d.obsidianas.map(cartaoObsidiana)));
}

// ---------- Playlist ----------
// A música de fundo (musica.js) toca esta lista em ordem. Arrastar pela alça (⋮⋮) muda a ordem;
// no teclado, a alça também anda com as setas para cima e para baixo.

// Aceita youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID, music.youtube.com e o ID puro.
function idDoYoutube(texto) {
  const t = String(texto || '').trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const u = new URL(t.startsWith('http') ? t : 'https://' + t);
    if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return null;
    const id = u.hostname.endsWith('youtu.be') ? u.pathname.slice(1, 12)
      : u.searchParams.get('v') || (/^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(u.pathname) || [])[1];
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}

// Nome e artista pelo YouTube; "Artista - Música (Official Music Video)" vira só "Música".
async function dadosDoVideo(id) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`);
    if (!r.ok) return { titulo: null, artista: null };
    const j = await r.json();
    const artista = String(j.author_name || '').replace(/\s*-\s*Topic$/i, '').trim() || null;
    let titulo = String(j.title || '').replace(/\s*[([](official|oficial|lyrics?|letra|audio|áudio|video|vídeo|music video|hd|4k)[^)\]]*[)\]]/gi, '').trim();
    if (artista && titulo.toLowerCase().startsWith(artista.toLowerCase() + ' - ')) titulo = titulo.slice(artista.length + 3).trim();
    return { titulo: titulo || null, artista };
  } catch { return { titulo: null, artista: null }; }
}

function painelPlaylist(d) {
  const api = estado.musicas;
  const status = h('p', { class: 'contador', role: 'status' });
  const lista = h('ol', { class: 'playlist' });
  const ordenadas = () => [...d.musicas].sort((a, b) => a.ordem - b.ordem || a.id - b.id);

  const botaoRepetir = h('button', { type: 'button', class: 'chip', onclick: () => musica.alternarRepetir() });
  const marcarRepetir = () => {
    botaoRepetir.setAttribute('aria-pressed', String(musica.repetindo()));
    botaoRepetir.textContent = musica.repetindo() ? '🔂 Repetindo a música atual' : '🔁 Tocando a lista em ordem';
  };

  const executar = async (texto, acao, feito) => {
    status.textContent = texto;
    try {
      await acao();
      d.musicas = await api.carregar();
      musica.definirLista(ordenadas());
      desenhar();
      status.textContent = feito;
    } catch (erro) {
      status.textContent = 'Não deu certo: ' + erro.message;
      desenhar();
    }
  };

  // Salva a ordem nova (só as músicas que mudaram de lugar).
  const salvarOrdem = ids => {
    const mudancas = ids.map((id, i) => [id, i + 1]).filter(([id, ordem]) => d.musicas.find(m => Number(m.id) === id)?.ordem !== ordem);
    if (!mudancas.length) return;
    for (const [id, ordem] of mudancas) d.musicas.find(m => Number(m.id) === id).ordem = ordem;
    musica.definirLista(ordenadas());
    executar('Salvando a ordem…', () => Promise.all(mudancas.map(([id, ordem]) => api.mudar(id, { ordem }))), 'Ordem salva.');
  };
  const idsNaTela = () => [...lista.children].map(li => Number(li.dataset.id));

  const item = (m, i) => {
    const tocando = musica.musicaAtual()?.video_id === m.video_id;
    const alca = h('button', { type: 'button', class: 'pl-alca', 'aria-label': `Mudar a posição de ${m.titulo || 'esta música'} (arraste, ou use as setas)`, title: 'Arraste para mudar a ordem' }, '⋮⋮');
    const li = h('li', { class: 'pl-item' + (tocando ? ' tocando' : '') },
      !estado.visita && alca,
      h('span', { class: 'pl-numero' }, tocando && musica.musicaLigada() ? '♪' : String(i + 1)),
      // A capa do vídeo (imagem pública do YouTube); tocando, ganha barrinhas que sobem e descem.
      h('span', { class: 'pl-capa', 'aria-hidden': 'true' },
        h('img', { src: musica.capaDe(m.video_id), alt: '', loading: 'lazy', decoding: 'async' }),
        tocando && h('span', { class: `pl-ondas${musica.estaTocando() ? ' vivas' : ''}` }, h('i'), h('i'), h('i'))),
      h('button', { type: 'button', class: 'pl-nome', title: 'Tocar agora', onclick: () => musica.tocarMusica(m.video_id) },
        h('strong', null, m.titulo || 'Sem título'),
        m.artista && h('span', null, m.artista)),
      h('a', { class: 'pl-link', href: `https://youtu.be/${m.video_id}`, target: '_blank', rel: 'noopener', title: 'Abrir no YouTube' }, '↗'),
      !estado.visita && h('button', { type: 'button', class: 'pl-tirar', 'aria-label': `Tirar ${m.titulo || 'esta música'} da playlist`, title: 'Tirar da playlist',
        onclick: async () => {
          if (d.musicas.length <= 1) { status.textContent = 'A playlist precisa de pelo menos uma música.'; return; }
          if (!(await perguntar({
            titulo: 'Tirar da playlist?',
            texto: `"${m.titulo || 'Sem título'}"${m.artista ? `, de ${m.artista}` : ''}`,
            sim: 'Tirar', perigo: true,
          }))) return;
          executar('Tirando…', () => api.remover(m.id), 'Música tirada da playlist.');
        } }, '×'));
    li.dataset.id = m.id;
    // Teclado: setas movem a música.
    alca.addEventListener('keydown', e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const vizinho = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling;
      if (!vizinho) return;
      lista.insertBefore(li, e.key === 'ArrowUp' ? vizinho : vizinho.nextElementSibling);
      alca.focus();
      salvarOrdem(idsNaTela());
    });
    return li;
  };

  // Arrastar (mouse e dedo): a música segue o ponteiro e troca de lugar com as vizinhas.
  lista.addEventListener('pointerdown', e => {
    const alca = e.target.closest('.pl-alca');
    if (!alca || e.button > 0) return;
    e.preventDefault();
    const li = alca.closest('li');
    const antes = idsNaTela().join();
    // Escuta na janela inteira: mover o item na lista faria o navegador "soltar" a alça.
    li.classList.add('arrastando');
    const mover = ev => {
      if (ev.pointerId !== e.pointerId) return;
      if (ev.clientY < 70) scrollBy(0, -12);
      else if (ev.clientY > innerHeight - 70) scrollBy(0, 12);
      const depois = [...lista.children].filter(x => x !== li)
        .find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if ((depois || null) !== li.nextElementSibling) lista.insertBefore(li, depois || null);
    };
    const soltar = ev => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', mover);
      removeEventListener('pointerup', soltar);
      removeEventListener('pointercancel', soltar);
      li.classList.remove('arrastando');
      if (idsNaTela().join() !== antes) salvarOrdem(idsNaTela());
    };
    addEventListener('pointermove', mover);
    addEventListener('pointerup', soltar);
    addEventListener('pointercancel', soltar);
  });

  const campo = h('input', { type: 'url', placeholder: 'Cole o link de uma música do YouTube', 'aria-label': 'Link do YouTube' });
  const adicionar = h('form', { class: 'objetivo-novo pl-novo', onsubmit: async e => {
    e.preventDefault();
    const id = idDoYoutube(campo.value);
    if (!id) { status.textContent = 'Não reconheci esse link. Pode ser youtu.be/… ou youtube.com/watch?v=…'; return; }
    if (d.musicas.some(m => m.video_id === id)) { status.textContent = 'Essa música já está na playlist.'; return; }
    status.textContent = 'Buscando o nome da música…';
    const info = await dadosDoVideo(id);
    const ordem = Math.max(0, ...d.musicas.map(m => m.ordem)) + 1;
    campo.value = '';
    executar('Adicionando…', () => api.adicionar({ video_id: id, ...info, ordem }), `"${info.titulo || 'Música'}" entrou no fim da playlist.`);
  } }, campo, h('button', { class: 'botao' }, 'Adicionar'));

  // As músicas deslizam para o lugar novo (entrar, sair ou mudar de ordem) em vez de pular.
  function desenhar() {
    animarLista(lista, () => lista.replaceChildren(...ordenadas().map(item)));
    marcarRepetir();
  }

  // O player avisa quando muda a música, o repetir ou o ligar/desligar.
  musica.aoMudarMusica(() => { if (lista.isConnected) desenhar(); });
  desenhar();

  const secao = painel('playlist', 'Playlist', estado.visita ? 'A música de fundo do site. Toque no nome para ouvir agora.' : 'A música de fundo do site. Toque no nome para ouvir agora; arraste pela alça ⋮⋮ para mudar a ordem.',
    h('div', { class: 'filtros' }, botaoRepetir),
    api ? adicionar : null, lista, status);
  if (!api && !estado.visita) status.textContent = 'Sem conexão com o banco: a lista não pode ser mudada aqui.';
  return secao;
}

// ---------- Arquivo ----------

function painelArquivo(d) {
  let categoria = 'todas';
  const busca = h('input', { type: 'search', placeholder: 'Procurar nos textos', class: 'busca' });
  const contador = h('p', { class: 'contador' });
  // O texto bruto não vem na entrada do site (pesa muito): chega quando a aba abre (carregarTextos).
  const porId = new Map();
  const textoDeBusca = f => `${f.assunto} ${f.conteudo || ''} ${(f.mencionados || []).join(' ')}`.toLowerCase();
  const itens = d.fragmentos.map(f => {
    const texto = h('div', { class: 'texto' }, f.conteudo ?? 'Carregando o texto…');
    const el = h('details', { class: 'cartao fragmento', id: `f${f.id}` },
      h('summary', null,
        h('span', { class: 'numero' }, `nº ${f.id}`),
        h('strong', null, f.assunto || 'Sem assunto'),
        f.categoria && h('span', { class: 'papel' }, CATEGORIAS[f.categoria] || f.categoria)),
      f.observacoes && h('p', { class: 'nota' }, h('b', null, 'Nota: '), f.observacoes),
      texto);
    el.dataset.categoria = f.categoria || '';
    el.dataset.busca = textoDeBusca(f);
    porId.set(Number(f.id), { f, el, texto });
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
  let pedido = null;
  secao.carregarTextos = () => {
    const faltam = [...porId.values()].some(x => x.f.conteudo == null);
    if (pedido || !faltam || !estado.textosFragmentos) return;
    pedido = estado.textosFragmentos().then(lista => {
      for (const { id, conteudo } of lista) {
        const x = porId.get(Number(id));
        if (!x) continue;
        x.f.conteudo = conteudo;
        x.texto.textContent = conteudo;
        x.el.dataset.busca = textoDeBusca(x.f);
      }
      aplicar();
    }).catch(erro => {
      pedido = null;
      console.warn('Textos do Arquivo indisponíveis:', erro);
      for (const x of porId.values()) if (x.f.conteudo == null) x.texto.textContent = 'Não consegui carregar o texto. Abra a aba de novo.';
    });
  };
  return secao;
}

// ---------- Núcleo ----------

// A nova família de Vesper, desenhada como no diagrama do usuário (1920 x 1080):
// três elipses que respiram devagar e nomes que flutuam. Clicar num nome abre a ficha.
const SVG = 'http://www.w3.org/2000/svg';
function s(tag, atributos, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  for (const [nome, valor] of Object.entries(atributos || {})) {
    if (valor == null || valor === false) continue;
    if (nome.startsWith('on')) el.addEventListener(nome.slice(2), valor);
    else el.setAttribute(nome, valor);
  }
  for (const filho of filhos.flat(Infinity)) {
    if (filho == null || filho === false) continue;
    el.append(filho instanceof Node ? filho : String(filho));
  }
  return el;
}

// Elipses do desenho original, de fora para dentro.
const ANEIS_NUCLEO = [
  { circulo: 3, cx: 960, cy: 540, rx: 792, ry: 509, d: 26 },
  { circulo: 2, cx: 978, cy: 540, rx: 630, ry: 398, d: 19 },
  { circulo: 1, cx: 978, cy: 540, rx: 442, ry: 306, d: 14 },
];
// Cada círculo é um nível: o primeiro no centro, o terceiro mais para fora.
const NOMES_CIRCULO = { 1: 'Primeiro nível', 2: 'Segundo nível', 3: 'Terceiro nível' };

// Ao lado do nome, "Vivo"/"Viva" não aparece (é o normal); só quem morreu ou outra situação.
// Se depois do "Vivo;" vier mais alguma coisa, mostra só essa parte. (O banco guarda tudo como está.)
function situacaoVisivel(situacao) {
  const resto = String(situacao || '').replace(VILAO, '').replace(/^\s*viv[oa]\b[\s;,.:-]*/i, '').trim();
  return resto ? resto[0].toUpperCase() + resto.slice(1) : null;
}
// Vilões da campanha: a situação começa com "Vilão" ou "Vilã" (ex.: "Vilã; morta"). O selo vai na frente do nome.
const VILAO = /^\s*(vil(?:ão|ã))(?![a-zà-ú])[\s;,.:-]*/i;
function seloVilao(p) {
  const tipo = String(p.situacao || '').match(VILAO)?.[1];
  return tipo && h('span', { class: 'selo-vilao' }, tipo[0].toUpperCase() + tipo.slice(1).toLowerCase());
}
// O nível de uma pessoa no Núcleo (o mais de dentro, se ela aparecer mais de uma vez no desenho).
const nivelNoNucleo = p => {
  const niveis = estado.d.nucleo.filter(n => Number(n.pessoa_id) === p.id).map(n => n.circulo);
  return niveis.length ? Math.min(...niveis) : null;
};

// Foto no Núcleo: círculo de raio 30 com o centro 58 acima do nome (medidas do desenho, 1920 x 1080).
const FOTO_NUCLEO = { raio: 30, acima: 58 };
// Para quem tem vários nomes (Penélope / Calypso / Kali), vale a primeira foto marcada com aquele nome;
// se não houver, a foto de perfil da ficha.
function fotoDoMembro(n) {
  const todas = fotosDe(n.pessoa);
  const daParte = partesDe(n.pessoa).length ? todas.find(f => f.quem === chaveDe(n.rotulo)) : null;
  return urlPerfil(daParte || todas[0]);
}

// Número pseudoaleatório fixo por índice, para cada nome ter um ritmo próprio sem mudar a cada visita.
const acaso = i => { const x = Math.sin(i * 12.9898 + 4.1414) * 43758.5453; return x - Math.floor(x); };

function painelNucleo(d) {
  const membros = d.nucleo
    .map(n => ({ ...n, pessoa: d.pessoas.find(p => p.id === Number(n.pessoa_id)) }))
    .filter(n => n.pessoa);
  if (!membros.length) return painel('nucleo', 'Núcleo', 'O Núcleo ainda está vazio.');

  // A foto de perfil fica em cima do nome, num círculo; sem foto, as iniciais.
  const foto = (n, i) => {
    const cx = n.x, cy = n.y - FOTO_NUCLEO.acima, r = FOTO_NUCLEO.raio;
    const url = fotoDoMembro(n);
    return s('g', { class: 'nucleo-foto' },
      s('circle', { class: 'nucleo-foto-fundo', cx, cy, r }),
      url
        ? [s('clipPath', { id: `nucleo-recorte-${i}` }, s('circle', { cx, cy, r })),
          s('image', { href: url, x: cx - r, y: cy - r, width: r * 2, height: r * 2,
            preserveAspectRatio: 'xMidYMin slice', 'clip-path': `url(#nucleo-recorte-${i})` })]
        : s('text', { class: 'nucleo-iniciais', x: cx, y: cy, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, iniciais(n.rotulo)),
      s('circle', { class: 'nucleo-foto-aro', cx, cy, r }));
  };

  const nome = (n, i) => {
    const estilo = `--fx:${(6 + acaso(i) * 10).toFixed(1)}px;--fy:${(8 + acaso(i + 40) * 12).toFixed(1)}px;` +
      `--d:${(7 + acaso(i + 80) * 6).toFixed(1)}s;--a:-${(acaso(i + 120) * 9).toFixed(1)}s;--i:${i}`;
    return s('a', { href: `#pessoa/${Number(n.pessoa.id)}`, class: `nome-nucleo circulo-${n.circulo}`,
      'aria-label': `${n.rotulo}, ${NOMES_CIRCULO[n.circulo].toLowerCase()}`,
      onclick: e => entrarNoSonho(e, n.circulo) },
      s('g', { class: 'flutua', style: estilo },
        foto(n, i),
        s('text', { x: n.x, y: n.y, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, n.rotulo)));
  };

  // Ovais pequenos que juntam pessoas (no desenho: Evelyn e Nerval). Eles flutuam junto com os nomes
  // e vão do alto da foto de cima até o nome de baixo.
  const lacos = [...agrupar(membros.filter(n => n.laco), 'laco')].map(([, grupo]) => {
    const xs = grupo.map(n => n.x), ys = grupo.map(n => n.y);
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const topo = Math.min(...ys) - FOTO_NUCLEO.acima - FOTO_NUCLEO.raio - 16;
    const base = Math.max(...ys) + 36;
    return s('g', { class: 'laco' },
      s('ellipse', { class: 'laco-oval', cx, cy: (topo + base) / 2, rx: 96, ry: (base - topo) / 2 }),
      grupo.map(n => nome(n, membros.indexOf(n))));
  });

  // O desenho plano (o original) fica de reserva: aparece se o 3D não puder abrir.
  const desenho2d = () => s('svg', { class: 'nucleo-svg', viewBox: '140 10 1640 1060', role: 'group', 'aria-label': 'O Núcleo, em três níveis' },
    s('defs', null,
      s('linearGradient', { id: 'nucleo-fio', x1: '0', y1: '0', x2: '1', y2: '1' },
        s('stop', { offset: '0', 'stop-color': '#c9a46a' }),
        s('stop', { offset: '.5', 'stop-color': '#9d86e0' }),
        s('stop', { offset: '1', 'stop-color': '#c9a46a' })),
      s('radialGradient', { id: 'nucleo-miolo' },
        s('stop', { offset: '0', 'stop-color': 'rgba(157,134,224,.16)' }),
        s('stop', { offset: '1', 'stop-color': 'rgba(157,134,224,0)' })),
      s('filter', { id: 'nucleo-brilho', x: '-20%', y: '-20%', width: '140%', height: '140%' },
        s('feGaussianBlur', { stdDeviation: '5', result: 'borrao' }),
        s('feMerge', null, s('feMergeNode', { in: 'borrao' }), s('feMergeNode', { in: 'SourceGraphic' })))),
    ANEIS_NUCLEO.map(a => s('g', { class: `anel anel-${a.circulo}`, style: `--d:${a.d}s;--a:-${a.circulo * 3}s` },
      a.circulo === 1 && s('ellipse', { class: 'anel-miolo', cx: a.cx, cy: a.cy, rx: a.rx, ry: a.ry }),
      s('ellipse', { class: 'anel-fio', cx: a.cx, cy: a.cy, rx: a.rx, ry: a.ry }),
      s('ellipse', { class: 'anel-poeira', cx: a.cx, cy: a.cy, rx: a.rx, ry: a.ry }))),
    lacos,
    membros.filter(n => !n.laco).map(n => nome(n, membros.indexOf(n))));

  const nomesPorCirculo = () => [1, 2, 3].map(c => {
    const deste = membros.filter(n => n.circulo === c);
    return deste.length > 0 && h('div', null,
      h('h3', { class: 'grupo' }, NOMES_CIRCULO[c]),
      h('ul', { class: 'chips' }, deste.map(n => {
        const url = fotoDoMembro(n);
        return h('li', null, h('a', { href: `#pessoa/${Number(n.pessoa.id)}`, class: 'chip-com-foto' },
          url ? h('img', { class: 'chip-foto', src: url, alt: '', loading: 'lazy' }) : h('span', { class: 'chip-foto vazio', 'aria-hidden': 'true' }, iniciais(n.rotulo)),
          n.rotulo));
      })));
  }).filter(Boolean);
  const lista = h('div', { class: 'nucleo-lista' }, nomesPorCirculo());

  // O Núcleo em 3D, montado na primeira vez que a aba abre. Dois modos, trocados pelo botão no canto:
  // "Claro" (nucleo3d.js: anéis no mesmo plano, cada pessoa no lugar do desenho) e
  // "Órbitas" (nucleo3d-orbitas.js: órbitas inclinadas, cada uma girando no seu ritmo).
  const MODOS_NUCLEO = {
    claro: { nome: 'Claro', arquivo: './nucleo3d.js?v=183' },
    orbitas: { nome: 'Órbitas', arquivo: './nucleo3d-orbitas.js?v=183' },
  };
  const CHAVE_MODO = 'graywood-nucleo-modo';
  let modo = MODOS_NUCLEO[localStorage.getItem(CHAVE_MODO)] ? localStorage.getItem(CHAVE_MODO) : 'claro';
  const palco = h('div', { class: 'nucleo-palco nucleo-3d' }, h('p', { class: 'nucleo-aviso' }, 'Abrindo o Núcleo…'));
  const botoesModo = Object.entries(MODOS_NUCLEO).map(([chave, m]) =>
    h('button', { type: 'button', 'data-modo': chave, 'aria-pressed': String(chave === modo), onclick: () => trocarModo(chave) }, m.nome));
  const seletor = h('div', { class: 'nucleo-modos', role: 'group', 'aria-label': 'Modo do Núcleo' }, botoesModo);
  const moldura = h('div', { class: 'nucleo-moldura' }, palco, seletor);
  const secao = painel('nucleo', 'Núcleo', 'A nova família de Vesper. Arraste para girar e clique num nome para abrir a ficha.', moldura, lista);
  let cena = null, pedido = false, versao = 0;
  const usarDesenho = erro => {
    console.warn('Núcleo em 3D indisponível, voltando ao desenho:', erro);
    seletor.remove();
    palco.className = 'nucleo-palco';
    palco.replaceChildren(desenho2d());
  };
  const dadosDoNucleo = () => {
    const prot = protagonista();
    return {
      centro: { nome: prot?.nome.split(' ')[0] || 'Vesper', foto: prot ? urlPerfil(fotosDe(prot)[0]) : null, href: '#visao' },
      // x e y: o lugar de cada um no desenho antigo (centro 978, 540), para o 3D manter o mesmo arranjo.
      membros: membros.map(n => ({ rotulo: n.rotulo, circulo: n.circulo, laco: n.laco || null, pessoaId: Number(n.pessoa.id),
        angulo: Math.atan2((Number(n.y) - 540) / 306, (Number(n.x) - 978) / 442),
        foto: fotoDoMembro(n), href: `#pessoa/${Number(n.pessoa.id)}` })),
      aoAbrir: (alvo, x, y) => {
        tocarSonho(alvo.circulo);
        window.dispatchEvent(new CustomEvent('sonho', { detail: { x, y } }));
        location.hash = alvo.href;
      },
    };
  };
  function montarModo() {
    const minha = ++versao;   // se trocar de modo no meio do carregamento, só vale o último pedido
    import(MODOS_NUCLEO[modo].arquivo)
      .then(m => minha === versao ? m.montar(palco, dadosDoNucleo()) : null)
      .then(c => {
        if (!c) return;
        if (minha !== versao) { c.desmontar(); return; }
        cena = c;
        if (!secao.hidden) cena.ativar();
      })
      .catch(erro => { if (minha === versao) usarDesenho(erro); });
  }
  function trocarModo(novo) {
    if (novo === modo) return;
    modo = novo;
    localStorage.setItem(CHAVE_MODO, modo);
    for (const b of botoesModo) b.setAttribute('aria-pressed', String(b.dataset.modo === modo));
    cena?.desmontar();
    cena = null;
    palco.replaceChildren(h('p', { class: 'nucleo-aviso' }, 'Abrindo o Núcleo…'));
    montarModo();
  }
  secao.ativar = () => {
    if (cena) { cena.ativar(); return; }
    if (pedido) return;
    pedido = true;
    montarModo();
  };
  secao.desativar = () => cena?.desativar();
  // Trocou uma foto de perfil: o 3D é montado de novo, com as fotos novas, quando a aba abrir.
  estado.aoMudarFotos.push(() => {
    lista.replaceChildren(...nomesPorCirculo());
    if (!pedido || !seletor.isConnected) return;
    versao++;
    cena?.desmontar();
    cena = null; pedido = false;
    palco.replaceChildren(h('p', { class: 'nucleo-aviso' }, 'Abrindo o Núcleo…'));
    if (!secao.hidden) secao.ativar();
  });
  return secao;
}
// ---------- Objetivos ----------

// Cores dos objetivos. O significado do laranja e do roxo veio do usuário (Dúvidas, id 32);
// as outras ficam livres. Os nomes precisam bater com a regra "objetivos_cor_check" do banco.
const CORES_OBJETIVO = [
  ['laranja', 'Laranja', 'mais rápido'],
  ['roxo', 'Roxo', 'leva mais tempo'],
  ['verde', 'Verde', ''],
  ['azul', 'Azul', ''],
  ['vermelho', 'Vermelho', ''],
  ['rosa', 'Rosa', ''],
  ['cinza', 'Cinza', ''],
];

// Nome curto, para caber embaixo da foto do mural.
const nomeNaFoto = p => {
  const nome = String(p.nome).split('/')[0].replace(/\(.*?\)/g, '').trim();
  const primeiro = nome.split(' ')[0];
  return nome.length > 14 && primeiro.length > 2 ? primeiro : nome;
};
// Situações que viram carimbo vermelho na foto do mural.
const CARIMBOS = /^(mort[oa]|vil[ãa]o?|paradeiro|desaparecid[oa]|pres[oa]|procurad[oa])\b/i;

// Objetivos em duas vistas, trocadas por um botão (a escolha fica neste navegador):
//   - Mural: o quadro do investigador (mural.js), com papéis pregados, fotos e o fio vermelho
//     (tabelas mural_fios e mural_fotos). O cartão do objetivo abre numa janela por cima;
//   - Galhos: o mapa (tabela objetivos, pai_id), com Vesper no centro e os objetivos como galhos
//     para os dois lados (em tela estreita, só para a direita). Galhos com sub-objetivos abrem e
//     fecham no botãozinho redondo. O cartão abre abaixo do mapa.
// No cartão o dono escreve: feito, título, anotações, cor, ordem, sub-objetivos e apagar.
const LIMITE_ANDAMENTO = 3;
function painelObjetivos(d) {
  const api = estado.objetivos;
  const apiMural = api && estado.mural;
  const CHAVE_VISTA = 'graywood-objetivos-vista';
  let vista = localStorage.getItem(CHAVE_VISTA) === 'galhos' ? 'galhos' : 'mural';
  const caixa = h('div', { class: 'objetivos' });
  const status = h('p', { class: 'contador objetivos-status', role: 'status' });
  const estreito = matchMedia('(max-width: 760px)');
  let aberto = null;
  const abertos = new Set();      // galhos que mostram os sub-objetivos
  let comecou = false;
  let observador = null;
  let rolagemX = 0;

  const idDe = o => Number(o.id);
  const paiDe = o => (o.pai_id == null ? null : Number(o.pai_id));
  const achar = id => d.objetivos.find(o => idDe(o) === id);
  const filhos = paiId => d.objetivos.filter(o => paiDe(o) === paiId)
    .sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  const descendentes = id => filhos(id).flatMap(f => [f, ...descendentes(idDe(f))]);
  const ancestrais = o => {
    const lista = [];
    for (let p = paiDe(o), x; p != null && (x = achar(p)) && lista.length < 50; p = paiDe(x)) lista.unshift(x);
    return lista;
  };
  const folhas = id => { const f = filhos(id); return f.length ? f.reduce((n, x) => n + folhas(idDe(x)), 0) : 1; };
  const proximaOrdem = paiId => Math.max(0, ...filhos(paiId).map(o => o.ordem)) + 1;

  const executar = async (texto, acao, feito, manterAberto = aberto) => {
    status.textContent = texto;
    for (const el of caixa.querySelectorAll('input, textarea, button, select')) el.disabled = true;
    try {
      await acao();
      d.objetivos = await api.carregar();
      aberto = manterAberto != null && achar(manterAberto) ? manterAberto : null;
      desenhar(feito);
    } catch (erro) {
      desenhar('Não deu certo: ' + erro.message);
    }
  };

  const escolher = id => {
    const o = achar(id);
    if (!o) return;
    aberto = id;
    for (const a of ancestrais(o)) abertos.add(idDe(a));
    if (filhos(id).length) abertos.add(id);
    desenhar();
    const cartao = caixa.querySelector('.objetivo-cartao');
    if (caixa.querySelector('.mural-janela')) return;   // no mural o cartão abre por cima de tudo
    cartao?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    cartao?.focus({ preventScroll: true });
  };
  const fechar = () => { aberto = null; desenhar(); };

  // O "+" de cada objetivo (e o do Vesper, para objetivos principais) abre um campo direto no
  // mapa, já ligado ao pai por um fio. Enter salva e abre outro campo no mesmo lugar, para ir
  // criando a árvore em sequência; Enter vazio ou Esc fecha.
  let novoEm;                     // undefined: nenhum campo; 0: no Vesper; número: dentro desse objetivo
  const abrirNovo = id => {
    novoEm = id;
    if (id) {
      abertos.add(id);
      for (const a of ancestrais(achar(id))) abertos.add(idDe(a));
    }
    desenhar('Escreva e aperte Enter. Esc cancela.');
  };
  const fecharNovo = () => { novoEm = undefined; desenhar(); };
  const salvarNovo = (entrada, paiId) => {
    const titulo = entrada.value.trim();
    if (!titulo) { fecharNovo(); return; }
    executar('Adicionando…', () => api.adicionar({ titulo, pai_id: paiId, ordem: proximaOrdem(paiId) }),
      `"${titulo}" entrou no mapa. Escreva o próximo ou aperte Esc.`);
  };
  const campoNoMapa = paiId => {
    const entrada = h('input', { type: 'text', class: 'no-novo', maxlength: 300,
      placeholder: paiId == null ? 'Novo objetivo…' : 'Novo sub-objetivo…',
      'aria-label': paiId == null ? 'Novo objetivo' : `Novo sub-objetivo em ${achar(paiId)?.titulo ?? ''}`,
      title: 'Enter salva, Esc cancela' });
    entrada.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); salvarNovo(entrada, paiId); }
      else if (e.key === 'Escape') { e.preventDefault(); fecharNovo(); }
    });
    // Saiu do campo sem escrever nada: fecha.
    entrada.addEventListener('blur', () => setTimeout(() => {
      if (entrada.isConnected && !entrada.disabled && !entrada.value.trim() && document.activeElement !== entrada) fecharNovo();
    }, 150));
    return entrada;
  };
  // Mudar de galho: o cartão liga o modo e o próximo clique no mapa (num objetivo ou no Vesper)
  // escolhe o novo pai. O próprio objetivo e o que está dentro dele não podem receber.
  let movendo = null;
  const naoRecebe = () => new Set(movendo == null ? [] : [movendo, ...descendentes(movendo).map(idDe)]);
  const comecarMover = id => {
    movendo = id;
    novoEm = undefined;
    desenhar();
    caixa.querySelector('.mover-aviso')?.scrollIntoView({ block: 'nearest' });
  };
  const cancelarMover = () => { movendo = null; desenhar('Ficou onde estava.'); };
  const moverPara = paiId => {
    const o = achar(movendo);
    movendo = null;
    if (!o) { desenhar(); return; }
    if (paiDe(o) === paiId) { desenhar('Já estava nesse galho.'); return; }
    const destino = paiId == null ? null : achar(paiId);
    if (destino) { abertos.add(paiId); for (const a of ancestrais(destino)) abertos.add(idDe(a)); }
    executar('Mudando de galho…', () => api.mudar(o.id, { pai_id: paiId, ordem: proximaOrdem(paiId) }),
      `"${o.titulo}" agora está em ${destino ? `"${destino.titulo}"` : 'Vesper, como objetivo principal'}.`, idDe(o));
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && movendo != null && caixa.isConnected) { e.preventDefault(); cancelarMover(); }
  });

  const botaoMais = (id, rotulo, classe = '') => h('button', {
    type: 'button', class: `no-mais${classe}`, title: rotulo, 'aria-label': rotulo,
    onclick: e => { e.stopPropagation(); abrirNovo(id); } }, '+');

  const adicionar = (entrada, paiId) => {
    const titulo = entrada.value.trim();
    if (!titulo) { status.textContent = 'Escreva o objetivo primeiro.'; entrada.focus(); return; }
    if (paiId != null) abertos.add(paiId);
    executar('Adicionando…', () => api.adicionar({ titulo, pai_id: paiId, ordem: proximaOrdem(paiId) }), `"${titulo}" entrou no mapa.`);
  };
  const campoNovo = (paiId, texto) => {
    const entrada = h('input', { type: 'text', placeholder: texto, 'aria-label': texto, maxlength: 300 });
    entrada.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); adicionar(entrada, paiId); } });
    return h('div', { class: 'objetivo-novo' }, entrada,
      h('button', { type: 'button', class: 'botao', onclick: () => adicionar(entrada, paiId) }, 'Adicionar'));
  };

  // Troca de lugar com o vizinho de cima (-1) ou de baixo (+1).
  const mover = (o, passo) => {
    const irmaos = filhos(paiDe(o));
    const i = irmaos.findIndex(x => x.id === o.id);
    const outro = irmaos[i + passo];
    if (!outro) return;
    executar('Mudando a ordem…', async () => {
      await api.mudar(o.id, { ordem: i + passo + 1 });
      await api.mudar(outro.id, { ordem: i + 1 });
      for (const [j, x] of irmaos.entries()) if (x !== o && x !== outro && x.ordem !== j + 1) await api.mudar(x.id, { ordem: j + 1 });
    }, 'Ordem salva.');
  };

  // ---------- Feito, em andamento e fio vermelho (o que só o mural mostra) ----------

  const pessoaDe = id => d.pessoas.find(p => Number(p.id) === Number(id));
  const raizDe = o => ancestrais(o)[0] || o;
  // O dia de hoje da história (calendário), guardado como "ano-mês-dia".
  const hojeNaHistoria = () => { const c = d.calendario_estado[0]; return c ? `${c.ano}-${c.mes}-${c.dia}` : null; };
  const diaDe = texto => {
    const m = /^(\d+)-(\d+)-(\d+)$/.exec(texto || '');
    return m && MESES[m[2] - 1] ? { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]), quando: `${Number(m[3])} de ${MESES[m[2] - 1][0]}` } : null;
  };
  let carimbar = null;            // o objetivo que acabou de ser concluído: o selo de cera bate no papel dele

  const marcarFeito = (o, feito) => {
    const raiz = paiDe(o) == null;
    const noMural = vista === 'mural' && raiz && feito;
    if (noMural) carimbar = idDe(o);
    const campos = { concluido: feito };
    if (apiMural) campos.concluido_em = feito ? hojeNaHistoria() : null;
    if (apiMural && feito && o.foco) campos.foco = false;
    // No mural, concluir um objetivo principal fecha a janela, para o selo ser visto.
    executar('Salvando…', () => api.mudar(o.id, campos), feito ? 'Marcado como feito.' : 'Desmarcado.', noMural ? null : aberto);
  };

  const marcarAndamento = (o, ligado) => {
    const outros = filhos(null).filter(x => x.foco && !x.concluido && x !== o).length;
    if (ligado && outros >= LIMITE_ANDAMENTO) { desenhar(`Já há ${LIMITE_ANDAMENTO} objetivos em andamento. Tire um deles primeiro.`); return; }
    executar('Salvando…', () => api.mudar(o.id, { foco: ligado }), ligado ? 'Em andamento.' : 'Saiu dos que estão em andamento.');
  };

  // Um objetivo concluído pode virar um evento da Linha do tempo.
  const eventoDe = o => d.eventos.find(e => e.titulo === o.titulo);
  const porNoTempo = id => {
    const o = achar(id);
    if (!o || eventoDe(o)) return;
    const { ano = null, mes = null, dia = null, quando = null } = diaDe(o.concluido_em) || {};
    executar('Pondo na Linha do tempo…', async () => {
      await estado.eventos.adicionar({ titulo: o.titulo, descricao: o.notas || null, ano, mes, dia, quando,
        ordem: Math.max(0, ...d.eventos.map(e => Number(e.ordem) || 0)) + 1 });
      d.eventos = await estado.eventos.carregar();
      document.getElementById('painel-tempo')?.replaceWith(painelTempo(d));
    }, `"${o.titulo}" entrou na Linha do tempo.`);
  };

  const mudarFios = (texto, acao, feito) => executar(texto, async () => {
    await acao();
    d.mural_fios = await apiMural.fios.carregar();
  }, feito);
  // No cartão: a que este objetivo está ligado, com "×" para soltar e uma lista para ligar.
  const campoFios = o => {
    const id = idDe(o);
    const ligados = new Set([`o${id}`]);
    const itens = [];
    for (const f of d.mural_fios) {
      const de = Number(f.objetivo_id), para = f.outro_id == null ? null : Number(f.outro_id);
      if (de !== id && para !== id) continue;
      const outro = f.pessoa_id != null ? pessoaDe(f.pessoa_id) : achar(de === id ? para : de);
      if (!outro) continue;
      const nome = outro.nome || outro.titulo;
      ligados.add(f.pessoa_id != null ? `p${Number(f.pessoa_id)}` : `o${idDe(outro)}`);
      itens.push(h('li', null, nome, h('button', { type: 'button', class: 'fio-soltar', title: 'Soltar este fio', 'aria-label': `Soltar o fio até ${nome}`,
        onclick: () => mudarFios('Soltando o fio…', () => apiMural.fios.remover(f.id), 'Fio solto.') }, '×')));
    }
    const opcao = (chave, nome) => !ligados.has(chave) && h('option', { value: chave }, nome);
    const escolha = h('select', { 'aria-label': 'Ligar com o fio vermelho a', onchange: () => {
      const para = Number(escolha.value.slice(1));
      if (!para) return;
      mudarFios('Ligando…', () => apiMural.fios.adicionar({ objetivo_id: id, ...(escolha.value[0] === 'p' ? { pessoa_id: para } : { outro_id: para }) }), 'Fio preso.');
    } },
      h('option', { value: '' }, 'Ligar a…'),
      h('optgroup', { label: 'Objetivos' }, filhos(null).map(x => opcao(`o${idDe(x)}`, x.titulo))),
      h('optgroup', { label: 'Pessoas' }, d.pessoas.filter(p => !GRUPOS_OCULTOS.has(p.grupo))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(p => opcao(`p${Number(p.id)}`, p.nome))));
    return h('div', { class: 'cartao-fios' }, h('span', { class: 'cartao-rotulo' }, 'Fio vermelho'),
      itens.length > 0 && h('ul', null, itens), escolha);
  };

  // Onde cada papel e cada foto foram pregados. Grava em silêncio, um pedido por vez.
  let fila = Promise.resolve();
  const guardarLugar = acao => {
    botaoArrumar.hidden = false;
    fila = fila.then(acao).catch(erro => { status.textContent = 'Não deu para guardar o lugar: ' + erro.message; });
  };
  const botaoArrumar = h('button', { type: 'button', class: 'discreto', hidden: true, title: 'Devolver tudo ao lugar automático',
    onclick: async () => {
      if (!(await perguntar({
        titulo: 'Devolver tudo ao lugar automático?',
        texto: 'Os papéis e as fotos do mural saem de onde foram pregados à mão e voltam para o lugar que o site escolhe.',
        sim: 'Devolver',
      }))) return;
      executar('Arrumando…', async () => {
        await fila;
        await Promise.all([
          ...d.objetivos.filter(o => o.mural_x != null).map(o => api.mudar(o.id, { mural_x: null, mural_y: null })),
          ...d.mural_fotos.filter(f => f.id != null).map(f => apiMural.fotos.remover(f.id)),
        ]);
        d.mural_fotos = await apiMural.fotos.carregar();
      }, 'Mural arrumado.', null);
    } }, 'Arrumar o mural');

  const mural = criarMural({ h, acoes: {
    abrir: id => escolher(id),
    marcar: api && ((id, feito) => marcarFeito(achar(id), feito)),
    tempo: porNoTempo,
    lugares: apiMural && (lista => {
      const papeis = lista.filter(l => l.tipo === 'papel' && achar(l.id)), fotos = lista.filter(l => l.tipo === 'foto');
      for (const { id, x, y } of papeis) Object.assign(achar(id), { mural_x: x, mural_y: y });
      const linhas = fotos.map(({ id, x, y }) => {
        let linha = d.mural_fotos.find(f => Number(f.pessoa_id) === id);
        if (!linha) d.mural_fotos.push(linha = { id: null, pessoa_id: id });
        return Object.assign(linha, { x, y });
      });
      guardarLugar(async () => {
        const novas = linhas.filter(l => l.id == null);
        await Promise.all([
          ...papeis.map(({ id, x, y }) => api.mudar(id, { mural_x: x, mural_y: y })),
          ...linhas.filter(l => l.id != null).map(l => apiMural.fotos.mudar(l.id, { x: l.x, y: l.y })),
        ]);
        if (!novas.length) return;
        await apiMural.fotos.adicionar(novas.map(({ pessoa_id, x, y }) => ({ pessoa_id, x, y })));
        for (const f of await apiMural.fotos.carregar()) {
          const linha = d.mural_fotos.find(l => Number(l.pessoa_id) === Number(f.pessoa_id));
          if (linha) linha.id = f.id; else d.mural_fotos.push(f);
        }
      });
    }),
  } });

  const dadosDoMural = () => {
    const sub = id => filhos(id).map(f => ({ id: idDe(f), titulo: f.titulo, feito: !!f.concluido, sub: sub(idDe(f)) }));
    const papeis = filhos(null).map(o => {
      const id = idDe(o), dia = diaDe(o.concluido_em), evento = o.concluido && eventoDe(o);
      return { id, titulo: o.titulo, notas: o.notas, cor: o.cor, foco: !!o.foco && !o.concluido, feito: !!o.concluido,
        quando: dia && `${dia.quando} de ${dia.ano}`, carimbar: carimbar === id,
        tempo: evento ? `#tempo/${Number(evento.id)}` : apiMural && estado.eventos ? 'pôr' : null,
        sub: sub(id), x: o.mural_x, y: o.mural_y };
    });
    const pessoas = new Map(), fios = new Map();
    for (const f of d.mural_fios) {
      const de = achar(Number(f.objetivo_id));
      if (!de) continue;
      const a = `o${idDe(raizDe(de))}`;
      let b = null;
      if (f.pessoa_id != null) {
        const p = pessoaDe(f.pessoa_id);
        if (p) { pessoas.set(Number(p.id), p); b = `p${Number(p.id)}`; }
      } else {
        const para = achar(Number(f.outro_id));
        if (para) b = `o${idDe(raizDe(para))}`;
      }
      if (b && a !== b) fios.set([a, b].sort().join(' '), [a, b]);
    }
    const fotos = [...pessoas].map(([id, p]) => {
      const lugar = d.mural_fotos.find(f => Number(f.pessoa_id) === id);
      const situacao = String(p.situacao || '');
      return { id, nome: nomeNaFoto(p), iniciais: iniciais(p.nome), url: urlPerfil(fotosDe(p)[0]), href: linkPessoa(p),
        carimbo: situacao.length <= 24 && CARIMBOS.test(situacao) ? situacao : null, x: lugar?.x ?? null, y: lugar?.y ?? null };
    });
    return { papeis, fotos, fios: [...fios.values()] };
  };

  // No mural, o cartão abre numa janela por cima da página. Clicar fora ou apertar Esc fecha,
  // menos quando há algo escrito que ainda não foi salvo.
  const janela = (secao, nova) => {
    let baixou = false;
    const tentarFechar = () => {
      if (secao.mudou?.()) { status.textContent = 'Há mudanças sem salvar. Salve ou clique em Fechar.'; return; }
      fechar();
    };
    const dlg = h('dialog', { class: `mural-janela${nova ? ' nova' : ''}`,
      oncancel: e => { e.preventDefault(); tentarFechar(); },
      onclose: () => { if (aberto != null && dlg.isConnected) fechar(); },
      onpointerdown: e => { baixou = e.target === dlg; },
      onclick: e => { if (baixou && e.target === dlg) tentarFechar(); } }, secao, status);
    secao.setAttribute('autofocus', '');
    return dlg;
  };
  window.addEventListener('hashchange', () => {
    if (caixa.isConnected && caixa.querySelector('.mural-janela')) fechar();
  });

  // Cartão do objetivo escolhido: embaixo do mapa, ou na janela do mural.
  const cartao = o => {
    const id = idDe(o);
    const sub = filhos(id);
    const caminho = h('p', { class: 'cartao-caminho' }, 'Vesper',
      ancestrais(o).map(a => [' › ', h('button', { type: 'button', class: 'cartao-link', onclick: () => escolher(idDe(a)) }, a.titulo)]));
    const listaSub = sub.length > 0 && h('div', { class: 'cartao-sub' },
      h('span', { class: 'cartao-rotulo' }, 'Sub-objetivos'),
      h('ul', null, sub.map(f => h('li', null, h('button', {
        type: 'button', class: `cartao-link${f.concluido ? ' feito' : ''}`, onclick: () => escolher(idDe(f)) }, f.titulo)))));

    if (!api) {
      return h('section', { class: 'objetivo-cartao', tabindex: '-1', 'aria-label': o.titulo },
        caminho, h('h3', null, o.titulo), o.notas && h('div', { class: 'objetivo-notas' }, paragrafos(o.notas)), listaSub,
        h('div', { class: 'objetivo-acoes' }, h('button', { type: 'button', class: 'discreto', onclick: fechar }, 'Fechar')));
    }

    const titulo = h('input', { type: 'text', value: o.titulo, maxlength: 300, 'aria-label': 'Objetivo' });
    const notas = h('textarea', { rows: 4, maxlength: 20000, placeholder: 'Anotações, ideias, próximos passos…', 'aria-label': 'Anotações' });
    notas.value = o.notas || '';
    let cor = o.cor || null;
    const amostras = h('div', { class: 'cores', role: 'radiogroup', 'aria-label': 'Cor' },
      [[null, 'Sem cor', ''], ...CORES_OBJETIVO].map(([valor, nome, sentido]) => h('button', {
        type: 'button', role: 'radio', class: `cor-amostra${valor ? ' cor-' + valor : ' sem-cor'}`,
        'aria-checked': String(cor === valor), title: sentido ? `${nome}: ${sentido}` : nome, 'aria-label': sentido ? `${nome}, ${sentido}` : nome,
        onclick: e => {
          cor = valor;
          for (const b of amostras.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
        } })));
    const salvar = () => {
      const novo = titulo.value.trim();
      if (!novo) { status.textContent = 'O objetivo precisa de um título.'; titulo.focus(); return; }
      executar('Salvando…', () => api.mudar(id, { titulo: novo, notas: notas.value.trim() || null, cor }), 'Salvo.');
    };
    const quantos = descendentes(id).length;
    const irmaos = filhos(paiDe(o));
    const posicao = irmaos.findIndex(x => x.id === o.id);
    const principal = apiMural && paiDe(o) == null;
    const secao = h('section', { class: `objetivo-cartao objetivo-editor${o.cor ? ' cor-' + o.cor : ''}`, tabindex: '-1', 'aria-label': `Editar: ${o.titulo}` },
      caminho,
      h('div', { class: 'cartao-marcas' },
        h('label', { class: 'cartao-feito' },
          h('input', { type: 'checkbox', checked: !!o.concluido, onchange: e => marcarFeito(o, e.target.checked) }), 'Feito'),
        principal && !o.concluido && h('label', { class: 'cartao-feito', title: `Fica grande no meio do mural (até ${LIMITE_ANDAMENTO})` },
          h('input', { type: 'checkbox', checked: !!o.foco, onchange: e => marcarAndamento(o, e.target.checked) }), 'Em andamento'),
        principal && o.concluido && estado.eventos && (eventoDe(o)
          ? h('a', { href: `#tempo/${Number(eventoDe(o).id)}` }, 'Na Linha do tempo')
          : h('button', { type: 'button', class: 'discreto', onclick: () => porNoTempo(id) }, 'Pôr na Linha do tempo'))),
      h('label', null, h('span', null, 'Objetivo'), titulo),
      h('label', null, h('span', null, 'Anotações'), notas),
      h('div', { class: 'cores-campo' }, h('span', null, 'Cor'), amostras),
      h('div', { class: 'objetivo-acoes' },
        h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar'),
        h('button', { type: 'button', class: 'discreto', onclick: fechar }, 'Fechar'),
        h('button', { type: 'button', class: 'discreto', 'aria-label': 'Subir', title: 'Subir', disabled: posicao <= 0, onclick: () => mover(o, -1) }, '↑'),
        h('button', { type: 'button', class: 'discreto', 'aria-label': 'Descer', title: 'Descer', disabled: posicao >= irmaos.length - 1, onclick: () => mover(o, 1) }, '↓'),
        h('button', { type: 'button', class: 'discreto', title: 'Levar este objetivo (com o que está dentro dele) para outro galho',
          onclick: () => comecarMover(id) }, 'Mudar de galho'),
        h('button', { type: 'button', class: 'discreto perigo', onclick: async () => {
          const ok = await perguntar({
            titulo: `Apagar "${o.titulo}"?`,
            texto: !quantos ? '' : quantos === 1 ? 'O sub-objetivo dentro dele também some.' : `Os ${quantos} sub-objetivos dentro dele também somem.`,
            sim: 'Apagar', perigo: true, irreversivel: true,
          });
          if (ok) executar('Apagando…', () => api.remover(o.id), 'Apagado.', null);
        } }, 'Apagar')),
      listaSub,
      campoNovo(id, 'Novo sub-objetivo'),
      principal && campoFios(o));
    secao.mudou = () => titulo.value.trim() !== o.titulo || notas.value.trim() !== (o.notas || '').trim() || cor !== (o.cor || null);
    return secao;
  };

  // Os fios são desenhados depois que o mapa está na tela, medindo onde cada objetivo ficou.
  const desenharFios = (mapa, svg, fios) => {
    const base = mapa.getBoundingClientRect();
    if (!base.width) return;
    svg.setAttribute('width', mapa.offsetWidth);
    svg.setAttribute('height', mapa.offsetHeight);
    svg.replaceChildren(...fios.map(f => {
      const a = f.de.getBoundingClientRect(), b = f.para.getBoundingClientRect();
      const classe = `fio nivel-${Math.min(f.nivel, 3)}${f.cor ? ' cor-' + f.cor : ''}${f.feito ? ' feito' : ''}${f.novo ? ' novo' : ''}`;
      if (f.lado === 'baixo') {
        // Tela estreita: o fio desce do pai e faz uma curva até o filho.
        const x1 = a.left + (f.nivel === 1 ? 28 : 14) - base.left, y1 = a.bottom - base.top;
        const x2 = b.left - base.left, y2 = b.top + b.height / 2 - base.top;
        const r = Math.min(10, Math.max(0, x2 - x1), Math.max(0, y2 - y1));
        return s('path', { class: classe, d: `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x1.toFixed(1)} ${(y2 - r).toFixed(1)} Q${x1.toFixed(1)} ${y2.toFixed(1)} ${(x1 + r).toFixed(1)} ${y2.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}` });
      }
      const direita = f.lado === 'direito';
      const x1 = (direita ? a.right : a.left) - base.left, y1 = a.top + a.height / 2 - base.top;
      const x2 = (direita ? b.left : b.right) - base.left, y2 = b.top + b.height / 2 - base.top;
      const m = (x2 - x1) / 2;
      return s('path', { class: classe,
        d: `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1 + m).toFixed(1)} ${y1.toFixed(1)} ${(x2 - m).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}` });
    }));
  };

  const montarMapa = () => {
    const raizes = filhos(null);
    const fios = [];
    const total = d.objetivos.length;
    const feitos = d.objetivos.filter(o => o.concluido).length;
    const escolhendo = api && movendo != null;
    const fora = naoRecebe();
    // Ao mudar de galho, o Vesper vira botão: clicar nele faz o objetivo virar principal.
    const centro = h(escolhendo ? 'button' : 'div', {
      class: `mapa-centro${escolhendo ? ' alvo' : ''}`, type: escolhendo ? 'button' : null,
      'aria-label': escolhendo ? 'Levar para o Vesper, como objetivo principal' : null,
      onclick: escolhendo ? () => moverPara(null) : null },
      h('strong', null, 'Vesper'), h('span', null, `${feitos} de ${total} feitos`),
      api && !escolhendo && botaoMais(0, 'Criar um objetivo novo', ' centro-mais'));
    // Campo novo pendurado no mapa, com fio tracejado até o pai.
    const fantasma = (lado, cor, nivel, de, paiId) => {
      const entrada = campoNoMapa(paiId);
      fios.push({ de, para: entrada, lado, cor, nivel, novo: true });
      return h('div', { class: 'galho galho-novo' }, h('div', { class: 'no-ancora' }, entrada));
    };

    const galho = (o, lado, corPai, nivel, de) => {
      const id = idDe(o);
      const sub = filhos(id);
      const cor = o.cor || corPai;
      const criando = api && novoEm === id;
      const mostrando = abertos.has(id) && (sub.length > 0 || criando);
      const feitosSub = descendentes(id).filter(x => x.concluido).length;
      const no = h('button', {
        type: 'button', 'aria-pressed': String(aberto === id),
        class: `no-objetivo${nivel === 1 ? ' raiz' : ''}${o.concluido ? ' feito' : ''}${aberto === id ? ' escolhido' : ''}` +
          `${o.cor ? ' cor-propria' : ''}${sub.length ? ' tem-filhos' : ''}` +
          `${escolhendo ? (id === movendo ? ' movendo' : fora.has(id) ? ' fora' : ' alvo') : ''}`,
        disabled: escolhendo && fora.has(id),
        'aria-label': escolhendo && !fora.has(id) ? `Levar para dentro de ${o.titulo}` : null,
        onclick: () => (escolhendo ? moverPara(id) : aberto === id ? fechar() : escolher(id)) },
        o.concluido && h('span', { class: 'no-check', 'aria-hidden': 'true' }, '✓ '),
        o.titulo,
        o.notas && h('span', { class: 'objetivo-tem-notas', title: 'Tem anotações' }, ' ✎'));
      const botao = sub.length > 0 && h('button', {
        type: 'button', class: 'no-abrir', 'aria-expanded': String(mostrando),
        title: mostrando ? 'Esconder sub-objetivos' : `Mostrar ${sub.length} sub-objetivo(s), ${feitosSub} feito(s)`,
        'aria-label': mostrando ? `Esconder os sub-objetivos de ${o.titulo}` : `Mostrar os ${sub.length} sub-objetivos de ${o.titulo}`,
        onclick: () => { if (mostrando) { abertos.delete(id); if (criando) novoEm = undefined; } else abertos.add(id); desenhar(); } }, mostrando ? '−' : String(sub.length));
      const deFilhos = lado === 'baixo' ? no : botao || no;
      fios.push({ de, para: no, lado, cor, nivel, feito: o.concluido });
      return h('div', { class: `galho${cor ? ' cor-' + cor : ''}` },
        h('div', { class: 'no-ancora' }, no, botao, api && !escolhendo && botaoMais(id, `Criar sub-objetivo em ${o.titulo}`)),
        mostrando && h('div', { class: 'galho-filhos' }, sub.map(f => galho(f, lado, cor, nivel + 1, deFilhos)),
          criando && fantasma(lado, cor, nivel + 1, deFilhos, id)));
    };

    // Divide os objetivos entre os dois lados para o mapa ficar equilibrado, sem mudar a ordem.
    const vertical = estreito.matches;
    let corte = raizes.length;
    if (!vertical && raizes.length > 1) {
      const pesos = raizes.map(o => folhas(idDe(o)));
      const metade = pesos.reduce((a, b) => a + b, 0) / 2;
      let soma = 0, melhor = Infinity;
      for (let k = 1; k <= raizes.length; k++) {
        soma += pesos[k - 1];
        if (Math.abs(soma - metade) < melhor) { melhor = Math.abs(soma - metade); corte = k; }
      }
    }
    const esquerda = raizes.slice(corte);
    const svg = s('svg', { class: 'mapa-fios', 'aria-hidden': 'true' });
    const mapa = h('div', { class: `mapa${vertical ? ' vertical' : esquerda.length ? '' : ' so-direita'}` },
      svg,
      // Um objetivo novo entra no fim da lista, que é o fim do lado esquerdo quando ele existe.
      esquerda.length > 0 && h('div', { class: 'mapa-lado esquerdo' }, esquerda.map(o => galho(o, 'esquerdo', null, 1, centro)),
        api && novoEm === 0 && fantasma('esquerdo', null, 1, centro, null)),
      centro,
      h('div', { class: 'mapa-lado direito' }, raizes.slice(0, corte).map(o => galho(o, vertical ? 'baixo' : 'direito', null, 1, centro)),
        api && novoEm === 0 && !esquerda.length && fantasma(vertical ? 'baixo' : 'direito', null, 1, centro, null)));

    observador?.disconnect();
    observador = new ResizeObserver(() => desenharFios(mapa, svg, fios));
    observador.observe(mapa);
    return mapa;
  };

  const desenhar = (mensagem = '') => {
    if (!comecou) {
      comecou = true;
      for (const o of filhos(null)) if (filhos(idDe(o)).length) abertos.add(idDe(o));
    }
    const antiga = caixa.querySelector('.mapa-rolagem');
    if (antiga) rolagemX = antiga.scrollLeft;
    status.textContent = mensagem;
    const legenda = CORES_OBJETIVO.filter(([, , sentido]) => sentido);
    const escolhido = aberto != null ? achar(aberto) : null;
    if (novoEm && !achar(novoEm)) novoEm = undefined;
    if (movendo != null && !achar(movendo)) movendo = null;
    // Mudar de galho só faz sentido no mapa: enquanto escolhe, os galhos aparecem.
    const noMural = vista === 'mural' && movendo == null;
    if (noMural) { novoEm = undefined; observador?.disconnect(); }
    const rolagem = noMural ? null : h('div', { class: 'mapa-rolagem' }, montarMapa());
    const janelaAntiga = caixa.querySelector('.mural-janela');
    const rolagemJanela = janelaAntiga?.scrollTop || 0;
    const secaoAberta = escolhido && movendo == null ? cartao(escolhido) : null;
    const janelaNova = noMural && secaoAberta ? janela(secaoAberta, !janelaAntiga) : null;
    botaoArrumar.disabled = false;
    botaoArrumar.hidden = !apiMural || !(d.mural_fotos.length || d.objetivos.some(o => o.mural_x != null));
    caixa.replaceChildren(...[
      h('div', { class: 'objetivos-barra' },
        h('ul', { class: 'cores-legenda', 'aria-label': 'O que as cores querem dizer' }, legenda.map(([valor, nome, sentido]) =>
          h('li', null, h('span', { class: `cor-ponto cor-${valor}`, 'aria-hidden': 'true' }), `${nome}: ${sentido}`))),
        noMural && botaoArrumar,
        h('div', { class: 'objetivos-vistas', role: 'group', 'aria-label': 'Jeito de ver os objetivos' },
          [['mural', 'Mural'], ['galhos', 'Galhos']].map(([chave, nome]) => h('button', { type: 'button', 'aria-pressed': String(vista === chave),
            onclick: () => {
              if (vista === chave && movendo == null) return;
              vista = chave; aberto = null; movendo = null;
              localStorage.setItem(CHAVE_VISTA, chave);
              desenhar();
            } }, nome)))),
      movendo != null && achar(movendo) && h('div', { class: 'mover-aviso', role: 'status' },
        h('span', null, 'Mudando ', h('strong', null, `"${achar(movendo).titulo}"`),
          ' de galho. Clique no objetivo que vai recebê-lo, ou no Vesper para virar objetivo principal.'),
        h('button', { type: 'button', class: 'discreto', onclick: cancelarMover }, 'Cancelar')),
      noMural ? mural.el : rolagem,
      janelaNova || secaoAberta,
      api && (noMural || !escolhido) && movendo == null && campoNovo(null, 'Novo objetivo'),
      // Com a janela aberta, o aviso ("Salvo.") fica dentro dela.
      janelaNova ? null : api ? status : h('p', { class: 'contador' }, 'Para escrever aqui, entre no site com o seu usuário.'),
    ].filter(Boolean));
    if (rolagem) rolagem.scrollLeft = rolagemX;
    if (noMural) {
      mural.desenhar(dadosDoMural());
      // O papel que acabou de ganhar o selo vem para o meio do quadro.
      if (carimbar != null) {
        mural.mostrar(carimbar);
        carimbar = null;
      }
    }
    if (janelaNova) { janelaNova.showModal(); janelaNova.scrollTop = rolagemJanela; }
    const campo = caixa.querySelector('.no-novo');
    if (campo) { campo.focus({ preventScroll: true }); campo.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  estreito.addEventListener('change', () => desenhar());
  estado.aoMudarFotos.push(() => desenhar());
  desenhar();

  return painel('objetivos', 'Objetivos', 'O que Vesper quer alcançar. Clique num objetivo para abrir.', caixa);
}

// ---------- Investigação ----------
// O quadro de pistas (mural.js): cada pista (tabela investigacao) é um papel pregado, com o fio
// vermelho (investigacao_fios) até as pessoas, os lugares e as outras pistas que ela envolve.
// Uma pista é uma dúvida da história ou uma ligação deduzida ("suspeita"). Fica resolvida quando a
// situação diz "confirmada", ou quando a pendência ligada a ela foi respondida; "descartada" risca o papel.
// A cor do pin é o assunto da pista (tabela investigacao_assuntos), e cada assunto tem a sua área no quadro; cinza é
// pessoa ou lugar. A pista resolvida leva um carimbo, com o fio aceso, e na visita seguinte sai do quadro para a lista
// "Casos resolvidos" (a foto ou o lugar que só ela ligava sai junto). A pista aberta com fio até uma resolvida mostra a
// resposta dela, em "Já se sabe".
// As pistas e os fios são cadastrados pelo Claude; no site o dono abre as pistas, marca as resolvidas, troca o assunto
// e arruma o quadro.
const PISTAS_VISTAS = 'graywood-pistas-resolvidas';   // as que já levaram o carimbo na frente da pessoa
function painelInvestigacao(d) {
  const api = estado.investigacao;
  const caixa = h('div', { class: 'investigacao' });
  const status = h('p', { class: 'contador objetivos-status', role: 'status' });

  const idDe = x => Number(x.id);
  const achar = id => d.investigacao.find(p => idDe(p) === id);
  const pessoaDe = id => d.pessoas.find(p => Number(p.id) === Number(id) && !GRUPOS_OCULTOS.has(p.grupo));
  const lugarDe = id => d.lugares.find(l => Number(l.id) === Number(id));
  const pendenciaDe = p => (p.pendencia_id == null ? null : d.pendencias.find(x => Number(x.id) === Number(p.pendencia_id)));
  const resolvida = p => p.situacao === 'confirmada' || (p.situacao === 'aberta' && !!pendenciaDe(p)?.resolvida);
  // O que vai escrito no fim do papel (e no selo da janela). Sem nada, a pista está em aberto.
  const fimDe = p => (p.situacao === 'descartada' ? 'descartada' : resolvida(p) ? (p.tipo === 'ligacao' ? 'confirmada' : 'respondida') : null);
  const emOrdem = () => [...d.investigacao].sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  const assuntos = [...d.investigacao_assuntos].sort((a, b) => a.ordem - b.ordem);
  const assuntoDe = p => assuntos.find(a => a.cor === p.cor);
  // O que está à mostra: o quadro (as abertas) ou a lista dos casos resolvidos, e um assunto (a cor).
  let corVista = null, vendo = 'quadro';
  const naVisita = new Set();   // resolvidas ou descartadas agora há pouco: só saem do quadro na próxima visita
  const noQuadro = p => !fimDe(p) || naVisita.has(idDe(p));
  let vistas = null;
  try { const guardadas = JSON.parse(localStorage.getItem(PISTAS_VISTAS)); if (Array.isArray(guardadas)) vistas = new Set(guardadas); } catch { /* sem memória */ }
  const marcarVistas = () => {
    vistas = new Set(d.investigacao.filter(resolvida).map(idDe));
    try { localStorage.setItem(PISTAS_VISTAS, JSON.stringify([...vistas])); } catch { /* sem espaço: tudo bem */ }
  };

  // Primeira vez neste aparelho: as que já estavam resolvidas vão direto para a lista, sem carimbar todas.
  if (!vistas) marcarVistas();
  // O que se sabe de uma pista resolvida, e as resolvidas que têm fio com esta.
  const respostaDe = p => { const pend = pendenciaDe(p); return (pend?.resolvida && pend.resposta) || p.notas; };
  const sabidas = p => [...new Set(d.investigacao_fios.filter(f => f.outra_id != null && (Number(f.pista_id) === idDe(p) || Number(f.outra_id) === idDe(p)))
    .map(f => achar(Number(f.pista_id) === idDe(p) ? Number(f.outra_id) : Number(f.pista_id))))].filter(x => x && fimDe(x));

  const dadosDoQuadro = () => {
    const novas = new Set(d.investigacao.filter(p => resolvida(p) && !vistas.has(idDe(p))).map(idDe));
    for (const id of novas) naVisita.add(id);
    const papeis = emOrdem().filter(noQuadro).map(p => {
      const fim = fimDe(p);
      return { id: idDe(p), titulo: p.titulo, notas: p.notas, cor: p.cor, foco: false, feito: resolvida(p), descartada: p.situacao === 'descartada',
        marca: !fim && p.tipo === 'ligacao' ? 'suspeita' : null, sabe: !fim && sabidas(p).length > 0, carimbo: fim, carimbar: novas.has(idDe(p)), novo: novas.has(idDe(p)),
        sub: [], x: p.x, y: p.y };
    });
    const pessoas = new Map(), lugares = new Map(), fios = new Map();
    for (const f of d.investigacao_fios) {
      const de = achar(Number(f.pista_id));
      if (!de || !noQuadro(de)) continue;
      const a = `o${idDe(de)}`;
      let b = null;
      if (f.pessoa_id != null) {
        const p = pessoaDe(f.pessoa_id);
        if (p) { pessoas.set(Number(p.id), p); b = `p${Number(p.id)}`; }
      } else if (f.lugar_id != null) {
        const l = lugarDe(f.lugar_id);
        if (l) { lugares.set(Number(l.id), l); b = `l${Number(l.id)}`; }
      } else {
        const outra = achar(Number(f.outra_id));
        if (outra && noQuadro(outra)) b = `o${idDe(outra)}`;
      }
      // O fio acende quando a pista está resolvida; entre duas pistas, quando as duas estão.
      const pontas = [de, f.outra_id != null ? achar(Number(f.outra_id)) : null].filter(Boolean);
      const aceso = pontas.every(resolvida);
      if (b && a !== b) fios.set([a, b].sort().join(' '), [a, b, { aceso, novo: aceso && pontas.some(p => novas.has(idDe(p))) }]);
    }
    const pregado = (campo, id) => d.investigacao_fotos.find(f => Number(f[campo]) === id);
    const fotos = [...pessoas].map(([id, p]) => {
      const lugar = pregado('pessoa_id', id);
      const situacao = String(p.situacao || '');
      return { id, nome: nomeNaFoto(p), iniciais: iniciais(p.nome), url: urlPerfil(fotosDe(p)[0]), href: linkPessoa(p),
        carimbo: situacao.length <= 24 && CARIMBOS.test(situacao) ? situacao : null, x: lugar?.x ?? null, y: lugar?.y ?? null };
    });
    const cartoes = [...lugares].map(([id, l]) => {
      const lugar = pregado('lugar_id', id);
      return { id, nome: l.nome, tipo: l.tipo, href: `#lugares/${id}`, x: lugar?.x ?? null, y: lugar?.y ?? null };
    });
    const usados = assuntos.filter(a => papeis.some(p => p.cor === a.cor));
    return { papeis, fotos, lugares: cartoes, fios: [...fios.values()], zonas: usados.map(a => ({ cor: a.cor, titulo: a.nome, nota: a.nota })) };
  };

  // A pista aberta numa janela por cima do quadro: o que se sabe, a pergunta e o que o fio liga.
  let janela = null;
  const fechar = () => {
    const dlg = janela;
    janela = null;
    if (dlg?.open) dlg.close();
    dlg?.remove();
  };
  const ligacoes = p => d.investigacao_fios.filter(f => Number(f.pista_id) === idDe(p) || Number(f.outra_id) === idDe(p)).map(f => {
    if (f.outra_id != null) {
      const outra = achar(Number(f.pista_id) === idDe(p) ? Number(f.outra_id) : Number(f.pista_id));
      // Na pista aberta, a resolvida já aparece em "Já se sabe".
      return outra && (fimDe(p) || !fimDe(outra)) && h('li', null, h('button', { type: 'button', class: 'pista-ligada', onclick: () => abrir(idDe(outra)) }, outra.titulo));
    }
    if (f.pessoa_id != null) {
      const x = pessoaDe(f.pessoa_id);
      return x && h('li', null, h('a', { href: linkPessoa(x) }, x.nome));
    }
    const l = lugarDe(f.lugar_id);
    return l && h('li', null, h('a', { href: `#lugares/${Number(l.id)}` }, l.nome));
  }).filter(Boolean);
  // Muda a pista no banco e no quadro. Ao resolver, o quadro vai até ela, o carimbo bate e o fio acende.
  const mudarPista = async (p, campos, resolveu = false) => {
    try {
      await api.pistas.mudar(p.id, campos);
      Object.assign(p, campos);
      fechar();
      if (campos.situacao === 'descartada') naVisita.add(idDe(p));
      const volta = campos.situacao === 'aberta';   // reabriu: o papel volta para o quadro
      if (resolveu || volta) { corVista = null; vendo = 'quadro'; }
      desenhar();
      if (volta) quadro.mostrar(idDe(p));
      if (resolveu) { quadro.mostrar(idDe(p)); marcarVistas(); }
      else if (!resolvida(p)) marcarVistas();
    } catch (erro) { status.textContent = 'Não salvou: ' + erro.message; fechar(); }
  };
  const imagemPin = cor => h('img', { class: 'pin-legenda', src: `fundo/mural/pin-${cor}.webp?v=109`, alt: '', draggable: 'false' });
  const acoesDaPista = (p, pend) => {
    if (!api) return null;
    const seletor = h('select', { 'aria-label': 'Assunto da pista', onchange: e => mudarPista(p, { cor: e.target.value, x: null, y: null }) },
      assuntos.map(a => h('option', { value: a.cor, selected: a.cor === p.cor }, a.nome)));
    const b = (rotulo, situacao, resolveu) => h('button', { type: 'button', class: resolveu ? null : 'discreto', onclick: () => mudarPista(p, { situacao }, resolveu) }, rotulo);
    return h('div', { class: 'pista-acoes' },
      p.situacao === 'aberta' && !resolvida(p) && [b(p.tipo === 'ligacao' ? 'Confirmar' : 'Marcar como respondida', 'confirmada', true), b('Descartar', 'descartada')],
      // A resolvida pela resposta da pergunta só reabre se a pergunta reabrir.
      p.situacao !== 'aberta' && !pend?.resolvida && b('Reabrir', 'aberta'),
      assuntos.length > 0 && h('label', null, 'Assunto ', seletor));
  };
  const cartao = p => {
    const pend = pendenciaDe(p), fim = fimDe(p), itens = ligacoes(p), jaSabe = fim ? [] : sabidas(p);
    return h('section', { class: 'pista-cartao', tabindex: '-1' },
      h('div', { class: 'pista-topo' },
        assuntoDe(p) && h('span', { class: 'pista-assunto' }, imagemPin(p.cor), assuntoDe(p).nome),
        h('span', { class: `pista-selo${fim ? ` ${fim}` : ''}` }, fim || (p.tipo === 'ligacao' ? 'suspeita' : 'em aberto')),
        h('button', { type: 'button', class: 'discreto', onclick: fechar }, 'Fechar')),
      h('h3', null, p.titulo),
      p.notas && h('p', { class: 'pista-notas' }, p.notas),
      pend && (pend.pergunta !== p.titulo || (pend.resolvida && pend.resposta)) && h('div', { class: 'pista-pendencia' },
        h('span', { class: 'cartao-rotulo' }, 'A pergunta'),
        h('p', null, pend.pergunta),
        pend.resolvida && pend.resposta && h('p', { class: 'pista-resposta' }, h('b', null, 'Resposta: '), pend.resposta)),
      jaSabe.length > 0 && h('div', { class: 'pista-pendencia pista-sabe' },
        h('span', { class: 'cartao-rotulo' }, 'Já se sabe'),
        jaSabe.map(x => h('div', { class: 'pista-sabida' },
          h('button', { type: 'button', class: 'pista-ligada', onclick: () => abrir(idDe(x)) }, x.titulo),
          h('p', null, fimDe(x) === 'descartada' && h('b', null, 'Descartada. '), respostaDe(x))))),
      itens.length > 0 && h('div', { class: 'cartao-fios' }, h('span', { class: 'cartao-rotulo' }, 'O fio liga a'), h('ul', null, itens)),
      acoesDaPista(p, pend),
      fontes(p.fontes));
  };
  const abrir = id => {
    const p = achar(id);
    if (!p) return;
    const nova = !janela;
    fechar();
    const secao = cartao(p);
    let baixou = false;
    const dlg = h('dialog', { class: `mural-janela${nova ? ' nova' : ''}`,
      oncancel: e => { e.preventDefault(); fechar(); },
      onpointerdown: e => { baixou = e.target === dlg; },
      onclick: e => { if (baixou && e.target === dlg) fechar(); } }, secao);
    janela = dlg;
    caixa.append(dlg);
    dlg.showModal();
    secao.focus({ preventScroll: true });
  };
  // Um link da janela (uma ficha, um lugar) leva para outra aba: a janela fecha junto.
  window.addEventListener('hashchange', () => { if (janela) fechar(); });

  // Onde cada papel, foto e lugar foi pregado. Grava em silêncio, um pedido por vez.
  let fila = Promise.resolve();
  const guardarLugar = acao => {
    botaoArrumar.hidden = false;
    fila = fila.then(acao).catch(erro => { status.textContent = 'Não deu para guardar o lugar: ' + erro.message; });
  };
  const mesmaPeca = (a, b) => (a.pessoa_id != null && Number(a.pessoa_id) === Number(b.pessoa_id))
    || (a.lugar_id != null && Number(a.lugar_id) === Number(b.lugar_id));
  const botaoArrumar = h('button', { type: 'button', class: 'discreto', hidden: true, title: 'Devolver tudo ao lugar automático',
    onclick: async () => {
      if (!(await perguntar({
        titulo: 'Devolver tudo ao lugar automático?',
        texto: 'Os papéis, as fotos e os lugares do quadro saem de onde foram pregados à mão e voltam para o lugar que o site escolhe.',
        sim: 'Devolver',
      }))) return;
      status.textContent = 'Arrumando…';
      try {
        await fila;
        await Promise.all([
          ...d.investigacao.filter(p => p.x != null).map(p => api.pistas.mudar(p.id, { x: null, y: null })),
          ...d.investigacao_fotos.filter(f => f.id != null).map(f => api.fotos.remover(f.id)),
        ]);
        for (const p of d.investigacao) Object.assign(p, { x: null, y: null });
        d.investigacao_fotos = await api.fotos.carregar();
        desenhar('Quadro arrumado.');
      } catch (erro) {
        desenhar('Não deu certo: ' + erro.message);
      }
    } }, 'Arrumar o quadro');

  // Um quadro com muitas peças: menos tentativas de arrumação, para abrir rápido, e o fio por trás dos papéis.
  const quadro = criarMural({ h, tentativas: 24, fiosAtras: true, acoes: {
    abrir,
    estreou: marcarVistas,
    lugares: api && (lista => {
      const papeis = lista.filter(l => l.tipo === 'papel' && achar(l.id));
      for (const { id, x, y } of papeis) Object.assign(achar(id), { x, y });
      const linhas = lista.filter(l => l.tipo !== 'papel').map(({ tipo, id, x, y }) => {
        const chave = tipo === 'foto' ? { pessoa_id: id, lugar_id: null } : { pessoa_id: null, lugar_id: id };
        let linha = d.investigacao_fotos.find(f => mesmaPeca(f, chave));
        if (!linha) d.investigacao_fotos.push(linha = { id: null, ...chave });
        return Object.assign(linha, { x, y });
      });
      guardarLugar(async () => {
        const novas = linhas.filter(l => l.id == null);
        await Promise.all([
          ...papeis.map(({ id, x, y }) => api.pistas.mudar(id, { x, y })),
          ...linhas.filter(l => l.id != null).map(l => api.fotos.mudar(l.id, { x: l.x, y: l.y })),
        ]);
        if (!novas.length) return;
        await api.fotos.adicionar(novas.map(({ pessoa_id, lugar_id, x, y }) => ({ pessoa_id, lugar_id, x, y })));
        for (const f of await api.fotos.carregar()) {
          const linha = d.investigacao_fotos.find(l => mesmaPeca(l, f));
          if (linha) linha.id = f.id; else d.investigacao_fotos.push(f);
        }
      });
    }),
  } });

  // A lista dos casos resolvidos, por assunto: a pergunta, o fim dela e a resposta.
  const casosResolvidos = () => h('div', { class: 'casos' }, assuntos.map(a => {
    const casos = emOrdem().filter(p => p.cor === a.cor && fimDe(p));
    return casos.length > 0 && h('section', { class: `casos-assunto cor-${a.cor}`, 'data-casos': a.cor },
      h('h3', null, imagemPin(a.cor), a.nome),
      h('ul', null, casos.map(p => h('li', null, h('button', { type: 'button', class: 'caso', onclick: () => abrir(idDe(p)) },
        h('span', { class: 'caso-topo' }, h('strong', null, p.titulo), h('span', { class: `pista-selo ${fimDe(p)}` }, fimDe(p))),
        respostaDe(p) && h('span', { class: 'caso-resposta' }, respostaDe(p)))))));
  }), h('p', { class: 'intro casos-vazio', hidden: true }, 'Nenhum caso resolvido neste assunto ainda.'));

  const desenhar = (mensagem = '') => {
    status.textContent = mensagem;
    const podeArrumar = !!api && !!(d.investigacao_fotos.length || d.investigacao.some(p => p.x != null));
    const abertas = lista => lista.filter(p => !fimDe(p)).length;
    const filtrar = () => {
      for (const b of caixa.querySelectorAll('[data-assunto]')) b.setAttribute('aria-pressed', String(b.dataset.assunto === corVista));
      for (const b of caixa.querySelectorAll('[data-estado]')) b.setAttribute('aria-pressed', String(b.dataset.estado === vendo));
      const lista = vendo === 'casos';
      quadro.el.style.display = lista ? 'none' : '';
      casos.hidden = !lista;
      explica.textContent = lista ? 'Clique num caso para abrir, ver de onde veio ou reabrir.' : '"Suspeita": ligação ainda sem confirmação. O que se resolve vai para os casos resolvidos.';
      botaoArrumar.hidden = lista || !podeArrumar;
      let algum = false;
      for (const s of casos.querySelectorAll('[data-casos]')) { s.hidden = !!corVista && s.dataset.casos !== corVista; algum ||= !s.hidden; }
      casos.querySelector('.casos-vazio').hidden = algum;
      if (!lista) quadro.destacar({ cor: corVista });
    };
    const casos = casosResolvidos(), explica = h('p', { class: 'contador' });
    // A legenda das cores: cada pin, o assunto dele e quantas pistas faltam. Clicar leva até a área dele.
    const legenda = assuntos.map(a => {
      const minhas = d.investigacao.filter(p => p.cor === a.cor), faltam = abertas(minhas);
      return minhas.length > 0 && h('li', null, h('button', { type: 'button', class: `pin-assunto cor-${a.cor}`, 'data-assunto': a.cor, 'aria-pressed': 'false',
        onclick: () => { corVista = corVista === a.cor ? null : a.cor; filtrar(); } },
      imagemPin(a.cor), h('span', null, h('strong', null, a.nome),
        h('small', null, [faltam && `${faltam} em aberto`, faltam < minhas.length && `${minhas.length - faltam} ${minhas.length - faltam === 1 ? 'resolvida' : 'resolvidas'}`].filter(Boolean).join(' · ')))));
    });
    const total = d.investigacao.length, faltam = abertas(d.investigacao);
    const estados = [['quadro', `Em aberto (${faltam})`], ['casos', `Casos resolvidos (${total - faltam})`]];
    caixa.replaceChildren(...[
      assuntos.length > 0 && h('ul', { class: 'pins-legenda', 'aria-label': 'O que cada cor de pin quer dizer' }, legenda,
        h('li', { class: 'pin-assunto' }, imagemPin('cinza'), h('span', null, h('strong', null, 'Pessoa ou lugar'), h('small', null, 'a foto ou a etiqueta')))),
      h('div', { class: 'objetivos-barra' },
        h('div', { class: 'objetivos-vistas pistas-estados', role: 'group', 'aria-label': 'Quais pistas ver' },
          estados.map(([id, rotulo]) => h('button', { type: 'button', 'data-estado': id, 'aria-pressed': String(id === vendo), onclick: () => { vendo = id; filtrar(); } }, rotulo))),
        explica,
        botaoArrumar),
      total ? quadro.el : h('p', { class: 'intro' }, 'Nenhuma pista no quadro ainda.'),
      casos,
      api ? status : null,
    ].filter(Boolean));
    if (total) quadro.desenhar(dadosDoQuadro());
    filtrar();
  };
  estado.aoMudarFotos.push(() => desenhar());
  desenhar();

  return painel('investigacao', 'Investigação',
    'As dúvidas da história e as ligações que ainda pedem confirmação, separadas por assunto. Clique num papel para abrir, ou numa cor para ir até o assunto. O que já teve resposta fica nos casos resolvidos.', caixa);
}

// ---------- Ficha de jogo ----------
// Cópia da parte mecânica da ficha do site La Magie (tabelas ficha_*). Só leitura.

const sinal = n => (Number(n) >= 0 ? `+${Number(n)}` : String(Number(n)));
const pesoKg = n => `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} kg`;

function painelMecanica(d) {
  const dado = (secao, campo) => d.ficha_dados.find(x => x.secao === secao && x.campo === campo)?.valor;
  if (!d.ficha_dados.length) {
    return painel('mecanica', 'Ficha de jogo', 'A ficha ainda não foi copiada para o banco.');
  }

  const resumo = ['Classe', 'Raça', 'Antecedente', 'Origem'].map(c => dado('Personagem', c)).filter(Boolean);
  const numeros = [
    ['PV', `${dado('Combate', 'PV atual')} / ${dado('Combate', 'PV máximo')}`],
    ['PM', dado('Recursos', 'Pontos de Mana')],
    ['CA', dado('Combate', 'CA')],
    ['Iniciativa', dado('Combate', 'Iniciativa')],
    ['Percepção passiva', dado('Combate', 'Percepção passiva')],
    ['Movimento', dado('Combate', 'Movimento')],
    ['Proficiência', dado('Personagem', 'Proficiência')],
  ].filter(([, v]) => v);

  const atributos = h('div', { class: 'mec-atributos' }, d.ficha_atributos.map(a =>
    h('div', { class: 'mec-atributo', title: a.nome },
      h('span', { class: 'mec-sigla' }, a.sigla),
      h('strong', null, String(a.total)),
      h('span', { class: 'mec-mod' }, sinal(a.modificador)),
      a.base != null && a.base !== a.total && h('span', { class: 'mec-base' }, `base ${a.base}`))));

  const pericias = h('ul', { class: 'mec-pericias' }, d.ficha_pericias.map(p =>
    h('li', { class: p.treinada ? 'treinada' : null },
      h('span', { class: 'mec-marca', 'aria-label': p.treinada ? 'treinada' : null }, p.treinada ? '◆' : '◇'),
      h('span', { class: 'mec-nome' }, p.nome),
      h('span', { class: 'mec-attr' }, p.atributo),
      h('span', { class: 'mec-bonus' }, sinal(p.bonus)))));

  const grupoHabilidades = (grupo, cartoes) => [h('h3', { class: 'grupo' }, grupo), h('div', { class: 'mec-habilidades' }, cartoes)];
  const cartaoHabilidade = (nome, acao, corpo) => h('details', { class: 'cartao' },
    h('summary', null, h('strong', null, nome), acao && h('span', { class: 'mec-acao' }, acao)), corpo);
  // Os poderes vêm da tabela poderes (a mesma da parte Poderes da ficha do Vesper), no lugar dos
  // "OB1" e "OB2" da ficha original. A etiqueta de ação sai da linha "| Ativação | ... |" do texto.
  // Poder sem Obsidiana vai para "Raça": é onde o usuário põe o que não cabe em nenhuma outra categoria.
  const cartaoPoder = x => cartaoHabilidade(x.nome, /^\|\s*Ativação\s*\|\s*([^|]+?)\s*\|/m.exec(x.texto || '')?.[1],
    h('div', { class: 'mec-poder' }, x.subtitulo && h('p', { class: 'poder-sub' }, x.subtitulo), textoMarcado(x.texto)));
  const poderesVesper = d.poderes.filter(x => Number(x.pessoa_id) === protagonista()?.id)
    .sort((a, b) => (a.obsidiana ?? 99) - (b.obsidiana ?? 99) || a.ordem - b.ordem);
  const daRaca = poderesVesper.filter(x => x.obsidiana == null);
  const porGrupo = agrupar(d.ficha_habilidades, 'grupo');
  if (daRaca.length && !porGrupo.has('Raça')) porGrupo.set('Raça', []);
  const grupos = [...porGrupo].map(([grupo, lista]) => [grupo, grupoHabilidades(grupo, [
    ...lista.map(x => cartaoHabilidade(x.nome, x.tipo_acao,
      x.descricao ? h('div', { class: 'mec-texto' }, x.descricao) : h('p', { class: 'papel' }, 'Sem descrição na ficha.'))),
    ...(grupo === 'Raça' ? daRaca.map(cartaoPoder) : []),
  ])]);
  const obsidianas = [...agrupar(poderesVesper.filter(x => x.obsidiana != null), 'obsidiana')].map(([n, lista]) =>
    grupoHabilidades(`Obsidiana ${n}`, lista.map(cartaoPoder)));
  // Ordem: o que veio da ficha, as Obsidianas e, por último, os ataques.
  const habilidades = [...grupos.filter(([g]) => g !== 'Ataques').map(([, el]) => el), obsidianas,
    grupos.filter(([g]) => g === 'Ataques').map(([, el]) => el)];

  const pesoTotal = d.ficha_itens.reduce((soma, i) => soma + Number(i.peso_kg || 0), 0);
  const itens = h('ul', { class: 'mec-itens' }, d.ficha_itens.map(i => h('li', null,
    h('span', { class: 'mec-nome' }, i.nome),
    i.quantidade > 1 && h('span', { class: 'mec-qtd' }, `×${i.quantidade}`),
    Number(i.peso_kg) > 0 && h('span', { class: 'mec-peso' }, pesoKg(i.peso_kg)))));

  const outros = ['Recursos', 'Maestria', 'Carga e dinheiro'].map(secao => {
    const linhas = d.ficha_dados.filter(x => x.secao === secao);
    return linhas.length > 0 && h('div', { class: 'bloco' }, h('h3', null, secao),
      h('dl', { class: 'campos' }, linhas.map(x => h('div', { class: 'campo' }, h('dt', null, x.campo), h('dd', null, x.valor)))));
  });
  const extras = [['Personagem', 'Línguas'], ['Personagem', 'Proficiências'], ['Combate', 'Cálculo da CA'],
    ['Combate', 'Atributo de conjuração'], ['Combate', 'Modificadores de combate']]
    .map(([s, c]) => [c, dado(s, c)]).filter(([, v]) => v);

  return painel('mecanica', 'Ficha de jogo', null,
    h('p', { class: 'mec-resumo' }, h('strong', null, dado('Personagem', 'Nome') || ''),
      ` · Nível ${dado('Personagem', 'Nível') || '?'} · `, resumo.join(' · ')),
    h('div', { class: 'mec-numeros' }, numeros.map(([rotulo, valor]) =>
      h('div', { class: 'mec-numero' }, h('span', null, rotulo), h('strong', null, valor)))),
    h('h3', { class: 'grupo' }, 'Atributos'), atributos,
    h('h3', { class: 'grupo' }, 'Perícias'), h('p', { class: 'papel' }, '◆ treinada'), pericias,
    habilidades,
    h('h3', { class: 'grupo' }, 'Equipamento'),
    h('p', { class: 'papel' }, `${d.ficha_itens.length} itens · ${pesoKg(pesoTotal)} de ${dado('Carga e dinheiro', 'Capacidade de carga') || '?'}`),
    itens,
    h('h3', { class: 'grupo' }, 'Outros dados'),
    h('div', { class: 'grade-blocos' }, outros,
      extras.length > 0 && h('div', { class: 'bloco' }, h('h3', null, 'Detalhes'),
        h('dl', { class: 'campos' }, extras.map(([c, v]) => h('div', { class: 'campo' }, h('dt', null, c), h('dd', null, v)))))),
    h('p', { class: 'fontes mec-origem' }, 'Copiada do site La Magie',
      (/(\d{4})-(\d{2})-(\d{2})/.exec(dado('Cópia', 'Origem da cópia') || '') || []).slice(1).reverse().join('/').replace(/^(.+)$/, ' em $1'),
      ' · ',h('a', { href: `#arquivo/${Number(d.ficha_dados[0].fontes?.[0] || 0)}` }, 'ver o texto bruto')));
}

// ---------- Dúvidas e conclusões ----------

function painelDuvidas(d) {
  const abertas = d.pendencias.filter(p => !p.resolvida);
  const respondidas = d.pendencias.filter(p => p.resolvida && p.resposta).reverse();
  return painel('duvidas', 'Dúvidas em aberto',
    'Perguntas e contradições que apareceram nos textos. Responda quando quiser, sem pressa.',
    // O número de cada dúvida é o id dela, para não mudar quando outras forem respondidas.
    h('ol', { class: 'duvidas' }, abertas.map(p => h('li', { value: Number(p.id) },
      h('strong', null, p.pergunta),
      p.contexto && h('p', null, p.contexto),
      p.resposta && h('p', { class: 'duvida-resposta' }, h('b', null, 'Você disse: '), p.resposta),
      fontes(p.fontes)))),
    respondidas.length > 0 && h('details', { class: 'respondidas' },
      h('summary', null, `Já respondidas (${respondidas.length})`),
      h('ul', { class: 'duvidas' }, respondidas.map(p => h('li', null,
        h('strong', null, p.pergunta),
        h('p', { class: 'duvida-resposta' }, p.resposta))))));
}

function painelConclusoes(d) {
  return painel('conclusoes', 'Conclusões',
    'A leitura do Claude sobre o personagem, de fora. Não são fatos da história: são interpretações e hipóteses, para você concordar, discordar ou usar como quiser.',
    h('div', { class: 'conclusoes' }, d.conclusoes.map(c => h('article', { class: 'conclusao', id: `c${Number(c.id)}` },
      h('p', { class: 'tipo' }, c.tipo),
      h('h3', null, c.titulo),
      paragrafos(c.corpo),
      fontes(c.fontes)))));
}

// ---------- Navegação ----------

let ouvindo = false;
let abas = [];
// Abas escondidas do menu a pedido do usuário (os dados continuam no banco).
const ABAS_OCULTAS = new Set(['obsidianas', 'arquivo', 'duvidas', 'conclusoes']);
// Investigação e Jornais moram dentro de Objetivos (pedido do usuário): no menu só aparece Objetivos,
// e as três se trocam pelas subabas no alto do painel. Os links (#investigacao, #jornais/3) seguem iguais.
const SUBABAS_OBJETIVOS = [['objetivos', 'Objetivos'], ['investigacao', 'Investigação'], ['jornais', 'Jornais']];
// v132 (pedido do usuário): do mesmo jeito, a Ficha mora dentro da aba do Vesper e Lugares dentro de Mapa.
// O rótulo null é o nome do protagonista. Os links (#mecanica, #lugares/...) seguem iguais.
const SUBABAS = {
  visao: [['visao', null], ['mecanica', 'Ficha']],
  objetivos: SUBABAS_OBJETIVOS,
  mapa: [['mapa', 'Mapa'], ['lugares', 'Lugares']],
};
// O visitante só tem estas abas. Jornais, que mora dentro de Objetivos, para ele fica direto no menu.
const ABAS_DA_VISITA = new Set(['visao', 'mecanica', 'financas', 'nucleo', 'jornais', 'tempo', 'pessoas', 'mapa', 'playlist']);
const gruposDeSubabas = () => (estado.visita ? { visao: SUBABAS.visao } : SUBABAS);
const abaNoMenu = id => Object.keys(gruposDeSubabas()).find(g => SUBABAS[g].some(([s]) => s === id)) || id;
const subabas = (grupo, atual) => h('nav', { class: 'fin-partes obj-partes', 'aria-label': 'Partes da aba' },
  SUBABAS[grupo].map(([id, rotulo]) => h('a', { href: `#${id}`, class: 'chip', 'aria-current': id === atual ? 'page' : null },
    rotulo || protagonista()?.nome.split(' ')[0] || 'Visão geral')));

export function desenharTudo(dados, raiz, opcoes = {}) {
  const d = {
    perfil: [], pessoas: [], relacoes: [], lugares: [], eventos: [],
    obsidianas: [], pendencias: [], conclusoes: [], fragmentos: [], fotos_legendas: [],
    poderes: [], vinculo_categorias: [], vinculos: [], objetivos: [], nucleo: [],
    calendario_estado: [], calendario_periodos: [], lembretes: [], financas: [], negocios: [], negocios_meses: [], caixinhas: [], caixinhas_mov: [], despesas: [], despesas_pagamentos: [],
    ficha_dados: [], ficha_atributos: [], ficha_pericias: [], ficha_habilidades: [], ficha_itens: [], ficha_jogo: [], musicas: [], mapas: [], mapa_zonas: [], temas: [],
    mural_fios: [], mural_fotos: [], sonhar: [], investigacao: [], investigacao_assuntos: [], investigacao_fios: [], investigacao_fotos: [], jornais: [], cultivo: [], ...dados,
  };
  // A playlist do banco passa a ser a da música de fundo (e fica guardada para antes do login).
  if (d.musicas.length) musica.definirLista([...d.musicas].sort((a, b) => a.ordem - b.ordem || a.id - b.id));
  estado.d = d;
  estado.raiz = raiz;
  estado.visita = !!opcoes.visita;
  estado.fotos = opcoes.fotos || null;
  estado.vinculos = opcoes.vinculos || null;
  estado.objetivos = opcoes.objetivos || null;
  estado.mapaFotos = opcoes.mapaFotos || new Map();
  estado.aoMudarFotos = [];
  estado.textosFragmentos = opcoes.textosFragmentos || null;
  estado.musicas = opcoes.musicas || null;
  estado.mural = opcoes.muralFios && opcoes.muralFotos ? { fios: opcoes.muralFios, fotos: opcoes.muralFotos } : null;
  estado.investigacao = opcoes.investigacao || null;   // { pistas, fotos }: o dono arruma o quadro de investigação
  estado.eventos = opcoes.eventos || null;
  // A parte escondida do site (sonhar.js). É montada uma vez por entrada no site.
  estado.sonhar?.fechar();
  document.querySelector('.sonhar')?.remove();
  // Para o visitante ela só existe se o banco mandar alguma coisa de lá.
  estado.sonhar = opcoes.sonhar && (!estado.visita || d.sonhar.length) ? criarSonhar({
    h, api: opcoes.sonhar, lista: d.sonhar, acordar,
    titulo: d.lugares.find(l => /sonhar$/i.test(l.nome))?.nome || 'O Sonhar',
  }) : null;

  // A página Cultivação: só existe se os textos dela estiverem no banco.
  estado.cultivo?.remover();
  estado.cultivo = d.cultivo.length ? criarCultivo({ h, lista: d.cultivo, textoMarcado, sair: () => { location.hash = antesDoCultivo; } }) : null;

  const nomeProtagonista = protagonista()?.nome.split(' ')[0] || 'Visão geral';
  abas = [
    ['visao', nomeProtagonista], ['mecanica', 'Ficha'], ['financas', 'Finanças'], ['nucleo', 'Núcleo'], ['objetivos', 'Objetivos'], ['investigacao', 'Investigação'], ['jornais', 'Jornais'], ['tempo', 'Linha do tempo'], ['pessoas', 'Pessoas'], ['lugares', 'Lugares'], ['mapa', 'Mapa'], ['playlist', 'Playlist'],
    ['obsidianas', 'Obsidianas'], ['arquivo', 'Arquivo'], ['duvidas', 'Dúvidas'], ['conclusoes', 'Conclusões'],
  ].filter(([id]) => !estado.visita || ABAS_DA_VISITA.has(id));
  // As abas mostram só o nome, sem contagem ao lado (pedido do usuário).
  // As abas de ABAS_OCULTAS saem do menu, mas continuam abrindo por link (ex.: #arquivo/45).
  // Cada aba tem um ícone (game-icons.net); a "pílula" vermelha desliza até a aba aberta (ver moverPilula).
  const nav = h('nav', { class: 'abas', 'aria-label': 'Seções' },
    h('span', { class: 'abas-pilula', 'aria-hidden': 'true' }),
    abas.map(([id, rotulo], i) => !ABAS_OCULTAS.has(id) && abaNoMenu(id) === id &&
      h('a', { href: `#${id}`, 'data-aba': id, onclick: e => { if (!e.currentTarget.hasAttribute('aria-current')) tocarAba(i); } },
        ICONES[id] && icone(ICONES[id]), h('span', null, rotulo))));
  // O menu só ganha tamanho quando o site aparece (e muda com a fonte e a largura da tela).
  new ResizeObserver(() => moverPilula(false)).observe(nav);
  ligarCartas();
  const botaoSom = h('button', { type: 'button', class: 'som', onclick: alternarSom }, '☾');
  marcarSom(botaoSom, somLigado());

  const ficha = h('section', { id: 'painel-ficha', class: 'painel ficha', hidden: true });
  // Calendário de La Magie na lateral esquerda; o resto do site fica na coluna da direita.
  const calendario = montarCalendario({
    hoje: d.calendario_estado[0] || null,
    lembretes: d.lembretes,
    eventos: d.eventos,
    soDatas: true,                   // só aniversários, dias comemorados e lembretes: o resto fica na Linha do tempo
    periodos: d.calendario_periodos, // dias pintados de outra cor, como os de uma incursão
    // Embaixo do calendário, na mesma coluna: a lista de compras.
    extra: estado.visita ? null : montarCompras({ lista: d.compras || [], api: opcoes.compras || null }),
    // Uma ficha que junta mais de uma pessoa (a Penélope, a Calypso e a Kali) guarda as outras datas
    // na coluna aniversarios_outros: cada uma vira um aniversário com o próprio nome, ligado à mesma ficha.
    aniversarios: d.pessoas.flatMap(p => {
      const href = ehProtagonista(p) ? '#visao' : `#pessoa/${p.id}`;
      const ano = x => (x == null ? null : Number(x));
      const datas = p.aniversario_mes && p.aniversario_dia
        ? [{ nome: p.nome, mes: Number(p.aniversario_mes), dia: Number(p.aniversario_dia), ano: ano(p.nascimento_ano), href }] : [];
      for (const a of Array.isArray(p.aniversarios_outros) ? p.aniversarios_outros : []) {
        if (a && a.mes && a.dia) datas.push({ nome: String(a.nome || p.nome), mes: Number(a.mes), dia: Number(a.dia), ano: ano(a.ano), href });
      }
      return datas;
    }),
    // O dia de hoje também serve ao mural dos objetivos (o dia em que um foi concluído).
    api: opcoes.calendario && opcoes.lembretes ? { lembretes: opcoes.lembretes, marcarHoje: async dia => {
      await opcoes.calendario.marcarHoje(dia);
      d.calendario_estado = [{ ...d.calendario_estado[0], ...dia }];
    } } : null,
  });
  // Aba Ficha: a ficha editável (tabela ficha_jogo). Sem ela, a cópia só de leitura (tabelas ficha_*).
  // A ficha entrega a bolsa (as moedas) para a aba Finanças mexer por ela.
  let bolsa = null;
  const fichaJogo = d.ficha_jogo[0]
    ? painelFichaJogo(d.ficha_jogo[0], {
      h, painel, textoMarcado, api: opcoes.fichaJogo || null,
      ligarBolsa: alca => { bolsa = alca; },
      poderes: d.poderes.filter(x => Number(x.pessoa_id) === protagonista()?.id),
      // Filho dos sonhos: a mesma tabela de vínculos da ficha do Vesper, e os vínculos entram nas contas.
      extraPoder: x => x.especial === 'vinculos' && painelVinculos(protagonista()),
      vinculos: () => ({
        lista: d.vinculos.filter(v => Number(v.pessoa_id) === protagonista()?.id),
        categorias: [...d.vinculo_categorias].sort((a, b) => a.ordem - b.ordem),
      }),
      aoMudarVinculos: fn => { estado.aoMudarVinculos = fn; },
    })
    : painelMecanica(d);
  // Aba Finanças: o livro-caixa do Vesper (tabela financas), os negócios dele (tabela negocios)
  // as caixinhas (tabelas caixinhas e caixinhas_mov) e as despesas do mês (despesas e despesas_pagamentos).
  const financas = painelFinancas({
    h, painel, MESES, bolsa, lista: d.financas, api: opcoes.financas || null,
    negocios: d.negocios, apiNegocios: opcoes.financas && opcoes.negocios ? opcoes.negocios : null,
    meses: d.negocios_meses, apiMeses: opcoes.negociosMeses || null,
    caixinhas: d.caixinhas, movimentos: d.caixinhas_mov,
    apiCaixinhas: opcoes.caixinhas || null, apiMov: opcoes.caixinhasMov || null,
    despesas: d.despesas, pagamentos: d.despesas_pagamentos,
    apiDespesas: opcoes.despesas || null, apiPagamentos: opcoes.despesasPag || null,
    pessoas: d.pessoas.filter(p => !GRUPOS_OCULTOS.has(p.grupo)).map(p => p.nome),
    lugares: d.lugares.map(l => l.nome),
    hoje: () => d.calendario_estado[0] || null,
  });
  // Créditos (ícones de game-icons.net, CC BY 3.0; lua da NASA) ficam em icones.js e fundo.js, não na tela: pedido do usuário.
  raiz.replaceChildren(...calendario, h('div', { class: 'conteudo' },
    nav, botaoSom, ficha, fichaJogo, financas, painelNucleo(d), !estado.visita && [painelObjetivos(d), painelInvestigacao(d)],
    // Aba Jornais (jornais.js): as fotos das páginas e a transcrição ao lado (tabela jornais).
    painelJornais({ h, painel, lista: d.jornais, api: opcoes.jornais || null, MESES, hoje: () => d.calendario_estado[0] || null }),
    painelTempo(d), painelPessoas(), !estado.visita && painelLugares(d), painelMapa(d, { h, s, painel, api: opcoes.mapaZonas || null }), painelPlaylist(d),
    !estado.visita && [painelObsidianas(d), painelArquivo(d), painelDuvidas(d), painelConclusoes(d)]));
  // As subabas ficam logo abaixo do título de cada parte (ou no alto, se ela não tem título). A página do Vesper
  // é refeita a cada vez que abre, então as subabas dela entram em mostrarRota.
  for (const [grupo, partes] of Object.entries(gruposDeSubabas())) {
    for (const [id] of partes) {
      if (id === 'visao') continue;
      const p = raiz.querySelector(`#painel-${id}`);
      if (!p) continue;
      const titulo = p.querySelector(':scope > h2');
      if (titulo) titulo.after(subabas(grupo, id)); else p.prepend(subabas(grupo, id));
    }
  }

  if (!ouvindo) {
    window.addEventListener('hashchange', trocarRota);
    ligarSegredo();
    document.fonts?.ready.then(() => moverPilula(false));
    aoMudarSom(ligado => marcarSom(document.querySelector('button.som'), ligado));
    ouvindo = true;
  }
  estado.fichaAberta = null;
  mostrarRota(false);
}

// ---------- O segredo no nome do site ----------
// Clicar em "Graywood", lá em cima, abre a passagem: as duas névoas, e do outro lado o mundo dos sonhos.
const noSonhar = hash => /^#sonhar(\/|$)/.test(hash);
// A música de lá (uma linha "musica" da tabela sonhar: nome, artista no texto e o vídeo do YouTube no fundo).
function temaDoSonhar() {
  const m = estado.d.sonhar?.find(x => x.tipo === 'musica' && /^[\w-]{11}$/.test(x.fundo || ''));
  return m ? { video_id: m.fundo, titulo: m.nome, artista: m.texto || '' } : null;
}
// A página Cultivação também cobre a tela toda e tem a própria passagem.
const noCultivo = hash => /^#cultivacao(\/|$)/.test(hash);
const palavraCultivo = () => document.querySelector('#painel-ficha:not([hidden]) .palavra-cultivo');
let antesDoCultivo = '#visao', alturaCultivo = 0;
let antesDoSonho = '#visao', alturaAntes = 0;      // para onde voltar ao acordar

function ligarSegredo() {
  const marca = document.querySelector('.topo .marca');
  if (!marca) return;
  const podeEntrar = () => estado.sonhar && !document.body.classList.contains('na-entrada');
  // Os vídeos da névoa (1 MB) começam a baixar quando o mouse chega perto, ou no primeiro momento de folga.
  for (const ev of ['pointerenter', 'focus', 'touchstart']) marca.addEventListener(ev, () => podeEntrar() && aquecer(), { passive: true });
  if (!navigator.connection?.saveData) setTimeout(() => podeEntrar() && aquecer(), 6000);
  marca.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || !podeEntrar()) return;
    e.preventDefault();
    if (emPassagem() || noSonhar(location.hash)) return;
    estado.sonhar.preparar();
    const calar = tocarPassagem();
    musica.pedirTema(temaDoSonhar(), 4000);      // a playlist some no meio da névoa e a música de lá entra no rasgo
    atravessar(() => { location.hash = '#sonhar'; }, calar, () => estado.sonhar?.vista());
  });
}

function acordar() {
  if (emPassagem()) return;
  tocarDespertar();
  const volta = antesDoSonho, altura = alturaAntes;
  regressar(() => {
    location.hash = volta;
    // A página volta para onde estava (o "hashchange" só acontece depois daqui).
    setTimeout(() => window.scrollTo({ top: altura, behavior: 'instant' }), 60);
  });
}

function icone(desenho) {
  return s('svg', { class: 'aba-icone', viewBox: '0 0 512 512', 'aria-hidden': 'true' }, s('path', { d: desenho, fill: 'currentColor' }));
}

// A pílula vermelha do menu vai até a aba aberta, deslizando (o CSS dá o "elástico").
// animar = false: só se põe no lugar (ao abrir o site, ao mudar a largura da tela).
function moverPilula(animar = true) {
  const nav = document.querySelector('.abas');
  const pilula = nav?.querySelector('.abas-pilula');
  if (!pilula) return;
  const ativa = nav.querySelector('a[aria-current]');
  if (!ativa || !ativa.offsetWidth) { pilula.style.opacity = ativa ? pilula.style.opacity : '0'; return; }
  const pular = !animar || !pilula.dataset.pronta || poucoMovimento.matches;
  if (pular) pilula.style.transition = 'none';
  pilula.style.opacity = '1';
  pilula.style.width = `${ativa.offsetWidth}px`;
  pilula.style.height = `${ativa.offsetHeight}px`;
  pilula.style.transform = `translate(${ativa.offsetLeft}px, ${ativa.offsetTop}px)`;
  if (pular) { void pilula.offsetWidth; pilula.style.transition = ''; pilula.dataset.pronta = '1'; }
  // Em tela estreita o menu rola de lado: deixa a aba aberta à vista.
  if (nav.scrollWidth > nav.clientWidth + 2) {
    nav.scrollTo({ left: ativa.offsetLeft - (nav.clientWidth - ativa.offsetWidth) / 2, behavior: pular ? 'auto' : 'smooth' });
  }
}

function marcarSom(botao, ligado) {
  if (!botao) return;
  botao.setAttribute('aria-pressed', String(ligado));
  botao.setAttribute('aria-label', ligado ? 'Som ligado (clique para desligar)' : 'Som desligado (clique para ligar)');
  botao.title = botao.getAttribute('aria-label');
}

// Troca de página com dissolução de sonho, nos navegadores que sabem fazer isso.
// Mais duas coisas na troca:
//   - direção: a aba à direita chega pela direita (e a da esquerda, pela esquerda); na lateral da ficha,
//     a parte de baixo chega por baixo. O CSS lê a classe troca-<direção> no <html>;
//   - a foto que voa: ao abrir alguém (em Pessoas ou nas Relações), a foto pequena cresce até o retrato
//     da ficha; ao voltar para Pessoas, o retrato volta para o cartão (e a lista para nele).
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const VOO = 'retrato-voa';
const DIRECOES = ['troca-direita', 'troca-esquerda', 'troca-desce', 'troca-sobe'];
let rotaAnterior = location.hash;
let cliqueVoo = null;            // a foto pequena do link de pessoa que acabou de ser clicado
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#pessoa/"]');
  cliqueVoo = a?.querySelector('.mini') || null;
}, true);

function abaDaRota(hash) {
  const [aba] = decodeURIComponent(hash.replace(/^#/, '')).split('/');
  if (aba === 'pessoa') return 'pessoas';
  return abas.some(([id]) => id === aba) ? aba : 'visao';
}
function direcaoDaTroca(de, para) {
  const ia = abas.findIndex(([id]) => id === abaDaRota(de)), ib = abas.findIndex(([id]) => id === abaDaRota(para));
  if (ia !== ib) return ia < ib ? 'direita' : 'esquerda';
  // Mesma aba: se as duas rotas estão na lateral da ficha aberta, sobe ou desce conforme a ordem dela.
  const ordem = [...document.querySelectorAll('#painel-ficha:not([hidden]) .trilho a')].map(a => a.getAttribute('href'));
  const lugar = hash => ordem.indexOf(hash || '#visao');
  const a = lugar(de), b = lugar(para);
  if (a < 0 || b < 0 || a === b) return null;
  return a < b ? 'desce' : 'sobe';
}
const retratoDaFicha = () => document.querySelector('#painel-ficha:not([hidden]) .ficha-topo .retrato');
const fotoNaLista = id => document.querySelector(`#painel-pessoas:not([hidden]) a[href="#pessoa/${id}"] .mini`);

function trocarRota() {
  const de = rotaAnterior, para = location.hash;
  rotaAnterior = para;
  const clicada = cliqueVoo;
  cliqueVoo = null;
  if (noSonhar(para) && !noSonhar(de)) { antesDoSonho = de || '#visao'; alturaAntes = window.scrollY; }
  // Entrar e sair dos sonhos tem a própria passagem (nevoa.js).
  if (noSonhar(de) || noSonhar(para)) { mostrarRota(true); return; }
  if (noCultivo(para) && !noCultivo(de)) { antesDoCultivo = de || '#visao'; alturaCultivo = window.scrollY; }
  if (noCultivo(de) || noCultivo(para)) {
    mostrarRota(true);
    // A página volta para onde estava, e a luz se fecha em cima da palavra.
    if (!noCultivo(para)) { if (para === antesDoCultivo) window.scrollTo({ top: alturaCultivo, behavior: 'instant' }); estado.cultivo?.fechar(palavraCultivo); }
    return;
  }
  if (!document.startViewTransition || poucoMovimento.matches || document.hidden) { mostrarRota(true); return; }

  const idDe = /^#pessoa\/(\d+)/.exec(de)?.[1];
  let antes = null, depois = null, voltarAoCartao = null;
  if (clicada?.isConnected && /^#pessoa\/\d+/.test(para)) { antes = clicada; depois = retratoDaFicha; }
  else if (idDe && abaDaRota(para) === 'pessoas' && !/^#pessoa\//.test(para)) {
    antes = retratoDaFicha();
    depois = () => fotoNaLista(idDe);
    voltarAoCartao = idDe;
  }
  const direcao = antes ? null : direcaoDaTroca(de, para);
  const raiz = document.documentElement;
  raiz.classList.remove(...DIRECOES);
  if (direcao) raiz.classList.add(`troca-${direcao}`);

  const nomeados = [];
  const nomear = el => { if (el?.getClientRects().length) { el.style.viewTransitionName = VOO; nomeados.push(el); } };
  nomear(antes);
  const transicao = document.startViewTransition(() => {
    for (const el of nomeados) el.style.viewTransitionName = '';
    mostrarRota(true);
    if (nomeados.length && depois) {
      // De volta à lista: ela para no cartão de quem estava aberto, e a foto pousa nele.
      if (voltarAoCartao) fotoNaLista(voltarAoCartao)?.closest('a')?.scrollIntoView({ block: 'center' });
      nomear(depois());
    }
  });
  transicao.finished.finally(() => {
    raiz.classList.remove(...DIRECOES);
    for (const el of nomeados) el.style.viewTransitionName = '';
  });
}

function mostrarRota(rolar) {
  const [aba, alvo, sub] = decodeURIComponent(location.hash.slice(1)).split('/');
  if (aba === 'sonhar' && estado.sonhar && !document.body.classList.contains('na-entrada')) {
    document.getElementById('painel-nucleo')?.desativar?.();
    estado.sonhar.abrir(alvo);
    musica.pedirTema(temaDoSonhar(), 500);
    return;
  }
  estado.sonhar?.fechar();
  if (aba === 'cultivacao' && estado.cultivo) {
    document.getElementById('painel-nucleo')?.desativar?.();
    estado.cultivo.abrir(alvo, palavraCultivo());
    return;
  }
  let painelAtivo = abas.some(([id]) => id === aba) ? aba : 'visao';
  let abaMarcada = abaNoMenu(painelAtivo);
  let mesmaFicha = false;
  let pessoaAberta = null;

  if (aba === 'pessoa' || painelAtivo === 'visao') {
    const pessoa = aba === 'pessoa' ? estado.d.pessoas.find(p => p.id === Number(alvo)) : protagonista();
    const ficha = document.getElementById('painel-ficha');
    pessoaAberta = pessoa || null;
    if (pessoa) {
      const base = ehProtagonista(pessoa) ? '#visao' : `#pessoa/${pessoa.id}`;
      mesmaFicha = estado.fichaAberta === pessoa.id && !ficha.hidden;
      estado.fichaAberta = pessoa.id;
      ficha.replaceChildren(...paginaPessoa(pessoa, aba === 'pessoa' ? sub : alvo, base).filter(Boolean));
      // Na página do Vesper, as subabas (ele e a Ficha) no alto.
      if (ehProtagonista(pessoa)) ficha.prepend(subabas('visao', 'visao'));
    } else {
      ficha.replaceChildren(h('p', { class: 'intro' }, 'Pessoa não encontrada.'), h('a', { href: '#pessoas' }, '← Pessoas'));
    }
    painelAtivo = 'ficha';
    abaMarcada = pessoa && !ehProtagonista(pessoa) ? 'pessoas' : 'visao';
  }

  for (const p of document.querySelectorAll('.painel')) {
    p.hidden = p.id !== `painel-${painelAtivo}`;
    if (p.hidden) p.classList.remove('ja-chegou');
  }
  if (painelAtivo !== 'ficha') window.dispatchEvent(new CustomEvent('cor-fundo', { detail: { cor: null } }));
  entrarNoTema(painelAtivo === 'ficha' ? pessoaAberta : null);
  // O Núcleo em 3D só anima com a aba aberta (fechada, não gasta bateria).
  const nucleo3d = document.getElementById('painel-nucleo');
  if (painelAtivo === 'nucleo') nucleo3d?.ativar?.(); else nucleo3d?.desativar?.();
  for (const a of document.querySelectorAll('.abas a')) {
    if (a.dataset.aba === abaMarcada) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  moverPilula(rolar);
  // Jornais: #jornais/<id> abre o jornal; sair da aba salva o que ainda estava por salvar.
  const pj = document.getElementById('painel-jornais');
  if (painelAtivo === 'jornais') pj?.abrir?.(alvo, sub); else pj?.sair?.();
  if (painelAtivo === 'arquivo') document.getElementById('painel-arquivo')?.carregarTextos?.();
  // O mapa só é aberto (baixado e decifrado) na primeira vez que a aba abre. #mapa/27 já mostra a zona 27.
  if (painelAtivo === 'mapa') {
    const pm = document.getElementById('painel-mapa');
    pm?.carregar?.()?.then(() => { if (alvo) pm.focar(alvo, rolar); });
  }
  // #lugares/12: vem do mapa; leva até o cartão do lugar.
  if (painelAtivo === 'lugares' && alvo) {
    const el = document.getElementById(`lugar-${Number(alvo)}`);
    if (el) {
      for (const outro of document.querySelectorAll('.lugar.em-foco')) outro.classList.remove('em-foco');
      el.classList.add('em-foco');
      el.scrollIntoView({ block: 'center' });
      return;
    }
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
  if (painelAtivo === 'conclusoes' && alvo) {
    const el = document.getElementById(`c${Number(alvo)}`);
    if (el) {
      for (const outro of document.querySelectorAll('.conclusao.em-foco')) outro.classList.remove('em-foco');
      el.classList.add('em-foco');
      el.scrollIntoView({ block: 'start' });
      return;
    }
  }
  if (painelAtivo === 'tempo') requestAnimationFrame(acenderTrecho);
  // #tempo/<id>: vem do calendário ou da régua; destaca o evento na Linha do tempo.
  if (painelAtivo === 'tempo' && alvo) {
    const el = document.querySelector(`#painel-tempo [data-evento="${Number(alvo)}"]`);
    if (el) {
      for (const outro of document.querySelectorAll('.evento.em-foco')) outro.classList.remove('em-foco');
      el.classList.add('em-foco');
      let marco = el.previousElementSibling;
      while (marco && !marco.classList.contains('trecho-marco')) marco = marco.previousElementSibling;
      if (marco) { abrirTrecho(marco, true); fixarTrecho(marco.id); }
      abrirEvento(el, true);
      el.scrollIntoView({ block: 'start' }); // logo abaixo da régua (scroll-margin-top no CSS)
      return;
    }
  }
  if (painelAtivo === 'ficha') centralizarTrilho();
  // #financas/negocio/3: a página do negócio 3, dentro da subaba Negócios.
  if (painelAtivo === 'financas') document.getElementById('painel-financas')?.abrirRota?.(alvo, sub);
  if (!rolar) return;
  if (mesmaFicha) {
    // Dentro da mesma ficha a página não pula para o topo: só sobe até o começo do conteúdo, se ele ficou para trás.
    const corpo = document.querySelector('#painel-ficha .ficha-corpo');
    const folga = (document.querySelector('.abas')?.offsetHeight || 0) + (innerWidth <= 820 ? 60 : 12);
    const topo = corpo ? corpo.getBoundingClientRect().top - folga : 0;
    if (topo < 0) window.scrollBy({ top: topo });
    return;
  }
  window.scrollTo({ top: 0 });
}

// No celular a lateral vira uma faixa que corre para o lado: deixa a parte aberta à vista.
function centralizarTrilho() {
  const trilho = document.querySelector('#painel-ficha .trilho');
  const ativo = trilho?.querySelector('[aria-current]');
  if (!ativo || trilho.scrollWidth <= trilho.clientWidth) return;
  const item = ativo.parentElement;
  trilho.scrollLeft = item.offsetLeft - (trilho.clientWidth - item.offsetWidth) / 2;
}
