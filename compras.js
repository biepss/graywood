// Lista de compras, embaixo do calendário (tabela compras).
// O que ainda falta comprar fica em cima; o que já foi comprado desce riscado, e um botão tira todos de uma vez.
// Clicar no item marca ou desmarca; ✎ edita (Enter salva, Esc cancela); × apaga.
// Todo texto vindo do banco entra como texto puro (nunca como HTML).

import { perguntar } from './pergunta.js?v=135';

function h(tag, atributos, ...filhos) {
  const el = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos || {})) {
    if (valor == null || valor === false) continue;
    if (nome === 'class') el.className = valor;
    else if (nome.startsWith('on')) el.addEventListener(nome.slice(2), valor);
    else el.setAttribute(nome, valor === true ? '' : valor);
  }
  for (const filho of filhos.flat(Infinity)) {
    if (filho == null || filho === false || filho === '') continue;
    el.append(filho instanceof Node ? filho : String(filho));
  }
  return el;
}

// api: { carregar, adicionar, mudar, remover } (a tabela compras). Sem api, só mostra.
export function montarCompras({ lista, api }) {
  let itens = lista || [];
  let mensagem = '', ocupado = false, editando = null;
  const caixa = h('section', { class: 'compras', 'aria-label': 'Lista de compras' });

  const ordenados = () => [...itens].sort((a, b) => Number(a.comprado) - Number(b.comprado) || a.id - b.id);

  async function executar(texto, acao, feito, foco) {
    if (ocupado) return;
    ocupado = true;
    mensagem = texto;
    desenhar();
    try {
      await acao();
      itens = await api.carregar();
      mensagem = feito;
    } catch (erro) {
      mensagem = 'Não deu certo: ' + erro.message;
    }
    ocupado = false;
    desenhar(foco);
  }

  function itemEditando(c) {
    const campo = h('textarea', { class: 'cal-editar-texto', maxlength: 300, rows: 2, 'data-foco': 'compra-editando', 'aria-label': `Novo texto do item: ${c.texto}` });
    campo.value = c.texto;
    const cancelar = () => { editando = null; mensagem = ''; desenhar(`compra-editar-${c.id}`); };
    const salvar = () => {
      const texto = campo.value.trim();
      if (!texto) { mensagem = 'O item não pode ficar vazio. Para tirar, use o ×.'; desenhar('compra-editando'); return; }
      if (texto === c.texto) { cancelar(); return; }
      executar('Salvando…', async () => { await api.mudar(c.id, { texto }); editando = null; }, 'Item editado.', `compra-editar-${c.id}`);
    };
    campo.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); salvar(); }
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelar(); }
    });
    return h('li', { class: 'compra cal-editando' }, campo,
      h('div', { class: 'cal-editar-acoes' },
        h('button', { type: 'button', class: 'botao', onclick: salvar }, 'Salvar'),
        h('button', { type: 'button', class: 'discreto', onclick: cancelar }, 'Cancelar')));
  }

  function item(c) {
    if (editando === c.id) return itemEditando(c);
    const marca = h('input', {
      type: 'checkbox', checked: c.comprado || null, disabled: !api || null, 'data-foco': `compra-${c.id}`,
      onchange: () => executar('Salvando…', () => api.mudar(c.id, { comprado: !c.comprado }), c.comprado ? 'Voltou para a lista.' : 'Comprado.', `compra-${c.id}`),
    });
    return h('li', { class: `compra${c.comprado ? ' comprada' : ''}` },
      h('label', { class: 'compra-marca' }, marca, h('span', { class: 'compra-texto' }, c.texto)),
      api && h('button', {
        type: 'button', class: 'discreto', 'data-foco': `compra-editar-${c.id}`, 'aria-label': `Editar o item: ${c.texto}`, title: 'Editar',
        onclick: () => { editando = c.id; mensagem = ''; desenhar('compra-editando'); },
      }, '✎'),
      api && h('button', {
        type: 'button', class: 'discreto', 'aria-label': `Apagar o item: ${c.texto}`, title: 'Apagar',
        onclick: async () => {
          if (await perguntar({ titulo: 'Apagar da lista de compras?', texto: `"${c.texto}"`, sim: 'Apagar', perigo: true, irreversivel: true })) {
            executar('Apagando…', () => api.remover(c.id), 'Item apagado.', 'compra-novo');
          }
        },
      }, '×'));
  }

  function desenhar(focoGuardado) {
    const foco = focoGuardado || (caixa.contains(document.activeElement) ? document.activeElement.dataset.foco : null);
    const faltam = itens.filter(c => !c.comprado).length, comprados = itens.length - faltam;
    const entrada = api && h('input', { type: 'text', maxlength: 300, placeholder: 'Novo item', 'data-foco': 'compra-novo', 'aria-label': 'Novo item da lista de compras' });
    const adicionar = () => {
      const texto = entrada.value.trim();
      if (!texto) { mensagem = 'Escreva o item primeiro.'; desenhar('compra-novo'); return; }
      executar('Guardando…', () => api.adicionar({ texto }), 'Item guardado.', 'compra-novo');
    };
    entrada?.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); adicionar(); } });

    // (o replaceChildren escreveria "false" e "null" na tela: o que não vai aparecer sai antes)
    caixa.replaceChildren(...[
      h('h3', { class: 'cal-subtitulo' }, 'Lista de compras',
        itens.length > 0 && h('span', { class: 'compras-conta' }, faltam ? `${faltam} para comprar` : 'tudo comprado')),
      itens.length ? h('ul', { class: 'compras-lista' }, ordenados().map(item)) : h('p', { class: 'cal-vazio-texto' }, 'Nada na lista.'),
      api && h('div', { class: 'cal-novo' }, entrada, h('button', { type: 'button', class: 'botao', 'data-foco': 'compra-adicionar', onclick: adicionar }, 'Adicionar')),
      api && comprados > 0 && h('button', {
        type: 'button', class: 'discreto compras-limpar', 'data-foco': 'compra-limpar',
        onclick: async () => {
          if (!(await perguntar({
            titulo: `Tirar da lista ${comprados > 1 ? `os ${comprados} itens comprados` : 'o item comprado'}?`,
            sim: 'Tirar', perigo: true, irreversivel: true,
          }))) return;
          executar('Tirando…', () => Promise.all(itens.filter(c => c.comprado).map(c => api.remover(c.id))), 'Os comprados saíram da lista.', 'compra-novo');
        },
      }, comprados > 1 ? `Tirar os ${comprados} comprados` : 'Tirar o comprado'),
      h('p', { class: 'cal-status', role: 'status' }, mensagem),
    ].filter(Boolean));

    if (ocupado) for (const el of caixa.querySelectorAll('button, input, textarea')) el.disabled = true;
    if (foco) caixa.querySelector(`[data-foco="${foco}"]`)?.focus({ preventScroll: true });
  }

  desenhar();
  return caixa;
}
