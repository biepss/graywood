// Aba Finanças, com três subabas: o Livro-caixa, os Negócios e as Caixinhas (caixinhas.js).
// Livro-caixa (tabela financas), com cara do caderno de capas pretas da loja do pai: cada lançamento é uma entrada
// ou uma saída, com o dia do calendário, o que foi, de quem veio ou para quem foi e, se for o caso, de qual negócio.
// Com "mexe na bolsa" marcado, o lançamento também soma ou tira as moedas da ficha (ficha_jogo.dados.dinheiro);
// apagar o lançamento desfaz isso. A ficha é mexida pela própria ficha aberta (fichajogo.js, ligarBolsa),
// para ela nunca gravar por cima um valor velho.
// Negócios (tabela negocios): os empreendimentos do Vesper, com ramo, lugar, sócios, situação e anotações.
// O quanto entrou e saiu de cada um é somado dos lançamentos do livro-caixa ligados a ele.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

import { parteCaixinhas } from './caixinhas.js?v=109';

const MOEDAS = [['t', 'T$'], ['po', 'PO'], ['pp', 'PP'], ['pc', 'PC'], ['pl', 'PL']];
const SIGLA = Object.fromEntries(MOEDAS);
const NOME_MOEDA = { t: 'tibares', po: 'peças de ouro', pp: 'peças de prata', pc: 'peças de cobre', pl: 'peças de platina' };
// Na lista de negócios, os que estão funcionando vêm primeiro.
const SITUACOES = [['funcionando', 'Funcionando'], ['planejado', 'Planejado'], ['parado', 'Parado'], ['fechado', 'Fechado']];
const NOME_SITUACAO = Object.fromEntries(SITUACOES);
const ordemSituacao = s => SITUACOES.findIndex(([k]) => k === s);
const PARTES = [['livro', 'Livro-caixa'], ['negocios', 'Negócios'], ['caixinhas', 'Caixinhas']];

const num = v => Number(v) || 0;
// "2,5" e "1.234,50" (jeito brasileiro), "500.000" (milhar) e "2.5" valem.
function lerValor(texto) {
  let t = String(texto).trim().replace(/\s|T\$/gi, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return Math.round(Number(t) * 100) / 100;
}
const numero = n => num(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const dinheiro = (n, moeda) => (moeda === 't' ? `T$ ${numero(n)}` : `${numero(n)} ${SIGLA[moeda] || moeda}`);
const redondo = n => Math.round(n * 100) / 100;
// "10 PO e T$ 500" (só as moedas que aparecem).
const somaPorMoeda = lista => {
  const total = new Map();
  for (const l of lista) total.set(l.moeda, (total.get(l.moeda) || 0) + num(l.valor));
  return MOEDAS.filter(([k]) => total.has(k)).map(([k]) => dinheiro(redondo(total.get(k)), k)).join(' e ');
};
// Entradas menos saídas, moeda por moeda: [[moeda, saldo], ...].
const resultadoPorMoeda = lista => {
  const total = new Map();
  for (const l of lista) total.set(l.moeda, (total.get(l.moeda) || 0) + (l.tipo === 'entrada' ? 1 : -1) * num(l.valor));
  return MOEDAS.filter(([k]) => total.has(k)).map(([k]) => [k, redondo(total.get(k))]);
};
// Do mais novo para o mais velho; sem data vai para o fim.
const maisRecente = (a, b) => (a.ano == null) - (b.ano == null) || num(b.ano) - num(a.ano) || num(b.mes) - num(a.mes) || num(b.dia) - num(a.dia) || b.id - a.id;

// ctx: { h, painel, lista, negocios, caixinhas, movimentos, api, apiNegocios, apiCaixinhas, apiMov, bolsa, pessoas, lugares, hoje, MESES }
// api: { carregar, adicionar, criar, remover } (a tabela financas); apiNegocios, apiCaixinhas e apiMov:
// { carregar, adicionar, mudar, remover }. Sem api, só mostra. bolsa: { ler, mexer, aoMudar } vindo da ficha
// (ou null, se a ficha não estiver no site). hoje(): o dia atual do calendário ({ ano, mes, dia }) ou null.
export function painelFinancas({ h, painel, lista, negocios: listaNegocios, caixinhas = [], movimentos = [], api, apiNegocios, apiCaixinhas, apiMov, bolsa, pessoas = [], lugares = [], hoje, MESES }) {
  let itens = lista || [];
  let negocios = listaNegocios || [];
  let tipo = 'saida';
  let ocupado = false;
  const parteSalva = sessionStorage.getItem('fin-parte');
  let parte = PARTES.some(([id]) => id === parteSalva) ? parteSalva : 'livro';

  const nomeMes = m => MESES[m - 1]?.[0] || `Mês ${m}`;
  const nomeNegocio = id => negocios.find(n => Number(n.id) === Number(id))?.nome;
  const negociosEmOrdem = () => [...negocios].sort((a, b) => ordemSituacao(a.situacao) - ordemSituacao(b.situacao) || a.id - b.id);
  const status = h('p', { class: 'fin-status', role: 'status' });
  const avisar = texto => { status.textContent = texto; };

  // ---- a bolsa (as moedas da ficha) ----
  const moedasBolsa = h('div', { class: 'fin-moedas' });
  function desenharBolsa(atual = bolsa?.ler()) {
    if (!atual) {
      moedasBolsa.replaceChildren(h('p', { class: 'fin-sem-bolsa' }, 'A ficha do Vesper não está no site, então a bolsa não aparece.'));
      return;
    }
    moedasBolsa.replaceChildren(...MOEDAS.map(([k, r]) => h('div', { class: `fin-moeda${num(atual[k]) ? '' : ' zerada'}${num(atual[k]) < 0 ? ' negativa' : ''}`, title: NOME_MOEDA[k] },
      h('span', { class: 'fin-moeda-sigla' }, r), h('strong', null, numero(atual[k])))));
  }
  bolsa?.aoMudar(desenharBolsa);
  desenharBolsa();

  // ---- novo lançamento ----
  const chips = [['entrada', 'Entrada'], ['saida', 'Saída']].map(([id, rotulo]) =>
    h('button', { type: 'button', class: `chip fin-tipo-${id}`, 'data-tipo': id, onclick: () => { tipo = id; marcarTipo(); } }, rotulo));
  const valorEl = h('input', { type: 'text', inputmode: 'decimal', class: 'fin-valor', placeholder: '0', 'aria-label': 'Valor', autocomplete: 'off' });
  const moedaEl = h('select', { class: 'fin-select', 'aria-label': 'Moeda' }, MOEDAS.map(([k, r]) => h('option', { value: k }, r)));
  moedaEl.value = 'po';
  const descEl = h('input', { type: 'text', maxlength: 300, placeholder: 'O que foi (ex.: venda de selante, pagamento da Isolde)', 'aria-label': 'O que foi', autocomplete: 'off' });
  const listaNomes = h('datalist', { id: 'fin-nomes' }, pessoas.map(n => h('option', { value: n })));
  const quemEl = h('input', { type: 'text', maxlength: 200, list: 'fin-nomes', 'aria-label': 'Para quem foi', autocomplete: 'off' });
  const rotuloQuem = h('span', null, 'Para quem');
  const diaEl = h('input', { type: 'number', min: 1, max: 30, class: 'fin-dia', 'aria-label': 'Dia' });
  const mesEl = h('select', { class: 'fin-select', 'aria-label': 'Mês' }, MESES.map(([n], i) => h('option', { value: i + 1 }, n)));
  const anoEl = h('input', { type: 'number', class: 'fin-ano', 'aria-label': 'Ano' });
  const negocioEl = h('select', { class: 'fin-select fin-negocio', 'aria-label': 'Negócio' });
  const naBolsaEl = h('input', { type: 'checkbox', checked: bolsa ? true : null, disabled: bolsa ? null : true });
  const lancarEl = h('button', { type: 'button', class: 'botao', onclick: () => lancar() }, 'Lançar');

  function marcarTipo() {
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.tipo === tipo));
    rotuloQuem.textContent = tipo === 'entrada' ? 'De quem' : 'Para quem';
    quemEl.setAttribute('aria-label', tipo === 'entrada' ? 'De quem veio' : 'Para quem foi');
  }
  function preencherHoje() {
    const d = hoje?.();
    if (!d) return;
    diaEl.value = d.dia; mesEl.value = String(d.mes); anoEl.value = d.ano;
  }
  // As opções de negócio mudam quando um negócio é criado, renomeado ou apagado.
  function opcoesNegocio() {
    const atual = negocioEl.value;
    negocioEl.replaceChildren(h('option', { value: '' }, 'Nenhum'), ...negociosEmOrdem().map(n => h('option', { value: n.id }, n.nome)));
    negocioEl.value = negocios.some(n => String(n.id) === atual) ? atual : '';
  }
  marcarTipo();
  preencherHoje();
  opcoesNegocio();
  for (const el of [valorEl, descEl, quemEl, diaEl, anoEl]) {
    el.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); lancar(); } });
  }

  const formulario = api && h('div', { class: 'bloco fin-novo' },
    h('h3', null, 'Novo lançamento'),
    h('div', { class: 'fin-tipos', role: 'group', 'aria-label': 'Entrada ou saída' }, chips),
    h('div', { class: 'fin-campos' },
      h('label', { class: 'fin-campo fin-campo-valor' }, h('span', null, 'Valor'), h('div', { class: 'fin-junto' }, valorEl, moedaEl)),
      h('label', { class: 'fin-campo fin-campo-desc' }, h('span', null, 'O que foi'), descEl),
      h('label', { class: 'fin-campo' }, rotuloQuem, quemEl, listaNomes),
      h('div', { class: 'fin-campo' }, h('span', null, 'Dia'), h('div', { class: 'fin-junto' }, diaEl, mesEl, anoEl)),
      h('label', { class: 'fin-campo' }, h('span', null, 'Negócio'), negocioEl)),
    h('div', { class: 'fin-fim' },
      h('label', { class: 'fin-marca', title: bolsa ? '' : 'A ficha não está no site.' }, naBolsaEl, ' Mexe na bolsa da ficha'),
      lancarEl),
    status);

  async function lancar() {
    if (ocupado) return;
    const valor = lerValor(valorEl.value);
    if (!(valor > 0)) { avisar('Escreva um valor maior que zero.'); valorEl.focus(); return; }
    const descricao = descEl.value.trim();
    if (!descricao) { avisar('Escreva o que foi.'); descEl.focus(); return; }
    const semData = diaEl.value === '' && anoEl.value === '';
    const dia = Number(diaEl.value), mes = Number(mesEl.value), ano = Number(anoEl.value);
    if (!semData && (!Number.isInteger(dia) || dia < 1 || dia > 30 || !Number.isInteger(ano))) {
      avisar('O dia vai de 1 a 30, e o ano precisa estar preenchido. Para lançar sem data, apague o dia e o ano.');
      diaEl.focus(); return;
    }
    const moeda = moedaEl.value;
    const naBolsa = !!bolsa && naBolsaEl.checked;
    const muda = tipo === 'entrada' ? valor : -valor;
    if (naBolsa && tipo === 'saida') {
      const tem = num(bolsa.ler()[moeda]);
      if (tem + muda < 0 && !confirm(`A bolsa só tem ${dinheiro(tem, moeda)}. Lançar mesmo assim? A ficha vai ficar com ${dinheiro(tem + muda, moeda)}.`)) return;
    }
    ocupado = true; lancarEl.disabled = true; avisar('Lançando…');
    try {
      await api.adicionar({
        tipo, valor, moeda, descricao, quem: quemEl.value.trim() || null, na_bolsa: naBolsa,
        negocio_id: negocioEl.value ? Number(negocioEl.value) : null,
        ano: semData ? null : ano, mes: semData ? null : mes, dia: semData ? null : dia,
      });
    } catch (erro) {
      avisar('Não lançou: ' + erro.message);
      ocupado = false; lancarEl.disabled = false; return;
    }
    let aviso = 'Lançado no livro.';
    if (naBolsa) {
      const r = await bolsa.mexer(moeda, muda);
      aviso = r === true ? `Lançado. A bolsa agora tem ${dinheiro(bolsa.ler()[moeda], moeda)}.`
        : `Lançado no livro, mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    valorEl.value = ''; descEl.value = ''; quemEl.value = '';
    try { itens = await api.carregar(); } catch (erro) { aviso += ' (Não consegui recarregar o livro: ' + erro.message + ')'; }
    ocupado = false; lancarEl.disabled = false;
    desenharLivro(); desenharNegocios();
    avisar(aviso);
    valorEl.focus({ preventScroll: true });
  }

  async function apagar(l) {
    if (ocupado) return;
    const volta = l.na_bolsa ? (l.tipo === 'entrada' ? -num(l.valor) : num(l.valor)) : 0;
    const efeito = !volta ? '' : !bolsa ? ' A ficha não está no site, então a bolsa não muda.'
      : volta > 0 ? ` ${dinheiro(volta, l.moeda)} voltam para a bolsa da ficha.` : ` ${dinheiro(-volta, l.moeda)} saem da bolsa da ficha.`;
    if (!confirm(`Apagar "${l.descricao}" do livro-caixa?${efeito} Não dá para desfazer.`)) return;
    ocupado = true; avisar('Apagando…');
    try { await api.remover(l.id); }
    catch (erro) { avisar('Não apagou: ' + erro.message); ocupado = false; return; }
    let aviso = 'Lançamento apagado.';
    if (volta && bolsa) {
      const r = await bolsa.mexer(l.moeda, volta);
      if (r !== true) aviso = `Apagado do livro, mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    try { itens = await api.carregar(); } catch (erro) { aviso += ' (Não consegui recarregar o livro: ' + erro.message + ')'; }
    ocupado = false;
    desenharLivro(); desenharNegocios();
    avisar(aviso);
  }

  // ---- o livro ----
  const paginas = h('div', { class: 'fin-paginas' });
  function linha(l) {
    const valor = h('span', { class: `fin-quantia fin-${l.tipo}` }, `${l.tipo === 'entrada' ? '+' : '−'} ${dinheiro(l.valor, l.moeda)}`);
    const negocio = l.negocio_id && nomeNegocio(l.negocio_id);
    // Embaixo do que foi: de quem ou para quem, o negócio e, se for o caso, "fora da bolsa".
    const detalhes = [
      l.quem && `${l.tipo === 'entrada' ? 'de' : 'para'} ${l.quem}`,
      negocio && h('span', { class: 'fin-neg', title: 'Negócio' }, negocio),
      !l.na_bolsa && h('em', { title: 'Este lançamento não mexeu nas moedas da ficha.' }, 'fora da bolsa'),
    ].filter(Boolean);
    return h('li', { class: 'fin-linha' },
      h('span', { class: 'fin-col-dia' }, l.dia ? String(l.dia).padStart(2, '0') : '—'),
      h('span', { class: 'fin-col-texto' },
        h('span', { class: 'fin-desc' }, l.descricao),
        detalhes.length > 0 && h('span', { class: 'fin-quem' }, detalhes.map((x, i) => [i ? ' · ' : '', x]))),
      h('span', { class: 'fin-col-entrada' }, l.tipo === 'entrada' && valor),
      h('span', { class: 'fin-col-saida' }, l.tipo === 'saida' && valor),
      h('span', { class: 'fin-col-acao' }, api && h('button', {
        type: 'button', class: 'discreto fin-apagar', title: 'Apagar', 'aria-label': `Apagar o lançamento: ${l.descricao}`, onclick: () => apagar(l),
      }, '×')));
  }
  function desenharLivro() {
    const grupos = new Map();
    for (const l of itens) {
      const chave = l.ano && l.mes ? `${l.ano}-${String(l.mes).padStart(2, '0')}` : 'sem-data';
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(l);
    }
    // A página mais recente em cima; dentro dela, as linhas na ordem em que aconteceram.
    const chaves = [...grupos.keys()].sort((a, b) => (a === 'sem-data') - (b === 'sem-data') || b.localeCompare(a));
    if (!chaves.length) {
      paginas.replaceChildren(h('div', { class: 'fin-pagina fin-vazia' }, h('p', null, 'Nenhum lançamento ainda.')));
      return;
    }
    paginas.replaceChildren(...chaves.map(chave => {
      const doMes = grupos.get(chave).sort((a, b) => num(a.dia) - num(b.dia) || a.id - b.id);
      const [ano, mes] = chave.split('-').map(Number);
      const entrou = somaPorMoeda(doMes.filter(l => l.tipo === 'entrada'));
      const saiu = somaPorMoeda(doMes.filter(l => l.tipo === 'saida'));
      return h('section', { class: 'fin-pagina' },
        h('h3', { class: 'fin-mes' }, chave === 'sem-data' ? 'Sem data' : `${nomeMes(mes)} de ${ano}`),
        h('div', { class: 'fin-cabeca', 'aria-hidden': 'true' },
          h('span', null, 'Dia'), h('span', null, 'Lançamento'), h('span', null, 'Entrada'), h('span', null, 'Saída'), h('span')),
        h('ul', { class: 'fin-linhas' }, doMes.map(linha)),
        h('p', { class: 'fin-total' },
          entrou && h('span', null, 'Entrou ', h('b', { class: 'fin-entrada' }, entrou)),
          entrou && saiu && h('span', { class: 'fin-sep' }, ' · '),
          saiu && h('span', null, 'Saiu ', h('b', { class: 'fin-saida' }, saiu))));
    }));
  }
  desenharLivro();

  // ---- negócios ----
  let editandoNegocio = null; // o id do negócio em edição, 'novo' ou null
  let ocupadoNeg = false;
  const statusNeg = h('p', { class: 'fin-status', role: 'status' });
  const listaNeg = h('div', { class: 'neg-lista' });
  const listaLugares = h('datalist', { id: 'fin-lugares' }, lugares.map(n => h('option', { value: n })));

  // Faz a ação no banco e recarrega. Se der errado, o formulário aberto fica como está (nada do que foi digitado se perde).
  async function executarNeg(texto, acao, feito) {
    if (ocupadoNeg) return;
    ocupadoNeg = true; statusNeg.textContent = texto;
    try { await acao(); }
    catch (erro) { statusNeg.textContent = 'Não deu certo: ' + erro.message; ocupadoNeg = false; return; }
    editandoNegocio = null;
    let aviso = feito;
    try {
      negocios = await apiNegocios.carregar();
      itens = await api.carregar(); // apagar um negócio tira o nome dele dos lançamentos
    } catch (erro) { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; }
    ocupadoNeg = false;
    opcoesNegocio(); desenharNegocios(); desenharLivro();
    statusNeg.textContent = aviso;
  }

  function formNegocio(n) {
    const campo = (rotulo, el, classe = '') => h('label', { class: `fin-campo ${classe}` }, h('span', null, rotulo), el);
    const nomeEl = h('input', { type: 'text', maxlength: 200, 'aria-label': 'Nome do negócio', autocomplete: 'off', 'data-foco': 'neg-nome' });
    const ramoEl = h('input', { type: 'text', maxlength: 120, placeholder: 'Ex.: loja, oficina, saúde', 'aria-label': 'Ramo', autocomplete: 'off' });
    const situacaoEl = h('select', { class: 'fin-select', 'aria-label': 'Situação' }, SITUACOES.map(([k, r]) => h('option', { value: k }, r)));
    const lugarEl = h('input', { type: 'text', maxlength: 200, list: 'fin-lugares', 'aria-label': 'Onde fica', autocomplete: 'off' });
    const pessoasEl = h('input', { type: 'text', maxlength: 300, list: 'fin-nomes', placeholder: 'Ex.: Calypso e Sarah', 'aria-label': 'Sócios e quem cuida', autocomplete: 'off' });
    const notasEl = h('textarea', { rows: 3, maxlength: 2000, class: 'neg-notas-campo', 'aria-label': 'Anotações' });
    nomeEl.value = n?.nome || ''; ramoEl.value = n?.ramo || ''; situacaoEl.value = n?.situacao || 'planejado';
    lugarEl.value = n?.lugar || ''; pessoasEl.value = n?.pessoas || ''; notasEl.value = n?.notas || '';
    const cancelar = () => { editandoNegocio = null; statusNeg.textContent = ''; desenharNegocios(); };
    const salvar = () => {
      const campos = {
        nome: nomeEl.value.trim(), ramo: ramoEl.value.trim() || null, situacao: situacaoEl.value,
        lugar: lugarEl.value.trim() || null, pessoas: pessoasEl.value.trim() || null, notas: notasEl.value.trim() || null,
      };
      if (!campos.nome) { statusNeg.textContent = 'Escreva o nome do negócio.'; nomeEl.focus(); return; }
      executarNeg(n ? 'Salvando…' : 'Guardando…', () => (n ? apiNegocios.mudar(n.id, campos) : apiNegocios.adicionar(campos)),
        n ? 'Negócio salvo.' : 'Negócio guardado.');
    };
    const caixa = h('div', { class: 'bloco neg-form' },
      h('h3', null, n ? `Editar: ${n.nome}` : 'Novo negócio'),
      h('div', { class: 'fin-campos' },
        campo('Nome', nomeEl), campo('Ramo', ramoEl), campo('Situação', situacaoEl), campo('Onde fica', lugarEl),
        campo('Sócios e quem cuida', pessoasEl, 'neg-largo'), campo('Anotações', notasEl, 'neg-largo')),
      h('div', { class: 'fin-fim neg-fim' },
        h('button', { type: 'button', class: 'discreto', onclick: cancelar }, 'Cancelar'),
        h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar')));
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); cancelar(); }
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); salvar(); }
    });
    requestAnimationFrame(() => nomeEl.focus({ preventScroll: true }));
    return caixa;
  }

  function cartaoNegocio(n) {
    if (editandoNegocio === n.id) return formNegocio(n);
    const dele = itens.filter(l => Number(l.negocio_id) === Number(n.id));
    const entrou = somaPorMoeda(dele.filter(l => l.tipo === 'entrada'));
    const saiu = somaPorMoeda(dele.filter(l => l.tipo === 'saida'));
    const recentes = [...dele].sort(maisRecente).slice(0, 4);
    const quando = l => (l.dia ? `${l.dia} de ${nomeMes(l.mes)}` : 'sem data');
    const apagarNegocio = () => {
      const aviso = dele.length === 1 ? ' O lançamento dele continua no livro-caixa, só sem o negócio.'
        : dele.length > 1 ? ` Os ${dele.length} lançamentos dele continuam no livro-caixa, só sem o negócio.` : '';
      if (!confirm(`Apagar o negócio "${n.nome}"?${aviso} Não dá para desfazer.`)) return;
      executarNeg('Apagando…', () => apiNegocios.remover(n.id), 'Negócio apagado.');
    };
    return h('article', { class: `neg-cartao neg-${n.situacao}` },
      h('div', { class: 'neg-topo' },
        h('h3', null, n.nome),
        h('span', { class: 'neg-selo' }, NOME_SITUACAO[n.situacao] || n.situacao)),
      (n.ramo || n.lugar) && h('p', { class: 'neg-meta' }, [n.ramo, n.lugar].filter(Boolean).join(' · ')),
      n.pessoas && h('p', { class: 'neg-pessoas' }, h('span', null, 'Sócios e quem cuida: '), n.pessoas),
      n.notas && h('p', { class: 'neg-notas' }, n.notas),
      h('div', { class: 'neg-caixa' }, dele.length ? [
        h('p', { class: 'neg-totais' },
          entrou && ['Entrou ', h('b', { class: 'fin-entrada' }, entrou)], entrou && saiu && ' · ', saiu && ['Saiu ', h('b', { class: 'fin-saida' }, saiu)]),
        h('p', { class: 'neg-resultado' }, 'Resultado: ', resultadoPorMoeda(dele).map(([k, v], i) =>
          [i ? ', ' : '', h('b', { class: v > 0 ? 'fin-entrada' : v < 0 ? 'fin-saida' : '' }, `${v > 0 ? '+' : v < 0 ? '−' : ''}${dinheiro(Math.abs(v), k)}`)])),
        h('ul', { class: 'neg-lancamentos' }, recentes.map(l => h('li', null,
          h('span', { class: 'neg-lanc-texto' }, `${quando(l)} · ${l.descricao}`),
          h('span', { class: `neg-lanc-valor fin-${l.tipo}` }, `${l.tipo === 'entrada' ? '+' : '−'} ${dinheiro(l.valor, l.moeda)}`)))),
        dele.length > recentes.length && h('p', { class: 'neg-mais' }, `E mais ${dele.length - recentes.length} no livro-caixa.`),
      ] : h('p', { class: 'neg-vazio' }, 'Nenhum lançamento deste negócio no livro-caixa ainda.')),
      apiNegocios && h('div', { class: 'neg-acoes' },
        h('button', { type: 'button', class: 'discreto', 'aria-label': `Editar o negócio: ${n.nome}`, onclick: () => { editandoNegocio = n.id; statusNeg.textContent = ''; desenharNegocios(); } }, '✎ Editar'),
        h('button', { type: 'button', class: 'discreto', 'aria-label': `Apagar o negócio: ${n.nome}`, onclick: apagarNegocio }, '× Apagar')));
  }

  function desenharNegocios() {
    const ordenados = negociosEmOrdem();
    listaNeg.replaceChildren(...[
      editandoNegocio === 'novo' && formNegocio(null),
      ordenados.length ? h('div', { class: 'neg-grade' }, ordenados.map(cartaoNegocio))
        : editandoNegocio !== 'novo' && h('p', { class: 'fin-sem-bolsa' }, 'Nenhum negócio ainda.'),
    ].filter(Boolean));
  }
  desenharNegocios();

  // ---- as duas subabas ----
  const parteLivro = h('div', { class: 'fin-parte' },
    h('div', { class: 'fin-bolsa' },
      h('div', { class: 'fin-bolsa-topo' }, h('h3', null, 'Na bolsa agora'), bolsa && h('a', { href: '#mecanica', class: 'fin-ver-ficha' }, 'ver na ficha')),
      moedasBolsa),
    formulario,
    h('div', { class: 'fin-caderno' }, h('p', { class: 'fin-caderno-titulo' }, 'Livro-caixa'), paginas));
  const parteNegocios = h('div', { class: 'fin-parte' },
    h('div', { class: 'neg-topo-parte' },
      h('p', { class: 'neg-intro' }, 'Cada negócio soma o que entrou e saiu dele no livro-caixa: é só escolher o negócio ao lançar.'),
      apiNegocios && h('button', { type: 'button', class: 'botao', onclick: () => { editandoNegocio = 'novo'; statusNeg.textContent = ''; desenharNegocios(); } }, '+ Novo negócio')),
    statusNeg, listaLugares, listaNeg);
  // Pagar com uma caixinha lança uma saída no livro-caixa: o livro e os negócios se redesenham.
  const parteCx = parteCaixinhas({
    h, lista: caixinhas, movimentos, api: api && apiCaixinhas, apiMov: api && apiMov, apiFinancas: api, bolsa, hoje, MESES,
    util: { MOEDAS, dinheiro, lerValor, numero, num },
    aoMudarLivro: async () => { itens = await api.carregar(); desenharLivro(); desenharNegocios(); },
  });
  const botoesParte = PARTES.map(([id, rotulo]) => h('button', {
    type: 'button', class: 'chip', 'data-parte': id,
    onclick: () => { parte = id; sessionStorage.setItem('fin-parte', id); mostrarParte(); },
  }, rotulo));
  function mostrarParte() {
    for (const b of botoesParte) b.setAttribute('aria-pressed', String(b.dataset.parte === parte));
    parteLivro.hidden = parte !== 'livro';
    parteNegocios.hidden = parte !== 'negocios';
    parteCx.elemento.hidden = parte !== 'caixinhas';
    if (parte === 'caixinhas') parteCx.aoMostrar();
  }
  mostrarParte();

  return painel('financas', 'Finanças',
    'O dinheiro do Vesper: o livro-caixa, anotado como ele aprendeu na loja do pai, os negócios dele e as caixinhas.',
    h('nav', { class: 'fin-partes', 'aria-label': 'Partes de Finanças' }, botoesParte),
    parteLivro, parteNegocios, parteCx.elemento);
}
