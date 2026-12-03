'use strict';

// Markdown → livro, sem os símbolos: o que se ouve (e se vê no leitor) é o
// texto limpo. Título "#" vira capítulo, lista vira item, citação vira
// citação, tabela é lida célula por célula e bloco de código aparece na tela
// mas a voz pula.

const { emCapitulos } = require('./capitulos');

const LINHA_CAPITULO = /^\s*(cap[ií]tulo|parte|chapter|pr[óo]logo|ep[ií]logo)\b.{0,80}$/i;

// Limpa a marcação de dentro de uma linha.
function limparLinha(t) {
  return t
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // imagem: fica a descrição
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // link: fica o texto
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1') // link por referência
    .replace(/\[\^[^\]]+\]/g, '') // chamada de nota de rodapé
    .replace(/<https?:\/\/[^>]+>/g, '') // link solto entre < >
    .replace(/<\/?[a-z][^>]*>/gi, '') // HTML no meio do texto
    .replace(/`+([^`]+)`+/g, '$1') // código no meio da frase
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2') // negrito
    .replace(/(^|[^\w*])\*(?=\S)([^*]*?\S)\*(?!\w)/g, '$1$2') // itálico com *
    .replace(/(^|[^\w_])_(?=\S)([^_]*?\S)_(?!\w)/g, '$1$2') // itálico com _ (snake_case fica)
    .replace(/~~(.+?)~~/g, '$1') // riscado
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, '$1') // caractere escapado
    .replace(/\s+/g, ' ')
    .trim();
}

function blocosDe(md) {
  const linhas = md.replace(/\r\n?/g, '\n').split('\n');
  const blocos = [];
  let paragrafo = [];
  let i = 0;

  const fecharParagrafo = () => {
    const texto = limparLinha(paragrafo.join(' '));
    paragrafo = [];
    if (!texto) return;
    // Linha solta "Capítulo 3" num texto sem "#" também é título.
    if (texto.length <= 90 && LINHA_CAPITULO.test(texto)) blocos.push({ tipo: 'titulo', nivel: 2, texto });
    else blocos.push({ tipo: 'p', texto });
  };

  // Front matter (--- no topo, com chave: valor) não é texto do livro.
  if (/^---\s*$/.test(linhas[0] || '')) {
    const fim = linhas.findIndex((l, k) => k > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (fim > 0 && linhas.slice(1, fim).every((l) => !l.trim() || /^[\w-]+\s*:/.test(l) || /^\s/.test(l))) i = fim + 1;
  }

  for (; i < linhas.length; i++) {
    const linha = linhas[i];

    // Bloco de código: guardado para a tela, fora da fala.
    const cerca = /^\s*(```+|~~~+)/.exec(linha);
    if (cerca) {
      fecharParagrafo();
      const codigo = [];
      for (i++; i < linhas.length && !linhas[i].trim().startsWith(cerca[1]); i++) codigo.push(linhas[i]);
      if (codigo.join('').trim()) blocos.push({ tipo: 'codigo', texto: codigo.join('\n') });
      continue;
    }

    if (!linha.trim()) { fecharParagrafo(); continue; }

    const titulo = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(linha);
    if (titulo) {
      fecharParagrafo();
      const texto = limparLinha(titulo[2]);
      if (texto) blocos.push({ tipo: 'titulo', nivel: titulo[1].length, texto });
      continue;
    }

    // Título sublinhado: linha seguida de === ou ---.
    const proxima = linhas[i + 1] || '';
    if (paragrafo.length === 0 && linha.trim() && /^\s*(=+|-+)\s*$/.test(proxima) && !/^\s*[-*+]\s/.test(linha)) {
      blocos.push({ tipo: 'titulo', nivel: proxima.trim()[0] === '=' ? 1 : 2, texto: limparLinha(linha) });
      i++;
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(linha)) { fecharParagrafo(); continue; } // linha divisória

    const nota = /^\s*\[\^[^\]]+\]:\s*(.*)$/.exec(linha);
    if (nota) {
      fecharParagrafo();
      const texto = limparLinha(nota[1]);
      if (texto) blocos.push({ tipo: 'p', texto: `Nota: ${texto}` });
      continue;
    }

    const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(linha);
    if (item) {
      fecharParagrafo();
      const texto = limparLinha(item[1]);
      if (texto) blocos.push({ tipo: 'li', texto });
      continue;
    }

    const citacao = /^\s*>\s?(.*)$/.exec(linha);
    if (citacao) {
      fecharParagrafo();
      const partes = [citacao[1]];
      while (i + 1 < linhas.length && /^\s*>/.test(linhas[i + 1])) partes.push(linhas[++i].replace(/^\s*>\s?/, ''));
      const texto = limparLinha(partes.join(' ').replace(/^\[!\w+\]\s*/, ''));
      if (texto) blocos.push({ tipo: 'citacao', texto });
      continue;
    }

    // Tabela: a linha de separação sai; cada linha vira uma frase com as células.
    if (/^\s*\|.*\|\s*$/.test(linha)) {
      fecharParagrafo();
      if (/^[\s|:-]+$/.test(linha) && linha.includes('-')) continue;
      const celulas = linha.trim().replace(/^\||\|$/g, '').split('|').map((c) => limparLinha(c)).filter(Boolean);
      if (celulas.length) blocos.push({ tipo: 'celula', texto: celulas.join('; ') + '.' });
      continue;
    }

    paragrafo.push(linha.trim());
  }
  fecharParagrafo();
  return blocos;
}

// Texto colado ou TXT "com cara" de Markdown: título com #, negrito com **,
// link [texto](url), lista com - ou bloco de código.
function pareceMarkdown(texto) {
  const sinais = [
    /^\s{0,3}#{1,6}\s+\S/m,
    /\*\*[^*\n]+\*\*/,
    /\[[^\]\n]+\]\([^)\n]+\)/,
    /^\s*[-*+]\s+\S/m,
    /^\s*```/m,
    /^\s*>\s+\S/m,
    /^\s*\|.*\|\s*$/m,
  ];
  return sinais.filter((r) => r.test(texto)).length >= 2;
}

function extrairMd(texto, nomeArquivo) {
  const blocos = blocosDe(texto);
  const primeiro = blocos.find((b) => b.tipo === 'titulo');
  const titulo = (primeiro?.texto || nomeArquivo.replace(/\.[^.]+$/, '') || 'Sem título').slice(0, 160);
  return { titulo, capitulos: emCapitulos(blocos, titulo) };
}

module.exports = { extrairMd, pareceMarkdown };
