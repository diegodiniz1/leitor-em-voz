// Balão de velocidade: atalhos comuns de audiobook e ajuste fino.

import { criar, velocidadeTexto } from '../util.js';
import { abrirBalao } from './baloes.js';
import { mudarPref } from '../prefs.js';

const ATALHOS = [0.75, 1, 1.15, 1.25, 1.5, 1.75, 2, 2.5];

export function abrirVelocidade(ancora, motor) {
  const atual = () => motor.estado.velocidade;
  const saida = criar('output', { texto: velocidadeTexto(atual()) });
  const faixa = criar('input', { type: 'range', min: 0.5, max: 3.5, step: 0.05, value: atual(), 'aria-label': 'Velocidade' });
  const chips = criar('div', { class: 'chips' });

  function definir(v) {
    v = Math.round(v * 100) / 100;
    motor.definirVelocidade(v);
    mudarPref('velocidade', v);
    desenhar();
  }

  function desenhar() {
    saida.textContent = velocidadeTexto(atual());
    faixa.value = atual();
    for (const b of chips.children) b.classList.toggle('ativo', Number(b.dataset.v) === atual());
  }

  for (const v of ATALHOS) {
    chips.append(criar('button', { type: 'button', 'data-v': v, texto: velocidadeTexto(v), onclick: () => definir(v) }));
  }
  faixa.addEventListener('input', () => definir(Number(faixa.value)));
  desenhar();

  abrirBalao(ancora, criar('div', {},
    criar('span', { class: 'rotulo', texto: 'Velocidade' }),
    criar('div', { style: { height: '10px' } }),
    chips,
    criar('div', { class: 'deslizar' }, faixa, saida),
    criar('p', { class: 'suave', style: { fontSize: '12px', marginTop: '10px' }, texto: 'Atalho: [ e ] mudam de 0,1 em 0,1. O tom da voz não muda.' }),
  ));
}
