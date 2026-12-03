'use strict';

// Onde parei, depois de reimportar. O ponto salvo é (capítulo, frase) pelo
// número; se o site ganhou um capítulo ou mudou um parágrafo, o número passa a
// apontar para outro lugar. Aqui a frase é achada pelo texto: no capítulo de
// mesmo título (o mais perto do antigo), senão em qualquer capítulo.
// As frases são divididas pela mesma peça da tela (public/js/frases.js).

const fs = require('node:fs');
const path = require('node:path');

// O package.json do projeto é CommonJS, então o frases.js (módulo da tela, sem
// import de outros arquivos) entra pelo conteúdo, como módulo.
let modulo = null;
function frasesJs() {
  if (!modulo) {
    const codigo = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'frases.js'), 'utf8');
    modulo = import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`);
  }
  return modulo;
}

// Mesma regra de public/js/documento/livro.js: código e figura não são falados.
async function falasDoCapitulo(cap) {
  const { dividir, paraFala } = await frasesJs();
  const falas = [];
  for (const b of cap.blocos) {
    if (b.tipo === 'codigo' || b.tipo === 'figura' || !b.texto) continue;
    for (const parte of dividir(b.texto)) {
      const fala = paraFala(parte.texto);
      if (fala) falas.push(fala);
    }
  }
  return falas;
}

function maisPerto(indices, alvo) {
  return indices.reduce((a, b) => (Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a));
}

async function remapear(velho, novo, pos) {
  const capVelho = velho.capitulos[pos.cap];
  if (!capVelho) return { cap: 0, frase: 0 };
  const falasVelhas = await falasDoCapitulo(capVelho);
  const alvo = falasVelhas[Math.min(pos.frase, falasVelhas.length - 1)];

  const mesmoTitulo = novo.capitulos.map((c, i) => (c.titulo === capVelho.titulo ? i : -1)).filter((i) => i >= 0);
  const ordem = mesmoTitulo.length
    ? [maisPerto(mesmoTitulo, pos.cap)]
    : novo.capitulos.map((_, i) => i).sort((a, b) => Math.abs(a - pos.cap) - Math.abs(b - pos.cap));

  for (const i of ordem) {
    const falas = await falasDoCapitulo(novo.capitulos[i]);
    const achadas = falas.map((f, k) => (f === alvo ? k : -1)).filter((k) => k >= 0);
    if (achadas.length) return { cap: i, frase: maisPerto(achadas, pos.frase), achou: true };
  }
  // Frase reescrita no site: mesmo capítulo, mesma proporção do caminho.
  const cap = ordem[0] ?? 0;
  const falas = await falasDoCapitulo(novo.capitulos[cap]);
  const frase = Math.round((pos.frase / Math.max(1, falasVelhas.length)) * falas.length);
  return { cap, frase: Math.min(frase, Math.max(0, falas.length - 1)), achou: false };
}

module.exports = { remapear };
