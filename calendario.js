// Calendário de La Magie, na lateral esquerda do site.
// Regras do servidor (Arquivo, nº 43): 12 meses de 30 dias, semana de 7 dias e lua num ciclo de 30 dias.
// O dia atual fica na tabela calendario_estado (uma linha só) e os lembretes na tabela lembretes.
// Os aniversários das pessoas (colunas aniversario_mes e aniversario_dia da tabela pessoas) voltam todo ano,
// com um bolo e um brilho dourado: não se confundem com os dias importantes nem com os aniversários deles.
// Um dia importante com nome de comemoração (coluna comemoracao da tabela eventos) também volta assim, com esse
// nome, desde o próprio dia: é comemorado como um aniversário, no lugar do aniversário comum do dia importante.
// Um período (tabela calendario_periodos, como uma incursão) pinta de verde todos os dias dele: ali não houve outros eventos.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

import { perguntar } from './pergunta.js?v=183';

export const MESES = [
  ['Caravana', 'Primavera'], ['Pomo', 'Primavera'], ['Keenvia', 'Primavera'],
  ['Sirravia', 'Verão'], ['Vigília', 'Verão'], ['Prussvia', 'Verão'],
  ['Ceifa', 'Outono'], ['Contenda', 'Outono'], ['Clausura', 'Outono'],
  ['Pharstyth', 'Inverno'], ['Véu', 'Inverno'], ['Pyra', 'Inverno'],
];
const SEMANA = [
  ['Valk', 'Valkaria'], ['Hedryl', 'Khalmyr'], ['Luna', 'Lena'], ['Astar', 'Azgher'],
  ['Dallia', 'Wynna'], ['Haya', 'Marah'], ['Leen', 'Ragnar (antiga faceta)'],
];
// Fases da lua (tabela do mestre): [primeiro dia, ícone, nome, último dia].
const FASES = [
  [1, '🌑', 'Lua Nova', 3], [4, '🌒', 'Lua Crescente', 7], [8, '🌓', 'Quarto Crescente', 11],
  [12, '🌔', 'Gibosa Crescente', 15], [16, '🌕', 'Lua Cheia', 18], [19, '🌖', 'Gibosa Minguante', 22],
  [23, '🌗', 'Quarto Minguante', 26], [27, '🌘', 'Lua Minguante', 30],
];

// Os dias da semana partem do ponto dado pelo mestre: 1º de Pharstyth de 5001 é Luna,
// e daí os dias seguem em ordem (Luna, Astar, Dallia, Haya, Leen, Valk, Hedryl...).
// Como o ano tem 360 dias, cada ano novo começa três dias da semana depois do anterior.
// Se o mestre disser outro ponto de partida, basta mudar ANCORA ou DIA_DA_ANCORA.
const ANO_INICIAL = 5001;
const LIMITE_PROXIMOS = 20; // "Próximos lembretes" mostra só o que falta até 20 dias
const numero = d => d.ano * 360 + (d.mes - 1) * 30 + (d.dia - 1);
const ANCORA = numero({ ano: 5001, mes: 10, dia: 1 });
const DIA_DA_ANCORA = 2; // Luna, na lista SEMANA
const resto = (a, b) => ((a % b) + b) % b;
const posicaoNaSemana = d => resto(numero(d) - ANCORA + DIA_DA_ANCORA, 7);
const semanaDe = d => SEMANA[posicaoNaSemana(d)];
const faseDe = dia => FASES.filter(([inicio]) => dia >= inicio).pop();
const igual = (a, b) => !!a && !!b && numero(a) === numero(b);
const dataDe = l => ({ ano: Number(l.ano), mes: Number(l.mes), dia: Number(l.dia) });
const nomeCurto = d => `${d.dia} de ${MESES[d.mes - 1][0]}`;
const nomeLongo = d => `${semanaDe(d)[0]}, ${nomeCurto(d)} de ${d.ano}`;

// O fundo do site (fundo.js) acompanha o dia de hoje da história: a estação muda o que cai do
// céu e a lua aparece na fase do dia. Fica guardado neste navegador para a tela de entrada também.
const CHAVE_CLIMA = 'graywood-clima';
// Nos dias importantes (e nos aniversários deles, e no de alguém) o céu muda: cai mais estrela cadente; se o
// que aconteceu naquele dia fala de sangue (a lua de sangue, a noite de sangue), a lua fica vermelha.
function anunciarClima(d, eventos = [], aniversarios = []) {
  if (!d) return;
  const doDia = eventos.filter(e => Number(e.mes) === d.mes && Number(e.dia) === d.dia && Number(e.ano) <= d.ano);
  const deAlguem = aniversarios.some(p => p.mes === d.mes && p.dia === d.dia);
  const clima = { estacao: MESES[d.mes - 1][1], fase: faseDe(d.dia)[2], dia: d.dia,
    importante: doDia.length > 0 || deAlguem, sangue: doDia.some(e => /sangue/i.test(e.titulo || '')) };
  try { localStorage.setItem(CHAVE_CLIMA, JSON.stringify(clima)); } catch { /* sem espaço: tudo bem */ }
  window.dispatchEvent(new CustomEvent('clima', { detail: clima }));
}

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

// Devolve [botão que abre no celular, fundo escuro do celular, a lateral].
// api: { marcarHoje(data), lembretes: { carregar, adicionar, remover } }. Sem api, só mostra.
// eventos: a linha do tempo. Os que têm ano, mes e dia marcam o dia como importante (outra cor)
// e aparecem no detalhe do dia, com link para o evento na Linha do tempo.
// aniversarios: [{ nome, mes, dia, ano (de nascimento, se souber), href (a ficha) }].
// periodos: a tabela calendario_periodos (titulo, nota, início, fim e o evento ligado, se houver).
// soDatas: só os aniversários, os dias comemorados e os lembretes, sem os outros dias da linha do tempo nem os períodos.
// É como o site usa desde a v183 (pedido do usuário). O céu do fundo continua sabendo dos dias importantes.
// extra: o que vai embaixo de tudo, na mesma coluna (a lista de compras); ele cuida de si mesmo.
export function montarCalendario({ hoje: linha, lembretes: lista, eventos: listaEventos, aniversarios: listaAniversarios, periodos: listaPeriodos, extra, api, soDatas }) {
  let hoje = linha ? dataDe(linha) : null;
  let lembretes = lista || [];
  const datados = (listaEventos || []).filter(e => e.ano != null && e.mes != null && e.dia != null);
  const eventos = soDatas ? [] : datados;
  // Os dias comemorados entram junto com os aniversários das pessoas; os outros dias importantes têm o aniversário comum.
  const comemorados = datados.filter(e => e.comemoracao).map(e => ({
    nome: e.comemoracao, titulo: e.comemoracao, mes: Number(e.mes), dia: Number(e.dia), ano: Number(e.ano), desde: true, href: `#tempo/${e.id}`,
  }));
  const lembrados = eventos.filter(e => !e.comemoracao);
  const aniversarios = [...(listaAniversarios || []), ...comemorados].filter(p => p.mes >= 1 && p.mes <= 12 && p.dia >= 1 && p.dia <= 30);
  const periodos = (soDatas ? [] : listaPeriodos || []).map(p => ({
    ...p, inicio: numero({ ano: Number(p.ano_inicio), mes: Number(p.mes_inicio), dia: Number(p.dia_inicio) }),
    fim: numero({ ano: Number(p.ano_fim), mes: Number(p.mes_fim), dia: Number(p.dia_fim) }),
  }));
  anunciarClima(hoje, datados, aniversarios);
  let escolhido = hoje || { ano: ANO_INICIAL, mes: 1, dia: 1 };
  let vendo = { ano: escolhido.ano, mes: escolhido.mes };
  let mensagem = '';
  let ocupado = false;
  let editando = null; // id do lembrete que está sendo editado

  const lateral = h('aside', { class: 'calendario', id: 'calendario', 'aria-label': 'Calendário de La Magie' });
  const fundo = h('div', { class: 'calendario-fundo', hidden: true, onclick: () => abrir(false) });
  const botaoAbrir = h('button', {
    type: 'button', class: 'calendario-abrir', 'aria-controls': 'calendario', 'aria-expanded': 'false',
    onclick: () => abrir(true),
  });

  // No celular a lateral vira uma gaveta que sai da esquerda.
  function abrir(sim) {
    lateral.classList.toggle('aberto', sim);
    fundo.hidden = !sim;
    botaoAbrir.setAttribute('aria-expanded', String(sim));
    if (sim) lateral.querySelector('.cal-dia[aria-pressed="true"]')?.focus({ preventScroll: true });
    else botaoAbrir.focus();
  }
  lateral.addEventListener('keydown', e => {
    if (e.key === 'Escape' && lateral.classList.contains('aberto')) abrir(false);
  });

  const doDia = d => lembretes.filter(l => igual(dataDe(l), d)).sort((a, b) => a.id - b.id);
  const eventosDoDia = d => eventos.filter(e => igual(dataDe(e), d)).sort((a, b) => a.ordem - b.ordem);
  const periodosDoDia = d => periodos.filter(p => numero(d) >= p.inicio && numero(d) <= p.fim);
  // Aniversários: nos anos seguintes, o mesmo dia e mês de um dia importante volta marcado, para lembrar.
  const aniversariosDoDia = d => lembrados
    .filter(e => Number(e.mes) === d.mes && Number(e.dia) === d.dia && Number(e.ano) < d.ano)
    .sort((a, b) => a.ano - b.ano || a.ordem - b.ordem);
  const anos = n => `${n} ${n > 1 ? 'anos' : 'ano'}`;
  // Se vale neste ano: o de uma pessoa só depois do ano em que nasceu (se for conhecido); um dia comemorado, desde ele.
  const vale = (p, ano) => (p.desde ? p.ano <= ano : !(p.ano >= ano));
  // De quem é o aniversário neste dia (e que dia se comemora nele).
  const aniversariantes = d => aniversarios
    .filter(p => p.mes === d.mes && p.dia === d.dia && vale(p, d.ano))
    .sort((a, b) => !a.titulo - !b.titulo || a.nome.localeCompare(b.nome));
  const festa = (p, ano) => (p.titulo
    ? `${p.titulo}${ano > p.ano ? ` · ${anos(ano - p.ano)}` : ''}`
    : `Aniversário de ${p.nome}${p.ano ? ` · ${anos(ano - p.ano)}` : ''}`);

  const escolher = d => {
    escolhido = d;
    vendo = { ano: d.ano, mes: d.mes };
    mensagem = '';
    editando = null;
    desenhar();
  };
  const mudarMes = passo => {
    const total = vendo.ano * 12 + (vendo.mes - 1) + passo;
    vendo = { ano: Math.floor(total / 12), mes: resto(total, 12) + 1 };
    desenhar();
  };

  async function executar(texto, acao, feito) {
    if (ocupado) return;
    // Guarda onde estava o foco: os botões ficam desligados enquanto salva e o foco se perderia.
    const foco = lateral.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
    ocupado = true;
    mensagem = texto;
    desenhar();
    try {
      await acao();
      lembretes = await api.lembretes.carregar();
      mensagem = feito;
    } catch (erro) {
      mensagem = 'Não deu certo: ' + erro.message;
    }
    ocupado = false;
    desenhar(foco);
  }

  const marcarHoje = d => executar('Salvando…', async () => {
    await api.marcarHoje(d);
    hoje = { ...d };
    anunciarClima(hoje, datados, aniversarios);
  }, `Hoje agora é ${nomeLongo(d)}.`);

  function grade() {
    const inicio = posicaoNaSemana({ ...vendo, dia: 1 });
    const casas = SEMANA.map(([nome, deus]) => h('abbr', { class: 'cal-semana', title: `${nome}, dia de ${deus}` }, nome.slice(0, 3)));
    for (let i = 0; i < inicio; i++) casas.push(h('span', { class: 'cal-vazio', 'aria-hidden': 'true' }));
    for (let dia = 1; dia <= 30; dia++) {
      const d = { ...vendo, dia };
      const quantos = doDia(d).length;
      const marcos = eventosDoDia(d);
      const lembrancas = aniversariosDoDia(d);
      const festas = aniversariantes(d);
      const emPeriodo = periodosDoDia(d);
      const fase = FASES.find(([comeco]) => comeco === dia);
      const ehHoje = igual(d, hoje);
      const passou = hoje && numero(d) < numero(hoje);
      const rotulo = [`${semanaDe(d)[0]}, ${nomeCurto(d)}`, ehHoje && 'hoje', marcos.length && 'dia importante',
        ...emPeriodo.map(p => p.titulo),
        lembrancas.length && 'aniversário de um dia importante',
        ...festas.map(p => p.titulo || `aniversário de ${p.nome}`),
        fase && `começo da fase ${fase[2]}`,
        quantos && `${quantos} ${quantos > 1 ? 'lembretes' : 'lembrete'}`].filter(Boolean).join(', ');
      const dicas = [...festas.map(p => `🎂 ${festa(p, d.ano)}`), ...marcos.map(e => e.titulo), ...emPeriodo.map(p => (p.nota ? `${p.titulo}: ${p.nota}` : p.titulo)), ...lembrancas.map(e => `Faz ${anos(d.ano - e.ano)}: ${e.titulo}`)];
      casas.push(h('button', {
        type: 'button', 'data-foco': `dia-${dia}`, 'aria-pressed': String(igual(d, escolhido)), 'aria-label': rotulo,
        title: dicas.length ? dicas.join('\n') : null,
        class: `cal-dia${ehHoje ? ' hoje' : ''}${passou ? ' passou' : ''}${emPeriodo.length ? ' periodo' : ''}${quantos ? ' tem-lembrete' : ''}${marcos.length ? ' importante' : ''}${lembrancas.length && !marcos.length ? ' aniversario' : ''}${festas.length ? ' nascimento' : ''}`,
        onclick: () => escolher(d),
      },
      h('span', { class: 'cal-num' }, dia),
      festas.length > 0 && h('span', { class: 'cal-bolo', 'aria-hidden': 'true' }, '🎂'),
      fase && h('span', { class: 'cal-lua', 'aria-hidden': 'true' }, fase[1]),
      quantos > 0 && h('span', { class: 'cal-ponto', 'aria-hidden': 'true' })));
    }
    const temImportante = eventos.some(e => Number(e.ano) === vendo.ano && Number(e.mes) === vendo.mes);
    const primeiro = numero({ ...vendo, dia: 1 });
    const noMes = [...new Set(periodos.filter(p => p.inicio <= primeiro + 29 && p.fim >= primeiro).map(p => p.titulo))];
    const temAniversario = lembrados.some(e => Number(e.ano) < vendo.ano && Number(e.mes) === vendo.mes);
    const doMes = aniversarios.filter(p => p.mes === vendo.mes && vale(p, vendo.ano));
    const deAlguem = doMes.some(p => !p.titulo), comemorado = doMes.some(p => p.titulo);
    return [h('div', { class: 'cal-grade' }, casas),
      doMes.length > 0 && h('p', { class: 'cal-legenda' }, h('span', { class: 'cal-legenda-bolo', 'aria-hidden': 'true' }, '🎂'),
        deAlguem && comemorado ? 'Aniversário de alguém ou dia comemorado' : deAlguem ? 'Aniversário de alguém' : 'Dia comemorado todo ano'),
      temImportante && h('p', { class: 'cal-legenda' }, h('span', { class: 'cal-legenda-cor', 'aria-hidden': 'true' }), 'Dia importante da história'),
      noMes.length > 0 && h('p', { class: 'cal-legenda' }, h('span', { class: 'cal-legenda-cor periodo', 'aria-hidden': 'true' }), noMes.join(', ')),
      temAniversario && h('p', { class: 'cal-legenda' }, h('span', { class: 'cal-legenda-cor aniversario', 'aria-hidden': 'true' }), 'Aniversário de um dia importante')]
      .filter(Boolean);
  }

  // Lembrete aberto para edição: caixa de texto com Salvar e Cancelar.
  // Enter salva, Shift+Enter quebra a linha e Esc cancela.
  function itemEditando(l) {
    const caixa = h('textarea', {
      class: 'cal-editar-texto', maxlength: 500, rows: 2, 'data-foco': 'editando',
      'aria-label': `Novo texto do lembrete: ${l.texto}`,
    });
    caixa.value = l.texto;
    const cancelar = () => { editando = null; mensagem = ''; desenhar(`editar-${l.id}`); };
    const salvar = () => {
      const texto = caixa.value.trim();
      if (!texto) { mensagem = 'O lembrete não pode ficar vazio. Para tirar, use o ×.'; desenhar('editando'); caixa.focus(); return; }
      if (texto === l.texto) { cancelar(); return; }
      executar('Salvando…', async () => {
        await api.lembretes.mudar(l.id, { texto });
        editando = null;
      }, 'Lembrete editado.');
    };
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); salvar(); }
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelar(); }
    });
    return h('li', { class: 'cal-editando' }, caixa,
      h('div', { class: 'cal-editar-acoes' },
        h('button', { type: 'button', class: 'botao', 'data-foco': 'salvar-edicao', onclick: salvar }, 'Salvar'),
        h('button', { type: 'button', class: 'discreto', 'data-foco': 'cancelar-edicao', onclick: cancelar }, 'Cancelar')));
  }

  function detalhe() {
    const e = escolhido;
    const [nomeSemana, deus] = semanaDe(e);
    const fase = faseDe(e.dia);
    const ehHoje = igual(e, hoje);
    const lista = doDia(e);
    const marcos = eventosDoDia(e);
    const lembrancas = aniversariosDoDia(e);
    const festas = aniversariantes(e);
    const emPeriodo = periodosDoDia(e);
    const fecharNoCelular = () => { if (lateral.classList.contains('aberto')) abrir(false); };

    const entrada = api && h('input', {
      type: 'text', maxlength: 500, placeholder: 'Novo lembrete', 'data-foco': 'novo',
      'aria-label': `Novo lembrete para ${nomeCurto(e)}`,
    });
    const adicionar = () => {
      const texto = entrada.value.trim();
      if (!texto) { mensagem = 'Escreva o lembrete primeiro.'; desenhar(); return; }
      executar('Guardando…', () => api.lembretes.adicionar({ ...e, texto }), 'Lembrete guardado.');
    };
    entrada?.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); adicionar(); } });

    return h('div', { class: 'cal-detalhe' },
      h('h3', null, `${nomeSemana}, ${nomeCurto(e)}`),
      h('p', { class: 'cal-info' }, `${e.ano} · ${MESES[e.mes - 1][1]} · dia de ${deus}`),
      h('p', { class: 'cal-info' }, `${fase[1]} ${fase[2]} (dia ${fase[0]} ao ${fase[3]})`),
      festas.length > 0 && h('ul', { class: 'cal-eventos nascimento', 'aria-label': 'Aniversários e dias comemorados neste dia' }, festas.map(p => h('li', null,
        h('span', { class: 'cal-bolo-grande', 'aria-hidden': 'true' }, '🎂'),
        p.href ? h('a', { href: p.href, onclick: fecharNoCelular }, festa(p, e.ano)) : h('span', null, festa(p, e.ano))))),
      marcos.length > 0 && h('ul', { class: 'cal-eventos', 'aria-label': 'Aconteceu neste dia' }, marcos.map(ev => h('li', null,
        h('a', { href: `#tempo/${ev.id}`, onclick: fecharNoCelular }, ev.titulo)))),
      emPeriodo.length > 0 && h('ul', { class: 'cal-eventos periodo', 'aria-label': 'Período deste dia' }, emPeriodo.map(p => h('li', null,
        h('span', { class: 'cal-faz' }, `${p.titulo} · dia ${numero(e) - p.inicio + 1} de ${p.fim - p.inicio + 1}`),
        p.evento_id ? h('a', { href: `#tempo/${p.evento_id}`, onclick: fecharNoCelular }, p.nota || p.titulo) : h('span', null, p.nota || p.titulo)))),
      lembrancas.length > 0 && h('ul', { class: 'cal-eventos aniversario', 'aria-label': 'Aniversários deste dia' }, lembrancas.map(ev => h('li', null,
        h('span', { class: 'cal-faz' }, `Faz ${anos(e.ano - ev.ano)} · ${ev.ano}`),
        h('a', { href: `#tempo/${ev.id}`, onclick: fecharNoCelular }, ev.titulo)))),
      api && h('div', { class: 'cal-acoes' },
        ehHoje
          ? [h('span', { class: 'cal-e-hoje' }, 'É hoje'),
            h('button', { type: 'button', class: 'discreto', 'data-foco': 'avancar', onclick: () => {
              const amanha = numero(e) + 1;
              const d = { ano: Math.floor(amanha / 360), mes: Math.floor(resto(amanha, 360) / 30) + 1, dia: resto(amanha, 30) + 1 };
              escolhido = d;
              vendo = { ano: d.ano, mes: d.mes };
              marcarHoje(d);
            } }, 'Avançar um dia →')]
          : h('button', { type: 'button', class: 'botao', 'data-foco': 'marcar', onclick: () => marcarHoje(e) }, 'Marcar como hoje')),
      lista.length > 0 && h('ul', { class: 'cal-lembretes' }, lista.map(l => editando === l.id ? itemEditando(l) : h('li', null,
        h('span', null, l.texto),
        api && api.lembretes.mudar && h('button', {
          type: 'button', class: 'discreto', 'data-foco': `editar-${l.id}`,
          'aria-label': `Editar o lembrete: ${l.texto}`, title: 'Editar',
          onclick: () => { editando = l.id; mensagem = ''; desenhar('editando'); },
        }, '✎'),
        api && h('button', {
          type: 'button', class: 'discreto', 'aria-label': `Apagar o lembrete: ${l.texto}`, title: 'Apagar',
          onclick: async () => {
            if (await perguntar({ titulo: 'Apagar o lembrete?', texto: `"${l.texto}"`, sim: 'Apagar', perigo: true, irreversivel: true })) {
              executar('Apagando…', () => api.lembretes.remover(l.id), 'Lembrete apagado.');
            }
          },
        }, '×')))),
      api && h('div', { class: 'cal-novo' }, entrada,
        h('button', { type: 'button', class: 'botao', 'data-foco': 'adicionar', onclick: adicionar }, 'Adicionar')),
      h('p', { class: 'cal-status', role: 'status' }, mensagem));
  }

  function proximos() {
    if (!hoje) return h('p', { class: 'cal-vazio-texto' }, api ? 'Marque o dia de hoje para ver aqui os próximos lembretes.' : 'O dia de hoje ainda não foi marcado.');
    const comuns = lembretes
      .filter(l => numero(dataDe(l)) >= numero(hoje))
      .map(l => ({ d: dataDe(l), texto: l.texto, ordem: l.id }));
    // O próximo aniversário de cada dia importante (a partir de hoje, num ano depois do original).
    // Vários eventos do mesmo dia viram um item só.
    const porDia = new Map();
    for (const e of lembrados) {
      let ano = Math.max(hoje.ano, Number(e.ano) + 1);
      if (numero({ ano, mes: Number(e.mes), dia: Number(e.dia) }) < numero(hoje)) ano++;
      const d = { ano, mes: Number(e.mes), dia: Number(e.dia) };
      const chave = numero(d);
      if (!porDia.has(chave)) porDia.set(chave, { d, aniversario: true, eventos: [], ordem: -1 });
      porDia.get(chave).eventos.push(e);
    }
    // E o próximo aniversário de cada pessoa (e de cada dia comemorado).
    const festas = new Map();
    for (const p of aniversarios) {
      let ano = hoje.ano;
      if (numero({ ano, mes: p.mes, dia: p.dia }) < numero(hoje)) ano++;
      if (!vale(p, ano)) continue;
      const d = { ano, mes: p.mes, dia: p.dia }, chave = numero(d);
      if (!festas.has(chave)) festas.set(chave, { d, festa: true, pessoas: [], ordem: -2 });
      festas.get(chave).pessoas.push(p);
    }
    // Só entra o que acontece nos próximos 20 dias (o resto continua no calendário, no seu dia).
    const futuros = [...comuns, ...porDia.values(), ...festas.values()]
      .filter(item => numero(item.d) - numero(hoje) <= LIMITE_PROXIMOS)
      .sort((a, b) => numero(a.d) - numero(b.d) || a.ordem - b.ordem)
      .slice(0, 6);
    if (!futuros.length) return h('p', { class: 'cal-vazio-texto' }, `${api ? 'Nenhum lembrete' : 'Nenhuma data'} nos próximos ${LIMITE_PROXIMOS} dias.`);
    return h('ul', { class: 'cal-proximos' }, futuros.map(item => {
      const { d } = item;
      const falta = numero(d) - numero(hoje);
      const quando = falta === 0 ? 'Hoje' : falta === 1 ? 'Amanhã' : `Em ${falta} dias`;
      const texto = item.festa ? item.pessoas.map(p => `🎂 ${festa(p, d.ano)}`).join(' · ')
        : item.aniversario
        ? item.eventos.sort((a, b) => a.ordem - b.ordem).map(e => `${anos(d.ano - e.ano)} de: ${e.titulo}`).join(' · ')
        : item.texto;
      return h('li', null, h('button', { type: 'button', class: `cal-proximo${item.aniversario ? ' aniversario' : ''}${item.festa ? ' nascimento' : ''}`, onclick: () => escolher(d) },
        h('span', { class: 'cal-quando' }, `${quando} · ${nomeCurto(d)}${item.aniversario ? ' · aniversário' : ''}${item.festa ? ' · aniversário' : ''}`),
        h('span', null, texto)));
    }));
  }

  function desenhar(focoGuardado) {
    const foco = focoGuardado || (lateral.contains(document.activeElement) ? document.activeElement.dataset.foco : null);
    const [nomeMes, estacao] = MESES[vendo.mes - 1];
    const vendoHoje = hoje && hoje.ano === vendo.ano && hoje.mes === vendo.mes && igual(escolhido, hoje);
    botaoAbrir.textContent = hoje ? `Calendário · ${nomeCurto(hoje)}` : 'Calendário';

    lateral.replaceChildren(
      h('div', { class: 'cal-topo' },
        h('h2', null, 'Calendário'),
        h('button', { type: 'button', class: 'calendario-fechar discreto', 'aria-label': 'Fechar calendário', onclick: () => abrir(false) }, '×')),
      h('p', { class: 'cal-hoje' }, hoje
        ? [h('span', null, 'Hoje: '), h('button', {
          type: 'button', class: 'cal-link', 'data-foco': 'ir-hoje', disabled: vendoHoje || null,
          title: 'Ir para o dia de hoje', onclick: () => escolher(hoje),
        }, nomeLongo(hoje))]
        : 'Escolha um dia e marque como hoje.'),
      h('div', { class: 'cal-mes' },
        h('button', { type: 'button', class: 'discreto', 'data-foco': 'antes', 'aria-label': 'Mês anterior', onclick: () => mudarMes(-1) }, '‹'),
        h('div', null, h('strong', null, nomeMes), h('span', null, `${estacao} · ${vendo.ano}`)),
        h('button', { type: 'button', class: 'discreto', 'data-foco': 'depois', 'aria-label': 'Próximo mês', onclick: () => mudarMes(1) }, '›')),
      ...grade(),
      detalhe(),
      h('h3', { class: 'cal-subtitulo' }, api ? 'Próximos lembretes' : 'Próximas datas'),
      proximos(),
      extra || '');

    if (ocupado) for (const el of lateral.querySelectorAll('button:not(.calendario-fechar):not(.compras *), input:not(.compras *)')) el.disabled = true;
    if (foco) lateral.querySelector(`[data-foco="${foco}"]`)?.focus({ preventScroll: true });
  }

  desenhar();
  return [botaoAbrir, fundo, lateral];
}
