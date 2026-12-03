'use strict';

// Fila de um motor que gera um pedido por vez (Kokoro, Piper). O player pede a
// frase que vai tocar agora e adianta as próximas; depois de um pulo, as
// adiantadas já não servem. Por isso o pedido "agora" passa na frente de todos
// os adiantados, e um adiantado que vira "agora" sobe para o começo da fila.

function criarFila(processo) {
  const pendentes = []; // { chave, dados, resolver, rejeitar, promessa }
  let ocupado = false;

  async function andar() {
    if (ocupado || !pendentes.length) return;
    ocupado = true;
    const item = pendentes.shift();
    try {
      item.resolver(await processo.pedir(item.dados));
    } catch (err) {
      item.rejeitar(err);
    } finally {
      ocupado = false;
      andar();
    }
  }

  function pedir(chave, dados, { agora = false } = {}) {
    const existente = pendentes.find((p) => p.chave === chave);
    if (existente) {
      if (agora) {
        pendentes.splice(pendentes.indexOf(existente), 1);
        pendentes.unshift(existente);
      }
      return existente.promessa;
    }
    // Só subir na fila (sem dados): o pedido já está sendo gerado, nada a fazer.
    if (!dados) return null;
    const item = { chave, dados };
    item.promessa = new Promise((resolver, rejeitar) => { item.resolver = resolver; item.rejeitar = rejeitar; });
    if (agora) pendentes.unshift(item);
    else pendentes.push(item);
    andar();
    return item.promessa;
  }

  return { pedir };
}

module.exports = { criarFila };
