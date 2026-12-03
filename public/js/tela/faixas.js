// Lista de faixas na lateral, como um álbum: número (ou o equalizador no que
// está tocando), título, duração estimada e o quanto já foi ouvido. Livro com
// capítulos e seções mostra o capítulo como cabeçalho e numera as seções
// dentro dele; faixa fora dos capítulos (prólogo, epílogo) fica sem número.

import { $, criar, duracao, espacar } from '../util.js';
import * as tempo from '../player/tempo.js';
import { tempoDoLivro } from '../player/tempo-livro.js';
import { temGrupos, resumoFaixas, jaNumerado } from '../documento/rotulo.js';

export function ligarFaixas(motor) {
  const s = motor.estado;
  const lista = $('faixas');
  let linhas = [];
  let docDesenhado = null;

  function segundos(chars) {
    return tempo.segundos(chars || 0, s.voz, s.velocidade);
  }

  function desenharLista() {
    if (!s.doc) return;
    docDesenhado = s.doc;
    const agrupado = temGrupos(s.doc);
    const itens = [];
    let grupo;
    let noGrupo = 0;
    linhas = s.doc.capitulos.map((c, i) => {
      if (agrupado && c.parte !== grupo) {
        grupo = c.parte;
        noGrupo = 0;
        if (grupo) itens.push(criar('li', { class: 'faixa-grupo', texto: grupo }));
      }
      const nome = c.nome || c.titulo;
      // Nome que já traz o número dispensa outro.
      const numerado = jaNumerado(nome);
      const marca = !agrupado ? (numerado ? '' : String(i + 1)) : !grupo ? '•' : (++noGrupo, numerado ? '' : String(noGrupo));
      const num = criar('span', { class: 'num', texto: marca });
      const dur = criar('span', { class: 'dur' });
      const barra = criar('div', { class: 'mini-barra', hidden: true }, criar('span'));
      const li = criar('li', { class: 'faixa', title: c.parte ? `${c.parte} · ${nome}` : nome }, num, criar('span', { class: 'nome', texto: nome }), dur, barra);
      li.addEventListener('click', () => motor.tocarEm(i, 0));
      itens.push(li);
      return { li, num, dur, barra, marca };
    });
    lista.replaceChildren(...itens);
    desenharDuracoes();
    desenharAtual();
  }

  function desenharDuracoes() {
    if (!s.doc) return;
    s.doc.capitulos.forEach((c, i) => {
      if (linhas[i]) linhas[i].dur.textContent = duracao(segundos(c.chars));
    });
    const { total, resta } = tempoDoLivro(motor);
    $('lt-resumo').textContent = `${resumoFaixas(s.doc)} · ${duracao(total)} · faltam ${duracao(resta)}`;
  }

  function desenharAtual() {
    linhas.forEach((l, i) => {
      const atual = i === s.cap;
      l.li.classList.toggle('atual', atual);
      l.li.classList.toggle('ouvida', i < s.cap);
      l.barra.hidden = !atual;
      if (atual) {
        l.num.replaceChildren(criar('span', { class: 'eq' }, criar('i'), criar('i'), criar('i')));
      } else if (l.num.firstElementChild) {
        l.num.textContent = l.marca;
      }
    });
    const atual = linhas[s.cap];
    if (atual) {
      const r = atual.li.getBoundingClientRect();
      const rl = lista.getBoundingClientRect();
      if (r.top < rl.top || r.bottom > rl.bottom) atual.li.scrollIntoView({ block: 'center' });
    }
  }

  const desenharProgresso = espacar(() => {
    const l = linhas[s.cap];
    if (!l || !s.dados) return;
    const f = s.dados.chars ? motor.posicao() / s.dados.chars : 0;
    l.barra.firstChild.style.transform = `scaleX(${Math.min(1, f)})`;
    l.barra.firstChild.style.transformOrigin = 'left';
    l.barra.firstChild.style.width = '100%';
  }, 500);

  const ev = motor.eventos;
  ev.addEventListener('capitulo', () => {
    if (docDesenhado !== s.doc) desenharLista();
    else desenharAtual();
    desenharDuracoes();
  });
  ev.addEventListener('tempo', desenharProgresso);
  ev.addEventListener('velocidade', desenharDuracoes);
  ev.addEventListener('frase', espacar(desenharDuracoes, 3000));

  return { desenharLista, desenharDuracoes };
}
