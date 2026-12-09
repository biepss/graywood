// Aba Mapa: o mapa de Malkaria (Continente 1) com as zonas desenhadas por cima.
//
// A imagem (já sem os tracejados) e as formas das zonas ficam num arquivo cifrado no site
// (mapas/wynna.bin). A chave fica na tabela "mapas", que só o dono lê: sem login, o arquivo
// é só ruído. Nome, tipo e anotações de cada zona ficam na tabela "mapa_zonas" e podem
// ser editados aqui.
//
// O arquivo tem: 12 bytes do vetor inicial do AES-GCM, e cifrado: 4 bytes com o tamanho do
// JSON das formas, o JSON e a imagem WebP.

const VERSAO_ARQUIVO = 1; // aumente quando o arquivo .bin for refeito

export const TIPOS = {
  defesa: { nome: 'Defesa', cor: '#a9bdd6' },
  nobreza: { nome: 'Nobreza', cor: '#e8bb5e' },
  cidade: { nome: 'Cidades', cor: '#8aa9ff' },
  comercio: { nome: 'Comércio e trabalho', cor: '#4fd6b8' },
  natureza: { nome: 'Natureza', cor: '#93df6c' },
  ameaca: { nome: 'Ameaças', cor: '#ff6159' },
  territorio: { nome: 'Reinos e territórios', cor: '#c88dff' },
  outro: { nome: 'Outros', cor: '#eadcbc' },
};
const tipoDe = z => TIPOS[z.tipo] ? z.tipo : 'outro';
// A zona 18 (Wynna) tem o nome escrito grande no meio do mapa, no lugar do rótulo pequeno.
const ZONA_DO_TITULO = '18';
export const nomeDaZona = z => z.nome || 'Sem nome no mapa';

const deBase64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

async function abrirArquivo(mapa) {
  const resposta = await fetch(`${mapa.arquivo}?v=${VERSAO_ARQUIVO}`);
  if (!resposta.ok) throw new Error(`arquivo do mapa (${resposta.status})`);
  const bruto = new Uint8Array(await resposta.arrayBuffer());
  const chave = await crypto.subtle.importKey('raw', deBase64(mapa.chave), 'AES-GCM', false, ['decrypt']);
  const dados = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bruto.slice(0, 12) }, chave, bruto.slice(12)));
  const n = new DataView(dados.buffer, dados.byteOffset).getUint32(0);
  const geo = JSON.parse(new TextDecoder().decode(dados.subarray(4, 4 + n)));
  const imagem = URL.createObjectURL(new Blob([dados.subarray(4 + n)], { type: 'image/webp' }));
  return { geo, imagem };
}

const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');

export function painelMapa(d, { h, s, painel, api }) {
  const mapa = d.mapas[0];
  const zonas = [...d.mapa_zonas].sort((a, b) => a.ordem - b.ordem || String(a.numero).localeCompare(b.numero));
  const porNumero = new Map(zonas.map(z => [z.numero, z]));

  const status = h('p', { class: 'mapa-status', role: 'status' });
  const palco = h('div', { class: 'mapa-palco' });
  const ficha = h('aside', { class: 'mapa-ficha', 'aria-live': 'polite' });
  const lista = h('div', { class: 'mapa-lista' });
  const filtros = new Set();       // tipos em destaque (vazio = todos)
  const camadas = { nomes: true, caminhos: true, fronteira: true };

  const chip = (rotulo, cor, ativo, aoClicar, dica) => h('button', {
    type: 'button', class: 'chip mapa-chip', 'aria-pressed': String(ativo), title: dica, style: cor ? `--cor:${cor}` : null,
    onclick: e => { const b = e.currentTarget; b.setAttribute('aria-pressed', String(aoClicar() !== false)); },
  }, cor && h('span', { class: 'mapa-bolinha', 'aria-hidden': 'true' }), rotulo);

  const tiposUsados = Object.keys(TIPOS).filter(t => zonas.some(z => tipoDe(z) === t));
  const legenda = h('div', { class: 'mapa-legenda' },
    h('div', { class: 'mapa-legenda-tipos', role: 'group', 'aria-label': 'Destacar um tipo de zona' },
      tiposUsados.map(t => chip(TIPOS[t].nome, TIPOS[t].cor, false, () => {
        filtros.has(t) ? filtros.delete(t) : filtros.add(t);
        pintar(); return filtros.has(t);
      }, `Destacar: ${TIPOS[t].nome}`))),
    h('div', { class: 'mapa-legenda-camadas', role: 'group', 'aria-label': 'O que aparece no mapa' },
      chip('Nomes', null, true, () => { camadas.nomes = !camadas.nomes; pintar(); return camadas.nomes; }, 'Mostrar os nomes das zonas'),
      chip('Caminhos', null, true, () => { camadas.caminhos = !camadas.caminhos; pintar(); return camadas.caminhos; }, 'As duas linhas brancas pontilhadas'),
      chip('Fronteira', null, true, () => { camadas.fronteira = !camadas.fronteira; pintar(); return camadas.fronteira; }, 'A linha rosa entre Wynna e Bielefeld')));

  const secao = painel('mapa', mapa?.nome ? `Mapa · ${mapa.nome}` : 'Mapa',
    'Toque ou passe o mouse numa zona para ver o que se sabe dela. Arraste para andar, use a roda ou dois dedos para aproximar.',
    legenda, h('div', { class: 'mapa-area' }, palco, ficha), status, lista);

  let pronto = null;
  let svg, vb, W, H, selecionada = null, sobre = null, dica, titulo;
  const caminhos = new Map(), nomes = new Map(), caixas = new Map();

  secao.carregar = () => {
    if (pronto) return pronto;
    if (!mapa) { status.textContent = 'Nenhum mapa cadastrado ainda.'; return (pronto = Promise.resolve()); }
    status.textContent = 'Abrindo o mapa…';
    pronto = abrirArquivo(mapa).then(({ geo, imagem }) => {
      status.textContent = '';
      montar(geo, imagem);
    }).catch(erro => {
      console.error(erro);
      status.textContent = 'Não consegui abrir o mapa. Atualize a página e tente de novo.';
      pronto = null;
    });
    return pronto;
  };

  // #mapa/27: abre a zona 27 (vem do cartão em Lugares).
  secao.focar = (numero, animar = true) => {
    if (!svg) return;
    const z = porNumero.get(String(numero).padStart(2, '0')) || porNumero.get(String(numero));
    if (z) { selecionar(z); aproximar(z, animar); }
  };

  function montar(geo, imagem) {
    W = geo.largura; H = geo.altura;
    vb = { x: 0, y: 0, w: W, h: H };
    const defs = s('defs', null,
      s('pattern', { id: 'mapa-listras', width: 14, height: 14, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(40)' },
        s('rect', { width: 14, height: 14, fill: TIPOS.ameaca.cor, 'fill-opacity': '.12' }),
        s('rect', { width: 5, height: 14, fill: TIPOS.ameaca.cor, 'fill-opacity': '.55' })));
    const grupoZonas = s('g', { class: 'mapa-zonas' });
    const grupoNomes = s('g', { class: 'mapa-nomes', 'aria-hidden': 'true' });
    // As zonas pequenas (01, 02) vão por último, para ficar por cima das vizinhas.
    const ordem = Object.keys(geo.zonas).sort((a, b) => (geo.zonas[a].manual ? 1 : 0) - (geo.zonas[b].manual ? 1 : 0) || a.localeCompare(b));
    for (const numero of ordem) {
      const z = porNumero.get(numero);
      if (!z) continue;
      const forma = geo.zonas[numero];
      const p = s('path', { d: forma.d, class: `mapa-zona tipo-${tipoDe(z)}`, 'data-zona': numero, style: `--cor:${TIPOS[tipoDe(z)].cor}` });
      caminhos.set(numero, p);
      grupoZonas.append(p);
      const [x, y] = forma.rotulo;
      const t = s('text', { x, y, class: `tipo-${tipoDe(z)}`, style: `--cor:${TIPOS[tipoDe(z)].cor}` }, nomeDaZona(z));
      if (numero === ZONA_DO_TITULO && geo.wynna) continue; // o nome dela é o título grande
      nomes.set(numero, t);
      grupoNomes.append(t);
    }
    const linhas = s('g', { class: 'mapa-linhas', 'aria-hidden': 'true' },
      ['oeste', 'leste'].filter(k => geo.linhas[k]).map(k => s('path', { d: geo.linhas[k], class: 'mapa-caminho' })),
      geo.linhas.fronteira && s('path', { d: geo.linhas.fronteira, class: 'mapa-fronteira' }));
    titulo = geo.wynna && s('text', { x: geo.wynna[0], y: geo.wynna[1], class: 'mapa-titulo' }, porNumero.get(ZONA_DO_TITULO)?.nome || '');
    svg = s('svg', { class: 'mapa-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Mapa de ${mapa.nome || 'Malkaria'} com ${zonas.length} zonas` },
      defs, s('image', { href: imagem, x: 0, y: 0, width: W, height: H, preserveAspectRatio: 'none' }),
      grupoZonas, linhas, titulo, grupoNomes);
    dica = h('div', { class: 'mapa-dica', hidden: true });
    const botao = (rotulo, dicaTexto, acao) => h('button', { type: 'button', class: 'mapa-botao', 'aria-label': dicaTexto, title: dicaTexto, onclick: acao }, rotulo);
    const controles = h('div', { class: 'mapa-controles' },
      botao('+', 'Aproximar', () => zoom(1 / 1.6)),
      botao('−', 'Afastar', () => zoom(1.6)),
      botao('⤢', 'Ver o mapa todo', () => irPara({ x: 0, y: 0, w: W, h: H })));
    palco.style.aspectRatio = `${W} / ${H}`;
    palco.replaceChildren(svg, controles, dica);
    for (const [numero, p] of caminhos) caixas.set(numero, p.getBBox());
    ligarGestos();
    new ResizeObserver(atualizarEscala).observe(svg);
    montarLista();
    mostrarFicha(null);
    aplicarVista();
    pintar();
  }

  // ---------- Vista (aproximar, andar) ----------

  const limitar = v => {
    const w = Math.min(W, Math.max(W / 10, v.w));
    const h2 = w * H / W;
    return { w, h: h2, x: Math.min(W - w, Math.max(0, v.x)), y: Math.min(H - h2, Math.max(0, v.y)) };
  };
  function aplicarVista() {
    svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    atualizarEscala();
  }
  // Unidades do mapa por pixel de tela: o texto e as linhas ficam do mesmo tamanho em qualquer zoom.
  function atualizarEscala() {
    const largura = svg.clientWidth || svg.getBoundingClientRect().width;
    if (!largura) return;
    const k = vb.w / largura;
    svg.style.setProperty('--k', k);
    for (const [numero, t] of nomes) {
      const caixa = caixas.get(numero);
      // Nome só aparece quando a zona tem espaço na tela (ou está escolhida).
      // Zona sem nome não ganha rótulo no mapa (o número aparece ao passar o mouse e na ficha).
      const cabe = porNumero.get(numero)?.nome && caixa && caixa.width / k > Math.min(110, t.textContent.length * 6.2) && caixa.height / k > 16;
      t.classList.toggle('some', !cabe && numero !== selecionada?.numero);
    }
  }
  let animacao = 0;
  function irPara(alvo, animar = true) {
    alvo = limitar(alvo);
    cancelAnimationFrame(animacao);
    if (!animar || poucoMovimento.matches) { vb = alvo; aplicarVista(); return; }
    const de = { ...vb }, inicio = performance.now(), dur = 480;
    const passo = agora => {
      const t = Math.min(1, (agora - inicio) / dur), e = 1 - Math.pow(1 - t, 3);
      vb = { x: de.x + (alvo.x - de.x) * e, y: de.y + (alvo.y - de.y) * e, w: de.w + (alvo.w - de.w) * e, h: de.h + (alvo.h - de.h) * e };
      aplicarVista();
      if (t < 1) animacao = requestAnimationFrame(passo);
    };
    animacao = requestAnimationFrame(passo);
  }
  const noMapa = (cx, cy) => {
    const r = svg.getBoundingClientRect();
    return { x: vb.x + (cx - r.left) / r.width * vb.w, y: vb.y + (cy - r.top) / r.height * vb.h, r };
  };
  function zoom(fator, cx, cy, animar = true) {
    const r = svg.getBoundingClientRect();
    const p = noMapa(cx ?? r.left + r.width / 2, cy ?? r.top + r.height / 2);
    const w = Math.min(W, Math.max(W / 10, vb.w * fator));
    const fx = (p.x - vb.x) / vb.w, fy = (p.y - vb.y) / vb.h;
    irPara({ w, h: w * H / W, x: p.x - fx * w, y: p.y - fy * w * H / W }, animar);
  }
  function aproximar(z, animar = true) {
    const c = caixas.get(z.numero);
    if (!c) return;
    const w = Math.max(c.width * 1.9, (c.height * 1.9) * W / H, W / 7);
    irPara({ w, h: w * H / W, x: c.x + c.width / 2 - w / 2, y: c.y + c.height / 2 - (w * H / W) / 2 }, animar);
  }

  function ligarGestos() {
    const toques = new Map();
    let inicio = null;
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      cancelAnimationFrame(animacao);
      zoom(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e.clientX, e.clientY, false);
    }, { passive: false });
    svg.addEventListener('dblclick', e => zoom(1 / 2, e.clientX, e.clientY));
    svg.addEventListener('pointerdown', e => {
      if (e.button) return;
      try { svg.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      cancelAnimationFrame(animacao);
      inicio = { vb: { ...vb }, toques: new Map([...toques].map(([k, v]) => [k, { ...v }])), andou: 0,
        zona: toques.size === 1 ? e.target.closest?.('[data-zona]')?.dataset.zona : null };
    });
    svg.addEventListener('pointermove', e => {
      if (!toques.has(e.pointerId)) { if (e.pointerType === 'mouse') passar(e); return; }
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const r = svg.getBoundingClientRect();
      const escala = inicio.vb.w / r.width;
      if (toques.size === 1 && inicio.toques.size === 1) {
        const [a] = toques.values(), [a0] = inicio.toques.values();
        inicio.andou = Math.max(inicio.andou, Math.hypot(a.x - a0.x, a.y - a0.y));
        if (inicio.andou < 5) return;
        svg.classList.add('arrastando');
        esconderDica();
        vb = limitar({ ...inicio.vb, x: inicio.vb.x - (a.x - a0.x) * escala, y: inicio.vb.y - (a.y - a0.y) * escala });
        aplicarVista();
      } else if (toques.size === 2) {
        const [a, b] = toques.values();
        const ant = [...inicio.toques.values()];
        if (ant.length !== 2) { inicio = { ...inicio, vb: { ...vb }, toques: new Map([...toques].map(([k, v]) => [k, { ...v }])) }; return; }
        inicio.andou = 99;
        const d0 = Math.hypot(ant[0].x - ant[1].x, ant[0].y - ant[1].y), d1 = Math.hypot(a.x - b.x, a.y - b.y);
        const m0 = { x: (ant[0].x + ant[1].x) / 2, y: (ant[0].y + ant[1].y) / 2 }, m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const w = Math.min(W, Math.max(W / 10, inicio.vb.w * d0 / Math.max(d1, 1)));
        const px = inicio.vb.x + (m0.x - r.left) * escala, py = inicio.vb.y + (m0.y - r.top) * escala;
        const k = w / r.width;
        vb = limitar({ w, h: w * H / W, x: px - (m1.x - r.left) * k, y: py - (m1.y - r.top) * k });
        aplicarVista();
      }
    });
    const soltar = e => {
      if (!toques.has(e.pointerId)) return;
      toques.delete(e.pointerId);
      svg.classList.remove('arrastando');
      if (!toques.size && inicio && inicio.andou < 5 && e.type === 'pointerup') {
        const z = inicio.zona && porNumero.get(inicio.zona);
        if (z) selecionar(z === selecionada ? null : z); else selecionar(null);
      }
      if (toques.size === 1) inicio = { vb: { ...vb }, toques: new Map([...toques].map(([k, v]) => [k, { ...v }])), andou: 99 };
    };
    svg.addEventListener('pointerup', soltar);
    svg.addEventListener('pointercancel', soltar);
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { marcarSobre(null); esconderDica(); } });
  }

  // ---------- Zonas ----------

  function passar(e) {
    const numero = e.target.closest?.('[data-zona]')?.dataset.zona;
    const z = numero ? porNumero.get(numero) : null;
    marcarSobre(z);
    if (!z) return esconderDica();
    const r = palco.getBoundingClientRect();
    dica.hidden = false;
    dica.replaceChildren(h('span', { class: 'mapa-dica-numero' }, `#${z.numero}`), ' ', nomeDaZona(z));
    dica.style.setProperty('--cor', TIPOS[tipoDe(z)].cor);
    dica.style.transform = `translate(${Math.min(e.clientX - r.left + 14, r.width - dica.offsetWidth - 6)}px, ${Math.max(6, e.clientY - r.top - 34)}px)`;
  }
  const esconderDica = () => { if (dica) dica.hidden = true; };
  function marcarSobre(z) {
    if (sobre === z) return;
    if (sobre) caminhos.get(sobre.numero)?.classList.remove('sobre');
    sobre = z;
    if (z) {
      const p = caminhos.get(z.numero);
      p?.classList.add('sobre');
      // traz para cima, para a borda acesa não ficar escondida atrás das vizinhas
      if (p && !p.classList.contains('escolhida')) p.parentNode.append(p);
      const escolhida = selecionada && caminhos.get(selecionada.numero);
      if (escolhida) escolhida.parentNode.append(escolhida);
    }
  }

  function selecionar(z) {
    if (selecionada) caminhos.get(selecionada.numero)?.classList.remove('escolhida');
    selecionada = z;
    svg?.classList.toggle('com-escolha', !!z);
    if (z) {
      const p = caminhos.get(z.numero);
      p?.classList.add('escolhida');
      p?.parentNode.append(p);
    }
    for (const b of lista.querySelectorAll('[data-zona]')) b.setAttribute('aria-pressed', String(b.dataset.zona === z?.numero));
    mostrarFicha(z);
    atualizarEscala();
  }

  function pintar() {
    if (!svg) return;
    for (const z of zonas) {
      const apagada = filtros.size > 0 && !filtros.has(tipoDe(z));
      caminhos.get(z.numero)?.classList.toggle('apagada', apagada);
      nomes.get(z.numero)?.classList.toggle('apagada', apagada);
    }
    svg.classList.toggle('sem-nomes', !camadas.nomes);
    svg.classList.toggle('sem-caminhos', !camadas.caminhos);
    svg.classList.toggle('sem-fronteira', !camadas.fronteira);
  }

  function redesenharZona(z) {
    const cor = TIPOS[tipoDe(z)].cor;
    const p = caminhos.get(z.numero), t = nomes.get(z.numero);
    for (const el of [p, t]) {
      if (!el) continue;
      el.setAttribute('class', el.getAttribute('class').replace(/tipo-\w+/, `tipo-${tipoDe(z)}`));
      el.style.setProperty('--cor', cor);
    }
    if (t) t.textContent = nomeDaZona(z);
    if (titulo && z.numero === ZONA_DO_TITULO) titulo.textContent = z.nome || '';
    montarLista();
    pintar();
    atualizarEscala();
  }

  function mostrarFicha(z, editando = false) {
    if (!z) {
      ficha.replaceChildren(
        h('p', { class: 'mapa-ficha-vazia' }, 'Escolha uma zona no mapa ou na lista abaixo.'),
        h('p', { class: 'mapa-ficha-conta' }, `${zonas.length} zonas em ${tiposUsados.length} tipos.`));
      return;
    }
    const tipo = TIPOS[tipoDe(z)];
    const lugar = z.lugar_id && d.lugares.find(l => Number(l.id) === Number(z.lugar_id));
    if (editando) {
      const nome = h('input', { type: 'text', class: 'mapa-campo', value: z.nome || '', placeholder: 'Sem nome no mapa', 'aria-label': 'Nome da zona' });
      const sel = h('select', { class: 'mapa-campo', 'aria-label': 'Tipo da zona' },
        Object.entries(TIPOS).map(([k, t]) => h('option', { value: k, selected: k === tipoDe(z) }, t.nome)));
      const texto = h('textarea', { class: 'mapa-campo', rows: 5, 'aria-label': 'Anotações sobre a zona', placeholder: 'O que se sabe desta zona' });
      texto.value = z.descricao || '';
      const aviso = h('p', { class: 'mapa-aviso', role: 'status' });
      const salvar = h('button', { type: 'submit', class: 'mapa-salvar' }, 'Salvar');
      ficha.replaceChildren(h('form', { class: 'mapa-form', onsubmit: async e => {
        e.preventDefault();
        const campos = { nome: nome.value.trim() || null, tipo: sel.value, descricao: texto.value.trim() || null, atualizado_em: new Date().toISOString() };
        salvar.disabled = true; aviso.textContent = 'Salvando…';
        try {
          await api.mudar(z.id, campos);
          Object.assign(z, campos);
          redesenharZona(z);
          mostrarFicha(z);
        } catch (erro) {
          salvar.disabled = false;
          aviso.textContent = 'Não consegui salvar: ' + erro.message;
        }
      } },
        h('p', { class: 'mapa-ficha-numero' }, `Zona ${z.numero}`),
        h('label', null, h('span', null, 'Nome'), nome),
        h('label', null, h('span', null, 'Tipo'), sel),
        h('label', null, h('span', null, 'Anotações'), texto),
        h('div', { class: 'mapa-ficha-acoes' }, salvar,
          h('button', { type: 'button', class: 'discreto', onclick: () => mostrarFicha(z) }, 'Cancelar')),
        aviso));
      nome.focus();
      return;
    }
    // replaceChildren escreveria "null" na tela: os itens que faltam saem antes.
    ficha.replaceChildren(...[
      h('p', { class: 'mapa-ficha-numero', style: `--cor:${tipo.cor}` }, h('span', { class: 'mapa-bolinha', 'aria-hidden': 'true' }), `Zona ${z.numero} · ${tipo.nome}`),
      h('h3', null, z.nome || h('span', { class: 'mapa-sem-nome' }, 'Sem nome no mapa')),
      z.descricao ? h('p', null, z.descricao) : h('p', { class: 'mapa-ficha-vazia' }, 'Nada anotado sobre esta zona ainda.'),
      lugar && h('a', { class: 'mapa-lugar', href: `#lugares/${Number(lugar.id)}` }, `Em Lugares: ${lugar.nome} →`),
      h('div', { class: 'mapa-ficha-acoes' },
        h('button', { type: 'button', class: 'discreto', onclick: () => aproximar(z) }, 'Aproximar'),
        api && h('button', { type: 'button', class: 'discreto', onclick: () => mostrarFicha(z, true) }, 'Editar'),
        h('button', { type: 'button', class: 'discreto', onclick: () => selecionar(null) }, 'Fechar')),
    ].filter(Boolean));
  }

  function montarLista() {
    const grupos = Object.keys(TIPOS).map(t => [t, zonas.filter(z => tipoDe(z) === t)]).filter(([, l]) => l.length);
    lista.replaceChildren(h('h3', { class: 'grupo' }, 'Todas as zonas'),
      h('div', { class: 'mapa-grupos' }, grupos.map(([t, l]) => h('section', { class: 'mapa-grupo', style: `--cor:${TIPOS[t].cor}` },
        h('h4', null, h('span', { class: 'mapa-bolinha', 'aria-hidden': 'true' }), TIPOS[t].nome),
        h('ul', null, l.map(z => h('li', null, h('button', {
          type: 'button', 'data-zona': z.numero, 'aria-pressed': String(z === selecionada),
          onclick: () => { selecionar(z); aproximar(z); palco.scrollIntoView({ block: 'nearest', behavior: poucoMovimento.matches ? 'auto' : 'smooth' }); },
        }, h('span', { class: 'mapa-lista-numero' }, z.numero), nomeDaZona(z)))))))));
  }

  return secao;
}
