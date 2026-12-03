// Balão do timer de dormir.

import { criar } from '../util.js';
import { abrirBalao, fecharBalao } from './baloes.js';

const OPCOES = [15, 30, 45, 60, 90];

export function abrirDormir(ancora, dormir) {
  const atual = dormir.estado();
  const opcao = (texto, ativo, fn) => criar('button', { type: 'button', class: ativo ? 'ativo' : '', texto, onclick: () => { fn(); fecharBalao(); } });
  abrirBalao(ancora, criar('div', {},
    criar('span', { class: 'rotulo', texto: 'Parar de tocar' }),
    criar('div', { class: 'opcoes-dormir', style: { marginTop: '8px' } },
      opcao('Desligado', !atual.modo, () => dormir.desligar()),
      ...OPCOES.map((m) => opcao(`Em ${m} minutos`, false, () => dormir.minutos(m))),
      opcao('No fim da faixa', atual.modo === 'capitulo', () => dormir.fimDoCapitulo()),
    ),
    criar('p', { class: 'suave', style: { fontSize: '12px', marginTop: '8px', maxWidth: '240px' }, texto: 'O som baixa aos poucos nos últimos 10 segundos. Pausado, o timer não corre.' }),
  ));
}
