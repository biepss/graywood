// Música de fundo: "Winterfell" (Ramin Djawadi), tocada pelo player oficial do YouTube, escondido.
// O navegador só deixa tocar som depois que a pessoa clica ou aperta uma tecla na página,
// então a música começa no primeiro clique (o de "Entrar", por exemplo).
// O botão ♪ no canto liga e desliga; a escolha fica guardada neste navegador.

const VIDEO = 'fyY8H6KYIkw';
const VOLUME = 30;                  // de 0 a 100: fundo, sem cobrir os sons do site
const CHAVE = 'graywood-musica';

let ligada = localStorage.getItem(CHAVE) !== 'nao';
let player = null, pronto = false, querTocar = false, apiPedida = false;

const caixa = document.createElement('div');
caixa.className = 'musica-player';
caixa.setAttribute('aria-hidden', 'true');
const alvo = document.createElement('div');
caixa.append(alvo);

const botao = document.createElement('button');
botao.type = 'button';
botao.className = 'musica';
botao.textContent = '♪';

function marcar() {
  const texto = ligada ? 'Música ligada (clique para silenciar)' : 'Música desligada (clique para tocar)';
  botao.setAttribute('aria-pressed', String(ligada));
  botao.setAttribute('aria-label', texto);
  botao.title = texto;
}

function tocar() {
  if (!ligada) return;
  querTocar = true;
  carregarApi();
  if (pronto) player.playVideo();
}

// O player do YouTube é pesado: só é buscado depois que o site abriu, para não atrasar a entrada.
function carregarApi() {
  if (apiPedida) return;
  apiPedida = true;
  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player(alvo, {
      width: 200, height: 200, videoId: VIDEO,
      playerVars: { autoplay: 0, controls: 0, disablekb: 1, playsinline: 1, rel: 0, loop: 1, playlist: VIDEO },
      events: {
        onReady: () => {
          pronto = true;
          player.setVolume(VOLUME);
          if (querTocar && ligada) player.playVideo();
        },
        // Recomeça do início quando acaba.
        onStateChange: e => { if (e.data === YT.PlayerState.ENDED && ligada) { player.seekTo(0); player.playVideo(); } },
        onError: e => console.warn('Música indisponível (YouTube, erro ' + e.data + ').'),
      },
    });
  };
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  document.head.append(script);
}

botao.addEventListener('click', () => {
  ligada = !ligada;
  localStorage.setItem(CHAVE, ligada ? 'sim' : 'nao');
  marcar();
  if (ligada) tocar();
  else { querTocar = false; if (pronto) player.pauseVideo(); }
});

// Primeiro clique ou tecla em qualquer lugar da página: a música começa.
const primeiroToque = evento => {
  if (evento.target === botao) return;
  removeEventListener('pointerdown', primeiroToque, true);
  removeEventListener('keydown', primeiroToque, true);
  tocar();
};
addEventListener('pointerdown', primeiroToque, true);
addEventListener('keydown', primeiroToque, true);

marcar();
document.body.append(caixa, botao);
// Já deixa o player pronto alguns segundos depois de abrir, para o som sair logo no primeiro clique.
addEventListener('load', () => setTimeout(() => { if (ligada) carregarApi(); }, 2500));
