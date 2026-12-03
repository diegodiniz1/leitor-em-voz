// Documento "livro": vem do servidor já em capítulos e blocos (página da web,
// TXT, texto colado). Cada capítulo vira frases e trechos na primeira vez que
// é aberto.

import { dividir, paraFala, emTrechos, numerar } from '../frases.js';

function prepararCapitulo(cap) {
  const frases = [];
  cap.blocos.forEach((b, bi) => {
    // Código e figura aparecem na tela, mas a voz pula (da figura ela lê só a legenda).
    if (b.tipo === 'codigo' || b.tipo === 'figura' || !b.texto) return;
    const titulo = b.tipo === 'titulo';
    for (const parte of dividir(b.texto)) {
      let fala = paraFala(parte.texto);
      if (!fala) continue;
      // Título sem pontuação final ganha um ponto: a voz faz a pausa dele.
      if (titulo && !/[.!?:…]$/.test(fala)) fala += '.';
      frases.push({ texto: parte.texto, fala, bloco: bi, grupo: bi, titulo });
    }
  });
  const chars = numerar(frases);
  return { titulo: cap.titulo, blocos: cap.blocos, frases, trechos: emTrechos(frases), chars };
}

export async function abrirLivro(info) {
  const resp = await fetch(`/api/docs/${info.id}/livro`);
  if (!resp.ok) throw new Error('não achei o texto deste livro no disco');
  const livro = await resp.json();
  const preparados = new Map();
  return {
    info,
    tipo: 'livro',
    titulo: info.titulo,
    // Tamanho de cada capítulo (caracteres) para estimar a duração antes de abrir.
    capitulos: livro.capitulos.map((c) => ({
      titulo: c.titulo,
      parte: c.parte, // capítulo ou parte a que a faixa pertence (documento/rotulo.js)
      nome: c.nome,
      chars: c.blocos.reduce((s, b) => s + (b.texto || '').length + 1, 0),
    })),
    async carregar(i) {
      if (!preparados.has(i)) {
        const p = prepararCapitulo(livro.capitulos[i]);
        preparados.set(i, p);
        this.capitulos[i].chars = p.chars; // agora exato
      }
      return preparados.get(i);
    },
    fechar() {},
  };
}
