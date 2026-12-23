// A ferramenta de corte da foto de perfil: a foto inteira aparece com uma moldura por cima; arrastar a moldura escolhe
// o pedaço, os cantos (ou a rodinha, a pinça e a barra "Aproximar") mudam o tamanho. Ao lado, como vai ficar na ficha e
// no círculo da lista. A foto original não muda: sai daqui uma cópia pequena, já cortada (app.js guarda).
//
// cortarFoto({ nome, baixar, corte }) abre a janela. baixar() devolve a foto (Blob); corte é o último corte dela, em
// partes de 0 a 1 ({ x, y, w, h }), ou null. Devolve uma promessa:
//   undefined       a pessoa desistiu
//   null            usar a foto sem corte
//   { x, y, w, h, blob }   o corte e a imagem cortada

const PROPORCAO = 180 / 230;     // a do retrato da ficha (.retrato no estilo.css)
const LARGURA_FINAL = 720;       // o retrato tem 180 na tela; sobra nitidez para o Núcleo em 3D e telas finas
const FOLGA_CIRCULO = 0.15;      // nos círculos do site a foto fica um pouco puxada para cima (object-position 15%)

const entre = (v, a, b) => Math.min(b, Math.max(a, v));

function el(tag, atributos, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos.filter(f => f != null && f !== false));
  return e;
}

export function cortarFoto({ nome, baixar, corte }) {
  return new Promise(responder => {
    const antes = document.activeElement;
    const imagem = el('img', { alt: '', draggable: 'false' });
    const circulo = el('span', { class: 'corte-circulo', 'aria-hidden': 'true' });
    const cantos = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) =>
      el('span', { class: 'corte-canto', 'data-sx': sx, 'data-sy': sy, 'aria-hidden': 'true' }));
    const moldura = el('div', { class: 'corte-moldura', tabindex: '0', role: 'group',
      'aria-label': 'Moldura do corte. Setas movem; mais e menos mudam o tamanho.' }, circulo, ...cantos);
    const mesa = el('div', { class: 'corte-mesa', hidden: true }, imagem, moldura);
    const aviso = el('p', { class: 'corte-aviso', role: 'status' }, 'Abrindo a foto…');
    const palco = el('div', { class: 'corte-palco' }, mesa, aviso);
    const verRetrato = el('canvas', { class: 'corte-ver-retrato', width: 252, height: 322 });
    const verCirculo = el('canvas', { class: 'corte-ver-circulo', width: 144, height: 144 });
    const barra = el('input', { type: 'range', min: '0', max: '100', step: '0.5', 'aria-label': 'Aproximar' });
    const borrada = el('p', { class: 'corte-borrada', hidden: true }, 'Pedaço bem pequeno: pode ficar embaçado.');
    const salvar = el('button', { type: 'button', class: 'botao', disabled: true, onclick: terminar }, 'Salvar corte');
    const inteira = el('button', { type: 'button', class: 'discreto pergunta-nao', disabled: true, onclick: () => fechar(null) }, 'Usar sem corte');
    const janela = el('dialog', { class: 'pergunta corte', 'aria-labelledby': 'corte-titulo' },
      el('div', { class: 'pergunta-caixa' },
        el('h2', { class: 'pergunta-titulo', id: 'corte-titulo' }, `Foto de perfil de ${nome}`),
        el('div', { class: 'corte-corpo' },
          palco,
          el('div', { class: 'corte-lado' },
            el('div', { class: 'corte-previas' },
              el('figure', null, verRetrato, el('figcaption', null, 'Na ficha')),
              el('figure', null, verCirculo, el('figcaption', null, 'Nas listas'))),
            el('label', { class: 'corte-barra' }, el('span', null, 'Aproximar'), barra),
            el('p', { class: 'corte-dica' }, 'Arraste a moldura até a pessoa e puxe um canto para ajustar o tamanho.'),
            borrada)),
        el('div', { class: 'pergunta-botoes' },
          el('button', { type: 'button', class: 'discreto pergunta-nao', onclick: () => fechar(undefined) }, 'Cancelar'), inteira, salvar)));

    let L = 0, A = 0, k = 1;            // o tamanho da foto e quantos pixels da tela vale cada pixel dela
    let r = { x: 0, y: 0, w: 1 };       // a moldura, em pixels da foto (a altura sai da proporção)
    let menor = 1, maior = 1, endereco = null, aberta = true, quadro = 0;
    const altura = () => r.w / PROPORCAO;

    function fechar(resposta) {
      if (!aberta) return;
      aberta = false;
      cancelAnimationFrame(quadro);
      regua.disconnect();
      if (janela.open) janela.close();
      janela.remove();
      if (endereco) URL.revokeObjectURL(endereco);
      if (antes?.isConnected) antes.focus?.({ preventScroll: true });
      responder(resposta);
    }

    // ---- a moldura ----
    function por(x, y, w = r.w) {
      r.w = entre(w, menor, maior);
      r.x = entre(x, 0, L - r.w);
      r.y = entre(y, 0, A - altura());
      mostrar();
    }
    // Muda o tamanho mantendo parado um ponto da foto (o meio da moldura, se nenhum for dado).
    function crescer(vezes, cx = r.x + r.w / 2, cy = r.y + altura() / 2) {
      const w = entre(r.w * vezes, menor, maior), f = w / r.w;
      por(cx - (cx - r.x) * f, cy - (cy - r.y) * f, w);
    }
    function mostrar() {
      Object.assign(moldura.style, { left: `${r.x * k}px`, top: `${r.y * k}px`, width: `${r.w * k}px`, height: `${altura() * k}px` });
      circulo.style.top = `${(1 - PROPORCAO) * FOLGA_CIRCULO * 100}%`;
      // na barra, cada passo aproxima na mesma proporção
      barra.value = maior > menor ? 100 * Math.log(maior / r.w) / Math.log(maior / menor) : 0;
      borrada.hidden = r.w >= 150;
      if (!quadro) quadro = requestAnimationFrame(previas);
    }
    function previas() {
      quadro = 0;
      desenhar(verRetrato, r.x, r.y, r.w, altura());
      desenhar(verCirculo, r.x, r.y + (altura() - r.w) * FOLGA_CIRCULO, r.w, r.w);
    }
    function desenhar(tela, x, y, w, h) {
      const g = tela.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, tela.width, tela.height);
      g.drawImage(imagem, x, y, w, h, 0, 0, tela.width, tela.height);
    }
    // A foto ocupa o que couber no palco (muda ao girar o celular ou mexer na janela).
    function caber() {
      if (!L || !palco.clientWidth) return;
      k = Math.min(palco.clientWidth / L, palco.clientHeight / A);
      Object.assign(mesa.style, { width: `${L * k}px`, height: `${A * k}px` });
      mostrar();
    }
    const regua = new ResizeObserver(caber);

    // ---- mouse e dedos ----
    const dedos = new Map();
    let gesto = null;
    const naFoto = e => { const m = mesa.getBoundingClientRect(); return { x: (e.clientX - m.left) / k, y: (e.clientY - m.top) / k }; };
    const pinca = () => { const [a, b] = [...dedos.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    mesa.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      moldura.focus({ preventScroll: true });
      try { mesa.setPointerCapture(e.pointerId); } catch { /* o ponteiro já saiu */ }
      const p = naFoto(e);
      dedos.set(e.pointerId, p);
      if (dedos.size === 2) { gesto = { tipo: 'pinca', ...pinca(), de: { ...r, h: altura() } }; return; }
      const canto = e.target.closest('.corte-canto');
      if (canto) {
        const sx = Number(canto.dataset.sx), sy = Number(canto.dataset.sy);
        // o canto de frente fica parado; a diferença evita um pulo ao pegar o canto fora do centro
        const preso = { x: sx > 0 ? r.x : r.x + r.w, y: sy > 0 ? r.y : r.y + altura() };
        gesto = { tipo: 'canto', sx, sy, preso, dx: p.x - (sx > 0 ? r.x + r.w : r.x), dy: p.y - (sy > 0 ? r.y + altura() : r.y) };
        return;
      }
      // Clicar fora da moldura leva a moldura até lá.
      if (!e.target.closest('.corte-moldura')) por(p.x - r.w / 2, p.y - altura() / 2);
      gesto = { tipo: 'mover', dx: p.x - r.x, dy: p.y - r.y };
    });
    mesa.addEventListener('pointermove', e => {
      if (!dedos.has(e.pointerId) || !gesto) return;
      const p = naFoto(e);
      dedos.set(e.pointerId, p);
      if (gesto.tipo === 'pinca') {
        if (dedos.size < 2) return;
        const agora = pinca(), w = entre(gesto.de.w * agora.d / gesto.d, menor, maior), f = w / gesto.de.w;
        por(agora.x - (gesto.x - gesto.de.x) * f, agora.y - (gesto.y - gesto.de.y) * f, w);
      } else if (gesto.tipo === 'mover') {
        por(p.x - gesto.dx, p.y - gesto.dy);
      } else {
        const { sx, sy, preso } = gesto;
        const lx = (p.x - gesto.dx - preso.x) * sx, ly = (p.y - gesto.dy - preso.y) * sy;
        const cabeX = sx > 0 ? L - preso.x : preso.x, cabeY = sy > 0 ? A - preso.y : preso.y;
        const w = entre(Math.max(lx, ly * PROPORCAO), menor, Math.min(cabeX, cabeY * PROPORCAO));
        por(sx > 0 ? preso.x : preso.x - w, sy > 0 ? preso.y : preso.y - w / PROPORCAO, w);
      }
    });
    const soltar = e => {
      if (!dedos.delete(e.pointerId)) return;
      const [resta] = dedos.values();
      gesto = resta ? { tipo: 'mover', dx: resta.x - r.x, dy: resta.y - r.y } : null;   // sobrou um dedo: continua arrastando
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) mesa.addEventListener(t, soltar);
    mesa.addEventListener('wheel', e => {
      e.preventDefault();
      crescer(Math.exp(entre(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0015));
    }, { passive: false });
    barra.addEventListener('input', () => { const w = maior * (menor / maior) ** (barra.value / 100); crescer(w / r.w); });
    moldura.addEventListener('keydown', e => {
      const passo = Math.max(1, L * (e.shiftKey ? 0.05 : 0.01));
      const anda = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key];
      if (anda) por(r.x + anda[0], r.y + anda[1]);
      else if (e.key === '+' || e.key === '=') crescer(1.05);
      else if (e.key === '-') crescer(1 / 1.05);
      else return;
      e.preventDefault();
    });

    // ---- salvar ----
    async function terminar() {
      salvar.disabled = true;
      const tela = document.createElement('canvas');
      tela.width = Math.round(Math.min(LARGURA_FINAL, r.w));
      tela.height = Math.round(tela.width / PROPORCAO);
      desenhar(tela, r.x, r.y, r.w, altura());
      const blob = await new Promise(ok => tela.toBlob(ok, 'image/webp', 0.9));
      if (!blob) { avisar('Não consegui cortar esta imagem.'); salvar.disabled = false; return; }
      fechar({ x: r.x / L, y: r.y / A, w: r.w / L, h: altura() / A, blob });
    }
    const avisar = texto => { aviso.textContent = texto; aviso.hidden = !texto; };

    janela.addEventListener('cancel', e => { e.preventDefault(); fechar(undefined); });   // Esc
    janela.addEventListener('close', () => fechar(undefined));
    document.body.append(janela);
    janela.showModal();

    (async () => {
      try {
        endereco = URL.createObjectURL(await baixar());
        if (!aberta) { URL.revokeObjectURL(endereco); return; }
        imagem.src = endereco;
        await imagem.decode();
      } catch (erro) {
        if (aberta) avisar(`Não consegui abrir a foto: ${erro.message}`);
        return;
      }
      if (!aberta) return;
      L = imagem.naturalWidth; A = imagem.naturalHeight;
      maior = Math.min(L, A * PROPORCAO);
      menor = Math.min(maior, Math.max(24, L * 0.03));
      avisar('');
      mesa.hidden = false;
      // Começa no último corte; sem ele, no pedaço que o site já mostrava.
      if (corte) r = { x: corte.x * L, y: corte.y * A, w: corte.w * L };
      else r = { x: (L - maior) / 2, y: (A - maior / PROPORCAO) * FOLGA_CIRCULO, w: maior };
      por(r.x, r.y, r.w);
      regua.observe(palco);
      caber();
      salvar.disabled = inteira.disabled = false;
      moldura.focus({ preventScroll: true });
    })();
  });
}
