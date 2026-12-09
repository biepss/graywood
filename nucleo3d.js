// O Núcleo em 3D: Vesper brilhando no centro e os três níveis como órbitas inclinadas,
// cada pessoa uma foto com o nome, girando devagar dentro de uma poeira de estrelas.
// Arrastar gira, a rodinha (ou pinça) aproxima, clicar numa pessoa abre a ficha.
// A biblioteca 3D (Three.js) só é baixada quando a aba abre pela primeira vez.

const BASE = 'https://cdn.jsdelivr.net/npm/three@0.170.0';

// Cada nível: raio da órbita, cor e tamanho do cartão (quanto mais perto do centro, maior).
// As três órbitas ficam no mesmo plano, como anéis um dentro do outro, para não se cruzarem.
const ANEIS = {
  1: { raio: 3.6, cor: 0xc9a46a, tam: 1.6 },
  2: { raio: 6.4, cor: 0x9d86e0, tam: 1.35 },
  3: { raio: 9.1, cor: 0xcfc7d8, tam: 1.2 },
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
  // Legenda fixa no canto: que cor é cada nível.
  const legenda = Object.assign(document.createElement('ul'), { className: 'nucleo-legenda' });
  legenda.setAttribute('aria-hidden', 'true');
  for (const [nivel, a] of Object.entries(ANEIS)) {
    const item = document.createElement('li');
    item.style.setProperty('--cor', '#' + a.cor.toString(16).padStart(6, '0'));
    item.textContent = NOMES_NIVEL[nivel];
    legenda.append(item);
  }
  caixa.replaceChildren(tela, legenda, etiqueta, dica);

  const cena = new THREE.Scene();
  cena.fog = new THREE.FogExp2(0x141317, 0.018);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 220);
  const alvoCamera = new THREE.Vector3();
  const controles = new OrbitControls(camera, tela);
  Object.assign(controles, {
    enableDamping: true, dampingFactor: 0.06, enablePan: false, rotateSpeed: 0.6, zoomSpeed: 0.8,
    minDistance: 6, maxDistance: 42, minPolarAngle: 0.15, maxPolarAngle: Math.PI * 0.42,   // não deixa olhar de lado, onde os anéis se embolam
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
  const nEstrelas = 700;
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
    size: 0.3, map: ponto, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  cena.add(estrelas);

  // ---------- Vesper no centro ----------
  const nucleo = new THREE.Group();
  cena.add(nucleo);
  const auraGrande = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, color: 0x9d86e0, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  auraGrande.scale.setScalar(6);
  const auraOuro = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, color: 0xc9a46a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  auraOuro.scale.setScalar(4.2);
  const fotoCentro = new THREE.Sprite(new THREE.SpriteMaterial({ map: cartao(centro.nome, 0xc9a46a, centro.foto), transparent: true, depthWrite: false }));
  fotoCentro.scale.set(2.3, 2.76, 1);
  fotoCentro.userData = { nome: centro.nome, nivel: 'O centro do Núcleo', href: centro.href, circulo: 0, baseEscala: [2.3, 2.76] };
  nucleo.add(auraGrande, auraOuro, fotoCentro);

  // ---------- As órbitas e as pessoas ----------
  // No celular (tela em pé) os cartões ficam maiores, para as fotos darem para reconhecer.
  const escalaCartao = (caixa.clientWidth || 1) < (caixa.clientHeight || 1) ? 1.4 : 1.2;
  const clicaveis = [fotoCentro];
  const pessoas = [];

  // Cada pessoa fica no ângulo que tinha no desenho antigo; se duas ficam perto demais,
  // elas se afastam o mínimo para os cartões não se cobrirem (sem trocar a ordem).
  function espalhar(angulos, folga) {
    const n = angulos.length;
    if (n < 2) return angulos.slice();
    const ordem = angulos.map((a, i) => ({ a, i })).sort((p, q) => p.a - q.a);
    const gap = Math.min(folga, (Math.PI * 2) / n * 0.98);
    for (let volta = 0; volta < 200; volta++) {
      let mexeu = false;
      for (let k = 0; k < n; k++) {
        const p = ordem[k], q = ordem[(k + 1) % n];
        let d = q.a - p.a;
        if (k === n - 1) d += Math.PI * 2;
        if (d < gap) { const f = (gap - d) / 2 + 1e-4; p.a -= f; q.a += f; mexeu = true; }
      }
      if (!mexeu) break;
    }
    const saida = [];
    for (const { a, i } of ordem) saida[i] = a;
    return saida;
  }

  // Quem aparece com mais de um nome (a mesma pessoa): a etiqueta conta, em vez de um fio.
  const nomesDaPessoa = new Map();
  for (const m of membros) nomesDaPessoa.set(m.pessoaId, [...(nomesDaPessoa.get(m.pessoaId) || []), m.rotulo]);

  for (const [nivel, a] of Object.entries(ANEIS)) {
    const deste = membros.filter(m => m.circulo === Number(nivel));
    const tam = a.tam * escalaCartao;

    // O fio da órbita (fino e nítido) e um halo largo e bem fraco.
    const fio = new THREE.Mesh(new THREE.TorusGeometry(a.raio, 0.022, 8, 240),
      new THREE.MeshBasicMaterial({ color: a.cor, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    fio.rotation.x = Math.PI / 2;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(a.raio, 0.16, 8, 240),
      new THREE.MeshBasicMaterial({ color: a.cor, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.rotation.x = Math.PI / 2;
    cena.add(fio, halo);

    const angulos = espalhar(deste.map((m, i) => Number.isFinite(m.angulo) ? m.angulo : (i / deste.length) * Math.PI * 2),
      (tam * 1.12) / a.raio);
    deste.forEach((m, i) => {
      const grupo = new THREE.Group();
      grupo.position.set(Math.cos(angulos[i]) * a.raio, 0, Math.sin(angulos[i]) * a.raio);
      const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, color: a.cor, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
      aura.scale.setScalar(tam * 1.7);
      aura.position.y = 0.18;
      const foto = new THREE.Sprite(new THREE.SpriteMaterial({ map: cartao(m.rotulo, a.cor, m.foto), transparent: true, depthWrite: false }));
      foto.scale.set(tam, tam * 1.2, 1);
      const outros = nomesDaPessoa.get(m.pessoaId).filter(nome => nome !== m.rotulo);
      foto.userData = { nome: m.rotulo, nivel: NOMES_NIVEL[nivel], extra: outros.length ? 'Também é ' + outros.join(' e ') : '',
        href: m.href, circulo: Number(nivel), baseEscala: [tam, tam * 1.2], aura };
      grupo.add(aura, foto);
      cena.add(grupo);
      clicaveis.push(foto);
      pessoas.push({ m, grupo, foto, aura, fase: Math.random() * Math.PI * 2, ritmo: 0.6 + Math.random() * 0.5 });
    });
  }

  // ---------- Laços do desenho (Evelyn e Nerval): um fio dourado curto entre os dois ----------
  const pares = [];
  const porLaco = new Map();
  for (const p of pessoas) if (p.m.laco) porLaco.set(p.m.laco, [...(porLaco.get(p.m.laco) || []), p]);
  for (const grupo of porLaco.values()) {
    for (let i = 0; i < grupo.length - 1; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 24 }, () => new THREE.Vector3()));
      const linha = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xc9a46a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      cena.add(linha);
      pares.push({ a: grupo[i], b: grupo[i + 1], linha });
    }
  }
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), meio = new THREE.Vector3();
  const curva = new THREE.QuadraticBezierCurve3(pa, meio, pb);
  const atualizarFios = () => {
    for (const { a, b, linha } of pares) {
      a.grupo.getWorldPosition(pa); b.grupo.getWorldPosition(pb);
      pa.y -= 0.5; pb.y -= 0.5;                    // passa por baixo dos cartões, sem cobrir os rostos
      meio.copy(pa).add(pb).multiplyScalar(0.5);
      meio.y -= 0.4;
      linha.geometry.setFromPoints(curva.getPoints(23));
    }
  };

  // ---------- Tamanho ----------
  // Tela deitada: cabe a órbita de fora inteira. Tela em pé (celular): lente mais aberta, câmera
  // mais alta (as órbitas viram quase círculos) e cabe até a do meio; a de fora passa pelas bordas.
  let largura = 1, altura = 1;
  const emPe = () => camera.aspect < 1;
  // Afasta a câmera até a órbita escolhida (com os cartões) caber inteira na tela, em cima e dos lados.
  const distanciaIdeal = (altitude) => {
    const raio = emPe() ? ANEIS[2].raio + 1.0 : ANEIS[3].raio + 0.3;
    const teste = camera.clone(), ponto = new THREE.Vector3();
    for (let d = 10; d < 34; d += 0.25) {
      teste.position.set(0, d * altitude, d * Math.sqrt(1 - altitude * altitude));
      teste.lookAt(0, 0, 0); teste.updateMatrixWorld();
      let cabe = true;
      for (let k = 0; k < 48 && cabe; k++) {
        const th = (k / 48) * Math.PI * 2;
        for (const y of [-0.1, 0.8]) {
          ponto.set(Math.cos(th) * raio, y, Math.sin(th) * raio).project(teste);
          if (Math.abs(ponto.x) > 0.97 || Math.abs(ponto.y) > 0.95) { cabe = false; break; }
        }
      }
      if (cabe) return d;
    }
    return 34;
  };
  function medir() {
    largura = caixa.clientWidth || 1; altura = caixa.clientHeight || 1;
    renderer.setSize(largura, altura, false);
    camera.aspect = largura / altura;
    camera.fov = emPe() ? 62 : 50;
    camera.updateProjectionMatrix();
  }
  medir();
  const altitude = emPe() ? 0.9 : 0.7;   // de cima, os anéis se separam bem e ninguém fica atrás de ninguém
  const ideal = distanciaIdeal(altitude);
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
    if (obj) etiqueta.replaceChildren(
      Object.assign(document.createElement('strong'), { textContent: obj.userData.nome }),
      Object.assign(document.createElement('span'), { textContent: obj.userData.nivel }),
      ...(obj.userData.extra ? [Object.assign(document.createElement('em'), { textContent: obj.userData.extra })] : []));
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
      p.aura.material.opacity = suave(p.aura.material.opacity, sobre === p.foto ? 0.6 : 0.16 * apagar, 0.12);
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
