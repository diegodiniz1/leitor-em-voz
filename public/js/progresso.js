// Onde parei: grava no servidor o capítulo e a frase enquanto toca (a cada
// poucos segundos), ao pausar, ao trocar de capítulo e ao fechar a janela.

import { api } from './api.js';
import { espacar } from './util.js';
import { rotulo } from './documento/rotulo.js';

export function ligarProgresso(motor) {
  const s = motor.estado;

  function montar() {
    if (!s.doc || s.cap < 0 || !s.dados) return null;
    const caps = s.doc.capitulos;
    let antes = 0;
    let total = 0;
    caps.forEach((c, i) => {
      total += c.chars || 0;
      if (i < s.cap) antes += c.chars || 0;
    });
    const posCap = s.dados.frases[s.frase]?.pos || 0;
    const pct = total ? ((antes + posCap) / total) * 100 : 0;
    return {
      pos: { cap: s.cap, frase: s.frase },
      pct: Math.round(pct * 10) / 10,
      onde: rotulo(s.doc, s.cap).onde,
      paginas: s.doc.paginas || undefined,
      // Versão do livro que esta página carregou: se ele foi baixado de novo
      // depois, o servidor acha a frase na versão nova.
      versao: s.doc.info.versao || undefined,
    };
  }

  function salvar() {
    const dados = montar();
    if (!dados) return;
    s.doc.info.progresso = { ...dados, quando: Date.now() };
    api.put(`/api/docs/${s.doc.info.id}/progresso`, dados).catch(() => {});
  }

  const salvarAs = espacar(salvar, 5000);
  motor.eventos.addEventListener('frase', salvarAs);
  motor.eventos.addEventListener('capitulo', salvar);
  motor.eventos.addEventListener('estado', () => { if (!s.tocando) salvar(); });

  // Fechar a aba no meio da frase: o sendBeacon entrega mesmo com a página saindo.
  addEventListener('pagehide', () => {
    const dados = montar();
    if (!dados) return;
    navigator.sendBeacon(`/api/docs/${s.doc.info.id}/progresso`, new Blob([JSON.stringify(dados)], { type: 'application/json' }));
  });

  return { salvar };
}
