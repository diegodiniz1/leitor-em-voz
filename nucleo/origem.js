'use strict';

// Só o próprio leitor fala com o servidor. Sem isto, qualquer site aberto no
// mesmo navegador poderia mandar pedidos para 127.0.0.1 (adicionar livro,
// baixar endereço da rede da pessoa), e um nome de site que aponta para
// 127.0.0.1 leria e apagaria a biblioteca.
//   Host: tem de ser 127.0.0.1 ou localhost, na porta do leitor.
//   Origin: em pedido que muda algo, tem de ser o próprio leitor (o navegador
//   manda Origin nesses pedidos; sem Origin é programa local, como o curl).

const NOMES = ['127.0.0.1', 'localhost'];

function pedidoDeFora(req, porta) {
  const host = String(req.headers.host || '').toLowerCase();
  if (!NOMES.some((n) => host === `${n}:${porta}`)) return 'endereço de fora';
  const origem = req.headers.origin;
  if (!origem || req.method === 'GET' || req.method === 'HEAD') return null;
  if (!NOMES.some((n) => origem.toLowerCase() === `http://${n}:${porta}`)) return 'pedido de outro site';
  return null;
}

module.exports = { pedidoDeFora };
