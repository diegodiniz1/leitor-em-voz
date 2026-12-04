// Biblioteca: "continuar ouvindo" no topo e a grade com os documentos, com a
// barra de organização (filtros.js) e "Editar informações" (editar-info.js).

import { $, criar, capa, aviso, contagem } from '../util.js';
import { svg } from '../icones.js';
import { api } from '../api.js';
import { abrirBalao, fecharBalao, confirmar } from './baloes.js';
import { ligarFiltros } from './filtros.js';
import { editarInfo } from './editar-info.js';

export function ligarBiblioteca({ abrir }) {
  let docs = [];
  let assinatura = '';
  const filtros = ligarFiltros({ aoMudar: () => desenhar() });

  function sub(d) {
    if (d.progresso?.onde) return d.progresso.onde;
    if (d.tipo === 'pdf') return `PDF${d.paginas ? ` · ${contagem(d.paginas, 'página', 'páginas')}` : ''}`;
    return contagem(d.capitulos, 'faixa', 'faixas');
  }

  function menu(d, botao) {
    abrirBalao(botao, criar('div', { class: 'opcoes-dormir' },
      criar('button', { type: 'button', texto: 'Editar informações', onclick: () => { fecharBalao(); editarInfo(d, docs, carregar); } }),
      d.tipo === 'livro' && d.origem?.link
        ? criar('button', { type: 'button', texto: 'Baixar de novo do site', onclick: () => { fecharBalao(); baixarDeNovo(d); } })
        : null,
      criar('button', { type: 'button', texto: 'Remover da biblioteca', onclick: async () => {
        fecharBalao();
        const ok = await confirmar('Remover da biblioteca?', `"${d.titulo}" sai da lista. O arquivo fica guardado em dados/removidos do leitor e o original no seu computador não é tocado.`, 'Remover');
        if (!ok) return;
        try {
          await api.del(`/api/docs/${d.id}`);
          aviso(`"${d.titulo}" saiu da biblioteca.`, { acao: { texto: 'Desfazer', fn: async () => {
            try {
              await api.post(`/api/docs/${d.id}/restaurar`, {});
              aviso(`"${d.titulo}" voltou para a biblioteca.`);
              carregar();
            } catch (err) {
              aviso(`Não trouxe de volta: ${err.message}`, { erro: true });
            }
          } } });
          carregar();
        } catch (err) {
          aviso(err.message, { erro: true });
        }
      } }),
    ));
  }

  // Texto, figuras e capa atualizados; o ponto onde parei é achado pelo texto
  // da frase na versão nova. Leva de alguns segundos a meio minuto.
  const baixando = new Set();
  async function baixarDeNovo(d) {
    if (baixando.has(d.id)) return;
    const ok = await confirmar('Baixar de novo do site?', `"${d.titulo}" é baixado outra vez de ${new URL(d.origem.link).hostname}, com texto, figuras e capa atualizados. O ponto onde você parou é achado na versão nova, e a versão de agora fica guardada.`, 'Baixar');
    if (!ok) return;
    baixando.add(d.id);
    aviso(`Baixando "${d.titulo}"…`, { ms: 6000 });
    try {
      const { doc, ponto } = await api.post(`/api/docs/${d.id}/reimportar`, {});
      const onde = ponto && !ponto.achou ? ' A frase onde você parou mudou no site: o ponto ficou na mesma faixa, perto de onde estava.' : '';
      aviso(`"${doc.titulo}" atualizado: ${contagem(doc.capitulos, 'faixa', 'faixas')}, ${contagem(doc.figuras, 'figura', 'figuras')}.${onde}`, { ms: 7000 });
      carregar();
    } catch (err) {
      aviso(`Não consegui baixar de novo: ${err.message}`, { erro: true });
    } finally {
      baixando.delete(d.id);
    }
  }

  function cartao(d) {
    const play = criar('button', { class: 'cartao-play', type: 'button', title: d.progresso ? 'Continuar' : 'Ouvir', html: svg('tocar') });
    play.addEventListener('click', (e) => { e.stopPropagation(); abrir(d.id, { tocar: true }); });
    const mais = criar('button', { class: 'icone cartao-menu', type: 'button', title: 'Opções', html: svg('pontos') });
    mais.addEventListener('click', (e) => { e.stopPropagation(); menu(d, mais); });
    const pct = d.progresso?.pct || 0;
    return criar('article', { class: 'cartao', title: d.titulo, onclick: () => { location.hash = `#/livro/${d.id}`; } },
      capa(d), play, mais,
      criar('div', { class: 'cartao-titulo', texto: d.titulo }),
      d.autor || d.serie ? criar('div', { class: 'cartao-autor', texto: [d.autor, d.serie && `${d.serie}${d.serieNumero ? ` #${d.serieNumero}` : ''}`].filter(Boolean).join(' · ') }) : null,
      criar('div', { class: 'cartao-sub', texto: sub(d) }),
      pct ? criar('div', { class: 'cartao-barra' }, criar('span', { style: { width: `${pct}%` } })) : null,
    );
  }

  function continuar(d) {
    return criar('div', { class: 'continuar', onclick: () => abrir(d.id, { tocar: true }), title: `Continuar "${d.titulo}"` },
      capa(d),
      criar('div', { class: 'corpo' },
        criar('div', { class: 't', texto: d.titulo }),
        criar('div', { class: 's', texto: `${Math.round(d.progresso.pct)}% · ${d.progresso.onde}` })),
      criar('span', { class: 'icone', html: svg('tocar') }),
    );
  }

  function desenhar() {
    // Lista igual à última desenhada: não mexe na tela (nada pisca).
    filtros.desenhar(docs);
    const nova = JSON.stringify([docs.map((d) => [d.id, d.titulo, d.autor, d.serie, d.serieNumero, d.estantes, d.progresso?.pct, d.progresso?.onde, d.versao, d.capa]), filtros.estado()]);
    if (nova === assinatura) return;
    assinatura = nova;
    const emAndamento = docs.filter((d) => d.progresso && d.progresso.pct > 0 && d.progresso.pct < 99.5)
      .sort((a, b) => b.progresso.quando - a.progresso.quando).slice(0, 6);
    // Com filtro ligado, o "continuar" sai: a tela mostra só o que se procurou.
    $('bib-continuar').hidden = !emAndamento.length || filtros.ativo();
    $('bib-fileira').replaceChildren(...emAndamento.map(continuar));
    const lista = filtros.filtrar(docs);
    $('bib-grade').replaceChildren(...lista.map(cartao));
    $('bib-vazio').hidden = docs.length > 0;
    $('bib-nada').hidden = !docs.length || lista.length > 0;
    $('bib-filtros').hidden = !docs.length;
  }

  // Primeira vez: os livros da estante inicial chegam um por um; a lista se
  // atualiza sozinha enquanto faltar algum.
  let relogioEstante = null;
  function mostrarEstante(andamento) {
    clearTimeout(relogioEstante);
    $('bib-baixando').hidden = !andamento;
    if (!andamento) return;
    $('bib-baixando').textContent = `Baixando os livros da estante inicial: ${andamento.atual || '…'} (faltam ${andamento.faltam}).`;
    $('bib-vazio').hidden = true;
    relogioEstante = setTimeout(carregar, 3000);
  }

  async function carregar() {
    try {
      const r = await api.get('/api/docs');
      docs = r.docs;
      desenhar();
      mostrarEstante(r.estanteInicial);
    } catch (err) {
      aviso(`Não consegui ler a biblioteca: ${err.message}`, { erro: true });
    }
  }

  return { carregar };
}
