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

// O nome da régua ("Tamanho") e o valor falado ("22 px") para o leitor de tela.
function deslizar(chave, nome, min, max, passo, formato) {
  const saida = criar('output', { texto: formato(pref(chave)) });
  const faixa = criar('input', { type: 'range', min, max, step: passo, value: pref(chave), 'aria-label': nome, 'aria-valuetext': formato(pref(chave)) });
  faixa.addEventListener('input', () => {
    const v = Number(faixa.value);
    mudarPref(chave, v);
    saida.textContent = formato(v);
    faixa.setAttribute('aria-valuetext', formato(v));
  });
  return criar('div', { class: 'deslizar' }, faixa, saida);
}

const grupo = (rotulo, conteudo) => criar('div', { class: 'grupo' }, criar('span', { class: 'rotulo', texto: rotulo }), conteudo);
const regua = (rotulo, chave, ...resto) => grupo(rotulo, deslizar(chave, rotulo, ...resto));

export function abrirAparencia(ancora) {
  abrirBalao(ancora, criar('div', { style: { width: '300px' } },
    grupo('Tema', segmentado('tema', [['escuro', 'Escuro', '#121212'], ['sepia', 'Sépia', '#f3ead8'], ['claro', 'Claro', '#fbfaf7']])),
    grupo('Letra', segmentado('fonte', [['serifa', 'Com serifa'], ['sem-serifa', 'Sem serifa']])),
    regua('Tamanho', 'tamanho', 14, 32, 1, (v) => `${v} px`),
    regua('Largura da linha', 'largura', 44, 100, 2, (v) => `${v} letras`),
    regua('Entrelinha', 'entrelinha', 1.3, 2.2, 0.05, (v) => numero(v, 2)),
  ));
}
