// O mapa do Sonhar (aba escondida, #sonhar/mapa), desenhado pelo esboço do usuário (fragmento 108), no jeito
// dos mapas do Inkarnate: terreno pintado com relevo, praia, água rasa clareando perto da costa e mar fundo.
// Por enquanto só as porções de terra: o Jardim das Hespérides (a ilha pequena, no alto à direita) e a terra
// firme embaixo, que no esboço se divide em floresta (4), a intersecção com o chalé perto do mar (3) e floresta (2).
// Os detalhes (florestas, chalé, nomes) entram depois. Nas beiradas, neblina; por cima, a luz da hora azul.

const W = 1600, H = 900;
const K = W / 1152;          // o esboço tem 1152 × 648

// Uma curva suave que passa por todos os pontos (Catmull-Rom virando curvas de Bézier).
function suave(pts, fechada = true) {
  const n = pts.length, p = i => pts[fechada ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < (fechada ? n : n - 1); i++) {
    const [x0, y0] = p(i - 1), [x1, y1] = p(i), [x2, y2] = p(i + 1), [x3, y3] = p(i + 2);
    d += `C${(x1 + (x2 - x0) / 6).toFixed(1)} ${(y1 + (y2 - y0) / 6).toFixed(1)} ${(x2 - (x3 - x1) / 6).toFixed(1)} ${(y2 - (y3 - y1) / 6).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return fechada ? `${d}Z` : d;
}

// O litoral, ponto a ponto como no esboço (da esquerda para a direita); a terra fica embaixo dele.
const LITORAL = [[-40, 262], [0, 256], [50, 250], [100, 240], [155, 227], [220, 218], [270, 223], [310, 224], [335, 234],
  [350, 254], [372, 263], [392, 276], [440, 276], [490, 290], [522, 294], [548, 304], [572, 320], [588, 346], [584, 378],
  [578, 410], [600, 432], [634, 452], [658, 478], [692, 500], [740, 505], [792, 506], [826, 520], [880, 537], [940, 546],
  [968, 534], [1002, 527], [1034, 532], [1056, 545], [1094, 558], [1122, 582], [1142, 612], [1160, 646], [1190, 700]]
  .map(([x, y]) => [x * K, y * K]);
const TERRA = [...LITORAL, [1700, 960], [-100, 960], [-100, LITORAL[0][1]]];
// O Jardim das Hespérides: no esboço, um risco pequeno no alto à direita. Aqui um pouco maior, para se ver.
const JARDIM = [878 * K, 84 * K];
const CONTORNO_JARDIM = [[-46, 2], [-38, -14], [-18, -22], [6, -20], [26, -24], [44, -14], [50, 2], [40, 16], [18, 20], [-4, 24], [-28, 20], [-42, 12]]
  .map(([x, y]) => [JARDIM[0] + x, JARDIM[1] + y]);
// Onde o mapa começa numa tela em pé: a intersecção (3), entre as duas florestas.
const CENTRO = 610 * K;

function desenharSvg() {
  const costa = suave(LITORAL, false);
  const terra = `${costa}L1700 960L-100 960Z`;
  const jardim = suave(CONTORNO_JARDIM);
  const formas = `<path d="${terra}"/><path d="${jardim}"/>`;
  // As camadas da costa usam as duas formas juntas: a terra firme e o jardim.
  const linhas = (largura, cor, opacidade, extra = '') =>
    `<g fill="none" stroke="${cor}" stroke-width="${largura}" stroke-linejoin="round" opacity="${opacidade}" ${extra}><path d="${costa}"/><path d="${jardim}"/></g>`;

  return `<svg class="sm-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="sm-titulo">
  <title id="sm-titulo">Mapa do Sonhar: o Jardim das Hespérides, uma ilha pequena no meio do oceano, e longe dela a terra firme</title>
  <defs>
    <linearGradient id="sm-mar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1a3d66"/><stop offset=".6" stop-color="#20507c"/><stop offset="1" stop-color="#245a86"/>
    </linearGradient>
    <clipPath id="sm-so-terra">${formas}</clipPath>
    <!-- A água: correntes largas e um grão fino, como tinta no papel. -->
    <filter id="sm-agua" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".0025 .009" numOctaves="4" seed="14"/>
      <feColorMatrix values="0 0 0 0 .55  0 0 0 0 .75  0 0 0 0 .95  0 0 0 1.8 -.8"/>
    </filter>
    <!-- O terreno: verdes e ocres manchados, com relevo de luz vindo do alto à esquerda. -->
    <filter id="sm-terreno" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".0045" numOctaves="5" seed="8" result="manchas"/>
      <feColorMatrix in="manchas" values=".62 0 0 0 .05  .66 0 0 0 .12  .30 0 0 0 .05  0 0 0 0 1" result="cor"/>
      <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="6" seed="3" result="alturas"/>
      <feDiffuseLighting in="alturas" surfaceScale="5" diffuseConstant="1.15" lighting-color="#ffffff" result="luz">
        <feDistantLight azimuth="235" elevation="48"/>
      </feDiffuseLighting>
      <feBlend in="cor" in2="luz" mode="multiply" result="pintado"/>
      <feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed="5" result="grao"/>
      <feColorMatrix in="grao" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .5 0" result="grao2"/>
      <feBlend in="grao2" in2="pintado" mode="overlay" result="final"/>
      <feComposite in="final" in2="SourceGraphic" operator="in"/>
    </filter>
    <!-- O litoral irregular: tudo o que é costa passa por aqui, então água rasa, praia e terra casam. -->
    <filter id="sm-costa" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="11" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="r" scale="16" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="sm-borra-g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="sm-borra-m" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="sm-borra-p" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4"/></filter>
    <filter id="sm-papel" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="2" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 -1.2 .8"/>
    </filter>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#sm-mar)"/>
  <rect width="${W}" height="${H}" filter="url(#sm-agua)" opacity=".12"/>

  <g filter="url(#sm-costa)">
    <!-- Água rasa: clareia perto da costa e some no fundo. -->
    ${linhas(170, '#3f7fa8', '.22', 'filter="url(#sm-borra-g)"')}
    ${linhas(80, '#5a9cbf', '.28', 'filter="url(#sm-borra-g)"')}
    ${linhas(26, '#8cc3d8', '.35', 'filter="url(#sm-borra-m)"')}
    <!-- Espuma na beira. -->
    ${linhas(5, '#e6f2f4', '.45', 'filter="url(#sm-borra-p)"')}
    <!-- A terra, com o terreno pintado. -->
    <g filter="url(#sm-terreno)" fill="#000">${formas}</g>
    <!-- Por dentro da costa: a faixa de praia e a sombra que dá volume. -->
    <g clip-path="url(#sm-so-terra)">
      ${linhas(30, '#1d2a1b', '.4', 'filter="url(#sm-borra-m)"')}
      ${linhas(9, '#d6c596', '.7', 'filter="url(#sm-borra-p)"')}
    </g>
    ${linhas(1.6, '#2b2a22', '.75')}
  </g>

  <rect width="${W}" height="${H}" filter="url(#sm-papel)" opacity=".12" style="mix-blend-mode: overlay"/>
</svg>`;
}

// O mapa inteiro: o desenho, a luz da hora azul por cima e a neblina nas beiradas.
export function criarMapa({ h }) {
  const desenho = h('div', { class: 'sm-desenho' });
  desenho.innerHTML = desenharSvg();
  // Em tela em pé o mapa rola para os lados: começa na intersecção, entre as duas florestas.
  const centrar = () => {
    if (!desenho.isConnected) { requestAnimationFrame(centrar); return; }
    const sobra = desenho.scrollWidth - desenho.clientWidth;
    if (sobra > 0) desenho.scrollLeft = Math.max(0, Math.min(sobra, (CENTRO / W) * desenho.scrollWidth - desenho.clientWidth / 2));
  };
  requestAnimationFrame(centrar);
  return h('div', { class: 'sm-mapa' },
    desenho,
    h('div', { class: 'sm-hora-azul', 'aria-hidden': 'true' }),
    h('div', { class: 'sm-neblina', 'aria-hidden': 'true' }, h('div', { class: 'sm-neblina-a' }), h('div', { class: 'sm-neblina-b' })),
    h('div', { class: 'sm-borda', 'aria-hidden': 'true' }));
}
