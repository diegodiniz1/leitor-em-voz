'use strict';

// Os motores de voz. Cada um diz se está disponível nesta máquina, lista as
// vozes, gera o áudio de um trecho e que extensão o áudio tem. Nenhum precisa
// de Python:
//   kokoro:  Kokoro sem internet (kokoro-js), baixado pelo botão do leitor
//   edge:    vozes neurais do Edge (internet), pelo pacote msedge-tts
//   sapi:    vozes instaladas no Windows (sem internet), pelo SAPI 5
//   mac:     vozes instaladas no Mac (sem internet), pelo comando `say`
//   local:   Piper em Python (LEITOR_VOZES_LOCAIS), só onde essa pasta existe

const fs = require('node:fs');
const path = require('node:path');
const { criarProcesso } = require('./processo');
const { criarFila } = require('./fila');
const kokoroInstalar = require('./kokoro-instalar');
const mac = require('./mac');

const FERRAMENTAS = path.join(__dirname, '..', '..', 'ferramentas');
const WINDOWS = process.platform === 'win32';
const MAC = process.platform === 'darwin';

// Motor que é um processo aberto, respondendo por linha JSON (processo.js).
function porProcesso(processo, { fila = false } = {}) {
  const f = fila ? criarFila(processo) : null;
  return {
    processo,
    listar: (prazo) => processo.pedir({ cmd: 'vozes' }, prazo).then((r) => r.vozes || []),
    // Motor de um pedido por vez: a frase que vai tocar agora passa na frente.
    falar: (dados, { chave, agora } = {}) => (f ? f.pedir(chave, dados, { agora }) : processo.pedir(dados)),
    subir: f ? (chave) => f.pedir(chave, null, { agora: true }) : null,
  };
}

const edge = {
  id: 'edge',
  ext: 'mp3',
  disponivel: () => true,
  ...porProcesso(criarProcesso({ nome: 'voz do Edge', comando: process.execPath, args: [path.join(FERRAMENTAS, 'voz-edge.mjs')] })),
};

const sapi = {
  id: 'sapi',
  ext: 'wav',
  disponivel: () => WINDOWS,
  ...porProcesso(criarProcesso({
    nome: 'voz do Windows',
    comando: 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(FERRAMENTAS, 'voz-sapi.ps1')],
  })),
};

const vozMac = {
  id: 'mac',
  ext: 'wav',
  disponivel: () => MAC,
  processo: { fechar() {} },
  listar: () => mac.listar(),
  falar: (dados) => mac.falar(dados),
};

const kokoro = {
  id: 'kokoro',
  ext: 'wav',
  disponivel: kokoroInstalar.instalado,
  ...porProcesso(criarProcesso({
    nome: 'voz Kokoro',
    comando: process.execPath,
    args: [path.join(FERRAMENTAS, 'voz-kokoro.mjs')],
    ambiente: { LEITOR_KOKORO: kokoroInstalar.PASTA },
    prazoMs: 120000,
  }), { fila: true }),
};

// Piper em Python: os modelos e o Python ficam em outra pasta
// (LEITOR_VOZES_LOCAIS; nesta máquina, projetos/vozes/pt-br-prontas).
const PASTA_LOCAIS = process.env.LEITOR_VOZES_LOCAIS || path.join(__dirname, '..', '..', '..', 'vozes', 'pt-br-prontas');
const PYTHON_LOCAIS = path.join(PASTA_LOCAIS, '.venv', WINDOWS ? 'Scripts' : 'bin', WINDOWS ? 'python.exe' : 'python');
const local = {
  id: 'local',
  ext: 'wav',
  disponivel: () => fs.existsSync(PYTHON_LOCAIS),
  ...porProcesso(criarProcesso({
    nome: 'voz Piper',
    comando: PYTHON_LOCAIS,
    args: ['-u', path.join(FERRAMENTAS, 'voz-local.py')],
    ambiente: { LEITOR_VOZES_LOCAIS: PASTA_LOCAIS },
    prazoMs: 120000,
  }), { fila: true }),
};

const MOTORES = { kokoro, edge, sapi, mac: vozMac, local };

module.exports = { MOTORES };
