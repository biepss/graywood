// A página de cada negócio (aba Finanças, subaba Negócios), aberta em #financas/negocio/<id>.
// As contas seguem as regras da La Magie enviadas pelo usuário: "Ofícios e Negócios" (Parte 2, negócios que vendem
// e rolam o teste do mês) e "Obras beneficentes" (não vendem, não rolam: a equipe vira atendimentos).
// Tabela negocios: porte, tipo ou categoria, luxo, reputação, moral, presença do Vesper, gerente, primeiro mês,
// e as listas em JSON equipe, ferramentas, custos_extras, ajustes (do teste) e doacoes (das obras).
// Tabela negocios_meses: cada mês fechado (o d20, o bônus, a CD, o faturamento e o lucro), ligado ao lançamento
// que ele fez no livro-caixa. Todo texto vindo do banco entra como texto puro.

import { perguntar } from './pergunta.js?v=127';

const r1 = x => Math.round((Number(x) || 0) * 10) / 10; // a regra arredonda tudo para T$ 0,1
const num = v => Number(v) || 0;
const lista = v => (Array.isArray(v) ? v : []);

export const FAIXAS = [['bracal', 'Braçal'], ['comum', 'Comum'], ['qualificado', 'Qualificado'], ['especialista', 'Especialista']];
const NOME_FAIXA = Object.fromEntries(FAIXAS);
const FAIXA_PLURAL = { bracal: 'Braçais', comum: 'Comuns', qualificado: 'Qualificados', especialista: 'Especialistas' };
// Quanto cada pessoa produz num mês de 22 dias de trabalho, e o salário da faixa.
const PRODUZ = { bracal: 66, comum: 110, qualificado: 154, especialista: 264 };
const SALARIO = { bracal: 15, comum: 25, qualificado: 35, especialista: 60 };

export const PORTES = {
  banca: { nome: 'Banca', ponto: 20, alvara: 3, abrir: '1 semana', cd: 17, fixo: 3, kits: '1 kit ou nenhum' },
  pequeno: { nome: 'Pequeno', ponto: 200, alvara: 10, abrir: '1 mês', cd: 20, fixo: 10, kits: '1 a 2 kits' },
  medio: { nome: 'Médio', ponto: 600, alvara: 30, abrir: '2 meses', cd: 25, fixo: 30, kits: '3 a 4 kits, ou equipamento equivalente' },
  grande: { nome: 'Grande', ponto: 2000, alvara: 80, abrir: '4 meses', cd: 30, fixo: 80, kits: '6 ou mais kits, carroça ou veículo próprio' },
};
const ORDEM_PORTE = ['banca', 'pequeno', 'medio', 'grande'];
const AMPLIAR = {
  banca: { rep: 1, obra: 180, alvara: 10, dura: '1 mês' },
  pequeno: { rep: 2, obra: 400, alvara: 30, dura: '2 meses' },
  medio: { rep: 3, obra: 1400, alvara: 80, dura: '4 meses' },
};
export const TIPOS = {
  producao: { nome: 'Produção', material: 1 / 3, rotulo: 'Material (1/3 do faturamento)' },
  comercio: { nome: 'Comércio', material: 1 / 2, rotulo: 'Mercadoria (1/2 do faturamento)' },
  servico: { nome: 'Serviço', material: 1 / 3, rotulo: 'Comida, feno e velas (1/3 do faturamento)' },
  pesado: { nome: 'Pesado', material: 1 / 3, rotulo: 'Material (1/3 do faturamento)' },
};
export const CATEGORIAS = {
  cozinha: { nome: 'Cozinha comunitária', valor: 0.1, um: 'prato', varios: 'pratos', dia: 'por dia', precisa: 'um cozinheiro qualificado a partir do pequeno' },
  abrigo: { nome: 'Abrigo', valor: 0.2, um: 'pernoite', varios: 'pernoites', dia: 'por noite', teto: true, precisa: 'um vigia' },
  cura: { nome: 'Posto de cura', valor: 2, um: 'tratamento', varios: 'tratamentos', dia: 'por dia', precisa: 'qualificados treinados em Cura' },
  orfanato: { nome: 'Orfanato', valor: 12, um: 'criança acolhida', varios: 'crianças acolhidas', teto: true, precisa: 'um cuidador qualificado' },
  escola: { nome: 'Escola comunitária', valor: 5, um: 'aluno', varios: 'alunos', precisa: 'professores qualificados treinados no que ensinam' },
};
const GERENTES = {
  nenhum: { nome: 'Sem gerente', salario: 0, bonus: 0 },
  comum: { nome: 'Gerente comum', salario: 35, bonus: 2 },
  experiente: { nome: 'Gerente experiente', salario: 60, bonus: 5 },
};
const MORAIS = [
  ['insatisfeita', 'Insatisfeita', 'Corpo mole, pequenos furtos, gente pedindo as contas, risco de greve ou de alguém vender segredos a um concorrente.'],
  ['normal', 'Normal', 'Faz o trabalho e só.'],
  ['satisfeita', 'Satisfeita', 'Trabalha com vontade, cobre colega sem reclamar, indica gente boa para contratar.'],
  ['leal', 'Leal', 'Defende o negócio, recusa suborno, conta boatos ao dono e fica do lado dele numa crise.'],
];
// A perícia do ramo dá +2 no teste quando o Vesper é treinado nela (a ficha tem um Ofício só).
export const PERICIAS_RAMO = [
  ['Ofício', 'Ofício do ramo: oficina, ferraria, alfaiataria, padaria, botica, taverna'],
  ['Cura', 'Cura: botica, curandeiro, herbanário'],
  ['Diplomacia', 'Diplomacia: loja, armazém, casa de comércio, taverna, estalagem'],
  ['Adestramento', 'Adestramento: estábulo, criação, curtume'],
  ['Atuação', 'Atuação: teatro, casa de música, circo'],
  ['Enganação', 'Enganação: casa de jogos, agiotagem, "segunda mão"'],
  ['Nobreza', 'Nobreza: fornecedor da nobreza, alfaiate da corte'],
];
const COMO = { contratado: 'Contratado', reserva: 'Reserva', vesper: 'O próprio Vesper', voluntario: 'Voluntário' };
const RESULTADO = { 50: 'Falhou por 5 ou mais', 75: 'Falhou por menos de 5', 100: 'Passou', 125: 'Passou por 5 ou mais', 150: 'Passou por 10 ou mais' };

// ---- equipe padrão de cada tipo (ou categoria de obra) e porte ----
const pp = (papel, faixa, qtd = 1) => ({ papel, faixa, qtd, como: 'contratado' });
const PADRAO_NEGOCIO = {
  producao: { pequeno: [pp('Oficial', 'qualificado'), pp('Aprendiz', 'comum')], medio: [pp('Oficiais', 'qualificado', 2), pp('Aprendizes', 'comum', 3)], grande: [pp('Mestre de ofício', 'especialista'), pp('Oficiais', 'qualificado', 3), pp('Aprendizes', 'comum', 6)] },
  comercio: { pequeno: [pp('Balconistas', 'comum', 2)], medio: [pp('Guarda-livros (o contador)', 'qualificado'), pp('Balconistas', 'comum', 3)], grande: [pp('Feitor', 'especialista'), pp('Guarda-livros', 'qualificado', 2), pp('Carregadores, carroceiros e vigias', 'comum', 8)] },
  servico: { pequeno: [pp('Cozinheiro', 'qualificado'), pp('Salão', 'comum')], medio: [pp('Cozinheiro', 'qualificado'), pp('Salão e serviço', 'comum', 4)], grande: [pp('Cozinheiros', 'qualificado', 2), pp('Serventes, camareiras e cavalariços', 'comum', 10)] },
  pesado: { pequeno: [pp('Oficiais', 'qualificado', 2), pp('Peões', 'comum', 4)], medio: [pp('Mestre', 'especialista'), pp('Oficiais', 'qualificado', 3), pp('Peões', 'comum', 8)], grande: [pp('Mestres', 'especialista', 3), pp('Oficiais', 'qualificado', 8), pp('Peões', 'comum', 20)] },
};
const PADRAO_OBRA = {
  cozinha: { pequeno: [pp('Cozinheiro', 'qualificado'), pp('Ajudante', 'comum')], medio: [pp('Cozinheiro', 'qualificado'), pp('Ajudantes', 'comum', 4)], grande: [pp('Cozinheiros', 'qualificado', 2), pp('Ajudantes', 'comum', 10)] },
  abrigo: { pequeno: [pp('Cuidador', 'comum'), pp('Vigia', 'bracal')], medio: [pp('Cozinheiro', 'qualificado'), pp('Cuidadores', 'comum', 3), pp('Vigia', 'bracal')], grande: [pp('Cozinheiros', 'qualificado', 2), pp('Cuidadores', 'comum', 6), pp('Vigias', 'bracal', 2)] },
  cura: { pequeno: [pp('Curandeiro', 'qualificado'), pp('Ajudante', 'comum')], medio: [pp('Curandeiros', 'qualificado', 2), pp('Ajudantes', 'comum', 2)], grande: [pp('Médico', 'especialista'), pp('Curandeiros', 'qualificado', 3), pp('Ajudantes', 'comum', 4)] },
  orfanato: { pequeno: [pp('Cuidador', 'qualificado'), pp('Ajudante', 'comum')], medio: [pp('Cuidador', 'qualificado'), pp('Ajudantes', 'comum', 3), pp('Zelador', 'bracal')], grande: [pp('Cuidadores', 'qualificado', 2), pp('Ajudantes', 'comum', 6), pp('Zeladores', 'bracal', 2)] },
  escola: { pequeno: [pp('Professor', 'qualificado'), pp('Zelador', 'bracal')], medio: [pp('Professores', 'qualificado', 3), pp('Ajudante', 'comum')], grande: [pp('Mestre-escola', 'especialista'), pp('Professores', 'qualificado', 5), pp('Ajudantes', 'comum', 2)] },
};
export function equipePadrao(n) {
  if (n.porte === 'banca') return [{ papel: 'O Vesper, sozinho', faixa: 'qualificado', qtd: 1, como: 'vesper' }];
  const t = n.modelo === 'obra' ? PADRAO_OBRA[n.categoria] : PADRAO_NEGOCIO[n.tipo];
  return structuredClone(t?.[n.porte] || []);
}
const mesmaEquipe = (a, b) => JSON.stringify(lista(a).map(p => [p.faixa, num(p.qtd), p.como || 'contratado']))
  === JSON.stringify(lista(b).map(p => [p.faixa, num(p.qtd), p.como || 'contratado']));

// O porte não combina com o tipo (pesado não existe como banca; abrigo e orfanato precisam de teto).
export function problemaDoPorte(c) {
  if (c.porte !== 'banca') return '';
  if (c.modelo !== 'obra' && c.tipo === 'pesado') return 'O tipo pesado não existe como banca.';
  if (c.modelo === 'obra' && CATEGORIAS[c.categoria]?.teto) return `${CATEGORIAS[c.categoria].nome} precisa de teto: começa no pequeno.`;
  return '';
}

// ---- as contas ----
// ficha(nome): { total, treinada } da perícia na ficha do Vesper, ou null (ficha fora do site).
export function contas(n, ficha) {
  const obra = n.modelo === 'obra';
  const porte = PORTES[n.porte] || PORTES.pequeno;
  const banca = n.porte === 'banca';
  const tipo = TIPOS[n.tipo] || TIPOS.producao;
  const cat = CATEGORIAS[n.categoria] || CATEGORIAS.cura;
  const pesado = !obra && n.tipo === 'pesado';
  const comercio = !obra && n.tipo === 'comercio';
  const luxo = !obra && !!n.luxo;
  const presente = n.dono_presente !== false;
  const gerente = banca ? GERENTES.nenhum : (GERENTES[n.gerente] || GERENTES.nenhum);

  const equipe = lista(n.equipe).map(p => {
    const faixa = PRODUZ[p.faixa] ? p.faixa : 'comum';
    const como = COMO[p.como] && (obra || p.como !== 'voluntario') ? p.como : 'contratado';
    const qtd = como === 'vesper' ? 1 : Math.max(0, Math.floor(num(p.qtd)));
    let um = PRODUZ[faixa];
    let nota = '';
    if (como === 'reserva') { um = 0; nota = 'cobre folgas e faltas, não produz'; }
    else if (como === 'voluntario') { um /= 2; nota = 'meio período, sem salário'; }
    else if (como === 'vesper') nota = presente ? 'ocupa a vaga, sem salário' : 'parado: o Vesper está em missão';
    if (como === 'vesper' && !presente) um = 0;
    if (comercio) um *= 2;
    if (banca) um /= 2;
    const padrao = luxo ? Math.max(35, SALARIO[faixa]) : SALARIO[faixa];
    const temSalario = como === 'contratado' || como === 'reserva';
    const salarioUm = !temSalario ? 0 : p.salario != null && p.salario !== '' ? num(p.salario) : padrao;
    return {
      papel: p.papel || '', nome: p.nome || '', faixa, como, qtd, nota,
      produz: r1(um * qtd), salarioUm, salario: r1(salarioUm * qtd), padrao, acima: temSalario && salarioUm > padrao,
    };
  });
  const producao = r1(equipe.reduce((s, p) => s + p.produz, 0));
  const base = r1(producao * (luxo ? 1.5 : 1));
  const salarios = r1(equipe.reduce((s, p) => s + p.salario, 0));
  const fixo = r1(porte.fixo * (pesado ? 3 : 1) * (luxo ? 2 : 1));
  const extras = lista(n.custos_extras).map(x => ({ nome: x.nome || 'Outro custo', valor: r1(x.valor) }));
  const totalExtras = r1(extras.reduce((s, x) => s + x.valor, 0));
  const custosFixos = r1(salarios + fixo + gerente.salario + totalExtras);

  const pessoas = equipe.reduce((s, p) => s + p.qtd, 0);
  const reservas = equipe.filter(p => p.como === 'reserva').reduce((s, p) => s + p.qtd, 0);
  const padrao = equipePadrao(n);
  const tamanhoPadrao = padrao.reduce((s, p) => s + num(p.qtd), 0);
  const ehPadrao = mesmaEquipe(n.equipe, padrao);

  // Abrir o negócio (uma vez só).
  const ponto = r1(porte.ponto * (pesado ? 3 : 1) * (luxo ? 1.5 : 1));
  const ferramentas = lista(n.ferramentas).map(x => ({ nome: x.nome || 'Ferramenta', valor: r1(x.valor) }));
  const totalFerramentas = r1(ferramentas.reduce((s, x) => s + x.valor, 0) * (pesado ? 2 : 1));
  const estoque = comercio ? r1(base / 2) : 0;
  const abertura = r1(ponto + porte.alvara + totalFerramentas + estoque);

  const comum = {
    obra, porte, banca, tipo, cat, pesado, comercio, luxo, presente, gerente, equipe, producao, base, salarios, fixo,
    extras, totalExtras, custosFixos, pessoas, reservas, tamanhoPadrao, ehPadrao, padrao,
    ponto, ferramentas, totalFerramentas, estoque, abertura,
  };

  if (obra) {
    const atendimentos = Math.floor(producao / cat.valor + 1e-6);
    const insumos = r1(producao / 3);
    const casa = r1(producao * 0.15);
    const doacoes = lista(n.doacoes).map(x => ({ nome: x.nome || 'Doação', valor: r1(x.valor) }));
    const totalDoacoes = r1(doacoes.reduce((s, x) => s + x.valor, 0));
    const custo = r1(salarios + fixo + insumos + casa + gerente.salario + totalExtras);
    const aPagar = r1(Math.max(0, custo - totalDoacoes));
    // Pratos, pernoites e tratamentos também por dia (30 no mês, como na regra das obras).
    const porDia = cat.dia ? Math.round(atendimentos / 30) : null;
    return { ...comum, atendimentos, porDia, insumos, casa, doacoes, totalDoacoes, custo, aPagar };
  }

  const margem = comercio ? 0.25 : 0.42;
  const cd = porte.cd + (luxo ? 3 : 0);
  const partes = [];
  const deFicha = ficha?.('Ofício');
  if (n.bonus_admin != null) partes.push({ nome: 'Ofício (administração)', valor: num(n.bonus_admin), fonte: 'valor anotado aqui' });
  else partes.push({ nome: 'Ofício (administração)', valor: deFicha ? deFicha.total : 0, fonte: deFicha ? 'da ficha do Vesper' : 'a ficha não está no site' });
  if (n.pericia_ramo) {
    const r = ficha?.(n.pericia_ramo);
    partes.push({ nome: `${n.pericia_ramo}, a perícia do ramo`, valor: r?.treinada ? 2 : 0, fonte: r ? (r.treinada ? 'o Vesper é treinado' : 'o Vesper não é treinado') : 'a ficha não está no site' });
  }
  if (num(n.reputacao)) partes.push({ nome: 'Reputação', valor: num(n.reputacao), fonte: `nível ${num(n.reputacao)} de 5` });
  if (gerente.bonus) partes.push({ nome: gerente.nome, valor: gerente.bonus, fonte: `T$ ${gerente.salario} por mês` });
  if (!presente) partes.push({ nome: 'Vesper em missão', valor: -5, fonte: 'não está lá para corrigir os problemas' });
  if (n.inauguracao) partes.push({ nome: 'Primeiro mês', valor: -5, fonte: 'ninguém conhece o lugar ainda' });
  for (const a of lista(n.ajustes)) partes.push({ nome: a.nome || 'Ajuste', valor: Math.trunc(num(a.valor)), fonte: 'anotado na lista de ajustes', ajuste: true });
  const bonus = partes.reduce((s, p) => s + p.valor, 0);

  const pctDe = total => { const dif = total - cd; return dif <= -5 ? 50 : dif < 0 ? 75 : dif >= 10 ? 150 : dif >= 5 ? 125 : 100; };
  const mes = pct => {
    const fat = r1(base * pct / 100);
    return { pct, fat, material: r1(fat * tipo.material), casa: r1(fat * 0.15), imposto: r1(fat * 0.1), lucro: r1(fat * margem - custosFixos) };
  };
  // Banca com o Vesper fora não abre: não fatura e só paga o custo fixo.
  const fechada = banca && !presente;
  const dados = Array.from({ length: 20 }, (_, i) => {
    const d = i + 1, total = d + bonus, pct = pctDe(total);
    return { d, total, ...(fechada ? { ...mes(0), pct } : mes(pct)) };
  });
  const faixas = [];
  for (const x of dados) {
    const u = faixas.at(-1);
    if (u && u.pct === x.pct) { u.ate = x.d; u.n++; }
    else faixas.push({ de: x.d, ate: x.d, n: 1, pct: x.pct, fat: x.fat, lucro: x.lucro, totalDe: x.total });
  }
  for (const f of faixas) f.totalAte = f.ate + bonus;
  const media = r1(dados.reduce((s, x) => s + x.lucro, 0) / 20);
  const chancePrejuizo = dados.filter(x => x.lucro < 0).length * 5;
  const minimo = dados.find(x => x.lucro >= 0)?.d ?? null;
  const cem = mes(100);
  return { ...comum, margem, cd, partes, bonus, dados, faixas, media, chancePrejuizo, minimo, cem, fechada, pctDe };
}

// O que aparece no cartão da lista.
export function resumoNegocio(n, ficha) {
  const c = contas(n, ficha);
  const sobre = c.obra
    ? ['Obra beneficente', c.cat.nome, c.porte.nome]
    : [`${c.tipo.nome}${c.luxo ? ' de luxo' : ''}`, c.porte.nome];
  return { c, sobre: sobre.join(' · ') };
}

// ---- formulário: criar ou editar o negócio ----
// aoSalvar(campos) devolve uma promessa; aoApagar só existe ao editar.
export function formularioNegocio({ h, n, ficha, SITUACOES, aoSalvar, aoCancelar, aoApagar }) {
  const campo = (rotulo, el, classe = '') => h('label', { class: `fin-campo ${classe}` }, h('span', null, rotulo), el);
  const sel = (opcoes, valor, rotulo) => {
    const el = h('select', { class: 'fin-select', 'aria-label': rotulo }, opcoes.map(([k, r]) => h('option', { value: k }, r)));
    el.value = valor; return el;
  };
  const texto = (valor, attrs) => { const el = h('input', { type: 'text', autocomplete: 'off', ...attrs }); el.value = valor || ''; return el; };
  const nomeEl = texto(n?.nome, { maxlength: 200, 'aria-label': 'Nome do negócio' });
  const ramoEl = texto(n?.ramo, { maxlength: 120, placeholder: 'Ex.: loja, oficina, saúde', 'aria-label': 'Ramo' });
  const situacaoEl = sel(SITUACOES, n?.situacao || 'planejado', 'Situação');
  const lugarEl = texto(n?.lugar, { maxlength: 200, list: 'fin-lugares', 'aria-label': 'Onde fica' });
  const pessoasEl = texto(n?.pessoas, { maxlength: 300, list: 'fin-nomes', placeholder: 'Ex.: Calypso e Sarah', 'aria-label': 'Sócios e quem cuida' });
  const notasEl = h('textarea', { rows: 3, maxlength: 2000, class: 'neg-notas-campo', 'aria-label': 'Anotações' });
  notasEl.value = n?.notas || '';
  const modeloEl = sel([['negocio', 'Negócio (vende e rola o teste do mês)'], ['obra', 'Obra beneficente (atende de graça, sem teste)']], n?.modelo || 'negocio', 'Como funciona');
  const porteEl = sel(ORDEM_PORTE.map(k => [k, PORTES[k].nome]), n?.porte || 'pequeno', 'Porte');
  const tipoEl = sel([
    ['producao', 'Produção (ferraria, alfaiataria, botica, padaria)'], ['comercio', 'Comércio (loja, armazém, casa de comércio)'],
    ['servico', 'Serviço (taverna, estalagem, teatro, estábulo)'], ['pesado', 'Pesado (estaleiro, fundição, mina, serraria)'],
  ], n?.tipo || 'producao', 'Tipo');
  const categoriaEl = sel(Object.entries(CATEGORIAS).map(([k, x]) => [k, x.nome]), n?.categoria || 'cura', 'Categoria');
  const luxoEl = h('input', { type: 'checkbox', checked: !!n?.luxo });
  const ramoPericiaEl = sel([['', 'Nenhuma'], ...PERICIAS_RAMO], n?.pericia_ramo || '', 'Perícia do ramo');
  const daFicha = ficha?.('Ofício');
  const bonusEl = texto(n?.bonus_admin ?? '', {
    inputmode: 'numeric', 'aria-label': 'Bônus em Ofício (administração)',
    placeholder: daFicha ? `Da ficha: ${daFicha.total >= 0 ? '+' : ''}${daFicha.total}` : 'Da ficha',
  });
  const soNegocio = [
    campo('Tipo', tipoEl),
    campo('Perícia do ramo (+2 se o Vesper for treinado)', ramoPericiaEl),
    campo('Bônus em Ofício (administração)', bonusEl),
    h('label', { class: 'fin-marca np-marca-luxo' }, luxoEl, ' Negócio de luxo (atende a nobreza: renda ×1,5, CD +3)'),
  ];
  const soObra = [campo('Categoria', categoriaEl)];
  const msg = h('p', { class: 'cx-msg', role: 'status' });
  const marcarModelo = () => {
    const obra = modeloEl.value === 'obra';
    for (const el of soNegocio) el.hidden = obra;
    for (const el of soObra) el.hidden = !obra;
  };
  modeloEl.addEventListener('change', marcarModelo);
  marcarModelo();

  let salvando = false;
  const salvar = async () => {
    if (salvando) return;
    const campos = {
      nome: nomeEl.value.trim(), ramo: ramoEl.value.trim() || null, situacao: situacaoEl.value,
      lugar: lugarEl.value.trim() || null, pessoas: pessoasEl.value.trim() || null, notas: notasEl.value.trim() || null,
      modelo: modeloEl.value, porte: porteEl.value, tipo: tipoEl.value, categoria: categoriaEl.value,
      luxo: modeloEl.value === 'negocio' && luxoEl.checked, pericia_ramo: ramoPericiaEl.value || null,
    };
    if (!campos.nome) { msg.textContent = 'Escreva o nome do negócio.'; nomeEl.focus(); return; }
    const b = bonusEl.value.trim().replace(/^\+/, '');
    if (b && !/^-?\d+$/.test(b)) { msg.textContent = 'O bônus é um número inteiro, como 5 ou -1 (ou fique em branco para usar o da ficha).'; bonusEl.focus(); return; }
    campos.bonus_admin = b ? Number(b) : null;
    const problema = problemaDoPorte(campos);
    if (problema) { msg.textContent = problema; porteEl.focus(); return; }
    // Negócio novo, ou equipe que ainda era a padrão do jeito antigo: vem a equipe padrão do jeito novo.
    const mudouJeito = n && ['modelo', 'porte', 'tipo', 'categoria'].some(k => n[k] !== campos[k]);
    if (!n || !lista(n.equipe).length || (mudouJeito && mesmaEquipe(n.equipe, equipePadrao(n)))) campos.equipe = equipePadrao(campos);
    salvando = true; msg.textContent = 'Salvando…';
    try { await aoSalvar(campos); }
    catch (erro) { msg.textContent = 'Não salvou: ' + erro.message; }
    salvando = false;
  };
  const caixa = h('div', { class: 'bloco neg-form np-form' },
    h('h3', null, n ? `Editar: ${n.nome}` : 'Novo negócio'),
    h('div', { class: 'fin-campos' },
      campo('Nome', nomeEl), campo('Situação', situacaoEl), campo('Ramo', ramoEl), campo('Onde fica', lugarEl),
      campo('Sócios e quem cuida', pessoasEl, 'neg-largo'), campo('Anotações', notasEl, 'neg-largo')),
    h('h4', { class: 'np-form-sub' }, 'Pela regra'),
    h('div', { class: 'fin-campos' }, campo('Como funciona', modeloEl), campo('Porte', porteEl), soObra, soNegocio),
    msg,
    h('div', { class: 'fin-fim neg-fim' },
      aoApagar && h('button', { type: 'button', class: 'discreto perigo', onclick: aoApagar }, '× Apagar o negócio'),
      h('button', { type: 'button', class: 'discreto', onclick: aoCancelar }, 'Cancelar'),
      h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar')));
  caixa.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { ev.preventDefault(); aoCancelar(); }
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.type !== 'checkbox') { ev.preventDefault(); salvar(); }
  });
  requestAnimationFrame(() => nomeEl.focus({ preventScroll: true }));
  return caixa;
}

// ---- a página ----
// ctx: { h, apiNeg, apiMeses, apiFinancas, bolsa, ficha, hoje, MESES, SITUACOES, NOME_SITUACAO, util, recarregar, apagar }
// recarregar({ livro, meses }) busca de novo e redesenha a lista e a página; apagar(n) apaga o negócio.
export function criarPaginaNegocio(ctx) {
  const { h, apiNeg, apiMeses, apiFinancas, bolsa, ficha, hoje, MESES, SITUACOES, NOME_SITUACAO, util } = ctx;
  const { dinheiro, numero, lerValor, somaPorMoeda, resultadoPorMoeda, maisRecente } = util;
  const pode = !!(apiNeg && apiMeses && apiFinancas);
  const T = v => dinheiro(r1(v), 't');
  const assinado = v => (v < 0 ? `− ${T(-v)}` : T(v));
  const sinal = v => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  const nomeMes = m => MESES[m - 1]?.[0] || `Mês ${m}`;
  const plural = (q, um, varios) => `${numero(q)} ${q === 1 ? um : varios}`;

  const raiz = h('div', { class: 'np' });
  const status = h('p', { class: 'fin-status np-status', role: 'status' });
  const avisar = texto => { status.textContent = texto; };
  let n = null, meses = [], lancamentos = [];
  let ui = {};
  let ocupado = false;

  function abrir(negocio, todosMeses, todosLancamentos) {
    if (!n || n.id !== negocio.id) {
      const d = hoje?.();
      ui = { editando: null, rascunho: null, d20: '', ano: d?.ano ?? '', mes: d?.mes ?? 1, naBolsa: !!bolsa, notas: '' };
      avisar('');
    }
    n = negocio;
    meses = todosMeses.filter(m => Number(m.negocio_id) === Number(n.id));
    lancamentos = todosLancamentos.filter(l => Number(l.negocio_id) === Number(n.id));
    desenhar();
  }

  // ---- mudar campos do negócio na hora (chips, reputação, moral) ----
  async function salvarCampos(campos, aviso = 'Salvo.') {
    if (ocupado || !pode) return;
    ocupado = true;
    const antes = { ...n };
    Object.assign(n, campos);
    desenhar(); avisar('Salvando…');
    try { await apiNeg.mudar(n.id, campos); avisar(aviso); }
    catch (erro) { Object.assign(n, antes); avisar('Não salvou: ' + erro.message); desenhar(); ocupado = false; return; }
    ocupado = false;
    await ctx.recarregar({});
  }

  // ---- peças ----
  const secao = (classe, titulo, resumo, ...conteudo) => h('section', { class: `np-bloco ${classe}` },
    h('div', { class: 'np-bloco-topo' }, h('h3', null, titulo), resumo && h('p', { class: 'np-bloco-resumo' }, resumo)),
    conteudo);
  const chips = (rotulo, opcoes, atual, aoEscolher) => h('div', { class: 'np-chips', role: 'group', 'aria-label': rotulo },
    h('span', { class: 'np-chips-rotulo' }, rotulo),
    opcoes.map(([k, r, dica]) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(atual === k), title: dica || null, disabled: !pode || null,
      onclick: () => { if (atual !== k) aoEscolher(k); },
    }, r)));
  const linhaConta = (rotulo, valor, { classe = '', dica } = {}) => h('li', { class: `np-linha ${classe}` },
    h('span', { class: 'np-linha-nome' }, rotulo, dica && h('small', null, dica)), h('span', { class: 'np-linha-valor' }, valor));
  const numeroGrande = (rotulo, valor, dica, classe = '') => h('div', { class: `np-num ${classe}` },
    h('span', { class: 'np-num-rotulo' }, rotulo), h('strong', null, valor), dica && h('small', null, dica));

  // ---- editor de listas (equipe, ferramentas, custos, ajustes, doações) ----
  // colunas: [{ k, rotulo, tipo: 'texto' | 'numero' | 'opcoes', opcoes, lista, dica(linha) }]
  function editorLista(campo, colunas, nova, extras = []) {
    const linhas = ui.rascunho;
    const msg = h('p', { class: 'cx-msg', role: 'status' });
    const entrada = (linha, col) => {
      let el;
      if (col.tipo === 'opcoes') {
        el = h('select', { class: 'fin-select', 'aria-label': col.rotulo }, col.opcoes.map(([k, r]) => h('option', { value: k }, r)));
        el.value = linha[col.k] ?? col.opcoes[0][0];
        el.addEventListener('change', () => { linha[col.k] = el.value; if (col.redesenha) desenhar(); });
      } else {
        el = h('input', {
          type: 'text', autocomplete: 'off', 'aria-label': col.rotulo, list: col.lista || null,
          inputmode: col.tipo === 'numero' ? 'decimal' : null, placeholder: col.dica?.(linha) || col.rotulo,
        });
        el.value = linha[col.k] ?? '';
        el.addEventListener('input', () => { linha[col.k] = el.value; });
      }
      return h('label', { class: `np-ed-campo np-ed-${col.k}` }, h('span', null, col.rotulo), el);
    };
    const salvar = async () => {
      const limpas = [];
      for (const linha of linhas) {
        const limpa = {};
        let vazia = true;
        for (const col of colunas) {
          const v = linha[col.k];
          if (col.tipo === 'numero') {
            const t = String(v ?? '').trim();
            if (!t) { limpa[col.k] = col.opcional ? null : 0; continue; }
            const x = col.inteiro ? Number(t.replace(/^\+/, '').replace('−', '-')) : lerValor(t);
            if (!Number.isFinite(x) || (col.inteiro && !Number.isInteger(x)) || (!col.negativo && x < 0)) {
              msg.textContent = `"${t}" não é um número válido em ${col.rotulo.toLowerCase()}.`; return;
            }
            limpa[col.k] = x; vazia = false;
          } else if (col.tipo === 'opcoes') limpa[col.k] = v ?? col.opcoes[0][0];
          else { limpa[col.k] = String(v ?? '').trim(); if (limpa[col.k]) vazia = false; }
        }
        if (!vazia) limpas.push(limpa);
      }
      if (ocupado) return;
      ocupado = true; msg.textContent = 'Salvando…';
      try { await apiNeg.mudar(n.id, { [campo]: limpas }); }
      catch (erro) { msg.textContent = 'Não salvou: ' + erro.message; ocupado = false; return; }
      ocupado = false;
      ui.editando = null; ui.rascunho = null;
      avisar('Salvo.');
      await ctx.recarregar({});
    };
    const caixa = h('div', { class: 'np-editor' },
      linhas.length ? h('ol', { class: 'np-ed-linhas' }, linhas.map((linha, i) => h('li', { class: 'np-ed-linha' },
        colunas.map(col => entrada(linha, col)),
        h('button', { type: 'button', class: 'discreto np-ed-tirar', title: 'Tirar esta linha', 'aria-label': 'Tirar esta linha',
          onclick: () => { linhas.splice(i, 1); desenhar(); } }, '×'))))
        : h('p', { class: 'np-vazio' }, 'Nada na lista.'),
      h('div', { class: 'np-ed-fim' },
        h('button', { type: 'button', class: 'discreto', onclick: () => { linhas.push(nova()); desenhar(); } }, '+ Linha'),
        extras,
        h('span', { class: 'np-ed-espaco' }),
        h('button', { type: 'button', class: 'discreto', onclick: () => { ui.editando = null; ui.rascunho = null; desenhar(); } }, 'Cancelar'),
        h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar')),
      msg);
    caixa.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ui.editando = null; ui.rascunho = null; desenhar(); }
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); salvar(); }
    });
    return caixa;
  }
  const botaoEditar = (campo, rotulo = '✎ Editar') => pode && ui.editando !== campo && h('button', {
    type: 'button', class: 'discreto np-editar',
    onclick: () => { ui.editando = campo; ui.rascunho = structuredClone(lista(n[campo])); avisar(''); desenhar(); },
  }, rotulo);
  const listaSimples = (campo, rotuloNome, placeholder, { inteiro = false, negativo = false } = {}) => editorLista(campo, [
    { k: 'nome', rotulo: rotuloNome, tipo: 'texto', dica: () => placeholder },
    { k: 'valor', rotulo: inteiro ? 'Valor no teste' : 'Valor (T$)', tipo: 'numero', inteiro, negativo, dica: () => (inteiro ? 'Ex.: +2 ou -2' : '0') },
  ], () => ({ nome: '', valor: '' }));

  // ---- capa e números ----
  function capa(c) {
    const sobre = c.obra ? ['Obra beneficente', c.cat.nome, `Porte ${c.porte.nome.toLowerCase()}`]
      : [`${c.tipo.nome}${c.luxo ? ' de luxo' : ''}`, `Porte ${c.porte.nome.toLowerCase()}`];
    return h('header', { class: `np-capa neg-${n.situacao}` },
      h('div', { class: 'np-capa-texto' },
        h('p', { class: 'np-sobre' }, sobre.join(' · ')),
        h('h2', null, n.nome),
        (n.ramo || n.lugar) && h('p', { class: 'np-meta' }, [n.ramo, n.lugar].filter(Boolean).join(' · ')),
        n.pessoas && h('p', { class: 'np-meta' }, h('span', null, 'Sócios e quem cuida: '), n.pessoas),
        n.notas && h('p', { class: 'np-notas' }, n.notas)),
      h('div', { class: 'np-capa-lado' },
        h('span', { class: 'neg-selo' }, NOME_SITUACAO[n.situacao] || n.situacao),
        pode && h('button', { type: 'button', class: 'discreto', onclick: () => { ui.editando = 'info'; avisar(''); desenhar(); } }, '✎ Editar')));
  }

  // ---- o teste do fim do mês (negócio) ----
  function parteTeste(c) {
    const { cd, bonus, partes, faixas, dados } = c;
    const tabela = h('table', { class: 'np-dado' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'No d20'), h('th', { scope: 'col' }, 'Total'), h('th', { scope: 'col' }, 'Resultado'),
        h('th', { scope: 'col', class: 'np-dir' }, 'Faturamento'), h('th', { scope: 'col', class: 'np-dir' }, 'Lucro do mês'), h('th', { scope: 'col', class: 'np-dir' }, 'Chance'))),
      h('tbody', null, faixas.slice().reverse().map(f => h('tr', { class: `np-p${f.pct}`, 'data-de': f.de, 'data-ate': f.ate },
        h('td', null, h('b', null, f.de === f.ate ? `${f.de}` : `${f.de} a ${f.ate}`)),
        h('td', null, f.totalDe === f.totalAte ? `${f.totalDe}` : `${f.totalDe} a ${f.totalAte}`),
        h('td', null, `${RESULTADO[f.pct]} · ${f.pct}%`),
        h('td', { class: 'np-dir' }, T(f.fat)),
        h('td', { class: `np-dir np-lucro ${f.lucro < 0 ? 'neg' : 'pos'}` }, assinado(f.lucro)),
        h('td', { class: 'np-dir np-chance' }, `${f.n * 5}%`)))));
    const fita = h('div', { class: 'np-fita', 'aria-hidden': 'true' }, dados.map(x => h('span', {
      class: `np-p${x.pct}${x.lucro < 0 ? ' prejuizo' : ''}`, 'data-d': x.d,
      title: `${x.d} no d20: total ${x.total}, ${x.pct}%, lucro ${assinado(x.lucro)}`,
    }, x.d)));
    const resumo = c.fechada ? 'Com o Vesper em missão, a banca não abre: não fatura e só paga o custo fixo.'
      : c.minimo == null ? 'Com esse bônus, todo resultado dá prejuízo.'
      : c.minimo === 1 ? 'Qualquer resultado no d20 dá lucro.'
      : `Para não ter prejuízo, precisa tirar ${c.minimo} ou mais no d20 (${(21 - c.minimo) * 5}% de chance).`;
    const avisoGerente = !c.presente && !c.banca && c.gerente.salario === 0
      && h('p', { class: 'np-alerta' }, 'Com o Vesper em missão, o negócio precisa de um gerente: ele não produz e é um salário a mais.');

    const controles = h('div', { class: 'np-controles' },
      chips('O Vesper', [['presente', 'Presente', 'Passa pelo menos 20 dias do mês no negócio e não sai em aventura'], ['missao', 'Em missão', '−5 no teste; precisa de gerente']],
        c.presente ? 'presente' : 'missao', k => salvarCampos({ dono_presente: k === 'presente' })),
      !c.banca && chips('Gerente', [['nenhum', 'Nenhum'], ['comum', 'Comum (+2, T$ 35)'], ['experiente', 'Experiente (+5, T$ 60)']],
        n.gerente || 'nenhum', k => salvarCampos({ gerente: k })),
      chips('Primeiro mês', [['sim', 'Sim (−5)', 'Ninguém conhece o lugar ainda'], ['nao', 'Não']],
        n.inauguracao ? 'sim' : 'nao', k => salvarCampos({ inauguracao: k === 'sim' })));

    const listaPartes = h('ul', { class: 'np-partes' },
      partes.map(p => h('li', null,
        h('span', { class: 'np-parte-nome' }, p.nome, h('small', null, p.fonte)),
        h('b', { class: p.valor < 0 ? 'neg' : p.valor > 0 ? 'pos' : '' }, sinal(p.valor)))),
      h('li', { class: 'np-partes-total' }, h('span', null, 'Bônus no teste'), h('b', null, sinal(bonus))));

    return secao('np-teste', 'O teste do fim do mês',
      `Ofício (administração) do Vesper contra a CD ${cd}. Quem rola é sempre o dono, mesmo com gerente.`,
      h('div', { class: 'np-teste-grade' },
        h('div', { class: 'np-teste-lado' },
          h('div', { class: 'np-cd' },
            h('span', { class: 'np-cd-rotulo' }, 'CD'), h('strong', null, cd),
            h('small', null, `${c.porte.nome} ${c.porte.cd}${c.luxo ? ' + luxo 3' : ''}`)),
          listaPartes,
          ui.editando === 'ajustes' ? listaSimples('ajustes', 'O que é', 'Ex.: concorrente na rua, salão reformado', { inteiro: true, negativo: true })
            : h('p', { class: 'np-dica' }, 'Melhorias, dívidas e o que o mestre der pelo RP entram como ajustes. ', botaoEditar('ajustes', '✎ Ajustes'))),
        h('div', { class: 'np-teste-principal' },
          controles, avisoGerente,
          fita,
          h('div', { class: 'np-tabela' }, tabela),
          h('p', { class: 'np-resumo-dado' }, resumo, ' ',
            h('span', null, `Na média, ${c.media < 0 ? 'o prejuízo é de' : 'o lucro é de'} ${T(Math.abs(c.media))} por mês.`)),
          pode && fecharMes(c))));
  }

  // ---- fechar o mês: o d20 que saiu vira o lucro (ou prejuízo) no livro-caixa ----
  function campoMes() {
    const mesEl = h('select', { class: 'fin-select', 'aria-label': 'Mês' }, MESES.map(([nome], i) => h('option', { value: i + 1 }, nome)));
    mesEl.value = String(ui.mes);
    mesEl.addEventListener('change', () => { ui.mes = Number(mesEl.value); });
    const anoEl = h('input', { type: 'number', class: 'fin-ano', 'aria-label': 'Ano', value: ui.ano });
    anoEl.addEventListener('input', () => { ui.ano = anoEl.value; });
    return [mesEl, anoEl];
  }
  function fecharMes(c) {
    const d20El = h('input', { type: 'number', min: 1, max: 20, class: 'np-d20', 'aria-label': 'Quanto saiu no d20', placeholder: 'd20', value: ui.d20 });
    const previa = h('p', { class: 'np-previa', 'aria-live': 'polite' });
    const naBolsaEl = h('input', { type: 'checkbox', checked: ui.naBolsa && !!bolsa, disabled: !bolsa });
    naBolsaEl.addEventListener('change', () => { ui.naBolsa = naBolsaEl.checked; });
    const msg = h('p', { class: 'cx-msg', role: 'status' });
    const mostrar = () => {
      const d = Number(ui.d20);
      for (const el of raiz.querySelectorAll('.np-fita span, .np-dado tbody tr')) {
        const de = Number(el.dataset.d || el.dataset.de), ate = Number(el.dataset.d || el.dataset.ate);
        el.classList.toggle('marcado', d >= de && d <= ate);
      }
      if (!(Number.isInteger(d) && d >= 1 && d <= 20)) { previa.textContent = 'Escreva quanto saiu no d20 para ver o resultado.'; previa.className = 'np-previa'; return; }
      const x = c.dados[d - 1];
      const dif = x.total - c.cd;
      previa.className = `np-previa np-p${x.pct}`;
      previa.replaceChildren(
        h('span', null, `${d} ${sinal(c.bonus)} = `, h('b', null, x.total), ` contra CD ${c.cd}: `,
          dif < 0 ? `falhou por ${-dif}` : dif === 0 ? 'passou na conta' : `passou por ${dif}`, ` → ${x.pct}%.`),
        h('span', null, ` Faturou ${T(x.fat)}; `, h('b', { class: x.lucro < 0 ? 'neg' : 'pos' }, `${x.lucro < 0 ? 'prejuízo de' : 'lucro de'} ${T(Math.abs(x.lucro))}`), '.'));
    };
    d20El.addEventListener('input', () => { ui.d20 = d20El.value; mostrar(); });
    requestAnimationFrame(mostrar);
    const registrar = () => registrarMes(c, msg);
    const caixa = h('div', { class: 'np-fechar' },
      h('h4', null, 'Fechar o mês'),
      h('div', { class: 'np-fechar-campos' },
        h('label', { class: 'fin-campo' }, h('span', null, 'Saiu no d20'), d20El),
        h('div', { class: 'fin-campo' }, h('span', null, 'Mês'), h('div', { class: 'fin-junto' }, campoMes()))),
      previa,
      h('div', { class: 'fin-fim' },
        h('label', { class: 'fin-marca', title: bolsa ? '' : 'A ficha não está no site.' }, naBolsaEl, ' O lucro entra na bolsa da ficha (o prejuízo sai dela)'),
        h('button', { type: 'button', class: 'botao', onclick: registrar }, 'Registrar o mês')),
      msg);
    caixa.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.type !== 'checkbox') { ev.preventDefault(); registrar(); } });
    return caixa;
  }

  function lerMesAno(msg) {
    const ano = Number(ui.ano), mes = Number(ui.mes);
    if (!Number.isInteger(ano) || String(ui.ano).trim() === '') { msg.textContent = 'Escreva o ano.'; return null; }
    const d = hoje?.();
    const dia = d && d.ano === ano && d.mes === mes ? d.dia : 30;
    return { ano, mes, dia };
  }

  async function registrarMes(c, msg) {
    if (ocupado) return;
    const d = Number(ui.d20);
    if (!c.obra && !(Number.isInteger(d) && d >= 1 && d <= 20)) { msg.textContent = 'Escreva quanto saiu no d20 (de 1 a 20).'; return; }
    const data = lerMesAno(msg);
    if (!data) return;
    const repetido = meses.some(m => m.ano === data.ano && m.mes === data.mes);
    if (repetido && !(await perguntar({
      titulo: `${nomeMes(data.mes)} de ${data.ano} já foi fechado`,
      texto: 'Fechar de novo anota outro resultado para o mesmo mês, além do que já está lá.',
      sim: 'Fechar de novo',
    }))) return;
    const x = c.obra ? null : c.dados[d - 1];
    const valor = c.obra ? -c.aPagar : x.lucro;
    const naBolsa = !!bolsa && ui.naBolsa;
    if (naBolsa && valor < 0) {
      const tem = Number(bolsa.ler().t) || 0;
      if (tem + valor < 0 && !(await perguntar({
        titulo: 'A bolsa não tem tudo isso',
        texto: `A bolsa da ficha só tem ${T(tem)}. Registrando assim mesmo, ela fica com ${assinado(r1(tem + valor))}.`,
        sim: 'Registrar mesmo assim',
      }))) return;
    }
    ocupado = true; msg.textContent = 'Registrando…';
    let financa = null;
    try {
      if (valor !== 0) {
        const descricao = c.obra ? `Custos de ${nomeMes(data.mes)} (${plural(c.atendimentos, c.cat.um, c.cat.varios)})`
          : `${valor > 0 ? 'Lucro' : 'Prejuízo'} de ${nomeMes(data.mes)} (d20 ${d}, ${x.pct}%)`;
        financa = await apiFinancas.criar({
          tipo: valor > 0 ? 'entrada' : 'saida', valor: Math.abs(valor), moeda: 't', descricao, quem: null,
          na_bolsa: naBolsa, negocio_id: n.id, ...data,
        });
      }
      await apiMeses.adicionar(c.obra
        ? { negocio_id: n.id, ano: data.ano, mes: data.mes, lucro: valor, atendimentos: c.atendimentos, renda_base: c.producao, faturamento: 0, financa_id: financa?.id ?? null }
        : {
          negocio_id: n.id, ano: data.ano, mes: data.mes, d20: d, bonus: c.bonus, cd: c.cd, total: x.total, percentual: x.pct,
          renda_base: c.base, faturamento: x.fat, lucro: x.lucro, financa_id: financa?.id ?? null,
          partes: c.partes.map(p => ({ nome: p.nome, valor: p.valor })),
        });
    } catch (erro) {
      if (financa) { try { await apiFinancas.remover(financa.id); } catch { /* o aviso abaixo basta */ } }
      msg.textContent = 'Não registrou: ' + erro.message; ocupado = false; return;
    }
    let aviso = c.obra ? `Mês pago: ${T(-valor)} no livro-caixa.` : valor > 0 ? `Lucro de ${T(valor)} anotado no livro-caixa.` : valor < 0 ? `Prejuízo de ${T(-valor)} anotado no livro-caixa.` : 'Mês fechado sem lucro nem prejuízo.';
    if (naBolsa && valor !== 0) {
      const r = await bolsa.mexer('t', valor);
      if (r !== true) aviso += ` Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    if (!c.obra && n.inauguracao) {
      try { await apiNeg.mudar(n.id, { inauguracao: false }); aviso += ' O primeiro mês passou: o −5 sai do teste.'; }
      catch { /* fica marcado; dá para tirar no botão */ }
    }
    ui.d20 = '';
    ocupado = false;
    avisar(aviso);
    await ctx.recarregar({ livro: true, meses: true });
  }

  async function desfazerMes(m) {
    if (ocupado) return;
    const l = lancamentos.find(x => Number(x.id) === Number(m.financa_id));
    const volta = l?.na_bolsa ? (l.tipo === 'entrada' ? -Number(l.valor) : Number(l.valor)) : 0;
    const partes = [
      l && `O lançamento "${l.descricao}" sai do livro-caixa.`,
      volta && bolsa && (volta > 0 ? `${T(volta)} voltam para a bolsa da ficha.` : `${T(-volta)} saem da bolsa da ficha.`),
    ].filter(Boolean);
    if (!(await perguntar({
      titulo: `Desfazer o fechamento de ${m.mes ? `${nomeMes(m.mes)} de ${m.ano}` : 'este mês'}?`,
      texto: partes, sim: 'Desfazer', perigo: true,
    }))) return;
    ocupado = true; avisar('Desfazendo…');
    try { await apiMeses.remover(m.id); }
    catch (erro) { avisar('Não desfez: ' + erro.message); ocupado = false; return; }
    let aviso = 'Mês desfeito.';
    if (l) {
      try { await apiFinancas.remover(l.id); }
      catch (erro) { aviso = `Desfeito aqui, mas o lançamento continua no livro-caixa (${erro.message}). Apague por lá.`; }
    }
    if (volta && bolsa) {
      const r = await bolsa.mexer(l.moeda, volta);
      if (r !== true) aviso += ` Mas a ficha não salvou (${r?.message || 'erro'}). Confira o dinheiro na aba Ficha.`;
    }
    // Era o único mês e foi o da inauguração: o −5 do primeiro mês volta.
    const eraPrimeiro = lista(m.partes).some(p => p.nome === 'Primeiro mês');
    if (eraPrimeiro && meses.length === 1) { try { await apiNeg.mudar(n.id, { inauguracao: true }); } catch { /* dá para marcar no botão */ } }
    ocupado = false;
    avisar(aviso);
    await ctx.recarregar({ livro: true, meses: true });
  }

  // ---- a obra: atendimentos e quem paga ----
  function parteObra(c) {
    const cat = c.cat;
    const controles = h('div', { class: 'np-controles' },
      chips('O Vesper', [['presente', 'Presente'], ['missao', 'Em missão']], c.presente ? 'presente' : 'missao', k => salvarCampos({ dono_presente: k === 'presente' })),
      !c.banca && chips('Gerente', [['nenhum', 'Nenhum'], ['comum', 'Comum (T$ 35, não produz)']], n.gerente === 'nenhum' ? 'nenhum' : 'comum', k => salvarCampos({ gerente: k })));
    const msg = h('p', { class: 'cx-msg', role: 'status' });
    const naBolsaEl = h('input', { type: 'checkbox', checked: ui.naBolsa && !!bolsa, disabled: !bolsa });
    naBolsaEl.addEventListener('change', () => { ui.naBolsa = naBolsaEl.checked; });
    return secao('np-teste np-obra', 'O mês da obra',
      'Obra beneficente não vende nada e não tem teste: atende o que a equipe consegue. Desperdício, desvio ou um mês melhor acontecem pelo RP.',
      h('div', { class: 'np-teste-grade' },
        h('div', { class: 'np-teste-lado' },
          h('div', { class: 'np-cd np-atende' },
            h('span', { class: 'np-cd-rotulo' }, 'Atende por mês'), h('strong', null, numero(c.atendimentos)),
            h('small', null, cat.varios)),
          h('ul', { class: 'np-partes' },
            h('li', null, h('span', { class: 'np-parte-nome' }, 'Um atendimento', h('small', null, cat.um)), h('b', null, T(cat.valor))),
            h('li', null, h('span', { class: 'np-parte-nome' }, 'A equipe produz', h('small', null, 'por mês, no ritmo de cada faixa')), h('b', null, T(c.producao))),
            h('li', { class: 'np-partes-total' }, h('span', null, `${T(c.producao)} ÷ ${T(cat.valor)}`), h('b', null, plural(c.atendimentos, cat.um, cat.varios)))),
          h('p', { class: 'np-dica' }, `A equipe precisa ter ${cat.precisa}.`)),
        h('div', { class: 'np-teste-principal' },
          controles,
          !c.presente && n.gerente === 'nenhum' && h('p', { class: 'np-alerta' }, 'Com o Vesper em missão, alguém precisa responder pela obra: um sócio, um voluntário de confiança (pelo RP) ou um gerente comum.'),
          h('p', { class: 'np-resumo-dado' },
            `Custa ${T(c.custo)} por mês`, c.totalDoacoes ? ` − ${T(c.totalDoacoes)} de doações` : '', ' = ',
            h('b', null, `${T(c.aPagar)} saem do bolso do Vesper`), '.',
            h('span', null, c.doacoes.length ? '' : ' Doações só pelo RP: um mecenas, um templo, um comerciante, a coroa.')),
          pode && h('div', { class: 'np-fechar' },
            h('h4', null, 'Pagar o mês'),
            h('div', { class: 'np-fechar-campos' }, h('div', { class: 'fin-campo' }, h('span', null, 'Mês'), h('div', { class: 'fin-junto' }, campoMes()))),
            h('p', { class: 'np-previa' }, c.aPagar ? `Vira uma saída de ${T(c.aPagar)} no livro-caixa, com ${plural(c.atendimentos, cat.um, cat.varios)} anotados.` : 'Nada a pagar este mês: as doações cobrem tudo.'),
            h('div', { class: 'fin-fim' },
              h('label', { class: 'fin-marca', title: bolsa ? '' : 'A ficha não está no site.' }, naBolsaEl, ' Sai da bolsa da ficha'),
              h('button', { type: 'button', class: 'botao', onclick: () => registrarMes(c, msg) }, 'Registrar o mês')),
            msg))));
  }

  // ---- equipe ----
  function parteEquipe(c) {
    const editando = ui.editando === 'equipe';
    const opcoesComo = [['contratado', 'Contratado'], ['reserva', 'Reserva (não produz)'], ['vesper', 'O próprio Vesper'], ...(c.obra ? [['voluntario', 'Voluntário (meio período)']] : [])];
    const resumo = `${plural(c.pessoas, 'pessoa', 'pessoas')} · produz ${T(c.producao)} por mês${c.salarios ? ` · salários ${T(c.salarios)}` : ''}`;
    const conteudo = editando ? editorLista('equipe', [
      { k: 'papel', rotulo: 'Papel', tipo: 'texto', dica: () => 'Ex.: Oficial, Balconista' },
      { k: 'nome', rotulo: 'Quem (se já tem)', tipo: 'texto', lista: 'fin-nomes', dica: () => 'Nome' },
      { k: 'faixa', rotulo: 'Faixa', tipo: 'opcoes', opcoes: FAIXAS },
      { k: 'qtd', rotulo: 'Quantos', tipo: 'numero', dica: () => '1' },
      { k: 'como', rotulo: 'Como', tipo: 'opcoes', opcoes: opcoesComo },
      { k: 'salario', rotulo: 'Salário de cada', tipo: 'numero', opcional: true, dica: l => `Padrão: T$ ${c.luxo ? Math.max(35, SALARIO[l.faixa] || 25) : SALARIO[l.faixa] || 25}` },
    ], () => ({ papel: '', nome: '', faixa: 'comum', qtd: 1, como: 'contratado', salario: '' }), [
      h('button', { type: 'button', class: 'discreto', onclick: () => { ui.rascunho.splice(0, ui.rascunho.length, ...equipePadrao(n)); desenhar(); } }, 'Usar a equipe padrão'),
    ]) : [
      c.equipe.length ? h('div', { class: 'np-tabela' }, h('table', { class: 'np-equipe-tabela' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Quem'), h('th', { scope: 'col' }, 'Faixa'),
          h('th', { scope: 'col', class: 'np-dir' }, 'Produz'), h('th', { scope: 'col', class: 'np-dir' }, 'Salário'))),
        h('tbody', null, c.equipe.map(p => h('tr', { class: `np-como-${p.como}` },
          h('td', null, h('b', null, `${p.qtd > 1 ? `${p.qtd} × ` : ''}${p.papel || NOME_FAIXA[p.faixa]}`),
            p.nome && h('span', { class: 'np-quem' }, ` ${p.nome}`),
            (p.como !== 'contratado' || p.nota) && h('small', null, [COMO[p.como], p.nota].filter((x, i) => x && (i || p.como !== 'contratado')).join(' · '))),
          h('td', null, NOME_FAIXA[p.faixa]),
          h('td', { class: 'np-dir' }, p.produz ? T(p.produz) : '—'),
          h('td', { class: 'np-dir' }, p.salario ? T(p.salario) : '—', p.acima && h('small', null, 'acima do padrão'))))),
        h('tfoot', null, h('tr', null, h('td', { colspan: 2 }, 'Total'), h('td', { class: 'np-dir' }, T(c.producao)), h('td', { class: 'np-dir' }, T(c.salarios))))))
        : h('p', { class: 'np-vazio' }, 'Ninguém na equipe ainda.'),
      h('ul', { class: 'np-notas-lista' },
        c.banca && h('li', null, 'Banca: o Vesper trabalha sozinho e produz metade do que a faixa dele produziria, porque a feira não abre todo dia.'),
        c.comercio && h('li', null, 'Comércio: cada pessoa movimenta o dobro de valor.'),
        c.luxo && h('li', null, `Luxo: a renda base é ×1,5 (${T(c.producao)} × 1,5 = ${T(c.base)}) e todos recebem como qualificados (T$ 35).`),
        !c.ehPadrao && c.padrao.length > 0 && h('li', null, `A equipe padrão deste porte é ${c.padrao.map(p => `${p.qtd} ${(p.qtd > 1 ? FAIXA_PLURAL : NOME_FAIXA)[p.faixa].toLowerCase()}`).join(', ').replace(/, ([^,]*)$/, ' e $1')}.`),
        !c.banca && c.pessoas > c.tamanhoPadrao * 2 && h('li', { class: 'np-alerta' }, `O porte comporta até ${c.tamanhoPadrao * 2} pessoas (o dobro da equipe padrão).`),
        !c.obra && !c.banca && h('li', null, c.reservas ? `${plural(c.reservas, 'reserva cobre', 'reservas cobrem')} folgas e faltas.` : 'Sem reservas: quem falta deixa de produzir. Uma reserva para cada 4 pessoas ajuda a moral.'),
        c.obra && h('li', null, 'Voluntários não recebem e trabalham meio período: cada um vale meio contratado da mesma faixa.')),
    ];
    return secao('np-equipe', 'Equipe', resumo, conteudo, !editando && h('div', { class: 'np-acoes' }, botaoEditar('equipe', '✎ Mexer na equipe')));
  }

  // ---- a conta do mês (o recibo) ----
  function parteConta(c) {
    if (c.obra) {
      return secao('np-conta', 'A conta do mês', 'Sem imposto: não há venda.',
        h('ol', { class: 'np-recibo' },
          h('li', { class: 'np-recibo-grupo' }, 'O que a equipe faz'),
          linhaConta('Valor atendido', T(c.producao), { dica: plural(c.atendimentos, c.cat.um, c.cat.varios) }),
          h('li', { class: 'np-recibo-grupo' }, 'Custos'),
          linhaConta('Salários dos contratados', T(c.salarios)),
          linhaConta('Aluguel e manutenção', T(c.fixo), { dica: `custo fixo do porte ${c.porte.nome.toLowerCase()}` }),
          linhaConta('Insumos', T(c.insumos), { dica: '1/3 do valor atendido: comida, lenha, cobertores, ervas' }),
          linhaConta('Despesas da casa', T(c.casa), { dica: '15% do valor atendido' }),
          c.gerente.salario > 0 && linhaConta('Gerente', T(c.gerente.salario)),
          c.extras.map(x => linhaConta(x.nome, T(x.valor))),
          linhaConta('Custo do mês', T(c.custo), { classe: 'np-recibo-soma' }),
          c.doacoes.map(x => linhaConta(`Doação: ${x.nome}`, `− ${T(x.valor)}`, { classe: 'pos' })),
          linhaConta('Sai do bolso do Vesper', T(c.aPagar), { classe: 'np-recibo-total' })),
        h('div', { class: 'np-duas' },
          h('div', null, h('h4', null, 'Doações por mês'),
            ui.editando === 'doacoes' ? listaSimples('doacoes', 'De quem', 'Ex.: Templo de Lena')
              : [c.doacoes.length ? null : h('p', { class: 'np-vazio' }, 'Só pelo RP: um mecenas, um templo, um comerciante, a coroa.'), botaoEditar('doacoes', '✎ Doações')]),
          h('div', null, h('h4', null, 'Outros custos por mês'),
            ui.editando === 'custos_extras' ? listaSimples('custos_extras', 'O que é', 'Ex.: lenha extra no inverno')
              : [c.extras.length ? null : h('p', { class: 'np-vazio' }, 'Nenhum.'), botaoEditar('custos_extras', '✎ Outros custos')])));
    }
    const cem = c.cem;
    const variaveis = r1(cem.material + cem.casa + cem.imposto);
    return secao('np-conta', 'A conta do mês', 'Num mês de 100% (quando o teste só passa). O que muda com o dado é o faturamento.',
      h('ol', { class: 'np-recibo' },
        linhaConta('Faturamento', T(cem.fat), { classe: 'np-recibo-soma', dica: `renda base da equipe${c.luxo ? ', com o ×1,5 do luxo' : ''}` }),
        h('li', { class: 'np-recibo-grupo' }, 'Sai junto com o faturamento (cresce e cai com o dado)'),
        linhaConta(c.tipo.rotulo.split(' (')[0], `− ${T(cem.material)}`, { dica: c.tipo.rotulo.match(/\((.*)\)/)?.[1] }),
        linhaConta('Despesas da casa', `− ${T(cem.casa)}`, { dica: '15%: desgaste, perdas, lenha, encalhe' }),
        linhaConta('Imposto', `− ${T(cem.imposto)}`, { dica: '10%' }),
        linhaConta(`Sobra para o resto (${Math.round(c.margem * 100)}%)`, T(r1(cem.fat - variaveis)), { classe: 'np-recibo-soma' }),
        h('li', { class: 'np-recibo-grupo' }, 'Sai todo mês, aconteça o que acontecer'),
        linhaConta('Salários', `− ${T(c.salarios)}`, { dica: `${plural(c.pessoas, 'pessoa', 'pessoas')} na equipe` }),
        linhaConta('Aluguel e manutenção', `− ${T(c.fixo)}`, { dica: `custo fixo do porte ${c.porte.nome.toLowerCase()}${c.pesado ? ', ×3 no pesado' : ''}${c.luxo ? ', ×2 no luxo' : ''}` }),
        c.gerente.salario > 0 && linhaConta(c.gerente.nome, `− ${T(c.gerente.salario)}`),
        c.extras.map(x => linhaConta(x.nome, `− ${T(x.valor)}`)),
        linhaConta('Custos do mês, somados', T(r1(variaveis + c.custosFixos)), { classe: 'np-recibo-soma' }),
        linhaConta('Lucro do Vesper', assinado(cem.lucro), { classe: `np-recibo-total ${cem.lucro < 0 ? 'neg' : 'pos'}` })),
      h('p', { class: 'np-dica' }, `Os custos fixos (${T(c.custosFixos)}) saem mesmo num mês ruim. Se o lucro der negativo, o Vesper cobre a diferença do bolso. Ele ainda tem o próprio custo de vida de T$ 25 por mês.`),
      h('div', null, h('h4', null, 'Outros custos por mês'),
        ui.editando === 'custos_extras' ? listaSimples('custos_extras', 'O que é', 'Ex.: pregoeiro, aluguel de carroça')
          : [c.extras.length ? null : h('p', { class: 'np-vazio' }, 'Nenhum além dos da regra.'), botaoEditar('custos_extras', '✎ Outros custos')]));
  }

  // ---- abrir o negócio ----
  function parteAbertura(c) {
    const lucroRef = c.obra ? null : c.cem.lucro;
    const seiPaga = !c.obra && lucroRef > 0 ? `Num mês de 100%, se paga em uns ${Math.ceil(c.abertura / lucroRef)} meses` : null;
    // A média de sempre, sem o −5 do primeiro mês (que só vale uma vez).
    const mediaNormal = c.obra ? 0 : n.inauguracao ? contas({ ...n, inauguracao: false }, ficha).media : c.media;
    const mesesMedia = mediaNormal > 0 ? Math.ceil(c.abertura / mediaNormal) : null;
    const comMedia = c.obra || !seiPaga ? ''
      : mesesMedia && mesesMedia <= 60 ? `; com o bônus de sempre do Vesper, na média, em uns ${mesesMedia}`
      : '; com o bônus de sempre do Vesper, na média, demora demais para se pagar';
    return secao('np-abertura', 'Para abrir', `Uma vez só · leva ${c.porte.abrir}`,
      h('ol', { class: 'np-recibo' },
        linhaConta('Ponto e estrutura', T(c.ponto), { dica: `aluguel adiantado, reforma e móveis${c.pesado ? ' (×3 no pesado)' : ''}${c.luxo ? ' (×1,5 no luxo)' : ''}` }),
        linhaConta('Alvará', T(c.porte.alvara), { dica: 'da guilda ou da coroa; vale um ano, renovar custa o mesmo' }),
        c.ferramentas.map(f => linhaConta(f.nome, T(c.pesado ? f.valor * 2 : f.valor), { dica: c.pesado ? 'preço do catálogo ×2 (pesado)' : 'preço do catálogo do reino' })),
        c.comercio && linhaConta('Estoque inicial', T(c.estoque), { dica: 'metade do faturamento de um mês' }),
        linhaConta('Total para abrir', T(c.abertura), { classe: 'np-recibo-total' })),
      h('p', { class: 'np-dica' }, `Ferramentas que o porte ${c.porte.nome.toLowerCase()} pede: ${c.porte.kits}.`,
        !c.ferramentas.length ? ' Nenhuma anotada ainda.' : '',
        seiPaga ? ` ${seiPaga}${comMedia}.` : ''),
      ui.editando === 'ferramentas' ? listaSimples('ferramentas', 'Ferramenta', 'Ex.: Instrumentos de ofício') : h('div', { class: 'np-acoes' }, botaoEditar('ferramentas', '✎ Ferramentas')));
  }

  // ---- reputação e moral ----
  function parteFama(c) {
    const rep = num(n.reputacao);
    const pips = h('div', { class: 'np-pips', role: 'group', 'aria-label': 'Reputação' },
      [0, 1, 2, 3, 4, 5].map(i => h('button', {
        type: 'button', class: `np-pip${i && i <= rep ? ' cheio' : ''}${i === 0 ? ' zero' : ''}`, 'aria-pressed': String(i === rep),
        'aria-label': `Reputação ${i}`, title: `Reputação ${i}${c.obra ? '' : ` (+${i} no teste)`}`, disabled: !pode || null,
        onclick: () => { if (i !== rep) salvarCampos({ reputacao: i }, `Reputação ${i}.`); },
      }, i === 0 ? '0' : '★')));
    // Constância nos dados: 3 meses seguidos passando por 10 dão +1; 3 falhando por 5 dão −1.
    const ultimos = meses.filter(m => m.percentual != null).sort((a, b) => num(a.ano) - num(b.ano) || num(a.mes) - num(b.mes) || a.id - b.id).slice(-3);
    const constancia = ultimos.length === 3 && (ultimos.every(m => m.percentual === 150) ? 'Três meses seguidos passando por 10: a reputação sobe +1.'
      : ultimos.every(m => m.percentual === 50) ? 'Três meses seguidos falhando por 5: a reputação cai −1.' : '');
    const moral = MORAIS.find(([k]) => k === n.moral) || MORAIS[1];
    return secao('np-fama', 'Reputação e moral', c.obra ? 'Reputação com o povo atendido.' : `Cada nível de reputação dá +1 no teste (agora +${rep}).`,
      h('div', { class: 'np-rep' }, pips, h('p', { class: 'np-dica' },
        'É o que os clientes pensam do negócio dentro do público que ele atende. Sobe ou cai no RP: um cliente importante bem atendido, um feito do Vesper; ou um calote, um escândalo, um crime descoberto.')),
      constancia && h('p', { class: 'np-alerta' }, constancia),
      !c.obra && h('div', null,
        chips('Moral da equipe', MORAIS.map(([k, r, d]) => [k, r, d]), moral[0], k => salvarCampos({ moral: k }, 'Moral mudada.')),
        h('p', { class: `np-moral np-moral-${moral[0]}` }, moral[2]),
        h('p', { class: 'np-dica' }, 'A moral não muda o teste: é só RP. Sobe com reservas, salário acima do padrão, ajuda a quem está em apuros, festa ou bônus num mês bom. Cai com salário atrasado, gente sobrecarregada e maus-tratos.')));
  }

  // ---- para o Vesper, e crescer ----
  function parteDono(c) {
    if (c.obra) {
      return secao('np-dono', 'O que o Vesper ganha', 'Nada em dinheiro: o ganho é todo de RP.',
        h('ul', { class: 'np-notas-lista' },
          h('li', null, 'Reputação com o povo atendido.'),
          h('li', null, 'Informação: quem come e dorme lá vê e ouve muita coisa na cidade.'),
          h('li', null, 'Favores de templos, autoridades e famílias ajudadas.'),
          h('li', null, 'Aliados e inimigos: quem lucrava com a fome ou com os desabrigados pode não gostar.'),
          h('li', null, 'O grupo pode comer e dormir na obra.')));
    }
    const hospedagem = n.tipo === 'servico' && { banca: 'comum', pequeno: 'comum', medio: 'confortável', grande: 'luxuosa' }[n.porte];
    const i = ORDEM_PORTE.indexOf(n.porte);
    const prox = ORDEM_PORTE[i + 1];
    const amp = AMPLIAR[n.porte];
    const rep = num(n.reputacao);
    return secao('np-dono', 'Para o Vesper', 'O maior valor do negócio não é o lucro, e sim o que ele oferece no dia a dia.',
      h('ul', { class: 'np-notas-lista' },
        h('li', null, h('b', null, 'Preço de custo: '), `compra o que o negócio produz ou vende pela metade do preço do catálogo, até ${T(c.base)} por mês (paga ${T(c.base / 2)}). Só com o negócio aberto no mês, para ele e o grupo, não para revender.`),
        hospedagem && h('li', null, h('b', null, 'Hospedagem: '), `ele e o grupo comem e se hospedam de graça, em estadia ${hospedagem}.`),
        h('li', null, h('b', null, 'Base: '), 'ponto de encontro, depósito para equipamento, contatos e boatos.')),
      h('h4', null, 'Crescer'),
      h('ul', { class: 'np-notas-lista' },
        prox ? h('li', { class: rep >= amp.rep ? 'pode' : 'falta' },
          h('b', null, `Para ${PORTES[prox].nome.toLowerCase()}: `),
          `reputação ${amp.rep} (${rep >= amp.rep ? 'já tem' : `agora ${rep}`}), obra de ${T(amp.obra * (c.pesado ? 3 : 1))}${c.pesado ? ' (o triplo, no pesado)' : ''}, alvará novo de ${T(amp.alvara)}, ${amp.dura}. Durante a obra e no primeiro mês do porte novo, −2 no teste.`)
          : h('li', null, 'Já é grande. Dá para crescer para os lados: uma filial em outra cidade, que começa com metade da reputação.'),
        !c.luxo && h('li', { class: rep >= 2 ? 'pode' : 'falta' }, h('b', null, 'Virar de luxo: '), `reputação 2 (${rep >= 2 ? 'já tem' : `agora ${rep}`}), ${T(c.ponto / 2)} (metade do ponto), 1 mês de obra.`),
        h('li', null, h('b', null, 'Diminuir: '), 'a saída para uma crise. Dispensa a equipe que sobra e recebe 25% da diferença de ponto e estrutura.')));
  }

  // ---- meses fechados e o livro-caixa ----
  function parteMeses(c) {
    const ordenados = [...meses].sort((a, b) => num(b.ano) - num(a.ano) || num(b.mes) - num(a.mes) || b.id - a.id);
    const entrou = somaPorMoeda(lancamentos.filter(l => l.tipo === 'entrada'));
    const saiu = somaPorMoeda(lancamentos.filter(l => l.tipo === 'saida'));
    const recentes = [...lancamentos].sort(maisRecente).slice(0, 6);
    return secao('np-meses', 'Meses fechados', ordenados.length ? plural(ordenados.length, 'mês', 'meses') : 'Nenhum ainda.',
      ordenados.length ? h('ul', { class: 'np-hist' }, ordenados.map(m => h('li', { class: m.percentual ? `np-p${m.percentual}` : '' },
        h('span', { class: 'np-hist-mes' }, m.mes ? `${nomeMes(m.mes)} de ${m.ano}` : 'Sem data'),
        h('span', { class: 'np-hist-texto' }, m.d20 != null
          ? `d20 ${m.d20} ${sinal(num(m.bonus))} = ${m.total} contra CD ${m.cd} · ${m.percentual}% · faturou ${T(m.faturamento)}`
          : `${plural(num(m.atendimentos), c.cat.um, c.cat.varios)}`),
        h('b', { class: num(m.lucro) < 0 ? 'neg' : 'pos' }, assinado(num(m.lucro))),
        pode && h('button', { type: 'button', class: 'discreto cx-desfazer', title: 'Desfazer', 'aria-label': `Desfazer o mês ${m.mes ? nomeMes(m.mes) : ''}`, onclick: () => desfazerMes(m) }, '×'))))
        : h('p', { class: 'np-vazio' }, c.obra ? 'Pague o mês no bloco "O mês da obra" para ele aparecer aqui e no livro-caixa.' : 'Role o d20 no fim do mês e registre no bloco "O teste do fim do mês": o lucro vai para o livro-caixa.'),
      h('h4', null, 'No livro-caixa'),
      lancamentos.length ? [
        h('p', { class: 'neg-totais' }, entrou && ['Entrou ', h('b', { class: 'pos' }, entrou)], entrou && saiu && ' · ', saiu && ['Saiu ', h('b', { class: 'neg' }, saiu)],
          ' · Resultado: ', resultadoPorMoeda(lancamentos).map(([k, v], i) => [i ? ', ' : '', h('b', { class: v < 0 ? 'neg' : 'pos' }, `${v > 0 ? '+' : v < 0 ? '−' : ''}${dinheiro(Math.abs(v), k)}`)])),
        h('ul', { class: 'neg-lancamentos' }, recentes.map(l => h('li', null,
          h('span', { class: 'neg-lanc-texto' }, `${l.dia ? `${l.dia} de ${nomeMes(l.mes)}` : 'sem data'} · ${l.descricao}`),
          h('span', { class: `neg-lanc-valor ${l.tipo === 'entrada' ? 'pos' : 'neg'}` }, `${l.tipo === 'entrada' ? '+' : '−'} ${dinheiro(l.valor, l.moeda)}`)))),
      ] : h('p', { class: 'np-vazio' }, 'Nenhum lançamento ligado a este negócio. No livro-caixa, escolha o negócio ao lançar.'));
  }

  function desenhar() {
    if (!n) return;
    if (ui.editando === 'info') {
      raiz.replaceChildren(
        h('a', { class: 'np-voltar', href: '#financas' }, '← Todos os negócios'),
        formularioNegocio({
          h, n, ficha, SITUACOES,
          aoSalvar: async campos => { await apiNeg.mudar(n.id, campos); ui.editando = null; avisar('Negócio salvo.'); await ctx.recarregar({}); },
          aoCancelar: () => { ui.editando = null; desenhar(); },
          aoApagar: () => ctx.apagar(n, lancamentos.length),
        }),
        status);
      return;
    }
    const c = contas(n, ficha);
    const topo = c.obra ? [
      numeroGrande('Atende por mês', numero(c.atendimentos), `${c.cat.varios}${c.porDia ? ` (uns ${c.porDia} ${c.cat.dia})` : ''}`),
      numeroGrande('Sai do bolso por mês', T(c.aPagar), c.totalDoacoes ? `custa ${T(c.custo)}; doações cobrem ${T(c.totalDoacoes)}` : 'sem doações', 'destaque'),
      numeroGrande('Equipe', String(c.pessoas), `produz ${T(c.producao)}`),
      numeroGrande('Para abrir', T(c.abertura), c.porte.abrir),
    ] : [
      numeroGrande('CD do mês', String(c.cd), `porte ${c.porte.nome.toLowerCase()}${c.luxo ? ' + luxo' : ''}`, 'destaque'),
      numeroGrande('Bônus no teste', sinal(c.bonus), c.minimo == null ? 'todo resultado dá prejuízo' : c.minimo === 1 ? 'qualquer dado dá lucro' : `lucro a partir de ${c.minimo} no d20`),
      numeroGrande('Renda base', T(c.base), 'o que a equipe produz'),
      numeroGrande('Lucro médio', assinado(c.media), `por mês · ${c.chancePrejuizo}% de chance de prejuízo`, c.media < 0 ? 'neg' : 'pos'),
    ];
    raiz.replaceChildren(
      h('a', { class: 'np-voltar', href: '#financas' }, '← Todos os negócios'),
      capa(c),
      h('div', { class: 'np-numeros' }, topo),
      status,
      c.obra ? parteObra(c) : parteTeste(c),
      h('div', { class: 'np-grade' },
        parteEquipe(c),
        parteConta(c),
        parteAbertura(c),
        parteFama(c),
        parteDono(c),
        parteMeses(c)));
  }

  return { elemento: raiz, abrir, aberto: () => n?.id ?? null, fechar: () => { n = null; } };
}
