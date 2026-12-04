'use strict';

// Plano B do download: o curl do sistema (vem no Windows 10 e 11 e no Mac).
// Site atrás da Cloudflare às vezes recusa (403) o fetch do Node pela
// "assinatura" da conexão, e aceita o mesmo pedido feito pelo curl.
// Devolve um objeto com o mesmo jeito de uma resposta do fetch.

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

function rodar(args, prazoMs) {
  return new Promise((ok, falha) => {
    execFile('curl', args, { timeout: prazoMs + 5000, windowsHide: true }, (err, saida) => {
      if (err) falha(err);
      else ok(saida);
    });
  });
}

async function baixarComCurl(url, cabecalhos, prazoMs) {
  const arquivo = path.join(os.tmpdir(), `leitor-curl-${crypto.randomBytes(6).toString('hex')}`);
  const args = ['-sS', '-L', '--compressed', '--max-time', String(Math.ceil(prazoMs / 1000)), '-o', arquivo,
    '-w', '%{http_code}\\n%{content_type}\\n%{url_effective}'];
  for (const [nome, valor] of Object.entries(cabecalhos)) args.push('-H', `${nome}: ${valor}`);
  args.push(String(url));
  try {
    const [codigo, tipo, final] = (await rodar(args, prazoMs)).split('\n');
    const buffer = await fs.readFile(arquivo);
    const status = Number(codigo) || 0;
    return {
      ok: status >= 200 && status < 300,
      status,
      url: final || String(url),
      headers: new Headers({ 'content-type': tipo || '', 'content-length': String(buffer.length) }),
      arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length),
    };
  } finally {
    await fs.rm(arquivo, { force: true }).catch(() => {});
  }
}

module.exports = { baixarComCurl };
