'use strict';

// Capa e imagens de um livro da web, baixadas na importação para o livro abrir
// sem internet. A capa vira dados/docs/<id>.capa.<ext>; imagem de figura com
// endereço de fora vira data: dentro do próprio livro. Falha em baixar não
// impede a importação: o livro fica com a capa desenhada e sem aquela figura.

const fsp = require('node:fs/promises');
const path = require('node:path');
const { baixarImagem } = require('./baixar-link');
const { limparSvg } = require('./figuras');

const EXTENSAO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

// Devolve o nome do arquivo da capa (ou '') e deixa as figuras prontas.
async function prepararRecursos(livro, id, pasta) {
  for (const cap of livro.capitulos) {
    const blocos = [];
    for (const b of cap.blocos) {
      if (b.tipo === 'figura' && b.svgSrc) {
        try {
          const { buffer, tipo } = await baixarImagem(b.svgSrc, 2 * 1024 * 1024);
          if (!/svg/.test(tipo)) throw new Error('não é SVG');
          b.svg = limparSvg(buffer.toString('utf8'));
          delete b.svgSrc;
        } catch {
          continue; // desenho que não baixou: a figura sai, a legenda fica
        }
      }
      if (b.tipo === 'figura' && b.src && !b.src.startsWith('data:')) {
        try {
          const { buffer, tipo } = await baixarImagem(b.src, 3 * 1024 * 1024);
          b.src = `data:${tipo};base64,${buffer.toString('base64')}`;
        } catch {
          continue; // figura que não baixou sai do livro; a legenda fica
        }
      }
      blocos.push(b);
    }
    cap.blocos = blocos;
  }
  const origemCapa = livro.capa;
  delete livro.capa;
  if (!origemCapa) return '';
  try {
    const { buffer, tipo } = await baixarImagem(origemCapa);
    const nome = `${id}.capa.${EXTENSAO[tipo] || 'img'}`;
    await fsp.writeFile(path.join(pasta, nome), buffer);
    return nome;
  } catch {
    return '';
  }
}

module.exports = { prepararRecursos };
