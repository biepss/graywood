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

// ---------- A passagem (nevoa.js) ----------
// Um sopro: ruído passando por um filtro que sobe (ou desce), de um lado da sala para o outro.
let ruidoPronto = null;
function sopro(quando, dura, forca, de, ate, lado0, lado1) {
  if (!ruidoPronto) {
    ruidoPronto = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = ruidoPronto.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const f = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), g = ctx.createGain(), lado = ctx.createStereoPanner();
  f.buffer = ruidoPronto; f.loop = true;
  filtro.type = 'bandpass'; filtro.Q.value = 0.8;
  filtro.frequency.setValueAtTime(de, quando); filtro.frequency.exponentialRampToValueAtTime(ate, quando + dura * 0.8);
  g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(forca, quando + dura * 0.6); g.gain.linearRampToValueAtTime(0, quando + dura);
  lado.pan.setValueAtTime(lado0, quando); lado.pan.linearRampToValueAtTime(lado1, quando + dura);
  f.connect(filtro).connect(g).connect(lado);
  lado.connect(seco); lado.connect(eco);
  f.start(quando); f.stop(quando + dura + 0.1);
}

// As duas névoas: uma voz vem da esquerda e a outra da direita, fora do tom uma da outra; no meio elas
// brigam; quando o olho se abre, a da direita cede meio tom e as duas enfim combinam.
// Devolve a função que cala tudo (se a passagem for apressada).
export function tocarPassagem() {
  if (!ligado) return () => {};
  try {
    preparar();
    const t = ctx.currentTime + 0.03, CHOQUE = 2.1, GIRO = 4.2, ABRE = 5.5, FIM = 8;
    const tudo = ctx.createGain();
    tudo.gain.setValueAtTime(0, t);
    tudo.gain.linearRampToValueAtTime(0.55, t + 1.6);
    tudo.gain.linearRampToValueAtTime(0.85, t + GIRO);
    tudo.gain.linearRampToValueAtTime(0.5, t + ABRE);
    tudo.gain.exponentialRampToValueAtTime(0.0001, t + FIM);
    tudo.connect(seco); tudo.connect(eco);
    const voz = (f, para, lado, fase) => {
      const filtro = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), lfo = ctx.createOscillator(), quanto = ctx.createGain();
      filtro.type = 'lowpass'; filtro.Q.value = 3;
      filtro.frequency.setValueAtTime(140, t); filtro.frequency.linearRampToValueAtTime(420, t + CHOQUE); filtro.frequency.linearRampToValueAtTime(900, t + GIRO + 0.8); filtro.frequency.linearRampToValueAtTime(260, t + FIM);
      p.pan.setValueAtTime(lado, t); p.pan.linearRampToValueAtTime(lado * 0.25, t + CHOQUE + 0.3); p.pan.linearRampToValueAtTime(0, t + ABRE);
      // A briga: uma voz cresce quando a outra cede.
      g.gain.value = 0.16;
      lfo.frequency.value = 0.62; quanto.gain.setValueAtTime(0, t); quanto.gain.linearRampToValueAtTime(0.11 * fase, t + CHOQUE); quanto.gain.linearRampToValueAtTime(0, t + ABRE);
      lfo.connect(quanto).connect(g.gain); lfo.start(t); lfo.stop(t + FIM);
      for (const [m, d] of [[1, -5], [1, 6], [2, 3]]) {
        const o = ctx.createOscillator(), k = ctx.createGain();
        o.type = 'sawtooth'; o.detune.value = d; k.gain.value = m === 2 ? 0.25 : 0.5;
        o.frequency.setValueAtTime(f * m, t); o.frequency.setValueAtTime(f * m, t + ABRE - 0.5); o.frequency.linearRampToValueAtTime(para * m, t + ABRE + 0.5);
        o.connect(k).connect(filtro); o.start(t); o.stop(t + FIM + 0.1);
      }
      filtro.connect(g).connect(p).connect(tudo);
    };
    voz(RE / 4, RE / 4, -0.9, 1);                                   // a vermelha
    voz(RE / 4 * 2 ** (6 / 12), RE / 4 * 2 ** (7 / 12), 0.9, -1);   // a azul
    // O chão treme quando elas se tocam.
    for (const [q, forca] of [[CHOQUE, 0.8], [CHOQUE + 1.25, 0.5], [GIRO + 0.3, 0.45]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(92, t + q); o.frequency.exponentialRampToValueAtTime(30, t + q + 0.7);
      g.gain.setValueAtTime(0, t + q); g.gain.linearRampToValueAtTime(forca, t + q + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + q + 1.1);
      o.connect(g).connect(tudo); o.start(t + q); o.stop(t + q + 1.2);
    }
    sopro(t, 2.6, 0.22, 160, 520, -1, -0.2);
    sopro(t, 2.6, 0.22, 180, 620, 1, 0.2);
    sopro(t + CHOQUE, 2.6, 0.2, 320, 700, -0.5, 0.5);
    sopro(t + GIRO - 0.4, 2, 0.3, 300, 2600, 0.5, -0.5);
    // O olho se abre: a harpa sobe.
    nevoa([0, 2, 4], t + ABRE, 0.07, 4.2);
    for (let i = 0; i < 9; i++) { corda(freq(i + 3), t + ABRE + 0.25 + i * 0.11, 0.1 - i * 0.006); corda(freq(i + 8), t + ABRE + 0.4 + i * 0.11, 0.03, true); }
    return () => { const a = ctx.currentTime; tudo.gain.cancelScheduledValues(a); tudo.gain.setTargetAtTime(0.0001, a, 0.25); };
  } catch (erro) { console.warn('Som indisponível:', erro); return () => {}; }
}

// Acordar: as névoas se fecham, a harpa desce.
export function tocarDespertar() {
  if (!ligado) return;
  try {
    preparar();
    const t = ctx.currentTime + 0.02;
    sopro(t, 1.6, 0.2, 220, 900, -0.9, 0);
    sopro(t, 1.6, 0.2, 220, 900, 0.9, 0);
    nevoa([0, 2], t + 1, 0.06, 2.4);
    for (let i = 0; i < 6; i++) corda(freq(9 - i), t + 1 + i * 0.1, 0.09 - i * 0.008);
  } catch (erro) { console.warn('Som indisponível:', erro); }
}
