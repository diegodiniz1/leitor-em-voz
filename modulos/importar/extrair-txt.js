'use strict';

// TXT → livro. Parágrafo é o que fica entre linhas vazias; capítulo começa
// numa linha curta que diz "Capítulo", "Parte" ou "Chapter".

const LINHA_CAPITULO = /^\s*(cap[ií]tulo|parte|chapter|pr[óo]logo|ep[ií]logo)\b.{0,80}$/i;

// Arquivo antigo do Windows vem em Latin-1: se o UTF-8 deixa caractere
// trocado, lê de novo como Latin-1.
function decodificar(buffer) {
  const utf8 = buffer.toString('utf8').replace(/^﻿/, '');
  return utf8.includes('�') ? buffer.toString('latin1') : utf8;
}

function extrairTxt(buffer, nomeArquivo) {
  const texto = decodificar(buffer).replace(/\r\n?/g, '\n');
  const paragrafos = texto.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const titulo = nomeArquivo.replace(/\.[^.]+$/, '');
  const capitulos = [];
  let atual = { titulo: 'Início', blocos: [] };
  for (const p of paragrafos) {
    if (p.length <= 90 && LINHA_CAPITULO.test(p)) {
      if (atual.blocos.length) capitulos.push(atual);
      atual = { titulo: p, blocos: [{ tipo: 'titulo', nivel: 2, texto: p }] };
      continue;
    }
    atual.blocos.push({ tipo: 'p', texto: p });
  }
  if (atual.blocos.length) capitulos.push(atual);
  if (capitulos.length === 1) capitulos[0].titulo = titulo;
  return { titulo, capitulos };
}

module.exports = { extrairTxt, decodificar };
