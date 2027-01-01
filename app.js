import { desenharTudo } from './render.js?v=183';
import { pedirTema } from './musica.js?v=183';

const $ = id => document.getElementById(id);
const avisar = texto => { $('aviso').textContent = texto; };

// Endereço e chave "publicável" do Supabase. Podem ficar no código:
// quem protege os dados são as regras de acesso do banco.
const URL_BANCO = 'https://euypylimyxmpjwoxtpdh.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_-vRmHChd1NyE3JA3y8GOXg_uUUVpu-L';

// Tabela -> coluna usada para ordenar.
const TABELAS = {
  perfil: 'id', pessoas: 'id', relacoes: 'id', lugares: 'id', eventos: 'ordem',
  obsidianas: 'ordem', pendencias: 'id', conclusoes: 'id', fragmentos: 'id', fotos_legendas: 'ordem',
  poderes: 'ordem', restricoes: 'id', habilidades: 'ordem', vinculo_categorias: 'ordem', vinculos: 'id', objetivos: 'ordem', nucleo: 'circulo',
  calendario_estado: 'id', calendario_periodos: 'id', lembretes: 'id', compras: 'id', financas: 'id', negocios: 'id', negocios_meses: 'id', caixinhas: 'ordem', caixinhas_mov: 'id',
  despesas: 'id', despesas_pagamentos: 'id',
  ficha_dados: 'ordem', ficha_atributos: 'ordem', ficha_pericias: 'ordem', ficha_habilidades: 'ordem', ficha_itens: 'ordem',
  ficha_jogo: 'id', musicas: 'ordem', mapas: 'id', mapa_zonas: 'ordem', temas: 'id',
  mural_fios: 'id', mural_fotos: 'id', sonhar: 'ordem',
  investigacao: 'ordem', investigacao_assuntos: 'ordem', investigacao_fios: 'id', investigacao_fotos: 'id', jornais: 'id', cultivo: 'ordem',
};

// Colunas buscadas na entrada. Os fragmentos vêm sem o texto bruto (é o que mais pesa);
// o texto só é buscado quando a aba Arquivo abre (textosFragmentos).
const COLUNAS = { fragmentos: 'id,assunto,mencionados,observacoes,processado,criado_em,categoria' };

// Eventos marcados como ocultos ficam no banco só para consulta: não vêm para o site
// (nem na Linha do tempo, nem no calendário, nem nas fichas).
const visiveis = (tabela, pedido) => (tabela === 'eventos' ? pedido.eq('oculto', false) : pedido);

async function textosFragmentos() {
  const { data, error } = await banco.from('fragmentos').select('id,conteudo').order('id');
  if (error) throw error;
  return data;
}

let banco;

// ---------- Tabelas que o site altera ----------
// Vínculos (Filho dos sonhos) e Objetivos. As regras do banco só deixam o dono ler e mudar.

async function conferir(pedido) {
  const { error } = await pedido;
  if (error) throw error;
}

const editavel = tabela => ({
  async carregar() {
    const { data, error } = await visiveis(tabela, banco.from(tabela).select('*')).order(TABELAS[tabela]);
    if (error) throw error;
    return data;
  },
  adicionar: campos => conferir(banco.from(tabela).insert(campos)),
  // Cria e devolve a linha criada (com o id dela).
  async criar(campos) {
    const { data, error } = await banco.from(tabela).insert(campos).select().single();
    if (error) throw error;
    return data;
  },
  mudar: (id, campos) => conferir(banco.from(tabela).update(campos).eq('id', id)),
  remover: id => conferir(banco.from(tabela).delete().eq('id', id)),
});

const vinculos = editavel('vinculos');
const objetivos = editavel('objetivos');
const muralFios = editavel('mural_fios');    // o fio vermelho do mural: objetivo com objetivo, ou com pessoa
const muralFotos = editavel('mural_fotos');  // onde cada foto foi pregada
const eventos = editavel('eventos');         // o banco só deixa ler e criar (botão "Pôr na Linha do tempo")
const lembretes = editavel('lembretes');
const compras = editavel('compras');        // a lista de compras, embaixo do calendário
const financas = editavel('financas');      // o livro-caixa do Vesper (aba Finanças)
const negocios = editavel('negocios');      // os negócios do Vesper (aba Finanças, subaba Negócios)
const negociosMeses = editavel('negocios_meses'); // os meses fechados de cada negócio (o d20 e o lucro)
const caixinhas = editavel('caixinhas');    // as caixinhas (aba Finanças, subaba Caixinhas)
const caixinhasMov = editavel('caixinhas_mov'); // o que entrou e saiu de cada caixinha
const despesas = editavel('despesas');      // as contas de todo mês (aba Finanças, subaba Despesas)
const despesasPag = editavel('despesas_pagamentos'); // cada conta paga, ligada ao lançamento no livro-caixa
const musicas = editavel('musicas');
const mapaZonas = editavel('mapa_zonas');   // o banco só deixa mudar (nome, tipo, anotações)
// O quadro de investigação: as pistas (o site só muda onde cada papel foi pregado) e o lugar das fotos e dos cartões.
const investigacao = { pistas: editavel('investigacao'), fotos: editavel('investigacao_fotos') };

// Calendário: a tabela calendario_estado tem uma linha só (id 1) com o dia atual da história.
const calendario = {
  marcarHoje: ({ ano, mes, dia }) => conferir(banco.from('calendario_estado')
    .upsert({ id: 1, ano, mes, dia, atualizado_em: new Date().toISOString() })),
};

// Ficha de jogo: uma linha só (id 1) com a ficha inteira em JSON. Só o dono lê e grava.
// Cada gravação muda atualizado_em (o banco faz isso sozinho, venha ela de onde vier), e é por ele que a ficha
// percebe que outra versão chegou: salvar só grava se a versão do banco ainda for a que a ficha conhecia.
const fichaJogo = {
  async carregar() {
    const { data, error } = await banco.from('ficha_jogo').select('dados,atualizado_em').eq('id', 1).single();
    if (error) throw error;
    return data;
  },
  async versao() {
    const { data, error } = await banco.from('ficha_jogo').select('atualizado_em').eq('id', 1).single();
    if (error) throw error;
    return data.atualizado_em;
  },
  // Devolve a hora da gravação, ou null se o banco tinha outra versão (e aí nada foi gravado).
  async salvar(dados, versao) {
    const { data, error } = await banco.from('ficha_jogo').update({ dados }).eq('id', 1).eq('atualizado_em', versao).select('atualizado_em');
    if (error) throw error;
    return data[0]?.atualizado_em ?? null;
  },
};

// ---------- Fotos ----------
// Balde privado "fotos", uma pasta por pessoa (pessoa-17/...). Só o dono lê e envia.
// Nomes: "<tipo>-<hora>-<nome original>", com tipo 1 para fotos comuns e 0 para a foto
// de perfil escolhida (a mais recente vale). O nome original liga a foto à tabela fotos_legendas.
// Numa ficha com vários nomes (Penélope / Calypso / Kali), o nome original ganha na frente
// de quem é a foto: "1-<hora>-kali--<nome original>".

// O corte de uma foto para o perfil (corte.js) é uma cópia pequena ao lado dela: "corte-<hora da foto>-<hora do corte>-
// <x>-<y>-<largura>-<altura>.webp", com as medidas em décimos de milésimo da foto. A original nunca muda.

const BALDE = 'fotos';
const LADO_MAXIMO = 1600;

function lerNome(nome) {
  const m = /^([01])-(\d+)(?:-(.+?))?\.\w+$/.exec(nome) || [];
  return { perfil: m[1] === '0', tempo: Number(m[2]) || 0, base: m[3] || '' };
}

// Lê o nome de um corte: de que foto é (a hora dela), quando foi feito e onde fica na foto (partes de 0 a 1).
function lerCorte(nome) {
  const m = /^corte-(\d+)-(\d+)-(\d+)-(\d+)-(\d+)-(\d+)\.\w+$/.exec(nome);
  if (!m) return null;
  const [, foto, feito, ...medidas] = m.map(Number), [x, y, w, h] = medidas.map(v => v / 10000);
  return { foto, feito, x, y, w, h };
}
const horaDaFoto = caminho => lerNome(caminho.split('/').pop()).tempo;
// Os arquivos de corte de uma foto (o caminho da foto vem como "pessoa-17/1-<hora>-nome.webp").
async function cortesDe(caminho) {
  const [pasta] = caminho.split('/'), hora = horaDaFoto(caminho);
  if (!/^pessoa-\d+$/.test(pasta) || !hora) return [];
  const { data, error } = await banco.storage.from(BALDE).list(pasta, { limit: 1000, search: `corte-${hora}-` });
  if (error) throw error;
  return data.filter(a => lerCorte(a.name)?.foto === hora).map(a => `${pasta}/${a.name}`);
}
// A foto foi regravada com outra hora: o corte dela vai junto.
async function levarCortes(de, para) {
  for (const c of await cortesDe(de)) await fotos.mover(c, c.replace(`/corte-${horaDaFoto(de)}-`, `/corte-${horaDaFoto(para)}-`));
}

// "Nerona 1 (olhos).webp" vira "nerona-1-olhos".
const limparNome = nome => String(nome).replace(/\.[^.]+$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// lado e qualidade: as páginas de jornal vão maiores e mais nítidas, para as letras pequenas continuarem legíveis.
async function reduzir(arquivo, lado = LADO_MAXIMO, qualidade = 0.86) {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, lado / Math.max(imagem.width, imagem.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(imagem.width * escala);
  tela.height = Math.round(imagem.height * escala);
  tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
  const blob = await new Promise(ok => tela.toBlob(ok, 'image/webp', qualidade));
  if (!blob) throw new Error('não consegui converter a imagem');
  return blob;
}

const extensao = tipo => ({ 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' })[tipo] || 'webp';

async function guardar(pessoaId, blob, prefixo, base) {
  const caminho = `pessoa-${Number(pessoaId)}/${prefixo}-${Date.now()}${base ? '-' + base : ''}.${extensao(blob.type)}`;
  const { error } = await banco.storage.from(BALDE).upload(caminho, blob, { contentType: blob.type, upsert: false });
  if (error) throw error;
  return caminho;
}

const fotos = {
  async carregar() {
    // Todas as pastas são listadas ao mesmo tempo, e os endereços saem num pedido só
    // (antes era uma pasta depois da outra, umas 80 idas ao servidor em fila).
    const mapa = new Map();
    const { data: pastas, error } = await banco.storage.from(BALDE).list('', { limit: 1000 });
    if (error) throw error;
    const listas = await Promise.all(pastas.filter(p => !p.id && /^pessoa-\d+$/.test(p.name)).map(async pasta => {
      const { data: arquivos, error: erroLista } = await banco.storage.from(BALDE).list(pasta.name, { limit: 1000 });
      if (erroLista) throw erroLista;
      return arquivos.filter(a => a.id && !a.name.startsWith('.')).map(a => `${pasta.name}/${a.name}`);
    }));
    const caminhos = listas.flat();
    if (!caminhos.length) return mapa;
    const { data: assinados, error: erroUrl } = await banco.storage.from(BALDE).createSignedUrls(caminhos, 60 * 60 * 12);
    if (erroUrl) throw erroUrl;
    const cortes = new Map();   // o corte mais novo de cada foto
    for (const s of assinados.filter(s => s.signedUrl)) {
      const [pasta, nome] = s.path.split('/');
      const id = Number(pasta.slice('pessoa-'.length));
      const corte = lerCorte(nome);
      if (corte) {
        const chave = `${id}/${corte.foto}`;
        if (!(cortes.get(chave)?.feito > corte.feito)) cortes.set(chave, { ...corte, url: s.signedUrl });
        continue;
      }
      if (!mapa.has(id)) mapa.set(id, []);
      mapa.get(id).push({ caminho: s.path, nome, url: s.signedUrl, ...lerNome(nome) });
    }
    for (const [id, lista] of mapa) for (const f of lista) f.corte = cortes.get(`${id}/${f.tempo}`) || null;
    return mapa;
  },
  // base: nome já escolhido pelo site (o da pessoa, ex. "sarah-4"); sem ele, vale o nome original.
  async enviar(pessoaId, arquivo, quem, base) {
    const nome = base || limparNome(arquivo.name);
    await guardar(pessoaId, await reduzir(arquivo), '1', quem ? `${quem}--${nome}` : nome);
  },
  // Troca de quem é a foto (regrava com o nome novo, como em tornarCapa).
  async marcar(pessoaId, caminho, quem) {
    const atual = lerNome(caminho.split('/').pop());
    const nome = atual.base.replace(/^[a-z0-9]+--/, '');
    const { data: blob, error } = await banco.storage.from(BALDE).download(caminho);
    if (error) throw error;
    await levarCortes(caminho, await guardar(pessoaId, blob, atual.perfil ? '0' : '1', quem ? `${quem}--${nome}` : nome));
    await fotos.apagar(caminho);
  },
  // Para virar foto de perfil, a foto é regravada com o tipo 0 (o armazenamento não renomeia).
  async tornarCapa(pessoaId, caminho) {
    const { data: blob, error } = await banco.storage.from(BALDE).download(caminho);
    if (error) throw error;
    const novo = await guardar(pessoaId, blob, '0', lerNome(caminho.split('/').pop()).base);
    await levarCortes(caminho, novo);
    await fotos.apagar(caminho);
    return novo;
  },
  async baixar(caminho) {
    const { data, error } = await banco.storage.from(BALDE).download(caminho);
    if (error) throw error;
    return data;
  },
  // Guarda o corte de uma foto (ou tira, com corte = null). Com perfil, ela também vira a foto de perfil.
  // O corte novo entra antes de os velhos saírem: se a internet cair no meio, nada se perde.
  async salvarCorte(pessoaId, caminho, corte, perfil) {
    const foto = perfil ? await fotos.tornarCapa(pessoaId, caminho) : caminho;
    const velhos = await cortesDe(foto);
    if (corte) {
      const medidas = [corte.x, corte.y, corte.w, corte.h].map(v => Math.round(v * 10000)).join('-');
      const nome = `pessoa-${Number(pessoaId)}/corte-${horaDaFoto(foto)}-${Date.now()}-${medidas}.${extensao(corte.blob.type)}`;
      const { error } = await banco.storage.from(BALDE).upload(nome, corte.blob, { contentType: corte.blob.type, upsert: false });
      if (error) throw error;
    }
    if (velhos.length) {
      const { error } = await banco.storage.from(BALDE).remove(velhos);
      if (error) throw error;
    }
  },
  // Troca o nome do arquivo sem baixar nem reenviar a foto.
  async mover(de, para) {
    const { error } = await banco.storage.from(BALDE).move(de, para);
    if (error) throw error;
  },
  async apagar(caminho) {
    const { error } = await banco.storage.from(BALDE).remove([caminho, ...await cortesDe(caminho)]);
    if (error) throw error;
  },
};

// A parte escondida (clique no nome do site): lugares, criaturas e ecos. As fotos ficam na pasta "sonhar".
const sonhar = {
  ...editavel('sonhar'),
  async enviarFoto(arquivo, nome) {
    const blob = await reduzir(arquivo);
    const caminho = `sonhar/${Date.now()}-${limparNome(nome) || 'foto'}.${extensao(blob.type)}`;
    const { error } = await banco.storage.from(BALDE).upload(caminho, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    return caminho;
  },
  apagarFoto: caminho => fotos.apagar(caminho),
  async enderecos(caminhos) {
    const { data, error } = await banco.storage.from(BALDE).createSignedUrls(caminhos, 60 * 60 * 12);
    if (error) throw error;
    return new Map(data.filter(s => s.signedUrl).map(s => [s.path, s.signedUrl]));
  },
};

// Aba Jornais: as fotos das páginas ficam na pasta "jornais" do mesmo balde; a tabela guarda os caminhos e a transcrição.
const jornais = {
  ...editavel('jornais'),
  async enviarPagina(arquivo) {
    const blob = await reduzir(arquivo, 3000, 0.9);
    const caminho = `jornais/${Date.now()}-${limparNome(arquivo.name) || 'pagina'}.${extensao(blob.type)}`;
    const { error } = await banco.storage.from(BALDE).upload(caminho, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    return caminho;
  },
  apagarPagina: caminho => fotos.apagar(caminho),
  enderecos: caminhos => sonhar.enderecos(caminhos),
};

async function buscarTudo() {
  const pares = await Promise.all(Object.entries(TABELAS).map(async ([tabela, coluna]) => {
    const { data, error } = await visiveis(tabela, banco.from(tabela).select(COLUNAS[tabela] || '*')).order(coluna);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    return [tabela, data];
  }));
  return Object.fromEntries(pares);
}

// O segundo login (v180): quem está na tabela "visitantes" só olha, e só o que o dono liberou. Quem garante isso são as
// regras do banco: as tabelas fechadas voltam vazias. Das pessoas e da página do Vesper vem uma cópia resumida, sem os textos.
async function dadosDaVisita() {
  const ler = async tabela => {
    const { data, error } = await banco.from(tabela).select('*').order(tabela === 'visitantes' ? 'criado_em' : 'id');
    if (error) throw new Error(`${tabela}: ${error.message}`);
    return data;
  };
  if (!(await ler('visitantes')).length) return null;
  const [pessoas, perfil] = await Promise.all([ler('visita_pessoas'), ler('visita_perfil')]);
  return { pessoas, perfil };
}

async function mostrar(sessao) {
  $('login').hidden = !!sessao;
  $('sair').hidden = !sessao;
  $('app').hidden = true;
  $('app').replaceChildren();
  document.body.classList.toggle('na-entrada', !sessao);
  if (!sessao) {
    // Ao sair, a cena e a música da ficha que estava aberta também saem.
    window.dispatchEvent(new CustomEvent('tema-fundo', { detail: { tema: null } }));
    pedirTema(null);
    // Tela de login: o nome GRAYWOOD se forma com a poeira do fundo (fundo.js) e o formulário aparece depois.
    window.dispatchEvent(new CustomEvent('entrada', { detail: { alvo: $('titulo-entrada') } }));
    setTimeout(() => document.body.classList.add('entrada-feita'), 4500);   // garantia, se o fundo não animar
    return avisar('');
  }
  avisar('Buscando…');
  try {
    // Dados e fotos são buscados ao mesmo tempo.
    const [dados, visita, mapaFotos] = await Promise.all([
      buscarTudo(),
      dadosDaVisita(),
      fotos.carregar().catch(erro => { console.warn('Fotos indisponíveis:', erro); return new Map(); }),
    ]);
    if (!Object.values(dados).some(linhas => linhas.length)) {
      return avisar('Você entrou, mas nenhum dado está liberado para este usuário.');
    }
    avisar('');
    // O visitante não recebe nada do que altera o banco: só as fotos e os endereços das imagens (jornais e Sonhar).
    if (visita) desenharTudo({ ...dados, ...visita }, $('app'), { visita: true, mapaFotos, 
      jornais: { soLeitura: true, enderecos: jornais.enderecos }, sonhar: { soLeitura: true, enderecos: sonhar.enderecos } });
    else desenharTudo(dados, $('app'), { fotos, mapaFotos, vinculos, objetivos, lembretes, compras, financas, negocios, negociosMeses, caixinhas, caixinhasMov, despesas, despesasPag, calendario, fichaJogo, textosFragmentos, musicas, mapaZonas, muralFios, muralFotos, eventos, sonhar, investigacao, jornais });
    $('app').hidden = false;
  } catch (erro) {
    avisar('Não consegui buscar os dados: ' + erro.message);
  }
}

try {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  banco = createClient(URL_BANCO, CHAVE_PUBLICA);

  $('login').addEventListener('submit', async evento => {
    evento.preventDefault();
    $('entrar').disabled = true;
    avisar('Entrando…');
    const { data, error } = await banco.auth.signInWithPassword({ email: $('email').value, password: $('senha').value });
    $('entrar').disabled = false;
    if (error) return avisar('Não deu para entrar. Confira o e-mail e a senha.');
    $('senha').value = '';
    mostrar(data.session);
  });

  $('sair').addEventListener('click', async () => { await banco.auth.signOut(); mostrar(null); });

  const { data } = await banco.auth.getSession();
  await mostrar(data.session);
} catch (erro) {
  avisar('O site não carregou. Verifique a internet e atualize a página.');
  console.error(erro);
}
