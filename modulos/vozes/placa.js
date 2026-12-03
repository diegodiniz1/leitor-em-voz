'use strict';

// Kokoro na placa de vídeo, gerado pela página (WebGPU). O servidor faz a
// parte dele:
//   - serve o que a página precisa, tudo da instalação do Kokoro, sem internet:
//       /vendor/kokoro/transformers/  transformers.js e o onnxruntime em WASM
//       /vendor/kokoro/modelos/       o modelo (o mesmo que o processador usa)
//       /vendor/kokoro/vozes/<v>.bin  a voz
//   - GET /api/placa: se a placa está ocupada por outro programa, para o modo
//     Automático passar a gerar no processador. Lê o uso pelo nvidia-smi (placa
//     NVIDIA); sem ele, responde que não sabe.
// O uso que o próprio leitor faz da placa (cada frase gerada) não conta:
// as leituras feitas enquanto a página gera ficam de fora.

const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const readline = require('node:readline');
const { arquivo } = require('../../nucleo/http');
const kokoroInstalar = require('./kokoro-instalar');

const MODULOS = path.join(kokoroInstalar.PASTA, 'node_modules');
const AREAS = {
  transformers: path.join(MODULOS, '@huggingface', 'transformers', 'dist'),
  modelos: path.join(MODULOS, '@huggingface', 'transformers', '.cache'),
  vozes: path.join(MODULOS, 'kokoro-js', 'voices'),
};

async function servir(req, res, url) {
  const m = /^\/vendor\/kokoro\/(transformers|modelos|vozes)\/([\w.\-/]+)$/.exec(url.pathname);
  if (!m) return false;
  await arquivo(req, res, AREAS[m[1]], m[2], { cache: m[1] !== 'modelos' });
  return true;
}

// ---------- uso da placa ----------
const AMOSTRAS = 12; // uma por segundo
const OCUPADA = 50; // % médio de outro programa que conta como "ocupada"
const LIVRE = 25; // abaixo disso por 15 s, volta a ser "livre"
const amostras = []; // [quando, %]
let leitor = null;
let ultimoPedido = 0;
let ocupada = false;
let livreDesde = 0;
let temNvidia = null;
const gerandoAte = { fim: 0 }; // até quando a página está gerando (ms)

function nvidiaSmi() {
  if (temNvidia !== null) return temNvidia;
  try {
    execFileSync('nvidia-smi', ['-L'], { windowsHide: true, timeout: 5000, stdio: 'ignore' });
    temNvidia = true;
  } catch {
    temNvidia = false;
  }
  return temNvidia;
}

// Um nvidia-smi só, escrevendo o uso a cada segundo; fecha sozinho depois de
// 1 min sem ninguém perguntar.
function vigiar() {
  if (leitor) return;
  leitor = spawn('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits', '-lms', '1000'], { windowsHide: true });
  readline.createInterface({ input: leitor.stdout }).on('line', (linha) => {
    const pct = Number(linha.split(',')[0]);
    const agora = Date.now();
    if (!Number.isFinite(pct)) return;
    // Leitura com a página gerando (ou logo depois): é o próprio leitor.
    if (agora < gerandoAte.fim + 1500) return;
    amostras.push([agora, pct]);
    while (amostras.length > AMOSTRAS) amostras.shift();
  });
  leitor.on('exit', () => { leitor = null; });
  leitor.on('error', () => { leitor = null; temNvidia = false; });
  const relogio = setInterval(() => {
    if (Date.now() - ultimoPedido > 60000) {
      leitor?.kill();
      clearInterval(relogio);
    }
  }, 10000);
  relogio.unref();
}

function estado() {
  ultimoPedido = Date.now();
  if (!nvidiaSmi()) return { leitura: false };
  vigiar();
  const recentes = amostras.filter(([q]) => Date.now() - q < 15000);
  if (!recentes.length) return { leitura: true, uso: null, ocupada };
  const uso = Math.round(recentes.reduce((s, [, p]) => s + p, 0) / recentes.length);
  if (uso >= OCUPADA) {
    ocupada = true;
    livreDesde = 0;
  } else if (uso < LIVRE) {
    livreDesde ||= Date.now();
    if (Date.now() - livreDesde > 15000) ocupada = false;
  } else livreDesde = 0;
  return { leitura: true, uso, ocupada };
}

// A página avisa que vai gerar (o servidor mandou os ids): as leituras dos
// próximos segundos são dela.
function marcarGerando(ms = 4000) {
  gerandoAte.fim = Math.max(gerandoAte.fim, Date.now() + ms);
}

module.exports = { servir, estado, marcarGerando };
