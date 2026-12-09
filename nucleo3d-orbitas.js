// Modo "Órbitas" do Núcleo em 3D (o primeiro que foi feito; o modo "Claro" está em nucleo3d.js).
// Vesper brilhando no centro e os três níveis como órbitas inclinadas,
// cada pessoa uma foto com o nome, girando devagar dentro de uma poeira de estrelas.
// Arrastar gira, a rodinha (ou pinça) aproxima, clicar numa pessoa abre a ficha.
// A biblioteca 3D (Three.js) só é baixada quando a aba abre pela primeira vez.

const BASE = 'https://cdn.jsdelivr.net/npm/three@0.170.0';

// Cada nível: raio da órbita, cor, inclinação (em radianos) e velocidade do giro.
const ANEIS = {
  1: { raio: 3.7, cor: 0xc9a46a, incl: [0.20, 0, 0.12], vel: 0.05, tam: 1.75 },
  2: { raio: 6.0, cor: 0x9d86e0, incl: [-0.14, 0, -0.24], vel: -0.032, tam: 1.6 },
  3: { raio: 8.3, cor: 0xcfc7d8, incl: [0.10, 0, 0.32], vel: 0.022, tam: 1.5 },
};
const NOMES_NIVEL = { 1: 'Primeiro nível', 2: 'Segundo nível', 3: 'Terceiro nível' };
const FONTE = 'Georgia, "Times New Roman", serif';

export async function montar(caixa, { centro, membros, aoAbrir }) {
  const THREE = await import(`${BASE}/+esm`);
  const { OrbitControls } = await import(`${BASE}/examples/jsm/controls/OrbitControls.js/+esm`);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Base: palco, câmera e controles ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (erro) { throw new Error('Este navegador não desenha 3D: ' + erro.message); }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const tela = renderer.domElement;
  tela.className = 'nucleo-tela';
  tela.setAttribute('aria-label', 'O Núcleo em 3D. Arraste para girar; a lista abaixo tem os mesmos nomes.');
  tela.setAttribute('role', 'img');

  const dica = Object.assign(document.createElement('p'), { className: 'nucleo-dica', textContent: 'Arraste para girar · role ou use dois dedos para aproximar · toque num nome para abrir' });
  const etiqueta = Object.assign(document.createElement('div'), { className: 'nucleo-etiqueta' });
  etiqueta.hidden = true;
  caixa.replaceChildren(tela, etiqueta, dica);

  const cena = new THREE.Scene();
  cena.fog = new THREE.FogExp2(0x141317, 0.018);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 220);
  const alvoCamera = new THREE.Vector3();
  const controles = new OrbitControls(camera, tela);
  Object.assign(controles, {
    enableDamping: true, dampingFactor: 0.06, enablePan: false, rotateSpeed: 0.6, zoomSpeed: 0.8,
    minDistance: 6, maxDistance: 34, minPolarAngle: 0.2, maxPolarAngle: Math.PI * 0.78,
    autoRotate: !calmo, autoRotateSpeed: 0.35,
  });

  // ---------- Texturas feitas na hora (sem arquivos) ----------
  const textura = tela2d => { const t = new THREE.CanvasTexture(tela2d); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const brilho = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return textura(c);
  })();
  const ponto = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return textura(c);
  })();

  const iniciais = nome => String(nome).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  const corCss = n => '#' + n.toString(16).padStart(6, '0');

  // O cartão de cada pessoa: foto redonda com aro e o nome embaixo.
  function cartao(nome, cor, url) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 384;
    const g = c.getContext('2d');
    const tex = textura(c);
    const desenhar = imagem => {
      g.clearRect(0, 0, c.width, c.height);
      g.save();
      g.beginPath(); g.arc(160, 140, 118, 0, Math.PI * 2); g.closePath();
      g.fillStyle = '#1d1b22'; g.fill(); g.clip();
      if (imagem) {
        const lado = Math.min(imagem.width, imagem.height);
        const sx = (imagem.width - lado) / 2;
        const sy = imagem.height > imagem.width ? (imagem.height - lado) * 0.12 : 0;   // puxa para o rosto
        g.drawImage(imagem, sx, sy, lado, lado, 42, 22, 236, 236);
      } else {
        g.fillStyle = corCss(cor); g.font = `600 92px ${FONTE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(iniciais(nome), 160, 146);
      }
      g.restore();
      g.lineWidth = 9; g.strokeStyle = corCss(cor);
      g.beginPath(); g.arc(160, 140, 118, 0, Math.PI * 2); g.stroke();
      g.font = `600 54px ${FONTE}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(20,19,23,.85)';
      const texto = nome.length > 12 ? nome.slice(0, 11) + '…' : nome;
      g.strokeText(texto, 160, 346); g.fillStyle = '#ece5d8'; g.fillText(texto, 160, 346);
      tex.needsUpdate = true;
    };
    desenhar(null);
    if (url) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { try { desenhar(img); } catch { desenhar(null); } };
      img.src = url;
    }
    return tex;
  }

  // ---------- Estrelas ao fundo ----------
  const nEstrelas = 1400;
  const posEstrelas = new Float32Array(nEstrelas * 3), corEstrelas = new Float32Array(nEstrelas * 3);
  const paleta = [new THREE.Color(0xc9a46a), new THREE.Color(0x9d86e0), new THREE.Color(0xece5d8)];
  for (let i = 0; i < nEstrelas; i++) {
    const r = 24 + Math.random() * 40, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    posEstrelas.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th)], i * 3);
    const c = paleta[i % 3].clone().multiplyScalar(0.6 + Math.random() * 0.4);
    corEstrelas.set([c.r, c.g, c.b], i * 3);
  }
  const geoEstrelas = new THREE.BufferGeometry();
  geoEstrelas.setAttribute('position', new THREE.BufferAttribute(posEstrelas, 3));
  geoEstrelas.setAttribute('color', new THREE.BufferAttribute(corEstrelas, 3));
  const estrelas = new THREE.Points(geoEstrelas, new THREE.PointsMaterial({
    size: 0.35, map: ponto, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  cena.add(estrelas);

  // ---------- Vesper no centro ----------
  const nucleo = new THREE.Group();
  cena.add(nucleo);
  const auraGrande = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, color: 0x9d86e0, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  auraGrande.scale.setScalar(9);
  const auraOuro = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, color: 0xc9a46a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  auraOuro.scale.setScalar(4.2);
  const fotoCentro = new THREE.Sprite(new THREE.SpriteMaterial({ map: cartao(centro.nome, 0xc9a46a, centro.foto), transparent: true, depthWrite: false }));
  fotoCentro.scale.set(2.3, 2.76, 1);
  fotoCentro.userData = { nome: centro.nome, nivel: 'O centro do Núcleo', href: centro.href, circulo: 0, baseEscala: [2.3, 2.76] };
  nucleo.add(auraGrande, auraOuro, fotoCentro);

  // ---------- As órbitas e as pessoas ----------
  // No celular (tela em pé) os cartões ficam maiores, para as fotos darem para reconhecer.
  const escalaCartao = (caixa.clientWidth || 1) < (caixa.clientHeight || 1) ? 1.4 : 1;
  const clicaveis = [fotoCentro];
  const pessoas = [];
  const giros = [];
  for (const [nivel, a] of Object.entries(ANEIS)) {
    const deste = membros.filter(m => m.circulo === Number(nivel));
    const plano = new THREE.Group();
    plano.rotation.set(...a.incl);
    cena.add(plano);
    const giro = new THREE.Group();
    plano.add(giro);
    giros.push({ giro, vel: a.vel });

    // O fio da órbita (fino e nítido) e um halo largo e fraco por cima.
    const fio = new THREE.Mesh(new THREE.TorusGeometry(a.raio, 0.02, 8, 240),
      new THREE.MeshBasicMaterial({ color: a.cor, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    fio.rotation.x = Math.PI / 2;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(a.raio, 0.14, 8, 240),
      new THREE.MeshBasicMaterial({ color: a.cor, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.rotation.x = Math.PI / 2;
    plano.add(fio, halo);

    // Poeira que gira junto com a órbita.
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, r = a.raio + (Math.random() - 0.5) * 0.6;
      pos.set([Math.cos(th) * r, (Math.random() - 0.5) * 0.18, Math.sin(th) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    giro.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, map: ponto, color: a.cor, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })));

    // As pessoas, espalhadas por igual na órbita.
    deste.forEach((m, i) => {
      const angulo = (i / deste.length) * Math.PI * 2 + Number(nivel) * 0.9;
      const grupo = new THREE.Group();
      grupo.position.set(Math.cos(angulo) * a.raio, 0, Math.sin(angulo) * a.raio);
      const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, color: a.cor, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
      aura.scale.setScalar(a.tam * escalaCartao * 1.9);
      aura.position.y = 0.18;
      const foto = new THREE.Sprite(new THREE.SpriteMaterial({ map: cartao(m.rotulo, a.cor, m.foto), transparent: true, depthWrite: false }));
      const tam = a.tam * escalaCartao;
      foto.scale.set(tam, tam * 1.2, 1);
      foto.userData = { nome: m.rotulo, nivel: NOMES_NIVEL[nivel], href: m.href, circulo: Number(nivel), baseEscala: [tam, tam * 1.2], aura };
      grupo.add(aura, foto);
      giro.add(grupo);
      clicaveis.push(foto);
      pessoas.push({ m, grupo, foto, aura, fase: Math.random() * Math.PI * 2, ritmo: 0.6 + Math.random() * 0.5 });
    });
  }

  // ---------- Fios entre pessoas ligadas ----------
  // Laços do desenho (Evelyn e Nerval) e as várias faces de uma mesma pessoa (Penélope, Calypso, Kali).
  const pares = [];
  const porChave = new Map();
  for (const p of pessoas) {
    for (const chave of [p.m.laco && 'laco:' + p.m.laco, 'pessoa:' + p.m.pessoaId]) {
      if (!chave) continue;
      if (!porChave.has(chave)) porChave.set(chave, []);
      porChave.get(chave).push(p);
    }
  }
  for (const [chave, grupo] of porChave) {
    if (grupo.length < 2) continue;
    for (let i = 0; i < grupo.length - 1; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 32 }, () => new THREE.Vector3()));
      const linha = new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: chave.startsWith('laco') ? 0xc9a46a : 0x9d86e0, transparent: true, opacity: chave.startsWith('laco') ? 0.7 : 0.45,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      cena.add(linha);
      pares.push({ a: grupo[i], b: grupo[i + 1], linha });
    }
  }
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), meio = new THREE.Vector3();
  const curva = new THREE.QuadraticBezierCurve3(pa, meio, pb);
  const atualizarFios = () => {
    for (const { a, b, linha } of pares) {
      a.foto.getWorldPosition(pa); b.foto.getWorldPosition(pb);
      meio.copy(pa).add(pb).multiplyScalar(0.5);
      meio.y += 0.8 + pa.distanceTo(pb) * 0.12;     // um arco suave por cima
      const pts = curva.getPoints(31);
      linha.geometry.setFromPoints(pts);
    }
  };

  // ---------- Tamanho ----------
  // Tela deitada: cabe a órbita de fora inteira. Tela em pé (celular): lente mais aberta, câmera
  // mais alta (as órbitas viram quase círculos) e cabe até a do meio; a de fora passa pelas bordas.
  let largura = 1, altura = 1;
  const emPe = () => camera.aspect < 1;
  const distanciaIdeal = () => {
    const precisa = emPe() ? 6.6 : 10.2;
    return Math.min(30, Math.max(13, precisa / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)));
  };
  function medir() {
    largura = caixa.clientWidth || 1; altura = caixa.clientHeight || 1;
    renderer.setSize(largura, altura, false);
    camera.aspect = largura / altura;
    camera.fov = emPe() ? 62 : 45;
    camera.updateProjectionMatrix();
  }
  medir();
  const ideal = distanciaIdeal();
  const altitude = emPe() ? 0.66 : 0.42;
  // Entrada: a câmera vem de longe e desce até o lugar, como quem chega num sonho.
  const destino = new THREE.Vector3(0, ideal * altitude, ideal * Math.sqrt(1 - altitude * altitude));
  const partida = destino.clone().setLength(Math.min(controles.maxDistance, ideal * 1.9)).setY(destino.y * 1.9);
  camera.position.copy(calmo ? destino : partida);
  controles.target.copy(alvoCamera);
  controles.update();
  // A entrada segue o relógio (2,4 s), não os quadros: mesmo com a aba lenta, ela termina na hora.
  let entrada = calmo ? 1 : 0, comecoEntrada = null;
  const observadorTamanho = new ResizeObserver(medir);
  observadorTamanho.observe(caixa);

  // ---------- Mouse e toque ----------
  const raio = new THREE.Raycaster();
  const ponteiro = new THREE.Vector2();
  let sobre = null, inicio = null, mexeu = false;
  const projetar = new THREE.Vector3();

  function acharEm(x, y) {
    const r = tela.getBoundingClientRect();
    ponteiro.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    raio.setFromCamera(ponteiro, camera);
    return raio.intersectObjects(clicaveis, false)[0]?.object || null;
  }
  function marcarSobre(obj) {
    if (obj === sobre) return;
    sobre = obj;
    tela.style.cursor = obj ? 'pointer' : '';
    etiqueta.hidden = !obj;
    if (obj) etiqueta.replaceChildren(Object.assign(document.createElement('strong'), { textContent: obj.userData.nome }), document.createTextNode(obj.userData.nivel));
  }
  const esconderDica = () => dica.classList.add('sumiu');
  tela.addEventListener('pointermove', e => {
    if (inicio && Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 6) mexeu = true;
    if (e.pointerType === 'mouse' && !inicio) marcarSobre(acharEm(e.clientX, e.clientY));
  });
  tela.addEventListener('pointerleave', () => { if (!inicio) marcarSobre(null); });
  tela.addEventListener('pointerdown', e => { inicio = [e.clientX, e.clientY]; mexeu = false; esconderDica(); });
  tela.addEventListener('pointerup', e => {
    const foiToque = inicio && !mexeu;
    inicio = null;
    if (!foiToque) return;
    const obj = acharEm(e.clientX, e.clientY);
    if (obj) aoAbrir(obj.userData, e.clientX, e.clientY);
    else if (e.pointerType !== 'mouse') marcarSobre(null);
  });
  controles.addEventListener('start', () => { controles.autoRotate = false; entrada = 1; esconderDica(); });
  // Depois de um tempo sem mexer, volta a girar sozinho.
  let parado = null;
  controles.addEventListener('end', () => {
    clearTimeout(parado);
    if (!calmo) parado = setTimeout(() => { controles.autoRotate = true; }, 6000);
  });

  // ---------- Animação ----------
  const relogio = new THREE.Clock();
  let rodando = false, quadro = 0;
  const suave = (atual, alvo, f) => atual + (alvo - atual) * f;

  function passo() {
    if (!rodando) return;
    if (!caixa.isConnected) { desmontar(); return; }
    quadro = requestAnimationFrame(passo);
    const dt = Math.min(relogio.getDelta(), 0.05);
    const t = relogio.elapsedTime;

    if (entrada < 1) {
      comecoEntrada ??= performance.now();
      entrada = Math.min(1, (performance.now() - comecoEntrada) / 2400);
      camera.position.lerpVectors(partida, destino, 1 - Math.pow(1 - entrada, 3));
    }
    if (!calmo) {
      for (const { giro, vel } of giros) giro.rotation.y += vel * dt;
      estrelas.rotation.y += 0.004 * dt;
      const pulso = 1 + Math.sin(t * 1.3) * 0.06;
      auraOuro.scale.setScalar(4.2 * pulso);
      auraGrande.material.opacity = 0.42 + Math.sin(t * 0.7) * 0.08;
    }
    for (const p of pessoas) {
      if (!calmo) p.grupo.position.y = Math.sin(t * p.ritmo + p.fase) * 0.14;
      const destaque = sobre === p.foto ? 1.25 : 1;
      const apagar = sobre && sobre !== p.foto ? 0.45 : 1;
      const [bx, by] = p.foto.userData.baseEscala;
      p.foto.scale.set(suave(p.foto.scale.x, bx * destaque, 0.15), suave(p.foto.scale.y, by * destaque, 0.15), 1);
      p.foto.material.opacity = suave(p.foto.material.opacity, apagar, 0.12);
      p.aura.material.opacity = suave(p.aura.material.opacity, sobre === p.foto ? 0.75 : 0.32 * apagar, 0.12);
    }
    {
      const destaque = sobre === fotoCentro ? 1.18 : 1;
      const [bx, by] = fotoCentro.userData.baseEscala;
      fotoCentro.scale.set(suave(fotoCentro.scale.x, bx * destaque, 0.15), suave(fotoCentro.scale.y, by * destaque, 0.15), 1);
    }
    atualizarFios();
    controles.update(dt);

    // A etiqueta (nome e nível) acompanha a foto apontada.
    if (sobre) {
      sobre.getWorldPosition(projetar).project(camera);
      etiqueta.style.left = `${((projetar.x + 1) / 2) * largura}px`;
      etiqueta.style.top = `${((1 - projetar.y) / 2) * altura}px`;
    }
    renderer.render(cena, camera);
  }

  function ativar() {
    if (rodando || document.hidden) return;
    rodando = true;
    relogio.getDelta();
    medir();
    quadro = requestAnimationFrame(passo);
  }
  function desativar() {
    rodando = false;
    cancelAnimationFrame(quadro);
  }
  const aoTrocarVisibilidade = () => { if (document.hidden) desativar(); else if (!caixa.closest('[hidden]')) ativar(); };
  document.addEventListener('visibilitychange', aoTrocarVisibilidade);

  function desmontar() {
    desativar();
    observadorTamanho.disconnect();
    document.removeEventListener('visibilitychange', aoTrocarVisibilidade);
    controles.dispose();
    cena.traverse(o => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); o.material?.dispose?.(); });
    renderer.dispose();
  }

  return { ativar, desativar, desmontar };
}
