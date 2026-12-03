// "Desempenho da voz" (Kokoro): Automático, Alto desempenho (placa de vídeo)
// ou Equilibrado (processador), no topo do balão de vozes, com a linha que diz
// qual está valendo agora e por quê. A tecla G troca de um para o outro. Vale
// na hora, tocando ou não.

import { criar, aviso } from '../util.js';
import { eventos, escolherModo, modoGeracao, situacao, temWebGPU } from '../player/geracao.js';
import { prepararPlaca } from '../player/kokoro-placa.js';

// Nome que a pessoa entende; a explicação técnica fica na dica do botão.
const MODOS = [
  ['auto', 'Automático', 'Alto desempenho com a placa de vídeo livre; Equilibrado quando outro programa (jogo, edição de vídeo) está usando a placa'],
  ['placa', 'Alto desempenho', 'Gera a voz na placa de vídeo: mais rápido, deixa o processador livre'],
  ['processador', 'Equilibrado', 'Gera a voz no processador e deixa a placa de vídeo livre para outros programas'],
];
const ONDE = { placa: 'Alto desempenho', processador: 'Equilibrado' };

export function textoSituacao() {
  const { onde, porque } = situacao();
  return `Agora: ${ONDE[onde]} · ${porque}`;
}

function escolher(modo) {
  escolherModo(modo);
  if (modo !== 'processador' && temWebGPU) prepararPlaca();
}

export function blocoGeracao() {
  const botoes = MODOS.map(([modo, rotulo, dica]) => {
    const b = criar('button', { type: 'button', texto: rotulo, title: dica, 'data-modo': modo });
    b.addEventListener('click', () => escolher(modo));
    return b;
  });
  const linha = criar('p', { class: 'suave geracao-agora' });
  const raiz = criar('div', { class: 'grupo geracao' },
    criar('span', { class: 'rotulo', texto: 'Desempenho da voz' }),
    criar('div', { class: 'segmentado' }, ...botoes),
    linha);
  function desenhar() {
    if (!raiz.isConnected && raiz.dataset.desenhado) {
      eventos.removeEventListener('mudou', desenhar);
      eventos.removeEventListener('leitura', desenhar);
      return;
    }
    raiz.dataset.desenhado = '1';
    for (const b of botoes) b.classList.toggle('ativo', b.dataset.modo === modoGeracao());
    linha.textContent = textoSituacao();
  }
  eventos.addEventListener('mudou', desenhar);
  eventos.addEventListener('leitura', desenhar);
  desenhar();
  return raiz;
}

// Tecla G: Automático → Alto desempenho → Equilibrado → Automático.
export function trocarModo() {
  const ordem = MODOS.map(([m]) => m);
  const proximo = ordem[(ordem.indexOf(modoGeracao()) + 1) % ordem.length];
  escolher(proximo);
  aviso(`Desempenho da voz: ${MODOS.find(([m]) => m === proximo)[1]}. ${textoSituacao()}`);
}
