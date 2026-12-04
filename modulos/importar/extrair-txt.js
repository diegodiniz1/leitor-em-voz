'use strict';

// TXT → livro. Parágrafo é o que fica entre linhas vazias; texto sem nenhuma
// linha vazia (o colado de página ou de PDF costuma vir assim) tem um
// parágrafo por linha. Capítulo começa numa linha curta que diz "Capítulo",
// "Parte" ou "Chapter", mesmo grudada nas outras linhas.

const LINHA_CAPITULO = /^\s*(cap[ií]tulo|parte|chapter|pr[óo]logo|ep[ií]logo)\b.{0,80}$/i;

// Arquivo antigo do Windows vem em Latin-1: se o UTF-8 deixa caractere
// trocado, lê de novo como Latin-1.
function decodificar(buffer) {
  const utf8 = buffer.toString('utf8').replace(/^﻿/, '');
  return utf8.includes('�') ? buffer.toString('latin1') : utf8;
}

function extrairTxt(buffer, nomeArquivo) {
  const texto = decodificar(buffer).replace(/\r\n?/g, '\n').trim();
  const titulo = nomeArquivo.replace(/\.[^.]+$/, '');
  const capitulos = [];
  let atual = { titulo: 'Início', blocos: [] };
  // Dentro de um parágrafo quebrado em linhas ("…a outra\nparte da cidade"),
  // só é capítulo a linha com maiúscula logo depois de uma frase terminada.
  // A linha sozinha entre linhas vazias vale como antes, com qualquer letra.
  const linhaDeCapitulo = (l, anterior, sozinha) => l.length <= 90 && LINHA_CAPITULO.test(l)
    && (sozinha || (/^\p{Lu}/u.test(l) && (!anterior || /[.!?:;"”»)]$/.test(anterior))));
  const juntar = (linhas) => linhas.join(' ').replace(/\s+/g, ' ').trim();
  // Sem linha vazia nenhuma: cada linha é um parágrafo.
  const porLinha = !/\n\s*\n/.test(texto);
  for (const bloco of texto.split(/\n\s*\n/)) {
    let linhas = [];
    const fecharParagrafo = () => {
      const p = juntar(linhas);
      if (p) atual.blocos.push({ tipo: 'p', texto: p });
      linhas = [];
    };
    const cruas = bloco.split('\n').filter((c) => c.trim());
    for (const crua of cruas) {
      const l = crua.replace(/\s+/g, ' ').trim();
      if (linhaDeCapitulo(l, linhas[linhas.length - 1], cruas.length === 1)) {
        fecharParagrafo();
        if (atual.blocos.length) capitulos.push(atual);
        atual = { titulo: l, blocos: [{ tipo: 'titulo', nivel: 2, texto: l }] };
        continue;
      }
      linhas.push(l);
      if (porLinha) fecharParagrafo();
    }
    fecharParagrafo();
  }
  if (atual.blocos.length) capitulos.push(atual);
  if (capitulos.length === 1) capitulos[0].titulo = titulo;
  return { titulo, capitulos };
}

module.exports = { extrairTxt, decodificar };
