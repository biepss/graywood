// Ficha de jogo editável (aba Ficha).
// O modelo e as contas vêm da ficha do site La Magie (github.com/hfp-br/La-Magie, do grupo de RPG,
// usada com permissão). A ficha inteira fica numa linha só da tabela ficha_jogo (coluna dados, JSON).
// Só os valores digitados são guardados; totais (atributos, perícias, CA, PV máximo...) são
// calculados aqui a cada mudança, como na ficha original.

import { perguntar } from './pergunta.js?v=175';
import { GRAUS, ILUMINACAO, grauDe, iluminacaoDe, pontosDe, normalizarMaestria, totaisMaestria } from './maestria.js?v=175';
import { juntar, assentar, igual, oQueChegou } from './juntar.js?v=175';
import { comJanelinha, fecharJanelinha } from './janelinha.js?v=175';
import { criarSessao, poderesDoInescrito, custoDoUso, ehPA } from './sessao.js?v=175';

const ATRIBUTOS = [
  ['str', 'FOR', 'Força'], ['dex', 'DES', 'Destreza'], ['con', 'CON', 'Constituição'],
  ['int', 'INT', 'Inteligência'], ['wis', 'SAB', 'Sabedoria'], ['cha', 'CAR', 'Carisma'],
];
const SIGLA = Object.fromEntries(ATRIBUTOS.map(([k, s]) => [k, s]));
const NOME_ATRIBUTO = Object.fromEntries(ATRIBUTOS.map(([k, , n]) => [k, n]));

const PERICIAS = [
  ['Acrobacia', 'dex'], ['Adestramento', 'cha'], ['Atletismo', 'str'], ['Atuação', 'cha'], ['Cavalgar', 'dex'],
  ['Conhecimento', 'int'], ['Cura', 'wis'], ['Diplomacia', 'cha'], ['Enganação', 'cha'], ['Fortitude', 'con'],
  ['Furtividade', 'dex'], ['Guerra', 'int'], ['Iniciativa', 'dex'], ['Intimidação', 'cha'], ['Intuição', 'wis'],
  ['Investigação', 'int'], ['Jogatina', 'cha'], ['Ladinagem', 'dex'], ['Luta', 'str'], ['Misticismo', 'int'],
  ['Nobreza', 'int'], ['Ofício', 'int'], ['Percepção', 'wis'], ['Pilotagem', 'dex'], ['Pontaria', 'dex'],
  ['Reflexos', 'dex'], ['Religião', 'wis'], ['Sobrevivência', 'wis'], ['Vontade', 'wis'],
];
const ATRIBUTO_DA_PERICIA = Object.fromEntries(PERICIAS);
// Efeito de perícia com este alvo vale para todas (Fortitude, Reflexos e Vontade estão na mesma lista).
const TODAS = 'Todas';

// Companhias: marcadores com "nasPericias" (ex.: a Isolde) ganham uma caixinha acima das perícias, na Ficha e no
// modo sessão, em vez de ficar entre os marcadores de combate. O bônus vem dos efeitos ligados a eles.
const companhias = f => f.marcadores.filter(m => m.nasPericias).map(m => ({ m,
  bonus: f.grupos.flatMap(g => g.itens.flatMap(it => it.efeitos)).filter(e => e.marcador === m.id && e.tipo === 'skill' && e.pericia === TODAS)
    .reduce((s, e) => s + num(e.bonus), 0) })).filter(x => x.bonus);
const textoCompanhia = bonus => `${fmt(bonus)} em todas as perícias e resistências`;

// Progressão de perícia da La Magie: já inclui a metade do nível.
const PROGRESSAO = [
  [1, 0, 2], [2, 1, 3], [4, 2, 4], [6, 3, 5], [7, 3, 7], [10, 5, 9], [14, 7, 11], [15, 7, 13], [20, 10, 16],
];

const TIPOS_EFEITO = [
  ['skill', 'Perícia'], ['passive', 'Perícia passiva'], ['attribute', 'Atributo'], ['ac', 'CA'], ['dr', 'Redução de dano (RD)'], ['maxHp', 'PV máximo'], ['hpPerLevel', 'PV por nível'],
  ['attack', 'Ataques'], ['threat', 'Margem de ameaça'], ['maxResource', 'Máximo de recurso'], ['spell', 'Conjuração'],
  ['movement', 'Movimento'], ['carryCapacity', 'Peso carregável'],
];

// Descanso de 8 horas (Tormenta20, regra enviada pelo usuário, arquivo nº 47):
// recupera PV e PM iguais ao nível vezes o fator da qualidade (arredondado para baixo).
const DESCANSOS = [
  ['🔴', 'Ruim', 0.5, 'Relento, chão frio, chuva, lugar muito desconfortável'],
  ['🟡', 'Normal', 1, 'Estalagem simples, cama comum, acampamento bem preparado'],
  ['🟢', 'Confortável', 2, 'Quarto de qualidade, cama limpa, lugar silencioso e protegido'],
  ['👑', 'Luxuoso', 3, 'Suíte de luxo, palácio, mansão nobre'],
];
const ehPM = r => /^(pm|pontos de mana)$/i.test(String(r.nome || '').trim());

// Tipo de cada item do inventário: a aba Combate usa para separar o que importa na luta.
const TIPOS_ITEM = [['', 'Outro'], ['equipamento', 'Equipamento'], ['arma', 'Arma'], ['municao', 'Munição'],
  ['pocao', 'Poção'], ['preparado', 'Preparado / frasco'], ['imbuir', 'Para imbuir']];
const VAI_NA_BANDOLEIRA = ['pocao', 'preparado', 'imbuir'];
const ehBandoleira = i => /bandoleira/i.test(String(i.nome || ''));
const CABE_NA_BANDOLEIRA = 5; // regra da mesa (o usuário pediu): a bandoleira leva no máximo 5 frascos

const PARTES = [['ficha', 'Ficha'], ['combate', 'Combate'], ['habilidades', 'Habilidades'], ['inventario', 'Inventário'], ['maestria', 'Maestria'], ['notas', 'Anotações']];

// Um grupo de habilidades marcado com "aba" sai de Habilidades e ganha uma parte só dele (ex.: a Amanda).
const comAba = f => f.grupos.filter(g => g.aba);
const parteDoGrupo = g => `grupo-${g.id}`;

const num = v => Number(v) || 0;
const mod = total => Math.floor((total - 10) / 2);
const fmt = n => (n >= 0 ? `+${n}` : String(n));
const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const kg = n => `${(Math.round(n * 100) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg`;

// Garante que todas as partes existam, para a ficha nunca quebrar por falta de um campo.
function normalizar(f) {
  f.atributos = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...(f.atributos || {}) };
  f.treinadas = Array.isArray(f.treinadas) ? f.treinadas : [];
  // Especialização: só vale para perícia treinada; dobra a proficiência dela.
  f.especializadas = Array.isArray(f.especializadas) ? f.especializadas.filter(n => f.treinadas.includes(n)) : [];
  f.pv = { atual: 0, temp: 0, nivel1: 0, porNivel: 0, ...(f.pv || {}) };
  f.ca = { modo: 'natural', manual: 10, modos: [], ...(f.ca || {}) };
  if (!f.ca.modos.length) f.ca.modos.push({ id: 'natural', nome: 'Defesa sem armadura', base: 10, atributos: ['dex'], limites: {}, bonusFixo: 0 });
  if (!f.ca.modos.some(m => m.manual)) f.ca.modos.push({ id: 'manual', nome: 'CA manual', manual: true });
  f.conjuracao = { atributo: 'cha', formula: 'legacy', ...(f.conjuracao || {}) };
  f.dinheiro = { t: 0, po: 0, pp: 0, pc: 0, pl: 0, ...(f.dinheiro || {}) };
  for (const chave of ['recursos', 'marcadores', 'grupos', 'ataques', 'inventario']) if (!Array.isArray(f[chave])) f[chave] = [];
  for (const g of f.grupos) {
    g.id ||= novoId();
    g.itens = Array.isArray(g.itens) ? g.itens : [];
    for (const it of g.itens) { it.id ||= novoId(); it.efeitos = it.efeitos || []; }
  }
  for (const lista of [f.ataques, f.inventario, f.recursos, f.marcadores]) for (const x of lista) x.id ||= novoId();
  f.efeitosPoderes = f.efeitosPoderes || {};
  f.efeitosVinculos = f.efeitosVinculos || {}; // id da categoria de vínculo -> efeitos de cada pessoa nela
  f.maestria = normalizarMaestria(f.maestria, novoId);
  f.nivel = Math.max(1, num(f.nivel) || 1);
  return f;
}

// ---------- Contas (iguais às da La Magie) ----------

function calcular(f, poderes, vinc) {
  const ativo = e => !e.marcador || f.marcadores.some(m => m.id === e.marcador && m.ativo);
  const todos = [];
  for (const g of f.grupos) for (const it of g.itens) for (const e of it.efeitos) todos.push({ ...e, fonte: it.nome || 'Habilidade' });
  for (const [chave, lista] of Object.entries(f.efeitosPoderes)) {
    const fonte = chave.startsWith('obs') ? `Obsidiana ${chave.slice(3)}` : poderes.find(p => `p${p.id}` === chave)?.nome || 'Poder';
    for (const e of lista) todos.push({ ...e, fonte });
  }
  // Filho dos sonhos: cada pessoa com vínculo soma os efeitos da categoria dela.
  for (const v of vinc.lista) {
    const cat = vinc.categorias.find(x => Number(x.id) === Number(v.categoria_id));
    for (const e of (cat && f.efeitosVinculos[cat.id]) || []) todos.push({ ...e, fonte: `${v.nome} (${cat.nome})` });
  }
  const ativos = todos.filter(ativo);
  const de = tipo => ativos.filter(e => e.tipo === tipo);
  const soma = lista => lista.reduce((s, e) => s + num(e.bonus), 0);
  const nivel = Math.max(1, num(f.nivel));

  const atributo = {};
  for (const [k] of ATRIBUTOS) {
    const efs = de('attribute').filter(e => e.atributo === k);
    const base = num(f.atributos[k]);
    const total = base + soma(efs);
    atributo[k] = { base, efs, total, mod: mod(total) };
  }
  const modDe = k => atributo[k]?.mod ?? 0;

  const progressao = treinada => {
    let bonus = treinada ? 2 : 0;
    for (const [n, sem, com] of PROGRESSAO) if (nivel >= n) bonus = treinada ? com : sem;
    return bonus;
  };
  const pericia = nome => {
    const k = ATRIBUTO_DA_PERICIA[nome];
    const treinada = f.treinadas.includes(nome);
    const especializada = treinada && f.especializadas.includes(nome);
    const prog = progressao(treinada);
    const efs = de('skill').filter(e => e.pericia === nome || e.pericia === TODAS);
    // Especialização (como no D&D 5e): dobra só a proficiência, que aqui é o que o treinamento soma à progressão.
    // Atributo, metade do nível e bônus de habilidades entram uma vez.
    const treino = treinada ? prog - progressao(false) : 0;
    const total = modDe(k) + prog + soma(efs) + (especializada ? treino : 0);
    const linhas = [nome, '', `${SIGLA[k]} ${atributo[k].total}: ${fmt(modDe(k))}`, `½ nível (${nivel}): ${fmt(prog - treino)}`,
      treinada && `Proficiência: ${fmt(treino)}`, especializada && `Especialização (dobra a proficiência): ${fmt(treino)}`].filter(x => x !== false);
    if (efs.length) {
      linhas.push('', 'Habilidades:');
      for (const e of efs) linhas.push(`• ${e.fonte}${num(e.bonus) ? `: ${fmt(num(e.bonus))}` : ''}${e.texto ? (num(e.bonus) ? ` — ${e.texto}` : `\n  ${e.texto}`) : ''}`);
    }
    linhas.push('', `Total: ${fmt(total)}`);
    // O valor passivo: 10 + a perícia + o que só vale para ele (ex.: o talento Observador).
    const efsPassiva = de('passive').filter(e => e.pericia === nome), passiva = 10 + total + soma(efsPassiva);
    const dicaPassiva = [`10 + ${nome} (${fmt(total)})`, ...efsPassiva.map(e => `• ${e.fonte}: ${fmt(num(e.bonus))}`), ...(efsPassiva.length ? [`Total: ${passiva}`] : [])].join('\n');
    if (efsPassiva.length) linhas.push(`Passiva: ${passiva} (10 ${fmt(total)}${efsPassiva.map(e => `, ${e.fonte} ${fmt(num(e.bonus))}`).join('')})`);
    return { total, treinada, especializada, k, prog, efs, passiva, dicaPassiva, dica: linhas.join('\n') };
  };

  // PV máximo: nível 1 + (níveis seguintes × (PV por nível + bônus por nível)) + bônus no máximo.
  const porNivel = soma(de('hpPerLevel'));
  // Maestria: PV + (mod. de CON × Maestria do PV); PM + (Maestria do PM × nível de Iluminação).
  const maestria = totaisMaestria(f.maestria);
  maestria.bonusPV = modDe('con') * maestria.pv;
  maestria.bonusPM = maestria.pm * maestria.nivel;
  const pvMax = num(f.pv.nivel1) + (nivel - 1) * (num(f.pv.porNivel) + porNivel) + soma(de('maxHp')) + maestria.bonusPV;
  const pvDica = [`Nível 1: ${num(f.pv.nivel1)} PV`,
    nivel > 1 && `Níveis 2–${nivel}: ${nivel - 1} × (${num(f.pv.porNivel)}${porNivel ? ` + bônus ${fmt(porNivel)}` : ''}) = ${(nivel - 1) * (num(f.pv.porNivel) + porNivel)}`,
    ...de('hpPerLevel').map(e => `• ${e.fonte}: ${fmt(num(e.bonus))} por nível após o 1º`),
    ...de('maxHp').map(e => `• ${e.fonte}: ${fmt(num(e.bonus))} no PV máximo`),
    maestria.pv && `• Maestria do PV: ${maestria.pv} × CON ${fmt(modDe('con'))} = ${fmt(maestria.bonusPV)}`,
    `Total: ${pvMax}`].filter(Boolean).join('\n');

  // CA: base do modo escolhido + modificadores (com limite, se houver) + bônus fixo + efeitos de CA.
  const modo = f.ca.modos.find(m => m.id === f.ca.modo) || f.ca.modos[0];
  const linhasCa = [];
  if (!modo || modo.manual) linhasCa.push(['CA manual', num(f.ca.manual)]);
  else {
    linhasCa.push([modo.nome || 'Base', num(modo.base)]);
    for (const k of modo.atributos || []) {
      const limite = modo.limites?.[k];
      const valor = limite === undefined || limite === null || limite === '' ? modDe(k) : Math.min(modDe(k), num(limite));
      if (valor) linhasCa.push([SIGLA[k], valor]);
    }
    if (num(modo.bonusFixo)) linhasCa.push(['Bônus fixo', num(modo.bonusFixo)]);
  }
  for (const e of de('ac')) if (num(e.bonus)) linhasCa.push([e.fonte, num(e.bonus)]);
  const ca = linhasCa.reduce((s, [, v]) => s + v, 0);
  const caTexto = `${linhasCa.map(([n, v], i) => (i ? `${n} ${v}` : `${n}: ${v}`)).join(' + ')} = ${ca}`;

  // RD: cada efeito vale o bônus digitado e, se marcado, metade do nível (para cima). O que "dobra na metade" só dobra
  // a própria parte, com o PV atual em metade do máximo ou menos.
  const metadePV = num(f.pv.atual) <= pvMax / 2;
  const partesRd = de('dr').map(e => {
    const base = (e.meioNivel ? Math.ceil(nivel / 2) : 0) + num(e.bonus), dobrou = !!e.dobraNaMetade && metadePV;
    return { fonte: e.fonte, base, dobrou, valor: dobrou ? base * 2 : base };
  });
  const rd = {
    tem: todos.some(e => e.tipo === 'dr'), total: soma(partesRd.map(p => ({ bonus: p.valor }))), dobrada: partesRd.some(p => p.dobrou),
    dica: [...partesRd.map(p => `${p.fonte}: ${p.dobrou ? `${p.base} × 2 = ${p.valor}` : p.valor}`),
      de('dr').some(e => e.dobraNaMetade) && (metadePV ? `Dobrada: PV em ${Math.floor(pvMax / 2)} ou menos.` : `Dobra com ${Math.floor(pvMax / 2)} PV ou menos.`)].filter(Boolean).join('\n'),
  };

  const proficiencia = 2 + Math.floor((nivel - 1) / 4);
  const movimento = num(f.movimento) + soma(de('movement'));
  const carga = Math.max(0, atributo.str.total * 15 * 0.453592 + soma(de('carryCapacity')));
  const peso = f.inventario.reduce((s, i) => s + num(i.peso) * num(i.quantidade), 0);

  const efsMagia = de('spell');
  const modMagia = modDe(f.conjuracao.atributo);
  const cd = (f.conjuracao.formula === 't20' ? 10 + Math.floor(nivel / 2) : 8 + proficiencia) + modMagia + soma(efsMagia);
  const ataqueMagico = modMagia + proficiencia + efsMagia.reduce((s, e) => s + num(e.acerto), 0);

  const efsAtaque = de('attack');
  const ataque = a => {
    const k = a.atributo || 'none';
    const p = a.pericia ? pericia(a.pericia) : null;
    const acerto = (k === 'none' ? 0 : modDe(k)) + (p ? p.prog + soma(p.efs) : 0) + soma(efsAtaque);
    const kDano = a.atributoDano || k;
    const bonusDano = kDano === 'none' ? 0 : modDe(kDano);
    // Arma imbuída (Éter Elemental etc.): o dano extra do item entra junto.
    const extras = [...efsAtaque.map(e => String(e.dano || '').trim()), String(a.imbuido?.dano || '').trim()].filter(Boolean);
    const dano = [a.dado || '—', bonusDano > 0 ? `+${bonusDano}` : bonusDano < 0 ? String(bonusDano) : ''].join('') +
      extras.map(x => (/^[+-]/.test(x) ? x : `+${x}`)).join('');
    // Margem de ameaça: a da arma, menos os aumentos (ex.: vínculo Antagonista).
    const ameaca = de('threat');
    const margem = Math.max(2, (num(a.margem) || 20) - soma(ameaca));
    const critico = `${margem < 20 ? `${margem}–20` : '20'} / ×${num(a.multiplicador) || 2}`;
    const dicaCritico = [`Margem da arma: ${num(a.margem) || 20}`, ...ameaca.map(e => `• ${e.fonte}: ameaça +${num(e.bonus)}`), `Margem final: ${margem}`].join('\n');
    return { acerto, dano, critico, dicaCritico };
  };
  // Máximo de um recurso (PM etc.): o valor digitado mais os efeitos "Máximo de recurso".
  const recurso = r => {
    const efs = de('maxResource').filter(e => e.recurso === r.id);
    const doMaestria = ehPM(r) ? maestria.bonusPM : 0;
    const max = num(r.max) + soma(efs) + doMaestria;
    return { max, dica: [`Base: ${num(r.max)}`, ...efs.map(e => `• ${e.fonte}: ${fmt(num(e.bonus))}`),
      ehPM(r) && maestria.pm && `• Maestria do PM: ${maestria.pm} × Iluminação ${maestria.nivel} (${maestria.iluminacao}) = ${fmt(doMaestria)}`,
      `Máximo: ${max}`].filter(Boolean).join('\n') };
  };

  return {
    nivel, atributo, pericia, pvMax, pvDica, ca, caTexto, rd, proficiencia, movimento, carga, peso, cd, ataqueMagico, ataque, recurso, maestria, modCon: modDe('con'),
    iniciativa: pericia('Iniciativa').total, passiva: pericia('Percepção').passiva, investigacaoPassiva: pericia('Investigação').passiva,
  };
}

// ---------- Tela ----------

let pendente = null;
let procurar = null;      // olha se a ficha mudou no banco (ao voltar para a página e de tempos em tempos)
let ouvindoSaida = false;
const VIGIA = 20000;      // de quanto em quanto tempo olhar, com a página à vista

export function painelFichaJogo(linha, ctx) {
  const { h, painel, textoMarcado, poderes = [], api, extraPoder = () => null } = ctx;
  const vinculos = ctx.vinculos || (() => ({ lista: [], categorias: [] }));
  const f = normalizar(structuredClone(linha.dados || {}));
  const raiz = painel('mecanica', null, null);
  raiz.classList.add('fj');
  const corpo = h('div', { class: 'fj-corpo' });
  const status = h('span', { class: 'fj-status', 'aria-live': 'polite' }, api ? '' : 'Só leitura: entre no site para editar.');
  const chegada = h('p', { class: 'fj-chegada', role: 'status', hidden: true });
  let parte = sessionStorage.getItem('fj-parte') || 'ficha';
  const abertos = new Set();   // cartões abertos (sobrevivem ao redesenho)
  const editando = new Set();  // habilidades em modo de edição
  let vivos = [];              // [elemento, função] dos números calculados
  let vivosSessao = [];        // os mesmos, do modo sessão (sessao.js)
  let c = calcular(f, poderes, vinculos());
  // Quando a lista de vínculos muda (tabela do Filho dos sonhos), as contas são refeitas.
  ctx.aoMudarVinculos?.(() => atualizar());

  // ---- salvar ----
  // A ficha nunca grava por cima do que não viu: cada gravação diz qual versão ela conhecia. Se o banco já tem outra
  // (o Claude gravou uma habilidade, ou a ficha está aberta no celular também), ela busca, junta as duas (juntar.js)
  // e grava o resultado.
  let espera = null;
  let fila = Promise.resolve();
  let base = structuredClone(f);              // a última ficha que a tela e o banco tinham em comum
  let versao = linha.atualizado_em ?? null;   // e a hora em que ela foi gravada
  let falta = false;                          // chegou algo enquanto alguém digitava: redesenhar ao sair do campo
  const digitando = () => {
    const el = document.activeElement;
    return !!el && raiz.contains(el) && el.matches('input:not([type="checkbox"]), textarea, select');
  };
  // Traz o que há de novo no banco para dentro da ficha aberta. Devolve false se não havia nada.
  async function trazer() {
    const nova = await api.carregar();
    if (!nova || nova.atualizado_em === versao) return false;
    const deles = normalizar(structuredClone(nova.dados || {}));
    const chegou = !igual(deles, base);
    if (chegou) {
      const nomes = oQueChegou(base, deles);
      assentar(f, juntar(base, f, deles));
      if (digitando()) { falta = true; atualizar(); } else desenhar();
      for (const fn of ouvintesBolsa) fn({ ...f.dinheiro });
      avisarChegada(nomes);
    }
    base = deles;
    versao = nova.atualizado_em;
    return chegou;
  }
  const avisarChegada = nomes => {
    const quais = nomes.length > 3 ? `${nomes.slice(0, 3).join(', ')} e mais ${nomes.length - 3}` : nomes.join(', ');
    chegada.textContent = `Chegou uma mudança e juntei com a sua ficha${quais ? `: ${quais}` : ''}.`;
    chegada.hidden = false;
  };
  async function gravar() {
    for (let vez = 0; vez < 5; vez++) {
      const enviado = structuredClone(f);
      const nova = await api.salvar(enviado, versao);
      if (nova) { base = enviado; versao = nova; return; }
      await trazer();   // o banco tinha outra versão: junta e tenta de novo
    }
    throw new Error('a ficha está mudando em outro lugar ao mesmo tempo; tente de novo');
  }
  // Devolve uma promessa que diz se gravou (true) ou não (false); o erro já aparece no status da ficha.
  const salvarAgora = () => {
    clearTimeout(espera); espera = null;
    fila = fila.then(async () => {
      try { await gravar(); if (!espera) status.textContent = 'Salvo'; status.classList.remove('erro'); return true; }
      catch (erro) { status.textContent = `Não salvou: ${erro.message}`; status.classList.add('erro'); return erro; }
    });
    return fila;
  };
  // Olha se algo mudou no banco. Com mudança minha ainda por gravar, quem junta é a própria gravação.
  procurar = () => {
    if (!api || !raiz.isConnected || document.hidden || espera) return;
    if (falta && !digitando()) desenhar();
    fila = fila.then(async () => {
      try { if (!espera && (await api.versao()) !== versao) await trazer(); } catch { /* sem internet: tenta na próxima */ }
      return true;
    });
  };
  raiz.addEventListener('focusout', () => setTimeout(() => { if (falta && !digitando()) desenhar(); }, 0));
  const ouvintesBolsa = new Set();
  const mudou = (redesenhar = false) => {
    if (redesenhar) desenhar(); else atualizar();
    for (const fn of ouvintesBolsa) fn({ ...f.dinheiro });
    if (!api) return;
    status.textContent = 'Salvando…'; status.classList.remove('erro');
    clearTimeout(espera);
    espera = setTimeout(salvarAgora, 700);
  };
  // Ao fechar ou esconder a página, grava na hora o que ainda estava esperando.
  pendente = () => { if (espera) salvarAgora(); };
  if (!ouvindoSaida) {
    addEventListener('pagehide', () => pendente?.());
    document.addEventListener('visibilitychange', () => { if (document.hidden) pendente?.(); else procurar?.(); });
    addEventListener('focus', () => procurar?.());
    setInterval(() => procurar?.(), VIGIA);
    ouvindoSaida = true;
  }

  // ---- a bolsa, para a aba Finanças ----
  // O livro-caixa (financas.js) mexe nas moedas por aqui, e não direto no banco: assim a ficha aberta
  // nunca grava por cima um valor velho. mexer('po', -3) tira 3 PO e grava na hora; mexer({ po: -3, pp: -7 })
  // mexe em várias moedas e grava uma vez só.
  ctx.ligarBolsa?.({
    ler: () => ({ ...f.dinheiro }),
    async mexer(moeda, quanto) {
      const mudancas = typeof moeda === 'object' ? moeda : { [moeda]: quanto };
      for (const [k, v] of Object.entries(mudancas)) f.dinheiro[k] = Math.round((num(f.dinheiro[k]) + v) * 100) / 100;
      desenhar();
      for (const fn of ouvintesBolsa) fn({ ...f.dinheiro });
      if (!api) return new Error('a ficha está só para leitura');
      status.textContent = 'Salvando…'; status.classList.remove('erro');
      return salvarAgora();
    },
    aoMudar: fn => ouvintesBolsa.add(fn),
    // Para o teste do mês dos negócios: { total, treinada } de uma perícia da lista (ou null).
    pericia: nome => {
      if (!ATRIBUTO_DA_PERICIA[nome]) return null;
      const p = c.pericia(nome);
      return { total: p.total, treinada: p.treinada };
    },
  });

  // ---- peças de formulário ----
  const so = !api;
  const vivo = (fn, tag = 'span', attrs = {}) => {
    const el = h(tag, attrs);
    vivos.push([el, fn]);
    return el;
  };
  function atualizar() {
    c = calcular(f, poderes, vinculos());
    for (const [el, fn] of [...vivos, ...vivosSessao]) {
      const r = fn();
      if (r && typeof r === 'object') {
        if (r.texto !== undefined) el.textContent = r.texto;
        if (r.dica != null) el.title = r.dica;
        // Campo que aparece em dois lugares (ex.: PM no topo e em Combate): os dois mostram o mesmo valor.
        if (r.valor !== undefined && document.activeElement !== el && el.value !== String(r.valor)) el.value = r.valor;
      }
      else el.textContent = r;
    }
    const barra = corpo.querySelector('.fj-barra-cheia');
    if (barra) {
      barra.style.width = `${Math.min(100, c.carga ? (c.peso / c.carga) * 100 : 0)}%`;
      barra.classList.toggle('pesado', c.peso > c.carga);
    }
  }
  const campo = (obj, chave, { tipo = 'text', rotulo, classe, lista, aoMudar } = {}) => {
    const el = h('input', { type: tipo, class: classe || (tipo === 'number' ? 'fj-num' : 'fj-txt'), 'aria-label': rotulo, title: rotulo,
      inputmode: tipo === 'number' ? 'decimal' : null, step: tipo === 'number' ? 'any' : null, list: lista, disabled: so });
    el.value = obj[chave] ?? '';
    el.addEventListener('input', () => {
      obj[chave] = tipo === 'number' ? (el.value === '' ? 0 : Number(el.value)) : el.value;
      aoMudar ? aoMudar() : mudou();
    });
    return el;
  };
  const texto = (obj, chave, rotulo, linhas = 3) => {
    const el = h('textarea', { class: 'fj-area', 'aria-label': rotulo, rows: linhas, disabled: so });
    el.value = obj[chave] ?? '';
    const ajustar = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
    el.addEventListener('input', () => { obj[chave] = el.value; ajustar(); mudou(); });
    requestAnimationFrame(ajustar);
    return el;
  };
  const escolha = (obj, chave, opcoes, rotulo, aoMudar) => {
    const el = h('select', { class: 'fj-sel', 'aria-label': rotulo, title: rotulo, disabled: so },
      opcoes.map(([v, t]) => h('option', { value: v }, t)));
    // Valor que não está na lista (ex.: efeito novo) fica com a primeira opção.
    if (!opcoes.some(([v]) => v === (obj[chave] ?? ''))) obj[chave] = opcoes[0]?.[0];
    el.value = obj[chave] ?? '';
    el.addEventListener('change', () => { obj[chave] = el.value; aoMudar ? aoMudar() : mudou(true); });
    return el;
  };
  const botao = (rotulo, acao, classe = 'discreto', dica) =>
    !so && h('button', { type: 'button', class: classe, title: dica, 'aria-label': dica, onclick: acao }, rotulo);
  const rotulado = (rotulo, ...el) => h('label', { class: 'fj-rotulo' }, h('span', null, rotulo), el);
  // (depois da pergunta, o item pode já ter saído da lista: aí não apaga nada)
  const remover = (lista, item, nome) => async () => {
    if (!(await perguntar({ titulo: `Apagar ${String(nome).trim()}?`, sim: 'Apagar', perigo: true }))) return;
    const i = lista.indexOf(item);
    if (i < 0) return;
    lista.splice(i, 1);
    mudou(true);
  };
  const mover = (lista, item, passo) => () => {
    const i = lista.indexOf(item), j = i + passo;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    mudou(true);
  };
  const cartao = (id, resumo, ...conteudo) => {
    const el = h('details', { class: 'cartao fj-cartao', open: abertos.has(id) }, h('summary', null, resumo), conteudo);
    el.addEventListener('toggle', () => (el.open ? abertos.add(id) : abertos.delete(id)));
    return el;
  };
  // Botão − / + com o campo no meio (PV, recursos).
  const contador = (obj, chave, rotulo, maximo, minimo) => {
    const el = campo(obj, chave, { tipo: 'number', rotulo, classe: 'fj-num fj-num-grande' });
    vivos.push([el, () => ({ valor: num(obj[chave]) })]);
    const passo = n => () => {
      let v = num(obj[chave]) + n;
      const teto = maximo?.();
      if (teto != null && n > 0) v = Math.min(v, teto);
      if (minimo != null && n < 0) v = Math.max(v, Math.min(minimo, num(obj[chave])));
      obj[chave] = v; el.value = v; mudou();
    };
    return h('div', { class: 'fj-contador' }, botao('−', passo(-1), 'fj-passo', `Tirar 1 de ${rotulo}`), el,
      botao('+', passo(1), 'fj-passo', `Somar 1 em ${rotulo}`));
  };

  // ---- editor de efeitos (o mesmo da La Magie: tipo, alvo, bônus, texto e marcador) ----
  function editorEfeitos(lista) {
    const opMarcador = [['', 'Sempre ativo'], ...f.marcadores.map(m => [m.id, `Só com: ${m.nome}`])];
    const marca = (e, chave, rotulo) => {
      const caixa = h('input', { type: 'checkbox', checked: !!e[chave], disabled: so });
      caixa.addEventListener('change', () => { e[chave] = caixa.checked; mudou(); });
      return h('label', { class: 'fj-check' }, caixa, rotulo);
    };
    const linhaEfeito = e => h('div', { class: 'fj-efeito' },
      escolha(e, 'tipo', TIPOS_EFEITO, 'Tipo do efeito'),
      e.tipo === 'attribute' && escolha(e, 'atributo', ATRIBUTOS.map(([k, s]) => [k, s]), 'Atributo', () => mudou()),
      (e.tipo === 'skill' || e.tipo === 'passive') && escolha(e, 'pericia', [...PERICIAS.map(([n]) => [n, n]), ...(e.tipo === 'skill' ? [[TODAS, 'Todas as perícias']] : [])], 'Perícia', () => mudou()),
      e.tipo === 'maxResource' && escolha(e, 'recurso', f.recursos.map(r => [r.id, r.nome || 'Recurso']), 'Recurso', () => mudou()),
      rotulado(e.tipo === 'attack' ? 'Acerto' : e.tipo === 'spell' ? 'CD' : e.tipo === 'threat' ? 'Aumento' : 'Bônus', campo(e, 'bonus', { tipo: 'number', rotulo: 'Bônus' })),
      e.tipo === 'dr' && marca(e, 'meioNivel', '+ metade do nível (para cima)'),
      e.tipo === 'dr' && marca(e, 'dobraNaMetade', 'Dobra com metade dos PV ou menos'),
      e.tipo === 'attack' && rotulado('Dano', campo(e, 'dano', { rotulo: 'Dano extra (ex.: 1d6)', classe: 'fj-txt fj-curto' })),
      e.tipo === 'spell' && rotulado('Ataque', campo(e, 'acerto', { tipo: 'number', rotulo: 'Bônus no ataque mágico' })),
      campo(e, 'texto', { rotulo: 'Observação (aparece no detalhe da perícia)', classe: 'fj-txt fj-efeito-texto' }),
      escolha(e, 'marcador', opMarcador, 'Quando vale', () => mudou()),
      botao('✕', remover(lista, e, 'este efeito'), 'discreto perigo', 'Apagar efeito'));
    return h('div', { class: 'fj-efeitos' },
      lista.length > 0 && h('p', { class: 'fj-mini' }, 'Efeitos na ficha'),
      lista.map(linhaEfeito),
      botao('+ efeito', () => { lista.push({ tipo: 'skill', pericia: 'Acrobacia', bonus: 0 }); mudou(true); }, 'discreto', 'Adicionar efeito'));
  }
  // ---- botões do modo sessão: o que a habilidade gasta quando é usada ----
  function editorUsos(it) {
    const recursos = [['', 'Sem custo'], ...f.recursos.map(r => [r.id, r.nome || 'Recurso'])];
    const linhaUso = u => h('div', { class: 'fj-efeito' },
      rotulado('Botão', campo(u, 'nome', { rotulo: 'Nome do botão', classe: 'fj-txt fj-curto' })),
      rotulado('Gasta', campo(u, 'custo', { tipo: 'number', rotulo: 'Quanto gasta' })),
      escolha(u, 'recurso', recursos, 'De qual recurso'),
      escolha(u, 'vez', [['', 'Quantas vezes quiser'], ['rodada', 'Uma vez por rodada'], ['turno', 'Uma vez por turno']], 'Quantas vezes', () => mudou()),
      rotulado('Ou paga com', escolha(u, 'reserva', [['', 'Nada mais'], ...recursos.slice(1)], 'Outro recurso que também paga')),
      (() => {
        const caixa = h('input', { type: 'checkbox', checked: !!u.inescrito, disabled: so });
        caixa.addEventListener('change', () => { u.inescrito = caixa.checked; mudou(); });
        return h('label', { class: 'fj-check' }, caixa, '1 a menos por poder do Inescrito');
      })(),
      campo(u, 'nota', { rotulo: 'O que faz, em uma linha', classe: 'fj-txt fj-efeito-texto' }),
      botao('✕', remover(it.usos, u, 'este botão'), 'discreto perigo', 'Apagar botão'));
    return h('div', { class: 'fj-efeitos fj-usos' },
      (it.usos || []).length > 0 && h('p', { class: 'fj-mini' }, 'Botões no modo sessão'),
      (it.usos || []).map(linhaUso),
      botao('+ botão no modo sessão', () => { (it.usos ||= []).push({ id: novoId(), nome: it.nome || 'Usar', custo: 1, recurso: f.recursos.find(ehPM)?.id || '', vez: '', nota: '' }); mudou(true); }, 'discreto'));
  }
  const descreverUso = u => {
    const custo = custoDoUso(u, poderesDoInescrito(f)), r = f.recursos.find(x => x.id === u.recurso);
    return [u.nome, custo && r ? `${custo} de ${r.nome}` : 'sem custo', u.vez && `uma vez por ${u.vez}`].filter(Boolean).join(' · ');
  };
  const valorRd = e => [e.meioNivel && '½ nível', num(e.bonus) && String(num(e.bonus))].filter(Boolean).join(' + ') || '0';
  const resumoEfeitos = lista => {
    const nomes = { attribute: e => SIGLA[e.atributo], skill: e => (e.pericia === TODAS ? 'todas as perícias' : e.pericia), passive: e => `${e.pericia} passiva`, ac: () => 'CA', dr: () => 'RD', maxHp: () => 'PV máx.', hpPerLevel: () => 'PV/nível',
      attack: () => 'ataques', spell: () => 'CD', movement: () => 'movimento', carryCapacity: () => 'carga', threat: () => 'ameaça',
      maxResource: e => `${f.recursos.find(r => r.id === e.recurso)?.nome || 'recurso'} máx.` };
    const partes = lista.filter(e => num(e.bonus) || e.dano || (e.tipo === 'dr' && e.meioNivel)).map(e => `${(nomes[e.tipo] || (() => e.tipo))(e)} ${e.tipo === 'dr' ? valorRd(e) : fmt(num(e.bonus))}${e.dano ? ` +${e.dano}` : ''}${e.marcador ? '*' : ''}`);
    return partes.length ? h('span', { class: 'fj-etiqueta', title: '* só vale com o marcador ligado' }, partes.join(' · ')) : null;
  };

  // ---------- partes da ficha ----------

  function cabecalho() {
    const linha1 = h('div', { class: 'fj-cabeca' },
      h('div', { class: 'fj-nome' }, campo(f, 'nome', { rotulo: 'Nome do personagem', classe: 'fj-txt fj-titulo' }), barraDescanso()),
      h('div', { class: 'fj-dados' },
        rotulado('Classe', campo(f, 'classe', { rotulo: 'Classe' })),
        rotulado('Raça', campo(f, 'raca', { rotulo: 'Raça' })),
        rotulado('Antecedente', campo(f, 'antecedente', { rotulo: 'Antecedente' })),
        rotulado('Origem', campo(f, 'origem', { rotulo: 'Origem' })),
        rotulado('Nível', campo(f, 'nivel', { tipo: 'number', rotulo: 'Nível', aoMudar: () => { f.nivel = Math.max(1, num(f.nivel)); mudou(); } })),
        rotulado('XP', campo(f, 'xp', { tipo: 'number', rotulo: 'Experiência' })),
        rotulado('Inspiração', campo(f, 'inspiracao', { tipo: 'number', rotulo: 'Inspiração' }))));
    const tile = (rotulo, fn, extra) => h('div', { class: 'mec-numero' }, h('span', null, rotulo), vivo(fn, 'strong'), extra);
    const pm = f.recursos.find(ehPM);
    const numeros = h('div', { class: 'mec-numeros fj-numeros' },
      h('div', { class: 'mec-numero fj-pv' }, h('span', null, 'PV'),
        h('div', { class: 'fj-pv-linha' }, contador(f.pv, 'atual', 'PV atual', () => c.pvMax),
          h('span', { class: 'fj-de' }, '/'), vivo(() => ({ texto: c.pvMax, dica: c.pvDica }), 'strong', { class: 'fj-dica' })),
        h('div', { class: 'fj-pv-temp' }, rotulado('Temporário', campo(f.pv, 'temp', { tipo: 'number', rotulo: 'PV temporário' })))),
      // PM ao lado do PV; os outros recursos (Sortudo, Profeta do Caos...) vêm no fim, todos com − e +.
      pm && quadroRecurso(pm, 'PM'),
      tile('CA', () => ({ texto: c.ca, dica: c.caTexto })),
      c.rd.tem && tile('RD', () => ({ texto: c.rd.total, dica: c.rd.dica }), vivo(() => (c.rd.dobrada ? 'dobrada' : ''), 'small', { class: 'fj-mini' })),
      tile('Iniciativa', () => ({ texto: fmt(c.iniciativa), dica: c.pericia('Iniciativa').dica })),
      tile('Percepção passiva', () => ({ texto: c.passiva, dica: c.pericia('Percepção').dicaPassiva })),
      tile('Investigação passiva', () => ({ texto: c.investigacaoPassiva, dica: c.pericia('Investigação').dicaPassiva })),
      tile('Movimento', () => `${c.movimento} m`),
      tile('Proficiência', () => fmt(c.proficiencia)),
      f.recursos.filter(r => r !== pm).map(r => quadroRecurso(r, r.nome || 'Recurso')));
    return [linha1, numeros];
  }
  function quadroRecurso(r, nome) {
    // Pontos de Ação: um número só, sem máximo.
    if (ehPA(r)) return h('div', { class: 'mec-numero fj-pv fj-pm' }, h('span', null, nome),
      h('div', { class: 'fj-pv-linha' }, contador(r, 'atual', nome, null, 0)));
    return h('div', { class: 'mec-numero fj-pv fj-pm' }, h('span', null, nome),
      h('div', { class: 'fj-pv-linha' }, contador(r, 'atual', `${nome} atual`, () => c.recurso(r).max),
        h('span', { class: 'fj-de' }, '/'), vivo(() => ({ texto: c.recurso(r).max, dica: c.recurso(r).dica }), 'strong', { class: 'fj-dica' })));
  }

  // ---- descanso ----
  let ultimoDescanso = null; // para o botão "Desfazer"
  function descansar([emoji, nome, fator]) {
    const ganho = Math.floor(c.nivel * fator);
    const pm = f.recursos.find(ehPM);
    const antes = { pv: num(f.pv.atual), recursos: Object.fromEntries(f.recursos.map(r => [r.id, num(r.atual)])) };
    // Recupera até o máximo; quem já está acima do máximo não perde nada.
    const subir = (atual, max) => Math.max(atual, Math.min(max, atual + ganho));
    f.pv.atual = subir(antes.pv, c.pvMax);
    const partes = [`+${f.pv.atual - antes.pv} PV (${antes.pv} → ${f.pv.atual})`];
    if (pm) {
      pm.atual = subir(num(pm.atual), c.recurso(pm).max);
      partes.push(`+${pm.atual - antes.recursos[pm.id]} PM (${antes.recursos[pm.id]} → ${pm.atual})`);
    }
    // Recursos marcados "Enche no descanso" (ex.: Sortudo, Profeta do Caos) voltam ao máximo.
    for (const r of f.recursos) {
      if (r === pm || !r.encheNoDescanso) continue;
      const max = c.recurso(r).max;
      if (num(r.atual) >= max) continue;
      partes.push(`${r.nome || 'recurso'} ${num(r.atual)} → ${max}`);
      r.atual = max;
    }
    ultimoDescanso = { texto: `${emoji} Descanso ${nome.toLowerCase()}: ${partes.join(', ')}.`, antes };
    mudou(true);
  }
  function desfazerDescanso() {
    if (!ultimoDescanso) return;
    f.pv.atual = ultimoDescanso.antes.pv;
    for (const r of f.recursos) if (r.id in ultimoDescanso.antes.recursos) r.atual = ultimoDescanso.antes.recursos[r.id];
    ultimoDescanso = null;
    mudou(true);
  }
  function barraDescanso() {
    if (so) return null;
    // Só os botões; o quanto cada um recupera aparece ao parar o mouse em cima.
    return h('div', { class: 'fj-descanso' },
      h('div', { class: 'fj-descanso-botoes', role: 'group', 'aria-label': 'Descanso de 8 horas' }, DESCANSOS.map(d => {
        const [emoji, nome, fator, exemplos] = d;
        const botaoDescanso = h('button', { type: 'button', class: 'fj-descanso-botao', onclick: () => descansar(d) }, `${emoji} ${nome}`);
        vivos.push([botaoDescanso, () => ({ dica: [`Descanso ${nome.toLowerCase()} (8 h)`,
          `Recupera ${fator === 0.5 ? 'metade do' : fator === 1 ? 'o' : `${fator === 2 ? 'o dobro do' : 'o triplo do'}`} nível em PV e PM: +${Math.floor(c.nivel * fator)} agora (nível ${c.nivel}).`,
          `Ex.: ${exemplos}.`,
          ...(() => { const cheios = f.recursos.filter(r => !ehPM(r) && r.encheNoDescanso).map(r => r.nome || 'recurso');
            return cheios.length ? [`Também enche: ${cheios.join(', ')}.`] : []; })()].join('\n') })]);
        return botaoDescanso;
      })),
      ultimoDescanso && h('p', { class: 'fj-descanso-feito', role: 'status' }, ultimoDescanso.texto, ' ',
        h('button', { type: 'button', class: 'discreto', onclick: desfazerDescanso }, 'Desfazer')));
  }

  function parteFicha() {
    const atributos = h('div', { class: 'mec-atributos' }, ATRIBUTOS.map(([k, s, nome]) => h('div', { class: 'mec-atributo fj-atributo' },
      h('span', { class: 'mec-sigla' }, s),
      vivo(() => {
        const a = c.atributo[k];
        return { texto: a.total, dica: [nome, '', `Base: ${a.base}`, ...a.efs.map(e => `• ${e.fonte}: ${fmt(num(e.bonus))}`), '', `Valor final: ${a.total}`, `Modificador: ${fmt(a.mod)}`].join('\n') };
      }, 'strong', { class: 'fj-dica' }),
      vivo(() => fmt(c.atributo[k].mod), 'span', { class: 'mec-mod' }),
      rotulado('base', campo(f.atributos, k, { tipo: 'number', rotulo: `${nome} (base)` })))));

    // Cada clique avança: nada → treinada → especializada (outra cor) → nada.
    const estado = nome => (f.especializadas.includes(nome) ? 'especializada' : f.treinadas.includes(nome) ? 'treinada' : 'nada');
    const ROTULO = { nada: 'não treinada', treinada: 'treinada (clique de novo para especializar)', especializada: 'com especialização' };
    const pericias = h('ul', { class: 'mec-pericias fj-pericias' }, PERICIAS.map(([nome, k]) => {
      const caixa = h('input', { type: 'checkbox', disabled: so });
      const li = h('li', null,
        h('label', { class: 'fj-pericia' }, caixa, h('span', { class: 'mec-nome' }, nome)),
        h('span', { class: 'mec-attr' }, SIGLA[k]),
        vivo(() => ({ texto: fmt(c.pericia(nome).total), dica: c.pericia(nome).dica }), 'span', { class: 'mec-bonus fj-dica' }));
      const pintar = () => {
        const e = estado(nome);
        caixa.checked = e !== 'nada';
        caixa.setAttribute('aria-label', `${nome}: ${ROTULO[e]}`);
        li.title = ROTULO[e];
        li.classList.toggle('treinada', e !== 'nada');
        li.classList.toggle('especializada', e === 'especializada');
      };
      caixa.addEventListener('change', () => {
        const e = estado(nome);
        const sem = lista => lista.filter(n => n !== nome);
        if (e === 'nada') f.treinadas = [...new Set([...f.treinadas, nome])];
        else if (e === 'treinada') f.especializadas = [...new Set([...f.especializadas, nome])];
        else { f.treinadas = sem(f.treinadas); f.especializadas = sem(f.especializadas); }
        pintar();
        mudou();
      });
      pintar();
      return li;
    }));

    const companhia = companhias(f).map(({ m, bonus }) => {
      const caixa = h('input', { type: 'checkbox', checked: !!m.ativo, disabled: so });
      const el = h('label', { class: `fj-companhia${m.ativo ? ' ligada' : ''}` }, caixa, h('strong', null, m.nome), h('span', null, textoCompanhia(bonus)));
      caixa.addEventListener('change', () => { m.ativo = caixa.checked; el.classList.toggle('ligada', m.ativo); mudou(); });
      return el;
    });

    const outros = h('div', { class: 'grade-blocos' },
      h('div', { class: 'bloco' }, h('h3', null, 'Proficiências e línguas'),
        rotulado('Proficiências', texto(f, 'proficiencias', 'Proficiências', 2)),
        rotulado('Línguas', texto(f, 'linguas', 'Línguas', 2))),
      h('div', { class: 'bloco' }, h('h3', null, 'Conjuração'),
        h('div', { class: 'fj-linha' },
          rotulado('Atributo', escolha(f.conjuracao, 'atributo', ATRIBUTOS.map(([k, s]) => [k, s]), 'Atributo de conjuração', () => mudou())),
          rotulado('Fórmula da CD', escolha(f.conjuracao, 'formula', [['legacy', 'Clássica: 8 + proficiência + atributo'], ['t20', 'T20: 10 + ½ nível + atributo']], 'Fórmula da CD', () => mudou()))),
        h('p', { class: 'fj-resultado' }, 'CD ', vivo(() => c.cd, 'strong'), ' · ataque mágico ', vivo(() => fmt(c.ataqueMagico), 'strong'))));

    return [
      h('h3', { class: 'grupo' }, 'Atributos'),
      h('p', { class: 'papel' }, 'Mude o valor base; o total já soma os bônus das habilidades. Pare o mouse sobre um número para ver a conta.'),
      atributos,
      h('h3', { class: 'grupo' }, 'Perícias'),
      h('p', { class: 'papel' }, 'Um clique na caixinha treina a perícia (dourado); o segundo dá especialização (lilás), que dobra a proficiência dela; o terceiro desmarca.'),
      companhia,
      pericias,
      h('h3', { class: 'grupo' }, 'Outros dados'),
      outros,
    ];
  }

  function parteCombate() {
    // PV e defesa
    const modo = f.ca.modos.find(m => m.id === f.ca.modo) || f.ca.modos[0];
    // PV atual e temporário ficam no quadro do topo; aqui, a conta do máximo.
    const pv = h('div', { class: 'bloco' }, h('h3', null, 'Pontos de vida'),
      h('div', { class: 'fj-linha' },
        rotulado('No nível 1', campo(f.pv, 'nivel1', { tipo: 'number', rotulo: 'PV no nível 1' })),
        rotulado('Por nível', campo(f.pv, 'porNivel', { tipo: 'number', rotulo: 'PV por nível' }))),
      h('p', { class: 'fj-resultado' }, 'Máximo: ', vivo(() => c.pvMax, 'strong')),
      vivo(() => c.pvDica, 'p', { class: 'fj-conta' }),
      botao('Encher PV', () => { f.pv.atual = c.pvMax; mudou(true); }, 'discreto'));

    const ca = h('div', { class: 'bloco' }, h('h3', null, 'Classe de armadura'),
      h('div', { class: 'fj-linha' },
        rotulado('Fórmula', escolha(f.ca, 'modo', f.ca.modos.map(m => [m.id, m.nome || 'Fórmula']), 'Fórmula da CA')),
        modo?.manual && rotulado('CA manual', campo(f.ca, 'manual', { tipo: 'number', rotulo: 'CA manual' }))),
      modo && !modo.manual && h('div', { class: 'fj-linha' },
        rotulado('Nome', campo(modo, 'nome', { rotulo: 'Nome da fórmula' })),
        rotulado('Base', campo(modo, 'base', { tipo: 'number', rotulo: 'Base da CA' })),
        rotulado('Bônus fixo', campo(modo, 'bonusFixo', { tipo: 'number', rotulo: 'Bônus fixo' }))),
      modo && !modo.manual && h('div', { class: 'fj-atributos-ca' }, h('span', { class: 'fj-mini' }, 'Soma o modificador de:'),
        ATRIBUTOS.map(([k, s]) => {
          const caixa = h('input', { type: 'checkbox', checked: (modo.atributos || []).includes(k), disabled: so });
          caixa.addEventListener('change', () => {
            modo.atributos = caixa.checked ? [...new Set([...(modo.atributos || []), k])] : (modo.atributos || []).filter(x => x !== k);
            mudou();
          });
          return h('label', { class: 'fj-check' }, caixa, s);
        })),
      h('p', { class: 'fj-resultado' }, 'CA ', vivo(() => c.ca, 'strong')),
      vivo(() => c.caTexto, 'p', { class: 'fj-conta' }),
      c.rd.tem && h('p', { class: 'fj-resultado' }, 'RD ', vivo(() => c.rd.total, 'strong')),
      c.rd.tem && vivo(() => c.rd.dica, 'p', { class: 'fj-conta' }),
      h('div', { class: 'fj-linha' },
        botao('+ fórmula de CA', () => { const m = { id: novoId(), nome: 'Nova fórmula de CA', base: 10, atributos: ['dex'], limites: {}, bonusFixo: 0 }; f.ca.modos.push(m); f.ca.modo = m.id; mudou(true); }),
        modo && !modo.manual && f.ca.modos.filter(m => !m.manual).length > 1 &&
          botao('Apagar esta fórmula', async () => {
            if (!(await perguntar({ titulo: 'Apagar esta fórmula de CA?', texto: modo.nome ? `"${modo.nome}"` : '', sim: 'Apagar', perigo: true }))) return;
            const i = f.ca.modos.indexOf(modo);
            if (i < 0) return;
            f.ca.modos.splice(i, 1); f.ca.modo = f.ca.modos[0].id; mudou(true);
          }, 'discreto perigo')));

    const recursos = h('div', { class: 'bloco' }, h('h3', null, 'Recursos'),
      h('div', { class: 'fj-recursos' }, f.recursos.map(r => h('div', { class: 'fj-recurso' },
        campo(r, 'nome', { rotulo: 'Nome do recurso', classe: 'fj-txt', aoMudar: () => mudou() }),
        ehPA(r) ? contador(r, 'atual', r.nome, null, 0) : contador(r, 'atual', r.nome || 'recurso', () => c.recurso(r).max),
        ehPA(r) ? h('small', { class: 'fj-mini' }, 'acumulam, sem máximo') : [h('span', { class: 'fj-de' }, '/'),
        vivo(() => ({ texto: c.recurso(r).max, dica: c.recurso(r).dica }), 'strong', { class: 'fj-dica fj-max' }),
        rotulado('base', campo(r, 'max', { tipo: 'number', rotulo: `Máximo base de ${r.nome || 'recurso'}` })),
        botao('Encher', () => { r.atual = c.recurso(r).max; mudou(true); }, 'discreto', `Encher ${r.nome}`)],
        // O PM segue a regra do descanso (nível × qualidade); os outros podem encher de vez.
        !ehPM(r) && !ehPA(r) && (() => {
          const caixa = h('input', { type: 'checkbox', checked: !!r.encheNoDescanso, disabled: so });
          caixa.addEventListener('change', () => { r.encheNoDescanso = caixa.checked; mudou(true); });
          return h('label', { class: 'fj-check', title: 'Ao usar um dos botões de descanso, este recurso volta ao máximo.' }, caixa, 'Enche no descanso');
        })(),
        botao('✕', remover(f.recursos, r, `o recurso ${r.nome || ''}`), 'discreto perigo', 'Apagar recurso')))),
      botao('+ recurso', () => { f.recursos.push({ id: novoId(), nome: 'Novo recurso', atual: 0, max: 1 }); mudou(true); }));

    const marcadores = h('div', { class: 'bloco' }, h('h3', null, 'Marcadores de combate'),
      h('p', { class: 'papel' }, 'Ligue um marcador quando a situação acontecer: os bônus que dependem dele passam a contar.'),
      h('ul', { class: 'fj-marcadores' }, f.marcadores.filter(m => !m.nasPericias).map(m => {
        const caixa = h('input', { type: 'checkbox', checked: !!m.ativo, disabled: so, 'aria-label': `Ligar ${m.nome}` });
        caixa.addEventListener('change', () => { m.ativo = caixa.checked; mudou(); });
        return h('li', null, caixa, campo(m, 'nome', { rotulo: 'Nome do marcador', aoMudar: () => mudou() }),
          botao('✕', remover(f.marcadores, m, `o marcador ${m.nome}`), 'discreto perigo', 'Apagar marcador'));
      })),
      h('div', { class: 'fj-linha' },
        botao('+ marcador', () => { f.marcadores.push({ id: novoId(), nome: 'Novo marcador', ativo: false }); mudou(true); }),
        botao('Desligar todos', () => { f.marcadores.forEach(m => { if (!m.nasPericias) m.ativo = false; }); mudou(true); })));

    const opPericia = [['', 'Sem perícia'], ...PERICIAS.map(([n]) => [n, n])];
    const opAtributo = [...ATRIBUTOS.map(([k, s]) => [k, s]), ['none', 'Sem atributo']];
    // ---- armas, equipamento, bandoleira, munições e itens para imbuir ----
    const itemDe = id => id && f.inventario.find(i => i.id === id);
    const doTipo = tipo => f.inventario.filter(i => (i.tipo || '') === tipo);
    const qtd = i => num(i.quantidade);
    const imbuir = (a, it) => {
      if (!a || !it || qtd(it) <= 0) return;
      it.quantidade = qtd(it) - 1;
      a.imbuido = { itemId: it.id, nome: it.nome || 'Item', dano: String(it.dano || '').trim(), texto: String(it.descricao || '').trim() };
      mudou(true);
    };
    const linhaItem = (i, ...acoes) => h('li', null,
      h('div', { class: 'fj-item-nome' }, h('strong', null, i.nome || 'Item'),
        vivo(() => (qtd(i) === 1 ? '' : ` ×${qtd(i)}`), 'span', { class: `fj-mini-texto${qtd(i) <= 0 ? ' fj-acabou' : ''}` }),
        i.descricao && h('small', null, i.descricao)),
      h('div', { class: 'fj-linha' }, acoes));
    const vazio = t => h('p', { class: 'papel' }, t);

    const cartaoArma = a => {
      const mun = itemDe(a.municaoId);
      const paraImbuir = doTipo('imbuir').filter(i => qtd(i) > 0);
      const escolhido = { id: paraImbuir[0]?.id || '' };
      return cartao(`a-${a.id}`,
        [h('strong', null, a.nome || 'Ataque'),
          vivo(() => { const r = c.ataque(a); return `${fmt(r.acerto)} · ${r.dano}`; }, 'span', { class: 'mec-acao' }),
          a.uso && h('span', { class: 'fj-mini-texto' }, a.uso),
          mun && vivo(() => `${qtd(mun)} × ${mun.nome || 'munição'}`, 'span', { class: 'fj-arma-municao' }),
          a.imbuido && h('span', { class: 'fj-imbuida' }, `imbuída: ${a.imbuido.nome}`)],
        h('div', { class: 'fj-linha' },
          botao(a.empunhada ? 'Guardar' : 'Pôr em mãos', () => { a.empunhada = !a.empunhada; mudou(true); }, 'discreto fj-trocar'),
          rotulado('Forma de uso', campo(a, 'uso', { rotulo: 'Forma de uso: uma ou duas mãos, corpo a corpo, disparo, arremesso…', aoMudar: () => mudou() })),
          rotulado('Alcance', campo(a, 'alcance', { rotulo: 'Alcance', classe: 'fj-txt fj-curto' }))),
        h('div', { class: 'fj-linha' },
          rotulado('Munição', escolha(a, 'municaoId', [['', 'Não usa munição'], ...doTipo('municao').map(i => [i.id, i.nome || 'Munição'])], 'Munição da arma')),
          // (div e não label: clicar no texto não pode apertar o botão −)
          mun && h('div', { class: 'fj-rotulo' }, h('span', null, 'Quantas restam'), contador(mun, 'quantidade', mun.nome || 'munição'))),
        a.imbuido
          ? h('p', { class: 'fj-resultado' }, 'Imbuída com ', h('strong', null, a.imbuido.nome),
            a.imbuido.dano ? ` · dano +${a.imbuido.dano}` : '', a.imbuido.texto ? ` — ${a.imbuido.texto}` : '', ' ',
            botao('Tirar', () => { delete a.imbuido; mudou(true); }, 'discreto', 'Tirar o que está imbuído na arma'))
          : paraImbuir.length > 0 && h('div', { class: 'fj-linha' },
            rotulado('Imbuir com', escolha(escolhido, 'id', paraImbuir.map(i => [i.id, `${i.nome || 'Item'} (${qtd(i)})`]), 'Item para imbuir a arma', () => {})),
            botao('Imbuir (gasta 1)', () => imbuir(a, itemDe(escolhido.id)), 'discreto')),
        h('div', { class: 'fj-linha' },
        rotulado('Nome', campo(a, 'nome', { rotulo: 'Nome do ataque', aoMudar: () => mudou() })),
        rotulado('Dado', campo(a, 'dado', { rotulo: 'Dado de dano', classe: 'fj-txt fj-curto' })),
        rotulado('Tipo', campo(a, 'tipo', { rotulo: 'Tipo de dano', classe: 'fj-txt fj-curto' }))),
      h('div', { class: 'fj-linha' },
        rotulado('Atributo', escolha(a, 'atributo', opAtributo, 'Atributo do acerto', () => mudou())),
        rotulado('Atributo no dano', escolha(a, 'atributoDano', [['', 'Mesmo do acerto'], ...opAtributo], 'Atributo no dano', () => mudou())),
        rotulado('Perícia', escolha(a, 'pericia', opPericia, 'Perícia do ataque', () => mudou())),
        rotulado('Margem da arma', campo(a, 'margem', { tipo: 'number', rotulo: 'Margem de ameaça da arma' })),
        rotulado('Crítico ×', campo(a, 'multiplicador', { tipo: 'number', rotulo: 'Multiplicador de crítico' }))),
      h('p', { class: 'fj-resultado' }, 'Acerto ', vivo(() => fmt(c.ataque(a).acerto), 'strong'), ' · dano ', vivo(() => c.ataque(a).dano, 'strong'),
        ' · crítico ', vivo(() => ({ texto: c.ataque(a).critico, dica: c.ataque(a).dicaCritico }), 'strong', { class: 'fj-dica' })),
      rotulado('Anotações', texto(a, 'texto', 'Anotações do ataque', 2)),
      h('div', { class: 'fj-linha' }, botao('↑', mover(f.ataques, a, -1), 'discreto', 'Subir'), botao('↓', mover(f.ataques, a, 1), 'discreto', 'Descer'),
        botao('Apagar ataque', remover(f.ataques, a, `o ataque ${a.nome}`), 'discreto perigo')));
    };

    const emMaos = f.ataques.filter(a => a.empunhada), guardadas = f.ataques.filter(a => !a.empunhada);
    const ataques = [h('h3', { class: 'grupo' }, 'Armas e ataques'),
      h('p', { class: 'papel' }, 'Para trocar de arma no meio da luta, abra a arma e use "Pôr em mãos" ou "Guardar".'),
      h('h4', { class: 'fj-subgrupo' }, `Em mãos (${emMaos.length})`),
      emMaos.length ? h('div', { class: 'mec-habilidades' }, emMaos.map(cartaoArma)) : vazio('Nenhuma arma em mãos.'),
      guardadas.length > 0 && [h('h4', { class: 'fj-subgrupo' }, `Guardadas (${guardadas.length})`), h('div', { class: 'mec-habilidades' }, guardadas.map(cartaoArma))],
      botao('+ arma ou ataque', () => { const a = { id: novoId(), nome: 'Nova arma', dado: '1d6', atributo: 'str', pericia: 'Luta', margem: 20, multiplicador: 2, empunhada: true }; f.ataques.push(a); abertos.add(`a-${a.id}`); mudou(true); })];

    // Equipado: o que está no corpo agora (os itens marcados como equipados no inventário).
    const paraEquipar = { id: '' };
    const equipado = h('div', { class: 'bloco' }, h('h3', null, 'Equipado'),
      f.inventario.some(i => i.equipado)
        ? h('ul', { class: 'fj-itens-combate' }, f.inventario.filter(i => i.equipado).map(i => linhaItem(i,
          botao('Tirar', () => { i.equipado = false; mudou(true); }, 'discreto', `Tirar ${i.nome || 'o item'}`))))
        : vazio('Nada equipado.'),
      rotulado('Equipar', escolha(paraEquipar, 'id', [['', 'Escolha um item do inventário…'],
        ...f.inventario.filter(i => !i.equipado && !i.naBandoleira).map(i => [i.id, i.nome || 'Item'])], 'Equipar um item do inventário',
      () => { const i = itemDe(paraEquipar.id); if (i) { i.equipado = true; mudou(true); } })));

    // Bandoleira: as poções e os frascos que estão nela, e os do mesmo tipo que ficaram no inventário.
    const band = f.inventario.find(ehBandoleira);
    const naBand = f.inventario.filter(i => i.naBandoleira);
    const fora = f.inventario.filter(i => !i.naBandoleira && VAI_NA_BANDOLEIRA.includes(i.tipo || ''));
    // Limite da bandoleira (regra da mesa: no máximo 5 frascos). Cada frasco conta, não cada linha do inventário.
    const cabe = () => num(band?.capacidade) || CABE_NA_BANDOLEIRA;
    const ocupado = () => f.inventario.filter(i => i.naBandoleira).reduce((s, i) => s + Math.max(0, qtd(i)), 0);
    // Põe o que couber: se o item tem mais do que o espaço livre, ele se divide e o resto fica no inventário.
    const porNaBandoleira = async i => {
      const livre = cabe() - ocupado();
      if (livre <= 0) { await perguntar({ titulo: 'A bandoleira está cheia', texto: `Ela leva no máximo ${cabe()} frascos. Tire ou use um antes.`, sim: 'Entendi', umBotao: true }); return; }
      if (qtd(i) <= livre) { i.naBandoleira = true; i.equipado = false; }
      else {
        i.quantidade = qtd(i) - livre;
        f.inventario.splice(f.inventario.indexOf(i) + 1, 0, { ...structuredClone(i), id: novoId(), quantidade: livre, naBandoleira: true, equipado: false });
      }
      mudou(true);
    };
    const bandoleira = h('div', { class: 'bloco' }, h('h3', null, band?.nome || 'Bandoleira de poções'),
      band ? h('div', { class: 'fj-linha' },
        rotulado('Cabem', campo(band, 'capacidade', { tipo: 'number', rotulo: `Quantos frascos cabem na bandoleira (vazio = ${CABE_NA_BANDOLEIRA})` })),
        vivo(() => ({ texto: `${ocupado()} de ${cabe()} frascos`, dica: ocupado() > cabe() ? 'Passou do que cabe' : null }), 'span', { class: 'fj-mini-texto' }),
        vivo(() => (ocupado() > cabe() ? 'passou do limite' : ''), 'span', { class: 'fj-mini-texto fj-acabou' }),
        !band.equipado && h('span', { class: 'fj-mini-texto fj-acabou' }, 'não está equipada'))
        : vazio('Não há bandoleira no inventário.'),
      h('h4', { class: 'fj-subgrupo' }, 'Na bandoleira'),
      naBand.length ? h('ul', { class: 'fj-itens-combate' }, naBand.map(i => linhaItem(i,
        botao('Usar', () => { i.quantidade = Math.max(0, qtd(i) - 1); mudou(true); }, 'discreto', `Usar 1 ${i.nome || 'item'}`),
        botao('Tirar', () => { i.naBandoleira = false; mudou(true); }, 'discreto', `Tirar ${i.nome || 'o item'} da bandoleira`))))
        : vazio('Vazia.'),
      h('h4', { class: 'fj-subgrupo' }, 'No inventário, fora da bandoleira'),
      fora.length ? h('ul', { class: 'fj-itens-combate' }, fora.map(i => linhaItem(i,
        botao('Pôr na bandoleira', () => porNaBandoleira(i), 'discreto', ocupado() >= cabe() ? `A bandoleira está cheia (${cabe()} frascos)` : 'Pôr na bandoleira'))))
        : vazio('Nenhuma poção ou frasco fora dela. Na aba Inventário, o tipo do item diz se é Poção, Preparado ou Para imbuir.'));

    // Munições: quantas restam e quais armas usam cada uma.
    const municoes = h('div', { class: 'bloco' }, h('h3', null, 'Munições'),
      doTipo('municao').length ? h('ul', { class: 'fj-itens-combate' }, doTipo('municao').map(i => {
        const armas = f.ataques.filter(a => a.municaoId === i.id).map(a => a.nome).join(', ');
        return h('li', null,
          h('div', { class: 'fj-item-nome' }, h('strong', null, i.nome || 'Munição'),
            h('small', null, armas ? `Usada por: ${armas}` : 'Nenhuma arma usa esta munição ainda.'), i.descricao && h('small', null, i.descricao)),
          contador(i, 'quantidade', i.nome || 'munição'));
      })) : vazio('Nenhuma munição. Na aba Inventário, marque o tipo do item como Munição.'));

    // Para imbuir: o efeito de cada item e em qual arma ele está agora.
    const paraImbuir = h('div', { class: 'bloco' }, h('h3', null, 'Para imbuir'),
      h('p', { class: 'papel' }, 'O dano extra entra na conta da arma enquanto ela estiver imbuída.'),
      doTipo('imbuir').length ? doTipo('imbuir').map(i => {
        const onde = f.ataques.filter(a => a.imbuido?.itemId === i.id).map(a => a.nome).join(', ');
        const alvo = { id: emMaos[0]?.id || f.ataques[0]?.id || '' };
        return h('div', { class: 'fj-imbuir' },
          h('div', { class: 'fj-linha' }, h('strong', null, i.nome || 'Item'),
            vivo(() => `${qtd(i)} ${qtd(i) === 1 ? 'restante' : 'restantes'}`, 'span', { class: `fj-mini-texto${qtd(i) <= 0 ? ' fj-acabou' : ''}` }),
            onde && h('span', { class: 'fj-imbuida' }, `em: ${onde}`)),
          h('div', { class: 'fj-linha' },
            rotulado('Dano extra', campo(i, 'dano', { rotulo: `Dano extra de ${i.nome || 'item'} (ex.: 1d6 fogo)`, classe: 'fj-txt fj-curto' })),
            f.ataques.length > 0 && qtd(i) > 0 && rotulado('Imbuir em', escolha(alvo, 'id', f.ataques.map(a => [a.id, a.nome || 'Arma']), 'Arma para imbuir', () => {})),
            f.ataques.length > 0 && qtd(i) > 0 && botao('Imbuir (gasta 1)', () => imbuir(f.ataques.find(a => a.id === alvo.id), i), 'discreto')),
          rotulado('Efeito', texto(i, 'descricao', `Efeito de ${i.nome || 'item'}`, 2)));
      }) : vazio('Nada para imbuir. Na aba Inventário, marque o tipo do item como Para imbuir.'));

    return [h('div', { class: 'grade-blocos' }, pv, ca), ataques,
      h('div', { class: 'grade-blocos' }, equipado, bandoleira),
      h('div', { class: 'grade-blocos' }, municoes, paraImbuir),
      h('div', { class: 'grade-blocos' }, recursos, marcadores)];
  }

  // Com um grupo, desenha só ele (a parte própria); sem grupo, todos os que não têm parte própria.
  function parteHabilidades(soDele = null) {
    const cartaoHabilidade = (g, it) => {
      const id = `h-${it.id}`;
      const emEdicao = editando.has(id);
      const leitura = [it.texto ? h('div', { class: 'mec-texto' }, it.texto) : h('p', { class: 'papel' }, 'Sem descrição.'),
        it.efeitos.length > 0 && h('ul', { class: 'fj-lista-efeitos' }, it.efeitos.map(e => h('li', null, descreverEfeito(e)))),
        (it.usos || []).length > 0 && h('ul', { class: 'fj-lista-efeitos fj-lista-usos', title: 'Botões no modo sessão' }, it.usos.map(u => h('li', null, descreverUso(u))))];
      const alvo = { g: g.id };
      const edicao = [
        h('div', { class: 'fj-linha' },
          rotulado('Nome', campo(it, 'nome', { rotulo: 'Nome da habilidade', aoMudar: () => mudou() })),
          rotulado('Ação', campo(it, 'acao', { rotulo: 'Tipo de ação', lista: 'fj-acoes', classe: 'fj-txt fj-curto' }))),
        rotulado('Descrição', texto(it, 'texto', 'Descrição', 4)),
        editorEfeitos(it.efeitos),
        editorUsos(it),
        h('div', { class: 'fj-linha' },
          botao('↑', mover(g.itens, it, -1), 'discreto', 'Subir'), botao('↓', mover(g.itens, it, 1), 'discreto', 'Descer'),
          // "Mover para" troca o item de grupo.
          rotulado('Mover para', escolha(alvo, 'g', f.grupos.map(x => [x.id, x.nome]), 'Mover para o grupo', () => {
            const destino = f.grupos.find(x => x.id === alvo.g);
            if (!destino || destino === g) return;
            g.itens.splice(g.itens.indexOf(it), 1); destino.itens.push(it); mudou(true);
          })),
          botao('Apagar habilidade', remover(g.itens, it, `a habilidade ${it.nome}`), 'discreto perigo'))];
      return cartao(id, [h('strong', null, it.nome || 'Habilidade'), it.acao && h('span', { class: 'mec-acao' }, it.acao), resumoEfeitos(it.efeitos)],
        botao(emEdicao ? 'Pronto' : 'Editar', () => { emEdicao ? editando.delete(id) : editando.add(id); abertos.add(id); desenhar(); }, 'discreto fj-editar'),
        emEdicao ? edicao : leitura);
    };

    // Poderes sem Obsidiana entram no grupo Raça (regra do usuário: o que não cabe em outra categoria vai para Raça).
    const daRaca = poderes.filter(x => x.obsidiana == null).sort((a, b) => a.ordem - b.ordem);
    const grupoRaca = f.grupos.find(g => /^ra[çc]a$/i.test(g.nome.trim()));
    const grupos = f.grupos.filter(g => (soDele ? g === soDele : !g.aba)).map(g => {
      const id = `g-${g.id}`;
      const emEdicao = editando.has(id);
      return h('section', { class: 'fj-grupo' },
        h('div', { class: 'fj-grupo-cabeca' },
          emEdicao ? campo(g, 'nome', { rotulo: 'Nome do grupo', classe: 'fj-txt fj-grupo-nome', aoMudar: () => mudou() }) : h('h3', { class: 'grupo' }, g.nome),
          botao(emEdicao ? 'Pronto' : 'Mudar grupo', () => { emEdicao ? editando.delete(id) : editando.add(id); desenhar(); }),
          emEdicao && botao('↑', mover(f.grupos, g, -1), 'discreto', 'Subir grupo'),
          emEdicao && botao('↓', mover(f.grupos, g, 1), 'discreto', 'Descer grupo'),
          emEdicao && botao(g.aba ? 'Voltar para Habilidades' : 'Dar uma aba própria', () => {
            g.aba = !g.aba; parte = g.aba ? parteDoGrupo(g) : 'habilidades';
            sessionStorage.setItem('fj-parte', parte); editando.delete(id); mudou(true);
          }, 'discreto'),
          emEdicao && botao('Apagar grupo', async () => {
            if (g.itens.length && !(await perguntar({
              titulo: `Apagar o grupo ${g.nome}?`,
              texto: g.itens.length === 1 ? 'A habilidade dentro dele também some.' : `As ${g.itens.length} habilidades dentro dele também somem.`,
              sim: 'Apagar tudo', perigo: true,
            }))) return;
            const i = f.grupos.indexOf(g);
            if (i < 0) return;
            f.grupos.splice(i, 1); mudou(true);
          }, 'discreto perigo')),
        h('div', { class: 'mec-habilidades' }, g.itens.map(it => cartaoHabilidade(g, it)), g === grupoRaca && daRaca.map(cartaoPoder)),
        botao(`+ habilidade em ${g.nome}`, () => {
          const it = { id: novoId(), nome: 'Nova habilidade', acao: '', texto: '', efeitos: [] };
          g.itens.push(it); abertos.add(`h-${it.id}`); editando.add(`h-${it.id}`); mudou(true);
        }));
    });

    // Poderes das Obsidianas: o texto vem da tabela poderes (parte Poderes da ficha do Vesper);
    // aqui só se editam os efeitos deles na conta da ficha. Poder sem Obsidiana conta como Raça.
    function cartaoPoder(x) {
      const id = `p-${x.id}`;
      const chave = `p${x.id}`;
      const lista = f.efeitosPoderes[chave] || [];
      const acao = /^\|\s*Ativação\s*\|\s*([^|]+?)\s*\|/m.exec(x.texto || '')?.[1];
      return cartao(id, [h('strong', null, x.nome), acao && h('span', { class: 'mec-acao' }, acao), resumoEfeitos(lista)],
        h('div', { class: 'mec-poder' }, x.subtitulo && h('p', { class: 'poder-sub' }, x.subtitulo), textoMarcado(x.texto), extraPoder(x)),
        x.especial === 'vinculos' && efeitosDosVinculos(),
        editando.has(id) ? editorEfeitos((f.efeitosPoderes[chave] ||= [])) : lista.length > 0 && h('ul', { class: 'fj-lista-efeitos' }, lista.map(e => h('li', null, descreverEfeito(e)))),
        botao(editando.has(id) ? 'Pronto' : 'Editar efeitos', () => { editando.has(id) ? editando.delete(id) : editando.add(id); abertos.add(id); desenhar(); }, 'discreto'));
    }
    // Benefício de cada categoria de vínculo, em efeitos de ficha. Vale uma vez para cada pessoa na categoria.
    function efeitosDosVinculos() {
      const { categorias } = vinculos();
      return h('div', { class: 'fj-vinculos' },
        h('h5', { class: 'poder-titulo' }, 'Benefícios na ficha'),
        h('p', { class: 'papel' }, 'Cada pessoa da tabela soma os efeitos da categoria dela. Mude uma pessoa de categoria na tabela e as contas mudam junto.'),
        categorias.map(cat => {
          const id = `v-${cat.id}`;
          const efs = f.efeitosVinculos[cat.id] || [];
          // "Quem" se atualiza sozinho quando a tabela de vínculos muda.
          const quem = () => vinculos().lista.filter(v => Number(v.categoria_id) === Number(cat.id)).map(v => v.nome).join(', ');
          return h('div', { class: 'fj-vinculo' },
            h('div', { class: 'fj-vinculo-linha' },
              h('strong', null, `${cat.emoji ? cat.emoji + ' ' : ''}${cat.nome}`),
              h('span', { class: 'fj-mini-texto' }, cat.beneficio),
              efs.length ? resumoEfeitos(efs) || h('span', { class: 'fj-mini-texto' }, 'sem bônus numérico') : h('span', { class: 'fj-mini-texto vazio' }, 'sem efeito na ficha'),
              vivo(quem, 'span', { class: 'fj-vinculo-quem' }),
              botao(editando.has(id) ? 'Pronto' : 'Editar', () => { editando.has(id) ? editando.delete(id) : editando.add(id); desenhar(); }, 'discreto')),
            editando.has(id) && editorEfeitos((f.efeitosVinculos[cat.id] ||= [])));
        }));
    }
    const ordenados = [...poderes].sort((a, b) => (a.obsidiana ?? 99) - (b.obsidiana ?? 99) || a.ordem - b.ordem);
    const porObsidiana = new Map();
    for (const x of ordenados) {
      if (x.obsidiana == null && grupoRaca) continue; // já aparece no grupo Raça
      const k = x.obsidiana ?? 'raca';
      if (!porObsidiana.has(k)) porObsidiana.set(k, []);
      porObsidiana.get(k).push(x);
    }
    const obsidianas = [...porObsidiana].map(([n, lista]) => {
      const chave = `obs${n}`;
      const geral = f.efeitosPoderes[chave] || [];
      const id = `o-${n}`;
      return h('section', { class: 'fj-grupo' },
        h('h3', { class: 'grupo' }, n === 'raca' ? 'Poderes da Raça' : `Obsidiana ${n}`),
        h('div', { class: 'mec-habilidades' }, lista.map(cartaoPoder)),
        n !== 'raca' && (geral.length > 0 || editando.has(id)) && h('div', { class: 'fj-obs-geral' },
          h('span', { class: 'fj-mini' }, `Efeitos da Obsidiana ${n} sem poder definido`),
          editando.has(id) ? editorEfeitos((f.efeitosPoderes[chave] ||= [])) : h('ul', { class: 'fj-lista-efeitos' }, geral.map(e => h('li', null, descreverEfeito(e))))),
        n !== 'raca' && botao(editando.has(id) ? 'Pronto' : `Efeitos gerais da Obsidiana ${n}`, () => { editando.has(id) ? editando.delete(id) : editando.add(id); desenhar(); }));
    });

    const acoes = h('datalist', { id: 'fj-acoes' }, ['Ação padrão', 'Ação de movimento', 'Ação bônus', 'Ação livre', 'Ação completa', 'Reação'].map(v => h('option', { value: v })));
    if (soDele) return [h('p', { class: 'papel' }, 'Clique para abrir; "Editar" muda o texto.'), grupos, acoes];
    return [
      h('p', { class: 'papel' }, 'Clique numa habilidade para abrir; "Editar" muda o texto e os efeitos (bônus que entram nas contas da ficha).'),
      grupos,
      botao('+ grupo de habilidades', () => {
        let nome = 'Novo grupo', i = 2;
        while (f.grupos.some(g => g.nome === nome)) nome = `Novo grupo ${i++}`;
        const g = { id: novoId(), nome, itens: [] };
        f.grupos.push(g); editando.add(`g-${g.id}`); mudou(true);
      }),
      obsidianas,
      acoes,
    ];
  }

  function descreverEfeito(e) {
    const alvo = { attribute: SIGLA[e.atributo] || 'Atributo', skill: e.pericia === TODAS ? 'Todas as perícias' : e.pericia || 'Perícia', passive: `${e.pericia || 'Perícia'} passiva`, ac: 'CA', dr: 'RD', maxHp: 'PV máximo', hpPerLevel: 'PV por nível',
      attack: 'Acerto dos ataques', spell: 'CD de magia', movement: 'Movimento', carryCapacity: 'Peso carregável',
      threat: 'Margem de ameaça', maxResource: `${f.recursos.find(r => r.id === e.recurso)?.nome || 'Recurso'} máximo` }[e.tipo] || e.tipo;
    const marcador = e.marcador && f.marcadores.find(m => m.id === e.marcador)?.nome;
    return [e.tipo === 'dr' ? `RD ${valorRd(e)}${e.dobraNaMetade ? ' (dobra com metade dos PV ou menos)' : ''}` : num(e.bonus) || !e.texto ? `${alvo} ${fmt(num(e.bonus))}` : alvo,
      e.dano ? ` · dano +${e.dano}` : '', num(e.acerto) ? ` · ataque mágico ${fmt(num(e.acerto))}` : '',
      e.texto ? ` — ${e.texto}` : '', marcador ? ` (só com: ${marcador})` : ''].join('');
  }

  function parteInventario() {
    // Tipo e "equipado" alimentam a aba Combate (armas, munições, bandoleira, equipamento).
    const equipar = i => {
      const caixa = h('input', { type: 'checkbox', checked: !!i.equipado, disabled: so, 'aria-label': `${i.nome || 'Item'} equipado` });
      caixa.addEventListener('change', () => { i.equipado = caixa.checked; if (caixa.checked) i.naBandoleira = false; mudou(); });
      return h('label', { class: 'fj-check', title: 'Equipado (aparece na aba Combate)' }, caixa);
    };
    // A descrição não cabe na coluna: parar o mouse em cima abre uma janelinha com o texto inteiro.
    const descricao = i => {
      const el = campo(i, 'descricao', { rotulo: `Descrição ou efeito de ${i.nome || 'item'}`, classe: 'fj-txt fj-descricao-item' });
      el.removeAttribute('title'); // senão a dica do navegador aparece por cima
      return comJanelinha(el, () => ({ titulo: i.nome || 'Item', texto: i.descricao }));
    };
    const linhas = f.inventario.map(i => h('tr', null,
      h('td', null, campo(i, 'nome', { rotulo: 'Item' })),
      h('td', null, escolha(i, 'tipo', TIPOS_ITEM, `Tipo de ${i.nome || 'item'}`, () => mudou())),
      h('td', { class: 'fj-centro' }, equipar(i)),
      h('td', null, campo(i, 'quantidade', { tipo: 'number', rotulo: `Quantidade de ${i.nome}` })),
      h('td', null, campo(i, 'peso', { tipo: 'number', rotulo: `Peso (kg) de cada ${i.nome}` })),
      h('td', { class: 'fj-peso' }, vivo(() => kg(num(i.peso) * num(i.quantidade)))),
      h('td', null, descricao(i)),
      h('td', { class: 'fj-acoes-item' }, botao('↑', mover(f.inventario, i, -1), 'discreto', 'Subir'), botao('✕', remover(f.inventario, i, i.nome || 'este item'), 'discreto perigo', 'Apagar item'))));
    const moedas = [['t', 'T$'], ['po', 'PO'], ['pp', 'PP'], ['pc', 'PC'], ['pl', 'PL']];
    return [
      h('div', { class: 'grade-blocos' },
        h('div', { class: 'bloco' }, h('h3', null, 'Carga'),
          h('p', { class: 'fj-resultado' }, vivo(() => kg(c.peso), 'strong'), ' de ', vivo(() => kg(c.carga), 'strong')),
          h('div', { class: 'fj-barra' }, vivo(() => '', 'span', { class: 'fj-barra-cheia' })),
          h('p', { class: 'fj-conta' }, 'Capacidade: Força total × 15 × 0,4536 kg.')),
        h('div', { class: 'bloco' }, h('h3', null, 'Dinheiro'),
          h('div', { class: 'fj-linha' }, moedas.map(([k, r]) => rotulado(r, campo(f.dinheiro, k, { tipo: 'number', rotulo: r })))))),
      h('h3', { class: 'grupo' }, `Itens (${f.inventario.length})`),
      h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela fj-tabela' },
        h('thead', null, h('tr', null, h('th', null, 'Item'), h('th', null, 'Tipo'), h('th', { title: 'Equipado' }, 'Equip.'), h('th', null, 'Qtd.'),
          h('th', null, 'Peso un.'), h('th', null, 'Total'), h('th', null, 'Descrição / efeito'), h('th', null, ''))),
        h('tbody', null, linhas))),
      botao('+ item', () => { f.inventario.push({ id: novoId(), nome: '', quantidade: 1, peso: 0, descricao: '' }); mudou(true);
        requestAnimationFrame(() => corpo.querySelector('.fj-tabela tbody tr:last-child input')?.focus()); }),
    ];
  }

  // ---- maestria (regras da La Magie, em maestria.js) ----
  function parteMaestria() {
    const m = f.maestria;
    const quadro = (titulo, valor, conta) => h('div', { class: 'mec-numero fj-maestria-quadro' }, h('span', null, titulo),
      vivo(valor, 'strong'), vivo(conta, 'small', { class: 'fj-mini' }));
    const resumo = h('div', { class: 'mec-numeros fj-maestria-resumo' },
      quadro('Maestria do PV', () => c.maestria.pv,
        () => `${fmt(c.maestria.bonusPV)} no PV máximo (${c.maestria.pv} × CON ${fmt(c.modCon)})` +
          (c.maestria.bloqueadasPV ? ` · ${c.maestria.bloqueadasPV} bloqueados` : '')),
      quadro('Maestria do PM', () => c.maestria.pm,
        () => (c.maestria.nivel ? `${fmt(c.maestria.bonusPM)} no PM máximo (${c.maestria.pm} × Iluminação ${c.maestria.nivel})`
          : 'Sem Iluminação, ainda não soma no PM') + (c.maestria.bloqueadasPM ? ` · ${c.maestria.bloqueadasPM} bloqueados` : '')),
      h('div', { class: 'mec-numero fj-maestria-quadro' }, h('span', null, 'Iluminação'),
        escolha(m, 'iluminacao', ILUMINACAO.map(i => [i.nome, i.numeral ? `${i.numeral}. ${i.nome} (×${i.nivel})` : i.nome]), 'Grau de Iluminação'),
        h('small', { class: 'fj-mini' }, iluminacaoDe(m.iluminacao).sintese || 'Multiplica a Maestria do PM.')));

    // Bloqueada: fica registrada, mas não conta no PV, no PM nem nos totais lá em cima.
    const cadeado = r => {
      const caixa = h('input', { type: 'checkbox', checked: !!r.bloqueada, disabled: so, 'aria-label': 'Bloquear esta maestria (não conta nos status)' });
      caixa.addEventListener('change', () => { r.bloqueada = caixa.checked; mudou(true); });
      return h('label', { class: 'fj-check fj-maestria-cadeado', title: 'Bloqueada: fica no histórico, mas não soma no PV nem no PM' }, caixa, h('span', null, '🔒 Bloqueada'));
    };
    const linha = r => h('li', { class: `fj-maestria-item${r.bloqueada ? ' bloqueada' : ''}` },
      h('div', { class: 'fj-linha' },
        rotulado('Quando', campo(r, 'data', { rotulo: 'Quando foi (ex.: 21 de Pharstyth de 5001)', classe: 'fj-txt fj-curto' })),
        rotulado('Maestria', escolha(r, 'tipo', [['pv', 'do PV'], ['pm', 'do PM']], 'Maestria do PV ou do PM')),
        rotulado('Grau', escolha(r, 'grau', GRAUS.map(g => [g.id, g.nome]), 'Grau da experiência')),
        h('strong', { class: 'fj-maestria-pontos' }, r.bloqueada ? 'não conta' : `+${pontosDe(r)} ${pontosDe(r) === 1 ? 'ponto' : 'pontos'}`),
        cadeado(r),
        botao('✕', remover(m.historico, r, 'este registro de maestria'), 'discreto perigo', 'Apagar registro')),
      rotulado('Por quê', texto(r, 'motivo', 'O que aconteceu', 2)));
    const registrar = tipo => botao(`+ maestria do ${tipo.toUpperCase()}`, () => {
      m.historico.push({ id: novoId(), tipo, grau: 'relevante', data: '', motivo: '' }); mudou(true);
    });
    const historico = h('div', { class: 'bloco' }, h('h3', null, 'Histórico'),
      m.historico.length ? h('ul', { class: 'fj-maestria-lista' }, m.historico.map(linha)) : h('p', { class: 'papel' }, 'Nenhuma maestria registrada.'),
      (num(m.pv) || num(m.pm)) ? h('p', { class: 'fj-mini' }, `Pontos de antes, sem registro: ${num(m.pv)} do PV e ${num(m.pm)} do PM.`) : null,
      h('div', { class: 'fj-linha' }, registrar('pv'), registrar('pm')));

    const regra = (titulo, formula, tipo) => cartao(`maestria-${tipo}`, h('strong', null, titulo),
      h('p', { class: 'fj-maestria-formula' }, formula),
      GRAUS.map(g => h('div', { class: 'fj-maestria-grau' },
        h('h5', { class: 'poder-titulo' }, `${g.nome} · ${g[tipo]} ${g[tipo] === 1 ? 'ponto' : 'pontos'}`),
        h('p', null, tipo === 'pv' ? g.textoPV : g.textoPM),
        h('p', { class: 'fj-mini' }, 'Exemplos: ', tipo === 'pv' ? g.exemplosPV : g.exemplosPM))));
    const graus = cartao('maestria-iluminacao', h('strong', null, 'Graus de Iluminação'),
      ILUMINACAO.filter(i => i.nivel).map(i => h('div', { class: 'fj-maestria-grau' },
        h('h5', { class: 'poder-titulo' }, `${i.grau} — ${i.numeral}. ${i.nome} · ×${i.nivel}`),
        h('p', null, i.texto), h('p', { class: 'fj-mini' }, i.sintese))));

    return [resumo, historico, h('div', { class: 'bloco' }, h('h3', null, 'Como funciona'),
      regra('Maestria do PV', 'PV máximo + (modificador de Constituição × Maestria do PV)', 'pv'),
      regra('Maestria do PM', 'PM máximo + (Maestria do PM × nível de Iluminação)', 'pm'),
      graus)];
  }

  function parteNotas() {
    return [h('div', { class: 'grade-blocos fj-notas' },
      h('div', { class: 'bloco' }, h('h3', null, 'Anotações'), texto(f, 'notas', 'Anotações', 8)),
      h('div', { class: 'bloco' }, h('h3', null, 'Anotações de combate'), texto(f, 'notasCombate', 'Anotações de combate', 8)),
      h('div', { class: 'bloco' }, h('h3', null, 'Subtítulo da ficha'), texto(f, 'subtitulo', 'Subtítulo da ficha', 4)))];
  }

  // ---- modo sessão (sessao.js): a tela da hora do jogo ----
  const sessao = criarSessao({ h, f, calc: () => c, mudou, vivo, so, num, fmt, ehPM, PERICIAS, SIGLA, companhias, textoCompanhia,
    // Os números da tela da sessão ficam numa lista própria: redesenhar uma não apaga a outra.
    comVivos: fn => { const guarda = vivos; vivos = vivosSessao = []; try { return fn(); } finally { vivos = guarda; } },
    aoFechar: () => { vivosSessao = []; desenhar(); } });

  function desenhar() {
    fecharJanelinha();
    vivos = [];
    falta = false;
    c = calcular(f, poderes, vinculos()); // antes de montar: o modo sessão e os quadros opcionais leem a conta direto
    // O campo onde o cursor estava: pelo rótulo e pela posição entre os de mesmo rótulo.
    const ativo = document.activeElement && corpo.contains(document.activeElement) ? document.activeElement : null;
    const rotulo = ativo?.getAttribute('aria-label');
    const iguais = () => [...corpo.querySelectorAll(`[aria-label="${CSS.escape(rotulo)}"]`)];
    const qual = rotulo ? iguais().indexOf(ativo) : -1;
    const dele = comAba(f).find(g => parteDoGrupo(g) === parte);
    if (!dele && !PARTES.some(([id]) => id === parte)) parte = 'ficha'; // a aba do grupo pode ter sido apagada
    const partes = PARTES.flatMap(p => (p[0] === 'habilidades' ? [p, ...comAba(f).map(g => [parteDoGrupo(g), g.nome || 'Grupo'])] : [p]));
    const conteudo = dele ? () => parteHabilidades(dele) : { ficha: parteFicha, combate: parteCombate, habilidades: () => parteHabilidades(), inventario: parteInventario, maestria: parteMaestria, notas: parteNotas }[parte] || parteFicha;
    const nav = h('nav', { class: 'fj-partes', 'aria-label': 'Partes da ficha' }, partes.map(([id, rotulo]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(id === parte), onclick: () => { parte = id; sessionStorage.setItem('fj-parte', id); desenhar(); } }, rotulo)));
    corpo.replaceChildren(...cabecalho(), nav, h('div', { class: 'fj-parte' }, conteudo()),
      h('p', { class: 'fontes mec-origem' }, f.copia || '', f.copia ? ' · ' : '', 'Modelo da ficha La Magie.'));
    sessao.redesenhar();
    atualizar();
    if (qual >= 0) iguais()[qual]?.focus({ preventScroll: true });
  }

  raiz.append(h('div', { class: 'fj-topo' }, h('h2', null, 'Ficha de jogo'), status,
    h('button', { type: 'button', class: 'fj-abrir-sessao', onclick: sessao.abrir }, 'Modo sessão')), chegada, corpo, sessao.el);
  desenhar();
  return raiz;
}
