// Teclas de mídia do teclado e o controle de mídia do Windows (o que aparece
// ao mudar o volume): mostram o capítulo e o livro, e os botões de
// anterior/próximo trocam de capítulo.

import { espacar } from '../util.js';
import { rotulo } from '../documento/rotulo.js';

export function ligarSessaoMidia(motor) {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const s = motor.estado;

  function metadados() {
    if (!s.doc || s.cap < 0) return;
    const r = rotulo(s.doc, s.cap);
    ms.metadata = new MediaMetadata({
      title: r.nome || s.doc.titulo,
      artist: s.doc.titulo,
      album: r.contexto || s.doc.titulo,
    });
  }

  const posicao = espacar(() => {
    const { atual, total } = motor.tempos();
    if (!(total > 0)) return;
    try {
      ms.setPositionState({ duration: total, position: Math.min(atual, total), playbackRate: 1 });
    } catch { /* valores fora do esperado: ignora esta vez */ }
  }, 1000);

  motor.eventos.addEventListener('capitulo', metadados);
  motor.eventos.addEventListener('estado', () => {
    ms.playbackState = s.tocando ? 'playing' : 'paused';
    metadados();
  });
  motor.eventos.addEventListener('tempo', posicao);

  const acoes = {
    play: () => motor.tocar(),
    pause: () => motor.pausar(),
    previoustrack: () => motor.capituloAnterior(),
    nexttrack: () => motor.proximoCapitulo(),
    seekbackward: (d) => motor.pular(-(d.seekOffset || 15)),
    seekforward: (d) => motor.pular(d.seekOffset || 15),
  };
  for (const [acao, fn] of Object.entries(acoes)) {
    try { ms.setActionHandler(acao, fn); } catch { /* ação não suportada */ }
  }
}
