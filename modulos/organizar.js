'use strict';

// Informações de organização de um documento da biblioteca, editadas na tela
// ("Editar informações") e usadas nos filtros:
//   titulo        nome na biblioteca
//   autor         vem da página ou do PDF; pode ser corrigido
//   serie         nome da série ("Stormlight"); serieNumero, a ordem nela
//   estantes      coleções que a pessoa cria ("Ficção", "Negócios"); várias por livro
// Só entra o que veio no pedido; campo vazio apaga.

const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function aplicarCampos(doc, novo) {
  if ('titulo' in novo && texto(novo.titulo, 160)) doc.titulo = texto(novo.titulo, 160);
  if ('autor' in novo) {
    const autor = texto(novo.autor, 80);
    if (autor) doc.autor = autor;
    else delete doc.autor;
  }
  if ('serie' in novo) {
    const serie = texto(novo.serie, 80);
    if (serie) doc.serie = serie;
    else { delete doc.serie; delete doc.serieNumero; }
  }
  if ('serieNumero' in novo) {
    const n = Number(String(novo.serieNumero).replace(',', '.'));
    if (doc.serie && Number.isFinite(n) && n > 0) doc.serieNumero = n;
    else delete doc.serieNumero;
  }
  if ('estantes' in novo) {
    const lista = Array.isArray(novo.estantes) ? novo.estantes : String(novo.estantes || '').split(',');
    const estantes = [...new Set(lista.map((e) => texto(e, 40)).filter(Boolean))].slice(0, 20);
    if (estantes.length) doc.estantes = estantes;
    else delete doc.estantes;
  }
}

module.exports = { aplicarCampos };
