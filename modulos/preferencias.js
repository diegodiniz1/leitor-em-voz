'use strict';

// Preferências de leitura: tema, letra, voz, velocidade. Ficam no disco, não no
// navegador, para valer em qualquer janela que abra o leitor.

const { lerJson, gravarJson } = require('../nucleo/dados');
const { json, corpoJson } = require('../nucleo/http');

const PADRAO = {
  tema: 'escuro',
  modo: 'texto',
  pdfPagina: false, // PDF: true mostra a página original; false, o texto no fundo do app

  fonte: 'serifa',
  tamanho: 20,
  largura: 68,
  entrelinha: 1.7,
  // Kokoro Santa: a preferida na comparação (vozes/comparacao-pt-br). Sem o
  // Kokoro baixado, a tela troca pela melhor voz instalada da língua.
  voz: 'kokoro:pm_santa',
  // Voz dos livros em inglês (a língua sai do texto): Michael, a preferida em
  // vozes/comparacao-en.
  vozIngles: 'kokoro:am_michael',
  // Onde o Kokoro gera: 'auto' (placa de vídeo, a não ser que outro programa a
  // esteja usando), 'placa' ou 'processador' (public/js/player/geracao.js).
  geracao: 'auto',
  velocidade: 1,
  volume: 1,
  seguir: true,
  sumario: true,
  zoomPdf: 1.4,
};

// Voz de inglês (Kokoro "a"/"b", Edge "en-") gravada como a voz geral vira a
// voz dos livros em inglês; os outros livros voltam à voz padrão.
const INGLES = /^(kokoro:[ab]|edge:en-)/;

async function ler() {
  const p = { ...PADRAO, ...(await lerJson('preferencias.json', {})) };
  // O Kokoro saiu do Python ("local:kokoro:pm_santa") para o Node ("kokoro:pm_santa").
  for (const k of ['voz', 'vozIngles']) p[k] = String(p[k]).replace(/^local:kokoro:/, 'kokoro:');
  if (INGLES.test(p.voz)) {
    p.vozIngles = p.voz;
    p.voz = PADRAO.voz;
  }
  return p;
}

async function rotas(req, res, url) {
  if (url.pathname !== '/api/preferencias') return false;
  if (req.method === 'GET') {
    json(res, 200, await ler());
    return true;
  }
  if (req.method === 'PUT') {
    try {
      const novo = await corpoJson(req);
      const atual = await ler();
      // Só chaves conhecidas entram.
      for (const k of Object.keys(PADRAO)) if (k in novo) atual[k] = novo[k];
      await gravarJson('preferencias.json', atual);
      json(res, 200, atual);
    } catch (err) {
      json(res, 400, { erro: err.message });
    }
    return true;
  }
  return false;
}

module.exports = { rotas };
