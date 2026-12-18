// Maestria da La Magie (regras enviadas pelo usuário): Maestria do PV, Maestria do PM e Iluminação.
// PV máximo + (modificador de Constituição × Maestria do PV)
// PM máximo + (Maestria do PM × nível de Iluminação)
// Cada experiência marcante dá pontos conforme o grau dela; o histórico guarda o quê e o quando.

export const GRAUS = [
  {
    id: 'relevante', nome: 'Relevante', pv: 2, pm: 1,
    textoPV: 'Experiência que exige comprometimento significativo e testa capacidades já desenvolvidas. O personagem precisa ir além de seus métodos habituais e adquire um avanço perceptível de resistência, disciplina, compreensão ou controle.',
    exemplosPV: 'concluir treinamento rigoroso com mestre experiente; sobreviver a uma masmorra perigosa; dominar parcialmente uma energia antes incontrolável; superar limitação importante; enfrentar adversário que exige grande parte de suas capacidades.',
    textoPM: 'Experiência que proporciona um avanço perceptível na compreensão ou utilização da própria energia. O indivíduo desenvolve maior familiaridade com suas propriedades, aperfeiçoa uma técnica ou compreende aspectos que anteriormente lhe eram desconhecidos.',
    exemplosPM: 'dominar uma técnica de circulação energética; compreender uma propriedade da própria mana; estabelecer uma conexão mais consciente com sua fonte de poder; concluir um treinamento especializado.',
  },
  {
    id: 'extraordinaria', nome: 'Extraordinária', pv: 9, pm: 2,
    textoPV: 'Experiência incomum que confronta os próprios limites do personagem. Requer esforço excepcional, aprendizado profundo, determinação ou sobrevivência a circunstâncias que excedem as possibilidades de aventureiros comuns. É um marco pessoal.',
    exemplosPV: 'sobreviver a um confronto contra adversário muito superior; concluir formação rigorosa de uma organização rara; dominar técnica ancestral; retornar de região da qual poucos regressam; superar provação que questiona sua identidade; adaptar-se a uma energia sobrenatural hostil.',
    textoPM: 'Experiência que exige um aprofundamento significativo na relação com a energia. O indivíduo precisa superar limitações anteriores, desenvolver novas formas de manifestação ou compreender aspectos que antes estavam além de sua capacidade.',
    exemplosPM: 'dominar parcialmente uma energia anteriormente instável; desenvolver uma técnica própria; superar uma limitação importante na manipulação energética; estabelecer uma conexão espiritual mais profunda.',
  },
  {
    id: 'epica', nome: 'Épica', pv: 38, pm: 3,
    textoPV: 'Experiência de proporções excepcionais que estabelece uma divisão marcante entre quem o personagem era e quem se tornou. Pode envolver grande dificuldade, responsabilidade, aprendizado ou contato com forças extraordinárias e marcar a história de uma organização, cidade, povo ou região. A simples presença não é suficiente: é necessário participar significativamente e ser transformado.',
    exemplosPV: 'liderar a defesa de uma cidade durante uma invasão; desempenhar papel decisivo em guerra devastadora; concluir jornada com uma entidade ancestral; dominar técnica considerada quase impossível; contribuir decisivamente para derrotar criatura lendária; reconquistar território perdido; superar provação capaz de destruir sua identidade.',
    textoPM: 'Experiência que provoca uma transformação significativa na compreensão e no domínio da própria força. O indivíduo alcança conhecimentos ou capacidades que representam uma ruptura com seu desenvolvimento anterior.',
    exemplosPM: 'dominar uma técnica ancestral; assimilar uma fonte de energia sobrenatural incompatível com sua constituição anterior; desenvolver um método inteiramente novo de manipulação energética; estabelecer uma conexão profunda com uma entidade extraordinária.',
  },
  {
    id: 'lendaria', nome: 'Lendária', pv: 111, pm: 5,
    textoPV: 'Experiência raríssima de transformação profunda e excepcional. Pode envolver a superação de limites tidos como inalcançáveis, feitos aparentemente impossíveis ou conhecimentos que transcendem capacidades ordinárias. Pode alterar o destino de civilizações, mas também ser uma conquista íntima que ninguém mais testemunhou.',
    exemplosPV: 'impedir catástrofe continental; desempenhar papel decisivo contra uma entidade que ameaça uma civilização; sobreviver a uma provação divina e retornar transformado; desenvolver técnica inédita que rompe limites conhecidos; dominar fenômeno considerado impossível; alcançar compreensão extraordinária de si após décadas de dedicação.',
    textoPM: 'Experiência raríssima que transforma profundamente a relação do indivíduo com sua fonte de energia. Representa uma realização excepcional, dificilmente reproduzível, capaz de alterar permanentemente suas capacidades e sua compreensão do sobrenatural.',
    exemplosPM: 'alcançar uma compreensão inédita de sua própria natureza energética; dominar uma força considerada impossível de assimilar; estabelecer uma conexão permanente com uma entidade primordial; desenvolver uma manifestação que rompe os limites conhecidos de sua tradição.',
  },
];

export const ILUMINACAO = [
  { nome: 'Sem Iluminação', numeral: '', grau: '', nivel: 0, texto: '', sintese: '' },
  {
    nome: 'Sensibilidade', numeral: 'I', grau: 'Primeiro Grau', nivel: 1,
    texto: 'O indivíduo ultrapassa a percepção ordinária e reconhece a existência de uma dimensão que anteriormente lhe era inacessível. Passa a perceber manifestações que não podem ser explicadas pelos sentidos comuns e reconhece, pela primeira vez, a verdadeira natureza de sua própria energia.',
    sintese: 'A descoberta de que existe algo além daquilo que os sentidos podem alcançar.',
  },
  {
    nome: 'Afinidade', numeral: 'II', grau: 'Segundo Grau', nivel: 2,
    texto: 'O indivíduo deixa de ser um mero observador e estabelece uma relação profunda com a força que reconheceu. Sua compreensão ultrapassa o conhecimento teórico e passa a envolver uma experiência íntima de sua natureza, suas propriedades e suas leis.',
    sintese: 'A compreensão de que aquilo que existe além também possui uma relação com sua própria existência.',
  },
  {
    nome: 'Condução', numeral: 'III', grau: 'Terceiro Grau', nivel: 3,
    texto: 'O indivíduo alcança uma compreensão que lhe permite intervir conscientemente na manifestação de sua energia. Não depende mais apenas de técnicas convencionais ou métodos aprendidos. Sua percepção alcança os princípios que governam sua força, permitindo-lhe compreender e direcionar suas manifestações a partir de sua própria vontade.',
    sintese: 'O conhecimento deixa de ser contemplativo e passa a permitir a intervenção sobre aquilo que foi compreendido.',
  },
  {
    nome: 'Integração', numeral: 'IV', grau: 'Quarto Grau', nivel: 5,
    texto: 'A distinção entre o indivíduo e a força que cultiva começa a perder seu significado. Sua compreensão alcança uma profundidade na qual corpo, consciência e essência passam a manifestar uma mesma natureza. A energia já não é percebida como algo externo ou simplesmente possuído, mas como parte inseparável de sua existência.',
    sintese: 'A compreensão de que aquele que conhece e aquilo que é conhecido não são inteiramente separados.',
  },
  {
    nome: 'Transcendência', numeral: 'V', grau: 'Quinto Grau', nivel: 7,
    texto: 'O indivíduo alcança uma realização que ultrapassa os limites conhecidos da existência. Sua compreensão da força cultivada atinge profundidades que não podem ser transmitidas por ensinamentos convencionais. As distinções entre energia, essência e realidade assumem um significado inteiramente diferente. Sua existência passa a expressar uma condição que poucos indivíduos poderiam conceber, quanto mais alcançar.',
    sintese: 'A superação dos limites da própria compreensão e da natureza que antes o definia.',
  },
];

const n = v => Number(v) || 0;
export const grauDe = id => GRAUS.find(g => g.id === id) || GRAUS[0];
export const iluminacaoDe = nome => ILUMINACAO.find(i => i.nome === nome) || ILUMINACAO[0];
export const pontosDe = r => grauDe(r.grau)[r.tipo === 'pm' ? 'pm' : 'pv'];

// Garante o formato { pv, pm, iluminacao, historico: [{ id, tipo, grau, data, motivo }] }.
// pv e pm são pontos que já existiam sem registro (da ficha antiga); o histórico soma por cima.
export function normalizarMaestria(m, novoId) {
  m = { pv: 0, pm: 0, iluminacao: 'Sem Iluminação', ...(m || {}) };
  m.historico = Array.isArray(m.historico) ? m.historico : [];
  for (const r of m.historico) { r.id ||= novoId(); r.tipo = r.tipo === 'pm' ? 'pm' : 'pv'; r.grau = grauDe(r.grau).id; r.bloqueada = !!r.bloqueada; }
  m.iluminacao = iluminacaoDe(m.iluminacao).nome;
  return m;
}

// Registro bloqueado (r.bloqueada) fica no histórico, mas não conta nos totais nem no PV e PM.
export function totaisMaestria(m) {
  const conta = tipo => m.historico.filter(r => r.tipo === tipo && !r.bloqueada);
  const soma = tipo => conta(tipo).reduce((s, r) => s + pontosDe(r), 0);
  const bloqueadas = tipo => m.historico.filter(r => r.tipo === tipo && r.bloqueada).reduce((s, r) => s + pontosDe(r), 0);
  const ilum = iluminacaoDe(m.iluminacao);
  return { pv: n(m.pv) + soma('pv'), pm: n(m.pm) + soma('pm'), iluminacao: ilum.nome, nivel: ilum.nivel,
    bloqueadasPV: bloqueadas('pv'), bloqueadasPM: bloqueadas('pm') };
}
