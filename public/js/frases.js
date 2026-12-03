// Texto → frases e trechos.
// Frase é a unidade que se destaca na tela e onde dá para começar a ouvir.
// Trecho é o que vai de uma vez para a voz: algumas frases seguidas do mesmo
// parágrafo (ou da mesma página), para a voz não parar a cada ponto final e
// para o player ter folga de adiantar o próximo.

const segmentador = new Intl.Segmenter('pt-BR', { granularity: 'sentence' });
const LIMITE_FRASE = 380;
const LIMITE_TRECHO = 420;

// Divide uma frase longa demais numa vírgula ou ponto e vírgula perto do meio.
function quebrarLonga(p) {
  const saida = [];
  let { t, i } = p;
  while (t.length > LIMITE_FRASE) {
    const janela = t.slice(0, LIMITE_FRASE);
    let corte = Math.max(janela.lastIndexOf('; '), janela.lastIndexOf(': '), janela.lastIndexOf(', '));
    if (corte < 120) corte = janela.lastIndexOf(' ');
    if (corte < 60) break;
    saida.push({ t: t.slice(0, corte + 1), i });
    i += corte + 1;
    t = t.slice(corte + 1);
  }
  saida.push({ t, i });
  return saida;
}

// Devolve [{ texto, ini, fim }] com a posição de cada frase no texto original
// (o PDF precisa dela para achar a frase na página).
export function dividir(texto) {
  const partes = [];
  for (const { segment, index } of segmentador.segment(texto)) {
    const ultima = partes[partes.length - 1];
    const curta = segment.trim().length < 6;
    // "1." "Sr." "a)" sozinhos não são frase: juntam com a vizinha.
    if (ultima && (curta || ultima.t.trim().length < 18) && (ultima.t + segment).length < LIMITE_FRASE) {
      ultima.t += segment;
      continue;
    }
    partes.push({ t: segment, i: index });
  }
  return partes
    .flatMap(quebrarLonga)
    .filter((p) => /[\p{L}\p{N}]/u.test(p.t))
    .map((p) => ({ texto: p.t, ini: p.i, fim: p.i + p.t.length }));
}

// O que a voz recebe: sem hífen de quebra de linha, sem enfeite.
export function paraFala(texto) {
  return texto
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, '$1$2')
    .replace(/(\p{L})-\s+(\p{Ll})/gu, (tudo, a, b) => (tudo.includes('\n') ? a + b : tudo))
    // Endereço de site soletrado não serve para ninguém.
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ')
    // Sobra de Markdown que escapou da limpeza: ** __ ` e # no começo.
    .replace(/(\*{2,}|_{2,}|`+)/g, '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/[→←↑↓►▶•■□◆◇★☆✓✔]/g, ' ')
    .replace(/\s·\s/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Agrupa frases em trechos: só frases do mesmo grupo (bloco ou página), até
// LIMITE_TRECHO caracteres. Título sempre vai sozinho, para ter a pausa dele.
export function emTrechos(frases) {
  const trechos = [];
  let atual = null;
  frases.forEach((f, i) => {
    const cabe = atual && f.grupo === atual.grupo && !f.titulo && !frases[atual.ini].titulo
      && atual.chars + f.fala.length <= LIMITE_TRECHO;
    if (!cabe) {
      atual = { ini: i, fim: i + 1, grupo: f.grupo, chars: f.fala.length };
      trechos.push(atual);
      return;
    }
    atual.fim = i + 1;
    atual.chars += f.fala.length + 1;
  });
  return trechos;
}

// Marca a posição (em caracteres falados) de cada frase no capítulo, usada
// para estimar tempo e para pular pela barra.
export function numerar(frases) {
  let pos = 0;
  for (const f of frases) {
    f.pos = pos;
    pos += f.fala.length + 1;
  }
  return pos;
}
