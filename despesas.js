// Subaba Despesas (aba Finanças): as contas que voltam todo mês, num caderno de espiral aberto em duas páginas.
// À esquerda, as contas do mês (com o botão Pagar); à direita, o registro de cada pagamento, com o dia, e o mês a mês.
// Tabela despesas: nome, valor, moeda, o dia em que vence, o mês em que começa a contar e se está pausada.
// Tabela despesas_pagamentos: cada conta paga, com o mês que ela cobre, o dia em que foi paga e o lançamento que fez
// no livro-caixa. Pagar tira as moedas da bolsa da ficha (pela alça da própria ficha, fichajogo.js ligarBolsa) e
// lança a saída no livro-caixa; desfazer apaga o lançamento e devolve as moedas. Apagar o lançamento no livro-caixa
// também desfaz o pagamento (o banco apaga os dois juntos). Todo texto vindo do banco entra como texto puro.

import { perguntar } from './pergunta.js?v=176';

const num = v => Number(v) || 0;
const redondo = n => Math.round(n * 100) / 100;
const chave = m => num(m.ano) * 12 + num(m.mes) - 1;
const deChave = k => ({ ano: Math.floor(k / 12), mes: (k % 12) + 1 });
const maisRecente = (a, b) => (a.ano == null) - (b.ano == null) || num(b.ano) - num(a.ano) || num(b.mes) - num(a.mes) || num(b.dia) - num(a.dia) || b.id - a.id;
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ctx: { h, lista, pagamentos, api, apiPag, apiFinancas, bolsa, hoje, MESES, util, aoMudarLivro }
// api/apiPag: { carregar, adicionar, mudar, remover } das tabelas despesas e despesas_pagamentos; apiFinancas: a do
// livro-caixa (com criar, que devolve a linha criada). Sem elas, só mostra. aoMudarLivro(): recarrega o livro-caixa.
// Devolve { elemento, recarregar } (recarregar: depois que o livro-caixa apagou um lançamento).
export function parteDespesas({ h, lista, pagamentos, api, apiPag, apiFinancas, bolsa, hoje, MESES, util, aoMudarLivro }) {
  const { MOEDAS, dinheiro, campoDinheiro, somaTexto, emTibar, modo } = util;
  const pode = !!(api && apiPag && apiFinancas);
  let despesas = lista || [];
  let pags = pagamentos || [];
  let editando = null;          // o id da despesa em edição, 'nova' ou null
  let editandoPag = null;       // o id do pagamento sendo corrigido
  let registroTodo = false;
  const carimbados = new Set(); // as despesas que acabaram de ser pagas (o carimbo cai)
  let ocupado = false;

  const nomeMes = m => MESES[m - 1]?.[0] || `Mês ${m}`;
  const nomeDoMes = m => `${nomeMes(m.mes)} de ${m.ano}`;
  const hojeD = () => {
    const d = hoje?.();
    return d && d.ano != null && d.mes != null ? { ano: num(d.ano), mes: num(d.mes), dia: num(d.dia) } : null;
  };
  // Sem o calendário, o mês mais recente que aparece nos dados.
  const mesHoje = () => {
    const d = hojeD();
    if (d) return { ano: d.ano, mes: d.mes };
    const ks = [...pags.map(p => chave({ ano: p.ref_ano, mes: p.ref_mes })), ...despesas.filter(x => x.desde_ano != null).map(x => chave({ ano: x.desde_ano, mes: x.desde_mes || 1 }))];
    return ks.length ? deChave(Math.max(...ks)) : { ano: 5001, mes: 1 };
  };
  let visto = mesHoje();

  const status = h('p', { class: 'fin-status', role: 'status' });
  const avisar = texto => { status.textContent = texto; };
  const erroTexto = erro => (erro?.code === '23505' ? 'essa conta já estava paga nesse mês' : erro?.message || 'erro');

  const despesa = id => despesas.find(d => Number(d.id) === Number(id));
  const pagDe = (d, m) => pags.find(p => Number(p.despesa_id) === Number(d.id) && num(p.ref_ano) === m.ano && num(p.ref_mes) === m.mes);
  const comecou = (d, m) => d.desde_ano == null || chave({ ano: d.desde_ano, mes: d.desde_mes || 1 }) <= chave(m);
  // As contas de um mês: as que não estão pausadas e já começaram, e qualquer uma que foi paga nele.
  const contasDe = m => despesas.filter(d => pagDe(d, m) || (d.ativa !== false && comecou(d, m)))
    .sort((a, b) => (a.dia == null) - (b.dia == null) || num(a.dia) - num(b.dia) || String(a.nome).localeCompare(String(b.nome), 'pt-BR') || a.id - b.id);
  // O que conta no total: o valor pago, se já foi paga; senão, o valor da conta.
  const valorNoMes = (d, m) => { const p = pagDe(d, m); return p ? { valor: p.valor, moeda: p.moeda } : { valor: d.valor, moeda: d.moeda }; };
  function somar(itens) {
    const total = new Map();
    for (const x of itens) total.set(x.moeda, redondo((total.get(x.moeda) || 0) + num(x.valor)));
    return total;
  }
  const textoSoma = total => somaTexto(MOEDAS.filter(([k]) => total.get(k) > 0).map(([k]) => [k, total.get(k)]));
  const quando = p => (p.dia ? `dia ${p.dia} de ${nomeMes(p.mes)}${num(p.ano) !== visto.ano ? ` de ${p.ano}` : ''}` : 'sem data');

  function situacao(d, m) {
    const hj = hojeD();
    const comDia = d.dia ? `vence dia ${d.dia}` : 'sem dia certo';
    if (!hj) return { texto: comDia, tipo: '' };
    const k = chave(m), kh = chave(hj);
    if (k < kh) return { texto: 'ficou sem pagar', tipo: 'atrasada' };
    if (k > kh) return { texto: d.dia ? `vai vencer dia ${d.dia}` : 'ainda não chegou o mês', tipo: 'futura' };
    if (d.dia && hj.dia > num(d.dia)) return { texto: `atrasada: venceu dia ${d.dia}`, tipo: 'atrasada' };
    if (d.dia && hj.dia === num(d.dia)) return { texto: 'vence hoje', tipo: 'hoje' };
    return { texto: comDia, tipo: '' };
  }

  // ---- em cima: quanto custa por mês e quanto está na bolsa ----
  const resumo = h('div', { class: 'cx-resumo' });
  function desenharResumo() {
    const ativas = despesas.filter(d => d.ativa !== false);
    const b = bolsa?.ler();
    const naBolsa = b && (somaTexto(MOEDAS.map(([k]) => [k, b[k]]), ', ') || 'vazia');
    resumo.replaceChildren(...[
      h('p', null, h('span', null, 'As contas somam, por mês'), h('strong', null, textoSoma(somar(ativas)) || 'nada ainda')),
      naBolsa && h('p', null, h('span', null, 'Na bolsa da ficha'), h('strong', null, naBolsa)),
    ].filter(Boolean));
  }
  bolsa?.aoMudar(() => desenharResumo());

  async function recarregar(livroTambem, seErro) {
    try { pags = await apiPag.carregar(); } catch (erro) { seErro(erro); }
    if (livroTambem) { try { await aoMudarLivro?.(); } catch (erro) { seErro(erro); } }
  }

  // ---- pagar ----
  const dataHoje = () => { const d = hojeD(); return d ? { ano: d.ano, mes: d.mes, dia: d.dia } : { ano: null, mes: null, dia: null }; };
  const descricaoDe = (d, ref, data) => `${d.nome} (despesa de ${nomeMes(ref.mes)}${data.ano != null && data.ano !== ref.ano ? ` de ${ref.ano}` : ''})`;

  // Lança a saída no livro-caixa, anota o pagamento e tira as moedas da bolsa.
  // Se o pagamento não entrar, o lançamento sai do livro de novo. Devolve um aviso extra (ou '').
  async function registrarPagamento(d, ref) {
    const valor = num(d.valor), moeda = d.moeda, naBolsa = !!bolsa, data = dataHoje();
    let financa = null;
    try {
      financa = await apiFinancas.criar({ tipo: 'saida', valor, moeda, descricao: descricaoDe(d, ref, data), quem: null, na_bolsa: naBolsa, negocio_id: null, ...data });
      await apiPag.adicionar({ despesa_id: d.id, ref_ano: ref.ano, ref_mes: ref.mes, valor, moeda, na_bolsa: naBolsa, financa_id: financa.id, ...data });
    } catch (erro) {
      if (financa) { try { await apiFinancas.remover(financa.id); } catch { /* o aviso de erro basta */ } }
      throw erro;
    }
    if (naBolsa) {
      const r = await bolsa.mexer(moeda, -valor);
      if (r !== true) return `Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    return '';
  }

  async function pagar(d) {
    if (ocupado || !pode) return;
    const ref = { ...visto };
    if (pagDe(d, ref)) return;
    if (bolsa) {
      const tem = bolsa.tem(d.moeda);
      if (tem < num(d.valor) && !(await perguntar({
        titulo: 'A bolsa não tem tudo isso',
        texto: `A bolsa da ficha só tem ${dinheiro(tem, d.moeda)}. Pagando ${dinheiro(d.valor, d.moeda)} assim mesmo, ela fica com ${dinheiro(redondo(tem - num(d.valor)), d.moeda)}.`,
        sim: 'Pagar mesmo assim',
      }))) return;
    }
    ocupado = true; editando = null; editandoPag = null;
    avisar(`Pagando ${d.nome}…`); desenhar();
    let aviso;
    try {
      const extra = await registrarPagamento(d, ref);
      aviso = `${d.nome}: ${dinheiro(d.valor, d.moeda)} pagos${bolsa ? ' com a bolsa da ficha' : ''} e anotados no livro-caixa.${extra ? ` ${extra}` : ''}`;
      carimbados.add(d.id);
    } catch (erro) { aviso = 'Não pagou: ' + erroTexto(erro) + '.'; }
    await recarregar(true, erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    ocupado = false;
    desenhar(); carimbados.clear();
    avisar(aviso);
  }

  async function pagarTudo(faltam) {
    if (ocupado || !pode || !faltam.length) return;
    const ref = { ...visto };
    const total = somar(faltam);
    // No modo T$ a bolsa é um dinheiro só: compara o total de tudo.
    const porMoeda = modo.tibar ? [['t', redondo([...total].reduce((s, [k, v]) => s + emTibar(v, k), 0))]] : [...total];
    const curto = bolsa ? porMoeda.filter(([k, v]) => bolsa.tem(k) < v)
      .map(([k, v]) => `A bolsa só tem ${dinheiro(bolsa.tem(k), k)}: depois de pagar, fica com ${dinheiro(redondo(bolsa.tem(k) - v), k)}.`) : [];
    if (!(await perguntar({
      titulo: faltam.length === 1 ? `Pagar a conta que falta de ${nomeMes(ref.mes)}?` : `Pagar as ${faltam.length} contas que faltam de ${nomeMes(ref.mes)}?`,
      texto: [faltam.map(d => `${d.nome}: ${dinheiro(d.valor, d.moeda)}`).join(' · '),
        `Total: ${textoSoma(total)}${bolsa ? ', tirado da bolsa da ficha' : ''}. Cada uma vira uma saída no livro-caixa.`, ...curto],
      sim: 'Pagar tudo',
    }))) return;
    ocupado = true; editando = null; editandoPag = null; desenhar();
    let pagas = 0, extra = '';
    for (const d of faltam) {
      avisar(`Pagando ${d.nome}…`);
      try { const e = await registrarPagamento(d, ref); pagas++; carimbados.add(d.id); if (e) extra = e; }
      catch (erro) { extra = `Parou em ${d.nome}: ${erroTexto(erro)}.`; break; }
    }
    let aviso = `${pagas === faltam.length ? 'Tudo pago' : `${pagas} de ${faltam.length} pagas`} e anotado no livro-caixa.${extra ? ` ${extra}` : ''}`;
    await recarregar(true, erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    ocupado = false;
    desenhar(); carimbados.clear();
    avisar(aviso);
  }

  async function desfazerPag(d, p) {
    if (ocupado) return;
    const v = dinheiro(p.valor, p.moeda);
    const volta = p.na_bolsa && !!bolsa;
    if (!(await perguntar({
      titulo: 'Desfazer o pagamento?',
      texto: [`${d.nome}, despesa de ${nomeDoMes({ ano: p.ref_ano, mes: p.ref_mes })}: ${v}.`,
        `O lançamento sai do livro-caixa${volta ? ` e ${v} voltam para a bolsa da ficha` : ''}.`,
        p.na_bolsa && !bolsa ? 'A ficha não está no site, então a bolsa não muda.' : ''],
      sim: 'Desfazer', perigo: true,
    }))) return;
    ocupado = true; editandoPag = null; avisar('Desfazendo…'); desenhar();
    try {
      // Apagar o lançamento apaga o pagamento junto; o segundo pedido só garante (não dá erro se já sumiu).
      if (p.financa_id) await apiFinancas.remover(p.financa_id);
      await apiPag.remover(p.id);
    } catch (erro) { avisar('Não desfez: ' + erro.message); ocupado = false; desenhar(); return; }
    let aviso = 'Pagamento desfeito.';
    if (volta) {
      const r = await bolsa.mexer(p.moeda, num(p.valor));
      aviso = r === true ? `Pagamento desfeito: ${v} voltaram para a bolsa.` : `Desfeito, mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    await recarregar(true, erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    ocupado = false;
    desenhar(); avisar(aviso);
  }

  // Corrigir um pagamento já feito: o valor e o dia. O livro-caixa e a bolsa acompanham.
  function formPag(d, p) {
    const campoV = campoDinheiro(p.moeda);
    const valorEl = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Valor pago', autocomplete: 'off' });
    const diaEl = h('input', { type: 'number', min: 1, max: 30, 'aria-label': 'Dia do pagamento', class: 'dp-dia' });
    const mesEl = h('select', { 'aria-label': 'Mês do pagamento' }, MESES.map(([n], i) => h('option', { value: i + 1 }, n)));
    const anoEl = h('input', { type: 'number', 'aria-label': 'Ano do pagamento', class: 'dp-ano-campo' });
    valorEl.value = campoV.mostrar(p.valor); diaEl.value = p.dia ?? ''; mesEl.value = String(p.mes || visto.mes); anoEl.value = p.ano ?? '';
    const msg = h('p', { class: 'dp-msg', role: 'status' });
    const cancelar = () => { editandoPag = null; avisar(''); desenhar(); };
    const salvar = () => salvarPag(d, p, { campoV, valorEl, diaEl, mesEl, anoEl, msg });
    const caixa = h('li', { class: 'dp-linha dp-li-form' }, h('div', { class: 'dp-form dp-form-pag' },
      h('p', { class: 'dp-form-titulo' }, `Corrigir o pagamento de ${d.nome}`),
      h('div', { class: 'dp-form-linha' },
        h('label', { class: 'dp-campo' }, h('span', null, `Valor pago (${campoV.sigla})`), valorEl),
        h('div', { class: 'dp-campo' }, h('span', null, 'Pago no dia'), h('span', { class: 'dp-junto' }, diaEl, mesEl, anoEl))),
      msg,
      h('div', { class: 'dp-form-fim' },
        h('button', { type: 'button', class: 'discreto', onclick: cancelar }, 'Cancelar'),
        h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar'))));
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); cancelar(); }
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); salvar(); }
    });
    requestAnimationFrame(() => valorEl.focus({ preventScroll: true }));
    return caixa;
  }

  async function salvarPag(d, p, { campoV, valorEl, diaEl, mesEl, anoEl, msg }) {
    if (ocupado) return;
    const valor = campoV.ler(valorEl.value, p.valor);
    if (!(valor > 0)) { msg.textContent = campoV.erro(valorEl.value); valorEl.focus(); return; }
    const semData = diaEl.value === '' && anoEl.value === '';
    const dia = Number(diaEl.value), mes = Number(mesEl.value), ano = Number(anoEl.value);
    if (!semData && (diaEl.value === '' || !Number.isInteger(dia) || dia < 1 || dia > 30 || anoEl.value === '' || !Number.isInteger(ano))) {
      msg.textContent = 'O dia vai de 1 a 30, e o ano precisa estar preenchido.'; diaEl.focus(); return;
    }
    const data = semData ? { ano: null, mes: null, dia: null } : { ano, mes, dia };
    const diferenca = redondo(valor - num(p.valor));
    const mexe = p.na_bolsa && !!bolsa && diferenca !== 0;
    if (mexe && diferenca > 0) {
      const tem = bolsa.tem(p.moeda);
      if (tem < diferenca && !(await perguntar({
        titulo: 'A bolsa não tem tudo isso',
        texto: `A bolsa da ficha só tem ${dinheiro(tem, p.moeda)}. Salvando assim mesmo, ela fica com ${dinheiro(redondo(tem - diferenca), p.moeda)}.`,
        sim: 'Salvar mesmo assim',
      }))) return;
    }
    ocupado = true; msg.textContent = 'Salvando…';
    try { await apiPag.mudar(p.id, { valor, ...data }); }
    catch (erro) { msg.textContent = 'Não salvou: ' + erro.message; ocupado = false; return; }
    let aviso = 'Pagamento corrigido.';
    if (p.financa_id) {
      try { await apiFinancas.mudar(p.financa_id, { valor, descricao: descricaoDe(d, { ano: num(p.ref_ano), mes: num(p.ref_mes) }, data), ...data }); }
      catch (erro) { aviso = `Corrigido aqui, mas o livro-caixa não mudou (${erro.message}). Confira por lá.`; }
    }
    if (mexe) {
      const r = await bolsa.mexer(p.moeda, -diferenca);
      if (r !== true) aviso += ` Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    await recarregar(true, erro => { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; });
    editandoPag = null; ocupado = false;
    desenhar(); avisar(aviso);
  }

  // ---- anotar, editar, pausar e apagar despesas ----
  async function executar(texto, fazer, feito) {
    if (ocupado) return;
    ocupado = true; avisar(texto);
    try { await fazer(); }
    catch (erro) { avisar('Não deu certo: ' + erro.message); ocupado = false; return; }
    editando = null;
    let aviso = feito;
    try { despesas = await api.carregar(); pags = await apiPag.carregar(); }
    catch (erro) { aviso += ' (Não consegui recarregar: ' + erro.message + ')'; }
    ocupado = false;
    desenhar(); avisar(aviso);
  }

  function formDespesa(d) {
    const nomeEl = h('input', { type: 'text', maxlength: 120, 'aria-label': 'O que é', placeholder: 'Ex.: aluguel do quarto, ração do cavalo', autocomplete: 'off' });
    const valorEl = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0', 'aria-label': 'Quanto por mês', autocomplete: 'off' });
    const moedaEl = h('select', { 'aria-label': 'Moeda' }, MOEDAS.map(([k, r]) => h('option', { value: k }, r)));
    const diaEl = h('input', { type: 'number', min: 1, max: 30, placeholder: '—', 'aria-label': 'Dia em que vence', class: 'dp-dia' });
    const desdeMesEl = h('select', { 'aria-label': 'Mês em que começa a contar' }, MESES.map(([n], i) => h('option', { value: i + 1 }, n)));
    const desdeAnoEl = h('input', { type: 'number', 'aria-label': 'Ano em que começa a contar', class: 'dp-ano-campo' });
    const notasEl = h('input', { type: 'text', maxlength: 300, 'aria-label': 'Anotação', placeholder: 'Para quem paga, onde, por quê (se quiser)', autocomplete: 'off' });
    const pausadaEl = d && h('input', { type: 'checkbox', checked: d.ativa === false || null });
    const desde = d?.desde_ano != null ? { ano: num(d.desde_ano), mes: num(d.desde_mes) || 1 } : visto;
    // No modo T$, digita-se em T$ sem escolher moeda (a despesa nova fica guardada em PO).
    const emT = modo.tibar;
    nomeEl.value = d?.nome || ''; moedaEl.value = d?.moeda || 'po';
    valorEl.value = d ? campoDinheiro(d.moeda).mostrar(d.valor) : '';
    diaEl.value = d?.dia ?? ''; desdeMesEl.value = String(desde.mes); desdeAnoEl.value = desde.ano; notasEl.value = d?.notas || '';
    const msg = h('p', { class: 'dp-msg', role: 'status' });
    const cancelar = () => { editando = null; avisar(''); desenhar(); };
    const salvar = () => salvarDespesa(d, { nomeEl, valorEl, moedaEl, diaEl, desdeMesEl, desdeAnoEl, notasEl, pausadaEl, msg });
    const campo = (rotulo, ...el) => h('label', { class: 'dp-campo' }, h('span', null, rotulo), ...el);
    const caixa = h('div', { class: 'dp-form' },
      h('p', { class: 'dp-form-titulo' }, d ? `Editar: ${d.nome}` : 'Nova despesa'),
      campo('O que é', nomeEl),
      h('div', { class: 'dp-form-linha' },
        h('div', { class: 'dp-campo' }, h('span', null, 'Quanto por mês'), h('span', { class: 'dp-junto' }, emT && 'T$', valorEl, !emT && moedaEl)),
        campo('Vence no dia', diaEl)),
      h('div', { class: 'dp-campo' }, h('span', null, 'Conta a partir de'), h('span', { class: 'dp-junto' }, desdeMesEl, desdeAnoEl)),
      campo('Anotação', notasEl),
      d && h('label', { class: 'dp-marca' }, pausadaEl, ' Pausada: sai dos próximos meses até voltar'),
      msg,
      h('div', { class: 'dp-form-fim' },
        d && h('button', { type: 'button', class: 'discreto perigo', onclick: () => apagarDespesa(d) }, 'Apagar'),
        h('button', { type: 'button', class: 'discreto', onclick: cancelar }, 'Cancelar'),
        h('button', { type: 'button', class: 'botao', onclick: salvar }, d ? 'Salvar' : 'Anotar')));
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); cancelar(); }
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.type !== 'checkbox') { ev.preventDefault(); salvar(); }
    });
    requestAnimationFrame(() => nomeEl.focus({ preventScroll: true }));
    return caixa;
  }

  function salvarDespesa(d, { nomeEl, valorEl, moedaEl, diaEl, desdeMesEl, desdeAnoEl, notasEl, pausadaEl, msg }) {
    const nome = nomeEl.value.trim();
    if (!nome) { msg.textContent = 'Escreva o que é a despesa.'; nomeEl.focus(); return; }
    const campoV = campoDinheiro(moedaEl.value);
    const valor = campoV.ler(valorEl.value, d && moedaEl.value === d.moeda ? d.valor : null);
    if (!(valor > 0)) { msg.textContent = campoV.erro(valorEl.value); valorEl.focus(); return; }
    const dia = diaEl.value === '' ? null : Number(diaEl.value);
    if (dia != null && (!Number.isInteger(dia) || dia < 1 || dia > 30)) { msg.textContent = 'O dia vai de 1 a 30 (ou fica em branco).'; diaEl.focus(); return; }
    const desdeAno = Number(desdeAnoEl.value);
    if (desdeAnoEl.value === '' || !Number.isInteger(desdeAno)) { msg.textContent = 'Escreva o ano em que ela começa a contar.'; desdeAnoEl.focus(); return; }
    const campos = {
      nome, valor, moeda: moedaEl.value, dia, desde_ano: desdeAno, desde_mes: Number(desdeMesEl.value),
      notas: notasEl.value.trim() || null, ativa: pausadaEl ? !pausadaEl.checked : true,
    };
    if (d) executar('Salvando…', () => api.mudar(d.id, campos), campos.ativa ? 'Despesa salva.' : `${nome} está pausada.`);
    else executar('Anotando…', () => api.adicionar(campos), `${nome} anotada no caderno.`);
  }

  async function apagarDespesa(d) {
    const n = pags.filter(p => Number(p.despesa_id) === Number(d.id)).length;
    if (!(await perguntar({
      titulo: `Apagar a despesa "${d.nome}"?`,
      texto: [n === 1 ? 'O pagamento dela continua no livro-caixa; só o registro deste caderno some.'
        : n > 1 ? `Os ${n} pagamentos dela continuam no livro-caixa; só o registro deste caderno some.` : '',
        'Para só parar de pagar, dá para pausar no lugar de apagar.'],
      sim: 'Apagar', perigo: true, irreversivel: true,
    }))) return;
    executar('Apagando…', () => api.remover(d.id), 'Despesa apagada.');
  }

  // ---- o caderno ----
  const botaoMini = (rotulo, titulo, aria, acao) => h('button', { type: 'button', class: 'dp-mini', title: titulo, 'aria-label': aria, onclick: acao }, rotulo);
  const abrirEdicao = d => { editando = d.id; editandoPag = null; avisar(''); desenhar(); };

  function linhaConta(d, m) {
    const p = pagDe(d, m);
    if (p && editandoPag === p.id) return formPag(d, p);
    if (editando === d.id) return h('li', { class: 'dp-linha dp-li-form' }, formDespesa(d));
    const s = !p && situacao(d, m);
    const valor = p ? dinheiro(p.valor, p.moeda) : dinheiro(d.valor, d.moeda);
    const diferente = p && (num(p.valor) !== num(d.valor) || p.moeda !== d.moeda);
    return h('li', { class: `dp-linha${p ? ' paga' : ''}${s?.tipo ? ` ${s.tipo}` : ''}${carimbados.has(d.id) ? ' carimbando' : ''}` },
      h('span', { class: 'dp-caixa', 'aria-hidden': 'true' }),
      h('span', { class: 'dp-texto' },
        h('span', { class: 'dp-nome' }, d.nome,
          pode && botaoMini('✎', 'Editar a despesa', `Editar a despesa: ${d.nome}`, () => abrirEdicao(d))),
        h('span', { class: 'dp-quando' }, p
          ? `pago ${quando(p)}${p.na_bolsa ? '' : ' · fora da bolsa'}${diferente ? ` · a conta é ${dinheiro(d.valor, d.moeda)}` : ''}`
          : s.texto),
        d.notas && h('span', { class: 'dp-nota' }, d.notas)),
      h('span', { class: 'dp-valor' }, valor),
      h('span', { class: 'dp-acao' }, p
        ? [h('span', { class: 'dp-carimbo', title: `Pago ${quando(p)}` }, 'Pago'),
          pode && h('span', { class: 'dp-carimbo-acoes' },
            botaoMini('✎', 'Corrigir o pagamento', `Corrigir o pagamento de ${d.nome}`, () => { editandoPag = p.id; editando = null; avisar(''); desenhar(); }),
            botaoMini('×', 'Desfazer o pagamento', `Desfazer o pagamento de ${d.nome}`, () => desfazerPag(d, p)))]
        : pode && h('button', { type: 'button', class: 'dp-pagar', 'aria-label': `Pagar ${d.nome}: ${valor}`, onclick: () => pagar(d) }, 'Pagar')));
  }

  function somas(m, contas, faltam) {
    const linha = (rotulo, total, classe) => h('p', { class: `dp-soma ${classe}` }, h('span', null, rotulo), h('i', { 'aria-hidden': 'true' }), h('b', null, textoSoma(total) || '—'));
    const pagas = contas.filter(d => pagDe(d, m));
    return h('div', { class: 'dp-somas' },
      linha('Total do mês', somar(contas.map(d => valorNoMes(d, m))), 'total'),
      linha('Já pago', somar(pagas.map(d => valorNoMes(d, m))), 'pago'),
      linha('Falta pagar', somar(faltam), 'falta'));
  }

  function paginaContas() {
    const m = visto;
    const hj = mesHoje();
    const ehHoje = chave(m) === chave(hj);
    const contas = contasDe(m);
    const faltam = contas.filter(d => !pagDe(d, m));
    const paradas = despesas.filter(d => d.ativa === false && !pagDe(d, m));
    const ir = passo => { visto = deChave(chave(visto) + passo); editando = null; editandoPag = null; avisar(''); desenhar(); };
    const antes = deChave(chave(m) - 1), depois = deChave(chave(m) + 1);
    return h('section', { class: 'dp-pagina dp-contas', 'aria-label': `Despesas de ${nomeDoMes(m)}` },
      h('header', { class: 'dp-cabeca' },
        h('button', { type: 'button', class: 'dp-seta', title: nomeDoMes(antes), 'aria-label': `Mês anterior: ${nomeDoMes(antes)}`, onclick: () => ir(-1) }, '‹'),
        h('h3', { class: 'dp-titulo' }, h('small', null, 'Despesas de'), nomeMes(m.mes), h('span', { class: 'dp-ano' }, String(m.ano))),
        h('button', { type: 'button', class: 'dp-seta', title: nomeDoMes(depois), 'aria-label': `Próximo mês: ${nomeDoMes(depois)}`, onclick: () => ir(1) }, '›')),
      ehHoje ? h('p', { class: 'dp-sub' }, 'o mês de hoje')
        : h('button', { type: 'button', class: 'dp-sub dp-voltar', onclick: () => { visto = hj; editando = null; editandoPag = null; avisar(''); desenhar(); } }, `voltar para ${nomeMes(hj.mes)}, o mês de hoje`),
      editando === 'nova' && formDespesa(null),
      contas.length ? h('ul', { class: 'dp-linhas' }, contas.map(d => linhaConta(d, m)))
        : editando !== 'nova' && h('p', { class: 'dp-vazio' }, despesas.length ? 'Nenhuma conta neste mês.'
          : 'Nenhuma despesa anotada ainda. Em "+ Nova despesa" entram as contas que voltam todo mês: o quarto, a comida, o estábulo…'),
      contas.length > 0 && somas(m, contas, faltam),
      pode && faltam.length > 1 && h('button', { type: 'button', class: 'dp-pagar-tudo', onclick: () => pagarTudo(faltam) },
        `Pagar tudo o que falta (${textoSoma(somar(faltam))})`),
      paradas.length > 0 && h('div', { class: 'dp-pausadas' },
        h('p', { class: 'dp-pausadas-titulo' }, 'Pausadas'),
        h('ul', null, paradas.map(d => editando === d.id ? h('li', { class: 'dp-li-form' }, formDespesa(d)) : h('li', null,
          h('span', null, `${d.nome} · ${dinheiro(d.valor, d.moeda)}`),
          pode && h('button', { type: 'button', class: 'dp-mini dp-mini-texto', onclick: () => executar('Salvando…', () => api.mudar(d.id, { ativa: true }), `${d.nome} voltou para as contas do mês.`) }, 'voltar a pagar'),
          pode && botaoMini('✎', 'Editar a despesa', `Editar a despesa: ${d.nome}`, () => abrirEdicao(d)))))));
  }

  // Os últimos meses que tiveram contas: quantas foram pagas e quanto saiu.
  function mesAMes() {
    const ks = [...pags.map(p => chave({ ano: p.ref_ano, mes: p.ref_mes })),
      ...despesas.filter(d => d.desde_ano != null).map(d => chave({ ano: d.desde_ano, mes: d.desde_mes || 1 }))];
    if (!ks.length) return [];
    const fim = Math.max(chave(mesHoje()), ...ks), inicio = Math.min(...ks);
    const meses = [];
    for (let k = fim; k >= inicio && meses.length < 6; k--) {
      const m = deChave(k);
      const contas = contasDe(m);
      if (!contas.length) continue;
      const pagas = contas.filter(d => pagDe(d, m));
      meses.push({ m, contas: contas.length, pagas: pagas.length, total: somar(pagas.map(d => valorNoMes(d, m))) });
    }
    return meses;
  }

  function paginaRegistro() {
    const todos = [...pags].sort(maisRecente);
    const mostrados = registroTodo ? todos : todos.slice(0, 8);
    const meses = mesAMes();
    return h('section', { class: 'dp-pagina dp-registro', 'aria-label': 'Registro de pagamentos' },
      h('header', { class: 'dp-cabeca' }, h('h3', { class: 'dp-titulo' }, h('small', null, 'Registro de'), 'Pagamentos')),
      todos.length ? h('ol', { class: 'dp-diario' }, mostrados.map(p => h('li', null,
        h('span', { class: 'dp-data' }, p.dia ? [h('b', null, String(p.dia).padStart(2, '0')), h('span', null, nomeMes(p.mes)), h('span', null, String(p.ano))] : h('b', null, '—')),
        h('span', { class: 'dp-feito' },
          h('span', null, `${despesa(p.despesa_id)?.nome || 'Despesa'} `, h('b', null, `− ${dinheiro(p.valor, p.moeda)}`)),
          h('small', null, `despesa de ${nomeDoMes({ ano: num(p.ref_ano), mes: num(p.ref_mes) })}${p.na_bolsa ? '' : ' · fora da bolsa'}`)))))
        : h('p', { class: 'dp-vazio' }, 'Nenhum pagamento ainda. Cada conta paga fica anotada aqui, com o dia.'),
      todos.length > 8 && h('button', { type: 'button', class: 'dp-mini dp-mini-texto dp-ver-tudo', onclick: () => { registroTodo = !registroTodo; desenhar(); } },
        registroTodo ? 'Mostrar só os últimos' : `Ver o registro todo (${todos.length})`),
      meses.length > 0 && h('div', { class: 'dp-meses' },
        h('h4', null, 'Mês a mês'),
        h('ul', null, meses.map(x => h('li', null, h('button', {
          type: 'button', class: `dp-mes-item${x.pagas < x.contas ? ' devendo' : ''}`, 'aria-current': chave(x.m) === chave(visto) ? 'true' : null,
          onclick: () => { visto = x.m; editando = null; editandoPag = null; avisar(''); desenhar(); },
        },
          h('span', { class: 'dp-mes-nome' }, nomeDoMes(x.m)),
          h('span', { class: 'dp-mes-conta' }, x.pagas === x.contas ? (x.contas === 1 ? 'paga' : `todas as ${x.contas} pagas`) : `${x.pagas} de ${x.contas} pagas`),
          h('b', null, textoSoma(x.total) || '—')))))));
  }

  const caderno = h('div', { class: 'dp-caderno' });
  function desenhar() {
    desenharResumo();
    caderno.replaceChildren(paginaContas(), h('div', { class: 'dp-espiral', 'aria-hidden': 'true' }), paginaRegistro());
    if (ocupado) for (const el of caderno.querySelectorAll('button, input, select')) el.disabled = true;
    if (!semMovimento()) for (const el of caderno.querySelectorAll('.carimbando')) el.addEventListener('animationend', () => el.classList.remove('carimbando'), { once: true });
  }
  desenhar();

  const elemento = h('div', { class: 'fin-parte dp-parte' },
    h('div', { class: 'neg-topo-parte' },
      h('p', { class: 'neg-intro' }, 'As contas que voltam todo mês, anotadas num caderno. Pagar tira as moedas da bolsa da ficha e lança a saída no livro-caixa; cada pagamento fica no registro, com o dia.'),
      pode && h('button', { type: 'button', class: 'botao', onclick: () => { editando = 'nova'; editandoPag = null; avisar(''); desenhar(); } }, '+ Nova despesa')),
    resumo, status, caderno);

  // Depois que o livro-caixa apaga um lançamento (o pagamento ligado a ele some junto).
  async function recarregarDeFora() {
    try { pags = await apiPag.carregar(); } catch { /* fica o que estava */ }
    if (!ocupado) desenhar();
  }
  return { elemento, recarregar: recarregarDeFora, desenhar: () => { if (!ocupado) desenhar(); } };
}
