// Aba "Marcações" da lateral: marcadores e destaques do livro, na ordem do
// livro. Clicar leva até o trecho (tocando, continua tocando de lá); o lápis
// abre a nota. O link "Markdown" baixa tudo do livro.

import { $, criar } from '../../util.js';
import { svg } from '../../icones.js';
import { eventos, anotacoes } from '../../anotacoes.js';
import { abrirEditor } from './editor.js';

export const VAZIO = 'Nada marcado ainda. A bandeira no topo (ou a tecla B) marca a frase que está tocando; selecionar um trecho do texto deixa destacar e anotar.';

// Uma linha da lista; também serve à folha de todas as marcações.
export function linhaDaMarcacao(a, { aoAbrir, aoEditar } = {}) {
  const marca = a.tipo === 'marcador'
    ? criar('span', { class: 'marca-icone-bandeira', html: svg('bandeira') })
    : criar('span', { class: 'marca-cor', 'data-cor': a.cor });
  const editar = aoEditar ? criar('button', { class: 'icone marca-editar', type: 'button', title: 'Nota, cor ou apagar', html: svg('nota') }) : null;
  const li = criar('li', { class: 'marca', tabindex: 0 },
    marca,
    criar('div', { class: 'marca-corpo' },
      a.onde ? criar('span', { class: 'marca-onde', texto: a.onde }) : null,
      criar('span', { class: 'marca-texto', texto: a.texto }),
      a.nota ? criar('span', { class: 'marca-nota', texto: a.nota }) : null),
    editar);
  li.addEventListener('click', () => aoAbrir?.(a));
  li.addEventListener('keydown', (e) => { if (e.key === 'Enter') aoAbrir?.(a); });
  editar?.addEventListener('click', (e) => {
    e.stopPropagation();
    aoEditar(a, editar);
  });
  return li;
}

export function ligarListaMarcacoes(motor) {
  const s = motor.estado;
  const lista = $('marcas');
  const abas = { faixas: $('lt-aba-faixas'), marcas: $('lt-aba-marcas') };
  let aba = 'faixas';

  function mostrarAba(nome) {
    aba = nome;
    abas.faixas.classList.toggle('ativa', nome === 'faixas');
    abas.marcas.classList.toggle('ativa', nome === 'marcas');
    $('faixas').hidden = nome !== 'faixas';
    $('lt-resumo').hidden = nome !== 'faixas';
    lista.hidden = nome !== 'marcas';
    desenhar();
  }

  function desenhar() {
    const docId = s.doc?.info.id;
    const itens = docId ? anotacoes(docId) : [];
    $('lt-marcas-n').textContent = itens.length ? String(itens.length) : '';
    const exportar = $('lt-exportar');
    exportar.hidden = aba !== 'marcas' || !itens.length;
    if (docId) exportar.href = `/api/docs/${docId}/anotacoes.md`;
    if (aba !== 'marcas') return;
    if (!itens.length) {
      lista.replaceChildren(criar('li', { class: 'marcas-vazio suave', texto: VAZIO }));
      return;
    }
    lista.replaceChildren(...itens.map((a) => linhaDaMarcacao(a, {
      aoAbrir: (x) => motor.tocarEm(x.cap, x.ini, { tocar: s.tocando }),
      aoEditar: (x, botao) => abrirEditor(botao, docId, x.id),
    })));
  }

  abas.faixas.addEventListener('click', () => mostrarAba('faixas'));
  abas.marcas.addEventListener('click', () => mostrarAba('marcas'));
  eventos.addEventListener('mudou', (e) => { if (e.detail === s.doc?.info.id) desenhar(); });
  // Outro livro aberto: a lista passa a ser a dele.
  let docDesenhado = null;
  motor.eventos.addEventListener('capitulo', () => {
    if (docDesenhado === s.doc) return;
    docDesenhado = s.doc;
    desenhar();
  });

  return { desenhar };
}
