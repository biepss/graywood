// Aba Jornais: os jornais do mundo que o usuário fotografa. Cada jornal tem as fotos das páginas (balde
// "fotos", pasta jornais/) e, ao lado, a transcrição que o usuário escreve (tabela jornais). A transcrição
// é o que o Claude consulta quando precisa do que saiu nos jornais.
// Rotas: #jornais (todos), #jornais/<id> (só o jornal, a folha animada) e #jornais/<id>/editar (a folha e, ao lado,
// as informações para mudar; v130, pedido do usuário). O que se escreve salva sozinho, pouco depois de parar.
// Clicar na página aproxima (e arrastar anda por ela). Todo texto vindo do banco entra como texto puro.

import { perguntar } from './pergunta.js?v=130';

const ESPERA = 1200; // tempo parado de escrever até salvar (ms)

// api: { carregar, criar, mudar, remover, enviarPagina(arquivo) -> caminho, apagarPagina(caminho),
//        enderecos(caminhos) -> Map(caminho -> endereço) }. Sem api, só mostra.
// hoje(): { ano, mes, dia } da história, para a data de um jornal novo. Devolve o painel, com .abrir(alvo) e .sair().
export function painelJornais({ h, painel, lista, api, MESES, hoje }) {
  const pode = !!api;
  let jornais = [...(lista || [])];
  const enderecos = new Map();   // caminho da página -> endereço assinado (vale 12 horas)
  let abertoId = null;
  let leituraAtual = null;       // { j, el, mostrarPagina, sair, novasPaginas }
  let ocupado = false;

  const numero = v => (v == null || v === '' ? null : Number(v));
  const paginasDe = j => (Array.isArray(j.paginas) ? j.paginas.filter(p => typeof p === 'string' && p) : []);
  const nomeMes = m => MESES[m - 1]?.[0] || `mês ${m}`;
  function dataDe(j) {
    const ano = j.ano != null ? ` de ${j.ano}` : '';
    if (j.dia && j.mes) return `${j.dia} de ${nomeMes(j.mes)}${ano}`;
    if (j.mes) return `${nomeMes(j.mes)}${ano}`;
    if (j.ano != null) return String(j.ano);
    return 'Sem data';
  }
  // Os mais novos na história primeiro; os sem data no fim.
  const emOrdem = () => [...jornais].sort((a, b) => (a.ano == null) - (b.ano == null)
    || (numero(b.ano) || 0) - (numero(a.ano) || 0) || (numero(b.mes) || 0) - (numero(a.mes) || 0)
    || (numero(b.dia) || 0) - (numero(a.dia) || 0) || b.id - a.id);
  const explicar = erro => (/decod|could not be|InvalidState/i.test(erro?.message || '')
    ? 'não consegui ler essa imagem (use JPG, PNG ou WEBP)' : erro?.message || 'erro');

  const status = h('p', { class: 'jr-status', role: 'status' });
  let avisadoEm = 0;
  const avisar = texto => { status.textContent = texto; avisadoEm = Date.now(); };

  // ---- os endereços das imagens (o balde é privado: cada foto ganha um endereço que vale 12 horas) ----
  async function buscarEnderecos(caminhos) {
    const faltam = [...new Set(caminhos)].filter(c => !enderecos.has(c));
    if (!faltam.length || !api?.enderecos) return;
    for (const [c, u] of await api.enderecos(faltam)) enderecos.set(c, u);
  }
  let pedido = null;
  function carregarEnderecos() {
    if (pedido) return pedido;
    const faltam = jornais.flatMap(paginasDe).filter(c => !enderecos.has(c));
    if (!faltam.length) return null;
    pedido = buscarEnderecos(faltam)
      .then(() => { if (!banca.hidden) desenharBanca(); leituraAtual?.mostrarPagina(); },
        erro => avisar('Não consegui carregar as imagens: ' + erro.message))
      .finally(() => { pedido = null; });
    return pedido;
  }

  // ---- mandar imagens: um jornal novo, ou páginas a mais num jornal ----
  const entrada = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'esconder', tabindex: '-1', 'aria-hidden': 'true' });
  let destino = null; // 'novo' ou o id do jornal que recebe as páginas
  entrada.addEventListener('change', () => {
    const arquivos = [...entrada.files];
    entrada.value = '';
    if (arquivos.length) receber(arquivos);
  });
  function escolherImagens(para) {
    if (ocupado || !pode) return;
    destino = para;
    entrada.click();
  }

  async function receber(arquivos) {
    ocupado = true;
    const caminhos = [];
    let ligadas = false;
    try {
      for (const [i, arquivo] of arquivos.entries()) {
        avisar(arquivos.length > 1 ? `Enviando a imagem ${i + 1} de ${arquivos.length}…` : 'Enviando a imagem…');
        caminhos.push(await api.enviarPagina(arquivo));
      }
      if (destino === 'novo') {
        const d = hoje?.() || null;
        const linha = await api.criar({ titulo: '', paginas: caminhos, ...(d ? { ano: d.ano, mes: d.mes, dia: d.dia } : {}) });
        ligadas = true;
        jornais.push(linha);
        await buscarEnderecos(caminhos).catch(() => {});
        avisar('Jornal guardado. Dê um nome e escreva a transcrição ao lado.');
        ocupado = false;
        location.hash = `#jornais/${linha.id}/editar`;
        return;
      }
      const j = jornais.find(x => x.id === destino);
      if (!j) throw new Error('o jornal não existe mais');
      const novas = [...paginasDe(j), ...caminhos];
      await api.mudar(j.id, { paginas: novas });
      ligadas = true;
      j.paginas = novas;
      await buscarEnderecos(caminhos).catch(() => {});
      leituraAtual?.j === j && leituraAtual.novasPaginas(novas.length - caminhos.length);
      avisar(caminhos.length > 1 ? `${caminhos.length} páginas a mais.` : 'Página a mais.');
    } catch (erro) {
      // Imagens que subiram mas não ficaram em nenhum jornal são apagadas de novo.
      if (!ligadas) for (const c of caminhos) api.apagarPagina(c).catch(() => {});
      avisar('Não deu certo: ' + explicar(erro));
    }
    ocupado = false;
  }

  // ---- todos os jornais ----
  const banca = h('div', { class: 'jr-banca' });
  function cartao(j) {
    const pags = paginasDe(j);
    const capa = pags[0] && enderecos.get(pags[0]);
    const transcrito = !!j.transcricao?.trim();
    // O cartão abre só o jornal; embaixo dele, "editar" abre o jornal com as informações ao lado.
    return h('div', { class: 'jr-cartao-caixa' }, h('a', { class: 'jr-cartao', href: `#jornais/${j.id}` },
      h('div', { class: 'jr-capa' }, capa
        ? h('img', { src: capa, alt: '', loading: 'lazy', decoding: 'async' })
        : h('span', { class: 'jr-sem-capa' }, pags.length ? 'Carregando…' : 'Sem imagem')),
      h('div', { class: 'jr-cartao-corpo' },
        h('h3', null, j.titulo || 'Sem título'),
        h('p', { class: 'jr-data' }, dataDe(j)),
        h('p', { class: 'jr-marcas' },
          h('span', null, pags.length === 1 ? '1 página' : `${pags.length} páginas`),
          h('span', { class: transcrito ? 'jr-ok' : 'jr-falta' }, transcrito ? 'Transcrito' : 'Sem transcrição')))),
      h('a', { class: 'jr-editar', href: `#jornais/${j.id}/editar` }, pode ? 'editar' : 'informações'));
  }
  function desenharBanca() {
    const ordem = emOrdem();
    banca.replaceChildren(...(ordem.length ? ordem.map(cartao)
      : [h('p', { class: 'jr-nada' }, pode ? 'Nenhum jornal ainda. Use "+ Novo jornal" para mandar as fotos das páginas.' : 'Nenhum jornal ainda.')]));
  }

  // ---- um jornal aberto ----
  // Sem editar: só o jornal, uma folha viva (chega pousando, respira com um vento leve, a luz de vela passa por ela e
  // a poeira flutua na frente; a mesma animação para todos). Editando: a página de um lado, as informações do outro.
  function montarLeitura(j, editar) {
    let atual = 0;
    let perto = false;

    // A página. Clicar aproxima no ponto clicado; arrastar com o mouse anda pela página.
    const img = h('img', { alt: '', decoding: 'async', draggable: 'false' });
    const viva = h('div', { class: 'jr-viva' }, img,
      !editar && h('span', { class: 'jr-luz', 'aria-hidden': 'true' }),
      !editar && h('span', { class: 'jr-grao-papel', 'aria-hidden': 'true' }));
    const papel = h('div', { class: 'jr-papel' }, viva,
      !editar && Array.from({ length: 9 }, (_, i) => h('span', { class: 'jr-poeira', style: `--i: ${i}`, 'aria-hidden': 'true' })));
    const vista = h('div', { class: 'jr-vista', tabindex: '0', role: 'button', 'aria-label': 'Página do jornal: clique para aproximar ou afastar' }, papel);
    // a folha chega pousando toda vez que uma página aparece (ao abrir o jornal ou trocar de página)
    if (!editar) img.addEventListener('load', () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !papel.animate) return;
      papel.animate([
        { opacity: 0, transform: 'translateY(34px) rotateX(16deg) rotateZ(-1.5deg) scale(.94)', filter: 'blur(5px) brightness(.55)' },
        { opacity: 1, transform: 'translateY(-4px) rotateX(-2deg) rotateZ(.3deg) scale(1.005)', filter: 'blur(0) brightness(1.05)', offset: .7 },
        { opacity: 1, transform: 'none', filter: 'none' }],
      { duration: 1250, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    });
    const semPagina = h('p', { class: 'jr-sem-pagina' }, 'Nenhuma página ainda.');
    const abas = h('div', { class: 'jr-paginas', 'aria-label': 'Páginas' });
    const real = h('a', { class: 'jr-real', target: '_blank', rel: 'noopener' }, 'Abrir em tamanho real');
    const tirar = pode && editar && h('button', { type: 'button', class: 'discreto', onclick: () => tirarPagina() }, 'Tirar esta página');
    const mais = pode && editar && h('button', { type: 'button', class: 'discreto', onclick: () => escolherImagens(j.id) }, '+ Página');

    // cx, cy: o ponto clicado na tela. Aproxima mantendo esse ponto da página embaixo do dedo.
    function aproximar(cx, cy) {
      const r = img.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const fx = Math.min(1, Math.max(0, (cx - r.left) / r.width)), fy = Math.min(1, Math.max(0, (cy - r.top) / r.height));
      const v = vista.getBoundingClientRect(), px = cx - v.left, py = cy - v.top;
      perto = !perto;
      vista.classList.toggle('perto', perto);
      const n = img.getBoundingClientRect();
      vista.scrollLeft += n.left - v.left + fx * n.width - px;
      vista.scrollTop += n.top - v.top + fy * n.height - py;
    }
    let arrasto = null, engolir = false;
    vista.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      arrasto = { x: e.clientX, y: e.clientY, sl: vista.scrollLeft, st: vista.scrollTop, moveu: false, id: e.pointerId };
    });
    vista.addEventListener('pointermove', e => {
      if (!arrasto) return;
      const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
      if (!arrasto.moveu && Math.hypot(dx, dy) > 5) {
        arrasto.moveu = true;
        vista.classList.add('arrastando');
        try { vista.setPointerCapture(arrasto.id); } catch { /* o ponteiro já saiu */ }
      }
      if (arrasto.moveu) { vista.scrollLeft = arrasto.sl - dx; vista.scrollTop = arrasto.st - dy; }
    });
    const soltar = () => { if (arrasto?.moveu) engolir = true; arrasto = null; vista.classList.remove('arrastando'); };
    vista.addEventListener('pointerup', soltar);
    vista.addEventListener('pointercancel', soltar);
    vista.addEventListener('click', e => {
      if (engolir) { engolir = false; return; }
      if (!img.getAttribute('src')) return;
      aproximar(e.clientX, e.clientY);
    });
    vista.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const r = vista.getBoundingClientRect();
      aproximar(r.left + vista.clientWidth / 2, r.top + vista.clientHeight / 2);
    });

    function mostrarPagina() {
      const pags = paginasDe(j);
      atual = Math.max(0, Math.min(atual, pags.length - 1));
      const caminho = pags[atual];
      const url = caminho && enderecos.get(caminho);
      vista.hidden = !pags.length;
      semPagina.hidden = !!pags.length;
      if (url) { if (img.getAttribute('src') !== url) img.src = url; } else img.removeAttribute('src');
      img.alt = pags.length ? `Página ${atual + 1} do jornal${j.titulo ? ` ${j.titulo}` : ''}` : '';
      vista.classList.toggle('carregando', !!caminho && !url);
      real.hidden = !url;
      if (url) real.href = url;
      if (tirar) tirar.hidden = !pags.length;
      abas.hidden = pags.length < 2;
      abas.replaceChildren(...pags.map((_, i) => h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(i === atual), 'aria-label': `Página ${i + 1}`,
        onclick: () => { atual = i; perto = false; vista.classList.remove('perto'); vista.scrollTo(0, 0); mostrarPagina(); },
      }, String(i + 1))));
    }
    function novasPaginas(primeira) {
      atual = primeira;
      perto = false;
      vista.classList.remove('perto');
      vista.scrollTo(0, 0);
      mostrarPagina();
    }
    async function tirarPagina() {
      const pags = paginasDe(j);
      const caminho = pags[atual];
      if (!caminho || ocupado) return;
      if (!(await perguntar({
        titulo: `Tirar a página ${atual + 1}?`,
        texto: 'A foto sai do jornal. A transcrição continua como está.',
        sim: 'Tirar', perigo: true, irreversivel: true,
      }))) return;
      const novas = pags.filter((_, i) => i !== atual);
      try { await api.mudar(j.id, { paginas: novas }); }
      catch (erro) { avisar('Não tirei: ' + erro.message); return; }
      j.paginas = novas;
      api.apagarPagina(caminho).catch(() => {});
      enderecos.delete(caminho);
      novasPaginas(Math.min(atual, novas.length - 1));
      avisar('Página tirada.');
    }

    // A transcrição e os dados do jornal, numa folha de papel ao lado.
    const travar = pode ? null : true;
    const titulo = h('input', { type: 'text', maxlength: 200, autocomplete: 'off', placeholder: 'O nome do jornal ou a manchete', readonly: travar });
    const dia = h('input', { type: 'number', min: 1, max: 30, inputmode: 'numeric', class: 'jr-dia', placeholder: 'Dia', 'aria-label': 'Dia', readonly: travar });
    const mes = h('select', { 'aria-label': 'Mês', disabled: travar }, h('option', { value: '' }, 'Mês'), MESES.map(([nome], i) => h('option', { value: i + 1 }, nome)));
    const ano = h('input', { type: 'number', inputmode: 'numeric', class: 'jr-ano', placeholder: 'Ano', 'aria-label': 'Ano', readonly: travar });
    const transcricao = h('textarea', { class: 'jr-transcricao', spellcheck: 'true', placeholder: 'Escreva aqui o que está escrito no jornal…', 'aria-label': 'Transcrição', readonly: travar });
    const notas = h('textarea', { class: 'jr-notas', rows: 3, placeholder: 'Anotações suas (se quiser)', 'aria-label': 'Anotações', readonly: travar });
    titulo.value = j.titulo || '';
    dia.value = j.dia ?? '';
    mes.value = j.mes ? String(j.mes) : '';
    ano.value = j.ano ?? '';
    transcricao.value = j.transcricao || '';
    notas.value = j.notas || '';
    const salvo = h('span', { class: 'jr-salvo', role: 'status' });
    const marcar = (texto, erro = false) => { salvo.textContent = texto; salvo.classList.toggle('erro', erro); };

    function lerCampos() {
      const c = {
        titulo: titulo.value.trim(),
        mes: mes.value ? Number(mes.value) : null,
        transcricao: transcricao.value.replace(/\s+$/, '') || null,
        notas: notas.value.trim() || null,
      };
      const d = dia.value.trim(), a = ano.value.trim();
      if (d === '') c.dia = null;
      else if (!Number.isInteger(Number(d)) || Number(d) < 1 || Number(d) > 30) return { erro: 'O dia vai de 1 a 30.' };
      else c.dia = Number(d);
      if (a === '') c.ano = null;
      else if (!Number.isInteger(Number(a))) return { erro: 'O ano precisa ser um número inteiro.' };
      else c.ano = Number(a);
      return { c };
    }
    let espera = null, salvando = null, deNovo = false;
    function salvar() {
      clearTimeout(espera);
      espera = null;
      if (!pode) return null;
      if (salvando) { deNovo = true; return salvando; }
      const { c, erro } = lerCampos();
      if (erro) { marcar(erro, true); return null; }
      marcar('Salvando…');
      salvando = api.mudar(j.id, c)
        .then(() => { Object.assign(j, c); marcar('Salvo'); },
          er => marcar('Não salvou: ' + er.message, true))
        .finally(() => { salvando = null; if (deNovo) { deNovo = false; salvar(); } });
      return salvando;
    }
    const mudou = () => { marcar('Escrevendo…'); clearTimeout(espera); espera = setTimeout(salvar, ESPERA); };
    if (pode) {
      for (const campo of [titulo, dia, ano, transcricao, notas]) {
        campo.addEventListener('input', mudou);
        campo.addEventListener('blur', () => { if (espera) salvar(); });
      }
      mes.addEventListener('change', salvar);
    }

    const apagar = pode && h('button', { type: 'button', class: 'discreto jr-apagar', onclick: async () => {
      if (ocupado) return;
      if (!(await perguntar({
        titulo: j.titulo ? `Apagar o jornal "${j.titulo}"?` : 'Apagar este jornal?',
        texto: 'As fotos das páginas e a transcrição saem do site.',
        sim: 'Apagar', perigo: true, irreversivel: true,
      }))) return;
      clearTimeout(espera);
      espera = null;
      try { await api.remover(j.id); }
      catch (erro) { avisar('Não apaguei: ' + erro.message); return; }
      for (const c of paginasDe(j)) { api.apagarPagina(c).catch(() => {}); enderecos.delete(c); }
      jornais = jornais.filter(x => x.id !== j.id);
      location.hash = '#jornais';
      avisar('Jornal apagado.');
    } }, 'Apagar este jornal');

    const folha = h('form', { class: 'jr-folha', novalidate: true, onsubmit: e => { e.preventDefault(); salvar(); } },
      h('label', { class: 'jr-campo' }, h('span', null, 'Jornal'), titulo),
      h('div', { class: 'jr-campo' }, h('span', null, 'Data na história'), h('div', { class: 'jr-data-campos' }, dia, mes, ano)),
      h('label', { class: 'jr-campo jr-campo-texto' }, h('span', null, 'Transcrição'), transcricao),
      h('label', { class: 'jr-campo' }, h('span', null, 'Anotações'), notas),
      h('div', { class: 'jr-folha-fim' }, salvo, apagar));
    // Ctrl+S salva na hora (em vez de salvar a página do navegador).
    folha.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); salvar(); }
    });

    const ladoPagina = h('div', { class: 'jr-lado-pagina' },
      !editar && h('div', { class: 'jr-so-cabeca' }, h('h3', null, j.titulo || 'Sem título'), h('p', { class: 'jr-data' }, dataDe(j))),
      vista, semPagina, abas,
      h('div', { class: 'jr-pag-botoes' }, mais, tirar, real),
      h('p', { class: 'jr-dica' }, 'Clique na página para aproximar; arraste para andar por ela.'));
    const el = h('div', { class: `jr-leitura${editar ? '' : ' so-jornal'}` },
      h('div', { class: 'jr-topo-leitura' }, h('a', { href: '#jornais', class: 'jr-voltar' }, '← Todos os jornais'),
        editar
          ? h('a', { href: `#jornais/${j.id}`, class: 'jr-voltar' }, 'Ver só o jornal')
          : h('a', { href: `#jornais/${j.id}/editar`, class: 'jr-voltar jr-editar-topo' }, pode ? 'Editar' : 'Informações')),
      editar ? h('div', { class: 'jr-lados' }, ladoPagina, folha) : ladoPagina);
    mostrarPagina();
    // Sair salva só o que ainda estava esperando para ser salvo.
    return { j, editar, el, mostrarPagina, novasPaginas, sair: () => (espera ? salvar() : salvando), focar:() => (j.titulo ? transcricao : titulo).focus({ preventScroll: true }) };
  }

  // ---- montagem ----
  const leitura = h('div', { class: 'jr-leitura-caixa', hidden: true });
  const topo = h('div', { class: 'jr-topo' },
    h('p', { class: 'intro' }, 'Os jornais do mundo. Cada um guarda as fotos das páginas e, ao lado, o que está escrito nelas.'),
    pode && h('button', { type: 'button', class: 'botao', onclick: () => escolherImagens('novo') }, '+ Novo jornal'));
  desenharBanca();
  const el = painel('jornais', 'Jornais', null, topo, status, banca, leitura, entrada);

  // #jornais abre a banca; #jornais/<id>, só o jornal; #jornais/<id>/editar, o jornal com as informações.
  el.abrir = (alvo, sub) => {
    const id = Number(alvo);
    const j = alvo ? jornais.find(x => x.id === id) : null;
    const editar = sub === 'editar';
    // Um aviso antigo não fica para o próximo jornal (o que acabou de ser dado, ao criar ou apagar, fica).
    if (Date.now() - avisadoEm > 1500) avisar('');
    if (leituraAtual && (leituraAtual.j !== j || leituraAtual.editar !== editar)) { leituraAtual.sair(); leituraAtual = null; abertoId = null; }
    if (j) {
      if (abertoId !== j.id) {
        abertoId = j.id;
        leituraAtual = montarLeitura(j, editar);
        leitura.replaceChildren(leituraAtual.el);
        if (editar && !j.titulo && pode) requestAnimationFrame(() => leituraAtual?.focar());
      }
      topo.hidden = banca.hidden = true;
      leitura.hidden = false;
    } else {
      leitura.hidden = true;
      leitura.replaceChildren();
      topo.hidden = banca.hidden = false;
      desenharBanca();
      if (alvo) avisar('Esse jornal não está mais aqui.');
    }
    carregarEnderecos();
  };
  // Ao sair da aba, o que estava esperando para salvar é salvo.
  el.sair = () => { leituraAtual?.sair(); };
  addEventListener('pagehide', () => leituraAtual?.sair());
  document.addEventListener('visibilitychange', () => { if (document.hidden) leituraAtual?.sair(); });
  return el;
}
