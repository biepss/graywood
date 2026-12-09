// Música de fundo: "Winterfell" (Ramin Djawadi), tocada pelo player oficial do YouTube, escondido.
// O navegador só deixa tocar som depois que a pessoa clica ou aperta uma tecla na página,
// então a música começa no primeiro clique (o de "Entrar", por exemplo).
// O botão ♪ no canto liga e desliga, e a barra ao lado dele muda o volume;
// as duas escolhas ficam guardadas neste navegador.

const VIDEO = 'fyY8H6KYIkw';
const VOLUME_INICIAL = 30;          // de 0 a 100: fundo, sem cobrir os sons do site
const CHAVE = 'graywood-musica';
const CHAVE_VOLUME = 'graywood-musica-volume';

let ligada = localStorage.getItem(CHAVE) !== 'nao';
const guardado = Number(localStorage.getItem(CHAVE_VOLUME));
let volume = localStorage.getItem(CHAVE_VOLUME) !== null && guardado >= 0 && guardado <= 100 ? guardado : VOLUME_INICIAL;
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

// Barra de volume: aparece ao passar o mouse sobre o ♪ (no celular fica sempre à mostra).
const barra = document.createElement('input');
barra.type = 'range';
barra.className = 'musica-volume';
barra.min = '0'; barra.max = '100'; barra.step = '1';
barra.value = String(volume);
barra.setAttribute('aria-label', 'Volume da música');

const controle = document.createElement('div');
controle.className = 'musica-controle';
controle.append(barra, botao);

function pintarBarra() {
  barra.style.setProperty('--cheio', `${volume}%`);
  barra.title = `Volume: ${volume}`;
}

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
          player.setVolume(volume);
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

function ligar(sim) {
  ligada = sim;
  localStorage.setItem(CHAVE, ligada ? 'sim' : 'nao');
  marcar();
  if (ligada) tocar();
  else { querTocar = false; if (pronto) player.pauseVideo(); }
}

botao.addEventListener('click', () => ligar(!ligada));

barra.addEventListener('input', () => {
  volume = Number(barra.value);
  localStorage.setItem(CHAVE_VOLUME, String(volume));
  pintarBarra();
  if (pronto) player.setVolume(volume);
  // Subir o volume com a música desligada liga de novo.
  if (volume > 0 && !ligada) ligar(true);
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
pintarBarra();
document.body.append(caixa, controle);
// Já deixa o player pronto alguns segundos depois de abrir, para o som sair logo no primeiro clique.
addEventListener('load', () => setTimeout(() => { if (ligada) carregarApi(); }, 2500));
