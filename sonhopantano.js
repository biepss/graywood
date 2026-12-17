// O pântano (O Pântano, a floresta de pântano da Nerona), dentro da floresta da direita (floresta-2), mais ao sul.
// A imagem é o pedaço que o usuário montou no Inkarnate (fundo/sonhar/pantano-mapa.webp, 2000 × 1336), girada 90°
// para a esquerda, como ele pediu: as árvores mortas ficam à esquerda, a casa de pedra no alto e o brejo embaixo à
// direita. No mapa ele aparece logo abaixo do pedaço da floresta; de perto, as bordas somem na névoa, como lá.
// Aqui fica a vida da cena: a água parada brilhando fraco, ondinhas que se abrem nela, uma névoa baixa que passa
// devagar e vaga-lumes. A máscara da água (pantano-mapa-agua.png, 500 × 334) foi tirada das cores da imagem.

import { IW, IH, prepararPedaco, carregarAgua, nevoaDasBordas } from './sonhofloresta.js?v=128';

export const IMAGEM_PANTANO = './fundo/sonhar/pantano-mapa.webp?v=128';
const MASCARA_AGUA = './fundo/sonhar/pantano-mapa-agua.png?v=128';

export const prepararPantano = (telaFoto, telaFundo, telaMini = null) =>
  prepararPedaco(IMAGEM_PANTANO, telaFoto, telaFundo, telaMini, 'rgba(4,10,8,.5)');
export const carregarAguaDoPantano = () => carregarAgua(MASCARA_AGUA);

export function animarPantano({ telaPerto, telaNevoa, quadro, camada, raiz, agua, ativo }) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cp = telaPerto.getContext('2d');
  const acaso = (a, b) => a + Math.random() * (b - a);
  const brilhos = [], ondas = [];
  // os vaga-lumes: andam à toa, acendem e apagam cada um no seu tempo
  const vagalumes = Array.from({ length: 28 }, () => ({ x: acaso(0, IW), y: acaso(0, IH), ang: acaso(0, 6.3), v: acaso(8, 22),
    fase: acaso(0, 6.3), ritmo: acaso(0.6, 1.4), alto: acaso(0.6, 1) }));
  // a névoa baixa: manchas largas e claras que atravessam o brejo bem devagar
  const manchas = Array.from({ length: 7 }, (_, i) => ({ x: acaso(-300, IW + 300), y: (i + 0.5) * (IH / 7) + acaso(-60, 60),
    rx: acaso(260, 420), ry: acaso(80, 140), v: acaso(5, 14) * (Math.random() < 0.5 ? -1 : 1), a: acaso(0.06, 0.12), fase: acaso(0, 6.3) }));
  const nevoa = nevoaDasBordas(telaNevoa, camada, quadro, [170, 190, 182]);

  let antes = performance.now(), t = 0;
  function quadroDeVida(agora) {
    if (!raiz.isConnected) return;
    requestAnimationFrame(quadroDeVida);
    const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
    if (!ativo()) return;
    if (!parado) t += dt;
    const mexe = parado ? 0 : 1;

    let k = (quadro.offsetWidth / IW) * Math.min(devicePixelRatio || 1, 1.5);
    if (IW * k * IH * k > 2.4e6) k = Math.sqrt(2.4e6 / (IW * IH));
    const w = Math.max(1, Math.round(IW * k)), h = Math.max(1, Math.round(IH * k));
    if (telaPerto.width !== w || telaPerto.height !== h) { telaPerto.width = w; telaPerto.height = h; }
    cp.setTransform(w / IW, 0, 0, h / IH, 0, 0);
    cp.clearRect(0, 0, IW, IH);

    // a água parada: brilhos fracos e esverdeados, mais lentos que os do riacho da floresta
    if (!parado && agua.pontos.length && brilhos.length < 30 && Math.random() < dt * 14) {
      const [x, y] = agua.pontos[Math.floor(Math.random() * agua.pontos.length)];
      brilhos.push({ x: x + acaso(-4, 4), y: y + acaso(-4, 4), vida: 0, dura: acaso(1.4, 3), tam: acaso(2.5, 5) });
    }
    for (let i = brilhos.length - 1; i >= 0; i--) {
      const b = brilhos[i];
      b.vida += dt; b.x += 1.5 * dt;
      if (b.vida >= b.dura) { brilhos.splice(i, 1); continue; }
      cp.fillStyle = `rgba(190,235,205,${(Math.sin((Math.PI * b.vida) / b.dura) * 0.35).toFixed(3)})`;
      cp.beginPath(); cp.ellipse(b.x, b.y, b.tam * 1.7, b.tam * 0.5, -0.2, 0, Math.PI * 2); cp.fill();
    }
    // as ondinhas: de vez em quando algo mexe na água e um anel se abre devagar
    if (!parado && agua.pontos.length && ondas.length < 7 && Math.random() < dt * 1.6) {
      const [x, y] = agua.pontos[Math.floor(Math.random() * agua.pontos.length)];
      ondas.push({ x, y, vida: 0, dura: acaso(2.2, 3.4), r: acaso(14, 26) });
    }
    cp.lineWidth = 1.6;
    for (let i = ondas.length - 1; i >= 0; i--) {
      const o = ondas[i];
      o.vida += dt;
      if (o.vida >= o.dura) { ondas.splice(i, 1); continue; }
      const f = o.vida / o.dura;
      for (const atraso of [0, 0.22]) {
        const g = f - atraso;
        if (g <= 0) continue;
        cp.strokeStyle = `rgba(200,235,215,${((1 - g) * 0.4).toFixed(3)})`;
        cp.beginPath(); cp.ellipse(o.x, o.y, 3 + o.r * g, (3 + o.r * g) * 0.55, 0, 0, Math.PI * 2); cp.stroke();
      }
    }

    // a névoa baixa
    for (const m of manchas) {
      m.x += m.v * dt * mexe;
      if (m.x > IW + m.rx + 40) m.x = -m.rx - 40;
      if (m.x < -m.rx - 40) m.x = IW + m.rx + 40;
      const a = m.a * (0.8 + Math.sin(t * 0.2 + m.fase) * 0.2);
      cp.save();
      cp.translate(m.x, m.y); cp.scale(1, m.ry / m.rx);
      const g = cp.createRadialGradient(0, 0, 0, 0, 0, m.rx);
      g.addColorStop(0, `rgba(196,214,206,${a.toFixed(3)})`); g.addColorStop(0.6, `rgba(180,200,194,${(a * 0.45).toFixed(3)})`); g.addColorStop(1, 'rgba(170,190,186,0)');
      cp.fillStyle = g; cp.beginPath(); cp.arc(0, 0, m.rx, 0, Math.PI * 2); cp.fill();
      cp.restore();
    }

    // os vaga-lumes
    for (const v of vagalumes) {
      v.ang += (Math.sin(t * 0.7 + v.fase * 3) * 1.4 + acaso(-1, 1)) * dt * mexe;
      v.x += Math.cos(v.ang) * v.v * dt * mexe; v.y += Math.sin(v.ang) * v.v * dt * mexe;
      if (v.x < -20) v.x = IW + 20; if (v.x > IW + 20) v.x = -20;
      if (v.y < -20) v.y = IH + 20; if (v.y > IH + 20) v.y = -20;
      const pulso = Math.max(0, Math.sin(t * v.ritmo + v.fase));
      const a = (parado ? 0.6 : pulso * pulso) * v.alto;
      if (a < 0.02) continue;
      const g = cp.createRadialGradient(v.x, v.y, 0, v.x, v.y, 20);
      g.addColorStop(0, `rgba(236,255,170,${(a * 0.95).toFixed(3)})`); g.addColorStop(0.18, `rgba(210,250,130,${(a * 0.5).toFixed(3)})`); g.addColorStop(1, 'rgba(180,240,110,0)');
      cp.fillStyle = g; cp.beginPath(); cp.arc(v.x, v.y, 20, 0, Math.PI * 2); cp.fill();
    }

    nevoa(dt, t);
  }
  requestAnimationFrame(quadroDeVida);
}
