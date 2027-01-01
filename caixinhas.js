// Subaba Caixinhas (aba Finanças): o dinheiro separado para cada coisa.
// Tabelas caixinhas (nome, moeda, meta, notas, ordem) e caixinhas_mov (guardar, tirar ou gastar, com o dia do calendário).
// O saldo de cada caixinha é a soma dos movimentos dela. Guardar tira as moedas da bolsa da ficha e tirar devolve
// (pela alça da própria ficha, fichajogo.js ligarBolsa). Gastar paga algo direto com o dinheiro da caixinha: vira uma
// saída no livro-caixa, fora da bolsa. Desfazer um movimento desfaz o que ele fez.
// Cada caixinha mostra uma foto de verdade que muda com o quanto ela tem (fotos da Unsplash, licença livre,
// carregadas de lá). Todo texto vindo do banco entra como texto puro.

import { perguntar } from './pergunta.js?v=179';

const FOTO = id => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=720&h=540&q=70`;
// Da caixinha vazia ao tesouro.
const ETAPAS = [
  { nome: 'Vazia', foto: 'photo-1705584287412-23c0a5a6d2d5' },             // pote de barro, fechado
  { nome: 'Primeiras moedas', foto: 'photo-1772658749022-c06050a2f06d' },  // uma moeda antiga sobre tábuas
  { nome: 'Uma bolsinha', foto: 'photo-1669893903189-2c981358e1d0' },      // bolsinha de couro
  { nome: 'Um bom monte', foto: 'photo-1784200703096-cab5e92ab82e' },      // moedas antigas de prata
  { nome: 'Tesouro', foto: 'photo-1768429670472-c37090eb7e37' },           // ouro antigo entre cacos de pote
];
// Com meta, a etapa vem da parte da meta já guardada. Sem meta, do valor contado em PO (20, 100 e 500 PO), com a
// câmbio do jogo (1 T$ = 10 PC = 1 PP = 0,2 PE = 0,1 PO = 0,01 PL).
const EM_PO = { pl: 10, po: 1, pe: 0.5, t: 0.1, pp: 0.1, pc: 0.01 };
function etapaDe(saldo, c) {
  if (!(saldo > 0)) return 0;
  const meta = Number(c.meta);
  if (meta > 0) { const p = saldo / meta; return p >= 1 ? 4 : p >= 0.6 ? 3 : p >= 0.25 ? 2 : 1; }
  const po = saldo * (EM_PO[c.moeda] ?? 1);
  return po >= 500 ? 4 : po >= 100 ? 3 : po >= 20 ? 2 : 1;
}
const VERBO = { guardar: 'Guardou', tirar: 'Tirou', gastar: 'Pagou' };
const BOTOES = [['guardar', 'Guardar'], ['tirar', 'Tirar'], ['gastar', 'Pagar com ela']];
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ctx: { h, lista, movimentos, api, apiMov, apiFinancas, bolsa, hoje, MESES, util, aoMudarLivro }
// api/apiMov: { carregar, adicionar, mudar, remover } das tabelas caixinhas e caixinhas_mov; apiFinancas: a do
// livro-caixa (com criar, que devolve a linha criada). Sem elas, só mostra. aoMudarLivro(): recarrega o livro-caixa.
// Devolve { elemento, aoMostrar, desenhar } (desenhar: quando muda o "Ver tudo em T$").
export function parteCaixinhas({ h, lista, movimentos, api, apiMov, apiFinancas, bolsa, hoje, MESES, util, aoMudarLivro }) {
  const { MOEDAS, dinheiro, campoDinheiro, numero, num, somaTexto, emTibar, modo } = util;
  const SIGLA = Object.fromEntries(MOEDAS);
  const pode = !!(api && apiMov && apiFinancas);
  let caixas = lista || [];
  let movs = movimentos || [];
  let editando = null; // o id da caixinha em edição, 'nova' ou null
  let acao = null;     // { id, tipo }: a caixinha com o formulário de guardar, tirar ou pagar aberto
  let efeito = null;   // { id, tipo: 'entrou' | 'saiu', de, etapaDe }: a caixinha que acabou de mudar (para animar)
  let editandoMov = null;          // o id do movimento do histórico em edição
  const historicoTodo = new Set(); // caixinhas com o histórico inteiro aberto
  let ocupado = false;

  const redondo = n => Math.round(n * 100) / 100;
  const nomeMes = m => MESES[m - 1]?.[0] || `Mês ${m}`;
  const quando = m => (m.dia ? `${m.dia} de ${nomeMes(m.mes)}` : 'sem data');
  const maisRecente = (a, b) => (a.ano == null) - (b.ano == null) || num(b.ano) - num(a.ano) || num(b.mes) - num(a.mes) || num(b.dia) - num(a.dia) || b.id - a.id;
  const emOrdem = () => [...caixas].sort((a, b) => num(a.ordem) - num(b.ordem) || a.id - b.id);
  const movsDe = c => movs.filter(m => Number(m.caixinha_id) === Number(c.id));
  const saldoDe = c => redondo(movsDe(c).reduce((s, m) => s + (m.tipo === 'guardar' ? 1 : -1) * num(m.valor), 0));
  const status = h('p', { class: 'fin-status', role: 'status' });
  const avisar = texto => { status.textContent = texto; };

  // ---- em cima: quanto está guardado e quanto está na bolsa ----
  const resumo = h('div', { class: 'cx-resumo' });
  function desenharResumo() {
    const total = new Map();
    for (const c of caixas) total.set(c.moeda, (total.get(c.moeda) || 0) + saldoDe(c));
    const guardado = somaTexto(MOEDAS.filter(([k]) => total.get(k) > 0).map(([k]) => [k, total.get(k)])) || 'nada ainda';
    const b = bolsa?.ler();
    const naBolsa = b && (somaTexto(MOEDAS.map(([k]) => [k, b[k]]), ', ') || 'vazia');
    resumo.replaceChildren(
      h('p', null, h('span', null, 'Guardado nas caixinhas'), h('strong', null, guardado)),
      naBolsa && h('p', null, h('span', null, 'Na bolsa da ficha'), h('strong', null, naBolsa)));
  }
  bolsa?.aoMudar(() => desenharResumo());

  // O número sobe (ou desce) até o saldo novo.
  function contar(el, de, para) {
    if (semMovimento() || de === para) { el.textContent = numero(para); return; }
    const inicio = performance.now(), dura = 900;
    const passo = agora => {
      const t = Math.min(1, (agora - inicio) / dura);
      el.textContent = numero(redondo(de + (para - de) * (1 - (1 - t) ** 3)));
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  // ---- guardar, tirar e pagar ----
  function formAcao(c, saldo) {
    const t = acao.tipo;
    const campoV = campoDinheiro(c.moeda); // no modo T$, digita-se em T$ e guarda-se na moeda da caixinha
    const valorEl = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0', 'aria-label': 'Valor', autocomplete: 'off' });
    const descEl = h('input', {
      type: 'text', maxlength: 300, autocomplete: 'off',
      'aria-label': t === 'gastar' ? 'O que foi pago' : 'Anotação',
      placeholder: t === 'gastar' ? 'O que foi pago (ex.: tijolos para o hospital)' : 'Anotação (se quiser)',
    });
    const msg = h('p', { class: 'cx-msg', role: 'status' });
    const dica = t === 'gastar' ? `Sai da caixinha (tem ${dinheiro(saldo, c.moeda)}) e vira uma saída no livro-caixa, sem mexer na bolsa.`
      : !bolsa ? 'A ficha não está no site, então a bolsa não muda.'
      : t === 'guardar' ? `Sai da bolsa da ficha (lá tem ${dinheiro(bolsa.tem(c.moeda), c.moeda)}).`
      : `Volta para a bolsa da ficha (a caixinha tem ${dinheiro(saldo, c.moeda)}).`;
    const cancelar = () => { acao = null; avisar(''); desenhar(); };
    const confirmar = () => executarAcao(c, t, saldo, campoV, valorEl, descEl, msg);
    const caixa = h('div', { class: 'cx-acao' },
      h('div', { class: 'fin-junto' }, valorEl, h('span', { class: 'cx-sigla' }, campoV.sigla)),
      descEl,
      h('p', { class: 'cx-dica' }, dica),
      msg,
      h('div', { class: 'cx-acao-fim' },
        h('button', { type: 'button', class: 'discreto', onclick: cancelar }, 'Cancelar'),
        h('button', { type: 'button', class: 'botao', onclick: confirmar }, t === 'guardar' ? 'Guardar' : t === 'tirar' ? 'Tirar' : 'Pagar')));
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); cancelar(); }
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); confirmar(); }
    });
    requestAnimationFrame(() => valorEl.focus({ preventScroll: true }));
    return caixa;
  }

  async function executarAcao(c, t, saldo, campoV, valorEl, descEl, msg) {
    if (ocupado) return;
    const valor = campoV.ler(valorEl.value);
    if (!(valor > 0)) { msg.textContent = campoV.erro(valorEl.value); valorEl.focus(); return; }
    const descricao = descEl.value.trim();
    if (t === 'gastar' && !descricao) { msg.textContent = 'Escreva o que foi pago.'; descEl.focus(); return; }
    if (t !== 'guardar' && valor > saldo) { msg.textContent = `A caixinha só tem ${dinheiro(saldo, c.moeda)}.`; valorEl.focus(); return; }
    if (t === 'guardar' && bolsa) {
      const tem = bolsa.tem(c.moeda);
      if (tem < valor && !(await perguntar({
        titulo: 'A bolsa não tem tudo isso',
        texto: `A bolsa da ficha só tem ${dinheiro(tem, c.moeda)}. Guardando ${dinheiro(valor, c.moeda)} assim mesmo, ela fica com ${dinheiro(redondo(tem - valor), c.moeda)}.`,
        sim: 'Guardar mesmo assim',
      }))) return;
    }
    const d = hoje?.() || null;
    const data = d ? { ano: d.ano, mes: d.mes, dia: d.dia } : { ano: null, mes: null, dia: null };
    ocupado = true;
    msg.textContent = t === 'guardar' ? 'Guardando…' : t === 'tirar' ? 'Tirando…' : 'Pagando…';
    let financaId = null;
    try {
      if (t === 'gastar') {
        const linha = await apiFinancas.criar({
          tipo: 'saida', valor, moeda: c.moeda, descricao: `${descricao} (caixinha ${c.nome})`, quem: null, na_bolsa: false, negocio_id: null, ...data,
        });
        financaId = linha.id;
      }
      await apiMov.adicionar({ caixinha_id: c.id, tipo: t, valor, descricao: descricao || null, na_bolsa: t !== 'gastar' && !!bolsa, financa_id: financaId, ...data });
    } catch (erro) {
      // Se o pagamento entrou no livro e a caixinha não registrou, tira do livro de novo.
      if (financaId) { try { await apiFinancas.remover(financaId); } catch { /* fica no livro; o aviso abaixo basta */ } }
      msg.textContent = 'Não deu certo: ' + erro.message;
      ocupado = false; return;
    }
    let aviso = t === 'guardar' ? `Guardado em "${c.nome}".` : t === 'tirar' ? `Tirado de "${c.nome}".` : `Pago com "${c.nome}" e anotado no livro-caixa.`;
    if (t !== 'gastar' && bolsa) {
      const r = await bolsa.mexer(c.moeda, t === 'guardar' ? -valor : valor);
      if (r !== true) aviso += ` Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    await recarregar(t === 'gastar', erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    acao = null;
    efeito = { id: c.id, tipo: t === 'guardar' ? 'entrou' : 'saiu', de: saldo, etapaDe: etapaDe(saldo, c) };
    ocupado = false;
    desenhar(); efeito = null;
    avisar(aviso);
  }

  async function desfazer(c, m) {
    if (ocupado) return;
    const saldo = saldoDe(c);
    const v = dinheiro(m.valor, c.moeda);
    if (m.tipo === 'guardar' && saldo - num(m.valor) < 0) {
      avisar(`Não dá para desfazer: "${c.nome}" ficaria negativa, porque esse dinheiro já saiu dela.`); return;
    }
    const efeitoTexto = m.tipo === 'gastar' ? `O pagamento sai do livro-caixa e ${v} voltam para a caixinha.`
      : !m.na_bolsa ? '' : !bolsa ? 'A ficha não está no site, então a bolsa não muda.'
      : m.tipo === 'guardar' ? `${v} voltam para a bolsa da ficha.` : `${v} saem da bolsa da ficha e voltam para a caixinha.`;
    if (!(await perguntar({
      titulo: 'Desfazer este movimento?',
      texto: [`${VERBO[m.tipo]} ${v}${m.descricao ? ` (${m.descricao})` : ''} em "${c.nome}".`, efeitoTexto],
      sim: 'Desfazer', perigo: true,
    }))) return;
    ocupado = true; avisar('Desfazendo…');
    try { await apiMov.remover(m.id); }
    catch (erro) { avisar('Não desfez: ' + erro.message); ocupado = false; return; }
    let aviso = 'Desfeito.';
    if (m.tipo === 'gastar' && m.financa_id) {
      try { await apiFinancas.remover(m.financa_id); }
      catch (erro) { aviso = `Desfeito na caixinha, mas o pagamento continua no livro-caixa (${erro.message}). Apague por lá.`; }
    }
    if (m.tipo !== 'gastar' && m.na_bolsa && bolsa) {
      const r = await bolsa.mexer(c.moeda, m.tipo === 'guardar' ? num(m.valor) : -num(m.valor));
      if (r !== true) aviso += ` Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    await recarregar(m.tipo === 'gastar', erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    efeito = { id: c.id, tipo: m.tipo === 'guardar' ? 'saiu' : 'entrou', de: saldo, etapaDe: etapaDe(saldo, c) };
    ocupado = false;
    desenhar(); efeito = null;
    avisar(aviso);
  }

  // ---- editar um movimento do histórico (valor, anotação e dia) ----
  // Mudar o valor acerta a diferença na bolsa da ficha (se o movimento mexeu nela) e, num pagamento,
  // também o lançamento do livro-caixa.
  function formMov(c, m) {
    const campoV = campoDinheiro(c.moeda);
    const valorEl = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Valor', autocomplete: 'off' });
    const descEl = h('input', {
      type: 'text', maxlength: 300, autocomplete: 'off', 'aria-label': m.tipo === 'gastar' ? 'O que foi pago' : 'Anotação',
      placeholder: m.tipo === 'gastar' ? 'O que foi pago' : 'Anotação (se quiser)',
    });
    const diaEl = h('input', { type: 'number', min: 1, max: 30, class: 'cx-dia', 'aria-label': 'Dia' });
    const mesEl = h('select', { class: 'fin-select', 'aria-label': 'Mês' }, MESES.map(([nome], i) => h('option', { value: i + 1 }, nome)));
    const anoEl = h('input', { type: 'number', class: 'cx-ano', 'aria-label': 'Ano' });
    valorEl.value = campoV.mostrar(m.valor); descEl.value = m.descricao || '';
    diaEl.value = m.dia ?? ''; mesEl.value = String(m.mes || hoje?.()?.mes || 1); anoEl.value = m.ano ?? '';
    const msg = h('p', { class: 'cx-msg', role: 'status' });
    const cancelar = () => { editandoMov = null; avisar(''); desenhar(); };
    const salvar = () => salvarMov(c, m, { campoV, valorEl, descEl, diaEl, mesEl, anoEl, msg });
    const caixa = h('li', { class: 'cx-mov-edicao' }, h('div', { class: 'cx-acao' },
      h('p', { class: 'cx-dica' }, `Editar: ${VERBO[m.tipo].toLowerCase()} ${dinheiro(m.valor, c.moeda)}`),
      h('div', { class: 'fin-junto' }, valorEl, h('span', { class: 'cx-sigla' }, campoV.sigla)),
      descEl,
      h('div', { class: 'fin-junto' }, diaEl, mesEl, anoEl),
      msg,
      h('div', { class: 'cx-acao-fim' },
        h('button', { type: 'button', class: 'discreto', onclick: cancelar }, 'Cancelar'),
        h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar'))));
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); cancelar(); }
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); salvar(); }
    });
    requestAnimationFrame(() => valorEl.focus({ preventScroll: true }));
    return caixa;
  }

  async function salvarMov(c, m, { campoV, valorEl, descEl, diaEl, mesEl, anoEl, msg }) {
    if (ocupado) return;
    const valor = campoV.ler(valorEl.value, m.valor);
    if (!(valor > 0)) { msg.textContent = campoV.erro(valorEl.value); valorEl.focus(); return; }
    const descricao = descEl.value.trim();
    if (m.tipo === 'gastar' && !descricao) { msg.textContent = 'Escreva o que foi pago.'; descEl.focus(); return; }
    const semData = diaEl.value === '' && anoEl.value === '';
    const dia = Number(diaEl.value), mes = Number(mesEl.value), ano = Number(anoEl.value);
    if (!semData && (diaEl.value === '' || !Number.isInteger(dia) || dia < 1 || dia > 30 || anoEl.value === '' || !Number.isInteger(ano))) {
      msg.textContent = 'O dia vai de 1 a 30, e o ano precisa estar preenchido. Para deixar sem data, apague o dia e o ano.';
      diaEl.focus(); return;
    }
    const data = semData ? { ano: null, mes: null, dia: null } : { ano, mes, dia };
    const saldo = saldoDe(c);
    const diferenca = redondo(valor - num(m.valor));
    const novoSaldo = redondo(saldo + (m.tipo === 'guardar' ? diferenca : -diferenca));
    if (novoSaldo < 0) { msg.textContent = `Assim a caixinha ficaria com ${dinheiro(novoSaldo, c.moeda)}: o dinheiro já saiu dela.`; valorEl.focus(); return; }
    const mexeBolsa = m.tipo !== 'gastar' && m.na_bolsa && !!bolsa && diferenca !== 0;
    if (mexeBolsa && m.tipo === 'guardar') {
      const tem = bolsa.tem(c.moeda);
      if (tem - diferenca < 0 && !(await perguntar({
        titulo: 'A bolsa não tem tudo isso',
        texto: `A bolsa da ficha só tem ${dinheiro(tem, c.moeda)}. Salvando assim mesmo, ela fica com ${dinheiro(redondo(tem - diferenca), c.moeda)}.`,
        sim: 'Salvar mesmo assim',
      }))) return;
    }
    ocupado = true; msg.textContent = 'Salvando…';
    try { await apiMov.mudar(m.id, { valor, descricao: descricao || null, ...data }); }
    catch (erro) { msg.textContent = 'Não salvou: ' + erro.message; ocupado = false; return; }
    let aviso = 'Movimento editado.';
    if (m.tipo === 'gastar' && m.financa_id) {
      try { await apiFinancas.mudar(m.financa_id, { valor, descricao: `${descricao} (caixinha ${c.nome})`, ...data }); }
      catch (erro) { aviso = `Editado na caixinha, mas o livro-caixa não mudou (${erro.message}). Confira por lá.`; }
    }
    if (mexeBolsa) {
      const r = await bolsa.mexer(c.moeda, m.tipo === 'guardar' ? -diferenca : diferenca);
      if (r !== true) aviso += ` Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    await recarregar(m.tipo === 'gastar', erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    editandoMov = null;
    efeito = diferenca ? { id: c.id, tipo: novoSaldo > saldo ? 'entrou' : 'saiu', de: saldo, etapaDe: etapaDe(saldo, c) } : null;
    ocupado = false;
    desenhar(); efeito = null;
    avisar(aviso);
  }

  async function recarregar(livroTambem, seErro) {
    try { movs = await apiMov.carregar(); } catch (erro) { seErro(erro); }
    if (livroTambem) { try { await aoMudarLivro?.(); } catch (erro) { seErro(erro); } }
  }

  // ---- criar, editar e apagar caixinhas ----
  async function executar(texto, fazer, feito, depois) {
    if (ocupado) return;
    ocupado = true; avisar(texto);
    try { await fazer(); }
    catch (erro) { avisar('Não deu certo: ' + erro.message); ocupado = false; return; }
    editando = null;
    let aviso = feito;
    try { await depois?.(); } catch (erro) { aviso += ` Mas a ficha não salvou (${erro?.message || 'erro'}). Confira o dinheiro na aba Ficha.`; }
    try { caixas = await api.carregar(); movs = await apiMov.carregar(); }
    catch (erro) { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; }
    ocupado = false;
    desenhar(); avisar(aviso);
  }

  function formCaixinha(c) {
    const campo = (rotulo, el, classe = '') => h('label', { class: `fin-campo ${classe}` }, h('span', null, rotulo), el);
    const temMovimento = !!c && movsDe(c).length > 0;
    const nomeEl = h('input', { type: 'text', maxlength: 120, 'aria-label': 'Nome da caixinha', autocomplete: 'off' });
    const moedaEl = h('select', { class: 'fin-select', 'aria-label': 'Moeda', disabled: temMovimento || null,
      title: temMovimento ? 'A moeda não muda depois que a caixinha já tem movimentos.' : null }, MOEDAS.map(([k, r]) => h('option', { value: k }, r)));
    const metaEl = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Sem meta', 'aria-label': 'Meta', autocomplete: 'off' });
    const notasEl = h('textarea', { rows: 2, maxlength: 1000, class: 'neg-notas-campo', 'aria-label': 'Anotações' });
    nomeEl.value = c?.nome || ''; moedaEl.value = c?.moeda || 'po';
    // No modo T$, a meta se escreve em T$ e a caixinha nova fica guardada em PO, sem escolher moeda.
    const emT = modo.tibar;
    const campoMeta = () => campoDinheiro(moedaEl.value);
    metaEl.value = c?.meta ? campoMeta().mostrar(c.meta) : ''; notasEl.value = c?.notas || '';
    const cancelar = () => { editando = null; avisar(''); desenhar(); };
    const salvar = () => {
      const nome = nomeEl.value.trim();
      if (!nome) { avisar('Escreva o nome da caixinha.'); nomeEl.focus(); return; }
      const meta = metaEl.value.trim() ? campoMeta().ler(metaEl.value, c?.meta && moedaEl.value === c.moeda ? c.meta : null) : null;
      if (meta !== null && !(meta > 0)) { avisar(`Meta: ${campoMeta().erro(metaEl.value)} Também pode ficar em branco.`); metaEl.focus(); return; }
      const campos = { nome, moeda: moedaEl.value, meta, notas: notasEl.value.trim() || null };
      if (c) executar('Salvando…', () => api.mudar(c.id, campos), 'Caixinha salva.');
      else executar('Criando…', () => api.adicionar({ ...campos, ordem: Math.max(0, ...caixas.map(x => num(x.ordem))) + 1 }), 'Caixinha criada.');
    };
    const caixa = h('div', { class: 'bloco neg-form cx-form' },
      h('h3', null, c ? `Editar: ${c.nome}` : 'Nova caixinha'),
      h('div', { class: 'fin-campos' },
        campo('Nome', nomeEl), !emT && campo('Moeda', moedaEl), campo(emT ? 'Meta em T$ (se quiser)' : 'Meta (se quiser)', metaEl), campo('Anotações', notasEl, 'neg-largo')),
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

  async function apagar(c) {
    const saldo = saldoDe(c);
    const pagos = movsDe(c).some(m => m.tipo === 'gastar');
    const partes = [
      saldo > 0 && (bolsa ? `Os ${dinheiro(saldo, c.moeda)} guardados nela voltam para a bolsa da ficha.`
        : `Ela ainda tem ${dinheiro(saldo, c.moeda)}, e a ficha não está no site para recebê-los.`),
      pagos && 'Os pagamentos feitos com ela continuam no livro-caixa.',
    ];
    if (!(await perguntar({ titulo: `Apagar a caixinha "${c.nome}"?`, texto: partes, sim: 'Apagar', perigo: true, irreversivel: true }))) return;
    executar('Apagando…', () => api.remover(c.id), 'Caixinha apagada.', async () => {
      if (saldo > 0 && bolsa) { const r = await bolsa.mexer(c.moeda, saldo); if (r !== true) throw r; }
    });
  }

  // ---- o cartão de cada caixinha ----
  function cartao(c) {
    if (editando === c.id) return formCaixinha(c);
    const saldo = saldoDe(c);
    const etapa = etapaDe(saldo, c);
    const anim = efeito?.id === c.id ? efeito : null;
    const trocou = !!anim && anim.etapaDe !== etapa;
    // Em "Ver tudo em T$", o saldo aparece convertido em tibares.
    const emT = modo?.tibar && c.moeda !== 't';
    const mostra = v => (emT ? emTibar(v, c.moeda) : v);
    const numeroEl = h('strong', null, numero(mostra(anim ? anim.de : saldo)));
    if (anim) requestAnimationFrame(() => contar(numeroEl, mostra(anim.de), mostra(saldo)));
    const meta = num(c.meta);
    const pct = meta > 0 ? Math.round((saldo / meta) * 100) : 0;
    const todos = [...movsDe(c)].sort(maisRecente);
    const tudoAberto = historicoTodo.has(c.id) || todos.slice(4).some(m => m.id === editandoMov);
    const recentes = tudoAberto ? todos : todos.slice(0, 4);
    const alternarHistorico = () => {
      if (historicoTodo.has(c.id)) historicoTodo.delete(c.id); else historicoTodo.add(c.id);
      editandoMov = null; desenhar();
    };
    return h('article', { class: `cx-cartao cx-etapa-${etapa}${anim ? ` cx-${anim.tipo}` : ''}` },
      h('div', { class: 'cx-foto' },
        h('div', { class: 'cx-quadro' },
          h('img', { class: 'cx-img', src: FOTO(ETAPAS[trocou ? anim.etapaDe : etapa].foto), alt: '', decoding: 'async', loading: 'lazy' }),
          trocou && h('img', { class: 'cx-img cx-chega', src: FOTO(ETAPAS[etapa].foto), alt: '', decoding: 'async' })),
        h('span', { class: 'cx-luz', 'aria-hidden': 'true' }),
        h('span', { class: 'cx-etapa-nome' }, ETAPAS[etapa].nome)),
      h('div', { class: 'cx-corpo' },
        h('div', { class: 'cx-topo' },
          h('h3', null, c.nome),
          pode && h('span', { class: 'cx-editar' },
            h('button', { type: 'button', class: 'discreto', title: 'Editar', 'aria-label': `Editar a caixinha: ${c.nome}`,
              onclick: () => { editando = c.id; acao = null; editandoMov = null; avisar(''); desenhar(); } }, '✎'),
            h('button', { type: 'button', class: 'discreto', title: 'Apagar', 'aria-label': `Apagar a caixinha: ${c.nome}`, onclick: () => apagar(c) }, '×'))),
        h('p', { class: 'cx-saldo' },
          (c.moeda === 't' || emT) && h('span', { class: 'cx-sigla' }, 'T$ '), numeroEl, c.moeda !== 't' && !emT && h('span', { class: 'cx-sigla' }, ` ${SIGLA[c.moeda]}`)),
        emT && h('p', { class: 'cx-original' }, `guardado em ${SIGLA[c.moeda]}: ${numero(saldo)} ${SIGLA[c.moeda]}`),
        meta > 0 && h('div', { class: 'cx-meta' },
          h('div', { class: 'cx-barra', role: 'progressbar', 'aria-label': 'Parte da meta já guardada', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.min(100, pct) },
            h('i', { style: `width: ${Math.min(100, Math.max(0, pct))}%` })),
          h('p', null, saldo >= meta ? `Meta de ${dinheiro(meta, c.moeda)} alcançada.`
            : `${pct}% de ${dinheiro(meta, c.moeda)}. Faltam ${dinheiro(redondo(meta - saldo), c.moeda)}.`)),
        c.notas && h('p', { class: 'cx-notas' }, c.notas),
        pode && h('div', { class: 'cx-botoes' }, BOTOES.map(([t, rotulo]) => h('button', {
          type: 'button', class: `chip cx-b-${t}`, 'aria-pressed': String(acao?.id === c.id && acao.tipo === t),
          onclick: () => { acao = acao?.id === c.id && acao.tipo === t ? null : { id: c.id, tipo: t }; editando = null; editandoMov = null; avisar(''); desenhar(); },
        }, rotulo))),
        pode && acao?.id === c.id && formAcao(c, saldo),
        recentes.length ? h('ul', { class: 'cx-historico' }, recentes.map(m => (pode && editandoMov === m.id ? formMov(c, m) : h('li', null,
          h('span', { class: 'cx-h-texto', title: m.descricao || '' }, `${quando(m)} · ${VERBO[m.tipo]}${m.descricao ? ` · ${m.descricao}` : ''}`),
          h('span', { class: `cx-h-valor cx-h-${m.tipo}` }, `${m.tipo === 'guardar' ? '+' : '−'} ${dinheiro(m.valor, c.moeda)}`),
          pode && h('button', { type: 'button', class: 'discreto cx-desfazer', title: 'Editar',
            'aria-label': `Editar: ${VERBO[m.tipo]} ${dinheiro(m.valor, c.moeda)} em ${c.nome}`,
            onclick: () => { editandoMov = m.id; acao = null; avisar(''); desenhar(); } }, '✎'),
          pode && h('button', { type: 'button', class: 'discreto cx-desfazer', title: 'Desfazer',
            'aria-label': `Desfazer: ${VERBO[m.tipo]} ${dinheiro(m.valor, c.moeda)} em ${c.nome}`, onclick: () => desfazer(c, m) }, '×')))))
          : h('p', { class: 'cx-vazio' }, 'Nada guardado ainda.'),
        todos.length > 4 && h('button', { type: 'button', class: 'discreto cx-ver-tudo', onclick: alternarHistorico },
          tudoAberto ? 'Mostrar só os últimos' : `Ver o histórico todo (${todos.length})`)));
  }

  const grade = h('div', { class: 'cx-grade' });
  function desenhar() {
    desenharResumo();
    const ordenadas = emOrdem();
    const itens = [editando === 'nova' && formCaixinha(null), ...ordenadas.map(cartao)].filter(Boolean);
    grade.replaceChildren(...(itens.length ? itens : [h('p', { class: 'fin-sem-bolsa' }, 'Nenhuma caixinha ainda.')]));
  }
  desenhar();

  // As fotos das outras etapas já ficam carregadas quando a subaba abre, para a troca ser na hora.
  let preCarregou = false;
  function aoMostrar() {
    if (preCarregou) return;
    preCarregou = true;
    for (const e of ETAPAS) { const img = new Image(); img.decoding = 'async'; img.src = FOTO(e.foto); }
  }

  const elemento = h('div', { class: 'fin-parte cx-parte' },
    h('div', { class: 'neg-topo-parte' },
      h('p', { class: 'neg-intro' }, 'O dinheiro separado para cada coisa. Guardar tira as moedas da bolsa da ficha e tirar devolve; pagar com a caixinha vira uma saída no livro-caixa.'),
      pode && h('button', { type: 'button', class: 'botao', onclick: () => { editando = 'nova'; acao = null; avisar(''); desenhar(); } }, '+ Nova caixinha')),
    resumo, status, grade);
  return { elemento, aoMostrar, desenhar };
}
