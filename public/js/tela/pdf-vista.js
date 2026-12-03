// PDF na tela: as páginas do capítulo que está tocando, desenhadas só quando
// chegam perto da vista, com a frase lida destacada em cima da página (pela
// camada de texto do pdf.js).

import * as pdfjs from '/vendor/pdfjs/build/pdf.mjs';
import { $, criar } from '../util.js';
import { ligarAcompanhar } from './acompanhar.js';

export function ligarPdfVista(motor) {
  const s = motor.estado;
  const rolagem = $('palco-pdf');
  const caixa = $('pdf-paginas');
  let desenhado = null;
  let paginas = new Map(); // num → { el, desenhada, divs }
  let marcados = []; // divs com destaque, para desfazer
  let observador = null;

  // Pedaço de texto onde começa a frase em destaque.
  const primeiroMarcado = () => (marcados[0]?.isConnected ? marcados[0] : null);
  function rolarAte(el, suave) {
    const r = el.getBoundingClientRect();
    const rr = rolagem.getBoundingClientRect();
    rolagem.scrollBy({ top: r.top - rr.top - rr.height * 0.35, behavior: suave ? 'smooth' : 'auto' });
  }
  const acompanhar = ligarAcompanhar({
    rolagem,
    naVista: () => {
      const el = primeiroMarcado();
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const rr = rolagem.getBoundingClientRect();
      return r.bottom > rr.top + 40 && r.top < rr.bottom - 40;
    },
    // Página da frase ainda não desenhada: destacar desenha e rola até ela.
    irAte: () => { const el = primeiroMarcado(); if (el) rolarAte(el, true); else desenhar().then(destacar); },
  });

  function escala(page) {
    const vp = page.getViewport({ scale: 1 });
    const largura = Math.min(Math.max(320, rolagem.clientWidth - 48), 1000);
    return largura / vp.width;
  }

  async function desenharPagina(num) {
    const reg = paginas.get(num);
    if (!reg || reg.desenhada) return reg?.pronta;
    reg.desenhada = true;
    reg.pronta = (async () => {
      const p = await s.doc.pagina(num);
      const sc = escala(p.page);
      const vp = p.page.getViewport({ scale: sc });
      reg.el.style.width = `${vp.width}px`;
      reg.el.style.height = `${vp.height}px`;
      reg.el.style.setProperty('--scale-factor', sc);
      reg.el.style.setProperty('--total-scale-factor', sc);
      reg.el.style.setProperty('--user-unit', 1);
      const dpr = Math.min(2, devicePixelRatio || 1);
      const canvas = criar('canvas', { class: 'pdf-canvas' });
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = `${vp.width}px`;
      canvas.style.height = `${vp.height}px`;
      const camada = criar('div', { class: 'textLayer' });
      reg.el.replaceChildren(canvas, camada);
      await p.page.render({ canvas, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
      const tl = new pdfjs.TextLayer({ textContentSource: p.conteudo, container: camada, viewport: vp });
      await tl.render();
      reg.divs = tl.textDivs;
      reg.divs.forEach((d, k) => { d.dataset.k = k; });
      reg.itens = p.itens;
      reg.textos = tl.textContentItemsStr;
      if (s.dados?.frases[s.frase]?.pagina === num) destacar();
    })();
    return reg.pronta;
  }

  // Quem chama no meio da montagem espera a mesma montagem terminar: sem isso,
  // o destaque procurava a página numa lista ainda vazia e nada se acendia
  // quando a primeira frase não estava na primeira página.
  function desenhar() {
    // Vista escondida (o PDF está no modo texto) não monta nem desenha página.
    if (!s.dados || s.doc?.tipo !== 'pdf' || rolagem.hidden) return Promise.resolve();
    if (desenhado?.doc === s.doc && desenhado?.cap === s.cap) return desenhado.pronto;
    desenhado = { doc: s.doc, cap: s.cap };
    desenhado.pronto = montar();
    return desenhado.pronto;
  }

  async function montar() {
    observador?.disconnect();
    paginas = new Map();
    marcados = [];
    const [ini, fim] = s.dados.paginas;
    const primeira = await s.doc.pagina(ini);
    const vp = primeira.page.getViewport({ scale: escala(primeira.page) });
    const elementos = [];
    for (let num = ini; num <= fim; num++) {
      const el = criar('div', { class: 'pagina', 'data-num': num, style: { width: `${vp.width}px`, height: `${vp.height}px` } },
        criar('span', { class: 'pagina-num', texto: `página ${num}` }));
      paginas.set(num, { el, desenhada: false });
      elementos.push(el);
    }
    caixa.replaceChildren(...elementos);
    rolagem.scrollTop = 0;
    acompanhar.seguir();
    observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) if (e.isIntersecting) desenharPagina(Number(e.target.dataset.num));
    }, { root: rolagem, rootMargin: '900px 0px' });
    for (const el of elementos) observador.observe(el);
  }

  function limpar() {
    for (const d of marcados) {
      d.classList.remove('lendo');
      if (d.dataset.original !== undefined) {
        d.textContent = d.dataset.original;
        delete d.dataset.original;
      }
    }
    marcados = [];
  }

  async function destacar() {
    const f = s.dados?.frases[s.frase];
    if (!f || s.doc?.tipo !== 'pdf' || rolagem.hidden) return;
    const reg = paginas.get(f.pagina);
    if (!reg) return;
    if (!reg.divs) {
      await desenharPagina(f.pagina);
      return; // desenharPagina chama destacar de novo quando termina
    }
    limpar();
    let primeiro = null;
    reg.itens.forEach((it, k) => {
      if (it.fim <= f.ini || it.ini >= f.fim) return;
      const d = reg.divs[k];
      if (!d || !reg.textos[k]) return;
      if (it.ini >= f.ini && it.fim <= f.fim) {
        d.classList.add('lendo');
      } else {
        // Pedaço com só uma parte na frase: destaca só aquela parte.
        const orig = reg.textos[k];
        const a = Math.max(f.ini, it.ini) - it.ini;
        const b = Math.min(f.fim, it.fim) - it.ini;
        d.dataset.original = orig;
        d.replaceChildren(orig.slice(0, a), criar('span', { class: 'lendo-parte', texto: orig.slice(a, b) }), orig.slice(b));
      }
      marcados.push(d);
      primeiro ??= d;
    });
    if (primeiro && !acompanhar.solto && !rolagem.hidden) {
      const r = primeiro.getBoundingClientRect();
      const rr = rolagem.getBoundingClientRect();
      if (r.top < rr.top + 60 || r.bottom > rr.top + rr.height * 0.7) {
        rolarAte(primeiro, Math.abs(r.top - rr.top) < rr.height * 1.5);
      }
    }
    acompanhar.atualizar();
  }

  // Clicar num pedaço de texto começa a tocar daquela frase.
  caixa.addEventListener('click', (e) => {
    const div = e.target.closest('.textLayer > span, .textLayer span[data-k]');
    const pag = e.target.closest('.pagina');
    if (!div || !pag || String(getSelection()).length) return;
    const num = Number(pag.dataset.num);
    const reg = paginas.get(num);
    const it = reg?.itens?.[Number(div.dataset.k)];
    if (!it) return;
    const i = s.dados.frases.findIndex((f) => f.pagina === num && f.fim > it.ini);
    if (i >= 0) {
      acompanhar.seguir();
      motor.tocarEm(s.cap, i);
    }
  });

  motor.eventos.addEventListener('capitulo', desenhar);
  motor.eventos.addEventListener('frase', async () => { await desenhar(); destacar(); });

  return {
    centralizar() { acompanhar.seguir(); desenhar().then(destacar); },
    voltar: () => acompanhar.voltar(),
  };
}
