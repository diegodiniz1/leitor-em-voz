// Organização da biblioteca: busca, situação, autor, série, estante e ordem.
// Não são pastas: um livro aparece em todo filtro em que se encaixa, e pode
// estar em várias estantes. Autor vem sozinho (da página ou do PDF); série e
// estantes a pessoa dá em "Editar informações" (editar-info.js). A escolha
// fica guardada neste navegador.

import { $, criar } from '../util.js';

const CHAVE = 'leitor.filtros';
const PADRAO = { busca: '', situacao: 'todos', autor: '', serie: '', estante: '', ordem: 'recentes' };
const SITUACOES = [['todos', 'Todos'], ['lendo', 'Lendo'], ['novos', 'Não comecei'], ['terminados', 'Terminados']];
const ORDENS = [['recentes', 'Recentes'], ['titulo', 'Título'], ['autor', 'Autor'], ['progresso', 'Mais ouvidos']];

const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function situacaoDe(d) {
  const pct = d.progresso?.pct || 0;
  if (pct >= 99.5) return 'terminados';
  return pct > 0 ? 'lendo' : 'novos';
}

export function ligarFiltros({ aoMudar }) {
  let estado = { ...PADRAO };
  try { estado = { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { /* guardado inválido: padrão */ }
  const caixa = $('bib-filtros');
  let opcoesDesenhadas = '';

  function mudar(parcial) {
    estado = { ...estado, ...parcial };
    // Série escolhida: os volumes em ordem.
    if (parcial.serie) estado.ordem = 'serie';
    if (parcial.serie === '' && estado.ordem === 'serie') estado.ordem = 'recentes';
    localStorage.setItem(CHAVE, JSON.stringify(estado));
    aoMudar();
  }

  const valores = (docs, f) => [...new Set(docs.flatMap(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  function seletor(rotulo, chave, opcoes, todos) {
    const sel = criar('select', { class: 'filtro-select', 'aria-label': rotulo, onchange: (e) => mudar({ [chave]: e.target.value }) },
      criar('option', { value: '', texto: todos }),
      ...opcoes.map((o) => criar('option', { value: o, texto: o })));
    sel.value = opcoes.includes(estado[chave]) ? estado[chave] : '';
    if (sel.value !== estado[chave]) estado[chave] = '';
    return sel;
  }

  // Redesenha só quando as opções mudam (nada pisca a cada atualização).
  function desenhar(docs) {
    const autores = valores(docs, (d) => [d.autor]);
    const series = valores(docs, (d) => [d.serie]);
    const estantes = valores(docs, (d) => d.estantes || []);
    // A busca fica fora: digitar não redesenha a barra.
    const assinatura = JSON.stringify([autores, series, estantes, { ...estado, busca: undefined }, Boolean(estado.busca.trim())]);
    if (assinatura === opcoesDesenhadas) return;
    opcoesDesenhadas = assinatura;

    const busca = criar('input', { class: 'campo filtro-busca', type: 'search', placeholder: 'Buscar título ou autor', value: estado.busca, 'aria-label': 'Buscar' });
    busca.addEventListener('input', () => { estado.busca = busca.value; localStorage.setItem(CHAVE, JSON.stringify(estado)); aoMudar(); });
    const situacao = criar('div', { class: 'segmentos', role: 'group', 'aria-label': 'Situação' },
      ...SITUACOES.map(([v, t]) => criar('button', { type: 'button', class: `segmento${estado.situacao === v ? ' ativo' : ''}`, 'aria-pressed': String(estado.situacao === v), texto: t, onclick: () => mudar({ situacao: v }) })));
    const ordem = criar('select', { class: 'filtro-select', 'aria-label': 'Ordem', onchange: (e) => mudar({ ordem: e.target.value }) },
      ...(estado.serie ? [['serie', 'Ordem da série'], ...ORDENS] : ORDENS).map(([v, t]) => criar('option', { value: v, texto: t })));
    ordem.value = estado.ordem;

    const limpar = criar('button', { type: 'button', class: 'botao filtro-limpar', texto: 'Limpar filtros', onclick: () => { opcoesDesenhadas = ''; mudar({ ...PADRAO, ordem: estado.ordem === 'serie' ? 'recentes' : estado.ordem }); } });
    limpar.hidden = !ativo();

    caixa.replaceChildren(
      busca,
      situacao,
      autores.length ? seletor('Autor', 'autor', autores, 'Todos os autores') : '',
      series.length ? seletor('Série', 'serie', series, 'Todas as séries') : '',
      estantes.length ? seletor('Estante', 'estante', estantes, 'Todas as estantes') : '',
      ordem,
      limpar,
    );
    // A busca não perde o foco quando a barra se redesenha enquanto se digita.
    if (document.activeElement?.classList?.contains('filtro-busca')) { busca.focus(); busca.setSelectionRange(busca.value.length, busca.value.length); }
  }

  function ativo() {
    return Boolean(estado.busca.trim() || estado.situacao !== 'todos' || estado.autor || estado.serie || estado.estante);
  }

  function filtrar(docs) {
    const termo = normal(estado.busca.trim());
    const lista = docs.filter((d) => (!termo || normal(`${d.titulo} ${d.autor || ''} ${d.serie || ''}`).includes(termo))
      && (estado.situacao === 'todos' || situacaoDe(d) === estado.situacao)
      && (!estado.autor || d.autor === estado.autor)
      && (!estado.serie || d.serie === estado.serie)
      && (!estado.estante || (d.estantes || []).includes(estado.estante)));
    const porTexto = (f) => (a, b) => normal(f(a)).localeCompare(normal(f(b)), 'pt-BR');
    if (estado.ordem === 'titulo') lista.sort(porTexto((d) => d.titulo));
    if (estado.ordem === 'autor') lista.sort((a, b) => porTexto((d) => d.autor || '~')(a, b) || porTexto((d) => d.titulo)(a, b));
    if (estado.ordem === 'progresso') lista.sort((a, b) => (b.progresso?.pct || 0) - (a.progresso?.pct || 0));
    if (estado.ordem === 'serie') lista.sort((a, b) => (a.serieNumero ?? 1e9) - (b.serieNumero ?? 1e9) || porTexto((d) => d.titulo)(a, b));
    return lista;
  }

  return { desenhar, filtrar, ativo, estado: () => estado };
}
