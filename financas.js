// Aba Finanças: o livro-caixa do Vesper (tabela financas), com cara do caderno de capas pretas da loja do pai.
// Cada lançamento é uma entrada ou uma saída, com o dia do calendário, o que foi e de quem veio ou para quem foi.
// Com "mexe na bolsa" marcado, o lançamento também soma ou tira as moedas da ficha (ficha_jogo.dados.dinheiro);
// apagar o lançamento desfaz isso. A ficha é mexida pela própria ficha aberta (fichajogo.js, ligarBolsa),
// para ela nunca gravar por cima um valor velho.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

const MOEDAS = [['t', 'T$'], ['po', 'PO'], ['pp', 'PP'], ['pc', 'PC'], ['pl', 'PL']];
const SIGLA = Object.fromEntries(MOEDAS);
const NOME_MOEDA = { t: 'tibares', po: 'peças de ouro', pp: 'peças de prata', pc: 'peças de cobre', pl: 'peças de platina' };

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
// "10 PO e T$ 500" (só as moedas que aparecem).
const somaPorMoeda = lista => {
  const total = new Map();
  for (const l of lista) total.set(l.moeda, (total.get(l.moeda) || 0) + num(l.valor));
  return MOEDAS.filter(([k]) => total.has(k)).map(([k]) => dinheiro(Math.round(total.get(k) * 100) / 100, k)).join(' e ');
};

// ctx: { h, painel, lista, api, bolsa, pessoas, hoje, MESES }
// api: { carregar, adicionar, remover } (a tabela financas). Sem api, só mostra.
// bolsa: { ler, mexer, aoMudar } vindo da ficha (ou null, se a ficha não estiver no site).
// hoje(): o dia atual do calendário ({ ano, mes, dia }) ou null.
export function painelFinancas({ h, painel, lista, api, bolsa, pessoas = [], hoje, MESES }) {
  let itens = lista || [];
  let tipo = 'saida';
  let ocupado = false;

  const nomeMes = m => MESES[m - 1]?.[0] || `Mês ${m}`;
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
  marcarTipo();
  preencherHoje();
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
      h('div', { class: 'fin-campo' }, h('span', null, 'Dia'), h('div', { class: 'fin-junto' }, diaEl, mesEl, anoEl))),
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
    desenharLivro();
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
    desenharLivro();
    avisar(aviso);
  }

  // ---- o livro ----
  const paginas = h('div', { class: 'fin-paginas' });
  function linha(l) {
    const valor = h('span', { class: `fin-quantia fin-${l.tipo}` }, `${l.tipo === 'entrada' ? '+' : '−'} ${dinheiro(l.valor, l.moeda)}`);
    return h('li', { class: 'fin-linha' },
      h('span', { class: 'fin-col-dia' }, l.dia ? String(l.dia).padStart(2, '0') : '—'),
      h('span', { class: 'fin-col-texto' },
        h('span', { class: 'fin-desc' }, l.descricao),
        (l.quem || !l.na_bolsa) && h('span', { class: 'fin-quem' },
          l.quem && `${l.tipo === 'entrada' ? 'de' : 'para'} ${l.quem}`,
          l.quem && !l.na_bolsa && ' · ',
          !l.na_bolsa && h('em', { title: 'Este lançamento não mexeu nas moedas da ficha.' }, 'fora da bolsa'))),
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

  return painel('financas', 'Finanças',
    'O livro-caixa do Vesper: o que entrou e o que saiu, dia a dia, como ele aprendeu a anotar na loja do pai.',
    h('div', { class: 'fin-bolsa' },
      h('div', { class: 'fin-bolsa-topo' }, h('h3', null, 'Na bolsa agora'), bolsa && h('a', { href: '#mecanica', class: 'fin-ver-ficha' }, 'ver na ficha')),
      moedasBolsa),
    formulario,
    h('div', { class: 'fin-caderno' }, h('p', { class: 'fin-caderno-titulo' }, 'Livro-caixa'), paginas));
}
