// Faixas de um PDF, pelo sumário do próprio arquivo, com as mesmas regras do
// livro da web (modulos/importar/capitulos.js e partes.js):
// - Item do sumário com filhos é um grupo ("Parte I"), e os filhos são as
//   faixas ("Capítulo 1"). A página de abertura do grupo entra na primeira.
// - Epílogo, glossário, apêndice… dentro de um grupo no sumário são do livro,
//   não do grupo: ficam sem grupo.
// - Faixa com pouco texto entra na faixa seguinte; a última entra na anterior.
// - Páginas que são do objeto livro e não da leitura (capa, rosto, créditos,
//   ficha técnica, sumário, colofão, e o que vem antes do primeiro item) entram
//   na faixa seguinte como páginas mudas: aparecem na tela, a voz pula.
// Sem sumário: de 10 em 10 páginas (uma por página, em PDF curto).

const POR_FAIXA = 10;
// Menos que isso de texto, ~30 s de fala a 1×: igual ao livro da web.
const MINIMO_TEXTO = 450;
// Só se mede o texto de faixa curta; mais páginas que isso já é faixa de verdade.
const PAGINAS_CURTA = 3;

async function paginaDoDestino(pdf, destino) {
  try {
    const d = typeof destino === 'string' ? await pdf.getDestination(destino) : destino;
    if (!d) return null;
    const ref = d[0];
    const indice = typeof ref === 'number' ? ref : await pdf.getPageIndex(ref);
    return indice + 1;
  } catch {
    return null;
  }
}

const MUDA = /^(capa|contracapa|foto|rosto|folha de rosto|cr[ée]ditos|ficha t[ée]cnica|ficha catalogr[áa]fica|sum[áa]rio|[íi]ndice|contents|colof[ãa]o|colofon|in[íi]cio)$/i;
// Mesma lista de modulos/importar/partes.js.
const DO_LIVRO = /^(pr[óo]logo|ep[íi]logo|posf[áa]cio|ap[êe]ndices?|coda|conclus[ãa]o|fontes|refer[êe]ncias|notas|agradecimentos|gloss[áa]rio|bibliografia)\b/i;

// "1.", "1" e "XIV" viram "Capítulo 1", "Capítulo XIV"; "1 | Erich Fromm
// (1961)" fica como está.
function nomeDoFilho(titulo) {
  const n = /^(\d+|[IVXLCDM]+)\.?$/.exec(titulo);
  return n ? `Capítulo ${n[1]}` : titulo;
}

// "PARTE I A SOMBRA DE ELANTRIS" → "PARTE I · A SOMBRA DE ELANTRIS".
function rotuloDoGrupo(titulo) {
  const m = /^(parte|livro|volume|movimento|ato)\s+([ivxlcdm]+|\d+)\b[\s:.–—-]*/i.exec(titulo);
  return m && titulo.length > m[0].length ? `${m[0].trim().replace(/[:.–—-]$/, '')} · ${titulo.slice(m[0].length)}` : titulo;
}

async function faixasDoSumario(pdf) {
  const sumario = await pdf.getOutline().catch(() => null);
  if (!sumario?.length) return null;
  let itens = sumario;
  // Sumário com um item só ("Livro") e os capítulos dentro dele.
  if (itens.length < 2 && itens[0]?.items?.length >= 2) itens = itens[0].items;
  const faixas = [];
  for (const it of itens) {
    const titulo = String(it.title || '').trim();
    const ini = await paginaDoDestino(pdf, it.dest);
    const filhos = [];
    for (const f of it.items || []) {
      const p = await paginaDoDestino(pdf, f.dest);
      if (p) filhos.push({ titulo: String(f.title || '').trim() || `Página ${p}`, ini: p });
    }
    if (filhos.length) {
      filhos.sort((a, b) => a.ini - b.ini);
      if (ini && ini < filhos[0].ini) filhos[0].ini = ini; // abertura do grupo
      const parte = rotuloDoGrupo(titulo);
      for (const f of filhos) {
        const nome = nomeDoFilho(f.titulo);
        if (DO_LIVRO.test(f.titulo)) faixas.push({ titulo: f.titulo, ini: f.ini });
        else faixas.push({ titulo: `${parte} · ${nome}`, parte, nome, ini: f.ini });
      }
    } else if (ini) {
      faixas.push({ titulo: titulo || `Página ${ini}`, ini });
    }
  }
  faixas.sort((a, b) => a.ini - b.ini);
  const unicas = faixas.filter((c, i) => i === 0 || c.ini > faixas[i - 1].ini);
  if (unicas.length < 2) return null;
  if (unicas[0].ini > 1) unicas.unshift({ titulo: 'Início', ini: 1 });
  unicas.forEach((c, i) => { c.fim = (unicas[i + 1]?.ini ?? pdf.numPages + 1) - 1; });
  return unicas.filter((c) => c.fim >= c.ini);
}

async function textoDasPaginas(pdf, ini, fim) {
  let soma = 0;
  for (let num = ini; num <= fim; num++) {
    try {
      const page = await pdf.getPage(num);
      const conteudo = await page.getTextContent();
      for (const it of conteudo.items) if (it.str) soma += it.str.trim().length;
      page.cleanup();
    } catch { /* página com defeito: conta como vazia */ }
  }
  return soma;
}

// Cada faixa sai com `mudas`: páginas que aparecem mas a voz não lê.
async function juntarCurtas(pdf, faixas) {
  const juntas = [];
  let pendente = null; // primeira página das curtas à espera da próxima faixa
  let mudas = [];
  for (const f of faixas) {
    const muda = MUDA.test(f.titulo);
    const curta = muda || (f.fim - f.ini + 1 <= PAGINAS_CURTA && (await textoDasPaginas(pdf, f.ini, f.fim)) < MINIMO_TEXTO);
    if (curta) {
      pendente ??= f.ini;
      if (muda) for (let p = f.ini; p <= f.fim; p++) mudas.push(p);
      continue;
    }
    if (pendente !== null) f.ini = pendente;
    f.mudas = mudas;
    pendente = null;
    mudas = [];
    juntas.push(f);
  }
  if (pendente !== null) {
    if (!juntas.length) return faixas.map((f) => ({ ...f, mudas: [] }));
    const ultima = juntas[juntas.length - 1];
    ultima.fim = faixas[faixas.length - 1].fim;
    ultima.mudas.push(...mudas);
  }
  return juntas;
}

function faixasPorPaginas(total) {
  if (total <= 15) return Array.from({ length: total }, (_, i) => ({ titulo: `Página ${i + 1}`, ini: i + 1, fim: i + 1 }));
  const faixas = [];
  for (let ini = 1; ini <= total; ini += POR_FAIXA) {
    const fim = Math.min(total, ini + POR_FAIXA - 1);
    faixas.push({ titulo: `Páginas ${ini}–${fim}`, ini, fim });
  }
  return faixas;
}

export async function faixasDoPdf(pdf) {
  const doSumario = await faixasDoSumario(pdf);
  return doSumario ? juntarCurtas(pdf, doSumario) : faixasPorPaginas(pdf.numPages);
}
