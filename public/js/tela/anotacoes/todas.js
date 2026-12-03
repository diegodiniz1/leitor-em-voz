// Botão "Marcações" da biblioteca: as marcações de todos os livros, um livro
// por bloco. Clicar abre o livro no trecho; "Baixar em Markdown" leva tudo.

import { criar, aviso } from '../../util.js';
import { svg } from '../../icones.js';
import { api } from '../../api.js';
import { abrirFolha, fecharFolha } from '../baloes.js';
import { linhaDaMarcacao } from './lista.js';

export async function abrirTodasMarcacoes(abrirNoTrecho) {
  const corpo = criar('div', { class: 'todas-marcas' }, criar('p', { class: 'suave', texto: 'Carregando…' }));
  abrirFolha('Marcações', corpo);
  let grupos;
  try {
    ({ grupos } = await api.get('/api/anotacoes'));
  } catch (err) {
    aviso(`Não consegui ler as marcações: ${err.message}`, { erro: true });
    fecharFolha();
    return;
  }
  if (!grupos.length) {
    corpo.replaceChildren(criar('p', { class: 'suave', texto: 'Nada marcado ainda. Dentro de um livro, a bandeira no topo (ou a tecla B) marca a frase que está tocando, e selecionar um trecho deixa destacar e anotar.' }));
    return;
  }
  const total = grupos.reduce((n, g) => n + g.itens.length, 0);
  corpo.replaceChildren(
    criar('div', { class: 'todas-topo' },
      criar('span', { class: 'suave', texto: `${total} ${total === 1 ? 'marcação' : 'marcações'} em ${grupos.length} ${grupos.length === 1 ? 'livro' : 'livros'}` }),
      criar('a', { class: 'botao', href: '/api/anotacoes.md', download: '', html: `${svg('baixar')}<span>Baixar em Markdown</span>` })),
    ...grupos.map((g) => criar('section', { class: 'todas-livro' },
      criar('h3', { texto: g.doc.autor ? `${g.doc.titulo} · ${g.doc.autor}` : g.doc.titulo }),
      criar('ol', { class: 'marcas' }, ...g.itens.map((a) => linhaDaMarcacao(a, {
        aoAbrir: (x) => {
          fecharFolha();
          abrirNoTrecho(g.doc.id, { cap: x.cap, frase: x.ini });
        },
      }))))));
}
