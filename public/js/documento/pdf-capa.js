// Capa de um PDF na biblioteca: a página da capa desenhada como imagem, na
// primeira vez que o livro abre, e guardada no servidor como a capa dos
// livros da web. A página da capa é a do item "Capa" do sumário; sem ele, a
// primeira página que não esteja em branco (até a terceira).

import { api } from '../api.js';

const LARGURA = 480;

async function paginaDaCapa(pdf) {
  const sumario = await pdf.getOutline().catch(() => null);
  const item = (sumario || []).find((it) => /^capa$/i.test(String(it.title || '').trim()));
  if (!item) return null;
  try {
    const d = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
    return (typeof d[0] === 'number' ? d[0] : await pdf.getPageIndex(d[0])) + 1;
  } catch {
    return null;
  }
}

async function desenhar(pdf, num) {
  const page = await pdf.getPage(num);
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: LARGURA / vp1.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  await page.render({ canvas, viewport: vp }).promise;
  page.cleanup();
  return canvas;
}

// Página quase toda de uma cor só (folha em branco) não serve de capa.
function emBranco(canvas) {
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let diferentes = 0;
  const passo = 4 * 37;
  for (let i = 0; i < data.length; i += passo) {
    if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 40) diferentes++;
  }
  return diferentes < (data.length / passo) * 0.02;
}

export async function guardarCapa(pdf, info) {
  if (info.capa) return;
  try {
    const marcada = await paginaDaCapa(pdf);
    const candidatas = marcada ? [marcada] : [1, 2, 3].filter((n) => n <= pdf.numPages);
    for (const num of candidatas) {
      const canvas = await desenhar(pdf, num);
      if (!marcada && emBranco(canvas)) continue;
      const imagem = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
      const { capa } = await api.post(`/api/docs/${info.id}/capa`, imagem);
      info.capa = capa;
      return;
    }
  } catch { /* sem capa: fica a desenhada com o título */ }
}
