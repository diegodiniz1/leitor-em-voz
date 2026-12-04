// Balão de uma marcação: o trecho, a cor (destaque), a nota e apagar.
// A nota grava sozinha, esperando parar de digitar.

import { criar, esperarParar, aviso } from '../../util.js';
import { svg } from '../../icones.js';
import { abrirBalao, fecharBalao } from '../baloes.js';
import { CORES, anotacoes, mudarAnotacao, apagarAnotacao, restaurarAnotacao } from '../../anotacoes.js';

const NOME_COR = { amarelo: 'Amarelo', verde: 'Verde', azul: 'Azul', rosa: 'Rosa' };

export function abrirEditor(ancora, docId, id, { focarNota = false } = {}) {
  const item = anotacoes(docId).find((a) => a.id === id);
  if (!item) return;
  const nota = criar('textarea', { class: 'campo anot-nota', placeholder: 'Escreva uma nota (opcional)', rows: 4 });
  nota.value = item.nota || '';
  const gravar = esperarParar(() => mudarAnotacao(docId, id, { nota: nota.value.trim() }), 500);
  nota.addEventListener('input', gravar);

  const cores = item.tipo === 'destaque'
    ? criar('div', { class: 'anot-cores' }, ...CORES.map((c) => {
      const b = criar('button', { class: `anot-cor${c === item.cor ? ' ativa' : ''}`, type: 'button', 'data-cor': c, title: NOME_COR[c] });
      b.addEventListener('click', () => {
        mudarAnotacao(docId, id, { cor: c });
        for (const o of cores.children) o.classList.toggle('ativa', o === b);
      });
      return b;
    }))
    : null;

  const apagar = criar('button', { class: 'botao', type: 'button', html: `${svg('lixo')}<span>${item.tipo === 'marcador' ? 'Tirar o marcador' : 'Tirar o destaque'}</span>` });
  apagar.addEventListener('click', () => {
    // Com a nota que está no campo agora, para o Desfazer trazer tudo de volta.
    const copia = { ...item, nota: nota.value.trim() };
    fecharBalao();
    apagarAnotacao(docId, id);
    aviso(item.tipo === 'marcador' ? 'Marcador tirado.' : 'Destaque tirado.', {
      acao: { texto: 'Desfazer', fn: () => restaurarAnotacao(docId, copia) },
    });
  });
  const pronto = criar('button', { class: 'botao principal', type: 'button', texto: 'Pronto' });
  pronto.addEventListener('click', fecharBalao);

  const raiz = criar('div', { class: 'anot-editor' },
    criar('span', { class: 'rotulo', texto: item.tipo === 'marcador' ? 'Marcador' : 'Destaque' }),
    criar('blockquote', { class: 'anot-trecho', texto: item.texto }),
    cores,
    nota,
    criar('div', { class: 'pe' }, apagar, pronto));
  // Fechar com a nota digitada há menos de meio segundo: grava já.
  if (!abrirBalao(ancora, raiz, { aoFechar: () => { if (nota.value.trim() !== (anotacoes(docId).find((a) => a.id === id)?.nota || '')) mudarAnotacao(docId, id, { nota: nota.value.trim() }); } })) return;
  if (focarNota) nota.focus();
}
