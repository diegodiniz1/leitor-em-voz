// Tempo do livro inteiro, na voz e na velocidade de agora: o total e quanto
// falta a partir do ponto que está tocando. Usado pelo sumário e pela barra.

import * as tempo from './tempo.js';

export function tempoDoLivro(motor) {
  const s = motor.estado;
  if (!s.doc) return { total: 0, resta: 0 };
  const seg = (chars) => tempo.segundos(chars || 0, s.voz, s.velocidade);
  let total = 0;
  let resta = 0;
  s.doc.capitulos.forEach((c, i) => {
    const x = seg(c.chars);
    total += x;
    if (i > s.cap) resta += x;
  });
  if (s.dados && s.cap >= 0) resta += Math.max(0, seg(s.dados.chars - motor.posicao()));
  return { total, resta };
}
