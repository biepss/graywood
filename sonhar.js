// A parte escondida do site. Desde a v125 (pedido do usuário) ela começa pelo MAPA: chega-se pelo céu de névoa com o
// nome falhando (a intro), e a névoa se dissipa mostrando o mapa. No alto, três abas: Mapa, Criaturas e Estruturas.
// O céu antigo (os rasgos dos lugares girando e os ecos) não aparece mais; os lugares e ecos ficam só no banco.
// O que segue descreve as peças antigas, que continuam aqui:
// Um céu sem abas e sem cartões. Os lugares são rasgos na névoa que giram devagar em
// volta do nome e se abrem para um vídeo de tela cheia; os ecos (frases) atravessam o céu. Um par de olhos, um vermelho e um
// verde, leva às criaturas: uma tela partida em duas, com os pesadelos de um lado e os sonhos do outro.
//
// Tudo o que aparece vem do banco (tabela "sonhar": tipo lugar, criatura ou eco) e só o dono lê e muda.
// Os vídeos (fundo/sonhar/) são do Mixkit, de uso livre. A beira dos rasgos é fumaça de verdade (rasgo-1, 2 e 3.webp);
// a moldura dos olhos das criaturas é tinta de verdade (mancha.webp). O céu é tinta de verdade se abrindo na água
// (abismo.mp4), desenhada na placa de vídeo (ceu.js): cada rasgo é um buraco nela, que puxa a tinta para dentro.
import { TEMAS } from './temas.js?v=149';
import { criarCeuVivo, MAX_BURACOS } from './ceu.js?v=149';
import { tocarPeso, tocarFalha } from './sonho.js?v=149';
import { emPassagem } from './nevoa.js?v=149';
import { criarMapa } from './sonhomapa.js?v=149';

const VERSAO = 'v=148';
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const semMouse = matchMedia('(hover: none)');
const economiza = () => !!navigator.connection?.saveData;

// As paisagens que um lugar (ou uma criatura) pode ter: as daqui e as cenas do Núcleo. O valor é a parte do
// vídeo que fica à vista quando a tela é estreita.
const PAISAGENS = { livros: '42% 70%', pantano: '52% 50%', campos: '45% 60%', fumo: '40% 60%', lago: '55% 50%', nuvens: '50% 60%', cosmos: '30% 50%', sonhos: '55% 50%', pesadelos: '50% 50%', abismo: '40% 50%',
  // O Reino de Yggdrasil (cenas animadas da Czepeku, pedido do usuário): um par dia/noite. Quem tem uma das duas
  // como fundo ganha o botão de trocar entre o dia e a noite (ver parDiaNoite).
  'yggdrasil-dia': '43% 35%', 'yggdrasil-noite': '43% 35%',
  // O Vale Verde (Overgrown Magic Forest, da Czepeku): é para onde leva a floresta da esquerda do mapa.
  'vale-verde-dia': '50% 50%', 'vale-verde-noite': '50% 50%',
  // A Casa no riacho (Serene Lakeside, da Czepeku): ainda sem lugar certo no mapa.
  'casa-no-riacho-dia': '35% 60%', 'casa-no-riacho-noite': '35% 60%' };
const LIVRES = [...Object.keys(PAISAGENS), ...Object.keys(TEMAS)];
// Como cada paisagem se chama na hora de escolher.
const NOMES = { livros: 'Livros', pantano: 'Pântano', campos: 'Campos', fumo: 'Fumaça', lago: 'Lago', nuvens: 'Nuvens', cosmos: 'Cosmos', sonhos: 'Sonhos', pesadelos: 'Pesadelos', abismo: 'Tinta na água',
  arvore: 'Árvore', enso: 'Sol vermelho', olhos: 'Olhos', velas: 'Velas', chuva: 'Chuva', seda: 'Seda', vinhas: 'Vinhas', corvos: 'Corvos', mariposas: 'Mariposa', vale: 'Vale', cha: 'Chá', pulso: 'Bolhas', fada: 'Fada', tinta: 'Tinta',
  'yggdrasil-dia': 'Yggdrasil (dia)', 'yggdrasil-noite': 'Yggdrasil (noite)',
  'vale-verde-dia': 'Vale Verde (dia)', 'vale-verde-noite': 'Vale Verde (noite)',
  'casa-no-riacho-dia': 'Casa no riacho (dia)', 'casa-no-riacho-noite': 'Casa no riacho (noite)' };
// Paisagem com versão de dia e de noite ("x-dia" e "x-noite"): devolve as duas, ou null.
const parDiaNoite = nome => {
  const m = /^(.+)-(dia|noite)$/.exec(nome || '');
  return m && `${m[1]}-dia` in PAISAGENS && `${m[1]}-noite` in PAISAGENS ? { dia: `${m[1]}-dia`, noite: `${m[1]}-noite` } : null;
};
const nomeDaPaisagem = n => NOMES[n] || n[0].toUpperCase() + n.slice(1);
function paisagem(nome) {
  const daqui = nome in PAISAGENS;
  if (!daqui && !TEMAS[nome]) return null;
  const pasta = `fundo/${daqui ? 'sonhar' : 'temas'}/${nome}`;
  return { foto: `${pasta}.webp?${VERSAO}`, video: `${pasta}.mp4?${VERSAO}`, foco: daqui ? PAISAGENS[nome] : TEMAS[nome].foco };
}

// As criaturas: de que lado cada uma fica. A ordem é a da tela (o vermelho à esquerda, como na névoa).
const SERES = 'criaturas';
// O mapa do Sonhar (sonhomapa.js): #sonhar/mapa, com a entrada no canto do céu.
const MAPA = 'mapa';
// As estruturas (tipo estrutura): #sonhar/estruturas. Mapa, criaturas e estruturas são as abas do alto.
const ESTRUTURAS = 'estruturas';
const ABAS = [[MAPA, 'Mapa', '#sonhar'], [SERES, 'Criaturas', `#sonhar/${SERES}`], [ESTRUTURAS, 'Estruturas', `#sonhar/${ESTRUTURAS}`]];
const noTopo = id => ABAS.some(([a]) => a === id);
const LADOS = [
  { natureza: 'pesadelo', nome: 'Pesadelos', vazio: 'Nada à espreita, por enquanto.', novo: 'Dar forma a um pesadelo' },
  { natureza: 'sonho', nome: 'Sonhos', vazio: 'Ninguém por aqui, por enquanto.', novo: 'Dar forma a um sonho' },
];
const naturezaDe = x => (x.natureza === 'pesadelo' ? 'pesadelo' : 'sonho');
const daNatureza = x => paisagem(`${naturezaDe(x)}s`);

// h: o criador de elementos do site. api: ler e mudar a tabela, e as fotos. acordar(): voltar ao site comum.
export function criarSonhar({ h, titulo, lista, api, acordar }) {
  let itens = lista, aberto = false, cena = null, forma = null;
  let enderecos = new Map();          // caminho da foto no armazém -> endereço
  let portais = [], vagantes = [];
  const por = id => itens.find(x => x.id === Number(id));
  const dos = tipo => itens.filter(x => x.tipo === tipo).sort((a, b) => a.ordem - b.ordem || a.id - b.id);

  // ---------- Peças ----------
  function filme(p, classe, comecar) {
    if (!p.video || poucoMovimento.matches || economiza()) return null;
    const v = document.createElement('video');
    v.muted = v.defaultMuted = v.loop = v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.disablePictureInPicture = true;
    v.className = classe; v.preload = 'auto';
    v.style.objectPosition = p.foco;
    v.addEventListener('playing', () => v.classList.add('tocando'), { once: true });
    v.src = p.video;
    if (comecar) v.play().catch(() => {});
    return v;
  }
  const imagem = (src, foco) => { const i = h('img', { src, alt: '', draggable: 'false' }); if (foco) i.style.objectPosition = foco; return i; };
  const fotoDe = x => (x.foto ? enderecos.get(x.foto) : null);
  const capaDe = x => fotoDe(x) || paisagem(x.fundo)?.foto || (x.tipo === 'lugar' ? paisagem('nuvens') : daNatureza(x)).foto;

  // ---------- O céu ----------
  const ceu = h('div', { class: 'sonhar-ceu' });
  const ecos = h('div', { class: 'sonhar-ecos', 'aria-hidden': 'true' });
  const nome = h('h1', { class: 'sonhar-titulo', 'aria-label': titulo },
    [...titulo].map((letra, i) => { const s = h('span', { 'aria-hidden': 'true' }, letra === ' ' ? '\u00a0' : letra); s.style.setProperty('--i', i); return s; }));
  const roda = h('nav', { class: 'sonhar-roda', 'aria-label': titulo });
  const alto = h('div', { class: 'sonhar-alto' }, ceu, ecos, nome, roda);
  const palco = h('div', { class: 'sonhar-palco' });
  // O "voltar" fica no alto à direita (o "acordar", à esquerda). Numa criatura ou estrutura leva ao mapa; no mapa,
  // aparece quando uma região está aberta e dá um passo para trás nela (v129, pedido do usuário).
  let mapaVivo = null;
  const voltar = h('a', { class: 'sonhar-link sonhar-voltar', href: '#sonhar', hidden: true, onclick: e => {
    if (cena?.id === MAPA && mapaVivo) { e.preventDefault(); mapaVivo.voltar(); }
  } }, 'voltar ao céu');
  const mudar = h('button', { type: 'button', class: 'sonhar-link sonhar-mudar', hidden: true, onclick: () => abrirForma(por(cena?.id)) }, 'mudar');
  // O "+" diz o que vai nascer ali: um lugar no céu, uma criatura dentro de um lugar.
  const rotuloMais = h('span', { class: 'sonhar-criar-rotulo' }, 'novo lugar');
  const mais = api && h('button', { type: 'button', class: 'sonhar-criar', onclick: () => abrirForma(null) },
    h('span', { class: 'sonhar-mais', 'aria-hidden': 'true' }, '+'), rotuloMais);
  // Dentro de um lugar, os vizinhos ficam dos lados: passa-se de um para o outro sem voltar ao céu.
  let entrada = 0;
  const passo = lado => h('a', { class: `sonhar-passo ${lado < 0 ? 'antes' : 'depois'}`, hidden: true, onclick: () => { entrada = lado; } },
    h('span', { class: 'sonhar-seta', 'aria-hidden': 'true' }, lado < 0 ? '‹' : '›'), h('span', { class: 'sonhar-passo-nome', 'aria-hidden': 'true' }));
  const passos = [passo(-1), passo(1)];
  // No alto: o Mapa (um link) e duas gavetas, Criaturas e Estruturas, que se abrem logo embaixo, por cima do mapa,
  // sem sair dele (v126, pedido do usuário). As telas grandes antigas (#sonhar/criaturas e #sonhar/estruturas)
  // ainda abrem por link, mas nada leva a elas.
  const gaveta = h('div', { class: 'sonhar-gaveta', id: 'sonhar-gaveta', hidden: true });
  let gavetaAberta = null;
  const abasTopo = h('nav', { class: 'sonhar-abas', 'aria-label': 'Partes do Sonhar' },
    h('a', { class: 'sonhar-aba', href: '#sonhar', 'data-aba': MAPA, onclick: () => fecharGaveta() }, 'Mapa'),
    [[SERES, 'Criaturas'], [ESTRUTURAS, 'Estruturas']].map(([id, rotulo]) =>
      h('button', { type: 'button', class: 'sonhar-aba', 'data-aba': id, 'aria-expanded': 'false', 'aria-controls': 'sonhar-gaveta',
        onclick: () => (gavetaAberta === id ? fecharGaveta() : abrirGaveta(id)) }, rotulo, h('span', { class: 'sonhar-aba-seta', 'aria-hidden': 'true' }, '⌄'))));
  const raiz = h('div', { class: 'sonhar', hidden: true, tabindex: '-1' }, alto, palco, passos, voltar, abasTopo, gaveta,
    h('button', { type: 'button', class: 'sonhar-link sonhar-acordar', onclick: () => acordar() }, 'acordar'),
    h('div', { class: 'sonhar-baixo' }, mais, mudar));
  document.body.append(raiz);

  let ceuVideo = null, vivo = null;
  function preparar() {
    if (ceu.childElementCount) return;
    const p = paisagem('abismo'), foto = imagem(p.foto, p.foco);
    ceuVideo = filme(p, 'sonhar-filme', false);
    // O céu vivo só para quem não pediu menos movimento nem economia de dados.
    if (ceuVideo) vivo = criarCeuVivo({
      ceu: () => (ceuVideo.readyState >= 2 ? ceuVideo : foto),
      rasgos: [1, 2, 3].map(n => `fundo/sonhar/rasgo-${n}.webp?${VERSAO}`),
      foco: p.foco.split(' ').map(x => parseFloat(x) / 100),
    });
    ceu.append(...[foto, ceuVideo, vivo?.canvas, falha].filter(Boolean));
  }

  // ---------- O fundo falha ----------
  // Recém-chegado, o fundo ainda não assentou: um surto, um respiro, outro surto junto com o nome. E enquanto se está
  // lá ele continua falhando de tempos em tempos, em surtos curtos: faixas pulam para o lado com as cores trocadas,
  // blocos saem do lugar, o fundo inteiro troca de cor num piscar. Só no céu: dentro de um lugar ou das criaturas,
  // o fundo fica quieto.
  const falha = h('canvas', { class: 'sonhar-falha', 'aria-hidden': 'true' });
  const CORES = ['hue-rotate(90deg) saturate(5) brightness(1.3)', 'sepia(1) hue-rotate(250deg) saturate(9) brightness(1.2)', 'hue-rotate(220deg) saturate(5) contrast(1.5)',
    'saturate(6) brightness(1.6)', 'hue-rotate(300deg) saturate(6)', 'sepia(1) hue-rotate(60deg) saturate(9)', 'hue-rotate(140deg) saturate(8) contrast(1.8)'];
  const sorte = a => a[Math.floor(Math.random() * a.length)];
  // Quanto falha em cada momento da chegada (de 0 a 1): um surto, um respiro, outro surto junto com o nome, e a calma.
  const surtos = u => (u < 0.22 ? 0.9 : u < 0.32 ? 0.12 : u < 0.56 ? 0.8 : u < 0.72 ? 0.35 : u < 0.86 ? 0.14 : 0.05);
  let relogioFalha = 0, proximaFalha = 0;
  function falhar(inicio, dura, curva) {
    cancelAnimationFrame(relogioFalha);
    const ctx = falha.getContext('2d');
    if (!ctx || !movimento()) return;
    const t0 = performance.now() + inicio * 1000;
    let ultimo = -1, primeiro = true;
    const passo = agora => {
      const t = (agora - t0) / 1000, tregua = pausa && !raiz.classList.contains('chegando');
      if (!aberto || t > dura || tregua) { ctx.clearRect(0, 0, falha.width, falha.height); raiz.classList.remove('tremendo'); if (aberto) agendarFalha(); return; }
      relogioFalha = requestAnimationFrame(passo);
      const tique = Math.floor(t * 14);
      if (t < 0 || tique === ultimo) return;
      ultimo = tique;
      // Cada quadro que a imagem falha, o som chia junto (baixinho).
      const forca = curva(t / dura);
      if (riscar(ctx, forca)) { tocarFalha(forca, primeiro); primeiro = false; }
    };
    relogioFalha = requestAnimationFrame(passo);
  }
  // O próximo surto vem em sete a dezesseis segundos; um em cada três é forte (e, no céu, o nome treme junto).
  // Com o mouse num rasgo, o céu dá uma trégua: nenhum surto enquanto se olha.
  function agendarFalha() {
    clearTimeout(proximaFalha);
    proximaFalha = setTimeout(() => {
      if (!aberto) return;
      if (document.hidden || forma || cena || pausa) { agendarFalha(); return; }
      const forte = Math.random() < 0.33, forca = forte ? 0.95 : 0.7;
      if (forte && !raiz.classList.contains('chegando')) { raiz.classList.remove('tremendo'); void raiz.offsetWidth; raiz.classList.add('tremendo'); }
      falhar(0, forte ? 0.5 + Math.random() * 0.7 : 0.18 + Math.random() * 0.35, () => forca);
    }, 7000 + Math.random() * 9000);
  }
  function pararFalha() {
    clearTimeout(proximaFalha); cancelAnimationFrame(relogioFalha);
    falha.getContext('2d')?.clearRect(0, 0, falha.width, falha.height);
    raiz.classList.remove('tremendo');
  }
  // De onde a falha tira os pedaços: o céu (o vídeo, ou a foto enquanto o vídeo não chega).
  function fontesDaFalha() {
    const f = [...ceu.children].find(e => e.tagName === 'VIDEO' && e.readyState >= 2)
      || [...ceu.children].find(e => e.tagName === 'IMG' && e.complete && e.naturalWidth);
    return f ? [f] : [];
  }
  // Onde o vídeo aparece na tela: cobrindo tudo, com o mesmo foco que ele tem lá.
  function enquadrar(f, W, H) {
    const fw = f.videoWidth || f.naturalWidth, fh = f.videoHeight || f.naturalHeight, k = Math.max(W / fw, H / fh);
    const [px, py] = getComputedStyle(f).objectPosition.split(' ').map(x => (x.endsWith('%') ? parseFloat(x) / 100 : 0.5));
    return { f, fw, fh, k, dw: fw * k, dh: fh * k, ox: (W - fw * k) * (px ?? 0.5), oy: (H - fh * k) * (py ?? 0.5) };
  }
  function riscar(ctx, forca) {
    const W = falha.clientWidth, H = falha.clientHeight;
    if (falha.width !== W || falha.height !== H) { falha.width = W; falha.height = H; }
    ctx.clearRect(0, 0, W, H);
    const fontes = fontesDaFalha();
    if (cena || !fontes.length || !W || Math.random() > forca) return false;
    const vistas = fontes.map(f => enquadrar(f, W, H));
    if (Math.random() < forca * 0.3) {
      const { f, ox, oy, dw, dh } = sorte(vistas);
      ctx.globalAlpha = 0.55; ctx.filter = sorte(CORES); ctx.drawImage(f, ox, oy, dw, dh); ctx.globalAlpha = 1;
    }
    for (let i = 0, n = 2 + Math.floor(Math.random() * 8 * forca); i < n; i++) {
      const { f, ox, oy, dw, dh } = sorte(vistas);
      const y = Math.random() * H, alto = H * (0.008 + Math.random() * (Math.random() < 0.3 ? 0.16 : 0.05));
      const dx = (Math.random() - 0.5) * W * 0.3 * forca;
      ctx.save(); ctx.beginPath(); ctx.rect(0, y, W, alto); ctx.clip();
      ctx.filter = sorte(CORES); ctx.drawImage(f, ox + dx, oy, dw, dh);
      // As cores se separam: a mesma faixa, um pouco deslocada, tirada dela mesma.
      if (Math.random() < 0.55) {
        ctx.filter = 'none'; ctx.globalCompositeOperation = 'difference';
        ctx.drawImage(f, ox + dx + (6 + Math.random() * 18) * (Math.random() < 0.5 ? -1 : 1), oy, dw, dh);
      }
      ctx.restore();
    }
    for (let i = 0, m = Math.floor(Math.random() * 6 * forca); i < m; i++) {
      const { f, fw, fh, k } = sorte(vistas);
      const bw = W * (0.04 + Math.random() * 0.16), bh = H * (0.03 + Math.random() * 0.12);
      ctx.filter = sorte(CORES);
      ctx.drawImage(f, Math.random() * fw * 0.8, Math.random() * fh * 0.8, bw / k, bh / k, Math.random() * (W - bw), Math.random() * (H - bh), bw, bh);
    }
    ctx.filter = 'none';
    if (Math.random() < 0.5) {
      ctx.globalAlpha = 0.7; ctx.fillStyle = sorte(['#ff2a6d', '#05d9e8', '#d1f7ff', '#b4ff39']);
      ctx.fillRect(0, Math.random() * H, W, 1 + Math.random() * 2); ctx.globalAlpha = 1;
    }
    return true;
  }

  function criatura(x, i) {
    const a = h('a', { class: `sonhar-criatura de-${naturezaDe(x)}`, href: `#sonhar/${x.id}` },
      h('span', { class: 'sonhar-bolha' }, imagem(capaDe(x), fotoDe(x) ? null : paisagem(x.fundo)?.foco)),
      h('span', { class: 'sonhar-criatura-nome' }, x.nome));
    return { el: a, fase: i * 2.4 + x.id * 1.7, a: 0.055 + 0.017 * ((x.id * 7) % 5) / 4, b: 0.041 + 0.02 * ((x.id * 3) % 4) / 3 };
  }

  function portal(x, i) {
    const p = paisagem(x.fundo) || paisagem('nuvens');
    const olho = h('span', { class: 'sonhar-olho' }, imagem(capaDe(x), fotoDe(x) ? null : p.foco));
    olho.style.setProperty('--pisca', `${-(i * 3.7) % 13}s`);
    const rasgo = (i % 3) + 1;
    const a = h('a', { class: `sonhar-portal rasgo-${rasgo}`, href: `#sonhar/${x.id}` }, h('span', { class: 'sonhar-aro' }, olho), h('span', { class: 'sonhar-nome' }, x.nome));
    const eu = { el: a, id: x.id, x: 0, y: 0, esc: 1, rasgo, em: false, perto: 0, fase: x.id * 1.7 };
    // Com o mouse por cima, o olho ganha vida (o vídeo só é baixado nessa hora).
    let video = null;
    const olhar = () => {
      pausa = true; eu.em = true;
      if (video || fotoDe(x) || semMouse.matches) { video?.play().catch(() => {}); return; }
      video = filme(p, 'sonhar-filme', true);
      if (video) olho.append(video);
    };
    const deixar = () => { pausa = false; eu.em = false; video?.pause(); };
    a.addEventListener('pointerenter', olhar); a.addEventListener('pointerleave', deixar);
    a.addEventListener('focus', () => a.matches(':focus-visible') && olhar()); a.addEventListener('blur', deixar);
    a.style.setProperty('--i', i);
    return eu;
  }

  // A entrada das criaturas: dois olhos de verdade que piscam e seguem o mouse.
  function portalDosSeres(i) {
    const iris = [];
    const olhos = ['vermelho', 'verde'].map(cor => {
      const base = `fundo/sonhar/olho-${cor}`;
      const dentro = h('span', { class: 'sonhar-iris' }, imagem(`${base}.webp?${VERSAO}`), filme({ video: `${base}.mp4?${VERSAO}`, foco: '50% 50%' }, 'sonhar-filme', !cena));
      iris.push(dentro);
      return h('span', { class: `sonhar-aro olho-${cor}` }, h('span', { class: 'sonhar-olho' }, dentro));
    });
    const a = h('a', { class: 'sonhar-portal de-olhos', href: `#sonhar/${SERES}` }, olhos, h('span', { class: 'sonhar-nome' }, 'Criaturas'));
    const eu = { el: a, id: SERES, x: 0, y: 0, esc: 1, iris, em: false, perto: 0, fase: 4.4 };
    a.addEventListener('pointerenter', () => { pausa = true; eu.em = true; }); a.addEventListener('pointerleave', () => { pausa = false; eu.em = false; });
    a.style.setProperty('--i', i);
    return eu;
  }
  const filmesDoCeu = () => [ceuVideo, ...roda.querySelectorAll('.de-olhos video')].filter(Boolean);
  const tocarCeu = () => { for (const v of filmesDoCeu()) v.play().catch(() => {}); };
  const pararCeu = () => { for (const v of filmesDoCeu()) v.pause(); };

  function desenharCeu() {
    // O céu agora é só a intro: sem os rasgos dos lugares nem os olhos das criaturas (as abas levam a elas).
    pausa = false;
    portais = [];
    vagantes = [];
    roda.replaceChildren();
    medir();
  }

  // ---------- O movimento ----------
  let pausa = false, giro = -0.55, vel = 1, mx = 0, my = 0, ax = 0, ay = 0, antes = 0, anda = 0, largura = 0;
  const movimento = () => !poucoMovimento.matches;
  function medir() {
    const W = innerWidth, H = innerHeight, n = Math.max(1, portais.length);
    const base = W < 720 ? W * 0.46 : Math.min(350, Math.max(230, W * 0.215));
    largura = base * Math.min(1, Math.sqrt(5.2 / n));
    raiz.style.setProperty('--portal', `${Math.round(largura)}px`);
    nome.style.top = W < 720 && portais.length ? `${(15 + Math.ceil(n / 2) * (69 / n)).toFixed(1)}%` : '';
    posicionar();
  }
  // Em tela em pé não cabe uma roda: os olhos ficam em zigue-zague, balançando, com o nome no meio do caminho.
  function emZigueZague(p, i, n, W, H) {
    const antesDoNome = Math.ceil(n / 2), vaga = i < antesDoNome ? i : i + 1;
    const t = movimento() ? anda : 0;
    p.x = W / 2 + (vaga % 2 ? 1 : -1) * W * 0.19 + Math.sin(t * 0.35 + i * 1.9) * W * 0.045;
    p.y = H * (0.15 + vaga * (0.69 / Math.max(1, n))) + Math.sin(t * 0.6 + i * 2.1) * 7;
    p.esc = 1;
    p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }
  function posicionar() {
    const W = innerWidth, H = innerHeight, n = portais.length;
    const emPe = W < 720;
    const rx = W * 0.35, ry = H * 0.305, meio = 0.49;
    portais.forEach((p, i) => {
      if (emPe) { emZigueZague(p, i, n, W, H); return; }
      const a = giro + (i / n) * Math.PI * 2, prof = Math.sin(a);
      const boia = movimento() ? Math.sin(anda * 0.7 + i * 2.1) * 9 : 0;
      p.x = W / 2 + Math.cos(a) * rx - mx * (14 + 12 * prof);
      p.y = H * meio + prof * ry + boia - my * (10 + 8 * prof);
      p.esc = 0.94 + 0.08 * prof;
      p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${p.esc.toFixed(3)})`;
      p.el.style.zIndex = prof > 0 ? 3 : 2;
    });
    // Os dois olhos olham para o mouse.
    for (const p of portais) {
      if (!p.iris) continue;
      const olha = (alvo, de, tam) => Math.max(-1, Math.min(1, (alvo - de) / (tam * 0.4)));
      const dx = olha((mx + 1) / 2 * W, p.x, W) * 7, dy = olha((my + 1) / 2 * H, p.y, H) * 5;
      for (const i of p.iris) i.style.transform = `translate3d(${dx.toFixed(2)}%, ${dy.toFixed(2)}%, 0)`;
    }
    for (const v of vagantes) {
      const t = movimento() ? anda : 0;
      let cx, cy, rx2, ry2;
      if (emPe) { cx = W * 0.5; cy = H * 0.3; rx2 = W * 0.32; ry2 = H * 0.12; }
      else { cx = W * 0.7; cy = H * 0.4; rx2 = W * 0.2; ry2 = H * 0.2; }
      v.x = cx + rx2 * Math.sin(t * v.a * 2 + v.fase) - mx * 22;
      v.y = cy + ry2 * Math.sin(t * v.b * 2.6 + v.fase * 1.9) - my * 16 + Math.sin(t * 1.1 + v.fase) * 5;
      v.el.style.transform = `translate3d(${v.x.toFixed(1)}px, ${v.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
    ceu.style.transform = `translate3d(${(mx * -14).toFixed(1)}px, ${(my * -10).toFixed(1)}px, 0) scale(1.06)`;
    nome.style.transform = `translate(-50%, -50%) translate3d(${(mx * 10).toFixed(1)}px, ${(my * 7).toFixed(1)}px, 0)`;
  }
  function quadro(agora) {
    if (!aberto) { antes = 0; return; }
    const dt = Math.min(0.05, antes ? (agora - antes) / 1000 : 0);
    antes = agora;
    anda += dt;
    // Com o mouse num olho, a roda para de girar aos poucos.
    vel += ((pausa ? 0 : 1) - vel) * Math.min(1, dt * 3);
    if (movimento()) giro += dt * vel * 0.032;
    mx += (ax - mx) * Math.min(1, dt * 2.2); my += (ay - my) * Math.min(1, dt * 2.2);
    posicionar();
    for (const p of portais) p.perto += ((p.em ? 1 : 0) - p.perto) * Math.min(1, dt * 3);
    pintarCeu(agora);
    requestAnimationFrame(quadro);
  }

  // ---------- O céu vivo: onde ficam os buracos ----------
  // Na chegada cada rasgo se abre no mesmo compasso do CSS (sonhar-rasga): de um ponto, aos trancos, até o todo.
  let inicioChegada = -1e9, atrasoChegada = 0;
  const ABRE = [[0, 0.06, 0.05], [0.3, 0.52, 0.38], [0.48, 0.46, 0.44], [1, 1, 1]];
  function abertura(i, agora) {
    const u = ((agora - inicioChegada) / 1000 - atrasoChegada - 1.2 - i * 0.45) / 1.9;
    if (u >= 1) return [1, 1, 1];
    if (u <= 0) return [0, 0.06, 0.05];
    let k = 1;
    while (ABRE[k][0] < u) k++;
    const [u0, x0, y0] = ABRE[k - 1], [u1, x1, y1] = ABRE[k], s = (u - u0) / (u1 - u0), e = s * s * (3 - 2 * s);
    return [Math.min(1, u / 0.3), x0 + (x1 - x0) * e, y0 + (y1 - y0) * e];
  }
  const origem = performance.now();
  function pintarCeu(agora) {
    if (!vivo || alto.classList.contains('longe')) return;
    if (vivo.canvas.classList.contains('pronto')) raiz.classList.add('ceu-vivo');
    const W = innerWidth, H = innerHeight, k = 1.06, tx = mx * -14, ty = my * -10;
    // Da tela para o céu, que é um pouco maior que ela e se mexe com o mouse.
    const noCeu = (x, y) => [W / 2 + (x - W / 2 - tx) / k + W * 0.02, H / 2 + (y - H / 2 - ty) / k + H * 0.02];
    const buracos = [];
    portais.forEach((p, i) => {
      const [aberto, fx, fy] = abertura(i, agora);
      const larg = largura * p.esc * (1 + 0.14 * p.perto) / k, alt = larg * 0.576;
      if (p.iris) {
        for (const lado of [-1, 1]) {
          const [x, y] = noCeu(p.x + lado * 0.3 * largura * p.esc, p.y - 0.07 * largura * 0.576 * p.esc);
          buracos.push({ x, y, mw: larg * 0.31 * fx, mh: alt * 0.31 * fy, forma: 0, aberto, perto: p.perto, fase: p.fase + lado });
        }
      } else {
        const [x, y] = noCeu(p.x, p.y);
        buracos.push({ x, y, mw: larg / 2 * fx, mh: alt / 2 * fy, forma: p.rasgo, aberto, perto: p.perto, fase: p.fase });
      }
    });
    vivo.desenhar({ t: (agora - origem) / 1000, mx, my, buracos: buracos.slice(0, MAX_BURACOS) });
  }
  addEventListener('resize', () => { if (aberto) medir(); });
  addEventListener('pointermove', e => {
    if (!aberto || e.pointerType === 'touch' || !movimento()) return;
    ax = e.clientX / innerWidth * 2 - 1; ay = e.clientY / innerHeight * 2 - 1;
  });

  // ---------- Os ecos: frases que atravessam o céu ----------
  // Cada eco é uma frase (nome) e, se tiver, quem a disse (texto). Uma de cada vez: as palavras acendem uma a uma,
  // o nome de quem disse vem por último, e a frase fica no céu o tempo de ser lida (mais longa, mais tempo).
  let relogioChegada = 0, relogioEco = 0, relogioNome = 0, vezDoEco = Math.floor(Math.random() * 10);
  function soltarEco() {
    clearTimeout(relogioEco);
    if (!aberto) return;
    relogioEco = setTimeout(soltarEco, 7500 + Math.random() * 3500);
    const frases = dos('eco');
    if (!frases.length || cena || forma || document.hidden || emPassagem()) return;
    const x = frases[vezDoEco++ % frases.length];
    const palavras = x.nome.trim().split(/\s+/), n = palavras.length, autor = String(x.texto || '').trim();
    const passo = Math.min(0.22, 2.6 / n), dura = 9 + n * 0.35 + (autor ? 1.2 : 0);
    clearTimeout(relogioEco);
    relogioEco = setTimeout(soltarEco, dura * 1000 + 2500 + Math.random() * 4000);
    // De uns sorteios, fica o ponto do céu mais longe dos olhos e do nome, sem a frase sair da tela.
    // Em tela em pé não sobra céu livre: a frase toma o lugar do nome, que se apaga enquanto ela passa.
    const W = innerWidth, H = innerHeight, W2 = Math.min(W * 0.84, n > 12 ? 420 : 340), emPe = W < 720;
    const letra = Math.min(25.6, Math.max(18.4, W * 0.016)), altura = Math.ceil(x.nome.length * letra * 0.44 / W2) * letra * 1.3 + (autor ? letra * 1.6 : 0);
    const titulo = nome.getBoundingClientRect(), ty = titulo.top + titulo.height / 2;
    let melhor = null;
    if (emPe) melhor = { px: (W - W2) / 2, py: Math.max(H * 0.06, Math.min(H * 0.92 - altura, ty - altura / 2)) };
    else for (let i = 0; i < 40; i++) {
      const px = W * 0.06 + Math.random() * Math.max(1, W * 0.88 - W2), py = H * 0.08 + Math.random() * Math.max(1, H * 0.84 - altura);
      const cx = px + W2 / 2, cy = py + altura / 2;
      const perto = Math.min(Math.hypot((cx - W / 2) * 0.8, (cy - ty) * 1.6),
        ...portais.map(p => Math.hypot((cx - p.x) * 0.75, (cy - p.y) * 1.5)));
      if (!melhor || perto > melhor.perto) melhor = { px, py, perto };
    }
    if (emPe) {
      raiz.classList.add('eco-no-nome');
      clearTimeout(relogioNome);
      relogioNome = setTimeout(() => raiz.classList.remove('eco-no-nome'), (dura - 1.4) * 1000);
    }
    const fala = s => dura - s;   // cada pedaço some junto com o fim da frase
    const p = h('p', { class: 'sonhar-eco' }, palavras.map((palavra, i) => {
      const s = h('span', null, palavra + ' '); s.style.setProperty('--atraso', `${(i * passo).toFixed(2)}s`); s.style.setProperty('--fala', `${fala(i * passo).toFixed(2)}s`); return s;
    }), autor && h('span', { class: 'sonhar-eco-autor' }, `— ${autor}`));
    const quem = p.querySelector('.sonhar-eco-autor');
    if (quem) { const a = n * passo + 0.9; quem.style.setProperty('--atraso', `${a.toFixed(2)}s`); quem.style.setProperty('--fala', `${fala(a).toFixed(2)}s`); }
    p.style.setProperty('--dura', `${dura.toFixed(2)}s`);
    p.style.left = `${melhor.px}px`; p.style.top = `${melhor.py}px`; p.style.width = `${W2}px`;
    p.addEventListener('animationend', e => { if (e.target === p) p.remove(); });
    ecos.append(p);
  }

  // ---------- Entrar num lugar (ou chegar perto de uma criatura) ----------
  const daMascara = CSS.supports('mask-size', '10px') || CSS.supports('-webkit-mask-size', '10px');
  // A névoa se rasga: o rasgo cresce de onde estava até engolir a tela (ou o contrário, ao fechar).
  function rasgar(el, de, fechar) {
    if (!movimento() || !daMascara) return el.animate([{ opacity: fechar ? 1 : 0 }, { opacity: fechar ? 0 : 1 }], { duration: 500, fill: 'forwards' }).finished;
    const W = innerWidth, H = innerHeight, R = Math.hypot(W, H), razao = 415 / 720;
    const passo = (cx, cy, w, alt) => {
      const mh = w * razao * alt, tam = `${w.toFixed(0)}px ${mh.toFixed(0)}px`, pos = `${(cx - w / 2).toFixed(0)}px ${(cy - mh / 2).toFixed(0)}px`;
      return { maskSize: tam, maskPosition: pos, webkitMaskSize: tam, webkitMaskPosition: pos };
    };
    const w0 = de.w || 240;
    const quadros = [passo(de.x, de.y, w0, 1), passo((de.x + W / 2) / 2, (de.y + H / 2) / 2, R * 0.55, 1), passo(W / 2, H / 2, R * 3.1, 1)];
    quadros[1].offset = 0.42;
    if (fechar) { quadros.reverse(); quadros[1].offset = 0.58; }
    el.classList.add('com-rasgo', `rasgo-${de.rasgo || 1}`);
    const anim = el.animate(quadros, { duration: fechar ? 900 : 1500, easing: fechar ? 'cubic-bezier(.5, 0, .4, 1)' : 'cubic-bezier(.45, 0, .25, 1)', fill: fechar ? 'forwards' : 'none' });
    return anim.finished.then(() => { if (!fechar) el.classList.remove('com-rasgo'); });
  }
  const origemDe = id => {
    if (deIcone?.href === `#sonhar/${id}`) { const o = deIcone; deIcone = null; return o; }
    const p =portais.find(x => x.id === id) || vagantes.find(v => v.el.getAttribute('href') === `#sonhar/${id}`);
    const bolha = !p && cena?.el.querySelector(`.sonhar-ser[href="#sonhar/${id}"] .sonhar-bolha`)?.getBoundingClientRect();
    if (bolha?.width) return { x: bolha.left + bolha.width / 2, y: bolha.top + bolha.height / 2, w: bolha.width };
    return p && p.el.isConnected ? { x: p.x, y: p.y, w: portais.includes(p) ? largura : 110, rasgo: p.rasgo } : { x: innerWidth / 2, y: innerHeight / 2, w: 200 };
  };
  function soltarCena(velha, quando) {
    const el = velha.el;
    vagantes = vagantes.filter(v => v.onde !== velha);
    Promise.resolve(quando).catch(() => {}).then(() => {
      for (const v of el.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); }
      el.remove();
    });
  }

  function abrirCena(x, jaEsta) {
    const deCriatura = x.tipo === 'criatura', casa = deCriatura ? por(x.lugar_id) : null;
    const foto = fotoDe(x);
    // Fundo com dia e noite: abre conforme a hora de quem olha (das 6h às 18h, dia) e um botão troca.
    const par = parDiaNoite(x.fundo);
    let turno = par ? ((hora => hora >= 6 && hora < 18)(new Date().getHours()) ? 'dia' : 'noite') : null;
    const p = (par && paisagem(par[turno])) || paisagem(x.fundo) || paisagem(casa?.fundo) || (deCriatura ? daNatureza(x) : foto ? null : paisagem('nuvens'));
    const fundoEl = h('div', { class: 'sonhar-cena-fundo' }, p ? [imagem(p.foto, p.foco), filme(p, 'sonhar-filme', true)] : imagem(foto));
    const botaoTurno = par && h('button', { type: 'button', class: 'sonhar-origem-tipo sonhar-turno', onclick: () => trocarTurno() });
    const rotularTurno = () => { botaoTurno.textContent = turno === 'dia' ? '☾ ver à noite' : '☀ ver de dia'; };
    function trocarTurno() {
      turno = turno === 'dia' ? 'noite' : 'dia';
      rotularTurno();
      const q = paisagem(par[turno]), velhos = [...fundoEl.children];
      const novo = h('div', { class: 'sonhar-turno-camada' }, imagem(q.foto, q.foco), filme(q, 'sonhar-filme', true));
      fundoEl.append(novo);
      novo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: movimento() ? 1400 : 1, easing: 'ease-in-out' }).finished.then(() => {
        for (const v of velhos) { for (const f of v.querySelectorAll?.('video') || []) { f.pause(); f.removeAttribute('src'); f.load(); } if (v.tagName === 'VIDEO') { v.pause(); v.removeAttribute('src'); v.load(); } v.remove(); }
      });
    }
    if (botaoTurno) rotularTurno();
    // A criatura volta para de onde se chegou nela: o lugar onde vive ou a tela das criaturas.
    const volta = cena?.id === x.id ? cena.volta
      : casa && cena?.id === casa.id ? { href: `#sonhar/${casa.id}`, nome: casa.nome }
      : cena?.id === SERES ? { href: `#sonhar/${SERES}`, nome: 'Criaturas' }
      : cena?.id === ESTRUTURAS ? { href: `#sonhar/${ESTRUTURAS}`, nome: 'Estruturas' }
      : { href: `#sonhar/${MAPA}`, nome: 'voltar ao mapa' };
    const nova = { id: x.id, el: null, volta };
    const vivem = x.tipo === 'lugar' ? dos('criatura').filter(c => c.lugar_id === x.id) : [];
    const soltos = vivem.map((c, i) => ({ ...criatura(c, i), onde: nova }));
    const paragrafos = String(x.texto || '').split(/\n\s*\n/).filter(t => t.trim()).map(t => h('p', null, t));
    const relato = paragrafos.length ? rolavel(h('div', { class: 'sonhar-relato' }, paragrafos)) : null;
    nova.el = h('section', { class: `sonhar-cena${deCriatura ? ` de-criatura de-${naturezaDe(x)}` : ''}${deCriatura && foto ? ' com-retrato' : ''}`, 'aria-label': x.nome },
      fundoEl,
      h('div', { class: 'sonhar-cena-veu' }),
      deCriatura && foto && h('div', { class: 'sonhar-retrato' }, imagem(foto)),
      soltos.map(v => v.el),
      h('div', { class: 'sonhar-texto' },
        (deCriatura || x.tipo === 'estrutura') && h('div', { class: 'sonhar-origem' },
          h('button', { type: 'button', class: 'sonhar-origem-tipo', onclick: () => abrirGaveta(deCriatura ? SERES : ESTRUTURAS) },
            deCriatura ? (naturezaDe(x) === 'pesadelo' ? 'Pesadelo' : 'Sonho') : 'Estrutura'),
          casa && (casa.tipo === 'regiao' ? h('a', { href: `#sonhar/${MAPA}` }, regiaoComLado(casa)) : h('a', { href: `#sonhar/${casa.id}` }, casa.nome)),
          x.planejado && h('span', { class: 'sonhar-planejado' }, 'Planejado')),
        h('h2', null, x.nome),
        // De qual mitologia ela vem (coluna mitologia): logo abaixo do nome.
        x.mitologia && h('p', { class: 'sonhar-mitologia' }, x.mitologia),
        botaoTurno,
        relato));
    vagantes.push(...soltos);
    trocarCena(nova, jaEsta);
  }
  // Um texto longo não sobe por cima de tudo: o nome fica, e o resto rola dentro, sumindo nas beiradas.
  function rolavel(el) {
    const marcar = () => {
      const sobra = el.scrollHeight - el.clientHeight, rola = sobra > 2;
      el.classList.toggle('tem-acima', rola && el.scrollTop > 2);
      el.classList.toggle('tem-abaixo', rola && el.scrollTop < sobra - 2);
      if (rola) el.setAttribute('tabindex', '0'); else el.removeAttribute('tabindex');
    };
    el.addEventListener('scroll', marcar, { passive: true });
    new ResizeObserver(marcar).observe(el);
    return el;
  }

  // A tela das criaturas: os pesadelos no vermelho, os sonhos no verde, e a fumaça brigando no meio.
  function abrirSeres(jaEsta) {
    const metade = natureza => {
      const p = paisagem(`${natureza}s`), habitada = dos('criatura').some(c => naturezaDe(c) === natureza);
      return h('div', { class: `sonhar-metade de-${natureza}${habitada ? ' habitada' : ''}` }, h('div', { class: 'sonhar-metade-dentro' }, imagem(p.foto, p.foco), filme(p, 'sonhar-filme', true)));
    };
    const lado = l => {
      const seres = dos('criatura').filter(c => naturezaDe(c) === l.natureza), n = seres.length, W = innerWidth;
      const tam = W < 720 ? (n <= 2 ? 128 : n <= 4 ? 104 : n <= 9 ? 84 : 70) : Math.round(Math.min(W / 1440, 1.25) * (n <= 2 ? 210 : n <= 6 ? 158 : n <= 12 ? 122 : 98));
      const bando = n ? h('div', { class: 'sonhar-bando' }, seres.map((c, i) => {
        const a = h('a', { class: `sonhar-ser de-${l.natureza}`, href: `#sonhar/${c.id}` },
          h('span', { class: 'sonhar-bolha' }, imagem(capaDe(c), fotoDe(c) ? null : paisagem(c.fundo)?.foco)),
          h('span', { class: 'sonhar-criatura-nome' }, c.nome, c.planejado && h('span', { class: 'sonhar-planejado' }, 'Planejado')));
        a.style.setProperty('--i', i);
        a.style.setProperty('--tempo', `${8 + (c.id * 37 % 50) / 10}s`);
        a.style.setProperty('--fase', `${-(c.id * 53 % 90) / 10}s`);
        a.style.setProperty('--desvio', `${(c.id * 29 % 40) - 20}px`);
        return a;
      })) : h('p', { class: 'sonhar-vazio' }, l.vazio);
      const el = h('div', { class: `sonhar-lado de-${l.natureza}` },
        h('h2', null, l.nome, api && h('button', { type: 'button', class: 'sonhar-mais', title: l.novo, 'aria-label': l.novo, onclick: () => abrirForma(null, l.natureza) }, '+')),
        bando);
      el.style.setProperty('--ser', `${tam}px`);
      return el;
    };
    const el = h('section', { class: 'sonhar-cena de-seres', 'aria-label': 'Criaturas' },
      metade('sonho'), metade('pesadelo'),
      innerWidth >= 720 && h('div', { class: 'sonhar-fenda' }, filme(paisagem('fumo'), 'sonhar-filme', true)),
      h('div', { class: 'sonhar-cena-veu' }),
      LADOS.map(lado));
    // O lado em que o mouse está empurra o outro.
    el.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const d = e.clientX / innerWidth - 0.5;
      el.dataset.lado = Math.abs(d) < 0.05 ? (el.dataset.lado || '') : d < 0 ? 'pesadelo' : 'sonho';
    });
    trocarCena({ id: SERES, el, volta: { href: '#sonhar', nome: 'voltar ao mapa' } }, jaEsta);
  }

  // A tela das estruturas: as construções e marcos do Sonhar, juntos pelo lugar onde ficam (a região do mapa).
  function abrirEstruturas(jaEsta) {
    const todas = dos('estrutura'), onde = x => (x.lugar_id ? por(x.lugar_id) : null);
    const grupos = [];
    for (const x of todas) {
      const casa = onde(x), chave = casa?.id ?? 0;
      let g = grupos.find(o => o.chave === chave);
      if (!g) grupos.push(g = { chave, casa, itens: [] });
      g.itens.push(x);
    }
    grupos.sort((a, b) => (a.chave === 0) - (b.chave === 0) || (a.casa?.ordem ?? 0) - (b.casa?.ordem ?? 0));
    const regioes = dos('regiao'), lado = r => (regioes.filter(o => o.nome === r.nome).length > 1 ? ({ 'floresta-4': ' (oeste)', 'floresta-2': ' (leste)' }[r.mapa] || '') : '');
    const p = paisagem('fumo');
    const el = h('section', { class: 'sonhar-cena de-estruturas', 'aria-label': 'Estruturas' },
      h('div', { class: 'sonhar-cena-fundo' }, imagem(p.foto, p.foco), filme(p, 'sonhar-filme', true)),
      h('div', { class: 'sonhar-cena-veu' }),
      rolavel(h('div', { class: 'sonhar-estruturas' },
        h('h2', null, 'Estruturas', api && h('button', { type: 'button', class: 'sonhar-mais', title: 'Nova estrutura', 'aria-label': 'Nova estrutura', onclick: () => abrirForma(null, null, 'estrutura') }, '+')),
        grupos.length ? grupos.map(g => h('section', { class: 'sonhar-grupo' },
          h('h3', null, g.casa ? g.casa.nome + (g.casa.tipo === 'regiao' ? lado(g.casa) : '') : 'Em nenhum lugar certo'),
          h('ul', null, g.itens.map(x => h('li', null,
            h('a', { href: `#sonhar/${x.id}` }, x.nome),
            x.planejado && h('span', { class: 'sonhar-planejado' }, 'Planejado'),
            x.texto && h('p', null, String(x.texto).split(/\n\s*\n/)[0]))))))
          : h('p', { class: 'sonhar-vazio' }, 'Nenhuma estrutura anotada ainda.'))));
    trocarCena({ id: ESTRUTURAS, el, volta: { href: '#sonhar', nome: 'voltar ao mapa' } }, jaEsta);
  }

  // O mapa (sonhomapa.js): as regiões são as linhas tipo regiao; clicar numa aproxima e mostra o que mora nela.
  function abrirMapa(jaEsta) {
    const mapa = criarMapa({ h, regioes: dos('regiao'), itens, hrefDe: x => (['lugar', 'criatura', 'estrutura'].includes(x.tipo) ? `#sonhar/${x.id}` : null),
      aoMudar: aberto => {
        if (cena?.id !== MAPA || mapaVivo !== mapa) return;
        voltar.hidden = !aberto;
        voltar.textContent = 'voltar';
        voltar.setAttribute('href', '#sonhar');
      },
      // Uma região que é porta (ex.: a floresta da esquerda leva ao Vale Verde): o lugar se rasga de onde se clicou.
      entrar: (x, ponto) => {
        const href = `#sonhar/${x.id}`;
        deIcone = { href, x: ponto.x, y: ponto.y, w: 160 };
        location.hash = href;
      } });
    mapaVivo = mapa;
    const el = h('section', { class: 'sonhar-cena de-mapa', 'aria-label': 'Mapa do Sonhar' }, mapa);
    trocarCena({ id: MAPA, el, volta: { href: '#sonhar', nome: 'voltar ao mapa' } }, jaEsta);
  }
  // Os vizinhos do lugar aberto (na ordem dos lugares, dando a volta), e o que diz o "+".
  function acertarCantos() {
    const x = cena && por(cena.id), lugares = dos('lugar'), n = lugares.length, i = x?.tipo === 'lugar' ? lugares.indexOf(x) : -1;
    passos.forEach((a, k) => {
      a.hidden = i < 0 || n < 2;
      if (a.hidden) return;
      const vizinho = lugares[(i + (k ? 1 : -1) + n) % n];
      a.setAttribute('href', `#sonhar/${vizinho.id}`);
      a.setAttribute('aria-label', `${k ? 'Próximo lugar' : 'Lugar anterior'}: ${vizinho.nome}`);
      a.lastChild.textContent = vizinho.nome;
    });
    // O "+" de baixo só fica dentro de um lugar (nasce uma criatura nele); nas abas cada tela tem o seu "+".
    if (mais) { rotuloMais.textContent = 'nova criatura'; mais.hidden = x?.tipo !== 'lugar'; }
    for (const a of abasTopo.children) {
      const aqui = a.tagName === 'A' ? cena?.id === MAPA && !gavetaAberta : gavetaAberta === a.dataset.aba;
      if (aqui) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (a.tagName === 'BUTTON') a.setAttribute('aria-expanded', String(gavetaAberta === a.dataset.aba));
    }
  }

  // ---------- As gavetas do alto ----------
  // Criaturas: os ícones, sonhos de um lado e pesadelos do outro. Estruturas: os nomes, juntos pela região onde ficam.
  const regiaoComLado = r => {
    const regioes = dos('regiao');
    return r.nome + (r.tipo === 'regiao' && regioes.filter(o => o.nome === r.nome).length > 1 ? ({ 'floresta-4': ' (oeste)', 'floresta-2': ' (leste)' }[r.mapa] || '') : '');
  };
  function encherGaveta(qual) {
    const novo = (rotulo, fazer) => api && h('button', { type: 'button', class: 'sonhar-gaveta-mais', title: rotulo, 'aria-label': rotulo, onclick: () => { fecharGaveta(); fazer(); } }, '+');
    if (qual === SERES) {
      gaveta.replaceChildren(...LADOS.slice().reverse().map(l => {
        const seres = dos('criatura').filter(c => naturezaDe(c) === l.natureza);
        return h('section', { class: `sonhar-gaveta-grupo de-${l.natureza}` },
          h('h3', null, l.nome, novo(l.novo, () => abrirForma(null, l.natureza))),
          seres.length ? h('div', { class: 'sonhar-icones' }, seres.map((c, i) => {
            const a = h('a', { class: `sonhar-icone de-${l.natureza}`, href: `#sonhar/${c.id}`, title: c.planejado ? `${c.nome} (planejado)` : c.nome },
              h('span', { class: 'sonhar-bolha' }, imagem(capaDe(c), fotoDe(c) ? null : paisagem(c.fundo)?.foco)),
              h('span', { class: 'sonhar-icone-nome' }, c.nome),
              c.planejado && h('span', { class: 'sonhar-planejado' }, 'Planejado'));
            a.style.setProperty('--i', i);
            return a;
          })) : h('p', { class: 'sonhar-vazio' }, l.vazio));
      }));
    } else {
      const grupos = [];
      for (const x of dos('estrutura')) {
        const casa = x.lugar_id ? por(x.lugar_id) : null, chave = casa?.id ?? 0;
        let g = grupos.find(o => o.chave === chave);
        if (!g) grupos.push(g = { chave, casa, itens: [] });
        g.itens.push(x);
      }
      grupos.sort((a, b) => (a.chave === 0) - (b.chave === 0) || (a.casa?.ordem ?? 0) - (b.casa?.ordem ?? 0));
      gaveta.replaceChildren(h('section', { class: 'sonhar-gaveta-grupo de-obras' },
        h('h3', null, 'Estruturas', novo('Nova estrutura', () => abrirForma(null, null, 'estrutura'))),
        grupos.length ? grupos.map(g => h('div', { class: 'sonhar-obras' },
          h('h4', null, g.casa ? regiaoComLado(g.casa) : 'Em nenhum lugar certo'),
          g.itens.map(x => h('a', { class: 'sonhar-obra', href: `#sonhar/${x.id}` }, h('span', null, x.nome), x.planejado && h('span', { class: 'sonhar-planejado' }, 'Planejado')))))
          : h('p', { class: 'sonhar-vazio' }, 'Nenhuma estrutura anotada ainda.')));
    }
  }
  function abrirGaveta(qual) {
    gavetaAberta = qual;
    encherGaveta(qual);
    gaveta.dataset.qual = qual;
    gaveta.hidden = false;
    gaveta.classList.remove('abrindo'); void gaveta.offsetWidth; gaveta.classList.add('abrindo');
    acertarCantos();
  }
  function fecharGaveta() {
    if (!gavetaAberta) return false;
    gavetaAberta = null;
    gaveta.hidden = true;
    gaveta.replaceChildren();
    acertarCantos();
    return true;
  }
  // Escolher algo, ou clicar fora da gaveta (e fora das abas), fecha a gaveta.
  // O rasgo da criatura escolhida se abre de onde estava o ícone dela (guardado antes de a gaveta fechar).
  let deIcone = null;
  gaveta.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const r = (a.querySelector('.sonhar-bolha') || a).getBoundingClientRect();
    deIcone = { href: a.getAttribute('href'), x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.max(80, r.width) };
    fecharGaveta();
  });
  // Esse clique de fora só fecha a gaveta: não chega ao mapa (não aproxima uma região sem querer).
  let engolir = false;
  raiz.addEventListener('pointerdown', e => {
    if (gavetaAberta && !gaveta.contains(e.target) && !abasTopo.contains(e.target) && !forma?.contains(e.target)) { fecharGaveta(); engolir = true; }
  });
  raiz.addEventListener('click', e => { if (engolir) { engolir = false; e.stopPropagation(); e.preventDefault(); } }, true);
  raiz.addEventListener('pointerup', () => setTimeout(() => { engolir = false; }, 0));
  function seguir(lado) {
    const a = passos[lado < 0 ? 0 : 1];
    if (a.hidden) return false;
    entrada = lado;
    location.hash = a.getAttribute('href');
    return true;
  }
  // Indo para o vizinho, o rasgo dele se abre do lado de onde ele vem.
  const doLado = (lado, id) => ({ x: innerWidth * (lado < 0 ? 0.06 : 0.94), y: innerHeight * 0.46, w: largura || 240, rasgo: portais.find(p => p.id === id)?.rasgo });

  // revelarAgora: a primeira cena depois da intro não se rasga; ela aparece com a névoa se dissipando.
  let revelarAgora = false;
  function trocarCena(nova, jaEsta) {
    const revelar = revelarAgora;
    revelarAgora = false;
    const velha = cena;
    const recua = !jaEsta && velha && ['criatura', 'estrutura'].includes(por(velha.id)?.tipo) && velha.volta.href === `#sonhar/${nova.id}`;
    const de = entrada && velha ? doLado(entrada, nova.id) : origemDe(nova.id);
    entrada = 0;
    cena = nova;
    // Voltando de uma criatura, o lugar já está atrás dela: é o rasgo dela que se fecha.
    if (recua) palco.insertBefore(nova.el, velha.el); else palco.append(nova.el);
    posicionar();
    // Vindo da intro: a névoa do céu se dissipa (o céu cresce, borra e some) enquanto o mapa clareia por trás.
    if (revelar) raiz.classList.add('revelando');
    else if (raiz.classList.contains('revelando')) raiz.style.setProperty('--revela', '0s');
    raiz.classList.add('em-cena');
    pausa = false;
    const topo = noTopo(nova.id);
    voltar.hidden = topo;
    voltar.textContent = nova.volta.nome;
    voltar.setAttribute('href', nova.volta.href);
    mudar.hidden = !api || topo;
    acertarCantos();
    const abriu = revelar ? dissipar(nova.el)
      : jaEsta || recua ? Promise.resolve() : rasgar(nova.el, de, false);
    if (velha) soltarCena(velha, recua ? rasgar(velha.el, origemDe(velha.id), true) : abriu);
    abriu.then(() => { if (cena === nova) { alto.classList.add('longe'); pararCeu(); } }).catch(() => {});
  }
  // O mapa aparecendo de dentro da névoa: espera o nome surgir e falhar no céu; aí a névoa (o céu inteiro, com o nome
  // e a falha) cresce, borra e se desfaz, e o mapa clareia por trás, de borrado e um pouco grande até assentar.
  // O tempo de espera fica em --revela (o CSS usa o mesmo para o céu sumir junto).
  function dissipar(el) {
    const espera = movimento() ? (emPassagem() ? 2.3 : 0.3) + 3.4 : 0;
    raiz.style.setProperty('--revela', `${espera}s`);
    const fim = () => { raiz.classList.remove('revelando'); raiz.classList.remove('chegando'); pararFalha(); };
    if (!movimento()) { fim(); return Promise.resolve(); }
    const anim = el.animate([
      { opacity: 0, filter: 'blur(22px) brightness(1.6) saturate(.6)', transform: 'scale(1.1)' },
      { opacity: 0.6, filter: 'blur(9px) brightness(1.25) saturate(.8)', transform: 'scale(1.045)', offset: 0.45 },
      { opacity: 1, filter: 'blur(0px) brightness(1) saturate(1)', transform: 'scale(1)' }],
    { duration: 3200, delay: espera * 1000, easing: 'cubic-bezier(.35, 0, .2, 1)', fill: 'backwards' });
    // Pulando a espera (clicando numa aba, por exemplo), a névoa vai embora na hora.
    return anim.finished.then(() => { anim.cancel(); fim(); }, fim);
  }
  function fecharCena(depressa) {
    if (!cena) return;
    const velha = cena;
    cena = null;
    alto.classList.remove('longe');
    raiz.classList.remove('em-cena');
    voltar.hidden = mudar.hidden = true;
    acertarCantos();
    if (aberto) tocarCeu();
    soltarCena(velha, depressa ? null : rasgar(velha.el, origemDe(velha.id), true));
  }

  // ---------- Dar forma a um sonho (criar e mudar) ----------
  // Desde a v125 só nascem criaturas e estruturas (lugares e ecos antigos ainda podem ser mudados).
  const TIPOS = [['criatura', 'Criatura'], ['estrutura', 'Estrutura']];
  function fecharForma() { forma?.remove(); forma = null; raiz.focus({ preventScroll: true }); }

  function abrirForma(x, queNatureza, queTipo) {
    if (!api) return;
    fecharForma();
    const aqui = cena && por(cena.id), casaInicial = aqui?.tipo === 'lugar' ? aqui.id : null;
    let natureza = queNatureza || naturezaDe(x || aqui || {});
    let tipo = x?.tipo || queTipo || 'criatura', fundo = x?.fundo || null, arquivo = null, tirarFoto = false;
    // Planejado: ainda não existe no Sonhar. Uma criatura nova já nasce planejada.
    const campoMitologia = h('input', { type: 'text', maxlength: '120', autocomplete: 'off', placeholder: 'ex.: Mitologia nórdica' });
    campoMitologia.value = x?.mitologia || '';
    const campoPlanejado = h('input', { type: 'checkbox' });
    campoPlanejado.checked = x ? !!x.planejado : true;
    const campoNome = h('input', { type: 'text', maxlength: '160', autocomplete: 'off' });
    campoNome.value = x?.nome || '';
    const rotuloNome = h('span', null, 'Nome');
    const campoTexto = h('textarea', { rows: '3', maxlength: '4000' });
    campoTexto.value = x?.texto || '';
    // A casa pode ser um lugar do céu ou uma região do mapa (as duas florestas levam o lado para não se confundirem).
    const regioes = dos('regiao'), lado = r => (regioes.filter(o => o.nome === r.nome).length > 1 ? ({ 'floresta-4': ' (oeste)', 'floresta-2': ' (leste)' }[r.mapa] || '') : '');
    const casa = h('select', null, h('option', { value: '' }, 'Em nenhum lugar certo'), dos('lugar').map(l => h('option', { value: String(l.id) }, l.nome)),
      regioes.length > 0 && h('optgroup', { label: 'No mapa' }, regioes.map(r => h('option', { value: String(r.id) }, r.nome + lado(r)))));
    casa.value = String((x ? x.lugar_id : casaInicial) ?? '');
    const rotuloCasa = h('span', null, 'Onde vive');
    // Todas as paisagens à vista, cada uma com o nome; a escolhida aparece no rótulo.
    const rotuloVista = h('span', null, 'Paisagem');
    const mostrarVista = () => { rotuloVista.textContent = fundo && paisagem(fundo) ? `Paisagem · ${nomeDaPaisagem(fundo)}` : 'Paisagem'; };
    const vistas = h('div', { class: 'sonhar-vistas' }, LIVRES.map(n => {
      const b = h('button', { type: 'button', 'aria-label': `Paisagem: ${nomeDaPaisagem(n)}`, 'aria-pressed': String(fundo === n), onclick: () => {
        fundo = fundo === n ? null : n;
        for (const outro of vistas.children) outro.setAttribute('aria-pressed', String(outro.dataset.vista === fundo));
        mostrarVista();
      } }, h('img', { src: paisagem(n).foto, alt: '', loading: 'lazy' }), h('span', { class: 'sonhar-vista-nome', 'aria-hidden': 'true' }, nomeDaPaisagem(n)));
      b.dataset.vista = n;
      return b;
    }));
    mostrarVista();
    const previa = h('img', { alt: '', hidden: true });
    const tirar = h('button', { type: 'button', class: 'sonhar-tirar', hidden: true, onclick: () => { arquivo = null; tirarFoto = true; previa.hidden = tirar.hidden = true; } }, 'tirar a foto');
    const mostrarPrevia = src => { previa.src = src; previa.hidden = tirar.hidden = false; };
    if (x && fotoDe(x)) mostrarPrevia(fotoDe(x));
    const escolher = h('input', { type: 'file', accept: 'image/*', onchange: e => {
      const f = e.currentTarget.files[0];
      if (f) { arquivo = f; tirarFoto = false; mostrarPrevia(URL.createObjectURL(f)); }
    } });
    const erro = h('p', { class: 'sonhar-erro', role: 'alert' });
    const titulo = h('h2', null, x ? x.nome : '');
    const guardar = h('button', { class: 'sonhar-guardar' }, 'Guardar');
    const linha = (classe, rotulo, campo) => h('label', { class: `sonhar-campo ${classe}` }, typeof rotulo === 'string' ? h('span', null, rotulo) : rotulo, campo);
    const escolhaTipo = h('div', { class: 'sonhar-tipos', role: 'radiogroup', 'aria-label': 'O que é' }, TIPOS.map(([v, r]) =>
      h('button', { type: 'button', role: 'radio', 'data-tipo': v, onclick: () => { tipo = v; acertar(); } }, r)));
    const escolhaNatureza = h('div', { class: 'sonhar-tipos so-criatura', role: 'radiogroup', 'aria-label': 'Sonho ou pesadelo' }, [['sonho', 'Sonho'], ['pesadelo', 'Pesadelo']].map(([v, r]) =>
      h('button', { type: 'button', role: 'radio', class: `de-${v}`, 'data-natureza': v, onclick: () => { natureza = v; acertar(); } }, r)));
    // Na hora de criar um eco, a lista dos que já passam no céu, para tirar os que não quer mais.
    const listaEcos = h('div', { class: 'sonhar-campo so-eco sonhar-lista-ecos' });
    // Num eco, o "texto" é quem disse a frase.
    const campoAutor = h('input', { type: 'text', maxlength: '80', autocomplete: 'off' });
    campoAutor.value = x?.tipo === 'eco' ? x.texto || '' : '';
    const desenharEcos = () => listaEcos.replaceChildren(h('span', null, 'Os que já passam no céu'), ...dos('eco').map(e =>
      h('p', null, h('span', null, e.nome, e.texto && h('em', { class: 'sonhar-lista-autor' }, ` — ${e.texto}`)), h('button', { type: 'button', 'aria-label': `Tirar o eco: ${e.nome}`, title: 'Tirar', onclick: async ev => {
        ev.currentTarget.disabled = true;
        try { await api.remover(e.id); await recarregar(); desenharEcos(); } catch (er) { erro.textContent = 'Não consegui tirar: ' + er.message; }
      } }, '×'))));
    let certeza = false;
    const apagar = x && h('button', { type: 'button', class: 'sonhar-apagar', onclick: async () => {
      if (!certeza) { certeza = true; apagar.textContent = 'Apagar mesmo?'; return; }
      apagar.disabled = true;
      try {
        await api.remover(x.id);
        if (x.foto) await api.apagarFoto(x.foto).catch(() => {});
        await recarregar();
        fecharForma();
        location.hash = '#sonhar';
      } catch (er) { apagar.disabled = false; erro.textContent = 'Não consegui apagar: ' + er.message; }
    } }, 'Apagar');

    const caixa = h('form', { class: 'sonhar-caixa', novalidate: true, onsubmit: async e => {
      e.preventDefault();
      const valor = campoNome.value.trim();
      if (!valor) { erro.textContent = tipo === 'eco' ? 'Escreva o que o eco diz.' : 'Falta o nome.'; campoNome.focus(); return; }
      guardar.disabled = true; erro.textContent = '';
      try {
        const campos = { nome: valor };
        if (tipo !== 'eco') {
          campos.texto = campoTexto.value.trim() || null;
          campos.fundo = fundo;
          const temCasa = tipo === 'criatura' || tipo === 'estrutura';
          // Num lugar ou região antigos, a casa fica como estava.
          if (temCasa) campos.lugar_id = casa.value ? Number(casa.value) : null;
          campos.natureza = tipo === 'criatura' ? natureza : null;
          if (tipo === 'criatura') campos.mitologia = campoMitologia.value.trim() || null;
          if (temCasa) campos.planejado = campoPlanejado.checked;
          if (arquivo) campos.foto = await api.enviarFoto(arquivo, valor);
          else if (tirarFoto) campos.foto = null;
        } else campos.texto = campoAutor.value.trim() || null;
        if (x) await api.mudar(x.id, campos);
        else await api.adicionar({ tipo, ordem: dos(tipo).reduce((m, o) => Math.max(m, o.ordem), 0) + 1, ...campos });
        if (x?.foto && 'foto' in campos) await api.apagarFoto(x.foto).catch(() => {});
        await recarregar();
        if (tipo === 'eco' && !x) { campoNome.value = campoAutor.value = ''; desenharEcos(); guardar.disabled = false; campoNome.focus(); return; }
        fecharForma();
        tocarPeso(2);
        // Criando de uma gaveta, ela se abre de novo já com a novidade.
        if (!x && (tipo === 'criatura' || tipo === 'estrutura') && cena?.id !== SERES && cena?.id !== ESTRUTURAS && por(cena?.id)?.tipo !== 'lugar') abrirGaveta(tipo === 'criatura' ? SERES : ESTRUTURAS);
      } catch (er) { guardar.disabled = false; erro.textContent = 'Não consegui guardar: ' + er.message; }
    } },
      titulo,
      !x && escolhaTipo,
      escolhaNatureza,
      linha('', rotuloNome, campoNome),
      linha('so-eco', 'Quem disse', campoAutor),
      linha('so-criatura', 'Mitologia', campoMitologia),
      linha('sem-eco', 'O que é', campoTexto),
      linha('com-casa', rotuloCasa, casa),
      h('label', { class: 'sonhar-campo com-casa sonhar-marca' }, campoPlanejado, h('span', null, 'Planejado (ainda não existe no Sonhar)')),
      h('div', { class: 'sonhar-campo sem-eco' }, rotuloVista, vistas),
      h('div', { class: 'sonhar-campo sem-eco' }, h('span', null, 'Foto'), h('div', { class: 'sonhar-foto' }, previa, h('label', { class: 'sonhar-escolher' }, 'Escolher foto', escolher), tirar)),
      listaEcos, erro,
      h('div', { class: 'sonhar-botoes' }, apagar, h('button', { type: 'button', class: 'sonhar-cancelar', onclick: fecharForma }, 'Fechar'), guardar));
    function acertar() {
      caixa.dataset.tipo = tipo;
      rotuloNome.textContent = tipo === 'eco' ? 'O que o eco diz' : 'Nome';
      rotuloCasa.textContent = tipo === 'estrutura' ? 'Onde fica' : 'Onde vive';
      if (!x) titulo.textContent = tipo === 'estrutura' ? 'Erguer uma estrutura' : natureza === 'pesadelo' ? 'Dar forma a um pesadelo' : 'Dar forma a um sonho';
      for (const b of escolhaTipo.children) b.setAttribute('aria-checked', String(b.dataset.tipo === tipo));
      for (const b of escolhaNatureza.children) b.setAttribute('aria-checked', String(b.dataset.natureza === natureza));
    }
    caixa.addEventListener('input', () => { erro.textContent = ''; });
    acertar(); desenharEcos();
    forma = h('div', { class: 'sonhar-forma', onpointerdown: e => { if (e.target === forma) fecharForma(); } }, caixa);
    raiz.append(forma);
    if (!semMouse.matches) campoNome.focus();
  }

  // ---------- Dados ----------
  async function buscarFotos() {
    const faltam = itens.map(x => x.foto).filter(f => f && !enderecos.has(f));
    if (!faltam.length || !api) return false;
    try { for (const [c, url] of await api.enderecos(faltam)) enderecos.set(c, url); } catch (er) { console.warn('Fotos do sonho indisponíveis:', er); return false; }
    return true;
  }
  async function recarregar() {
    itens = await api.carregar();
    await buscarFotos();
    redesenhar();
  }
  function redesenhar() {
    const id = cena?.id;
    vagantes = [];
    desenharCeu();
    if (gavetaAberta) encherGaveta(gavetaAberta);
    if (id == null) return;
    if (id === SERES) { abrirSeres(true); return; }
    if (id === ESTRUTURAS) { abrirEstruturas(true); return; }
    if (id === MAPA) { abrirMapa(true); return; }
    const x = por(id);
    if (x) abrirCena(x, true); else fecharCena(true);
  }

  // ---------- Abrir e fechar ----------
  function abrir(alvo) {
    // Sem alvo (ou um que não abre nada, como um eco), é o mapa: ele é a casa do Sonhar.
    const seres = alvo === SERES, obras = alvo === ESTRUTURAS, x = alvo && !seres && !obras && alvo !== MAPA ? por(alvo) : null;
    const abreCena = x && ['lugar', 'criatura', 'estrutura'].includes(x.tipo);
    const mapa = !seres && !obras && !abreCena;
    if (!aberto) {
      aberto = true;
      preparar();
      raiz.hidden = false;
      // Chegando pela névoa, o céu espera o olho se abrir para se mostrar.
      raiz.style.setProperty('--chegada', emPassagem() ? '2.3s' : '.3s');
      inicioChegada = performance.now(); atrasoChegada = emPassagem() ? 2.3 : 0.3;
      raiz.classList.remove('chegando'); void raiz.offsetWidth; raiz.classList.add('chegando');
      clearTimeout(relogioChegada);
      relogioChegada = setTimeout(() => raiz.classList.remove('chegando'), emPassagem() ? 10500 : 8000);
      falhar(emPassagem() ? 2.1 : 0.25, emPassagem() ? 4.2 : 3.2, surtos);
      document.documentElement.classList.add('no-sonhar');
      dispatchEvent(new CustomEvent('sonhar', { detail: { aberto: true } }));
      desenharCeu();
      buscarFotos().then(veio => { if (veio && aberto) redesenhar(); });
      tocarCeu();
      requestAnimationFrame(quadro);
      clearTimeout(relogioEco);
      raiz.focus({ preventScroll: true });
      // A intro (o céu, o nome e a falha) toca, e a névoa se dissipa mostrando a primeira tela.
      revelarAgora = true;
      if (seres) abrirSeres(true);
      else if (obras) abrirEstruturas(true);
      else if (abreCena) abrirCena(x, true);
      else abrirMapa(true);
      return;
    }
    fecharForma();
    if (seres) { if (cena?.id !== SERES) { tocarPeso(5); abrirSeres(false); } }
    else if (obras) { if (cena?.id !== ESTRUTURAS) { tocarPeso(3); abrirEstruturas(false); } }
    else if (abreCena) { if (cena?.id !== x.id) { tocarPeso(Math.max(0, dos(x.tipo).indexOf(x))); abrirCena(x, false); } }
    else if (cena?.id !== MAPA) { tocarPeso(4); abrirMapa(false); }
  }
  function fechar() {
    if (!aberto) return;
    aberto = false;
    fecharForma(); fecharGaveta(); fecharCena(true);
    pararFalha();
    clearTimeout(relogioEco);
    ecos.replaceChildren();
    pararCeu();
    raiz.hidden = true;
    document.documentElement.classList.remove('no-sonhar');
    dispatchEvent(new CustomEvent('sonhar', { detail: { aberto: false } }));
  }
  // O teclado: Esc volta um passo, as setas passam de um lugar para o vizinho, e o Tab não sai do sonho
  // (nem da caixa, quando ela está aberta).
  const escrevendo = el => !!el?.closest?.('input, textarea, select, [contenteditable]');
  function prender(e) {
    const onde = forma ? [forma] : [raiz, ...document.querySelectorAll('.musica-controle')];
    const todos = onde.flatMap(c => [...c.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')])
      .filter(el => !el.disabled && !el.closest('[hidden]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    if (!todos.length) return;
    e.preventDefault();
    const i = todos.indexOf(document.activeElement);
    const proximo = i < 0 ? (e.shiftKey ? todos.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + todos.length) % todos.length;
    todos[proximo].focus();
  }
  const teclado = e => {
    if (!aberto || emPassagem()) return;
    if (e.key === 'Tab') { prender(e); return; }
    if (e.key === 'Escape') {
      if (forma) fecharForma();
      else if (fecharGaveta()) { /* a gaveta fecha antes de tudo */ }
      else if (cena && !noTopo(cena.id)) location.hash = voltar.getAttribute('href');
      else acordar();
      return;
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !forma && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !escrevendo(e.target)) {
      if (seguir(e.key === 'ArrowLeft' ? -1 : 1)) e.preventDefault();
    }
  };
  addEventListener('keydown', teclado);
  // No celular, arrastar o dedo de lado também passa para o vizinho.
  let toque = null;
  raiz.addEventListener('pointerdown', e => { toque = e.pointerType === 'touch' && cena && !forma ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  raiz.addEventListener('pointerup', e => {
    if (!toque || e.pointerType !== 'touch') return;
    const dx = e.clientX - toque.x, dy = e.clientY - toque.y, rapido = performance.now() - toque.t < 700;
    toque = null;
    if (rapido && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) seguir(dx < 0 ? 1 : -1);
  });
  raiz.addEventListener('pointercancel', () => { toque = null; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !aberto) return;
    (cena ? [...cena.el.querySelectorAll('video')] : filmesDoCeu()).forEach(v => v.play().catch(() => {}));
  });

  // O céu, para a passagem deixar vazar pedaços dele: o vídeo, ou a foto enquanto o vídeo não chega.
  const vista = () => (ceuVideo?.readyState >= 2 ? ceuVideo : ceu.querySelector('img'));
  return { abrir, fechar, preparar, vista, aberto: () => aberto };
}
