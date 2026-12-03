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
    avisar('');
    desenharTudo(dados, $('app'));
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
