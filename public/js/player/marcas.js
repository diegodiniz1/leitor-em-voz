// Tempo de cada frase dentro do trecho que está tocando: pelo tempo de cada
// palavra que o Edge devolve e, sem ele, pela proporção do texto.

export function temposDasFrases(falas, marcas) {
  const inicios = [];
  let pos = 0;
  for (const f of falas) {
    inicios.push(pos);
    pos += f.length + 1;
  }
  const tempos = new Array(falas.length).fill(null);
  tempos[0] = 0;
  if (marcas?.length) {
    const base = falas.join(' ').toLowerCase();
    let cursor = 0;
    let k = 0;
    for (const [seg, palavra] of marcas) {
      const p = base.indexOf(String(palavra).toLowerCase(), cursor);
      if (p < 0 || p - cursor > 120) continue; // palavra não achada por perto: pula
      cursor = p + String(palavra).length;
      while (k + 1 < inicios.length && inicios[k + 1] <= p) {
        k++;
        if (tempos[k] === null) tempos[k] = seg;
      }
    }
  }
  return { inicios, tempos, chars: Math.max(1, pos - 1) };
}

// Frase sem tempo (palavra do Edge não achada no texto): pela proporção do texto.
export function completarTempos(a, duracao) {
  for (let k = 1; k < a.tempos.length; k++) {
    if (a.tempos[k] === null) a.tempos[k] = (duracao * a.inicios[k]) / a.chars;
  }
}
