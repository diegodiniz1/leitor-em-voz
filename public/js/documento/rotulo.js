// Como cada faixa se apresenta. Livro com capítulos e seções (ou partes e
// capítulos) mostra o grupo: "Capítulo 2 · Como funciona" e, abaixo, a seção.
// Livro sem grupos conta as faixas: "3 de 8" (o nome da faixa já diz se é
// capítulo). Nunca "Capítulo 9 de 40" para algo que é seção. O servidor monta
// o mesmo "onde parei" em modulos/biblioteca.js (ondeEm).

export const temGrupos = (doc) => doc.capitulos.some((c) => c.parte);

// Nome que já traz o número ("Seção 2.1 …", "Capítulo 2", "1. A vida …").
export const jaNumerado = (nome) => /^((se[çc][ãa]o|cap[íi]tulo)\s+)?\d+([.:]\d+)*([.:\s]|$)/i.test(nome) || /^cap[íi]tulo\s+[ivxlcdm]+\b/i.test(nome);

// Como se chama o grupo: "Capítulo 2 · …" → capítulo; "LIVRO I: …" → livro;
// grupo que começa com número ("1. AMIGOS…") é parte; outro nome
// ("Posfácios") é tipo à parte e não entra na conta.
function tipoDoGrupo(grupo) {
  const palavra = grupo.split(/\s/)[0].toLowerCase().replace('capitulo', 'capítulo');
  return /^\d/.test(palavra) ? 'parte' : palavra;
}

export function rotulo(doc, i) {
  const c = doc.capitulos[i];
  if (!c) return { nome: '', contexto: '', onde: '' };
  const nome = c.nome || c.titulo;
  const contexto = c.parte || (temGrupos(doc) ? '' : `${i + 1} de ${doc.capitulos.length}`);
  return { nome, contexto, onde: contexto ? `${contexto} · ${nome}` : nome };
}

// "6 capítulos · 40 faixas" ou "8 faixas".
export function resumoFaixas(doc) {
  const n = doc.capitulos.length;
  const faixas = `${n} ${n === 1 ? 'faixa' : 'faixas'}`;
  const grupos = [...new Set(doc.capitulos.map((c) => c.parte).filter(Boolean))];
  if (!grupos.length) return faixas;
  // Conta só os grupos do mesmo tipo do primeiro: "Posfácios" não é uma parte.
  const tipo = tipoDoGrupo(grupos[0]);
  const quantos = grupos.filter((g) => tipoDoGrupo(g) === tipo).length;
  const plural = quantos === 1 ? tipo : tipo === 'capítulo' ? 'capítulos' : `${tipo}s`;
  return `${quantos} ${plural} · ${faixas}`;
}
