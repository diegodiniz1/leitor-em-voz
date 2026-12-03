// Documento PDF. As faixas vêm do sumário do próprio PDF (pdf-sumario.js). O
// texto de cada página sai pelo pdf.js, com a posição de cada pedaço, para a
// frase lida ser achada e destacada em cima da página.

import * as pdfjs from '/vendor/pdfjs/build/pdf.mjs';
import { dividir, paraFala, emTrechos, numerar } from '../frases.js';
import { faixasDoPdf } from './pdf-sumario.js';
import { paragrafosDaPagina } from './pdf-paragrafos.js';
import { guardarCapa } from './pdf-capa.js';
import { api } from '../api.js';

pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/build/pdf.worker.mjs';

const SO_NUMERO = /^[\s\divxlcdm.\-–—|/]+$/i; // número de página, cabeçalho numérico

// Título e autor que o próprio PDF declara. O título troca só se o atual é o
// nome do arquivo ("Livro_-_Autor__1"); o autor entra só se não houver um.
// Nome e autor dados à mão não mudam.
const DE_PROGRAMA = /\.(docx?|pdf|indd|tex)$|microsoft|untitled|sem t[íi]tulo|adobe|calibre|^user$|^admin/i;

async function dadosDoArquivo(pdf, info) {
  const doArquivo = String(info.origem?.arquivo || '').replace(/\.[^.]+$/, '');
  const trocarTitulo = doArquivo && info.titulo === doArquivo;
  if (!trocarTitulo && info.autor) return;
  const meta = await pdf.getMetadata().catch(() => null);
  const limpo = (v) => String(v || '').replace(/\s+/g, ' ').trim();
  const novo = {};
  const titulo = limpo(meta?.info?.Title);
  if (trocarTitulo && titulo.length >= 2 && !DE_PROGRAMA.test(titulo) && titulo !== doArquivo) novo.titulo = titulo;
  const autor = limpo(meta?.info?.Author);
  if (!info.autor && autor.length >= 2 && autor.length <= 80 && !DE_PROGRAMA.test(autor)) novo.autor = autor;
  if (!Object.keys(novo).length) return;
  Object.assign(info, novo);
  api.patch(`/api/docs/${info.id}`, novo).catch(() => {});
}

export async function abrirPdf(info) {
  // Quem fecha o PDF é a tarefa de carregamento (o documento não tem destroy).
  const tarefa = pdfjs.getDocument({
    url: `/api/docs/${info.id}/pdf`,
    cMapUrl: '/vendor/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
    wasmUrl: '/vendor/pdfjs/wasm/',
    iccUrl: '/vendor/pdfjs/iccs/',
  });
  const pdf = await tarefa.promise;

  const capitulos = await faixasDoPdf(pdf);
  await dadosDoArquivo(pdf, info);
  await guardarCapa(pdf, info); // só na primeira vez que abre

  // Antes de ler o texto, a duração é um chute de 1.800 letras por página;
  // a medição por trás (abaixo) troca pelo número de verdade.
  for (const c of capitulos) c.chars = (c.fim - c.ini + 1) * 1800;

  const paginas = new Map();
  const preparados = new Map();

  async function pagina(num) {
    if (!paginas.has(num)) {
      paginas.set(num, (async () => {
        const page = await pdf.getPage(num);
        const conteudo = await page.getTextContent();
        const itens = [];
        const linhas = []; // começo de cada linha: posição no texto, x, y e altura da letra
        let texto = '';
        let anterior = null;
        // Mesma ordem dos pedaços da camada de texto do pdf.js: um item por
        // pedaço com "str" (as marcas de conteúdo não viram pedaço).
        for (const it of conteudo.items) {
          if (it.str === undefined) continue;
          // O pdf.js nem sempre manda o espaço entre dois pedaços. Pela posição:
          // outra linha vira quebra; distância na mesma linha vira espaço.
          // O que entra aqui não pertence a pedaço nenhum, então as posições
          // dos pedaços continuam certas.
          if (anterior && it.str && !/\s$/.test(texto) && !/^\s/.test(it.str)) {
            const altura = Math.abs(it.transform[3]) || it.height || 10;
            const mesmaLinha = Math.abs(it.transform[5] - anterior.transform[5]) < altura * 0.5;
            const fimAnterior = anterior.transform[4] + anterior.width;
            if (!mesmaLinha) texto += '\n';
            else if (it.transform[4] - fimAnterior > altura * 0.12) texto += ' ';
          }
          const ini = texto.length;
          if (it.str.trim()) {
            const h = Math.abs(it.transform[3]) || it.height || 10;
            const ultima = linhas[linhas.length - 1];
            if (!ultima || Math.abs(ultima.y - it.transform[5]) > h * 0.5) linhas.push({ ini, x: it.transform[4], y: it.transform[5], h });
          }
          texto += it.str;
          itens.push({ ini, fim: texto.length });
          if (it.hasEOL) texto += '\n';
          if (it.str) anterior = it;
        }
        return { num, page, conteudo, texto, itens, ...paragrafosDaPagina(linhas, texto) };
      })());
    }
    return paginas.get(num);
  }

  // Frases do capítulo e os parágrafos (blocos) em que elas aparecem no modo
  // texto. As páginas são emendadas antes de dividir: frase que atravessa a
  // virada de página fica inteira. Cada frase guarda a página e a posição onde
  // começa, para o destaque do modo página.
  async function prepararCapitulo(i) {
    const c = capitulos[i];
    const pags = [];
    let todo = '';
    for (let num = c.ini; num <= c.fim; num++) {
      if (c.mudas?.includes(num)) continue; // capa, sumário, créditos: aparecem, a voz pula
      const p = await pagina(num);
      // Número de página sai (vira espaço: as posições continuam valendo).
      let texto = p.texto;
      for (const n of p.numerosDePagina) texto = texto.slice(0, n.ini) + ' '.repeat(n.fim - n.ini) + texto.slice(n.fim);
      if (todo) todo += '\n';
      pags.push({ p, base: todo.length });
      todo += texto;
    }
    const global = (pg, o) => pg.base + o;
    const inicios = new Set(pags.flatMap((pg) => [...pg.p.inicios].map((o) => global(pg, o))));
    // Virada de página emenda o parágrafo, menos quando uma das duas páginas é
    // curta (dedicatória, epígrafe, abertura): aí é texto à parte.
    pags.forEach((pg, k) => { if (k > 0 && (pg.p.nLinhas < 6 || pags[k - 1].p.nLinhas < 6)) inicios.add(pg.base); });
    const titulos = pags.flatMap((pg) => pg.p.titulos.map((t) => ({ ini: global(pg, t.ini), fim: global(pg, t.fim) })));
    const paginaDe = (o) => pags.findLast((pg) => pg.base <= o) || pags[0];

    // Título é frase própria, e parágrafo novo sempre começa frase nova (fala
    // de travessão não começa com maiúscula e passaria junto): corta ali.
    const todosCortes = [...titulos.flatMap((t) => [t.ini, t.fim]), ...inicios];
    const partes = [];
    for (const parte of dividir(todo.replace(/\n/g, ' '))) {
      const cortes = todosCortes.filter((o) => o > parte.ini && o < parte.fim).sort((a, b) => a - b);
      let ini = parte.ini;
      for (const corte of [...cortes, parte.fim]) {
        if (corte > ini) partes.push({ ini, fim: corte });
        ini = corte;
      }
    }

    const frases = [];
    const blocos = [];
    let depoisDe = 0;
    for (const parte of partes) {
      const bruto = todo.slice(parte.ini, parte.fim);
      if (SO_NUMERO.test(bruto) && !titulos.some((t) => t.ini <= parte.ini && parte.ini < t.fim)) continue;
      // "lumi-⏎noso" é uma palavra só, na tela e na voz.
      const limpo = bruto.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2').replace(/\s+/g, ' ').trim();
      const fala = paraFala(limpo);
      if (!limpo || !fala) continue;
      const titulo = titulos.some((t) => parte.ini >= t.ini - 1 && parte.fim <= t.fim + 1);
      // Parágrafo novo se uma linha que abre parágrafo começa entre o fim da
      // frase anterior e o começo desta.
      const abre = [...inicios].some((o) => o >= depoisDe && o <= parte.ini + (bruto.length - bruto.trimStart().length));
      if (!blocos.length || abre || titulo || blocos[blocos.length - 1].tipo === 'titulo') {
        blocos.push(titulo ? { tipo: 'titulo', nivel: 2 } : { tipo: 'p' });
      }
      const bloco = blocos.length - 1;
      const pg = paginaDe(parte.ini);
      frases.push({
        texto: `${limpo} `,
        fala: titulo && !/[.!?…]$/.test(fala) ? `${fala}.` : fala,
        pagina: pg.p.num,
        ini: parte.ini - pg.base,
        fim: Math.min(parte.fim - pg.base, pg.p.texto.length),
        bloco,
        grupo: bloco,
        titulo,
      });
      depoisDe = parte.fim;
    }
    for (const [k, b] of blocos.entries()) b.texto = frases.filter((f) => f.bloco === k).map((f) => f.texto).join('');
    const chars = numerar(frases);
    c.chars = chars;
    return { titulo: c.nome || c.titulo, blocos, frases, trechos: emTrechos(frases), chars, paginas: [c.ini, c.fim] };
  }

  const doc = {
    info,
    tipo: 'pdf',
    titulo: info.titulo,
    paginas: pdf.numPages,
    capitulos,
    pdf,
    pagina,
    aoMedir: null,
    async carregar(i) {
      if (!preparados.has(i)) preparados.set(i, prepararCapitulo(i));
      return preparados.get(i);
    },
    fechar() {
      medindo = false;
      tarefa.destroy();
    },
  };

  // Mede o texto de todas as páginas por trás, uma de cada vez, para a
  // duração dos capítulos sair do chute. Não guarda o conteúdo das páginas.
  let medindo = true;
  (async () => {
    for (const c of capitulos) {
      if (!medindo) return;
      if (preparados.has(capitulos.indexOf(c))) continue;
      let soma = 0;
      for (let num = c.ini; num <= c.fim && medindo; num++) {
        if (c.mudas?.includes(num)) continue;
        try {
          const page = await pdf.getPage(num);
          const conteudo = await page.getTextContent();
          for (const it of conteudo.items) if (it.str) soma += it.str.length;
          page.cleanup();
        } catch { /* página com defeito: fica fora da conta */ }
        await new Promise((r) => setTimeout(r, 0));
      }
      if (!medindo) return;
      c.chars = Math.round(soma * 0.97);
      doc.aoMedir?.();
    }
  })();

  return doc;
}
