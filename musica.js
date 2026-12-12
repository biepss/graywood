// Música de fundo: a playlist (tabela "musicas") tocada pelo player oficial do YouTube, escondido.
// O navegador só deixa tocar som depois que a pessoa clica ou aperta uma tecla na página,
// então a música começa no primeiro clique (o de "Entrar", por exemplo).
//
// No canto de baixo: ♪ liga e desliga (e lembra na próxima visita); ao passar o mouse
// (no celular, sempre) aparecem voltar, pausar, próxima, "repetir esta música", o volume e quanto da
// música já passou (um anel em volta do ♪ mostra isso mesmo fechado). Quando uma música acaba,
// vem a seguinte da lista; depois da última, a lista recomeça.
// Antes do login o banco não deixa ler a lista, então vale a última lista vista neste navegador.
//
// Algumas fichas têm um tema (pedirTema): com a ficha aberta por uns segundos, a playlist some devagar e
// entra a música da pessoa (ou o silêncio); ao sair, a playlist volta do ponto em que estava. Pular de
// música, ou escolher uma na Playlist, dispensa o tema até a pessoa sair daquela ficha.
// A parte escondida do site também tem a sua música, pedida com uma espera própria (para entrar junto com ela).

const CHAVE = 'graywood-musica';
const CHAVE_VOLUME = 'graywood-musica-volume';
const CHAVE_REPETIR = 'graywood-musica-repetir';
const CHAVE_FAIXA = 'graywood-musica-faixa';
const CHAVE_LISTA = 'graywood-playlist';
const VOLUME_INICIAL = 30;          // de 0 a 100: fundo, sem cobrir os sons do site
const LISTA_INICIAL = [
  { video_id: 'fyY8H6KYIkw', titulo: 'Winterfell', artista: 'Ramin Djawadi' },
  { video_id: '6NZzjs3_VwY', titulo: 'Burden the Heavens', artista: 'Sabrina Jordan' },
];

const lerJson = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };

let ligada = localStorage.getItem(CHAVE) !== 'nao';
let repetir = localStorage.getItem(CHAVE_REPETIR) === 'sim';
const guardado = Number(localStorage.getItem(CHAVE_VOLUME));
let volume = localStorage.getItem(CHAVE_VOLUME) !== null && guardado >= 0 && guardado <= 100 ? guardado : VOLUME_INICIAL;
let lista = lerJson(CHAVE_LISTA, null);
if (!Array.isArray(lista) || !lista.length) lista = LISTA_INICIAL;
let atual = localStorage.getItem(CHAVE_FAIXA);
if (!lista.some(m => m.video_id === atual)) atual = lista[0].video_id;

let player = null, pronto = false, querTocar = false, apiPedida = false, carregada = null;
let pausada = false, tocandoAgora = false;
let tema = null;                         // { video_id, titulo, artista }, { silencio: true } ou null
let voltarEm = 0;                        // segundo em que a playlist parou quando o tema entrou
let direcao = 1, errosSeguidos = 0;     // para onde pular quando um vídeo não toca
const ouvintes = new Set();
const avisar = () => ouvintes.forEach(fn => { try { fn(); } catch (erro) { console.warn(erro); } });

// ---------- O que o resto do site usa ----------

export const musicaAtual = () => lista.find(m => m.video_id === atual) || null;
export const estaTocando = () => ligada && !pausada && tocandoAgora;
// A capa de cada música é a imagem pública do vídeo no YouTube (320×180).
export const capaDe = videoId => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
export const repetindo = () => repetir;
export const musicaLigada = () => ligada;
export function aoMudarMusica(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }

// A lista vinda do banco (depois do login) substitui a guardada.
export function definirLista(nova) {
  const limpa = (nova || []).filter(m => /^[\w-]{11}$/.test(m.video_id))
    .map(({ id, video_id, titulo, artista }) => ({ id, video_id, titulo, artista }));
  if (!limpa.length) return;
  lista = limpa;
  localStorage.setItem(CHAVE_LISTA, JSON.stringify(lista));
  // Se a música atual saiu da lista, ela termina e a próxima é a primeira.
  avisar();
}

export function tocarMusica(videoId) {
  if (!lista.some(m => m.video_id === videoId)) return;
  largarTema();
  trocar(videoId);
  if (!ligada) ligar(true);
  else tocar();
}

export function alternarRepetir() {
  repetir = !repetir;
  localStorage.setItem(CHAVE_REPETIR, repetir ? 'sim' : 'nao');
  marcar();
  avisar();
}

// Próxima e anterior: dão a volta na lista e sempre tocam (mesmo se estava pausada).
function pular(passo, sozinha) {
  direcao = passo;
  if (!sozinha) largarTema();
  const i = Math.max(0, lista.findIndex(m => m.video_id === atual));
  trocar(lista[(i + passo + lista.length) % lista.length].video_id);
  pausada = false;
  if (ligada) tocar();
}
export const proximaMusica = () => pular(1);
export const musicaAnterior = () => pular(-1);

// Pausar e continuar: vale só para agora. O ♪ é que guarda "sem música" para as próximas visitas.
export function pausarOuTocar() {
  if (tema?.silencio && ligada && !pausada) largarTema();      // tocar durante o silêncio: a playlist volta
  if (!ligada) { pausada = false; ligar(true); return; }
  if (tocandoAgora) { pausada = true; querTocar = false; if (pronto) player.pauseVideo(); }
  else { pausada = false; tocar(); }
  marcar();
}

// ---------- O tema da ficha aberta ----------

const ESPERA_ENTRAR = 3000, ESPERA_SAIR = 1500;   // passar depressa por várias fichas não troca nada
const chaveDoTema = t => (t ? t.video_id || 'silencio' : '');
let temaPedido = '', temaRecusado = '', relogioTema = 0, vezDoTema = 0;

export function pedirTema(novo, espera = ESPERA_ENTRAR) {
  const chave = chaveDoTema(novo);
  if (chave !== temaRecusado) temaRecusado = '';
  else if (chave) return;
  if (chave === temaPedido) return;
  temaPedido = chave;
  clearTimeout(relogioTema);
  if (chave === chaveDoTema(tema)) return;
  relogioTema = setTimeout(() => aplicarTema(novo || null), chave ? espera : ESPERA_SAIR);
}

async function aplicarTema(novo) {
  const vez = ++vezDoTema;
  const soando = pronto && estaTocando();
  if (!tema && pronto && carregada === atual) voltarEm = player.getCurrentTime?.() || 0;
  tema = novo;
  marcar();
  avisar();
  if (!pronto) return;                                  // o player ainda vai chegar: ele já começa na faixa certa
  if (soando) await esvanecer(0, 1300);
  if (vez !== vezDoTema) return;
  if (!ligada || pausada || !querTocar) { fator = 1; aplicarVolume(); return; }
  if (tema?.silencio) { player.pauseVideo(); return; }
  fator = 0; aplicarVolume();
  tocar();
  esvanecer(1, 2200);
}

// A pessoa escolheu outra música no meio do tema: ele sai de cena (e não volta enquanto a ficha for a mesma).
function largarTema() {
  clearTimeout(relogioTema);
  if (!tema) { if (temaPedido) temaRecusado = temaPedido; return; }
  temaRecusado = chaveDoTema(tema);
  tema = null;
  vezDoTema++;
  clearInterval(relogioVolume);
  fator = 1;
  if (pronto) aplicarVolume();
}

// O volume da barra vezes o "fator" (de 0 a 1), que é por onde a música some e volta devagar.
let fator = 1, relogioVolume = 0, fimDoVolume = null;
const aplicarVolume = () => player?.setVolume?.(Math.round(volume * fator));
function esvanecer(alvo, ms) {
  clearInterval(relogioVolume);
  fimDoVolume?.();
  return new Promise(ok => {
    fimDoVolume = ok;
    const de = fator, inicio = performance.now();
    relogioVolume = setInterval(() => {
      const k = Math.min(1, (performance.now() - inicio) / ms);
      fator = de + (alvo - de) * k;
      aplicarVolume();
      if (k >= 1) { clearInterval(relogioVolume); fimDoVolume = null; ok(); }
    }, 60);
  });
}

// ---------- Player ----------

function trocar(videoId) {
  if (videoId !== atual) { progresso.value = '0'; mostrarTempo(0, 0); }   // música nova começa do zero
  voltarEm = 0;
  atual = videoId;
  localStorage.setItem(CHAVE_FAIXA, atual);
  marcar();
  avisar();
}

function tocar() {
  if (!ligada || pausada) return;
  querTocar = true;
  carregarApi();
  if (!pronto || tema?.silencio) return;
  const faixa = tema?.video_id || atual;
  if (carregada !== faixa) {
    carregada = faixa;
    player.loadVideoById({ videoId: faixa, startSeconds: faixa === atual && !tema ? voltarEm : 0 });
  } else player.playVideo();
  if (!tema) voltarEm = 0;
}

// O player do YouTube é pesado: só é buscado depois que o site abriu, para não atrasar a entrada.
function carregarApi() {
  if (apiPedida) return;
  apiPedida = true;
  window.onYouTubeIframeAPIReady = () => {
    carregada = atual;
    player = new YT.Player(alvo, {
      width: 200, height: 200, videoId: atual,
      playerVars: { autoplay: 0, controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: () => {
          pronto = true;
          aplicarVolume();
          if (querTocar && ligada) tocar();
        },
        onStateChange: e => {
          const agora = e.data === YT.PlayerState.PLAYING ? true
            : e.data === YT.PlayerState.BUFFERING ? tocandoAgora : false;
          if (agora !== tocandoAgora) { tocandoAgora = agora; marcar(); avisar(); }
          if (e.data === YT.PlayerState.PLAYING) errosSeguidos = 0;
          if (e.data !== YT.PlayerState.ENDED || !ligada) return;
          if (repetir || tema) { player.seekTo(0); player.playVideo(); }
          else pular(1, true);
        },
        // Vídeo removido ou que não deixa ser embutido: pula para a seguinte, no sentido
        // em que se estava andando (voltar continua voltando). Se nenhuma tocar, desiste.
        onError: e => {
          if (tema && carregada === tema.video_id) {          // o tema não toca aqui: fica a playlist
            console.warn('Tema indisponível (YouTube, erro ' + e.data + '): ' + carregada);
            largarTema(); marcar(); tocar();
            return;
          }
          console.warn('Música indisponível (YouTube, erro ' + e.data + '): ' + atual);
          if (++errosSeguidos < lista.length && ligada && !pausada) setTimeout(() => pular(direcao, true), 1500);
        },
      },
    });
  };
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  document.head.append(script);
}

function ligar(sim) {
  ligada = sim;
  if (sim) pausada = false;
  localStorage.setItem(CHAVE, ligada ? 'sim' : 'nao');
  marcar();
  avisar();
  if (ligada) tocar();
  else { querTocar = false; if (pronto) player.pauseVideo(); }
}

// ---------- Botões no canto ----------

const svg = corpo => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
const ICONE_REPETIR = svg('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><text x="12" y="15" font-size="7" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="sans-serif">1</text>');
const ICONE_PROXIMA = svg('<polygon points="5 4 15 12 5 20 5 4" fill="currentColor"/><line x1="19" y1="5" x2="19" y2="19"/>');
const ICONE_ANTERIOR = svg('<polygon points="19 20 9 12 19 4 19 20" fill="currentColor"/><line x1="5" y1="19" x2="5" y2="5"/>');
const ICONE_PAUSAR = svg('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>');
const ICONE_TOCAR = svg('<polygon points="7 4 20 12 7 20 7 4" fill="currentColor"/>');

const caixa = document.createElement('div');
caixa.className = 'musica-player';
caixa.setAttribute('aria-hidden', 'true');
const alvo = document.createElement('div');
caixa.append(alvo);

const criar = (tag, classe, extra = {}) => Object.assign(document.createElement(tag), { className: classe }, extra);

const botao = criar('button', 'musica', { type: 'button', textContent: '♪' });
const botaoRepetir = criar('button', 'musica-mini', { type: 'button', innerHTML: ICONE_REPETIR });
const botaoProxima = criar('button', 'musica-mini', { type: 'button', innerHTML: ICONE_PROXIMA, title: 'Próxima música' });
botaoProxima.setAttribute('aria-label', 'Próxima música');
const botaoAnterior = criar('button', 'musica-mini', { type: 'button', innerHTML: ICONE_ANTERIOR, title: 'Música anterior' });
botaoAnterior.setAttribute('aria-label', 'Música anterior');
const botaoPausar = criar('button', 'musica-mini musica-pausar', { type: 'button' });
// Voltar, pausar e próxima juntos; o repetir fica ao lado da barra de volume.
const botoes = criar('div', 'musica-botoes');
botoes.append(botaoAnterior, botaoPausar, botaoProxima);
const titulo = criar('span', 'musica-titulo');

// Barra de volume.
const barra = criar('input', 'musica-volume', { type: 'range', min: '0', max: '100', step: '1', value: String(volume) });
barra.setAttribute('aria-label', 'Volume da música');
const linha = criar('div', 'musica-linha');
linha.append(botaoRepetir, barra);

// ---------- Quanto da música já passou (a "barra de progresso") ----------
// No computador: ao passar o mouse, um cartão em cima mostra o nome, a barra (dá para clicar ou
// arrastar para pular a um ponto) e os tempos — quanto passou e quanto falta.
// Sempre, mesmo fechado: um anel dourado em volta do ♪ vai se fechando conforme a música anda.
// No celular: o tempo curto ("1:23 / 3:40") fica no alto da coluna de botões.
const formatar = segundos => {
  const s = Math.max(0, Math.floor(segundos || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const tempoPassou = criar('span', 'musica-tempo', { textContent: '0:00' });
const tempoFalta = criar('span', 'musica-tempo', { textContent: '--:--' });
const progresso = criar('input', 'musica-progresso', { type: 'range', min: '0', max: '1000', step: '1', value: '0' });
progresso.setAttribute('aria-label', 'Posição na música');
const linhaTempo = criar('div', 'musica-linha-tempo');
linhaTempo.append(tempoPassou, progresso, tempoFalta);
// A capa fica à esquerda do cartão; a mesma imagem, desfocada, tinge o fundo dele.
const capa = criar('img', 'musica-capa', { alt: '', decoding: 'async' });
const cartaoAgora = criar('div', 'musica-agora');
const textoAgora = criar('div', 'musica-agora-texto');
textoAgora.append(titulo, linhaTempo);
cartaoAgora.append(capa, textoAgora);
const tempoCurto = criar('span', 'musica-tempo-curto');

const controle = criar('div', 'musica-controle');
controle.append(cartaoAgora, tempoCurto, botoes, linha, botao);

let arrastando = false;
function mostrarTempo(foi, dur) {
  const fracao = dur > 0 ? Math.min(1, Math.max(0, foi / dur)) : 0;
  controle.style.setProperty('--andou', `${(fracao * 100).toFixed(2)}%`);
  progresso.style.setProperty('--cheio', `${(fracao * 100).toFixed(2)}%`);
  tempoPassou.textContent = formatar(foi);
  tempoFalta.textContent = dur > 0 ? '-' + formatar(dur - foi) : '--:--';
  tempoCurto.textContent = dur > 0 ? `${formatar(foi)} / ${formatar(dur)}` : '';
  progresso.setAttribute('aria-valuetext', dur > 0 ? `${formatar(foi)} de ${formatar(dur)}` : 'Sem música carregada');
}
function atualizarTempo() {
  if (!pronto || arrastando || document.hidden) return;
  const dur = player.getDuration?.() || 0, foi = player.getCurrentTime?.() || 0;
  progresso.value = String(dur > 0 ? Math.round((foi / dur) * 1000) : 0);
  mostrarTempo(foi, dur);
}
setInterval(atualizarTempo, 500);

// Arrastando: só mostra para onde vai; ao soltar, pula para lá.
progresso.addEventListener('input', () => {
  arrastando = true;
  const dur = pronto ? player.getDuration?.() || 0 : 0;
  mostrarTempo((Number(progresso.value) / 1000) * dur, dur);
});
progresso.addEventListener('change', () => {
  const dur = pronto ? player.getDuration?.() || 0 : 0;
  if (dur > 0) player.seekTo((Number(progresso.value) / 1000) * dur, true);
  arrastando = false;
  setTimeout(atualizarTempo, 150);
});

function marcar() {
  const texto = ligada ? 'Música ligada (clique para silenciar)' : 'Música desligada (clique para tocar)';
  botao.setAttribute('aria-pressed', String(ligada));
  botao.setAttribute('aria-label', texto);
  botao.title = texto;
  const textoRepetir = repetir ? 'Repetindo esta música (clique para seguir a lista)' : 'Repetir esta música';
  botaoRepetir.setAttribute('aria-pressed', String(repetir));
  botaoRepetir.setAttribute('aria-label', textoRepetir);
  botaoRepetir.title = textoRepetir;
  controle.classList.toggle('repetindo', repetir);
  const mostraPausar = ligada && !pausada && !tema?.silencio && (tocandoAgora || querTocar);
  botaoPausar.innerHTML = mostraPausar ? ICONE_PAUSAR : ICONE_TOCAR;
  const textoPausar = mostraPausar ? 'Pausar' : 'Tocar';
  botaoPausar.setAttribute('aria-label', textoPausar);
  botaoPausar.title = textoPausar;
  const m = tema && !tema.silencio ? tema : musicaAtual();
  titulo.textContent = tema?.silencio ? 'Silêncio' : m ? `${m.titulo || 'Sem título'}${m.artista ? ' · ' + m.artista : ''}` : '';
  if (m && capa.dataset.video !== m.video_id) {
    capa.dataset.video = m.video_id;
    capa.src = capaDe(m.video_id);
    cartaoAgora.style.setProperty('--capa', `url("${capaDe(m.video_id)}")`);
  }
  controle.classList.toggle('tocando', estaTocando());
  barra.style.setProperty('--cheio', `${volume}%`);
  barra.title = `Volume: ${volume}`;
}

botao.addEventListener('click', () => ligar(!ligada));
botaoRepetir.addEventListener('click', alternarRepetir);
botaoProxima.addEventListener('click', proximaMusica);
botaoAnterior.addEventListener('click', musicaAnterior);
botaoPausar.addEventListener('click', pausarOuTocar);

barra.addEventListener('input', () => {
  volume = Number(barra.value);
  localStorage.setItem(CHAVE_VOLUME, String(volume));
  marcar();
  if (pronto) aplicarVolume();
  // Subir o volume com a música desligada liga de novo.
  if (volume > 0 && !ligada) ligar(true);
});

// Primeiro clique ou tecla em qualquer lugar da página: a música começa.
const primeiroToque = evento => {
  if (evento.target.closest?.('button.musica, .musica-pausar')) return;
  removeEventListener('pointerdown', primeiroToque, true);
  removeEventListener('keydown', primeiroToque, true);
  tocar();
};
addEventListener('pointerdown', primeiroToque, true);
addEventListener('keydown', primeiroToque, true);

marcar();
document.body.append(caixa, controle);
// Já deixa o player pronto alguns segundos depois de abrir, para o som sair logo no primeiro clique.
addEventListener('load', () => setTimeout(() => { if (ligada) carregarApi(); }, 2500));
