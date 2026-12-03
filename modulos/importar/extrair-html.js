'use strict';

// HTML → livro: título, capa e capítulos, cada um com blocos de texto
// ({ tipo: 'titulo'|'p'|'li'|'legenda'|..., nivel?, texto }) e de figura
// ({ tipo: 'figura', svg | src, alt }). Sem dependência: um leitor de marcas
// simples que só precisa saber onde um bloco de texto começa e acaba.

const { emCapitulos } = require('./capitulos');
const { MARCADOR, separarFiguras, capaDe } = require('./figuras');
const { raizDoConteudo, semPartesForaDoLivro } = require('./conteudo');
const { autorDe } = require('./autor');

// <header> e <footer> ficam: muito livro na web põe o título do capítulo
// dentro de <header>. O menu (<nav>) e o que é só navegação saem.
const IGNORAR = ['head', 'script', 'style', 'noscript', 'svg', 'template', 'iframe', 'nav', 'aside', 'form', 'button', 'select', 'canvas', 'video', 'audio', 'math'];

// Marcas que quebram o texto em blocos.
const BLOCO = new Set(['p', 'li', 'blockquote', 'dd', 'dt', 'figcaption', 'td', 'th', 'pre', 'div', 'section', 'article', 'main', 'ul', 'ol', 'dl', 'table', 'tr', 'tbody', 'thead', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body', 'html', 'figure', 'details', 'summary', 'hr']);
const SEM_FECHO = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr', 'source', 'area', 'col', 'embed', 'track']);

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', middot: '·', bull: '•',
  copy: '©', reg: '®', trade: '™', deg: '°', ordm: 'º', ordf: 'ª', times: '×', rarr: '→', larr: '←',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', atilde: 'ã', otilde: 'õ', ccedil: 'ç',
  acirc: 'â', ecirc: 'ê', ocirc: 'ô', agrave: 'à', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó',
  Uacute: 'Ú', Atilde: 'Ã', Otilde: 'Õ', Ccedil: 'Ç', Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô', Agrave: 'À',
};

function decodificar(texto) {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tudo, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      try { return String.fromCodePoint(n); } catch { return tudo; }
    }
    return ENTIDADES[e] ?? tudo;
  });
}

function limparDocumento(html) {
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<![^>]*>|<\?[^>]*>/g, ' ');
  for (const marca of IGNORAR) {
    h = h.replace(new RegExp(`<${marca}\\b[^>]*>[\\s\\S]*?<\\/${marca}>`, 'gi'), ' ');
  }
  return h;
}

function blocosDe(html, figuras = []) {
  const blocos = [];
  const pilha = [];
  let buffer = '';
  let fronteira = false; // passou por uma marca desde o último texto
  let dentroLink = 0;
  let charsLink = 0; // quanto do bloco veio de dentro de <a>

  const tipoAtual = () => {
    for (let i = pilha.length - 1; i >= 0; i--) {
      const m = pilha[i];
      if (/^h[1-6]$/.test(m)) return { tipo: 'titulo', nivel: Number(m[1]) };
      if (m === 'li' || m === 'dd' || m === 'dt') return { tipo: 'li' };
      if (m === 'blockquote') return { tipo: 'citacao' };
      if (m === 'td' || m === 'th') return { tipo: 'celula' };
      if (m === 'figcaption') return { tipo: 'legenda' };
    }
    return { tipo: 'p' };
  };

  const despejar = () => {
    const texto = buffer.replace(/\s+/g, ' ').trim();
    const soLink = charsLink >= buffer.trim().length * 0.9;
    buffer = '';
    charsLink = 0;
    const tipo = tipoAtual();
    // Precisa de ao menos duas letras: "0%", "20" e "→" são enfeite da página.
    // Menos em título: "I", "V" e "12." são o nome do capítulo.
    const numeroDeCapitulo = tipo.tipo === 'titulo' && /^([ivxlcdm]+|\d+)\.?$/i.test(texto);
    if (!numeroDeCapitulo && (texto.length < 2 || !/\p{L}.*\p{L}/u.test(texto))) return;
    // Bloco que é só link (sumário, "A seguir →", "Ir para o texto") é menu,
    // não texto do livro. Título fica mesmo sendo link.
    if (soLink && tipo.tipo !== 'titulo') return;
    // Linha curta com seta é botão de navegação ("Ler o prólogo → Ver os capítulos").
    if (tipo.tipo === 'p' && texto.length < 90 && /[→←]/.test(texto)) return;
    blocos.push({ ...tipo, texto });
  };

  // Atributo entre aspas pode ter ">" dentro (o Wikisource guarda dados assim).
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[5] !== undefined) {
      const texto = decodificar(m[5]);
      // Junção entre marcas: "1.1</span><span>Por" vira "1.1 Por". Só quando
      // a letra seguinte é maiúscula e a anterior não é, para não separar
      // capitular ("<b>E</b>mpresa").
      if (fronteira && buffer && /[\p{Ll}\d.,;:!?)]$/u.test(buffer) && /^\p{Lu}/u.test(texto)) buffer += ' ';
      buffer += texto;
      if (dentroLink) charsLink += texto.trim().length ? texto.length : 0;
      fronteira = false;
      continue;
    }
    fronteira = true;
    const fecha = m[1] === '/';
    const marca = m[2].toLowerCase();
    if (marca === 'br') { buffer += ' '; continue; }
    if (marca === 'a') { dentroLink = Math.max(0, dentroLink + (fecha ? -1 : 1)); continue; }
    if (marca === MARCADOR) {
      if (fecha) continue;
      despejar();
      const figura = figuras[Number(/data-n="(\d+)"/.exec(m[3])?.[1])];
      if (figura) blocos.push({ tipo: 'figura', ...figura });
      continue;
    }
    if (!BLOCO.has(marca)) continue;
    despejar();
    if (SEM_FECHO.has(marca) || m[4] === '/') continue;
    if (fecha) {
      const i = pilha.lastIndexOf(marca);
      if (i >= 0) pilha.length = i;
    } else {
      pilha.push(marca);
    }
  }
  despejar();
  return blocos;
}

// Bloco de texto repetido em seguida (cabeçalho fixo, legenda dupla) sai uma vez só.
function semRepetidos(blocos) {
  return blocos.filter((b, i) => i === 0 || b.texto === undefined || b.texto !== blocos[i - 1].texto);
}

// `base`: endereço da página, para achar a capa e as imagens com caminho relativo.
function extrairHtml(html, base = '') {
  const tituloTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const corpo = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html);
  // Só a área do livro (conteudo.js). As figuras saem antes da limpeza, que
  // joga fora todo <svg>.
  const area = raizDoConteudo(semPartesForaDoLivro(corpo ? corpo[1] : html));
  const { html: semFiguras, figuras } = separarFiguras(area, base);
  const blocos = semRepetidos(blocosDe(limparDocumento(semFiguras), figuras));
  // Título: o h1 do livro; senão o h1 da página (fora da área, como no
  // Wikisource); senão o <title>, que costuma vir com o nome do site.
  const h1 = blocos.find((b) => b.tipo === 'titulo' && b.nivel === 1)?.texto
    || decodificar((/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(corpo ? corpo[1] : html)?.[1] || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const titulo = (h1 || decodificar(tituloTag?.[1] || '').replace(/\s+/g, ' ').trim() || 'Sem título').slice(0, 160);
  return { titulo, autor: autorDe(html), capa: capaDe(html, base), capitulos: emCapitulos(blocos, titulo, { semCabecalho: true }) };
}

module.exports = { extrairHtml };
