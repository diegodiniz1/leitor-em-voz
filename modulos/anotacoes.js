'use strict';

// Marcadores e destaques de cada documento.
//   dados/anotacoes/<id>.json   { itens: [...] }
// Item: { id, tipo: 'marcador' | 'destaque', cap, ini, fim, texto, nota, cor,
//         onde, versao, quando }. `ini` e `fim` são frases do capítulo (fim fica
// de fora): o marcador é uma frase só, o destaque um trecho.
// Livro baixado de novo: cada item é achado pelo texto da frase na versão nova,
// como o ponto onde parei (importar/posicao.js).

const fsp = require('node:fs/promises');
const path = require('node:path');
const { caminho, lerJson, gravarJson } = require('../nucleo/dados');
const { json, corpoJson } = require('../nucleo/http');
const { remapear } = require('./importar/posicao');

const CORES = ['amarelo', 'verde', 'azul', 'rosa'];
const nomeArq = (id) => path.join('anotacoes', `${id}.json`);

// Escritas em fila: duas anotações feitas em seguida não se sobrepõem.
let fila = Promise.resolve();
function mexer(id, fn) {
  const vez = fila.then(async () => {
    const dados = await lerJson(nomeArq(id), { itens: [] });
    const resultado = await fn(dados);
    await gravarJson(nomeArq(id), dados);
    return resultado;
  });
  fila = vez.catch(() => {});
  return vez;
}

const inteiro = (v) => Math.max(0, Math.floor(Number(v) || 0));

function limpar(r) {
  if (!/^[a-z0-9]{6,20}$/.test(String(r.id || ''))) throw new Error('anotação sem id');
  const tipo = r.tipo === 'marcador' ? 'marcador' : 'destaque';
  const ini = inteiro(r.ini);
  return {
    id: r.id,
    tipo,
    cap: inteiro(r.cap),
    ini,
    fim: Math.max(ini + 1, inteiro(r.fim)),
    texto: String(r.texto || '').slice(0, 4000),
    nota: String(r.nota || '').slice(0, 10000),
    cor: tipo === 'destaque' ? (CORES.includes(r.cor) ? r.cor : 'amarelo') : undefined,
    onde: String(r.onde || '').slice(0, 160),
    versao: r.versao || undefined,
    quando: Number(r.quando) || Date.now(),
  };
}

const naOrdem = (a, b) => a.cap - b.cap || a.ini - b.ini || a.quando - b.quando;

async function docDaLista(id) {
  const lista = await lerJson('biblioteca.json', { docs: [] });
  return lista.docs.find((d) => d.id === id);
}

// Leva o trecho de um livro para outro (versão anterior → atual), pela frase.
async function moverItem(item, velho, novo) {
  const { cap, frase } = await remapear(velho, novo, { cap: item.cap, frase: item.ini });
  return { ...item, cap, ini: frase, fim: frase + (item.fim - item.ini) };
}

// Página aberta antes de o livro ser baixado de novo marca na numeração antiga.
async function naVersaoAtual(id, item) {
  const doc = await docDaLista(id);
  if (!doc) throw new Error('documento não encontrado');
  const daTela = item.versao || 'v0';
  if (doc.tipo !== 'livro' || !doc.versao || String(daTela) === String(doc.versao)) return item;
  const velho = await lerJson(path.join('versoes', `${id}.${daTela}.json`), null);
  const atual = await lerJson(path.join('docs', `${id}.json`), null);
  if (!velho || !atual) return item;
  return { ...(await moverItem(item, velho, atual)), versao: doc.versao };
}

// Chamado por biblioteca.js depois de baixar o livro de novo.
async function aposReimportar(id, velho, novo, versao, ondeEm) {
  await mexer(id, async (dados) => {
    const movidos = [];
    for (const item of dados.itens) {
      const m = await moverItem(item, velho, novo);
      movidos.push({ ...m, versao, onde: ondeEm(novo, { cap: m.cap }) || item.onde });
    }
    dados.itens = movidos;
  });
}

// Documento que saiu da biblioteca: as anotações vão junto para removidos/.
async function aoRemover(id) {
  await fsp.mkdir(caminho('removidos'), { recursive: true });
  await fsp.rename(caminho(nomeArq(id)), caminho('removidos', `${id}.anotacoes.json`)).catch(() => {});
}

// Livro trazido de volta: as marcações voltam junto.
async function aoRestaurar(id) {
  await fsp.mkdir(path.dirname(caminho(nomeArq(id))), { recursive: true });
  await fsp.rename(caminho('removidos', `${id}.anotacoes.json`), caminho(nomeArq(id))).catch(() => {});
}

// ---------- Markdown ----------
function citar(texto) {
  return String(texto).split('\n').map((l) => `> ${l}`).join('\n');
}

function mdDoDoc(doc, itens, nivel = 1) {
  const h = '#'.repeat(nivel);
  const linhas = [`${h} ${doc.titulo}${doc.autor ? ` — ${doc.autor}` : ''}`, ''];
  let onde = null;
  for (const it of [...itens].sort(naOrdem)) {
    if (it.onde && it.onde !== onde) {
      onde = it.onde;
      linhas.push(`${h}# ${onde}`, '');
    }
    linhas.push(it.tipo === 'marcador' ? `**Marcador:** ${it.texto}` : citar(it.texto));
    if (it.nota) linhas.push('', it.nota);
    linhas.push('');
  }
  return linhas.join('\n');
}

async function todas() {
  const lista = await lerJson('biblioteca.json', { docs: [] });
  const grupos = [];
  for (const doc of lista.docs) {
    const { itens } = await lerJson(nomeArq(doc.id), { itens: [] });
    if (itens.length) grupos.push({ doc: { id: doc.id, titulo: doc.titulo, autor: doc.autor, tipo: doc.tipo, capa: doc.capa }, itens: itens.sort(naOrdem) });
  }
  return grupos;
}

function enviarMd(res, nome, texto) {
  res.writeHead(200, {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nome)}.md`,
    'Cache-Control': 'no-store',
  });
  res.end(texto);
}

const nomeDeArquivo = (t) => String(t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'anotacoes';

async function rotas(req, res, url) {
  const p = url.pathname;
  try {
    if (p === '/api/anotacoes' && req.method === 'GET') {
      json(res, 200, { grupos: await todas() });
      return true;
    }
    if (p === '/api/anotacoes.md' && req.method === 'GET') {
      const grupos = await todas();
      const texto = ['# Marcações', '', ...grupos.map((g) => mdDoDoc(g.doc, g.itens, 2))].join('\n');
      enviarMd(res, 'Marcações', texto);
      return true;
    }
    const m = /^\/api\/docs\/([a-f0-9]{10})\/anotacoes(\.md|\/([a-z0-9]{6,20}))?$/.exec(p);
    if (!m) return false;
    const [, id, resto, aid] = m;
    if (resto === '.md' && req.method === 'GET') {
      const doc = await docDaLista(id);
      if (!doc) throw new Error('documento não encontrado');
      const { itens } = await lerJson(nomeArq(id), { itens: [] });
      enviarMd(res, `${nomeDeArquivo(doc.titulo)} - marcações`, mdDoDoc(doc, itens));
      return true;
    }
    if (!resto && req.method === 'GET') {
      const { itens } = await lerJson(nomeArq(id), { itens: [] });
      json(res, 200, { itens: itens.sort(naOrdem) });
      return true;
    }
    if (!resto && req.method === 'POST') {
      const item = await naVersaoAtual(id, limpar(await corpoJson(req)));
      await mexer(id, (dados) => {
        dados.itens = dados.itens.filter((x) => x.id !== item.id);
        dados.itens.push(item);
      });
      json(res, 200, item);
      return true;
    }
    if (aid && req.method === 'PATCH') {
      const campos = await corpoJson(req);
      const item = await mexer(id, (dados) => {
        const it = dados.itens.find((x) => x.id === aid);
        if (!it) return null;
        if ('nota' in campos) it.nota = String(campos.nota || '').slice(0, 10000);
        if ('cor' in campos && it.tipo === 'destaque' && CORES.includes(campos.cor)) it.cor = campos.cor;
        return it;
      });
      json(res, item ? 200 : 404, item || { erro: 'anotação não encontrada' });
      return true;
    }
    if (aid && req.method === 'DELETE') {
      await mexer(id, (dados) => { dados.itens = dados.itens.filter((x) => x.id !== aid); });
      json(res, 200, { ok: true });
      return true;
    }
  } catch (err) {
    json(res, 400, { erro: err.message });
    return true;
  }
  return false;
}

module.exports = { rotas, aposReimportar, aoRemover, aoRestaurar };
