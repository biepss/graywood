// Pequenos efeitos de interface, escritos à mão no lugar de bibliotecas (cada uma pedia mudar a
// estrutura do site; aqui são poucas linhas e nada a baixar):
//   - cartas: cartões que inclinam na direção do mouse, com um reflexo dourado (ideia do pokemon-cards-css / Atropos);
//   - corDaFoto: a cor principal de uma foto (como o fast-average-color);
//   - animarLista: itens de uma lista deslizam para o lugar novo quando ela é redesenhada (como o AutoAnimate);
//   - zoomDaMiniatura: a foto cresce da miniatura até a tela cheia (como o medium-zoom).
// Quem pede ao sistema menos movimento não recebe nenhum deles.

const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Cartas ----------
// Todo elemento com a classe "carta" reage: no computador inclina e acende onde está o mouse;
// no celular, um brilho atravessa o cartão ao tocar. O CSS faz o desenho (variáveis --rx, --ry, --mx, --my).
let cartasLigadas = false;
export function ligarCartas() {
  if (cartasLigadas) return;
  cartasLigadas = true;
  let atual = null, pedido = 0, ultimo = null;
  const soltar = el => {
    el.classList.remove('inclinada');
    for (const v of ['--rx', '--ry']) el.style.removeProperty(v);
  };
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || poucoMovimento.matches) return;
    const el = e.target.closest?.('.carta') || null;
    if (atual && atual !== el) soltar(atual);
    atual = el;
    if (!el) return;
    ultimo = e;
    if (pedido) return;
    pedido = requestAnimationFrame(() => {
      pedido = 0;
      if (!atual) return;
      const r = atual.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (ultimo.clientX - r.left) / r.width));
      const y = Math.min(1, Math.max(0, (ultimo.clientY - r.top) / r.height));
      // Cartões largos inclinam menos para os lados, senão parecem "dobrar".
      const forca = Math.min(1, 260 / r.width);
      atual.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      atual.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      atual.style.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
      atual.style.setProperty('--ry', `${((x - 0.5) * 14 * forca).toFixed(2)}deg`);
      atual.classList.add('inclinada');
    });
  }, { passive: true });
  document.addEventListener('pointerout', e => {
    if (atual && !atual.contains(e.relatedTarget)) { soltar(atual); atual = null; }
  });
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || poucoMovimento.matches) return;
    const el = e.target.closest?.('.carta');
    if (!el) return;
    el.classList.remove('brilha');
    void el.offsetWidth;                      // recomeça a animação se tocar de novo
    el.classList.add('brilha');
  }, { passive: true });
  document.addEventListener('animationend', e => {
    if (e.animationName === 'carta-brilho') e.target.closest?.('.carta')?.classList.remove('brilha');
  });
}

// ---------- A cor de uma foto ----------
// Reduz a foto a 24×24 e tira a média, dando mais peso às cores vivas (senão quase tudo vira cinza).
// Devolve "r,g,b" já ajustado para brilhar sobre o fundo escuro, ou null se a foto não deixar ler.
const cores = new Map();
export function corDaFoto(url) {
  if (!url) return Promise.resolve(null);
  if (cores.has(url)) return cores.get(url);
  const pedido = new Promise(ok => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const lado = 24;
        const tela = document.createElement('canvas');
        tela.width = tela.height = lado;
        const g = tela.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, lado, lado);
        const d = g.getImageData(0, 0, lado, lado).data;
        let r = 0, gr = 0, b = 0, peso = 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          const max = Math.max(R, G, B), min = Math.min(R, G, B);
          const w = 0.1 + ((max - min) / 255) ** 1.5 * 3 * (max > 40 ? 1 : 0.2);
          r += R * w; gr += G * w; b += B * w; peso += w;
        }
        ok(clarear(r / peso, gr / peso, b / peso));
      } catch { ok(null); }
    };
    img.onerror = () => ok(null);
    img.src = url;
  });
  cores.set(url, pedido);
  return pedido;
}

// Mantém o tom da foto, mas com brilho e saturação que funcionem como luz no tema escuro.
function clarear(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const dd = max - min;
    s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min);
    h = max === r ? (g - b) / dd + (g < b ? 6 : 0) : max === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
    h /= 6;
  }
  s = Math.min(0.62, Math.max(0.22, s * 1.25));
  const L = 0.64;
  const q = L < 0.5 ? L * (1 + s) : L + s - L * s, p = 2 * L - q;
  const canal = t => {
    t = (t + 1) % 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255);
  };
  return `${canal(h + 1 / 3)},${canal(h)},${canal(h - 1 / 3)}`;
}

// ---------- Listas que deslizam ----------
// Guarda onde cada item estava (pelo data-id), deixa a lista ser redesenhada e anima cada item do
// lugar antigo até o novo; o que acabou de entrar surge devagar.
export function animarLista(caixa, redesenhar) {
  if (poucoMovimento.matches || !caixa.isConnected || !caixa.children.length) { redesenhar(); return; }
  const antes = new Map([...caixa.querySelectorAll(':scope > [data-id]')].map(el => [el.dataset.id, el.getBoundingClientRect()]));
  redesenhar();
  for (const el of caixa.querySelectorAll(':scope > [data-id]')) {
    const r0 = antes.get(el.dataset.id);
    if (!r0) {
      el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.98)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'none' }],
        { duration: 480, easing: 'cubic-bezier(.2,.7,.2,1)' });
      continue;
    }
    const r1 = el.getBoundingClientRect();
    const dx = r0.left - r1.left, dy = r0.top - r1.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

// ---------- Zoom da miniatura ----------
// A foto grande nasce do tamanho e do lugar da miniatura clicada e cresce até o lugar dela.
// Ao fechar, volta para a miniatura (se ela ainda estiver na tela). Devolve a função de fechar animado.
export function zoomDaMiniatura(origem, imagem, fundo) {
  const caminho = () => {
    const a = origem?.isConnected ? origem.getBoundingClientRect() : null;
    const b = imagem.getBoundingClientRect();
    if (!a || !a.width || !b.width) return null;
    const escala = Math.max(a.width / b.width, a.height / b.height);
    return `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${escala})`;
  };
  const suave = { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' };
  if (!poucoMovimento.matches) {
    fundo?.animate([{ backgroundColor: 'rgba(8,7,10,0)' }, { backgroundColor: 'rgba(8,7,10,.94)' }], { duration: 380, easing: 'ease-out' });
    const abrir = () => {
      const de = caminho();
      if (de) imagem.animate([{ transform: de, opacity: 0.7 }, { transform: 'none', opacity: 1 }], suave);
    };
    if (imagem.complete && imagem.naturalWidth) abrir(); else imagem.addEventListener('load', abrir, { once: true });
  }
  return done => {
    const para = poucoMovimento.matches ? null : caminho();
    if (!para) { done(); return; }
    fundo?.animate([{ backgroundColor: 'rgba(8,7,10,.94)' }, { backgroundColor: 'rgba(8,7,10,0)' }], { duration: 360, easing: 'ease-in', fill: 'forwards' });
    for (const outro of fundo?.querySelectorAll('figcaption, button') || []) outro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
    imagem.animate([{ transform: 'none' }, { transform: para, opacity: 0.85 }], { ...suave, duration: 360, fill: 'forwards' }).finished.then(done, done);
  };
}
