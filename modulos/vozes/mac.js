'use strict';

// Vozes instaladas no Mac (sem internet), pelo comando `say` do sistema: a
// Luciana e o Felipe em português, e as que a pessoa baixar em Ajustes do
// Sistema > Acessibilidade > Conteúdo Falado. Cada frase é um `say` (ele abre
// em milissegundos); o áudio sai em WAV.

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');

function rodar(args, prazo = 60000) {
  return new Promise((ok, falha) => {
    execFile('say', args, { timeout: prazo, maxBuffer: 8 * 1024 * 1024 }, (err, saida, erro) => {
      if (err) falha(new Error(String(erro || err.message).trim()));
      else ok(saida);
    });
  });
}

// `say -v '?'`: "Luciana             pt_BR    # Olá, meu nome é Luciana."
// Nomes com espaço e parênteses ("Eddy (Português (Brasil))") também valem.
async function listar() {
  const saida = await rodar(['-v', '?']);
  const vozes = [];
  for (const linha of saida.split('\n')) {
    const m = /^(.+?)\s+([a-z]{2,3}_[A-Z0-9]{2,3})\s+#/.exec(linha);
    if (m) vozes.push({ nome: m[1].trim(), rotulo: m[1].trim(), idioma: m[2].replace('_', '-'), genero: '' });
  }
  return vozes;
}

async function falar({ voz, texto, arquivo }) {
  const temporario = `${arquivo}.parcial.wav`;
  await rodar(['-v', voz, '-o', temporario, '--file-format=WAVE', '--data-format=LEI16@22050', texto]);
  await fs.rename(temporario, arquivo);
  return {};
}

module.exports = { listar, falar };
