// Temas do fundo: com certas fichas abertas, o fundo inteiro vira um vídeo de verdade (fundo/temas/*.mp4).
// Qual ficha usa qual tema vem do banco (tabela "temas"). Os vídeos são do Mixkit e do Coverr (uso livre),
// já preparados: cor ajustada, sem som, e com o fim emendado no começo para repetir sem tranco.
//
// Cada tema tem: ceu (5 cores que seguram o lugar até o vídeo chegar), nevoa (cor da névoa), veu (quanto o
// vídeo escurece para o texto ficar legível, de 0 a 1), foco (a parte do vídeo que fica na tela quando ela é
// estreita) e floresta (se as árvores do site continuam na frente do vídeo).

export const TEMAS = {
  arvore: { ceu: ['#07061a', '#110d31', '#1a1338', '#241a44', '#2c2150'], nevoa: [96, 80, 150], veu: 0.34, foco: '46% 40%', floresta: true },
  enso: { ceu: ['#1a0406', '#2a0608', '#3a080a', '#1c0506', '#0a0304'], nevoa: [110, 30, 34], veu: 0.24, foco: '64% 50%', floresta: true },
  olhos: { ceu: ['#0a0604', '#140b06', '#1c1008', '#22140a', '#1a0f08'], nevoa: [150, 94, 54], veu: 0.28, foco: '73% 50%' },
  velas: { ceu: ['#040203', '#070304', '#0c0505', '#160906', '#1f0d07'], nevoa: [142, 70, 40], veu: 0.22, foco: '60% 60%' },
  chuva: { ceu: ['#030408', '#05070c', '#080b12', '#0b0e16', '#0d1018'], nevoa: [90, 110, 150], veu: 0.18, foco: '36% 50%' },
  seda: { ceu: ['#12040f', '#1c0718', '#260a20', '#2c0c26', '#220a1e'], nevoa: [150, 60, 130], veu: 0.14, foco: '60% 50%' },
  vinhas: { ceu: ['#16201f', '#222622', '#2c2a20', '#2c2414', '#1c170c'], nevoa: [206, 150, 96], veu: 0.48, foco: '74% 40%' },
  corvos: { ceu: ['#05060a', '#080a10', '#0b0d14', '#0e1018', '#0c0e15'], nevoa: [86, 92, 140], veu: 0.4, foco: '61% 45%' },
  mariposas: { ceu: ['#030504', '#050806', '#080a0c', '#0c0a14', '#100c18'], nevoa: [116, 76, 190], veu: 0.32, foco: '52% 55%' },
  vale: { ceu: ['#0e1614', '#14201c', '#182620', '#14201a', '#0c1410'], nevoa: [124, 172, 134], veu: 0.36, foco: '50% 60%' },
  cha: { ceu: ['#0a0403', '#140806', '#1e0e08', '#2a160a', '#2c180a'], nevoa: [172, 118, 66], veu: 0.44, foco: '72% 60%' },
  pulso: { ceu: ['#030a03', '#061206', '#0a1c08', '#0e260a', '#0c2008'], nevoa: [70, 150, 70], veu: 0.44, foco: '30% 50%' },
  fada: { ceu: ['#0a100c', '#0e1611', '#121c14', '#141c12', '#10160c'], nevoa: [150, 190, 130], veu: 0.3, foco: '30% 50%' },
  tinta: { ceu: ['#030208', '#08060f', '#100b1c', '#171028', '#1a122e'], nevoa: [96, 84, 130], veu: 0.3, foco: '64% 50%' },
};

const VERSAO = 'v=102';
const DURA = 1700;          // a troca, em milissegundos (o CSS usa 1,6 s)

// camada: o fundo do site. antesDe: o elemento que fica na frente do vídeo (a primeira camada de árvores).
export function criarTemas(camada, antesDe) {
  let atual = null, entrouEm = 0, desvio = 0;

  function montar(nome, parado) {
    const tema = TEMAS[nome];
    const cena = document.createElement('div'), meio = document.createElement('div');
    cena.className = 'fundo-cena';
    meio.className = 'fundo-cena-meio';
    cena.style.setProperty('--veu', tema.veu);
    meio.style.setProperty('--foco', tema.foco);
    meio.style.transform = `translate3d(${desvio}px, 0, 0)`;
    const capa = `fundo/temas/${nome}.webp?${VERSAO}`;
    meio.style.backgroundImage = `url(${capa})`;
    const x = { nome, tema, cena, meio, video: null };
    // Quem pede menos movimento, ou economiza dados, fica só com a primeira imagem do vídeo.
    if (!parado && !navigator.connection?.saveData) {
      const v = document.createElement('video');
      v.muted = v.defaultMuted = v.loop = v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.disablePictureInPicture = true;
      v.preload = 'auto';
      meio.append(v);
      x.video = v;
      // Passando depressa por várias fichas, não baixa o vídeo de nenhuma.
      setTimeout(() => {
        if (atual !== x) return;
        v.src = `fundo/temas/${nome}.mp4?${VERSAO}`;
        v.play().catch(() => { /* o navegador não deixou tocar sozinho: fica a imagem */ });
      }, 350);
    }
    cena.append(meio);
    camada.insertBefore(cena, antesDe);
    // A cena só acende com a imagem na mão (ou depois de um segundo, se ela demorar).
    let acesa = false;
    const acender = () => { if (acesa || atual !== x) return; acesa = true; void cena.offsetWidth; cena.classList.add('acesa'); };
    const img = new Image();
    img.onload = acender; img.src = capa;
    setTimeout(acender, parado ? 0 : 1000);
    return x;
  }

  // Indo para outra cena, a velha fica por baixo até a nova cobrir; saindo de vez, ela se apaga.
  function tirar(x, parado, vemOutra) {
    if (!vemOutra) x.cena.classList.remove('acesa');
    setTimeout(() => {
      if (x.video) { x.video.pause(); x.video.removeAttribute('src'); x.video.load(); }
      x.cena.remove();
    }, parado ? (vemOutra ? 300 : 0) : vemOutra ? DURA + 1200 : DURA);
  }

  // Ao voltar para a aba, alguns celulares deixam o vídeo parado.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) atual?.video?.play().catch(() => {}); });

  return {
    mudar(nome, parado) {
      if (!TEMAS[nome]) nome = null;
      if ((atual?.nome || null) === nome) return false;
      const velho = atual;
      atual = nome ? montar(nome, parado) : null;
      if (velho) tirar(velho, parado, !!atual);
      entrouEm = performance.now();
      for (let i = 0; i < 5; i++) {
        if (atual) document.body.style.setProperty(`--ceu-${i + 1}`, atual.tema.ceu[i]);
        else document.body.style.removeProperty(`--ceu-${i + 1}`);
      }
      const marca = document.body.dataset;
      if (atual) marca.tema = nome; else delete marca.tema;
      if (atual?.tema.floresta) marca.temaFloresta = 'sim'; else delete marca.temaFloresta;
      return true;
    },
    // O vídeo já cobriu o céu: o resto do fundo não precisa mais ser desenhado.
    cobre: () => !!atual && performance.now() - entrouEm > DURA + 600,
    floresta: () => !!atual?.tema.floresta,
    nevoa: () => atual?.tema.nevoa || null,
    mover(px) { desvio = px; if (atual) atual.meio.style.transform = `translate3d(${px.toFixed(1)}px, 0, 0)`; },
  };
}
