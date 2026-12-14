// Som de "entrar num sonho", feito na hora pelo navegador (sem arquivos de áudio).
// Uma harpa sobe em escala pentatônica sobre um acorde que cresce devagar, tudo
// mergulhado num eco longo. Cada subaba começa numa nota diferente, então descer
// pela lateral toca uma escala.
// No Sonhar (a parte escondida) não tem harpa: os toques lá dentro são pesados (tocarPeso), e a falha do céu
// chia baixinho junto com a imagem (tocarFalha).

const CHAVE = 'graywood-som';
const ESCALA = [0, 2, 4, 7, 9];      // pentatônica maior: nunca soa "errada"
const RE = 293.66;                   // a tônica é Ré
const VOLUME = 0.5;                  // pico em torno de -18 dB: presente, mas baixinho
const SAIDA = 0.4;                   // volume final de todos os sons, depois do limitador (era 1; estava alto demais)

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
  // O volume final vem depois do limitador; antes dele, o limitador comeria parte da redução.
  const saida = ctx.createGain(); saida.gain.value = SAIDA;
  mestre.connect(brilho).connect(limite).connect(saida).connect(ctx.destination);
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
function ruido() {
  if (!ruidoPronto) {
    ruidoPronto = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = ruidoPronto.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ruidoPronto;
}
function sopro(quando, dura, forca, de, ate, lado0, lado1) {
  const f = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), g = ctx.createGain(), lado = ctx.createStereoPanner();
  f.buffer = ruido(); f.loop = true;
  filtro.type = 'bandpass'; filtro.Q.value = 0.8;
  filtro.frequency.setValueAtTime(de, quando); filtro.frequency.exponentialRampToValueAtTime(ate, quando + dura * 0.8);
  g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(forca, quando + dura * 0.6); g.gain.linearRampToValueAtTime(0, quando + dura);
  lado.pan.setValueAtTime(lado0, quando); lado.pan.linearRampToValueAtTime(lado1, quando + dura);
  f.connect(filtro).connect(g).connect(lado);
  lado.connect(seco); lado.connect(eco);
  f.start(quando); f.stop(quando + dura + 0.1);
}

// As duas névoas: uma voz vem da esquerda e a outra da direita, fora do tom uma da outra; no meio elas
// brigam; quando a névoa se rasga, a da direita cede meio tom e as duas enfim combinam, e o chão afunda.
// Devolve a função que cala tudo (se a passagem for apressada).
export function tocarPassagem() {
  if (!ligado) return () => {};
  try {
    preparar();
    const t = ctx.currentTime + 0.03, CHOQUE = 2.1, GIRO = 4.2, RASGA = 5.3, ABRE = 5.5, FIM = 8;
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
    // A névoa se rasga: um impacto grave e abafado, que fica soando.
    prepararPeso();
    const queda = saidaPesada(0.7, 1100);
    queda.gain.value = 0.65;
    impacto(t + RASGA, queda);
    return () => {
      const a = ctx.currentTime;
      for (const g of [tudo.gain, queda.gain]) { g.cancelScheduledValues(a); g.setTargetAtTime(0.0001, a, 0.25); }
    };
  } catch (erro) { console.warn('Som indisponível:', erro); return () => {}; }
}

// ---------- O Sonhar: os sons pesados ----------
// Lá dentro cada toque é um baque grave e abafado, como um tambor grande do outro lado de uma parede, que fica
// soando por uns seis segundos numa sala enorme. A passagem termina num impacto assim, maior e mais longo.
let pesado = null, ecoFundo = null;
function prepararPeso() {
  preparar();
  if (pesado) return;
  pesado = ctx.createGain(); pesado.gain.value = 0.9; pesado.connect(mestre);
  ecoFundo = criarEco(5.5, 2.2);
  const abafa = ctx.createBiquadFilter();
  abafa.type = 'lowpass'; abafa.frequency.value = 1600;
  const molhado = ctx.createGain(); molhado.gain.value = 0.8;
  ecoFundo.connect(abafa).connect(molhado).connect(mestre);
}
// corte: tira os agudos de tudo que passa por ali (é o que deixa o som abafado).
function saidaPesada(ecoar, corte = 0) {
  const s = ctx.createGain(), e = ctx.createGain();
  e.gain.value = ecoar;
  let fim = s;
  if (corte) {
    const parede = ctx.createBiquadFilter();
    parede.type = 'lowpass'; parede.frequency.value = corte; parede.Q.value = 0.5;
    s.connect(parede); fim = parede;
  }
  fim.connect(pesado); fim.connect(e).connect(ecoFundo);
  return s;
}
// Distorção macia (tanh): engrossa o som sem estalar.
function rasgado(quanto) {
  const n = 2048, curva = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curva[i] = Math.tanh(x * quanto) / Math.tanh(quanto); }
  const w = ctx.createWaveShaper();
  w.curve = curva; w.oversample = '4x';
  return w;
}
// O baque: um seno que despenca (é o que se sente no peito) e um estalo de ruído grave junto.
function baque(t, forca, de, ate, dura, saida, brilho = 2600) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(ate, t + dura * 0.3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(forca, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  o.connect(g).connect(saida); o.start(t); o.stop(t + dura + 0.05);
  const f = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), gr = ctx.createGain();
  f.buffer = ruido();
  filtro.type = 'lowpass'; filtro.frequency.setValueAtTime(brilho, t); filtro.frequency.exponentialRampToValueAtTime(120, t + 0.25);
  gr.gain.setValueAtTime(0, t); gr.gain.linearRampToValueAtTime(forca * 0.8, t + 0.003); gr.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  f.connect(filtro).connect(gr).connect(saida); f.start(t); f.stop(t + 0.55);
}
// O corpo do toque: triângulos e senos graves (nada de serra nem de semitom, que soam metálicos), num filtro
// sem ressonância que quase não abre, aquecidos de leve. Depois da batida ele cai pela metade e fica zumbindo,
// ondulando devagar e afundando um pouco, até sumir no fim de "dura".
function corpoAbafado(t, raiz, forca, dura, saida) {
  const junta = ctx.createGain(), morno = rasgado(2.2), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
  junta.gain.value = 0.5;
  filtro.type = 'lowpass'; filtro.Q.value = 0.6;
  filtro.frequency.setValueAtTime(180, t); filtro.frequency.exponentialRampToValueAtTime(820, t + 0.035);
  filtro.frequency.exponentialRampToValueAtTime(320, t + 0.7); filtro.frequency.exponentialRampToValueAtTime(140, t + dura);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(forca, t + 0.02);
  g.gain.exponentialRampToValueAtTime(forca * 0.5, t + 0.45); g.gain.exponentialRampToValueAtTime(forca * 0.3, t + dura * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  // A ondulação: o volume sobe e desce um pouco, devagar, enquanto o som se apaga.
  const onda = ctx.createGain(), lfo = ctx.createOscillator(), fundo = ctx.createGain();
  onda.gain.value = 1; lfo.frequency.value = 0.45;
  fundo.gain.setValueAtTime(0, t); fundo.gain.linearRampToValueAtTime(0.22, t + 0.8);
  lfo.connect(fundo).connect(onda.gain); lfo.start(t); lfo.stop(t + dura + 0.05);
  for (const [mult, desvio, peso, tipo] of [[1, -6, 0.6, 'triangle'], [1, 6, 0.6, 'triangle'], [0.5, 0, 0.6, 'sine'], [2, 3, 0.3, 'triangle'], [1.5, 0, 0.12, 'sine']]) {
    const o = ctx.createOscillator(), k = ctx.createGain();
    o.type = tipo; o.frequency.value = raiz * mult; k.gain.value = peso;
    o.detune.setValueAtTime(desvio, t); o.detune.setValueAtTime(desvio, t + dura * 0.3); o.detune.linearRampToValueAtTime(desvio - 30, t + dura);
    o.connect(k).connect(junta); o.start(t); o.stop(t + dura + 0.05);
  }
  junta.connect(morno).connect(filtro).connect(g).connect(onda).connect(saida);
}
// Ao tocar em algo lá dentro. Cada lugar desce para uma nota diferente (Ré menor), todas graves.
const DESCIDA = [0, -2, -4, -5, -7, 3, 1];
export function tocarPeso(indice = 0) {
  if (!ligado) return;
  try {
    prepararPeso();
    const t = ctx.currentTime + 0.02, raiz = (RE / 4) * 2 ** (DESCIDA[((indice % 7) + 7) % 7] / 12);
    const s = saidaPesada(0.7, 1000);
    baque(t, 0.45, 90, raiz / 2, 2.4, s, 900);
    corpoAbafado(t + 0.005, raiz * 2, 0.28, 7, s);   // o corpo uma oitava acima do baque: grave, mas ainda ouvido no celular
  } catch (erro) { console.warn('Som indisponível:', erro); }
}
// O impacto do fim da passagem: dois baques (o chão e o eco dele) e o corpo abafado, bem longo.
function impacto(t, saida) {
  baque(t, 1, 130, RE / 8, 4, saida, 1200);
  baque(t + 0.45, 0.4, 90, RE / 8, 2.6, saida, 800);
  corpoAbafado(t, RE / 2, 0.5, 8, saida);
}

// ---------- A falha do céu ----------
// Cada vez que o céu falha, um chiado digital baixinho, seco (sem eco) e sem graves, para não brigar com a música:
// pedacinhos de ruído esfarelado em alturas soltas, um bipe de vez em quando e, no começo de uma falha forte, um
// zumbido elétrico curto. Cada chamada é um quadro da falha (uns 70 ms).
const FALHA = 0.42;                  // bem abaixo do baque dos toques
let falhaSaida = null, esfarela = null;
function prepararFalha() {
  preparar();
  if (falhaSaida) return;
  falhaSaida = ctx.createGain(); falhaSaida.gain.value = FALHA;
  const semGrave = ctx.createBiquadFilter();
  semGrave.type = 'highpass'; semGrave.frequency.value = 260;
  falhaSaida.connect(semGrave).connect(mestre);
  // Esfarelar: o som em degraus, como um sinal digital estragado.
  const n = 1024, curva = new Float32Array(n), degraus = 7;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curva[i] = Math.round(x * degraus) / degraus; }
  esfarela = ctx.createWaveShaper(); esfarela.curve = curva;
  esfarela.connect(falhaSaida);
}
const sorteio = (a, b) => a + Math.random() * (b - a);
export function tocarFalha(forca = 0.7, comeco = false) {
  if (!ligado) return;
  try {
    prepararFalha();
    const t = ctx.currentTime + 0.004;
    // Os pedacinhos de ruído: liga e desliga seco, cada um numa altura e num lado.
    for (let i = 0, n = 1 + Math.floor(Math.random() * 3.2 * forca); i < n; i++) {
      const q = t + sorteio(0, 0.05), dura = sorteio(0.01, 0.045);
      const f = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), g = ctx.createGain(), lado = ctx.createStereoPanner();
      f.buffer = ruido();
      filtro.type = 'bandpass'; filtro.frequency.value = sorteio(700, 5200); filtro.Q.value = sorteio(1.5, 7);
      g.gain.setValueAtTime(0, q); g.gain.setValueAtTime(sorteio(0.35, 0.7), q + 0.001); g.gain.setValueAtTime(0, q + dura);
      lado.pan.value = sorteio(-0.8, 0.8);
      f.connect(filtro).connect(g).connect(lado).connect(esfarela);
      f.start(q, Math.random() * 1.8); f.stop(q + dura + 0.01);
    }
    // Um bipe de dado estragado, às vezes pulando de altura no meio.
    if (Math.random() < 0.4 * forca) {
      const q = t + sorteio(0, 0.04), dura = sorteio(0.018, 0.05), o = ctx.createOscillator(), g = ctx.createGain(), lado = ctx.createStereoPanner();
      o.type = 'square';
      const f0 = sorteio(500, 2600);
      o.frequency.setValueAtTime(f0, q);
      if (Math.random() < 0.5) o.frequency.setValueAtTime(f0 * (Math.random() < 0.5 ? 0.5 : 1.5), q + dura / 2);
      g.gain.setValueAtTime(0, q); g.gain.setValueAtTime(0.07, q + 0.001); g.gain.setValueAtTime(0, q + dura);
      lado.pan.value = sorteio(-0.6, 0.6);
      o.connect(g).connect(lado).connect(falhaSaida); o.start(q); o.stop(q + dura + 0.01);
    }
    // O zumbido elétrico, só no começo de uma falha forte.
    if (comeco && forca > 0.85) {
      const dura = sorteio(0.14, 0.26), o = ctx.createOscillator(), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = sorteio(110, 130);
      filtro.type = 'bandpass'; filtro.frequency.value = 900; filtro.Q.value = 1.2;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.008); g.gain.setValueAtTime(0.16, t + dura * 0.7); g.gain.linearRampToValueAtTime(0, t + dura);
      o.connect(filtro).connect(g).connect(falhaSaida); o.start(t); o.stop(t + dura + 0.02);
    }
  } catch (erro) { console.warn('Som indisponível:', erro); }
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
