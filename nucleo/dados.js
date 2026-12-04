'use strict';

// Leitura e gravação de JSON em dados/. Gravação atômica: escreve num
// temporário e renomeia, então uma queda no meio nunca deixa arquivo pela metade.

const fsp = require('node:fs/promises');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
// LEITOR_DADOS aponta para outra pasta de dados (demonstração, teste).
const DADOS = process.env.LEITOR_DADOS || path.join(RAIZ, 'dados');

const caminho = (...partes) => path.join(DADOS, ...partes);

async function lerJson(nome, padrao) {
  try {
    return JSON.parse(await fsp.readFile(caminho(nome), 'utf8'));
  } catch {
    return padrao;
  }
}

async function gravarJson(nome, valor) {
  const destino = caminho(nome);
  await fsp.mkdir(path.dirname(destino), { recursive: true });
  const temp = `${destino}.${process.pid}.tmp`;
  await fsp.writeFile(temp, JSON.stringify(valor, null, 2) + '\n', 'utf8');
  await fsp.rename(temp, destino);
}

module.exports = { RAIZ, DADOS, caminho, lerJson, gravarJson };
