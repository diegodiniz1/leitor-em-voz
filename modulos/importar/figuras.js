'use strict';

// Figuras e capa de um livro na web.
// - Cada <figure> com um desenho (SVG) ou imagem vira um bloco "figura" do
//   livro. A legenda (<figcaption>) continua sendo texto: é ela que a voz lê.
// - O SVG é limpo antes de guardar: sem script, sem evento, sem link para fora.
//   O que sobra é desenho, e ele herda a cor do texto do leitor (currentColor).
// - A capa é a og:image da página, ou a imagem marcada como capa.

const MARCADOR = 'leitor-figura';
// Algum traço de desenho dentro do <svg>; sem nenhum, ele é só a moldura.
const TRACO = /<(path|rect|circle|ellipse|line|polyline|polygon|text|image|use)\b/i;

function limparSvg(svg) {
  return svg
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    // <style> de SVG embutido vale para a página inteira; a cor vem do leitor.
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Link só para dentro do próprio desenho (#id); nada que carregue de fora.
    .replace(/\s+(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, 'none')
    .trim();
}

function atributo(tag, nome) {
  const m = new RegExp(`\\b${nome}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? (m[2] ?? m[3]) : '';
}

function absoluto(endereco, base) {
  if (!endereco) return '';
  if (/^data:image\//i.test(endereco)) return endereco;
  try {
    return new URL(endereco, base).href;
  } catch {
    return '';
  }
}

// Troca o desenho de cada <figure> por um marcador e devolve os desenhos à parte.
function separarFiguras(html, base) {
  const figuras = [];
  const novo = html.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, (fig) => {
    const svg = /<svg\b[\s\S]*?<\/svg>/i.exec(fig);
    const img = /<img\b[^>]*>/i.exec(fig);
    let figura = null;
    if (svg) {
      const titulo = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(svg[0]) || [])[1] || '';
      figura = { svg: limparSvg(svg[0]), alt: titulo.replace(/<[^>]+>/g, '').trim() };
      // Site que só desenha quando a figura aparece na tela: a página traz a
      // moldura vazia e o endereço do desenho em data-src. A importação baixa.
      const dataSrc = atributo(/<svg\b[^>]*>/i.exec(svg[0])[0], 'data-src');
      if (dataSrc && !TRACO.test(svg[0])) figura.svgSrc = absoluto(dataSrc, base);
    } else if (img && !/cover-art/i.test(img[0])) {
      const src = absoluto(atributo(img[0], 'src'), base);
      if (src) figura = { src, alt: atributo(img[0], 'alt') };
    }
    if (!figura) return fig;
    const n = figuras.push(figura) - 1;
    const desenho = svg ? svg[0] : img[0];
    return fig.replace(desenho, `<${MARCADOR} data-n="${n}"></${MARCADOR}>`);
  });
  return { html: novo, figuras };
}

function capaDe(html, base) {
  const og = /<meta\b[^>]*property\s*=\s*["']og:image["'][^>]*>/i.exec(html);
  if (og) {
    const url = absoluto(atributo(og[0], 'content'), base);
    if (url) return url;
  }
  const capa = /<img\b[^>]*class\s*=\s*["'][^"']*cover[^"']*["'][^>]*>/i.exec(html);
  return capa ? absoluto(atributo(capa[0], 'src'), base) : '';
}

module.exports = { MARCADOR, separarFiguras, capaDe, limparSvg };
