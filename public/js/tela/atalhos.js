// Teclado: espaço toca e pausa, setas pulam 15 s (com Shift, uma frase),
// Page Up/Down trocam de capítulo, [ e ] mudam a velocidade, M tira o som,
// T alterna texto e capa, C volta à frase em destaque, B marca a frase, G troca
// onde o Kokoro gera (automático, placa, processador), Esc fecha o que estiver aberto.

import { algoAberto, fecharTudo } from './baloes.js';
import { mudarPref } from '../prefs.js';
import { trocarModo } from './painel-geracao.js';

export function ligarAtalhos(motor, { alternarModo, voltarAoTrecho, marcar }) {
  let volumeAntes = 1;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && algoAberto()) {
      fecharTudo();
      return;
    }
    const alvo = e.target;
    if (alvo.closest?.('input, textarea, select, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!motor.estado.doc) return;
    const s = motor.estado;
    const fazer = {
      ' ': () => motor.alternar(),
      k: () => motor.alternar(),
      ArrowLeft: () => (e.shiftKey ? motor.frase(-1) : motor.pular(-15)),
      ArrowRight: () => (e.shiftKey ? motor.frase(1) : motor.pular(15)),
      PageUp: () => motor.capituloAnterior(),
      PageDown: () => motor.proximoCapitulo(),
      '[': () => { motor.definirVelocidade(Math.round((s.velocidade - 0.1) * 100) / 100); mudarPref('velocidade', s.velocidade); },
      ']': () => { motor.definirVelocidade(Math.round((s.velocidade + 0.1) * 100) / 100); mudarPref('velocidade', s.velocidade); },
      m: () => {
        if (s.volume > 0) { volumeAntes = s.volume; motor.definirVolume(0); } else motor.definirVolume(volumeAntes || 1);
        mudarPref('volume', s.volume);
      },
      t: () => alternarModo(),
      c: () => voltarAoTrecho(),
      b: () => marcar(),
      g: () => trocarModo(),
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!fazer) return;
    // Espaço em cima de um botão não deve também clicar nele.
    e.preventDefault();
    fazer();
  });
}
