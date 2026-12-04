// Selecionar um trecho do texto abre uma barrinha embaixo dele: as quatro
// cores do destaque e "Nota" (destaca em amarelo e abre a nota). O destaque
// pega as frases inteiras que a seleção toca. Com uma palavra só selecionada
// (duplo clique), aparece também "Significado". O lugar em cima da seleção é do
// menu do navegador (pesquisar, copiar) e do celular: a barrinha não o disputa.

import { criar } from '../../util.js';
import { svg } from '../../icones.js';
import { rotulo } from '../../documento/rotulo.js';
import { CORES, criarAnotacao } from '../../anotacoes.js';
import { abrirEditor } from './editor.js';
import { abrirSignificado, palavraSolta } from '../significado.js';

export function ligarSelecao(motor, { artigo, rolagem, spans }) {
  const s = motor.estado;
  let alvo = null; // { ini, fim }

  const barra = criar('div', { class: 'barra-selecao', role: 'toolbar', hidden: true },
    ...CORES.map((c) => criar('button', { class: 'anot-cor', type: 'button', 'data-cor': c, title: `Destacar em ${c}`, onclick: () => destacar(c) })),
    criar('button', { class: 'barra-selecao-nota', type: 'button', html: `${svg('nota')}<span>Nota</span>`, onclick: () => destacar('amarelo', true) }),
    criar('button', { class: 'barra-selecao-significado', type: 'button', hidden: true, html: `${svg('livro')}<span>Significado</span>`, onclick: () => significado() }));
  // Clicar na barra não pode desfazer a seleção antes do clique valer.
  barra.addEventListener('pointerdown', (e) => e.preventDefault());
  document.body.append(barra);

  function esconder() {
    barra.hidden = true;
    alvo = null;
  }

  function frasesDaSelecao() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!artigo.contains(range.commonAncestorContainer)) return null;
    const lista = spans();
    let ini = -1;
    let fim = -1;
    for (const sp of artigo.querySelectorAll('.fr')) {
      if (!range.intersectsNode(sp)) continue;
      // Seleção que só encosta no começo da frase seguinte não a leva junto.
      if (ini >= 0 && sp.contains(range.endContainer) && range.endOffset === 0) continue;
      const i = Number(sp.dataset.i);
      if (lista[i] !== sp) continue;
      if (ini < 0 || i < ini) ini = i;
      if (i + 1 > fim) fim = i + 1;
    }
    return ini >= 0 ? { ini, fim, rect: range.getBoundingClientRect() } : null;
  }

  function mostrar() {
    const achado = frasesDaSelecao();
    if (!achado) return esconder();
    alvo = { ini: achado.ini, fim: achado.fim, palavra: palavraSolta(getSelection()), rect: achado.rect };
    barra.querySelector('.barra-selecao-significado').hidden = !alvo.palavra;
    barra.hidden = false;
    const b = barra.getBoundingClientRect();
    const r = achado.rect;
    const esquerda = Math.min(innerWidth - b.width - 12, Math.max(12, r.left + r.width / 2 - b.width / 2));
    barra.style.left = `${esquerda}px`;
    barra.style.top = `${alturaDaBarra(r, b.height)}px`;
  }

  // Embaixo da seleção; no dedo, abaixo também das alças. Sem espaço ali, sobe
  // e deixa livre a faixa do menu do navegador. Seleção que toma a tela toda:
  // fica no pé do texto.
  function alturaDaBarra(r, altura) {
    const folga = matchMedia('(pointer: coarse)').matches ? 34 : 14;
    const pe = rolagem.getBoundingClientRect().bottom - altura - 8;
    if (r.bottom + folga <= pe) return r.bottom + folga;
    const emCima = r.top - altura - 64;
    return emCima >= 70 ? emCima : pe;
  }

  function destacar(cor, comNota = false) {
    if (!alvo || !s.doc || !s.dados) return esconder();
    const { ini, fim } = alvo;
    const docId = s.doc.info.id;
    const item = criarAnotacao(docId, {
      tipo: 'destaque',
      cap: s.cap,
      ini,
      fim,
      cor,
      texto: s.dados.frases.slice(ini, fim).map((f) => f.texto.trim()).join(' '),
      onde: rotulo(s.doc, s.cap).onde,
      versao: s.doc.info.versao,
    });
    getSelection().removeAllRanges();
    esconder();
    if (comNota) abrirEditor(spans()[fim - 1], docId, item.id, { focarNota: true });
  }

  // Palavra selecionada (duplo clique): o significado na língua do livro.
  function significado() {
    if (!alvo?.palavra) return esconder();
    const { palavra, rect } = alvo;
    getSelection().removeAllRanges();
    esconder();
    abrirSignificado(rect, palavra, s.doc?.lingua === 'en' ? 'en' : 'pt');
  }

  artigo.addEventListener('pointerup',() => setTimeout(mostrar, 0));
  artigo.addEventListener('keyup', (e) => { if (e.shiftKey) mostrar(); });
  document.addEventListener('selectionchange', () => { if (!barra.hidden && getSelection().isCollapsed) esconder(); });
  rolagem.addEventListener('scroll', () => { if (!barra.hidden) esconder(); }, { passive: true });
  motor.eventos.addEventListener('capitulo', esconder);
}
