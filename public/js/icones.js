// Ícones em SVG (24×24), desenhados no lugar de [data-icone="nome"].

const P = {
  tocar: 'M8 5v14l11-7z',
  pausar: 'M6 5h4v14H6zm8 0h4v14h-4z',
  anterior: 'M6 6h2v12H6zm3.5 6 8.5 6V6z',
  proximo: 'M16 6h2v12h-2zM6 18l8.5-6L6 6z',
  voltar15: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
  avancar15: 'M12 5V1l5 5-5 5V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z',
  lua: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  microfone: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11z',
  volume: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
  'volume-baixo': 'M18.5 12A4.5 4.5 0 0 0 16 8v8a4.5 4.5 0 0 0 2.5-4zM5 9v6h4l5 5V4L9 9H5z',
  mudo: 'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z',
  voltar: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z',
  lateral: 'M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z',
  capa: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 12.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zm0-5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  texto: 'M4 5h16v2H4zm0 4h16v2H4zm0 4h16v2H4zm0 4h10v2H4z',
  aa: 'M9.6 4 4 19h2.4l1.3-3.6h5.6L14.6 19H17L11.4 4H9.6zm-1.1 9.4L10.5 8l2 5.4h-4zM19 9c-1.7 0-2.8.8-3.2 2l1.7.6c.2-.6.7-.9 1.4-.9.9 0 1.4.5 1.4 1.3v.3c-.4-.2-1-.3-1.6-.3-1.7 0-2.9.9-2.9 2.4S17 17 18.4 17c.9 0 1.6-.4 2-.9V17H22v-4.9C22 10.2 20.8 9 19 9zm-.3 6.4c-.7 0-1.1-.3-1.1-.9s.5-1 1.3-1c.5 0 1 .1 1.3.3-.1.9-.7 1.6-1.5 1.6z',
  tema: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18V4a8 8 0 0 1 0 16z',
  mais: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
  fone: 'M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h2v-8H5v-1a7 7 0 0 1 14 0v1h-2v8h2a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9z',
  livro: 'M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
  alvo: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 3h-2.1A7 7 0 0 0 13 5.1V3h-2v2.1A7 7 0 0 0 5.1 11H3v2h2.1a7 7 0 0 0 5.9 5.9V21h2v-2.1a7 7 0 0 0 5.9-5.9H21v-2zm-9 6a5 5 0 1 1 0-10 5 5 0 0 1 0 10z',
  arquivo: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 7V3.5L18.5 9H13z',
  link: 'M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8v2zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z',
  colar: 'M19 2h-4.2a3 3 0 0 0-5.6 0H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm7 18H5V4h2v3h10V4h2v16z',
  pontos: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  girando: 'M12 4V2A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8z',
  lupa: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  bandeira:'M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z',
  marcacoes: 'M17 3H7a2 2 0 0 0-2 2v16l7-3 7 3V5a2 2 0 0 0-2-2z',
  nota: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  baixar: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
  lixo: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  fechar: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
};

export function svg(nome) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[nome] || ''}"/></svg>`;
}

export function aplicarIcones(raiz = document) {
  for (const el of raiz.querySelectorAll('[data-icone]')) {
    if (el.dataset.desenhado === el.dataset.icone) continue;
    // Botão com texto ao lado: o ícone entra antes do texto, sem apagar nada.
    const alvo = el.children.length || el.textContent.trim() ? null : el;
    if (alvo) alvo.innerHTML = svg(el.dataset.icone);
    else el.insertAdjacentHTML('afterbegin', svg(el.dataset.icone));
    el.dataset.desenhado = el.dataset.icone;
  }
}

export function trocarIcone(el, nome) {
  el.dataset.icone = nome;
  el.innerHTML = svg(nome);
  el.dataset.desenhado = nome;
}
