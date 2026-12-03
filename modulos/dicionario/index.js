'use strict';

// Significado de uma palavra do livro: GET /api/significado?palavra=&lingua=en|pt
//   inglês     WordNet, sem internet (dicionario/ingles.js)
//   português  Wikcionário pela internet (dicionario/portugues.js); a resposta
//              fica guardada em dados/dicionario-pt.json e a palavra já vista
//              abre sem internet

const { lerJson, gravarJson } = require('../../nucleo/dados');
const { json } = require('../../nucleo/http');
const { significadoIngles } = require('./ingles');
const { significadoPortugues } = require('./portugues');

const CACHE = 'dicionario-pt.json';
let guardado = null;
let fila = Promise.resolve();

async function doCache(chave) {
  guardado ??= await lerJson(CACHE, {});
  return guardado[chave];
}

function guardar(chave, valor) {
  guardado[chave] = valor;
  fila = fila.then(() => gravarJson(CACHE, guardado)).catch(() => {});
}

async function significado(palavra, lingua) {
  if (lingua === 'en') return significadoIngles(palavra);
  const chave = palavra.toLowerCase();
  const ja = await doCache(chave);
  if (ja !== undefined) return ja;
  const achado = await significadoPortugues(palavra);
  guardar(chave, achado); // "não achou" também fica guardado: não pergunta de novo
  return achado;
}

async function rotas(req, res, url) {
  if (url.pathname !== '/api/significado' || req.method !== 'GET') return false;
  const palavra = String(url.searchParams.get('palavra') || '').trim().slice(0, 60);
  const lingua = url.searchParams.get('lingua') === 'en' ? 'en' : 'pt';
  if (!palavra) {
    json(res, 400, { erro: 'palavra vazia' });
    return true;
  }
  try {
    const r = await significado(palavra, lingua);
    if (r) json(res, 200, r);
    else json(res, 404, { erro: `“${palavra}” não está no dicionário` });
  } catch (err) {
    json(res, 502, { erro: `sem resposta do dicionário (${err.message})` });
  }
  return true;
}

module.exports = { rotas };
