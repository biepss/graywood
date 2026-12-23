// Uma palavra em chamas (o "Hellsing" no nome do Vesper): letras góticas em brasa, com manchas de carvão, e o fogo
// subindo do contorno das próprias letras. É um desenho pequeno em WebGL por cima do texto de verdade (que continua lá
// para copiar e para leitores de tela). Sem WebGL, fica a letra com a cor de brasa do estilo.css (.em-chamas).
// Só anima com a palavra à vista; quem pediu menos movimento no aparelho vê o fogo parado.

const VERTICE = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
// texto: vermelho = a letra; azul = um halo em volta dela. em: o tamanho da letra dentro do desenho (em partes de 0 a 1).
const COR = `precision highp float;
varying vec2 v; uniform sampler2D texto; uniform float t; uniform vec2 em;
float acaso(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ruido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(acaso(i),acaso(i+vec2(1,0)),f.x),mix(acaso(i+vec2(0,1)),acaso(i+vec2(1,1)),f.x),f.y);}
float nuvem(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ruido(p);p=p*2.03+17.;a*=.5;}return s;}
// do vermelho-sangue quase preto ao laranja; o amarelo só aparece no ponto mais quente
vec3 fogo(float h){return vec3(.62,.035,.012)*smoothstep(0.,.5,h)+vec3(.4,.2,.02)*smoothstep(.42,.95,h)+vec3(.05,.34,.12)*smoothstep(.95,1.5,h);}
void main(){
  vec2 q=v/em;                                   // a posição medida em alturas de letra
  float letra=texture2D(texto,v).r, halo=texture2D(texto,v).b;
  // O fogo: olha para baixo, por um caminho torto, e soma as letras que encontra (quanto mais longe, mais fraco).
  float calor=0.;
  for(int i=0;i<30;i++){
    float d=float(i)/29.;
    float torto=(ruido(vec2(q.x*2.6,q.y*1.9-t*1.7-d*1.2))-.5)*.62*d+(ruido(vec2(q.x*7.,q.y*4.6-t*3.))-.5)*.2*d;
    calor+=texture2D(texto,v+vec2(torto,-d*1.02)*em).r*pow(1.-d,1.45);
  }
  calor/=8.5;
  float lingua=nuvem(vec2(q.x*3.6+sin(t*.6)*.3,q.y*2.-t*2.1));
  float h=calor*smoothstep(.26,.74,lingua+calor*.2)*1.6;
  h*=mix(1.,.34,smoothstep(1.3,.8,q.y));           // atrás das letras o fogo é mais escuro, para o nome se ler
  // A letra: em brasa, mais quente na beirada e embaixo, com manchas de carvão que andam devagar por dentro dela.
  float pulsa=.78+.22*ruido(vec2(q.x*2.,t*1.1));
  float dentro=min(min(texture2D(texto,v+vec2(.022,0.)*em).r,texture2D(texto,v-vec2(.022,0.)*em).r),min(texture2D(texto,v+vec2(0.,.022)*em).r,texture2D(texto,v-vec2(0.,.022)*em).r));
  float beira=letra*(1.-dentro);
  float queimado=smoothstep(.40,.60,nuvem(vec2(q.x*4.2,q.y*4.2-t*.16)));
  float base=smoothstep(1.15,.3,q.y);
  vec3 brasa=mix(vec3(.86,.13,.03),vec3(1.,.52,.16),base*.8)*pulsa;
  vec3 carvao=mix(brasa,vec3(.20,.022,.015),queimado*.72)+vec3(1.,.5,.2)*beira*.6*pulsa;
  // As fagulhas que se soltam e sobem.
  float fagulha=0.;
  for(int k=0;k<2;k++){
    float fk=float(k); vec2 g=vec2(q.x*(3.+fk*1.7)+sin(q.y*3.+t+fk*2.)*.18,q.y*1.7-t*(.75+fk*.3)); vec2 c=floor(g),r=fract(g)-.5;
    float a=acaso(c+fk*31.); r+=vec2(a-.5,acaso(c+7.)-.5)*.6;
    fagulha+=step(.72,a)*smoothstep(.05,.0,length(r*vec2(1.,1.8)))*(.5+.5*sin(t*9.+a*40.));
  }
  fagulha*=smoothstep(.0,.25,texture2D(texto,v-vec2(0.,.45)*em).b+halo)*(1.-letra);
  vec3 c=fogo(h)+vec3(.42,.02,.01)*halo*.4*pulsa;
  float alfa=clamp(max(h*1.35,halo*.5),0.,1.);
  c=mix(c,carvao+fogo(h)*.12,letra); alfa=max(alfa,letra);
  c+=vec3(1.,.55,.2)*fagulha; alfa=max(alfa,fagulha);
  // Nas beiradas do desenho tudo some, para não aparecer um corte.
  float borda=smoothstep(0.,.06,v.x)*smoothstep(1.,.94,v.x)*smoothstep(1.,.88,v.y)*smoothstep(0.,.05,v.y);
  gl_FragColor=vec4(min(c,vec3(1.))*borda,alfa*borda);
}`;

// Quanto o desenho passa da palavra, em alturas de letra: o fogo precisa de espaço em cima.
const FOLGA = { cima: 1.05, lado: .45, baixo: .35 };

const CHAMAS = { classe: 'em-chamas', cor: COR, folga: FOLGA };
export const palavraEmChamas = palavra => palavraViva(palavra, CHAMAS);

// Uma palavra desenhada em WebGL por cima do texto de verdade. A receita diz como:
//   classe: a do estilo.css; cor: o desenho (GLSL); folga: quanto ele passa da palavra, em alturas de letra;
//   traco: opcional, engrossa a letra (em alturas de letra); nitidez: opcional, o mínimo de pontos do desenho por pixel;
//   preparar(gl, prog): opcional, devolve { medir(c, medidas), quadro(gl, agora) } para o que for próprio da palavra.
export function palavraViva(palavra, receita) {
  const letras = document.createElement('span');
  letras.textContent = palavra;
  letras.className = 'em-chamas-letras';
  const tela = document.createElement('canvas');
  tela.setAttribute('aria-hidden', 'true');
  const raiz = document.createElement('span');
  raiz.className = receita.classe;
  raiz.append(letras, tela);
  // Só começa depois de entrar na página e com a letra carregada.
  requestAnimationFrame(async () => {
    if (!raiz.isConnected) return;
    const s = getComputedStyle(letras);
    try { await document.fonts.load(`${s.fontWeight} 40px ${s.fontFamily}`, palavra); } catch { /* fica a letra reserva */ }
    if (raiz.isConnected) acender(raiz, letras, tela, palavra, receita);
  });
  return raiz;
}

// As palavras acesas. Ao mudar de página, as que saíram dela largam a placa de vídeo: escondidas numa aba fechada,
// elas não recebem aviso nenhum quando são tiradas.
const acesas = new Map();
addEventListener('hashchange', () => setTimeout(() => { for (const [raiz, apagar] of acesas) if (!raiz.isConnected) apagar(); }, 700));

function acender(raiz, letras, tela, palavra, receita) {
  const FOLGA = receita.folga;
  const gl = tela.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return;
  const peca = (tipo, fonte) => { const o = gl.createShader(tipo); gl.shaderSource(o, fonte); gl.compileShader(o); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, peca(gl.VERTEX_SHADER, VERTICE));
  gl.attachShader(prog, peca(gl.FRAGMENT_SHADER, receita.cor));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(prog, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const tempo = gl.getUniformLocation(prog, 't'), tamanho = gl.getUniformLocation(prog, 'em');
  const proprio = receita.preparar?.(gl, prog);

  // A palavra desenhada numa imagem, no mesmo lugar e tamanho do texto da página.
  function medir() {
    const s = getComputedStyle(letras), em = parseFloat(s.fontSize), w = letras.offsetWidth, a = letras.offsetHeight;
    if (!w || !em) return;
    const L = w + 2 * FOLGA.lado * em, A = a + (FOLGA.cima + FOLGA.baixo) * em, k = Math.min(Math.max(devicePixelRatio || 1, receita.nitidez || 1), 2);
    Object.assign(tela.style, { left: `${-FOLGA.lado * em}px`, top: `${-FOLGA.cima * em}px`, width: `${L}px`, height: `${A}px` });
    tela.width = Math.round(L * k); tela.height = Math.round(A * k);
    const molde = document.createElement('canvas'), c = molde.getContext('2d');
    molde.width = tela.width; molde.height = tela.height;
    c.fillStyle = '#000'; c.fillRect(0, 0, molde.width, molde.height);
    c.globalCompositeOperation = 'lighter';
    c.font = `${s.fontWeight} ${em * k}px ${s.fontFamily}`;
    const m = c.measureText(palavra), sobe = m.fontBoundingBoxAscent, desce = m.fontBoundingBoxDescent;
    const x = FOLGA.lado * em * k, y = FOLGA.cima * em * k + (a * k - sobe - desce) / 2 + sobe;
    c.fillStyle = '#f00'; c.fillText(palavra, x, y);
    if (receita.traco) { c.strokeStyle = '#f00'; c.lineJoin = 'round'; c.lineWidth = receita.traco * em * k; c.strokeText(palavra, x, y); }
    // o halo: só a sombra da palavra, desenhada fora da imagem
    const longe = molde.width * 2;
    c.shadowColor = '#00f'; c.shadowBlur = em * k * .42; c.shadowOffsetX = longe; c.fillStyle = '#00f';
    c.fillText(palavra, x - longe, y);
    proprio?.medir(c, { x, y, em: em * k, altura: tela.height, letras });
    gl.viewport(0, 0, tela.width, tela.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, molde);
    gl.uniform2f(tamanho, (em * k) / tela.width, (em * k) / tela.height);
    pintar(performance.now());
    raiz.classList.add('acesa');   // a partir daqui a letra que se vê é a do desenho
  }
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches, comeco = performance.now() - 5000;
  function pintar(agora) { gl.uniform1f(tempo, parado ? 5 : ((agora - comeco) / 1000) % 600); proprio?.quadro(gl, agora); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  let laco = 0, ultimo = 0, visto = true;
  function rodar(agora) {
    laco = 0;
    if (!raiz.isConnected) { apagar(); return; }
    if (agora - ultimo > 30) { ultimo = agora; pintar(agora); }   // uns 30 quadros por segundo bastam para fogo
    seguir();
  }
  function seguir() { if (!laco && visto && !parado) laco = requestAnimationFrame(rodar); }
  // Saiu da página (outra aba do site): larga a placa de vídeo.
  function apagar() { acesas.delete(raiz); cancelAnimationFrame(laco); olho.disconnect(); regua.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  const olho = new IntersectionObserver(es => {
    if (!raiz.isConnected) { cancelAnimationFrame(laco); laco = 0; apagar(); return; }
    visto = es.at(-1).isIntersecting; if (visto) seguir();
  });
  const regua = new ResizeObserver(() => { if (raiz.isConnected) medir(); });
  tela.addEventListener('webglcontextlost', () => { visto = false; raiz.classList.remove('acesa'); });
  medir();
  acesas.set(raiz, apagar);
  olho.observe(raiz); regua.observe(letras);
  seguir();
}
