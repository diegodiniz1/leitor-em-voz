'use strict';

// Onde está o livro dentro da página.
// - Área de conteúdo: o conteúdo da Wikipédia/Wikisource (#mw-content-text,
//   sempre), ou <main> ou um <article> só, se tiverem a maior parte do texto
//   da página; senão, a página inteira (o menu do site sai por outras regras).
// - Partes que a página marca como não sendo do livro saem: créditos, colofão,
//   licença, sumário e notas (epub:type, usado pelo Standard Ebooks e por
//   livros feitos de EPUB) e o que é "não imprimir" (cabeçalho, rodapé e
//   navegação do Wikipédia/Wikisource).

const FORA_DO_LIVRO = /\b(imprint|colophon|copyright-page|toc|endnotes|footnotes|loi|halftitlepage)\b/;

// Trecho do elemento que começa em `inicio` (posição do "<tag"), contando as
// marcas da mesma tag que abrem e fecham dentro dele.
function elementoDesde(html, inicio, tag) {
  const re = new RegExp(`<(/?)${tag}\\b(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi');
  re.lastIndex = inicio;
  let nivel = 0;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) nivel--;
    else if (!m[0].endsWith('/>')) nivel++;
    if (nivel === 0) return html.slice(inicio, m.index + m[0].length);
  }
  return html.slice(inicio);
}

const semMarcas = (h) => h.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').length;

function raizDoConteudo(corpo) {
  // Conteúdo do Wikipédia/Wikisource é marca certa: vale sempre, mesmo em
  // página curta, onde o menu tem mais texto que o capítulo.
  const mw = /<div\b[^>]*\bid\s*=\s*["']mw-content-text["'][^>]*>/i.exec(corpo);
  if (mw) return elementoDesde(corpo, mw.index, 'div');
  const candidatos = [];
  const main = /<main\b[^>]*>/i.exec(corpo);
  if (main) candidatos.push(elementoDesde(corpo, main.index, 'main'));
  const artigos = [...corpo.matchAll(/<article\b[^>]*>/gi)];
  if (artigos.length === 1) candidatos.push(elementoDesde(corpo, artigos[0].index, 'article'));
  const total = semMarcas(corpo);
  return candidatos.find((c) => semMarcas(c) >= total * 0.6) || corpo;
}

// Fora do livro: o que a página marca com epub:type (créditos, colofão…) e o
// que marca como "não imprimir" (convenção do Wikipédia/Wikisource para
// cabeçalho, rodapé, navegação e links de edição).
const NAO_IMPRIMIR = /\b(noprint|ws-noexport|printfooter|mw-editsection|catlinks|navbox|mw-jump-link)\b/;

function semPartesForaDoLivro(html) {
  let h = html;
  let m;
  const re = /<(section|div|aside|nav|span|table|p|header|footer)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  while ((m = re.exec(h))) {
    const epub = /\bepub:type\s*=\s*["']([^"']*)["']/i.exec(m[2])?.[1] || '';
    const classe = /\bclass\s*=\s*["']([^"']*)["']/i.exec(m[2])?.[1] || '';
    if (!FORA_DO_LIVRO.test(epub) && !NAO_IMPRIMIR.test(classe)) continue;
    if (m[0].endsWith('/>')) continue;
    const trecho = elementoDesde(h, m.index, m[1]);
    h = h.slice(0, m.index) + h.slice(m.index + trecho.length);
    re.lastIndex = m.index;
  }
  return h;
}

module.exports = { raizDoConteudo, semPartesForaDoLivro, elementoDesde };
