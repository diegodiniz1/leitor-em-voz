// "Editar informações" de um livro: título, autor, série (com o número do
// volume) e estantes. Estantes são coleções da pessoa ("Ficção", "Negócios"):
// as que já existem aparecem para marcar, e dá para criar uma nova.

import { criar, aviso } from '../util.js';
import { api } from '../api.js';
import { abrirFolha } from './baloes.js';

export function editarInfo(d, docs, aoSalvar) {
  const campo = (rotulo, valor, extra = {}) => {
    const input = criar('input', { class: 'campo', value: valor ?? '', ...extra });
    return { input, el: criar('label', { class: 'campo-rotulado' }, criar('span', { class: 'rotulo', texto: rotulo }), input) };
  };
  const titulo = campo('Título', d.titulo);
  const autor = campo('Autor', d.autor, { list: 'lista-autores', placeholder: 'Quem escreveu' });
  const serie = campo('Série', d.serie, { list: 'lista-series', placeholder: 'Ex.: Stormlight' });
  const numero = campo('Nº na série', d.serieNumero, { inputmode: 'decimal', placeholder: '1' });
  const sugestoes = (id, lista) => criar('datalist', { id }, ...lista.map((v) => criar('option', { value: v })));
  const unicos = (f) => [...new Set(docs.flatMap(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  // Estantes: botões que marcam e desmarcam, mais o campo de estante nova.
  const marcadas = new Set(d.estantes || []);
  const chips = criar('div', { class: 'estantes' });
  const desenharChips = () => {
    const todas = [...new Set([...unicos((x) => x.estantes || []), ...marcadas])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    chips.replaceChildren(...todas.map((e) => criar('button', {
      type: 'button', class: `segmento${marcadas.has(e) ? ' ativo' : ''}`, 'aria-pressed': String(marcadas.has(e)), texto: e,
      onclick: () => { if (marcadas.has(e)) marcadas.delete(e); else marcadas.add(e); desenharChips(); },
    })));
    if (!todas.length) chips.append(criar('span', { class: 'suave', texto: 'Nenhuma estante ainda. Crie a primeira abaixo.' }));
  };
  desenharChips();
  const nova = criar('input', { class: 'campo', placeholder: 'Nova estante (Enter para criar)' });
  const criarEstante = () => {
    const nome = nova.value.replace(/\s+/g, ' ').trim();
    if (!nome) return;
    marcadas.add(nome);
    nova.value = '';
    desenharChips();
  };
  nova.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); criarEstante(); } });

  const salvar = async () => {
    criarEstante();
    try {
      await api.patch(`/api/docs/${d.id}`, {
        titulo: titulo.input.value,
        autor: autor.input.value,
        serie: serie.input.value,
        serieNumero: numero.input.value,
        estantes: [...marcadas],
      });
      folha.fechar();
      aoSalvar();
    } catch (err) {
      aviso(err.message, { erro: true });
    }
  };

  const folha = abrirFolha('Editar informações', criar('div', { class: 'form-info' },
    titulo.el, autor.el,
    criar('div', { class: 'linha-campos' }, serie.el, numero.el),
    criar('div', { class: 'campo-rotulado' }, criar('span', { class: 'rotulo', texto: 'Estantes' }), chips, nova),
    sugestoes('lista-autores', unicos((x) => [x.autor])),
    sugestoes('lista-series', unicos((x) => [x.serie])),
    criar('div', { class: 'pe' },
      criar('button', { class: 'botao', type: 'button', texto: 'Cancelar', onclick: () => folha.fechar() }),
      criar('button', { class: 'botao principal', type: 'button', texto: 'Salvar', onclick: salvar }))));
  titulo.input.focus();
}
