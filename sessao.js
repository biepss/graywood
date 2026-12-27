// O modo sessão da Ficha: a tela da hora do jogo. Mostra só o que se usa na mesa (PV, PM, PA e os outros recursos,
// os ataques, as perícias) e os botões das habilidades, que já descontam o custo e podem ser desfeitos.
// Os botões vêm da própria ficha: cada habilidade tem uma lista "usos" (editada em Habilidades → Editar), com
// { id, nome, recurso, custo, vez: '' | 'rodada' | 'turno', reserva, inescrito, nota }.
// Na nota, {CAR}, {DES}... viram o modificador de agora.

const ehPA = r => /^pontos? de a[çc][ãa]o$/i.test(String(r.nome || '').trim());

// Os poderes da distinção O Inescrito são os itens numerados do grupo dela ("1. Sangue de Conquistador").
export const poderesDoInescrito = f => (f.grupos || []).filter(g => /inescrito/i.test(g.nome || ''))
  .flatMap(g => g.itens || []).filter(it => /^\d+\s*[.ºª)]/.test(String(it.nome || '').trim())).length;
export const custoDoUso = (u, poderes) => Math.max(0, (Number(u.custo) || 0) - (u.inescrito ? poderes : 0));

export function criarSessao({ h, f, calc, mudou, vivo, comVivos, so, num, fmt, ehPM, PERICIAS, SIGLA, companhias, textoCompanhia, aoFechar }) {
  const el = h('dialog', { class: 'fj fj-sessao', 'aria-label': 'Modo sessão' });
  // A rodada (e o que já foi usado nela) sobrevive a um F5 no meio da sessão.
  let rodada = { n: 1, usados: [] };
  try { const r = JSON.parse(sessionStorage.getItem('fj-rodada')); if (r && Array.isArray(r.usados)) rodada = r; } catch { /* começa do zero */ }
  const guardar = () => sessionStorage.setItem('fj-rodada', JSON.stringify(rodada));
  let historico = [];      // { texto, desfazer() }, o mais novo primeiro
  let quanto = '';         // o valor digitado em Dano / Cura
  let gastou = null;       // o recurso que acabou de mudar (pisca uma vez)

  const recursoDe = id => f.recursos.find(r => r.id === id);
  const registrar = (texto, desfazer) => { historico.unshift({ texto, desfazer }); historico = historico.slice(0, 30); };
  // Tudo que muda a ficha por aqui redesenha a tela inteira da sessão: é pouca coisa e nada fica para trás.
  const pronto = id => { gastou = id ?? null; mudou(true); gastou = null; };

  // ---------- Gastar ----------
  function mexer(r, n, texto) {
    r.atual = num(r.atual) + n;
    registrar(texto, () => { const x = recursoDe(r.id); if (x) x.atual = num(x.atual) - n; return r.id; });
  }
  function usar(u, idRecurso) {
    const custo = custoDoUso(u, poderesDoInescrito(f)), r = recursoDe(idRecurso);
    if (custo && (!r || num(r.atual) < custo)) return;
    const antes = [...rodada.usados];
    if (u.vez) { rodada.usados.push(u.id); guardar(); }
    const gasto = custo && r ? `−${custo} ${r.nome}` : 'sem custo';
    if (custo && r) r.atual = num(r.atual) - custo;
    registrar(`${u.nome}: ${gasto}`, () => {
      const x = custo && r ? recursoDe(r.id) : null;
      if (x) x.atual = num(x.atual) + custo;
      rodada.usados = antes; guardar();
      return r?.id;
    });
    pronto(r?.id);
  }
  // O dano come primeiro os PV temporários; a cura para no máximo.
  function pv(sinal) {
    const n = Math.floor(Math.abs(num(String(quanto).replace(',', '.'))));
    if (!n) { el.querySelector('.ss-quanto')?.focus(); return; }
    const antes = { atual: num(f.pv.atual), temp: num(f.pv.temp) };
    if (sinal < 0) {
      const doTemp = Math.min(Math.max(0, antes.temp), n);
      f.pv.temp = antes.temp - doTemp;
      f.pv.atual = antes.atual - (n - doTemp);
    } else f.pv.atual = Math.max(antes.atual, Math.min(calc().pvMax, antes.atual + n));
    const d = { atual: num(f.pv.atual) - antes.atual, temp: num(f.pv.temp) - antes.temp };
    registrar(sinal < 0 ? `Dano ${n}: PV ${antes.atual} → ${f.pv.atual}${d.temp ? ` (${-d.temp} do temporário)` : ''}` : `Cura ${d.atual}: PV ${antes.atual} → ${f.pv.atual}`,
      () => { f.pv.atual = num(f.pv.atual) - d.atual; f.pv.temp = num(f.pv.temp) - d.temp; return 'pv'; });
    quanto = '';
    pronto('pv');
  }
  // Gasta 1 de um item do inventário (frasco, munição...). "junto" faz mais alguma coisa e devolve como desfazê-la.
  function gastarItem(i, texto, junto) {
    if (num(i.quantidade) <= 0) return;
    i.quantidade = num(i.quantidade) - 1;
    const voltar = junto?.();
    registrar(texto, () => { const x = f.inventario.find(y => y.id === i.id); if (x) x.quantidade = num(x.quantidade) + 1; voltar?.(); return null; });
    pronto();
  }
  const desfazer = () => { const x = historico.shift(); if (x) pronto(x.desfazer()); };
  const novaRodada = () => {
    const antes = rodada;
    rodada = { n: antes.n + 1, usados: [] }; guardar();
    registrar(`Rodada ${rodada.n}`, () => { rodada = antes; guardar(); return null; });
    redesenhar();
  };
  // Começo de sessão: os Pontos de Ação voltam ao que o personagem tem por sessão, e a contagem de rodadas recomeça.
  const novaSessao = () => {
    const antes = { rodada, pa: f.recursos.filter(ehPA).map(r => [r.id, num(r.atual)]) };
    rodada = { n: 1, usados: [] }; guardar();
    for (const r of f.recursos.filter(ehPA)) r.atual = calc().recurso(r).max;
    registrar('Sessão nova: Pontos de Ação cheios', () => {
      rodada = antes.rodada; guardar();
      for (const [id, v] of antes.pa) { const r = recursoDe(id); if (r) r.atual = v; }
      return antes.pa[0]?.[0];
    });
    pronto(f.recursos.find(ehPA)?.id);
  };

  // ---------- As peças da tela ----------
  const botao = (rotulo, acao, classe, dica) => h('button', { type: 'button', class: classe, title: dica, 'aria-label': dica, disabled: so, onclick: acao }, rotulo);
  const barra = (atual, max) => h('div', { class: 'ss-barra', 'aria-hidden': 'true' },
    h('span', { style: `width:${Math.max(0, Math.min(100, max ? (atual / max) * 100 : 0)).toFixed(1)}%` }));

  function quadroPV() {
    const atual = num(f.pv.atual), max = calc().pvMax, temp = num(f.pv.temp);
    const campo = h('input', { class: 'ss-quanto', type: 'number', min: '0', inputmode: 'numeric', placeholder: '0', 'aria-label': 'Quanto de dano ou de cura', disabled: so });
    campo.value = quanto;
    campo.addEventListener('input', () => { quanto = campo.value; });
    campo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pv(-1); } });
    return h('section', { class: `ss-vital de-pv${gastou === 'pv' ? ' mexeu' : ''}${atual <= max / 4 ? ' perigo' : ''}` },
      h('h3', null, 'PV'),
      h('p', { class: 'ss-numero', title: calc().pvDica }, h('strong', null, String(atual)), h('span', null, ` / ${max}`),
        temp > 0 && h('em', null, `+${temp} temporários`)),
      barra(atual, max),
      h('div', { class: 'ss-dano' }, campo, botao('Dano', () => pv(-1), 'ss-tirar'), botao('Cura', () => pv(1), 'ss-dar')));
  }
  function quadroRecurso(r, classe = '') {
    const atual = num(r.atual), { max, dica } = calc().recurso(r), nome = r.nome || 'Recurso';
    // Os Pontos de Ação podem passar do máximo (o mestre dá mais durante a sessão).
    const teto = ehPA(r) ? Infinity : max;
    const passo = n => () => { mexer(r, n, `${nome}: ${atual} → ${atual + n}`); pronto(r.id); };
    const menos = botao('−', passo(-1), 'fj-passo', `Tirar 1 de ${nome}`), mais = botao('+', passo(1), 'fj-passo', `Somar 1 em ${nome}`);
    if (atual <= 0) menos.disabled = true;
    if (atual >= teto) mais.disabled = true;
    return h('section', { class: `ss-vital ${classe}${gastou === r.id ? ' mexeu' : ''}` },
      h('h3', null, nome),
      h('p', { class: 'ss-numero', title: dica }, h('strong', null, String(atual)), h('span', null, ` / ${max}`)),
      // Poucos pontos: uma bolinha para cada. Muitos: uma barra.
      max <= 6 && atual <= 6 ? h('div', { class: 'ss-pontos', 'aria-hidden': 'true' }, Array.from({ length: Math.max(max, atual) }, (_, i) => h('span', { class: i < atual ? 'cheio' : null }))) : barra(atual, max),
      h('div', { class: 'ss-passos' }, menos, mais));
  }

  const trocar = t => String(t || '').replace(/\{(\w+)\}/g, (tudo, sigla) => {
    const k = Object.keys(SIGLA).find(x => SIGLA[x] === sigla);
    return k ? fmt(calc().atributo[k].mod) : tudo;
  });
  function cartaoUso(u) {
    const custo = custoDoUso(u, poderesDoInescrito(f)), r = recursoDe(u.recurso), reserva = custo ? recursoDe(u.reserva) : null;
    const usado = u.vez && rodada.usados.includes(u.id);
    const pode = x => !custo || (x && num(x.atual) >= custo);
    const preco = x => (custo && x ? `${custo} ${ehPA(x) ? 'PA' : /^pm\b/i.test(x.nome || '') ? 'PM' : custo === 1 ? 'ponto' : 'pontos'}` : 'sem custo');
    const principal = h('button', { type: 'button', class: 'ss-uso', disabled: so || usado || !pode(r), onclick: () => usar(u, u.recurso) },
      h('strong', null, u.nome), h('span', { class: 'ss-preco' }, preco(r)),
      u.nota && h('small', null, trocar(u.nota)),
      (usado || u.vez || !pode(r)) && h('small', { class: 'ss-vez' }, usado ? `Já usado nesta rodada` : !pode(r) ? (r ? `${r.nome}: só tem ${num(r.atual)}` : 'Escolha o recurso na ficha') : `Uma vez por ${u.vez}`));
    return h('div', { class: `ss-uso-caixa${usado ? ' usado' : ''}` }, principal,
      reserva && h('button', { type: 'button', class: 'ss-reserva', disabled: so || usado || !pode(reserva), onclick: () => usar(u, u.reserva) }, `Pagar com ${reserva.nome} (${num(reserva.atual)})`));
  }
  function acoes() {
    // Primeiro as habilidades, depois o que se compra com Pontos de Ação (um grupo só delas).
    const todos = f.grupos.flatMap(g => g.itens.flatMap(it => (it.usos || []).map(u => ({ ...u, pa: !!recursoDe(u.recurso) && ehPA(recursoDe(u.recurso)) }))));
    const grupo = (titulo, lista, nota) => lista.length > 0 && h('section', { class: 'ss-bloco' },
      h('h3', null, titulo, nota && h('span', null, nota)), h('div', { class: 'ss-usos' }, lista.map(cartaoUso)));
    return todos.length ? [grupo('Habilidades', todos.filter(u => !u.pa)), grupo('Pontos de Ação', todos.filter(u => u.pa), 'um benefício de cada por rodada')]
      : h('p', { class: 'papel' }, 'Nenhum botão ainda. Em Habilidades, clique em "Editar" e depois em "+ botão no modo sessão".');
  }
  // Armas em mãos primeiro; as guardadas aparecem apagadas. A munição restante vem do inventário.
  const ataques = () => h('section', { class: 'ss-bloco' }, h('h3', null, 'Ataques'),
    h('ul', { class: 'ss-ataques' }, [...f.ataques].sort((a, b) => !!b.empunhada - !!a.empunhada).map(a => {
      const r = calc().ataque(a);
      const mun = a.municaoId && f.inventario.find(i => i.id === a.municaoId);
      const atirar = mun && botao('−1 munição', () => gastarItem(mun, `${a.nome}: −1 ${mun.nome || 'munição'} (restam ${num(mun.quantidade) - 1})`), 'discreto', `Gastar 1 ${mun.nome || 'munição'}`);
      if (atirar && num(mun.quantidade) <= 0) atirar.disabled = true;
      // Trocar de arma: pôr em mãos ou guardar, com desfazer.
      const trocar = botao(a.empunhada ? 'Guardar' : 'Pôr em mãos', () => {
        const antes = !!a.empunhada;
        a.empunhada = !antes;
        registrar(`${a.nome || 'Arma'}: ${antes ? 'guardada' : 'em mãos'}`, () => { const x = f.ataques.find(y => y.id === a.id); if (x) x.empunhada = antes; return null; });
        pronto();
      }, 'discreto', a.empunhada ? `Guardar ${a.nome || 'a arma'}` : `Pôr ${a.nome || 'a arma'} em mãos`);
      return h('li', { class: a.empunhada ? null : 'guardada' }, h('strong', null, a.nome || 'Ataque', !a.empunhada && h('small', null, ' guardada'),
        a.imbuido && h('small', { class: 'ss-imbuida' }, ` imbuída: ${a.imbuido.nome}`)),
        h('dl', null, [['Acerto', fmt(r.acerto)], ['Dano', r.dano], ['Crítico', r.critico], mun && ['Munição', String(num(mun.quantidade))]].filter(Boolean).map(([n, v]) =>
          h('div', { title: n === 'Crítico' ? r.dicaCritico : null }, h('dt', null, n), h('dd', null, v)))),
        h('div', { class: 'ss-item-botoes' }, atirar, trocar));
    })));
  // A bandoleira e os frascos (poções, preparados, itens para imbuir), com o botão de usar.
  const ehFrasco = i => ['pocao', 'preparado', 'imbuir'].includes(i.tipo || '');
  const bandoleira = () => {
    const band = f.inventario.find(i => /bandoleira/i.test(String(i.nome || '')));
    const na = f.inventario.filter(i => i.naBandoleira), fora = f.inventario.filter(i => !i.naBandoleira && ehFrasco(i));
    if (!band && !na.length && !fora.length) return false;
    const emMaos = f.ataques.filter(a => a.empunhada);
    const linha = i => {
      const acabou = num(i.quantidade) <= 0;
      const usar = i.tipo === 'imbuir'
        ? emMaos.map(a => botao(`Imbuir ${a.nome || 'arma'}`, () => gastarItem(i, `${a.nome}: imbuída com ${i.nome}`, () => {
          const antes = a.imbuido;
          a.imbuido = { itemId: i.id, nome: i.nome || 'Item', dano: String(i.dano || '').trim(), texto: String(i.descricao || '').trim() };
          return () => { const x = f.ataques.find(y => y.id === a.id); if (!x) return; if (antes) x.imbuido = antes; else delete x.imbuido; };
        }), 'discreto'))
        : [botao('Usar', () => gastarItem(i, `${i.nome}: usou 1 (restam ${num(i.quantidade) - 1})`), 'discreto', `Usar 1 ${i.nome || 'item'}`)];
      if (acabou || so) usar.forEach(b => { b.disabled = true; });
      // Janelinha com a descrição: aparece com o mouse em cima (ou com o foco do teclado / um toque).
      const id = `ss-dica-${i.id}`;
      const textos = [i.descricao, i.tipo === 'imbuir' && i.dano && `Dano extra ao imbuir: +${i.dano}`].filter(Boolean);
      return h('li', { class: acabou ? 'acabou' : null, tabindex: '0', 'aria-describedby': id },
        h('div', null, h('strong', null, i.nome || 'Item'), h('span', null, ` ×${num(i.quantidade)}`)),
        h('div', { class: 'ss-item-botoes' }, usar),
        h('div', { class: 'ss-dica', id, role: 'tooltip' }, h('strong', null, i.nome || 'Item'),
          textos.length ? textos.map(t => h('p', null, t)) : h('p', { class: 'vazio' }, 'Sem descrição. Escreva o efeito na aba Inventário.')));
    };
    // Limite da mesa: 5 frascos, a menos que a ficha diga outro número.
    const cabe = num(band?.capacidade) || 5, ocupado = na.reduce((s, i) => s + Math.max(0, num(i.quantidade)), 0);
    return h('section', { class: 'ss-bloco ss-bandoleira' }, h('h3', null, band?.nome || 'Bandoleira',
      h('span', { class: ocupado > cabe ? 'ss-cheia' : null }, `${ocupado} de ${cabe} frascos`)),
      h('h4', null, 'Na bandoleira'),
      na.length ? h('ul', { class: 'ss-itens' }, na.map(linha)) : h('p', { class: 'papel' }, 'Vazia.'),
      fora.length > 0 && [h('h4', null, 'No inventário'), h('ul', { class: 'ss-itens' }, fora.map(linha))]);
  };
  // Os marcadores ligam os bônus que só valem numa situação (Observar, Barganhando...).
  const marcadores = () => f.marcadores.some(m => !m.nasPericias) && h('section', { class: 'ss-bloco' }, h('h3', null, 'O que está acontecendo'),
    h('div', { class: 'ss-marcas' }, f.marcadores.filter(m => !m.nasPericias).map(m => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!m.ativo), disabled: so,
      onclick: () => { m.ativo = !m.ativo; pronto(); } }, m.nome))));
  const pericias = () => h('section', { class: 'ss-bloco ss-pericias' }, h('h3', null, 'Perícias'),
    companhias(f).map(({ m, bonus }) => {
      const caixa = h('input', { type: 'checkbox', checked: !!m.ativo, disabled: so });
      caixa.addEventListener('change', () => { m.ativo = caixa.checked; pronto(); });
      return h('label', { class: `fj-companhia${m.ativo ? ' ligada' : ''}` }, caixa, h('strong', null, m.nome), h('span', null, textoCompanhia(bonus)));
    }),
    h('ul', null, PERICIAS.map(([nome]) => {
      const p = calc().pericia(nome);
      return h('li', { class: p.especializada ? 'especializada' : p.treinada ? 'treinada' : null, title: p.dica }, h('span', null, nome), h('strong', null, fmt(p.total)));
    })));

  function montar() {
    const c = calc(), pm = f.recursos.find(ehPM), pa = f.recursos.filter(ehPA);
    const outros = f.recursos.filter(r => r !== pm && !pa.includes(r));
    const numeros = [['Defesa', c.ca, c.caTexto], ...(c.rd.tem ? [[c.rd.dobrada ? 'RD (dobrada)' : 'RD', c.rd.total, c.rd.dica]] : []), ['Iniciativa', fmt(c.iniciativa)], ['Percepção passiva', c.passiva], ['Investigação passiva', c.investigacaoPassiva], ['Movimento', `${c.movimento} m`]];
    return [
      h('header', { class: 'ss-topo' },
        h('h2', null, f.nome || 'Modo sessão'),
        h('div', { class: 'ss-rodada' }, h('span', null, `Rodada ${rodada.n}`), botao('Nova rodada', novaRodada, 'ss-nova'),
          pa.length > 0 && botao('Começar sessão', novaSessao, 'discreto', 'Enche os Pontos de Ação e volta para a rodada 1')),
        h('button', { type: 'button', class: 'ss-sair', onclick: fechar }, 'Voltar à ficha')),
      h('div', { class: 'ss-vitais' }, quadroPV(), pm && quadroRecurso(pm, 'de-pm'), pa.map(r => quadroRecurso(r, 'de-pa')), outros.map(r => quadroRecurso(r))),
      h('dl', { class: 'ss-numeros' }, numeros.map(([n, v, dica]) => h('div', { title: dica }, h('dt', null, n), h('dd', null, String(v))))),
      h('div', { class: 'ss-colunas' },
        h('div', null, acoes()),
        h('div', null, ataques(), bandoleira(), marcadores(), pericias())),
      h('footer', { class: 'ss-historico', role: 'status' },
        historico.length ? [h('span', null, historico[0].texto), botao('Desfazer', desfazer, 'ss-desfazer')] : h('span', null, 'O que você gastar aparece aqui, com a opção de desfazer.')),
    ];
  }

  function redesenhar() {
    if (!el.open) return;
    const rolou = el.scrollTop;
    const foco = el.contains(document.activeElement) ? document.activeElement : null;
    const botoes = () => [...el.querySelectorAll('button, input')];
    const onde = foco ? botoes().indexOf(foco) : -1;
    comVivos(() => el.replaceChildren(...montar().filter(Boolean)));
    if (onde >= 0) botoes()[onde]?.focus({ preventScroll: true });
    el.scrollTop = rolou;
  }
  const abrir = () => { if (!el.open) { el.showModal(); redesenhar(); el.scrollTop = 0; el.querySelector('.ss-quanto')?.blur(); } };
  function fechar() { if (el.open) el.close(); }
  el.addEventListener('close', () => { el.replaceChildren(); aoFechar(); });
  addEventListener('hashchange', fechar);

  return { el, abrir, redesenhar };
}
