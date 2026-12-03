'use strict';

// Autor de um livro da web, pelo que a página marca, em ordem de confiança:
// <meta name="author"> e parecidos; o autor marcado como no EPUB
// (epub:type="z3998:author", Standard Ebooks); o autor do cabeçalho do
// Wikisource (id ws-author); a linha de assinatura (class byline).

const { elementoDesde } = require('./conteudo');

const LIMITE = 80;
const ATRIBUTOS = '((?:[^>"\']|"[^"]*"|\'[^\']*\')*)';

const limpar = (t) => t.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function porMeta(html) {
  for (const m of html.matchAll(new RegExp(`<meta\\b${ATRIBUTOS}>`, 'gi'))) {
    const nome = /\b(?:name|property)\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1]?.toLowerCase();
    if (!['author', 'book:author', 'dc.creator', 'citation_author'].includes(nome)) continue;
    const valor = /\bcontent\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
    if (valor && !/^https?:/i.test(valor)) return limpar(valor);
  }
  return '';
}

// Texto do primeiro elemento cuja marca de abertura passa no teste.
function porElemento(html, teste) {
  for (const m of html.matchAll(new RegExp(`<([a-z][a-z0-9]*)\\b${ATRIBUTOS}>`, 'gi'))) {
    if (teste.test(m[2])) return limpar(elementoDesde(html, m.index, m[1]));
  }
  return '';
}

function autorDe(html) {
  const autor = porMeta(html)
    || porElemento(html, /epub:type\s*=\s*["'][^"']*z3998:author/i)
    || porElemento(html, /\bid\s*=\s*["']ws-author["']/i)
    || porElemento(html, /\bclass\s*=\s*["'][^"']*\bbyline\b/i);
  return autor && autor.length <= LIMITE ? autor : '';
}

module.exports = { autorDe };
