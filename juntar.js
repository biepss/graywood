// Junta duas versões da ficha de jogo que mudaram ao mesmo tempo (ex.: a ficha aberta no site e uma habilidade
// nova gravada direto no banco). Antes, a última a gravar apagava a outra; agora nenhuma das duas some.
//
// Três versões entram na conta: a base (a última que os dois lados tinham em comum), a minha (a ficha aberta) e a
// deles (a que está no banco). O que só um lado mudou, vale; o que os dois mudaram no mesmo lugar:
//   número ou texto curto: vale o da ficha aberta (é quem está mexendo agora);
//   moedas e XP: as duas mudanças se somam (gastar 3 de um lado e ganhar 10 do outro dá +7);
//   texto longo: fica o da ficha aberta, com as linhas novas do outro lado no fim;
//   apagado de um lado e mudado do outro: fica (na dúvida, nada se perde).

const ehObjeto = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SOMA = new Set(['xp', 't', 'po', 'pp', 'pc', 'pl']);

export function igual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (!ehObjeto(a) || !ehObjeto(b)) return false;
  // Campo que não existe e campo undefined são a mesma coisa (o JSON do banco não guarda undefined).
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => igual(a[k], b[k]));
}

const temId = lista => lista.every(x => ehObjeto(x) && x.id != null);

// Listas com id (habilidades, ataques, recursos, itens...): item por item.
function juntarComId(base, meu, deles) {
  const por = lista => new Map(lista.map(x => [x.id, x]));
  const b = por(base), m = por(meu), d = por(deles);
  const ids = lista => lista.map(x => x.id);
  const comuns = lista => ids(lista).filter(id => b.has(id) && m.has(id) && d.has(id));
  // A ordem é a da ficha aberta, a não ser que só o outro lado tenha reordenado.
  const guia = igual(comuns(base), comuns(meu)) ? deles : meu;
  const outra = guia === meu ? deles : meu;
  const ordem = ids(guia);
  ids(outra).forEach((id, i, todos) => {
    if (ordem.includes(id)) return;
    // O que só existe na outra lista entra logo depois do vizinho de cima que ela tinha.
    let j = i - 1;
    while (j >= 0 && !ordem.includes(todos[j])) j--;
    ordem.splice(j < 0 ? 0 : ordem.indexOf(todos[j]) + 1, 0, id);
  });
  const saida = [];
  for (const id of ordem) {
    const [xb, xm, xd] = [b.get(id), m.get(id), d.get(id)];
    if (xm && xd) saida.push(juntar(xb, xm, xd));
    else if (!xb) saida.push(xm || xd);                 // novo de um dos lados
    else if (!igual(xm || xd, xb)) saida.push(xm || xd); // um apagou, o outro mudou: fica
  }
  return saida;
}

// Listas sem id (perícias treinadas, efeitos de uma habilidade): soma o que cada lado pôs e tira o que cada lado tirou.
function juntarSemId(base, meu, deles) {
  const tem = (lista, x) => lista.some(y => igual(x, y));
  return [...meu.filter(x => tem(deles, x) || !tem(base, x)), ...deles.filter(x => !tem(base, x) && !tem(meu, x))];
}

function juntarTexto(base, meu, deles) {
  if (meu.includes(deles)) return meu;
  if (deles.includes(meu)) return deles;
  const linhas = t => t.split('\n').map(l => l.trim()).filter(Boolean);
  const conhecidas = new Set([...linhas(String(base ?? '')), ...linhas(meu)]);
  const novas = linhas(deles).filter(l => !conhecidas.has(l));
  return novas.length ? `${meu}\n\n${novas.join('\n')}` : meu;
}

export function juntar(base, meu, deles, chave = '') {
  if (igual(meu, deles) || igual(deles, base)) return meu;
  if (igual(meu, base)) return deles;
  if (Array.isArray(meu) && Array.isArray(deles)) {
    const b = Array.isArray(base) ? base : [];
    return temId(meu) && temId(deles) && temId(b) ? juntarComId(b, meu, deles) : juntarSemId(b, meu, deles);
  }
  if (ehObjeto(meu) && ehObjeto(deles)) {
    const b = ehObjeto(base) ? base : {};
    const saida = {};
    for (const k of new Set([...Object.keys(meu), ...Object.keys(deles)])) {
      const v = juntar(b[k], meu[k], deles[k], k);
      if (v !== undefined) saida[k] = v;
    }
    return saida;
  }
  if (meu === undefined) return deles;
  if (deles === undefined) return meu;
  if (SOMA.has(chave) && [base, meu, deles].every(n => Number.isFinite(Number(n)))) {
    return Math.round((Number(meu) + Number(deles) - Number(base)) * 100) / 100;
  }
  if (typeof meu === 'string' && typeof deles === 'string' && Math.max(meu.length, deles.length) > 80) return juntarTexto(base, meu, deles);
  return meu;
}

// Põe o resultado dentro da ficha aberta sem trocar os objetos dela: os campos que estão na tela continuam ligados
// às mesmas habilidades, e quem está digitando não perde nada.
export function assentar(destino, novo) {
  if (Array.isArray(destino)) {
    const porId = new Map(destino.filter(x => ehObjeto(x) && x.id != null).map(x => [x.id, x]));
    const livres = destino.filter(x => ehObjeto(x) && x.id == null);
    const itens = novo.map(x => {
      if (!ehObjeto(x)) return x;
      if (x.id != null) return porId.has(x.id) ? assentar(porId.get(x.id), x) : structuredClone(x);
      const i = livres.findIndex(y => igual(x, y));
      return i < 0 ? structuredClone(x) : livres.splice(i, 1)[0];
    });
    destino.splice(0, destino.length, ...itens);
    return destino;
  }
  for (const k of Object.keys(destino)) if (!(k in novo)) delete destino[k];
  for (const [k, v] of Object.entries(novo)) {
    const atual = destino[k];
    if (atual === v || igual(atual, v)) continue;
    if ((Array.isArray(atual) && Array.isArray(v)) || (ehObjeto(atual) && ehObjeto(v))) assentar(atual, v);
    else destino[k] = v !== null && typeof v === 'object' ? structuredClone(v) : v;
  }
  return destino;
}

// Os nomes do que chegou de novo ou mudou do outro lado, para o aviso na ficha.
export function oQueChegou(base, deles) {
  const listas = f => [...(f.grupos || []).flatMap(g => g.itens || []), ...(f.ataques || []), ...(f.recursos || []), ...(f.marcadores || []), ...(f.inventario || [])];
  const antes = new Map(listas(base).map(x => [x.id, x]));
  return listas(deles).filter(x => !igual(x, antes.get(x.id))).map(x => x.nome).filter(Boolean);
}
