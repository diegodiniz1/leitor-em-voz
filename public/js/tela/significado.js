// Balão com o significado de uma palavra do livro: as classes (substantivo,
// verbo...), as definições e um exemplo. Em inglês vem do WordNet, sem
// internet; em português, do Wikcionário (modulos/dicionario/).

import { criar } from '../util.js';
import { api } from '../api.js';
import { abrirBalao } from './baloes.js';

// Só palavra solta: letras, hífen e apóstrofo, sem espaço.
export function palavraSolta(texto) {
  const t = String(texto).trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  return /^[\p{L}][\p{L}'’-]{0,39}$/u.test(t) ? t : '';
}

// O balão precisa de um elemento de âncora: um quadrado invisível no lugar
// da seleção, que sai quando o balão fecha.
function ancoraEm(rect) {
  const el = criar('div', { class: 'ancora-selecao', style: { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` } });
  document.body.append(el);
  return el;
}

function desenhar(r) {
  const corpo = criar('div', { class: 'significado-corpo' });
  for (const c of r.classes) {
    corpo.append(
      criar('div', { class: 'rotulo significado-classe', texto: c.forma && c.forma !== r.palavra ? `${c.classe} · ${c.forma}` : c.classe }),
      criar('ol', {}, ...c.defs.map((d) => criar('li', {}, d.texto, d.exemplo ? criar('span', { class: 'exemplo', texto: `“${d.exemplo}”` }) : null))),
    );
  }
  return corpo;
}

export async function abrirSignificado(rect, palavra, lingua) {
  const ancora = ancoraEm(rect);
  const titulo = criar('div', { class: 'significado-palavra' }, palavra, criar('small', { texto: lingua === 'en' ? 'inglês' : 'português' }));
  const corpo = criar('p', { class: 'suave', texto: lingua === 'en' ? 'Procurando…' : 'Procurando no Wikcionário…' });
  const fonte = criar('div', { class: 'significado-fonte' });
  const raiz = criar('div', { class: 'significado', role: 'dialog', 'aria-label': `Significado de ${palavra}` }, titulo, corpo, fonte);
  if (!abrirBalao(ancora, raiz, { aoFechar: () => ancora.remove() })) {
    ancora.remove();
    return;
  }
  try {
    const r = await api.get(`/api/significado?palavra=${encodeURIComponent(palavra)}&lingua=${lingua}`);
    corpo.replaceWith(desenhar(r));
    fonte.textContent = `Fonte: ${r.fonte}`;
  } catch (err) {
    corpo.textContent = err.message;
  }
}
