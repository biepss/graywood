// A caixa de pergunta do site, no lugar das janelas do navegador (confirm e alert), com a cara do resto do site.
// perguntar({ titulo, texto, sim, nao, perigo, irreversivel }) devolve uma promessa: true se a pessoa confirmou.
// texto pode ser uma frase ou uma lista de frases (as vazias saem). perigo pinta o botão de vermelho e deixa o
// foco em "Cancelar", para um Enter sem querer não apagar nada. Esc, clicar fora e Cancelar respondem false.
// avisarNaTela(titulo, texto) é a versão com um botão só, para avisos.
// Usa <dialog> com showModal: o resto da página fica travado enquanto a pergunta está aberta.
// Todo texto entra como texto puro (nunca como HTML).

let fecharAberta = null;
let conta = 0;

function el(tag, classe, ...filhos) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  e.append(...filhos.filter(f => f != null && f !== false));
  return e;
}

export function perguntar({ titulo, texto, sim = 'Confirmar', nao = 'Cancelar', perigo = false, irreversivel = false, umBotao = false } = {}) {
  fecharAberta?.(false); // uma pergunta por vez
  return new Promise(responder => {
    const id = `pergunta-${++conta}`;
    const antes = document.activeElement;
    // Só frases de verdade (false, null e textos vazios das listas saem).
    const frases = (Array.isArray(texto) ? texto : [texto]).filter(f => typeof f === 'string' && f.trim()).map(f => f.trim());

    const botaoSim = el('button', `botao pergunta-sim${perigo ? ' perigo' : ''}`, sim);
    const botaoNao = !umBotao && el('button', 'discreto pergunta-nao', nao);
    botaoSim.type = 'button';
    if (botaoNao) botaoNao.type = 'button';
    const tituloEl = el('h2', 'pergunta-titulo', titulo);
    tituloEl.id = `${id}-titulo`;
    const corpo = el('div', 'pergunta-corpo',
      ...frases.map(f => el('p', 'pergunta-texto', f)),
      irreversivel && el('p', 'pergunta-aviso', 'Não dá para desfazer.'));
    corpo.id = `${id}-texto`;
    const dialogo = el('dialog', `pergunta${perigo ? ' perigo' : ''}`,
      el('div', 'pergunta-caixa', tituloEl, corpo, el('div', 'pergunta-botoes', botaoNao, botaoSim)));
    dialogo.setAttribute('role', umBotao ? 'dialog' : 'alertdialog');
    dialogo.setAttribute('aria-labelledby', tituloEl.id);
    dialogo.setAttribute('aria-describedby', corpo.id);

    const fechar = resposta => {
      if (fecharAberta !== fechar) return;
      fecharAberta = null;
      if (dialogo.open) dialogo.close();
      dialogo.remove();
      // O foco volta para onde estava (se aquilo ainda existe na página).
      if (antes?.isConnected && (!document.activeElement || document.activeElement === document.body)) antes.focus?.({ preventScroll: true });
      responder(resposta);
    };
    fecharAberta = fechar;

    botaoSim.addEventListener('click', () => fechar(true));
    // (com umBotao, botaoNao é false, e não null: por isso o if, e não ?.)
    if (botaoNao) botaoNao.addEventListener('click', () => fechar(false));
    dialogo.addEventListener('cancel', ev => { ev.preventDefault(); fechar(false); }); // Esc
    dialogo.addEventListener('close', () => fechar(false));
    // Clicar no fundo escuro fecha (só se o clique começou e terminou fora da caixa).
    let baixouFora = false;
    dialogo.addEventListener('pointerdown', ev => { baixouFora = ev.target === dialogo; });
    dialogo.addEventListener('click', ev => { if (baixouFora && ev.target === dialogo) fechar(false); baixouFora = false; });

    document.body.append(dialogo);
    dialogo.showModal();
    (perigo && botaoNao ? botaoNao : botaoSim).focus();
  });
}

export const avisarNaTela = (titulo, texto) => perguntar({ titulo, texto, sim: 'Entendi', umBotao: true }).then(() => undefined);
