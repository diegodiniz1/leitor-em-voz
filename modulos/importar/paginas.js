'use strict';

// Livro em várias páginas (Wikisource e sites parecidos): a página do link é
// só o índice, com um link para cada capítulo logo abaixo do endereço dela
// (".../Dom_Casmurro" → ".../Dom_Casmurro/I", ".../Dom_Casmurro/II"…). Aí o
// leitor baixa cada capítulo, um por vez e com intervalo (o site recusa
// rajada), e monta o livro com uma faixa por página.

const { baixarLink } = require('./baixar-link');
const { extrairHtml } = require('./extrair-html');

const POUCO_TEXTO = 5000; // índice tem pouco texto do livro
const MINIMO_LINKS = 3;
const MAXIMO_PAGINAS = 400;
const INTERVALO_MS = 300;
const decodificar = (t) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

function linksDeCapitulo(html, urlFinal) {
  const base = new URL(urlFinal);
  const prefixo = `${decodeURIComponent(base.pathname).replace(/\/$/, '')}/`;
  const vistos = new Set();
  const links = [];
  for (const m of html.matchAll(/<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi)) {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
    if (!href) continue;
    let url;
    try { url = new URL(decodificar(href), base); } catch { continue; }
    const caminho = decodeURIComponent(url.pathname);
    if (url.origin !== base.origin || !caminho.startsWith(prefixo) || caminho.length === prefixo.length) continue;
    if (url.search || vistos.has(caminho)) continue;
    vistos.add(caminho);
    url.hash = '';
    links.push({ url: url.href, texto: decodificar(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() });
  }
  return links;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Devolve o livro montado das páginas, ou null se o link não é um índice.
async function livroEmPaginas(html, urlFinal, indice, contarChars) {
  if (contarChars(indice) > POUCO_TEXTO) return null;
  const links = linksDeCapitulo(html, urlFinal).slice(0, MAXIMO_PAGINAS);
  if (links.length < MINIMO_LINKS) return null;
  const capitulos = [];
  let falhas = 0;
  for (const [i, link] of links.entries()) {
    if (i) await espera(INTERVALO_MS);
    try {
      const pagina = await baixarLink(link.url);
      if (pagina.tipo !== 'html') throw new Error('não é página');
      const parte = extrairHtml(pagina.html, pagina.urlFinal);
      const blocos = parte.capitulos.flatMap((c) => c.blocos);
      if (!blocos.length) throw new Error('página vazia');
      // Nome da faixa: o título da página ("I") e o nome no índice ("Do título").
      const doTexto = blocos.find((b) => b.tipo === 'titulo')?.texto;
      const titulo = doTexto && link.texto && doTexto !== link.texto ? `${doTexto}. ${link.texto}` : doTexto || link.texto || `Página ${i + 1}`;
      capitulos.push({ titulo, blocos });
    } catch {
      falhas++;
    }
  }
  if (!capitulos.length || falhas > links.length * 0.2) {
    throw new Error(`não consegui baixar ${falhas} de ${links.length} páginas do livro; tente de novo mais tarde`);
  }
  return { titulo: indice.titulo, autor: indice.autor, capa: indice.capa, capitulos, paginasFaltando: falhas };
}

module.exports = { livroEmPaginas };
