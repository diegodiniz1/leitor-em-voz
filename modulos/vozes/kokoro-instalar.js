'use strict';

// Botão "Baixar vozes Kokoro": instala o kokoro-js e o espeak-ng numa pasta
// à parte (vozes-kokoro/, fora do git) e baixa o modelo do Hugging Face
// (~330 MB). O leitor funciona sem eles, com as vozes do sistema e do Edge.
//   GET  /api/vozes/kokoro  { instalado, fase, pct, erro }
//   POST /api/vozes/kokoro  começa (ou devolve o andamento, se já começou)

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const { RAIZ } = require('../../nucleo/dados');

const PASTA = process.env.LEITOR_KOKORO || path.join(RAIZ, 'vozes-kokoro');
const SCRIPT = path.join(RAIZ, 'ferramentas', 'voz-kokoro.mjs');
const PRONTO = path.join(PASTA, 'pronto.json');
const PACOTES = { 'kokoro-js': '1.2.1', 'espeak-ng': '1.0.2' };

const estado = { fase: 'parado', pct: 0, erro: '' };
const instalado = () => fs.existsSync(PRONTO);

// npm que veio com este Node (no Windows, npm.cmd ao lado do node.exe).
function npm() {
  const junto = path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'npm.cmd' : 'npm');
  return fs.existsSync(junto) ? junto : 'npm';
}

function rodar(comando, args, { aoLer } = {}) {
  return new Promise((ok, falha) => {
    // .cmd no Windows só abre por shell; o caminho vai entre aspas.
    const porShell = process.platform === 'win32' && /\.cmd$/i.test(comando);
    const filho = spawn(porShell ? `"${comando}"` : comando, args, { cwd: PASTA, shell: porShell, windowsHide: true, env: { ...process.env, LEITOR_KOKORO: PASTA } });
    let erro = '';
    filho.stderr.on('data', (d) => { erro = (erro + d).slice(-1500); });
    if (aoLer) readline.createInterface({ input: filho.stdout }).on('line', aoLer);
    else filho.stdout.resume();
    filho.on('error', falha);
    filho.on('exit', (codigo) => (codigo === 0 ? ok() : falha(new Error(erro.trim().split('\n').pop() || `saiu com código ${codigo}`))));
  });
}

// O onnxruntime-node traz o motor para Windows, Mac e Linux (~70 MB cada):
// ficam só os deste sistema.
async function limparOutrosSistemas() {
  const pasta = path.join(PASTA, 'node_modules', 'onnxruntime-node', 'bin', 'napi-v3');
  const sistemas = await fsp.readdir(pasta).catch(() => []);
  for (const s of sistemas) {
    if (s !== process.platform) await fsp.rm(path.join(pasta, s), { recursive: true, force: true });
  }
}

async function instalar() {
  try {
    await fsp.mkdir(PASTA, { recursive: true });
    await fsp.writeFile(path.join(PASTA, 'package.json'), JSON.stringify({ name: 'vozes-kokoro', private: true, dependencies: PACOTES }, null, 2));
    Object.assign(estado, { fase: 'pacotes', pct: 0, erro: '' });
    await rodar(npm(), ['install', '--no-audit', '--no-fund', '--omit=dev']);
    await limparOutrosSistemas();
    Object.assign(estado, { fase: 'modelo', pct: 0 });
    await rodar(process.execPath, [SCRIPT, '--baixar'], {
      aoLer: (linha) => {
        try { estado.pct = JSON.parse(linha).pct ?? estado.pct; } catch { /* linha de aviso */ }
      },
    });
    await fsp.writeFile(PRONTO, JSON.stringify({ quando: Date.now(), pacotes: PACOTES }));
    Object.assign(estado, { fase: 'pronto', pct: 100 });
  } catch (err) {
    Object.assign(estado, { fase: 'erro', erro: err.message });
  }
}

const resposta = () => ({ instalado: instalado(), ...estado });

async function rotas(req, res, url, json) {
  if (url.pathname !== '/api/vozes/kokoro') return false;
  if (req.method === 'POST' && !instalado() && !['pacotes', 'modelo'].includes(estado.fase)) instalar();
  json(res, 200, resposta());
  return true;
}

module.exports = { PASTA, instalado, rotas };
