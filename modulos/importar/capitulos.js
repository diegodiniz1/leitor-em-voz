'use strict';

// Blocos → capítulos. Capítulo começa no nível de título que mais divide o
// texto: h2 se tiver ao menos dois, senão h1, senão h3. Vale para página da
// web e para Markdown.
//
// Página que é só título (abertura de parte ou de capítulo, folha de rosto, o
// "Início" antes do primeiro título) não vira faixa: entra no começo da faixa
// seguinte, e a voz lê o título dela emendado no texto, como num audiobook.
// Trecho curto com texto de verdade (epílogo de um minuto) continua faixa.

const { emPartes } = require('./partes');

// Menos que isso de texto falado, fora os títulos: ~30 s de fala a 1×.
const MINIMO_FALADO = 450;

function falado(cap) {
  return cap.blocos.reduce((s, b) => (b.tipo === 'titulo' || b.tipo === 'codigo' || !b.texto ? s : s + b.texto.length), 0);
}

// Cada faixa sai com `aberturas`: os títulos das aberturas que entraram nela,
// que partes.js usa para saber onde começa cada capítulo ou parte.
// O limite acompanha o livro: abertura é o que fica bem abaixo de um capítulo
// típico dele (10% do capítulo do meio), nunca acima de MINIMO_FALADO. Num
// texto curto, com capítulos de 30 s, só junta o que não tem texto nenhum.
function limiteDeAbertura(capitulos) {
  const tamanhos = capitulos.map(falado).sort((a, b) => a - b);
  const meio = tamanhos[Math.floor(tamanhos.length / 2)] || 0;
  return Math.min(MINIMO_FALADO, meio * 0.1);
}

function juntarAberturas(capitulos) {
  const juntos = [];
  const limite = limiteDeAbertura(capitulos);
  let pendente = []; // blocos de aberturas à espera da próxima faixa
  let titulos = [];
  for (const cap of capitulos) {
    if (falado(cap) < limite || (falado(cap) === 0 && limite === 0)) {
      pendente.push(...cap.blocos);
      titulos.push(cap.titulo);
      continue;
    }
    juntos.push({ titulo: cap.titulo, aberturas: titulos, blocos: [...pendente, ...cap.blocos] });
    pendente = [];
    titulos = [];
  }
  // Abertura no fim do livro, sem faixa depois: vai para a última.
  if (pendente.length) {
    if (juntos.length) juntos[juntos.length - 1].blocos.push(...pendente);
    else juntos.push({ titulo: capitulos[0].titulo, blocos: pendente });
  }
  return juntos;
}

// `semCabecalho`: o que vem antes do primeiro título, se for curto, sai do
// livro. Na página da web isso é o cabeçalho do site ("Livro · Academia…",
// "0%", "Ir para o texto"); em TXT e Markdown pode ser texto do autor e fica.
function emCapitulos(blocos, tituloLivro, { semCabecalho = false } = {}) {
  const conta = (n) => blocos.filter((b) => b.tipo === 'titulo' && b.nivel === n).length;
  const nivel = [2, 1, 3].find((n) => conta(n) >= 2);
  const capitulos = [];
  let atual = { titulo: 'Início', blocos: [] };
  for (const b of blocos) {
    if (nivel && b.tipo === 'titulo' && b.nivel <= nivel) {
      if (atual.blocos.length) capitulos.push(atual);
      atual = { titulo: b.texto, blocos: [b] };
      continue;
    }
    atual.blocos.push(b);
  }
  if (atual.blocos.length) capitulos.push(atual);
  if (!capitulos.length) return [{ titulo: tituloLivro, blocos: [] }];
  if (semCabecalho && capitulos.length > 1 && capitulos[0].blocos[0]?.tipo !== 'titulo' && falado(capitulos[0]) < MINIMO_FALADO) {
    capitulos.shift();
  }
  return emPartes(juntarAberturas(capitulos));
}

module.exports = { emCapitulos, juntarAberturas };
