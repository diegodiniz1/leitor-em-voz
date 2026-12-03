'use strict';

// Capítulo e seção: a faixa é a unidade que se ouve, mas o livro pode ter um
// nível acima dela. Quando uma abertura que entrou numa faixa se chama
// "Capítulo 2 …", "Parte I …" (ou Livro, Movimento, Ato), ela começa um grupo,
// e cada faixa ganha:
//   parte  "Capítulo 2 · Como funciona"  o grupo a que pertence
//   nome   "Seção 2.1 Quais são as peças…"  o título sem repetir o grupo
// O grupo acaba na próxima abertura de grupo, ou antes, quando chega uma
// faixa que é do livro e não do grupo: epílogo, fontes, apêndice… ou, se as
// faixas do grupo vinham marcadas ("Capítulo 6 · Seção 6.1"), a primeira sem
// a marca. Livro sem essas aberturas fica sem grupos: cada faixa é um capítulo.

const GRUPO = /^(parte|cap[ií]tulo|livro|movimento|ato)\s+([ivxlcdm]+|\d+)\b/i;
const DO_LIVRO = /^(pr[óo]logo|ep[íi]logo|posf[áa]cio|ap[êe]ndices?|coda|conclus[ãa]o|fontes|refer[êe]ncias|notas|agradecimentos|gloss[áa]rio|bibliografia)\b/i;

function emPartes(faixas) {
  let grupo = null; // { rotulo, marca, marcadas }
  for (const f of faixas) {
    const abertura = [...(f.aberturas || [])].reverse().find((t) => GRUPO.test(t));
    delete f.aberturas;
    if (abertura) {
      const marca = GRUPO.exec(abertura)[0];
      const resto = abertura.slice(marca.length).replace(/^[\s:·.–—-]+/, '');
      grupo = { rotulo: resto ? `${marca} · ${resto}` : marca, marca, marcadas: false };
    }
    if (!grupo) continue;
    // "Capítulo 1 · Seção 1.1" é do Capítulo 1; "Capítulo 10 · …" não.
    const titulo = f.titulo.toLowerCase();
    const marca = grupo.marca.toLowerCase();
    const marcada = titulo.startsWith(marca) && !/[\p{L}\p{N}]/u.test(titulo[marca.length] || '');
    if (!abertura && !marcada && (grupo.marcadas || DO_LIVRO.test(f.titulo))) {
      grupo = null;
      continue;
    }
    if (marcada) grupo.marcadas = true;
    f.parte = grupo.rotulo;
    if (marcada) {
      const nome = f.titulo.slice(grupo.marca.length).replace(/^[\s:·.–—-]+/, '');
      if (nome) f.nome = nome;
    }
  }
  return faixas;
}

module.exports = { emPartes };
