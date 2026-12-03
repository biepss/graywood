// Som de "entrar num sonho", feito na hora pelo navegador (sem arquivos de áudio).
// Uma harpa sobe em escala pentatônica sobre um acorde que cresce devagar, tudo
// mergulhado num eco longo. Cada subaba começa numa nota diferente, então descer
// pela lateral toca uma escala.

const CHAVE = 'graywood-som';
const ESCALA = [0, 2, 4, 7, 9];      // pentatônica maior: nunca soa "errada"
const RE = 293.66;                   // a tônica é Ré
const VOLUME = 0.5;                  // pico em torno de -18 dB: presente, mas baixinho

let ctx = null, mestre = null, eco = null, seco = null;
let ligado = localStorage.getItem(CHAVE) !== 'nao';
const ouvintes = new Set();

export const somLigado = () => ligado;
export function aoMudarSom(fn) { ouvintes.add(fn); }
export function alternarSom() {
  ligado = !ligado;
  localStorage.setItem(CHAVE, ligado ? 'sim' : 'nao');
  ouvintes.forEach(fn => fn(ligado));
  if (ligado) tocarSonho(0);
}

// Eco: ruído que se apaga aos poucos, o jeito clássico de imitar uma sala enorme.
function criarEco(segundos, queda) {
  const n = Math.floor(ctx.sampleRate * segundos);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const entrada = Math.min(1, i / (ctx.sampleRate * 0.04));   // começa macio
      d[i] = (Math.random() * 2 - 1) * entrada * (1 - i / n) ** queda;
    }
  }
  const no = ctx.createConvolver();
  no.buffer = buf;
  return no;
}

function preparar() {
  if (ctx) return ctx.state === 'suspended' ? ctx.resume() : null;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const limite = ctx.createDynamicsCompressor();
  const brilho = ctx.createBiquadFilter();
  brilho.type = 'lowpass'; brilho.frequency.value = 5200;   // tira o "agudo de vidro"
  mestre = ctx.createGain(); mestre.gain.value = VOLUME;
  mestre.connect(brilho).connect(limite).connect(ctx.destination);
  seco = ctx.createGain(); seco.gain.value = 0.45; seco.connect(mestre);
  eco = criarEco(3.4, 2.6);
  const molhado = ctx.createGain(); molhado.gain.value = 0.9;
  eco.connect(molhado).connect(mestre);
}

const freq = (grau, oitava = 0) => {
  const g = ((grau % 5) + 5) % 5, o = Math.floor(grau / 5) + oitava;
  return RE * 2 ** ((ESCALA[g] + 12 * o) / 12);
};

// Uma corda de harpa: senoide com um leve brilho de oitava, ataque curto e queda longa.
function corda(f, quando, forca, soEco = false) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(forca, quando + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, quando + 1.6);
  for (const [mult, peso, tipo] of [[1, 1, 'sine'], [2, 0.18, 'triangle'], [3, 0.05, 'sine']]) {
    const o = ctx.createOscillator(), p = ctx.createGain();
    o.type = tipo; o.frequency.value = f * mult; p.gain.value = peso;
    o.connect(p).connect(g);
    o.start(quando); o.stop(quando + 1.7);
  }
  if (!soEco) g.connect(seco);
  g.connect(eco);
}

// O acorde de fundo: vozes levemente desafinadas entre si, abrindo um filtro devagar.
function nevoa(graus, quando, forca, duracao) {
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.frequency.setValueAtTime(300, quando);
  filtro.frequency.exponentialRampToValueAtTime(1500, quando + duracao * 0.4);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(forca, quando + 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, quando + duracao);
  filtro.connect(g); g.connect(seco); g.connect(eco);
  for (const grau of graus) for (const desvio of [-6, 6]) {
    const o = ctx.createOscillator();
    o.type = 'sine'; o.frequency.value = freq(grau, -1); o.detune.value = desvio;
    o.connect(filtro); o.start(quando); o.stop(quando + duracao + 0.1);
  }
}

// Subaba (ou cartão de seção): a harpa sobe cinco notas a partir do grau da aba.
export function tocarSonho(indice = 0) {
  if (!ligado) return;
  try {
    preparar();
    const t = ctx.currentTime + 0.02;
    nevoa([indice, indice + 2, indice + 4], t, 0.05, 2.4);
    for (let i = 0; i < 5; i++) {
      const f = freq(indice + i + 5);
      corda(f, t + 0.05 + i * 0.055, 0.11 - i * 0.012);
      corda(f * 2, t + 0.12 + i * 0.055, 0.025, true);   // o "brilho" que só existe no eco
    }
  } catch (erro) { console.warn('Som indisponível:', erro); }
}

// Aba principal: só uma nota grave e a névoa, mais discreto.
export function tocarAba(indice = 0) {
  if (!ligado) return;
  try {
    preparar();
    const t = ctx.currentTime + 0.02;
    nevoa([indice, indice + 2], t, 0.06, 1.8);
    corda(freq(indice), t + 0.04, 0.15);
  } catch (erro) { console.warn('Som indisponível:', erro); }
}
