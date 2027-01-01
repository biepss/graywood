// Aba Jornais: os jornais do mundo que o usuário fotografa. Cada jornal tem as fotos das páginas (balde
// "fotos", pasta jornais/) e, ao lado, a transcrição que o usuário escreve (tabela jornais). A transcrição
// é o que o Claude consulta quando precisa do que saiu nos jornais.
// Rotas: #jornais (todos), #jornais/<id> (só o jornal, a folha animada) e #jornais/<id>/editar (a folha e, ao lado,
// as informações para mudar; v130, pedido do usuário). O que se escreve salva sozinho, pouco depois de parar.
// Clicar na página aproxima (e arrastar anda por ela). Todo texto vindo do banco entra como texto puro.
// v138 (pedido do usuário): só o jornal abre como um jornal de verdade, duas páginas lado a lado e a folha virando
// presa na dobra do meio; e dá para mandar um PDF, que vira uma imagem por página antes de subir.

import { perguntar } from './pergunta.js?v=181';

const ESPERA = 1200; // tempo parado de escrever até salvar (ms)
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const LADO_PDF = 2600;  // o lado maior de cada página tirada de um PDF (px)
const ehPdf = arquivo => arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name || '');
const esperar = ms => new Promise(r => setTimeout(r, ms));

// Abre um PDF e entrega cada página como uma imagem JPG, uma de cada vez (sem guardar todas na memória).
let pdfjsPronto = null;
async function* paginasDoPdf(arquivo) {
  pdfjsPronto ||= import(PDFJS + 'pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m; });
  const pdfjs = await pdfjsPronto.catch(erro => { pdfjsPronto = null; throw erro; });
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) }).promise;
  const base = (arquivo.name || 'jornal').replace(/\.pdf$/i, '');
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const normal = pagina.getViewport({ scale: 1 });
      const vista = pagina.getViewport({ scale: LADO_PDF / Math.max(normal.width, normal.height) });
      const tela = document.createElement('canvas');
      tela.width = Math.round(vista.width);
      tela.height = Math.round(vista.height);
      const ctx = tela.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, tela.width, tela.height);
      await pagina.render({ canvasContext: ctx, viewport: vista }).promise;
      const blob = await new Promise((ok, falha) => tela.toBlob(b => (b ? ok(b) : falha(new Error('não consegui desenhar a página'))), 'image/jpeg', 0.92));
      tela.width = tela.height = 0;
      pagina.cleanup();
      yield { arquivo: new File([blob], `${base}-p${n}.jpg`, { type: 'image/jpeg' }), n, total: doc.numPages };
    }
  } finally { doc.destroy(); }
}

// api: { carregar, criar, mudar, remover, enviarPagina(arquivo) -> caminho, apagarPagina(caminho),
//        enderecos(caminhos) -> Map(caminho -> endereço) }. Sem api, só mostra; com soLeitura, mostra com as imagens.
// hoje(): { ano, mes, dia } da história, para a data de um jornal novo. Devolve o painel, com .abrir(alvo) e .sair().
export function painelJornais({ h, painel, lista, api, MESES, hoje }) {
  const pode = !!api && !api.soLeitura;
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
    ? 'não consegui ler essa imagem (use JPG, PNG, WEBP ou PDF)'
    : /password/i.test(erro?.name + erro?.message) ? 'esse PDF tem senha'
    : /Invalid PDF|InvalidPDF/i.test(erro?.name + erro?.message) ? 'não consegui ler esse PDF'
    : /dynamically imported|Failed to fetch/i.test(erro?.message || '') ? 'não consegui carregar o leitor de PDF (veja a internet)'
    : erro?.message || 'erro');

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
  const entrada = h('input', { type: 'file', accept: 'image/*,application/pdf,.pdf', multiple: true, class: 'esconder', tabindex: '-1', 'aria-hidden': 'true' });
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
      // Um PDF vira uma imagem por página, na ordem, e cada uma sobe assim que fica pronta.
      for (const [i, arquivo] of arquivos.entries()) {
        const qual = arquivos.length > 1 ? ` (arquivo ${i + 1} de ${arquivos.length})` : '';
        if (ehPdf(arquivo)) {
          avisar(`Abrindo o PDF${qual}…`);
          for await (const p of paginasDoPdf(arquivo)) {
            avisar(`PDF${qual}: enviando a página ${p.n} de ${p.total}…`);
            caminhos.push(await api.enviarPagina(p.arquivo));
          }
        } else {
          avisar(arquivos.length > 1 ? `Enviando a imagem ${i + 1} de ${arquivos.length}…` : 'Enviando a imagem…');
          caminhos.push(await api.enviarPagina(arquivo));
        }
      }
      if (!caminhos.length) throw new Error('o PDF não tem páginas');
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
      : [h('p', { class: 'jr-nada' }, pode ? 'Nenhum jornal ainda. Use "+ Novo jornal" para mandar as fotos das páginas ou um PDF.' : 'Nenhum jornal ainda.')]));
  }

  // ---- aproximar uma página ----
  // Clicar aproxima no ponto clicado (clicar de novo afasta); arrastar com o mouse anda pela página.
  // Serve à página do "editar" e à lupa do jornal aberto.
  function fazerAproximavel(vista, img) {
    let perto = false;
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
      if (!img.getAttribute('src') || e.target.closest('button, a')) return;
      aproximar(e.clientX, e.clientY);
    });
    vista.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const r = vista.getBoundingClientRect();
      aproximar(r.left + vista.clientWidth / 2, r.top + vista.clientHeight / 2);
    });
    return { longe() { perto = false; vista.classList.remove('perto'); vista.scrollTo(0, 0); } };
  }

  // ---- só o jornal: um jornal de verdade (v138) ----
  // Duas páginas lado a lado (uma só, em tela estreita), e a folha vira presa na dobra do meio, com a sombra
  // correndo por ela. Vira pelas setas, pelas teclas ← →, pelos cantos de baixo ou arrastando para o lado.
  // Clicar no meio de uma página abre a lupa. Continua vivo como antes: chega pousando, respira, luz de vela e poeira.
  function montarLivro(j) {
    let inicio = 0;           // a primeira página que aparece (nos dois lados, sempre par)
    let dupla = false;        // duas páginas de cada vez?
    let virando = false;
    let razao = 0.72;         // largura / altura da página (vem da primeira imagem que carregar)
    let razaoDaImagem = false;
    let pousou = false;
    const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate;
    const total = () => paginasDe(j).length;

    // Uma página: a imagem, a sombra da dobra e a sombra que a folha virando joga nela.
    function pagina(classe) {
      const img = h('img', { alt: '', decoding: 'async', draggable: 'false' });
      const el = h('div', { class: `jr-pag ${classe}` }, img, h('span', { class: 'jr-pag-sombra', 'aria-hidden': 'true' }));
      img.addEventListener('load', () => {
        if (!razaoDaImagem && img.naturalWidth && img.naturalHeight) {
          razaoDaImagem = true;
          razao = Math.min(1.6, Math.max(0.45, img.naturalWidth / img.naturalHeight));
          medir();
        }
        if (!pousou && !el.closest('.jr-vira')) { pousou = true; pousar(); }
      });
      return { el, img, sombra: el.lastChild };
    }
    const esq = pagina('jr-esq'), dir = pagina('jr-dir');
    const frente = pagina('jr-frente'), verso = pagina('jr-verso');
    const vira = h('div', { class: 'jr-vira', hidden: true, 'aria-hidden': 'true' }, frente.el, verso.el);
    const canto = (lado, titulo) => h('button', { type: 'button', class: `jr-canto jr-canto-${lado}`, 'aria-label': titulo, title: titulo,
      onclick: e => { e.stopPropagation(); virar(lado === 'esq' ? -1 : 1); } });
    esq.el.append(canto('esq', 'Página anterior'));
    dir.el.append(canto('esq', 'Página anterior'), canto('dir', 'Próxima página'));
    const livro = h('div', { class: 'jr-livro' }, esq.el, dir.el, vira,
      h('span', { class: 'jr-dobra', 'aria-hidden': 'true' }),
      h('span', { class: 'jr-efeitos', 'aria-hidden': 'true' },
        h('span', { class: 'jr-luz' }), h('span', { class: 'jr-grao-papel' })));
    const viva = h('div', { class: 'jr-viva jr-viva-livro' }, livro);
    const papel = h('div', { class: 'jr-papel jr-papel-livro' }, viva,
      Array.from({ length: 9 }, (_, i) => h('span', { class: 'jr-poeira', style: `--i: ${i}`, 'aria-hidden': 'true' })));
    const seta = (sentido, titulo, simbolo) => h('button', { type: 'button', class: `jr-seta jr-seta-${sentido > 0 ? 'prox' : 'ant'}`,
      'aria-label': titulo, title: titulo, onclick: () => virar(sentido) }, simbolo);
    const ant = seta(-1, 'Página anterior', '‹'), prox = seta(1, 'Próxima página', '›');
    const palco = h('div', { class: 'jr-palco', tabindex: '0', role: 'group',
      'aria-label': 'Jornal aberto: setas do teclado viram as páginas; clique numa página para aproximar' }, ant, papel, prox);
    const contador = h('p', { class: 'jr-contador', 'aria-live': 'polite' });
    const semPagina = h('p', { class: 'jr-sem-pagina' }, 'Nenhuma página ainda.');

    // a folha chega pousando quando o jornal abre
    function pousar() {
      if (calmo()) return;
      papel.animate([
        { opacity: 0, transform: 'translateY(34px) rotateX(16deg) rotateZ(-1.5deg) scale(.94)', filter: 'blur(5px) brightness(.55)' },
        { opacity: 1, transform: 'translateY(-4px) rotateX(-2deg) rotateZ(.3deg) scale(1.005)', filter: 'blur(0) brightness(1.05)', offset: .7 },
        { opacity: 1, transform: 'none', filter: 'none' }],
      { duration: 1250, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    }

    // o tamanho: a página inteira cabe na tela, e duas lado a lado quando há lugar
    function medir() {
      const largura = Math.max(200, palco.clientWidth - (palco.clientWidth >= 640 ? 120 : 16));
      const altura = Math.max(240, innerHeight - 250);
      const antes = dupla;
      dupla = total() > 1 && largura >= 560;
      const ph = Math.floor(Math.min(altura, largura / (dupla ? 2 : 1) / razao));
      livro.style.setProperty('--ph', `${ph}px`);
      livro.style.setProperty('--pw', `${Math.floor(ph * razao)}px`);
      livro.classList.toggle('dupla', dupla);
      if (dupla) inicio -= inicio % 2;
      if (antes !== dupla && !virando) desenhar();
    }

    function por(p, i) {
      const c = i >= 0 ? paginasDe(j)[i] : null;
      const url = c && enderecos.get(c);
      p.el.classList.toggle('vazia', !c);
      p.el.classList.toggle('carregando', !!c && !url);
      if (url) { if (p.img.getAttribute('src') !== url) p.img.src = url; p.img.hidden = false; }
      else { p.img.removeAttribute('src'); p.img.hidden = true; }
      p.img.alt = c ? `Página ${i + 1} do jornal${j.titulo ? ` ${j.titulo}` : ''}` : '';
      p.el.dataset.i = c ? String(i) : '';
    }
    const passo = () => (dupla ? 2 : 1);
    function desenhar() {
      const n = total();
      papel.hidden = !n;
      semPagina.hidden = !!n;
      inicio = Math.max(0, Math.min(inicio, n - 1));
      if (dupla) inicio -= inicio % 2;
      if (dupla) { por(esq, inicio); por(dir, inicio + 1); } else por(dir, inicio);
      esq.el.hidden = !dupla;
      ant.disabled = inicio <= 0;
      prox.disabled = inicio + passo() >= n;
      livro.classList.toggle('no-comeco', inicio <= 0);
      livro.classList.toggle('no-fim', inicio + passo() >= n);
      contador.textContent = !n ? '' : dupla && inicio + 1 < n ? `Páginas ${inicio + 1} e ${inicio + 2} de ${n}`
        : `Página ${inicio + 1} de ${n}`;
      // as próximas já vão carregando, para a folha não virar em branco
      for (let k = Math.max(0, inicio - 2); k < Math.min(n, inicio + 4); k++) {
        const u = enderecos.get(paginasDe(j)[k]);
        if (u) new Image().src = u;
      }
    }
    const pronta = imgs => Promise.race([esperar(900),
      Promise.all(imgs.filter(i => i.getAttribute('src')).map(i => (i.complete ? null : i.decode?.().catch(() => {}))))]);

    // sentido 1 = para a frente, -1 = para trás
    async function virar(sentido) {
      if (virando || lupa.aberta) return;
      const n = total(), alvo = inicio + sentido * passo();
      if (alvo < 0 || alvo >= n) return;
      if (calmo()) { inicio = alvo; desenhar(); return; }
      virando = true;
      livro.classList.add('virando');
      let de, ate, chao;     // ângulo de saída e de chegada da folha; a página embaixo, que recebe a sombra
      if (dupla && sentido > 0) {
        por(frente, inicio + 1); por(verso, alvo); por(dir, alvo + 1);
        vira.className = 'jr-vira na-dir'; de = 0; ate = -180; chao = dir;
      } else if (dupla) {
        por(frente, inicio); por(verso, alvo + 1); por(esq, alvo);
        vira.className = 'jr-vira na-esq'; de = 0; ate = 180; chao = esq;
      } else if (sentido > 0) {
        // uma página só: a de agora vira e sai, e a próxima já está embaixo
        por(frente, inicio); por(verso, -1); por(dir, alvo);
        vira.className = 'jr-vira na-dir sozinha'; de = 0; ate = -180; chao = dir;
      } else {
        // para trás, a anterior volta virando por cima da de agora
        por(frente, alvo); por(verso, -1);
        vira.className = 'jr-vira na-dir sozinha'; de = -180; ate = 0; chao = dir;
      }
      vira.hidden = false;
      vira.style.transform = `rotateY(${de}deg)`;
      await pronta([frente.img, verso.img, esq.img, dir.img]);
      const dur = 1050, jeito = 'cubic-bezier(.45, .05, .25, 1)';
      const meio = (de + ate) / 2, curva = ate < de ? -1 : 1;
      const voo = vira.animate([
        { transform: `rotateY(${de}deg)` },
        { transform: `rotateY(${de + (ate - de) * .3}deg) skewY(${curva * 2.2}deg) scaleX(.985)`, offset: .3 },
        { transform: `rotateY(${meio}deg) skewY(${curva * 1.2}deg) translateZ(30px)`, offset: .5 },
        { transform: `rotateY(${de + (ate - de) * .8}deg) skewY(${curva * -.6}deg)`, offset: .8 },
        { transform: `rotateY(${ate}deg)` }], { duration: dur, easing: jeito, fill: 'forwards' });
      // a luz: a face que sai escurece até ficar de lado; a que chega clareia
      const sai = de === 0 ? frente : verso, chega = de === 0 ? verso : frente;
      sai.sombra.animate([{ opacity: 0 }, { opacity: .55, offset: .5 }, { opacity: .55 }], { duration: dur, easing: jeito });
      chega.sombra.animate([{ opacity: .55 }, { opacity: .55, offset: .5 }, { opacity: 0 }], { duration: dur, easing: jeito });
      chao.sombra.animate([{ opacity: .6 }, { opacity: .25, offset: .55 }, { opacity: 0 }], { duration: dur, easing: jeito });
      if (vira.classList.contains('sozinha')) {
        vira.animate(de === 0 ? [{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1, offset: .45 }, { opacity: 1 }],
          { duration: dur, easing: 'linear' });
      }
      try { await voo.finished; } catch { /* interrompida */ }
      inicio = alvo;
      desenhar();
      await pronta([esq.img, dir.img]);
      voo.cancel();
      vira.hidden = true;
      vira.style.transform = '';
      livro.classList.remove('virando');
      virando = false;
    }

    // Arrastar para o lado vira; clicar no meio de uma página abre a lupa.
    let toque = null, engolir = false;
    livro.addEventListener('pointerdown', e => { if (e.button === 0) toque = { x: e.clientX, y: e.clientY }; });
    livro.addEventListener('pointerup', e => {
      if (!toque) return;
      const dx = e.clientX - toque.x, dy = e.clientY - toque.y;
      toque = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { engolir = true; virar(dx < 0 ? 1 : -1); }
    });
    livro.addEventListener('pointercancel', () => { toque = null; });
    livro.addEventListener('click', e => {
      if (engolir) { engolir = false; return; }
      if (virando || e.target.closest('button')) return;
      const pag = e.target.closest('.jr-esq, .jr-dir');
      if (pag?.dataset.i) lupa.abrir(Number(pag.dataset.i));
    });

    // A lupa: uma página só, na tela toda, para aproximar e andar por ela.
    const lupaImg = h('img', { alt: '', decoding: 'async', draggable: 'false' });
    const lupaVista = h('div', { class: 'jr-vista jr-lupa-vista', tabindex: '0', role: 'button', 'aria-label': 'Página: clique para aproximar ou afastar' },
      h('div', { class: 'jr-papel' }, lupaImg));
    const lupaReal = h('a', { class: 'jr-real', target: '_blank', rel: 'noopener' }, 'Abrir em tamanho real');
    const lupaEl = h('div', { class: 'jr-lupa', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Página aproximada' },
      h('div', { class: 'jr-lupa-topo' }, lupaReal,
        h('button', { type: 'button', class: 'jr-lupa-fechar', onclick: () => lupa.fechar() }, 'Voltar ao jornal ✕')),
      lupaVista);
    const zoom = fazerAproximavel(lupaVista, lupaImg);
    const lupa = {
      aberta: false,
      abrir(i) {
        const u = enderecos.get(paginasDe(j)[i]);
        if (!u) return;
        lupaImg.src = u;
        lupaImg.alt = `Página ${i + 1} do jornal`;
        lupaReal.href = u;
        zoom.longe();
        lupaEl.hidden = false;
        lupa.aberta = true;
        document.documentElement.classList.add('jr-lupa-aberta');
        lupaVista.focus({ preventScroll: true });
      },
      fechar() {
        if (!lupa.aberta) return;
        lupaEl.hidden = true;
        lupa.aberta = false;
        document.documentElement.classList.remove('jr-lupa-aberta');
        palco.focus({ preventScroll: true });
      },
    };

    function teclas(e) {
      if (!palco.isConnected || !palco.getClientRects().length || e.altKey || e.ctrlKey || e.metaKey) return;
      if (lupa.aberta) { if (e.key === 'Escape') { e.preventDefault(); lupa.fechar(); } return; }
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); virar(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); virar(-1); }
    }
    document.addEventListener('keydown', teclas);
    const observador = new ResizeObserver(() => medir());
    observador.observe(palco);
    addEventListener('resize', medir);

    const el = h('div', { class: 'jr-leitura so-jornal' },
      h('div', { class: 'jr-topo-leitura' }, h('a', { href: '#jornais', class: 'jr-voltar' }, '← Todos os jornais'),
        h('a', { href: `#jornais/${j.id}/editar`, class: 'jr-voltar jr-editar-topo' }, pode ? 'Editar' : 'Informações')),
      h('div', { class: 'jr-lado-pagina' },
        h('div', { class: 'jr-so-cabeca' }, h('h3', null, j.titulo || 'Sem título'), h('p', { class: 'jr-data' }, dataDe(j))),
        palco, semPagina, contador,
        h('p', { class: 'jr-dica' }, 'Vire pelas setas, pelos cantos da página ou arrastando para o lado. Clique numa página para aproximar.')),
      lupaEl);
    requestAnimationFrame(medir);
    desenhar();
    return {
      j, editar: false, el,
      mostrarPagina: () => { if (!virando) { medir(); desenhar(); } },
      novasPaginas: () => { medir(); desenhar(); },
      sair: () => { lupa.fechar(); return null; },   // nada esperando para salvar aqui
      fechar: () => {                                 // quando o jornal sai da tela de vez
        document.removeEventListener('keydown', teclas);
        removeEventListener('resize', medir);
        observador.disconnect();
        lupa.fechar();
      },
      focar: () => palco.focus({ preventScroll: true }),
    };
  }

  // ---- um jornal aberto para editar: a página de um lado, as informações do outro ----
  function montarLeitura(j, editar) {
    if (!editar) return montarLivro(j);
    let atual = 0;

    // A página. Clicar aproxima no ponto clicado; arrastar com o mouse anda pela página.
    const img = h('img', { alt: '', decoding: 'async', draggable: 'false' });
    const papel = h('div', { class: 'jr-papel' }, h('div', { class: 'jr-viva' }, img));
    const vista = h('div', { class: 'jr-vista', tabindex: '0', role: 'button', 'aria-label': 'Página do jornal: clique para aproximar ou afastar' }, papel);
    const zoom = fazerAproximavel(vista, img);
    const semPagina = h('p', { class: 'jr-sem-pagina' }, 'Nenhuma página ainda.');
    const abas = h('div', { class: 'jr-paginas', 'aria-label': 'Páginas' });
    const real = h('a', { class: 'jr-real', target: '_blank', rel: 'noopener' }, 'Abrir em tamanho real');
    const tirar = pode && h('button', { type: 'button', class: 'discreto', onclick: () => tirarPagina() }, 'Tirar esta página');
    const mais = pode && h('button', { type: 'button', class: 'discreto', onclick: () => escolherImagens(j.id) }, '+ Página (imagem ou PDF)');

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
        onclick: () => { atual = i; zoom.longe(); mostrarPagina(); },
      }, String(i + 1))));
    }
    function novasPaginas(primeira) {
      atual = primeira;
      zoom.longe();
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
      vista, semPagina, abas,
      h('div', { class: 'jr-pag-botoes' }, mais, tirar, real),
      h('p', { class: 'jr-dica' }, 'Clique na página para aproximar; arraste para andar por ela.'));
    const el = h('div', { class: 'jr-leitura' },
      h('div', { class: 'jr-topo-leitura' }, h('a', { href: '#jornais', class: 'jr-voltar' }, '← Todos os jornais'),
        h('a', { href: `#jornais/${j.id}`, class: 'jr-voltar' }, 'Ver só o jornal')),
      h('div', { class: 'jr-lados' }, ladoPagina, folha));
    mostrarPagina();
    // Sair salva só o que ainda estava esperando para ser salvo.
    return { j, editar, el, mostrarPagina, novasPaginas, sair: () => (espera ? salvar() : salvando), focar:() => (j.titulo ? transcricao : titulo).focus({ preventScroll: true }) };
  }

  // ---- montagem ----
  const leitura = h('div', { class: 'jr-leitura-caixa', hidden: true });
  const topo = h('div', { class: 'jr-topo' },
    h('p', { class: 'intro' }, 'Os jornais do mundo. Cada um guarda as fotos das páginas e, ao lado, o que está escrito nelas.'),
    pode && h('button', { type: 'button', class: 'botao', title: 'Fotos das páginas ou um PDF', onclick: () => escolherImagens('novo') }, '+ Novo jornal'));
  desenharBanca();
  const el = painel('jornais', 'Jornais', null, topo, status, banca, leitura, entrada);

  // #jornais abre a banca; #jornais/<id>, só o jornal; #jornais/<id>/editar, o jornal com as informações.
  el.abrir = (alvo, sub) => {
    const id = Number(alvo);
    const j = alvo ? jornais.find(x => x.id === id) : null;
    const editar = sub === 'editar';
    // Um aviso antigo não fica para o próximo jornal (o que acabou de ser dado, ao criar ou apagar, fica).
    if (Date.now() - avisadoEm > 1500) avisar('');
    if (leituraAtual && (leituraAtual.j !== j || leituraAtual.editar !== editar)) {
      leituraAtual.sair(); leituraAtual.fechar?.(); leituraAtual = null; abertoId = null;
    }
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
