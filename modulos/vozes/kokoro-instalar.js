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
// Onde o transformers.js guarda o modelo baixado.
const CACHE_MODELO = path.join(PASTA, 'node_modules', '@huggingface', 'transformers', '.cache', 'onnx-community', 'Kokoro-82M-v1.0-ONNX');

const estado = { fase: 'parado', pct: 0, erro: '' };
const instalado = () => fs.existsSync(PRONTO);

// npm que veio com este Node (no Windows, npm.cmd ao lado do node.exe).
function npm() {
  const junto = path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'npm.cmd' : 'npm');
  return fs.existsSync(junto) ? junto : 'npm';
}

// `pronto`: devolve true quando a saída já disse que terminou; aí o processo
// cair ao sair (o onnxruntime no Mac às vezes aborta no fim) não é falha.
function rodar(comando, args, { aoLer, pronto } = {}) {
  return new Promise((ok, falha) => {
    // .cmd no Windows só abre por shell; o caminho vai entre aspas.
    const porShell = process.platform === 'win32' && /\.cmd$/i.test(comando);
    const filho = spawn(porShell ? `"${comando}"` : comando, args, { cwd: PASTA, shell: porShell, windowsHide: true, env: { ...process.env, LEITOR_KOKORO: PASTA } });
    let erro = '';
    filho.stderr.on('data', (d) => { erro = (erro + d).slice(-1500); });
    if (aoLer) readline.createInterface({ input: filho.stdout }).on('line', aoLer);
    else filho.stdout.resume();
    filho.on('error', falha);
    filho.on('close', (codigo, sinal) => (codigo === 0 || pronto?.() ? ok() : falha(new Error(motivo(erro, codigo, sinal)))));
  });
}

// A saída de erro do Node termina com a versão dele ("Node.js v24.16.0"): o
// motivo está na linha do "Error:". Os casos conhecidos viram frase de gente.
function motivo(erro, codigo, sinal) {
  const linhas = erro.split('\n').map((l) => l.trim()).filter(Boolean);
  const linha = linhas.find((l) => /^(\w*Error|npm (ERR|error)|libc\+\+abi|terminate called)\b/.test(l))
    || linhas.filter((l) => !/^Node\.js v\d/.test(l)).pop() || '';
  if (/Protobuf|failed to load|invalid model/i.test(linha)) return 'o modelo baixado veio incompleto. Clique em Tentar de novo: ele baixa do zero.';
  if (/ENOTFOUND|EAI_AGAIN|ECONNRESET|ETIMEDOUT|fetch failed|network/i.test(erro)) return 'a internet caiu no meio. Confira a conexão e clique em Tentar de novo.';
  if (/ENOSPC/i.test(erro)) return 'falta espaço no disco (são cerca de 600 MB).';
  const como = sinal ? `sinal ${sinal}` : `código ${codigo}`;
  return `a instalação parou (${linha ? `${linha.slice(0, 160)}; ` : ''}${como}). Clique em Tentar de novo.`;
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
    // Sem pronto.json, a tentativa anterior não terminou: o modelo que ficou
    // no cache pode estar pela metade, e reaproveitá-lo falha sempre.
    await fsp.rm(CACHE_MODELO, { recursive: true, force: true });
    let baixou = false;
    await rodar(process.execPath, [SCRIPT, '--baixar'], {
      aoLer: (linha) => {
        try {
          const l = JSON.parse(linha);
          estado.pct = l.pct ?? estado.pct;
          if (l.pronto) baixou = true;
        } catch { /* linha de aviso */ }
      },
      pronto: () => baixou,
    });
    await fsp.writeFile(PRONTO, JSON.stringify({ quando: Date.now(), pacotes: PACOTES }));
    Object.assign(estado, { fase: 'pronto', pct: 100 });
  } catch (err) {
    // O que sobrou do modelo não serve para a próxima tentativa.
    await fsp.rm(CACHE_MODELO, { recursive: true, force: true }).catch(() => {});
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
