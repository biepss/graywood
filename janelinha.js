// Janelinha com o texto inteiro de um campo que não cabe na tela (descrição dos itens do inventário).
// Abre quando o mouse para em cima por um instante e fecha quando ele sai do campo e da própria janela,
// para dar para rolar um texto comprido. Só com mouse: no toque, tocar no campo continua sendo editar.

const ESPERA = 450;   // tempo parado em cima até abrir
const SAIDA = 140;    // folga para o mouse passar do campo para a janela
const MARGEM = 10;

let janela = null, dono = null, abrir = null, fechar = null;

export function fecharJanelinha() {
  clearTimeout(abrir); clearTimeout(fechar);
  janela?.remove();
  janela = dono = null;
}

// De preferência à esquerda do campo, para não tapar as descrições de cima e de baixo; sem espaço, embaixo ou em cima.
function posicionar() {
  const r = dono.getBoundingClientRect(), larguraTela = document.documentElement.clientWidth;
  const largura = Math.min(400, larguraTela - 2 * MARGEM);
  janela.style.width = `${largura}px`;
  janela.style.maxHeight = '';
  if (r.left - 6 - largura >= MARGEM) {
    janela.style.maxHeight = `${Math.min(420, innerHeight - 2 * MARGEM)}px`;
    janela.style.left = `${r.left - 6 - largura}px`;
    janela.style.top = `${Math.max(MARGEM, Math.min(r.top, innerHeight - janela.offsetHeight - MARGEM))}px`;
    return;
  }
  const embaixo = innerHeight - r.bottom - 2 * MARGEM, emCima = r.top - 2 * MARGEM;
  const sobe = janela.offsetHeight > embaixo && emCima > embaixo;
  janela.style.maxHeight = `${Math.max(120, Math.min(420, sobe ? emCima : embaixo))}px`;
  janela.style.left = `${Math.max(MARGEM, Math.min(r.left, larguraTela - largura - MARGEM))}px`;
  janela.style.top = `${sobe ? r.top - janela.offsetHeight - 6 : r.bottom + 6}px`;
}

function mostrar(el, ler) {
  const { titulo, texto } = ler();
  if (!el.isConnected || !String(texto || '').trim()) return;
  fecharJanelinha();
  dono = el;
  janela = document.createElement('div');
  janela.className = 'janelinha';
  janela.setAttribute('role', 'tooltip');
  const nome = document.createElement('strong'), corpo = document.createElement('p');
  nome.textContent = titulo; corpo.textContent = String(texto).trim();
  janela.append(nome, corpo);
  janela.addEventListener('pointerenter', () => clearTimeout(fechar));
  janela.addEventListener('pointerleave', sair);
  document.body.append(janela);
  posicionar();
}

const sair = () => { clearTimeout(abrir); clearTimeout(fechar); fechar = setTimeout(fecharJanelinha, SAIDA); };

// ler() devolve { titulo, texto } na hora de abrir, para mostrar sempre o que está escrito agora.
export function comJanelinha(el, ler) {
  el.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(abrir); clearTimeout(fechar);
    if (dono !== el) abrir = setTimeout(() => mostrar(el, ler), ESPERA);
  });
  el.addEventListener('pointerleave', sair);
  // Escrevendo com a janela aberta, o texto dela acompanha.
  el.addEventListener('input', () => {
    if (dono !== el) return;
    const { texto } = ler();
    if (!String(texto || '').trim()) return fecharJanelinha();
    janela.querySelector('p').textContent = String(texto).trim();
    posicionar();
  });
  return el;
}

// A página rolou, mudou de tamanho ou de aba: a janela ficaria solta no lugar errado.
addEventListener('scroll', e => { if (janela && !janela.contains(e.target) && e.target !== dono) fecharJanelinha(); }, { capture: true, passive: true });
addEventListener('resize', fecharJanelinha);
addEventListener('hashchange', fecharJanelinha);
addEventListener('keydown', e => { if (e.key === 'Escape') fecharJanelinha(); });
