// Balão de aparência do texto: tema, letra, tamanho, largura e entrelinha.
// Muda na hora, enquanto arrasta.

import { criar, numero } from '../util.js';
import { abrirBalao } from './baloes.js';
import { pref, mudarPref } from '../prefs.js';

function segmentado(chave, opcoes) {
  const caixa = criar('div', { class: 'segmentado' });
  for (const [valor, rotulo, cor] of opcoes) {
    const b = criar('button', { type: 'button', class: pref(chave) === valor ? 'ativo' : '' },
      cor ? criar('span', { class: 'amostra-tema', style: { background: cor } }) : null, rotulo);
    b.addEventListener('click', () => {
      mudarPref(chave, valor);
      for (const x of caixa.children) x.classList.toggle('ativo', x === b);
    });
    caixa.append(b);
  }
  return caixa;
}

function deslizar(chave, min, max, passo, formato) {
  const saida = criar('output', { texto: formato(pref(chave)) });
  const faixa = criar('input', { type: 'range', min, max, step: passo, value: pref(chave) });
  faixa.addEventListener('input', () => {
    const v = Number(faixa.value);
    mudarPref(chave, v);
    saida.textContent = formato(v);
  });
  return criar('div', { class: 'deslizar' }, faixa, saida);
}

const grupo = (rotulo, conteudo) => criar('div', { class: 'grupo' }, criar('span', { class: 'rotulo', texto: rotulo }), conteudo);

export function abrirAparencia(ancora) {
  abrirBalao(ancora, criar('div', { style: { width: '300px' } },
    grupo('Tema', segmentado('tema', [['escuro', 'Escuro', '#121212'], ['sepia', 'Sépia', '#f3ead8'], ['claro', 'Claro', '#fbfaf7']])),
    grupo('Letra', segmentado('fonte', [['serifa', 'Com serifa'], ['sem-serifa', 'Sem serifa']])),
    grupo('Tamanho', deslizar('tamanho', 14, 32, 1, (v) => `${v} px`)),
    grupo('Largura da linha', deslizar('largura', 44, 100, 2, (v) => `${v} letras`)),
    grupo('Entrelinha', deslizar('entrelinha', 1.3, 2.2, 0.05, (v) => numero(v, 2))),
  ));
}
