'use strict';

// Ajudantes de HTTP: resposta JSON, corpo do pedido e arquivos estáticos.

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.icc': 'application/octet-stream',
};

function json(res, status, corpo) {
  const texto = JSON.stringify(corpo);
  res.writeHead(status, {
    'Content-Type': MIME['.json'],
    'Content-Length': Buffer.byteLength(texto),
    'Cache-Control': 'no-store',
  });
  res.end(texto);
}

// Corpo cru, com limite. Usado tanto para JSON quanto para arquivo enviado.
function corpoBruto(req, limite) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let total = 0;
    req.on('data', (p) => {
      total += p.length;
      if (total > limite) {
        reject(new Error('arquivo grande demais'));
        req.destroy();
        return;
      }
      partes.push(p);
    });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

async function corpoJson(req, limite = 2 * 1024 * 1024) {
  const bruto = await corpoBruto(req, limite);
  try {
    return JSON.parse(bruto.toString('utf8') || 'null');
  } catch {
    throw new Error('JSON inválido');
  }
}

// Serve um arquivo de dentro de `base`, nunca de fora dela. Aceita Range,
// que o <audio> usa para pular e o pdf.js usa para ler por partes.
async function arquivo(req, res, base, relativo, { cache = false } = {}) {
  const alvo = path.join(base, relativo);
  if (!alvo.startsWith(base + path.sep)) {
    res.writeHead(403).end('403');
    return;
  }
  let info;
  try {
    info = await fsp.stat(alvo);
    if (!info.isFile()) throw new Error();
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
    return;
  }
  const cab = {
    'Content-Type': MIME[path.extname(alvo).toLowerCase()] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': cache ? 'max-age=31536000, immutable' : 'no-store',
  };
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (faixa) {
    const inicio = faixa[1] ? Number(faixa[1]) : Math.max(0, info.size - Number(faixa[2]));
    const fim = faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), info.size - 1) : info.size - 1;
    if (inicio > fim || inicio >= info.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    res.writeHead(206, { ...cab, 'Content-Range': `bytes ${inicio}-${fim}/${info.size}`, 'Content-Length': fim - inicio + 1 });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(alvo, { start: inicio, end: fim }).pipe(res);
    return;
  }
  res.writeHead(200, { ...cab, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(alvo).pipe(res);
}

module.exports = { json, corpoBruto, corpoJson, arquivo };
