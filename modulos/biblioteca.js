'use strict';

// Biblioteca: os documentos importados e onde parei em cada um.
//   dados/biblioteca.json   a lista, com o progresso de cada documento
//   dados/docs/<id>.pdf     PDF guardado como veio
//   dados/docs/<id>.json    livro extraído (página da web, TXT, texto colado)
//   dados/docs/<id>.capa.*  capa que veio do site
//   dados/versoes/          versões anteriores de livro baixado de novo
//   dados/removidos/        o que saiu da biblioteca (o Desfazer do aviso traz de volta)
// Marcadores e destaques ficam em modulos/anotacoes.js.

const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { caminho, lerJson, gravarJson } = require('../nucleo/dados');
const { json, corpoBruto, corpoJson, arquivo } = require('../nucleo/http');
const { extrairHtml } = require('./importar/extrair-html');
const { extrairTxt, decodificar } = require('./importar/extrair-txt');
const { extrairMd, pareceMarkdown } = require('./importar/extrair-md');
const { baixarLink } = require('./importar/baixar-link');
const { livroEmPaginas } = require('./importar/paginas');
const { aplicarCampos } = require('./organizar');
const { prepararRecursos } = require('./importar/recursos');
const { remapear } = require('./importar/posicao');
const anotacoes = require('./anotacoes');
const estanteInicial = require('./estante-inicial');

// Texto puro ou Markdown: .md sempre como Markdown; TXT e texto colado só se
// tiverem cara de Markdown (#, **, [link](url), listas).
function extrairTexto(buffer, nome, forcarMd = false) {
  const texto = decodificar(buffer);
  if (forcarMd || pareceMarkdown(texto)) return extrairMd(texto, nome);
  return extrairTxt(buffer, nome);
}

const PASTA_DOCS = caminho('docs');
const LIMITE_ARQUIVO = 200 * 1024 * 1024;

// Escritas em fila: progresso salvo enquanto se importa outro livro não se perde.
let fila = Promise.resolve();
function mexer(fn) {
  const vez = fila.then(async () => {
    const lista = await lerJson('biblioteca.json', { docs: [] });
    const resultado = await fn(lista);
    await gravarJson('biblioteca.json', lista);
    return resultado;
  });
  fila = vez.catch(() => {});
  return vez;
}

const novoId = () => crypto.randomBytes(5).toString('hex');

function contar(livro) {
  let blocos = 0;
  let chars = 0;
  for (const c of livro.capitulos) {
    blocos += c.blocos.length;
    for (const b of c.blocos) chars += (b.texto || '').length;
  }
  const figuras = livro.capitulos.reduce((s, c) => s + c.blocos.filter((b) => b.tipo === 'figura').length, 0);
  return { capitulos: livro.capitulos.length, blocos, chars, figuras };
}

async function guardarLivro(livro, origem) {
  const id = novoId();
  await fsp.mkdir(PASTA_DOCS, { recursive: true });
  const capa = await prepararRecursos(livro, id, PASTA_DOCS);
  await gravarJson(path.join('docs', `${id}.json`), livro);
  const doc = { id, tipo: 'livro', titulo: livro.titulo, autor: livro.autor || undefined, origem, capa: capa || undefined, ...contar(livro), criado: Date.now(), progresso: null };
  await mexer((lista) => { lista.docs.unshift(doc); });
  return doc;
}

async function guardarPdf(buffer, titulo, origem) {
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('o arquivo não é um PDF');
  const id = novoId();
  await fsp.mkdir(PASTA_DOCS, { recursive: true });
  await fsp.writeFile(path.join(PASTA_DOCS, `${id}.pdf`), buffer);
  const doc = { id, tipo: 'pdf', titulo, origem, bytes: buffer.length, criado: Date.now(), progresso: null };
  await mexer((lista) => { lista.docs.unshift(doc); });
  return doc;
}

async function importarArquivo(nome, buffer) {
  const ext = path.extname(nome).toLowerCase();
  // basename com a extensão como veio: ".PDF" também sai do título.
  const titulo = path.basename(nome, path.extname(nome)) || 'Sem título';
  if (ext === '.pdf') return guardarPdf(buffer, titulo, { arquivo: nome });
  if (ext === '.html' || ext === '.htm') {
    const livro = extrairHtml(buffer.toString('utf8'));
    return guardarLivro(livro, { arquivo: nome });
  }
  if (['.md', '.markdown'].includes(ext)) return guardarLivro(extrairTexto(buffer, nome, true), { arquivo: nome });
  if (['.txt', '.text', ''].includes(ext)) return guardarLivro(extrairTexto(buffer, nome), { arquivo: nome });
  throw new Error(`formato ${ext} ainda não é aceito (use PDF, TXT, MD ou HTML)`);
}

// Página da web: o livro inteiro nela, ou o índice de um livro em várias
// páginas (importar/paginas.js).
async function livroDaPagina(baixado) {
  const livro = extrairHtml(baixado.html, baixado.urlFinal);
  return (await livroEmPaginas(baixado.html, baixado.urlFinal, livro, (l) => contar(l).chars)) || livro;
}

// `autor`: o da estante inicial, para o livro cuja página não diz o autor.
async function importarLink(endereco, { autor } = {}) {
  const doc = await baixarDoLink(endereco);
  if (autor && !doc.autor) {
    await mexer((lista) => {
      const d = lista.docs.find((x) => x.id === doc.id);
      if (d) d.autor = autor;
    });
    doc.autor = autor;
  }
  return doc;
}

async function baixarDoLink(endereco) {
  const baixado = await baixarLink(endereco);
  if (baixado.tipo === 'pdf') {
    const nome = decodeURIComponent(new URL(baixado.urlFinal).pathname.split('/').pop() || 'documento').replace(/\.pdf$/i, '');
    return guardarPdf(baixado.buffer, nome, { link: baixado.urlFinal });
  }
  const nomeLink = decodeURIComponent(new URL(baixado.urlFinal).pathname.split('/').pop() || new URL(baixado.urlFinal).hostname);
  const livro = baixado.tipo === 'txt' ? extrairTexto(baixado.buffer, nomeLink, /\.(md|markdown)$/i.test(nomeLink)) : await livroDaPagina(baixado);
  const { chars } = contar(livro);
  if (chars < 200) throw new Error('a página quase não tem texto; ela pode montar o conteúdo só no navegador');
  return guardarLivro(livro, { link: baixado.urlFinal });
}

async function importarTexto(titulo, texto) {
  const livro = extrairTexto(Buffer.from(String(texto || ''), 'utf8'), String(titulo || 'Texto colado'));
  // Título digitado vale mais que o primeiro "#" do texto.
  if (String(titulo || '').trim()) livro.titulo = String(titulo).trim();
  else if (!livro.titulo || livro.titulo === 'Texto colado') livro.titulo = 'Texto colado';
  if (!contar(livro).chars) throw new Error('texto vazio');
  return guardarLivro(livro, { colado: true });
}

async function remover(id) {
  return mexer(async (lista) => {
    const i = lista.docs.findIndex((d) => d.id === id);
    if (i < 0) throw new Error('documento não encontrado');
    const [doc] = lista.docs.splice(i, 1);
    const destino = caminho('removidos');
    await fsp.mkdir(destino, { recursive: true });
    for (const nome of [`${id}.pdf`, `${id}.json`, doc.capa].filter(Boolean)) {
      await fsp.rename(path.join(PASTA_DOCS, nome), path.join(destino, nome)).catch(() => {});
    }
    await gravarJson(path.join('removidos', `${id}.meta.json`), doc);
    await anotacoes.aoRemover(id);
  });
}

// Desfazer o remover: arquivos, lugar na lista e marcações voltam de dados/removidos/.
async function restaurar(id) {
  const doc = await lerJson(path.join('removidos', `${id}.meta.json`), null);
  if (!doc) throw new Error('esse livro não está entre os removidos');
  await mexer(async (lista) => {
    if (lista.docs.some((d) => d.id === id)) throw new Error('esse livro já está na biblioteca');
    const origem = caminho('removidos');
    for (const nome of [`${id}.pdf`, `${id}.json`, doc.capa].filter(Boolean)) {
      await fsp.rename(path.join(origem, nome), path.join(PASTA_DOCS, nome)).catch(() => {});
    }
    lista.docs.unshift(doc);
    await anotacoes.aoRestaurar(id);
    await fsp.rm(path.join(origem, `${id}.meta.json`), { force: true });
  });
  return doc;
}

// Baixa de novo um livro que veio de link: texto, figuras e capa atualizados.
// A versão anterior vai para dados/versoes/ e o ponto de leitura é achado de
// novo pelo texto da frase (o site pode ter ganhado capítulo ou mudado trecho).
async function reimportar(id) {
  const lista = await lerJson('biblioteca.json', { docs: [] });
  const doc = lista.docs.find((d) => d.id === id);
  if (!doc) throw new Error('documento não encontrado');
  if (!doc.origem?.link || doc.tipo !== 'livro') throw new Error('só livro importado de link pode ser baixado de novo');
  const baixado = await baixarLink(doc.origem.link);
  if (baixado.tipo !== 'html') throw new Error('o link não devolveu mais uma página');
  const novo = await livroDaPagina(baixado);
  if (contar(novo).chars < 200) throw new Error('a página quase não tem texto agora');
  const velho = await lerJson(path.join('docs', `${id}.json`), null);
  const capa = await prepararRecursos(novo, id, PASTA_DOCS);

  let pos = doc.progresso?.pos;
  let remapeado = null;
  if (velho && pos && typeof pos.cap === 'number') {
    remapeado = await remapear(velho, novo, pos);
    pos = { ...pos, cap: remapeado.cap, frase: remapeado.frase };
  }

  // dados/versoes/<id>.<versão>.json: o livro como cada página aberta o conhece.
  const versoes = caminho('versoes');
  await fsp.mkdir(versoes, { recursive: true });
  await fsp.copyFile(path.join(PASTA_DOCS, `${id}.json`), path.join(versoes, `${id}.${doc.versao || 'v0'}.json`)).catch(() => {});
  await gravarJson(path.join('docs', `${id}.json`), novo);
  const versao = Date.now();
  if (velho) await anotacoes.aposReimportar(id, velho, novo, versao, ondeEm);

  let atualizado;
  await mexer((l) => {
    const d = l.docs.find((x) => x.id === id);
    if (!d) return;
    if (capa && d.capa && d.capa !== capa) fsp.unlink(path.join(PASTA_DOCS, d.capa)).catch(() => {});
    if (capa) d.capa = capa;
    if (!d.autor && novo.autor) d.autor = novo.autor; // autor corrigido à mão fica
    Object.assign(d, contar(novo), { versao });
    if (d.progresso && pos) {
      d.progresso.pos = pos;
      d.progresso.onde = ondeEm(novo, pos) || d.progresso.onde;
    }
    atualizado = { ...d };
  });
  return { doc: atualizado, ponto: remapeado };
}

// Mesmo texto que a tela grava (public/js/documento/rotulo.js): "Capítulo 2 ·
// Como funciona · Seção 2.1 …" ou, em livro sem grupos, "3 de 8 · …".
function ondeEm(livro, pos) {
  const cap = livro.capitulos[pos.cap];
  if (!cap) return '';
  const nome = cap.nome || cap.titulo;
  const agrupado = livro.capitulos.some((c) => c.parte);
  const contexto = cap.parte || (agrupado ? '' : `${pos.cap + 1} de ${livro.capitulos.length}`);
  return (contexto ? `${contexto} · ${nome}` : nome).slice(0, 160);
}

// Página aberta antes de o livro ser baixado de novo manda o ponto na
// numeração da versão que ela conhece: a frase é achada na versão de agora.
// Devolve null se a versão da página não é conhecida (aí o ponto não se grava).
async function pontoNaVersaoAtual(id, doc, progresso) {
  const daTela = progresso.versao || 'v0';
  if (!doc.versao || String(daTela) === String(doc.versao) || !progresso.pos) return progresso;
  const velho = await lerJson(path.join('versoes', `${id}.${daTela}.json`), null);
  const atual = await lerJson(path.join('docs', `${id}.json`), null);
  if (!velho || !atual) return null;
  const { cap, frase } = await remapear(velho, atual, progresso.pos);
  const pos = { ...progresso.pos, cap, frase };
  return { ...progresso, pos, onde: ondeEm(atual, pos) || progresso.onde };
}

async function salvarProgresso(id, recebido) {
  const lista = await lerJson('biblioteca.json', { docs: [] });
  const atual = lista.docs.find((d) => d.id === id);
  if (!atual) throw new Error('documento não encontrado');
  const progresso = atual.tipo === 'livro' ? await pontoNaVersaoAtual(id, atual, recebido) : recebido;
  if (!progresso) return;
  return mexer((lista) => {
    const doc = lista.docs.find((d) => d.id === id);
    if (!doc) throw new Error('documento não encontrado');
    doc.progresso = {
      pos: progresso.pos ?? null,
      pct: Math.max(0, Math.min(100, Number(progresso.pct) || 0)),
      onde: String(progresso.onde || '').slice(0, 160),
      quando: Date.now(),
    };
    if (progresso.paginas) doc.paginas = Number(progresso.paginas) || doc.paginas;
  });
}

async function rotas(req, res, url) {
  const p = url.pathname;
  try {
    if (p === '/api/docs' && req.method === 'GET') {
      const lista = await lerJson('biblioteca.json', { docs: [] });
      // Primeira vez: os livros da estante inicial ainda baixando.
      json(res, 200, { ...lista, estanteInicial: estanteInicial.andamento() });
      return true;
    }
    if (p === '/api/docs/arquivo' && req.method === 'POST') {
      const nome = url.searchParams.get('nome') || 'documento';
      json(res, 200, await importarArquivo(nome, await corpoBruto(req, LIMITE_ARQUIVO)));
      return true;
    }
    if (p === '/api/docs/link' && req.method === 'POST') {
      const { url: endereco } = await corpoJson(req);
      json(res, 200, await importarLink(String(endereco || '').trim()));
      return true;
    }
    if (p === '/api/docs/texto' && req.method === 'POST') {
      const { titulo, texto } = await corpoJson(req, 20 * 1024 * 1024);
      json(res, 200, await importarTexto(titulo, texto));
      return true;
    }
    const m = /^\/api\/docs\/([a-f0-9]{10})(\/pdf|\/livro|\/progresso|\/capa|\/reimportar|\/restaurar)?$/.exec(p);
    if (!m) return false;
    const [, id, parte] = m;
    if (!parte && req.method === 'GET') {
      const lista = await lerJson('biblioteca.json', { docs: [] });
      const doc = lista.docs.find((d) => d.id === id);
      json(res, doc ? 200 : 404, doc || { erro: 'documento não encontrado' });
      return true;
    }
    if (!parte && req.method === 'DELETE') {
      await remover(id);
      json(res, 200, { ok: true });
      return true;
    }
    if (!parte && req.method === 'PATCH') {
      const novo = (await corpoJson(req)) || {};
      let doc;
      await mexer((lista) => {
        doc = lista.docs.find((d) => d.id === id);
        if (doc) aplicarCampos(doc, novo);
      });
      json(res, doc ? 200 : 404, doc || { erro: 'documento não encontrado' });
      return true;
    }
    if (parte === '/pdf') {
      await arquivo(req, res, PASTA_DOCS, `${id}.pdf`);
      return true;
    }
    if (parte === '/livro') {
      await arquivo(req, res, PASTA_DOCS, `${id}.json`);
      return true;
    }
    // Capa de PDF: a tela desenha a página da capa e manda a imagem (JPEG ou PNG).
    if (parte === '/capa' && req.method === 'POST') {
      const imagem = await corpoBruto(req, 3 * 1024 * 1024);
      const ext = imagem.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg' : imagem.subarray(1, 4).toString('latin1') === 'PNG' ? 'png' : '';
      if (!ext) throw new Error('a capa precisa ser JPEG ou PNG');
      const nome = `${id}.capa.${ext}`;
      await fsp.writeFile(path.join(PASTA_DOCS, nome), imagem);
      await mexer((lista) => {
        const doc = lista.docs.find((d) => d.id === id);
        if (doc) doc.capa = nome;
      });
      json(res, 200, { capa: nome });
      return true;
    }
    if (parte === '/capa' && req.method === 'GET') {
      const lista = await lerJson('biblioteca.json', { docs: [] });
      const doc = lista.docs.find((d) => d.id === id);
      if (!doc?.capa) {
        json(res, 404, { erro: 'sem capa' });
        return true;
      }
      await arquivo(req, res, PASTA_DOCS, doc.capa);
      return true;
    }
    if (parte === '/restaurar' && req.method === 'POST') {
      json(res, 200, await restaurar(id));
      return true;
    }
    if (parte === '/reimportar' && req.method === 'POST') {
      json(res, 200, await reimportar(id));
      return true;
    }
    // PUT da tela e POST do sendBeacon (ao fechar a aba) fazem a mesma coisa.
    if (parte === '/progresso' && (req.method === 'PUT' || req.method === 'POST')) {
      await salvarProgresso(id, await corpoJson(req));
      json(res, 200, { ok: true });
      return true;
    }
  } catch (err) {
    json(res, 400, { erro: err.message });
    return true;
  }
  return false;
}

// Primeira vez que o leitor abre: baixa os livros da estante inicial.
function comecarEstanteInicial() {
  return estanteInicial.comecar(importarLink);
}

module.exports = { rotas, comecarEstanteInicial };
