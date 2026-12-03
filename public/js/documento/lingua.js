// Língua do livro pelas palavras mais comuns do texto: "the", "and", "was" no
// inglês; "que", "não", "uma" no português. Vale para qualquer formato (PDF,
// página da web, Markdown), sem depender do que o arquivo declara.

const PALAVRAS = {
  en: ['the', 'and', 'of', 'to', 'was', 'that', 'with', 'his', 'he', 'her', 'it', 'is', 'you', 'for', 'had', 'not', 'but', 'they', 'were', 'have'],
  pt: ['de', 'que', 'não', 'do', 'da', 'em', 'um', 'uma', 'para', 'com', 'os', 'ele', 'ela', 'mas', 'se', 'na', 'por', 'foi', 'era', 'dos', 'das', 'como'],
};
const MINIMO = 30; // palavras comuns contadas antes de decidir

// 'en', 'pt' ou null (texto curto ou sem nenhuma das duas).
export function linguaDoTexto(texto) {
  const conta = { en: 0, pt: 0 };
  const sets = Object.fromEntries(Object.entries(PALAVRAS).map(([l, ps]) => [l, new Set(ps)]));
  for (const p of String(texto).toLowerCase().match(/[\p{L}]+/gu) || []) {
    for (const l of Object.keys(conta)) if (sets[l].has(p)) conta[l]++;
  }
  if (conta.en + conta.pt < MINIMO) return null;
  return conta.en > conta.pt * 2 ? 'en' : conta.pt > conta.en * 2 ? 'pt' : null;
}

// Junta texto dos capítulos a partir de `cap` até ter o bastante para decidir
// (a primeira faixa pode ser só a capa ou o título).
export async function linguaDoDocumento(doc, cap = 0, primeiro = null) {
  let texto = '';
  for (let i = cap; i < Math.min(doc.capitulos.length, cap + 4); i++) {
    const dados = i === cap && primeiro ? primeiro : await doc.carregar(i).catch(() => null);
    texto += ' ' + (dados?.frases || []).slice(0, 200).map((f) => f.fala).join(' ');
    const l = linguaDoTexto(texto);
    if (l) return l;
    if (texto.length > 20000) break;
  }
  return null;
}
