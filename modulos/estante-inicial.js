'use strict';

// Primeira vez que o leitor abre (sem dados/biblioteca.json): os livros de
// estante-inicial.json são baixados do site de cada um, um por vez, por trás.
// A biblioteca mostra o andamento ("importando") e se atualiza sozinha.
// Livro que falhar (sem internet) fica para a próxima vez que o leitor abrir,
// enquanto a pessoa não tiver mexido na biblioteca.

const fs = require('node:fs');
const path = require('node:path');
const { RAIZ, caminho, lerJson, gravarJson } = require('../nucleo/dados');

const LISTA = path.join(RAIZ, 'estante-inicial.json');
const MARCA = 'estante-inicial.json'; // em dados/: o que já foi baixado
const estado = { pendentes: [], atual: null };

async function comecar(importarLink) {
  if (!fs.existsSync(LISTA)) return;
  const feito = await lerJson(MARCA, null);
  // Biblioteca que já existia antes (de quem usa há tempo) não ganha livros.
  if (!feito && fs.existsSync(caminho('biblioteca.json'))) {
    await gravarJson(MARCA, { links: [], quando: Date.now(), pulada: true });
    return;
  }
  if (feito?.pulada) return;
  const { livros } = JSON.parse(fs.readFileSync(LISTA, 'utf8'));
  const ja = new Set(feito?.links || []);
  estado.pendentes = livros.filter((l) => !ja.has(l.link));
  for (const livro of [...estado.pendentes]) {
    estado.atual = livro.titulo;
    try {
      await importarLink(livro.link, { autor: livro.autor });
      ja.add(livro.link);
      await gravarJson(MARCA, { links: [...ja], quando: Date.now() });
    } catch (err) {
      console.error(`estante inicial: ${livro.titulo}: ${err.message}`);
    }
    estado.pendentes = estado.pendentes.filter((l) => l !== livro);
  }
  estado.atual = null;
}

// Para a lista da biblioteca: quantos faltam e qual está baixando agora.
const andamento = () => (estado.pendentes.length ? { faltam: estado.pendentes.length, atual: estado.atual } : null);

module.exports = { comecar, andamento };
