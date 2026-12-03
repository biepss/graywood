import { desenharTudo } from './render.js';

const $ = id => document.getElementById(id);
const avisar = texto => { $('aviso').textContent = texto; };

// Endereço e chave "publicável" do Supabase. Podem ficar no código:
// quem protege os dados são as regras de acesso do banco.
const URL_BANCO = 'https://euypylimyxmpjwoxtpdh.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_-vRmHChd1NyE3JA3y8GOXg_uUUVpu-L';

// Tabela -> coluna usada para ordenar.
const TABELAS = {
  perfil: 'id', pessoas: 'id', relacoes: 'id', lugares: 'id', eventos: 'ordem',
  obsidianas: 'ordem', pendencias: 'id', conclusoes: 'id', fragmentos: 'id',
};

let banco;

// ---------- Fotos ----------
// Balde privado "fotos", uma pasta por pessoa (pessoa-17/...). Só o dono lê e envia.
// Nomes: "1-<hora>" para fotos comuns e "0-<hora>" para a capa (a capa mais recente vale).

const BALDE = 'fotos';
const LADO_MAXIMO = 1600;

function ordenarFotos(itens) {
  const capas = itens.filter(f => f.nome.startsWith('0-')).sort((a, b) => b.nome.localeCompare(a.nome));
  const capa = capas[0];
  const resto = itens.filter(f => f !== capa).sort((a, b) => a.nome.localeCompare(b.nome));
  return capa ? [capa, ...resto] : resto;
}

async function reduzir(arquivo) {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(imagem.width * escala);
  tela.height = Math.round(imagem.height * escala);
  tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
  const blob = await new Promise(ok => tela.toBlob(ok, 'image/webp', 0.86));
  if (!blob) throw new Error('não consegui converter a imagem');
  return blob;
}

const extensao = tipo => ({ 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' })[tipo] || 'webp';

async function guardar(pessoaId, blob, prefixo) {
  const caminho = `pessoa-${Number(pessoaId)}/${prefixo}-${Date.now()}.${extensao(blob.type)}`;
  const { error } = await banco.storage.from(BALDE).upload(caminho, blob, { contentType: blob.type, upsert: false });
  if (error) throw error;
}

const fotos = {
  async carregar() {
    const mapa = new Map();
    const { data: pastas, error } = await banco.storage.from(BALDE).list('', { limit: 1000 });
    if (error) throw error;
    for (const pasta of pastas.filter(p => !p.id && /^pessoa-\d+$/.test(p.name))) {
      const { data: arquivos, error: erroLista } = await banco.storage.from(BALDE).list(pasta.name, { limit: 1000 });
      if (erroLista) throw erroLista;
      const caminhos = arquivos.filter(a => a.id && !a.name.startsWith('.')).map(a => `${pasta.name}/${a.name}`);
      if (!caminhos.length) continue;
      const { data: assinados, error: erroUrl } = await banco.storage.from(BALDE).createSignedUrls(caminhos, 60 * 60 * 12);
      if (erroUrl) throw erroUrl;
      const itens = assinados.filter(s => s.signedUrl)
        .map(s => ({ caminho: s.path, nome: s.path.split('/').pop(), url: s.signedUrl }));
      mapa.set(Number(pasta.name.slice('pessoa-'.length)), ordenarFotos(itens));
    }
    return mapa;
  },
  async enviar(pessoaId, arquivo) {
    await guardar(pessoaId, await reduzir(arquivo), '1');
  },
  async tornarCapa(pessoaId, caminho) {
    const { data: blob, error } = await banco.storage.from(BALDE).download(caminho);
    if (error) throw error;
    await guardar(pessoaId, blob, '0');
    await fotos.apagar(caminho);
  },
  async apagar(caminho) {
    const { error } = await banco.storage.from(BALDE).remove([caminho]);
    if (error) throw error;
  },
};

async function buscarTudo() {
  const pares = await Promise.all(Object.entries(TABELAS).map(async ([tabela, coluna]) => {
    const { data, error } = await banco.from(tabela).select('*').order(coluna);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    return [tabela, data];
  }));
  return Object.fromEntries(pares);
}

async function mostrar(sessao) {
  $('login').hidden = !!sessao;
  $('sair').hidden = !sessao;
  $('app').hidden = true;
  $('app').replaceChildren();
  if (!sessao) return avisar('');
  avisar('Buscando…');
  try {
    const dados = await buscarTudo();
    if (!Object.values(dados).some(linhas => linhas.length)) {
      return avisar('Você entrou, mas nenhum dado está liberado para este usuário.');
    }
    let mapaFotos = new Map();
    try { mapaFotos = await fotos.carregar(); } catch (erro) { console.warn('Fotos indisponíveis:', erro); }
    avisar('');
    desenharTudo(dados, $('app'), { fotos, mapaFotos });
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
