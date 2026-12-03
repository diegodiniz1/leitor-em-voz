// Marcações no texto do capítulo: destaque pinta as frases na cor dele e ganha
// um botão de nota no fim; marcador põe a bandeira na frente da frase.
// Só mexe em classes e nos botões que ele mesmo pôs: o texto não se redesenha.

import { criar } from '../../util.js';
import { svg } from '../../icones.js';
import { doCapitulo } from '../../anotacoes.js';
import { abrirEditor } from './editor.js';

export function criarPintor() {
  let pintados = [];
  let botoes = [];

  function limpar() {
    for (const sp of pintados) {
      sp.classList.remove('destacada', 'marcada');
      delete sp.dataset.cor;
      sp.removeAttribute('title');
    }
    for (const b of botoes) b.remove();
    pintados = [];
    botoes = [];
  }

  // spans: as frases do capítulo na tela, pelo número.
  function pintar(spans, docId, cap) {
    limpar();
    if (!docId || cap < 0) return;
    for (const a of doCapitulo(docId, cap)) {
      if (a.tipo === 'marcador') {
        const sp = spans[a.ini];
        if (!sp) continue;
        sp.classList.add('marcada');
        if (a.nota) sp.title = a.nota;
        pintados.push(sp);
        continue;
      }
      let ultimo = null;
      for (let i = a.ini; i < a.fim; i++) {
        const sp = spans[i];
        if (!sp) continue;
        sp.classList.add('destacada');
        sp.dataset.cor = a.cor;
        if (a.nota) sp.title = a.nota;
        pintados.push(sp);
        ultimo = sp;
      }
      if (!ultimo) continue;
      const b = criar('button', { class: `anot-botao${a.nota ? ' com-nota' : ''}`, type: 'button', 'data-cor': a.cor, title: a.nota || 'Nota, cor ou tirar o destaque', html: svg('nota') });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        abrirEditor(ultimo, docId, a.id);
      });
      ultimo.after(b);
      botoes.push(b);
    }
  }

  return { pintar };
}
