// Uma voz por língua: o livro em inglês toca com a voz de inglês, o resto com
// a de português. A voz escolhida no balão vale para a língua do livro aberto.

import { pref, mudarPref } from '../prefs.js';
import { linguaDoDocumento } from '../documento/lingua.js';
import { vozes } from '../tela/painel-voz.js';

const CHAVE = { en: 'vozIngles', pt: 'voz' };
export const chaveDaVoz = (lingua) => CHAVE[lingua] || 'voz';

// Chamado ao abrir o livro, depois de o motor carregar o capítulo do ponto.
export async function aplicarVozDoLivro(motor) {
  const s = motor.estado;
  const doc = s.doc;
  if (!doc) return;
  doc.lingua ??= await linguaDoDocumento(doc, Math.max(0, s.cap), s.dados);
  if (s.doc !== doc) return; // trocou de livro enquanto lia
  const voz = pref(chaveDaVoz(doc.lingua));
  // Voz escolhida que não existe nesta máquina (Kokoro ainda não baixado, voz
  // do Windows no Mac): toca com a melhor instalada da língua, sem trocar a
  // escolha gravada.
  const lista = await vozes().catch(() => []);
  if (s.doc !== doc) return;
  const existe = !lista.length || lista.some((v) => v.id === voz);
  const usar = existe ? voz : melhorVoz(lista, doc.lingua === 'en' ? 'en' : 'pt');
  if (usar) motor.definirVoz(usar);
}

// Ordem das vozes sem a escolhida: as sem internet primeiro.
const ORDEM_MOTOR = { kokoro: 0, local: 1, sapiNatural: 2, mac: 3, edge: 4, sapi: 5 };
function melhorVoz(lista, lingua) {
  const daLingua = lista.filter((v) => String(v.idioma).toLowerCase().startsWith(lingua) && !/Multilingual|multilíngue/i.test(v.nome));
  const rank = (v) => ORDEM_MOTOR[v.motor === 'sapi' && /sem internet/.test(v.nome) ? 'sapiNatural' : v.motor] ?? 9;
  // Português do Brasil antes de Portugal; inglês americano antes do britânico.
  const regiao = (v) => (/^(pt-BR|en-US)$/i.test(v.idioma) ? 0 : 1);
  daLingua.sort((a, b) => rank(a) - rank(b) || regiao(a) - regiao(b));
  return daLingua[0]?.id || null;
}

export function escolherVoz(motor, id) {
  motor.definirVoz(id);
  mudarPref(chaveDaVoz(motor.estado.doc?.lingua), id);
}
