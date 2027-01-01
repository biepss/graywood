// Aba Finanças, com quatro subabas: o Livro-caixa, os Negócios, as Caixinhas (caixinhas.js) e as Despesas (despesas.js).
// Livro-caixa (tabela financas), com cara do caderno de capas pretas da loja do pai: cada lançamento é uma entrada
// ou uma saída, com o dia do calendário, o que foi, de quem veio ou para quem foi e, se for o caso, de qual negócio.
// Com "mexe na bolsa" marcado, o lançamento também soma ou tira as moedas da ficha (ficha_jogo.dados.dinheiro);
// apagar o lançamento desfaz isso. A ficha é mexida pela própria ficha aberta (fichajogo.js, ligarBolsa),
// para ela nunca gravar por cima um valor velho.
// Negócios (tabela negocios): os empreendimentos do Vesper. Cada cartão abre a página do negócio
// (negocio.js, #financas/negocio/<id>), com a equipe, os custos, o teste do fim do mês e os meses fechados.
// O quanto entrou e saiu de cada um é somado dos lançamentos do livro-caixa ligados a ele.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

import { parteCaixinhas } from './caixinhas.js?v=182';
import { parteDespesas } from './despesas.js?v=182';
import { criarPaginaNegocio, formularioNegocio, resumoNegocio } from './negocio.js?v=182';
import { perguntar } from './pergunta.js?v=182';

const MOEDAS = [['t', 'T$'], ['po', 'PO'], ['pp', 'PP'], ['pc', 'PC'], ['pl', 'PL']];
const SIGLA = Object.fromEntries(MOEDAS);
const NOME_MOEDA = { t: 'tibares', po: 'peças de ouro', pp: 'peças de prata', pc: 'peças de cobre', pl: 'peças de platina' };
// Na lista de negócios, os que estão funcionando vêm primeiro.
const SITUACOES = [['funcionando', 'Funcionando'], ['planejado', 'Planejado'], ['parado', 'Parado'], ['fechado', 'Fechado']];
const NOME_SITUACAO = Object.fromEntries(SITUACOES);
const ordemSituacao = s => SITUACOES.findIndex(([k]) => k === s);
const PARTES = [['livro', 'Livro-caixa'], ['negocios', 'Negócios'], ['caixinhas', 'Caixinhas'], ['despesas', 'Despesas']];

const num = v => Number(v) || 0;
// "2,5" e "1.234,50" (jeito brasileiro), "500.000" (milhar) e "2.5" valem.
function lerValor(texto) {
  let t = String(texto).trim().replace(/\s|T\$/gi, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return Math.round(Number(t) * 100) / 100;
}
const numero = n => num(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const redondo = n => Math.round(n * 100) / 100;
// Câmbio do jogo: 1 T$ = 10 PC = 1 PP = 0,2 PE = 0,1 PO = 0,01 PL (1 PE = T$ 5, 1 PO = T$ 10, 1 PL = T$ 100).
const EM_TIBAR = { t: 1, pc: 0.1, pp: 1, pe: 5, po: 10, pl: 100 };
const emTibar = (n, moeda) => redondo(num(n) * (EM_TIBAR[moeda] ?? 1));
// "Ver tudo em T$" (botão em cima da aba): tudo aparece e se digita em tibares. O banco e a bolsa continuam com as
// moedas de verdade: o que é digitado em T$ vira a moeda guardada (campoDinheiro) na hora de gravar.
const modo = { tibar: localStorage.getItem('fin-em-tibar') === '1' };
// Um campo de valor de algo guardado em `moeda`. No modo T$, mostra e lê em tibares e devolve o valor na moeda guardada.
// Quando o valor em T$ não fecha nas duas casas da moeda, ler() devolve NaN e erro() diz por quê.
function campoDinheiro(moeda) {
  const emT = modo.tibar && moeda !== 't';
  const mostrar = v => numero(emT ? emTibar(v, moeda) : v);
  return {
    sigla: emT ? 'T$' : SIGLA[moeda],
    mostrar,
    // original: o valor que já estava no campo; se o texto não mudou, volta ele mesmo, sem converter de novo.
    ler(texto, original = null) {
      if (original != null && String(texto).trim() === mostrar(original)) return num(original);
      const v = lerValor(texto);
      if (!emT) return v;
      const guardado = redondo(v / EM_TIBAR[moeda]);
      return Math.abs(guardado * EM_TIBAR[moeda] - v) < 1e-6 ? guardado : NaN;
    },
    erro: texto => (emT && lerValor(texto) > 0
      ? `Esse valor não fecha em ${SIGLA[moeda]}, a moeda guardada: use T$ de ${numero(EM_TIBAR[moeda] / 100)} em ${numero(EM_TIBAR[moeda] / 100)}.`
      : 'Escreva um valor maior que zero.'),
  };
}
// A bolsa da ficha vista pelas Finanças. No modo T$, ela é um dinheiro só: tem(moeda) conta todas as moedas juntas
// (na medida de `moeda`), e uma saída tira primeiro da moeda pedida e completa com as outras.
function bolsaDasFinancas(ficha) {
  if (!ficha) return null;
  const tem = moeda => {
    const b = ficha.ler();
    if (!modo.tibar) return num(b[moeda]);
    const total = MOEDAS.reduce((s, [k]) => s + num(b[k]) * EM_TIBAR[k], 0);
    return Math.round((total / EM_TIBAR[moeda]) * 1e4) / 1e4;
  };
  const mexer = (moeda, quanto) => {
    if (!modo.tibar || quanto >= 0) return ficha.mexer(moeda, quanto);
    const b = ficha.ler(), mudancas = {};
    let resto = -quanto * EM_TIBAR[moeda]; // o que falta tirar, em T$
    for (const k of [moeda, ...['t', 'pp', 'pc', 'po', 'pl'].filter(k => k !== moeda)]) {
      const tira = Math.min(num(b[k]), Math.floor((resto / EM_TIBAR[k]) * 100 + 1e-6) / 100);
      if (!(tira > 0)) continue;
      mudancas[k] = -tira;
      resto = Math.round((resto - tira * EM_TIBAR[k]) * 1e4) / 1e4;
    }
    // Se nem tudo junto deu, a moeda pedida fica negativa (quem chamou já perguntou).
    if (resto > 0) mudancas[moeda] = redondo((mudancas[moeda] || 0) - resto / EM_TIBAR[moeda]);
    return ficha.mexer(mudancas);
  };
  return { ...ficha, tem, mexer };
}
const dinheiro = (n, moeda) => (moeda === 't' ? `T$ ${numero(n)}`
  : modo.tibar ? `T$ ${numero(emTibar(n, moeda))}` : `${numero(n)} ${SIGLA[moeda] || moeda}`);
// [[moeda, valor], ...] em texto: "10 PO e T$ 500" (só o que não é zero); em T$, um total só.
const somaTexto = (pares, sep = ' e ') => {
  const com = pares.filter(([, v]) => num(v));
  if (!com.length) return '';
  if (modo.tibar) return dinheiro(redondo(com.reduce((s, [k, v]) => s + emTibar(v, k), 0)), 't');
  return com.map(([k, v]) => dinheiro(redondo(num(v)), k)).join(sep);
};
// "10 PO e T$ 500" (só as moedas que aparecem).
const somaPorMoeda = lista => {
  const total = new Map();
  for (const l of lista) total.set(l.moeda, (total.get(l.moeda) || 0) + num(l.valor));
  return somaTexto(MOEDAS.filter(([k]) => total.has(k)).map(([k]) => [k, total.get(k)]));
};
// Entradas menos saídas, moeda por moeda: [[moeda, saldo], ...]. Em T$, um saldo só, em tibares.
const resultadoPorMoeda = lista => {
  const total = new Map();
  for (const l of lista) total.set(l.moeda, (total.get(l.moeda) || 0) + (l.tipo === 'entrada' ? 1 : -1) * num(l.valor));
  const pares = MOEDAS.filter(([k]) => total.has(k)).map(([k]) => [k, redondo(total.get(k))]);
  return modo.tibar && pares.length ? [['t', redondo(pares.reduce((s, [k, v]) => s + emTibar(v, k), 0))]] : pares;
};
// Do mais novo para o mais velho; sem data vai para o fim.
const maisRecente = (a, b) => (a.ano == null) - (b.ano == null) || num(b.ano) - num(a.ano) || num(b.mes) - num(a.mes) || num(b.dia) - num(a.dia) || b.id - a.id;

// ctx: { h, painel, lista, negocios, meses, caixinhas, movimentos, despesas, pagamentos, api, apiNegocios, apiMeses,
//        apiCaixinhas, apiMov, apiDespesas, apiPagamentos, bolsa, pessoas, lugares, hoje, MESES }
// api: { carregar, adicionar, criar, mudar, remover } (a tabela financas); apiNegocios, apiMeses (negocios_meses),
// apiCaixinhas, apiMov, apiDespesas e apiPagamentos (despesas_pagamentos): { carregar, adicionar, mudar, remover }.
// Sem api, só mostra. bolsa: { ler, mexer, aoMudar, pericia }
// vindo da ficha (ou null, se a ficha não estiver no site). hoje(): o dia atual do calendário ({ ano, mes, dia }) ou null.
export function painelFinancas({ h, painel, lista, negocios: listaNegocios, meses: listaMeses = [], caixinhas = [], movimentos = [], despesas = [], pagamentos = [], api, apiNegocios, apiMeses, apiCaixinhas, apiMov, apiDespesas, apiPagamentos, bolsa: bolsaFicha, pessoas = [], lugares = [], hoje, MESES }) {
  const bolsa = bolsaDasFinancas(bolsaFicha);
  let itens = lista || [];
  let negocios = listaNegocios || [];
  let meses = listaMeses || [];
  // O bônus das perícias do Vesper, para o teste do mês dos negócios.
  const ficha = nome => { try { return bolsa?.pericia?.(nome) || null; } catch { return null; } };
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
    // As moedas ficam como estão na bolsa (são as de verdade); em T$, embaixo aparece quanto dá tudo junto.
    const total = somaTexto(MOEDAS.map(([k]) => [k, atual[k]]));
    moedasBolsa.replaceChildren(...MOEDAS.map(([k, r]) => h('div', { class: `fin-moeda${num(atual[k]) ? '' : ' zerada'}${num(atual[k]) < 0 ? ' negativa' : ''}`, title: modo.tibar && k !== 't' ? `${NOME_MOEDA[k]}: ${dinheiro(atual[k], k)}` : NOME_MOEDA[k] },
      h('span', { class: 'fin-moeda-sigla' }, r), h('strong', null, numero(atual[k])))),
      ...(modo.tibar ? [h('p', { class: 'fin-bolsa-total' }, 'Tudo junto: ', h('b', null, total || 'T$ 0'))] : []));
  }
  bolsa?.aoMudar(desenharBolsa);
  desenharBolsa();

  // ---- novo lançamento ----
  const chips = [['entrada', 'Entrada'], ['saida', 'Saída']].map(([id, rotulo]) =>
    h('button', { type: 'button', class: `chip fin-tipo-${id}`, 'data-tipo': id, onclick: () => { tipo = id; marcarTipo(); } }, rotulo));
  const valorEl = h('input', { type: 'text', inputmode: 'decimal', class: 'fin-valor', placeholder: '0', 'aria-label': 'Valor', autocomplete: 'off' });
  const moedaEl = h('select', { class: 'fin-select', 'aria-label': 'Moeda' }, MOEDAS.map(([k, r]) => h('option', { value: k }, r)));
  moedaEl.value = 'po';
  // No modo T$ não se escolhe a moeda: digita-se em T$ e o lançamento é guardado em PO.
  const siglaEl = h('span', { class: 'cx-sigla fin-sigla' }, 'T$');
  function mostrarMoeda() { moedaEl.hidden = modo.tibar; siglaEl.hidden = !modo.tibar; }
  mostrarMoeda();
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
      h('label', { class: 'fin-campo fin-campo-valor' }, h('span', null, 'Valor'), h('div', { class: 'fin-junto' }, siglaEl, valorEl, moedaEl)),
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
    const moeda = moedaEl.value, campoV = campoDinheiro(moeda);
    const valor = campoV.ler(valorEl.value);
    if (!(valor > 0)) { avisar(campoV.erro(valorEl.value)); valorEl.focus(); return; }
    const descricao = descEl.value.trim();
    if (!descricao) { avisar('Escreva o que foi.'); descEl.focus(); return; }
    const semData = diaEl.value === '' && anoEl.value === '';
    const dia = Number(diaEl.value), mes = Number(mesEl.value), ano = Number(anoEl.value);
    if (!semData && (!Number.isInteger(dia) || dia < 1 || dia > 30 || !Number.isInteger(ano))) {
      avisar('O dia vai de 1 a 30, e o ano precisa estar preenchido. Para lançar sem data, apague o dia e o ano.');
      diaEl.focus(); return;
    }
    const naBolsa = !!bolsa && naBolsaEl.checked;
    const muda = tipo === 'entrada' ? valor : -valor;
    if (naBolsa && tipo === 'saida') {
      const tem = bolsa.tem(moeda);
      if (tem + muda < 0 && !(await perguntar({
        titulo: 'A bolsa não tem tudo isso',
        texto: `A bolsa da ficha só tem ${dinheiro(tem, moeda)}. Lançando assim mesmo, ela fica com ${dinheiro(tem + muda, moeda)}.`,
        sim: 'Lançar mesmo assim',
      }))) return;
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
      aviso = r === true ? `Lançado. A bolsa agora tem ${dinheiro(bolsa.tem(moeda), moeda)}.`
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
    const efeito = !volta ? '' : !bolsa ? 'A ficha não está no site, então a bolsa não muda.'
      : volta > 0 ? `${dinheiro(volta, l.moeda)} voltam para a bolsa da ficha.` : `${dinheiro(-volta, l.moeda)} saem da bolsa da ficha.`;
    if (!(await perguntar({
      titulo: 'Apagar do livro-caixa?',
      texto: [`"${l.descricao}": ${l.tipo === 'entrada' ? 'entrada' : 'saída'} de ${dinheiro(l.valor, l.moeda)}.`, efeito],
      sim: 'Apagar', perigo: true, irreversivel: true,
    }))) return;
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
    // Se era o pagamento de uma despesa, ele sumiu junto (o banco apaga os dois): o caderno volta a mostrar a conta em aberto.
    parteDp?.recarregar();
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

  function formNovo() {
    return formularioNegocio({
      h, n: null, ficha, SITUACOES,
      aoSalvar: async campos => {
        const novo = await apiNegocios.criar(campos);
        editandoNegocio = null;
        statusNeg.textContent = 'Negócio guardado.';
        try { negocios = await apiNegocios.carregar(); } catch { /* a página abre com o que voltou */ }
        location.hash = `#financas/negocio/${novo.id}`;
        desenharNegocios();
      },
      aoCancelar: () => { editandoNegocio = null; statusNeg.textContent = ''; desenharNegocios(); },
    });
  }

  // Apagar o negócio (de dentro da página dele): os lançamentos ficam no livro-caixa, sem o negócio.
  async function apagarNegocio(n, quantos) {
    const aviso = quantos === 1 ? 'O lançamento dele continua no livro-caixa, só sem o negócio.'
      : quantos > 1 ? `Os ${quantos} lançamentos dele continuam no livro-caixa, só sem o negócio.` : '';
    if (!(await perguntar({
      titulo: `Apagar o negócio "${n.nome}"?`,
      texto: ['Os meses fechados dele também somem.', aviso],
      sim: 'Apagar', perigo: true, irreversivel: true,
    }))) return;
    executarNeg('Apagando…', () => apiNegocios.remover(n.id), 'Negócio apagado.').then(() => {
      if (!negocios.some(x => x.id === n.id)) { pagina.fechar(); location.hash = '#financas'; }
    });
  }

  // A página de cada negócio.
  const pagina = criarPaginaNegocio({
    h, apiNeg: api && apiNegocios, apiMeses: api && apiNegocios && apiMeses, apiFinancas: api, bolsa, ficha, hoje, MESES,
    SITUACOES, NOME_SITUACAO,
    util: { dinheiro, numero, lerValor, somaPorMoeda, resultadoPorMoeda, maisRecente },
    apagar: apagarNegocio,
    async recarregar({ livro = false, meses: tambemMeses = false }) {
      try {
        negocios = await apiNegocios.carregar();
        if (tambemMeses) meses = await apiMeses.carregar();
        if (livro) itens = await api.carregar();
      } catch (erro) { statusNeg.textContent = 'Não consegui recarregar: ' + erro.message; }
      opcoesNegocio(); desenharNegocios();
      if (livro) desenharLivro();
    },
  });
  let negocioAberto = null; // o id do negócio com a página aberta

  function cartaoNegocio(n) {
    const dele = itens.filter(l => Number(l.negocio_id) === Number(n.id));
    const resultado = resultadoPorMoeda(dele);
    const { c, sobre } = resumoNegocio(n, ficha);
    const T = v => dinheiro(Math.round(v * 10) / 10, 't');
    const chave = c.obra
      ? [['Atende', `${numero(c.atendimentos)} ${c.cat.varios}`], ['Custa', `${T(c.aPagar)} por mês`]]
      : [['CD', String(c.cd)], ['Bônus', c.bonus >= 0 ? `+${c.bonus}` : `−${-c.bonus}`], ['Lucro médio', `${c.media < 0 ? '− ' : ''}${T(Math.abs(c.media))}`]];
    const href = `#financas/negocio/${n.id}`;
    return h('article', { class: `neg-cartao neg-${n.situacao}${c.obra ? ' neg-obra' : ''}` },
      h('div', { class: 'neg-topo' },
        h('h3', null, h('a', { href, class: 'neg-link' }, n.nome)),
        h('span', { class: 'neg-selo' }, NOME_SITUACAO[n.situacao] || n.situacao)),
      h('p', { class: 'neg-sobre' }, sobre),
      (n.ramo || n.lugar) && h('p', { class: 'neg-meta' }, [n.ramo, n.lugar].filter(Boolean).join(' · ')),
      n.pessoas && h('p', { class: 'neg-pessoas' }, h('span', null, 'Sócios e quem cuida: '), n.pessoas),
      h('dl', { class: 'neg-chave' }, chave.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))),
      dele.length > 0 && h('p', { class: 'neg-resultado' }, 'No livro-caixa: ', resultado.map(([k, v], i) =>
        [i ? ', ' : '', h('b', { class: v > 0 ? 'fin-entrada' : v < 0 ? 'fin-saida' : '' }, `${v > 0 ? '+' : v < 0 ? '−' : ''}${dinheiro(Math.abs(v), k)}`)])),
      h('div', { class: 'neg-acoes' }, h('a', { href, class: 'neg-abrir', 'aria-label': `Abrir o negócio: ${n.nome}` }, 'Abrir →')));
  }

  function desenharNegocios() {
    const n = negocioAberto != null && negocios.find(x => Number(x.id) === Number(negocioAberto));
    topoNegocios.hidden = !!n;
    if (n) {
      listaNeg.replaceChildren(pagina.elemento);
      pagina.abrir(n, meses, itens);
      return;
    }
    const ordenados = negociosEmOrdem();
    listaNeg.replaceChildren(...[
      negocioAberto != null && h('p', { class: 'fin-sem-bolsa' }, 'Esse negócio não existe mais. ', h('a', { href: '#financas' }, '← Todos os negócios')),
      editandoNegocio === 'novo' && formNovo(),
      ordenados.length ? h('div', { class: 'neg-grade' }, ordenados.map(cartaoNegocio))
        : editandoNegocio !== 'novo' && h('p', { class: 'fin-sem-bolsa' }, 'Nenhum negócio ainda.'),
    ].filter(Boolean));
  }

  // ---- as duas subabas ----
  const parteLivro = h('div', { class: 'fin-parte' },
    h('div', { class: 'fin-bolsa' },
      h('div', { class: 'fin-bolsa-topo' }, h('h3', null, 'Na bolsa agora'), bolsa && h('a', { href: '#mecanica', class: 'fin-ver-ficha' }, 'ver na ficha')),
      moedasBolsa),
    formulario,
    h('div', { class: 'fin-caderno' }, h('p', { class: 'fin-caderno-titulo' }, 'Livro-caixa'), paginas));
  const topoNegocios = h('div', { class: 'neg-topo-parte' },
    h('p', { class: 'neg-intro' }, 'Cada negócio abre a própria página: equipe, custos, a CD do teste do mês e quanto rende com cada resultado do d20.'),
    apiNegocios && h('button', { type: 'button', class: 'botao', onclick: () => { editandoNegocio = 'novo'; statusNeg.textContent = ''; desenharNegocios(); } }, '+ Novo negócio'));
  const parteNegocios = h('div', { class: 'fin-parte' },
    topoNegocios, statusNeg, listaLugares, listaNeg);
  desenharNegocios();
  // Pagar com uma caixinha lança uma saída no livro-caixa: o livro e os negócios se redesenham.
  const parteCx = parteCaixinhas({
    h, lista: caixinhas, movimentos, api: api && apiCaixinhas, apiMov: api && apiMov, apiFinancas: api, bolsa, hoje, MESES,
    util: { MOEDAS, dinheiro, campoDinheiro, numero, num, somaTexto, emTibar, modo },
    aoMudarLivro: async () => { itens = await api.carregar(); desenharLivro(); desenharNegocios(); },
  });
  // Pagar uma despesa também lança uma saída no livro-caixa.
  const parteDp = parteDespesas({
    h, lista: despesas, pagamentos, api: api && apiDespesas, apiPag: api && apiPagamentos, apiFinancas: api, bolsa, hoje, MESES,
    util: { MOEDAS, dinheiro, campoDinheiro, somaTexto, emTibar, modo },
    aoMudarLivro: async () => { itens = await api.carregar(); desenharLivro(); desenharNegocios(); },
  });
  const botoesParte = PARTES.map(([id, rotulo]) => h('button', {
    type: 'button', class: 'chip', 'data-parte': id,
    onclick: () => {
      parte = id; sessionStorage.setItem('fin-parte', id);
      // Com a página de um negócio aberta, as subabas voltam para #financas (a lista).
      if (negocioAberto != null) { location.hash = '#financas'; return; }
      mostrarParte();
    },
  }, rotulo));
  // Ver tudo em T$: liga e desliga, e o site lembra da escolha.
  const botaoTibar = h('button', {
    type: 'button', class: 'chip fin-ver-tibar', 'aria-pressed': String(modo.tibar),
    title: 'Mostra e recebe todos os valores em tibares: 1 PO = T$ 10, 1 PP = T$ 1, 1 PC = T$ 0,1, 1 PL = T$ 100. As moedas guardadas continuam as mesmas.',
    onclick: () => {
      // O que já estava digitado no lançamento troca de moeda junto.
      const digitado = lerValor(valorEl.value);
      if (modo.tibar) { if (digitado > 0) valorEl.value = numero(redondo(digitado / EM_TIBAR[moedaEl.value])); }
      else { if (digitado > 0) valorEl.value = numero(emTibar(digitado, moedaEl.value)); moedaEl.value = 'po'; }
      modo.tibar = !modo.tibar;
      mostrarMoeda();
      localStorage.setItem('fin-em-tibar', modo.tibar ? '1' : '0');
      botaoTibar.setAttribute('aria-pressed', String(modo.tibar));
      desenharBolsa(); desenharLivro(); desenharNegocios(); parteCx.desenhar(); parteDp.desenhar();
    },
  }, 'Ver tudo em T$');
  function mostrarParte() {
    for (const b of botoesParte) b.setAttribute('aria-pressed', String(b.dataset.parte === parte));
    parteLivro.hidden = parte !== 'livro';
    parteNegocios.hidden = parte !== 'negocios';
    parteCx.elemento.hidden = parte !== 'caixinhas';
    if (parte === 'caixinhas') parteCx.aoMostrar();
    parteDp.elemento.hidden = parte !== 'despesas';
  }
  mostrarParte();

  const raizPainel = painel('financas', 'Finanças',
    'O dinheiro do Vesper: o livro-caixa, anotado como ele aprendeu na loja do pai, os negócios dele, as caixinhas e as despesas do mês.',
    h('div', { class: 'fin-partes-linha' },
      h('nav', { class: 'fin-partes', 'aria-label': 'Partes de Finanças' }, botoesParte),
      botaoTibar),
    parteLivro, parteNegocios, parteCx.elemento, parteDp.elemento);
  // Chamado pela rota (render.js): #financas/negocio/3 abre a página do negócio 3; #financas volta à lista.
  raizPainel.abrirRota = (alvo, sub) => {
    const id = alvo === 'negocio' && /^\d+$/.test(sub || '') ? Number(sub) : null;
    if (id == null && negocioAberto == null) return;
    negocioAberto = id;
    if (id == null) pagina.fechar();
    else { parte = 'negocios'; sessionStorage.setItem('fin-parte', 'negocios'); editandoNegocio = null; statusNeg.textContent = ''; }
    mostrarParte();
    desenharNegocios();
  };
  return raizPainel;
}
