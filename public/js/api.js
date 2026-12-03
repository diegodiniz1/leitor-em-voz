// Conversa com o servidor do leitor. Erro do servidor vira Error com a
// mensagem em português que ele mandou.

async function pedir(metodo, caminho, corpo, extra = {}) {
  const opcoes = { method: metodo, headers: {}, ...extra };
  if (corpo !== undefined) {
    if (corpo instanceof Blob || corpo instanceof ArrayBuffer) {
      opcoes.body = corpo;
    } else {
      opcoes.headers['Content-Type'] = 'application/json';
      opcoes.body = JSON.stringify(corpo);
    }
  }
  const resp = await fetch(caminho, opcoes);
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(dados.erro || `o servidor respondeu ${resp.status}`);
  return dados;
}

export const api = {
  get: (c, extra) => pedir('GET', c, undefined, extra),
  post: (c, corpo, extra) => pedir('POST', c, corpo, extra),
  put: (c, corpo) => pedir('PUT', c, corpo),
  patch: (c, corpo) => pedir('PATCH', c, corpo),
  del: (c) => pedir('DELETE', c),
};
