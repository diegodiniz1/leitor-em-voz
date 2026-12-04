// Texto do capítulo que está tocando, com a frase atual em destaque. A tela
// acompanha a leitura sozinha; se a pessoa rolar para ler outra parte, ela
// para de acompanhar até a pessoa pedir (regras em acompanhar.js).

import { $, criar } from '../util.js';
import { ligarAcompanhar } from './acompanhar.js';
import { eventos as anotacoes } from '../anotacoes.js';
import { criarPintor } from './anotacoes/pintar.js';
import { ligarSelecao } from './anotacoes/selecao.js';
import { ligarFiguraNaLeitura } from './figura-na-leitura.js';

const TAG_TITULO = { 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6' };

// O SVG já chega limpo do servidor (sem script, evento nem link para fora).
// A imagem vem embutida no livro (data:), então abre sem internet.
function figura(b) {
  const el = criar('figure', { class: 'bloco figura', role: 'img', 'aria-label': b.alt || undefined });
  if (b.svg) el.innerHTML = b.svg;
  else if (b.src) el.append(criar('img', { src: b.src, alt: b.alt || '', loading: 'lazy', decoding: 'async' }));
  return el;
}

export function ligarTexto(motor) {
  const s = motor.estado;
  const rolagem = $('palco-texto');
  const artigo = $('texto');
  let spans = [];
  let desenhado = null; // { doc, cap }
  let marcada = null;
  const acompanhar = ligarAcompanhar({
    rolagem,
    naVista: () => Boolean(marcada && visivel(marcada)),
    irAte: () => marcada?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  });

  function desenhar() {
    // Livro e PDF: os dois chegam em parágrafos (blocos) com as frases dentro.
    if (!s.dados?.blocos) return;
    if (desenhado?.doc === s.doc && desenhado?.cap === s.cap) return;
    desenhado = { doc: s.doc, cap: s.cap };
    const { blocos, frases } = s.dados;
    spans = new Array(frases.length);
    const porBloco = new Map();
    frases.forEach((f, i) => {
      if (!porBloco.has(f.bloco)) porBloco.set(f.bloco, []);
      porBloco.get(f.bloco).push(i);
    });
    const elementos = blocos.map((b, bi) => {
      if (b.tipo === 'figura') return figura(b);
      const tag = b.tipo === 'titulo' ? TAG_TITULO[Math.min(6, Math.max(2, b.nivel))] : b.tipo === 'p' ? 'p' : b.tipo === 'codigo' ? 'pre' : 'div';
      const el = criar(tag, { class: `bloco ${b.tipo}` });
      const indices = porBloco.get(bi);
      if (!indices) {
        el.textContent = b.texto;
        return el;
      }
      for (const i of indices) {
        const sp = criar('span', { class: 'fr', 'data-i': i, texto: frases[i].texto });
        spans[i] = sp;
        el.append(sp);
      }
      return el;
    });
    const fim = criar('nav', { class: 'fim-capitulo' },
      s.cap > 0 ? criar('button', { class: 'botao', type: 'button', texto: '← Faixa anterior', onclick: () => motor.tocarEm(s.cap - 1, 0, { tocar: s.tocando }) }) : criar('span'),
      s.cap + 1 < s.doc.capitulos.length ? criar('button', { class: 'botao principal', type: 'button', texto: 'Próxima faixa →', onclick: () => motor.tocarEm(s.cap + 1, 0, { tocar: s.tocando }) }) : criar('span', { class: 'suave', texto: 'Fim do livro' }),
    );
    artigo.replaceChildren(...elementos, fim);
    pintar();
    marcada = null;
    rolagem.scrollTop = 0;
    acompanhar.seguir();
  }

  function visivel(el) {
    const r = el.getBoundingClientRect();
    const rr = rolagem.getBoundingClientRect();
    return r.bottom > rr.top + 40 && r.top < rr.bottom - 40;
  }

  function destacar() {
    const sp = spans[s.frase];
    if (marcada && marcada !== sp) marcada.classList.remove('lendo');
    if (!sp) return;
    sp.classList.add('lendo');
    marcada = sp;
    // Figura em foco: a tela fica nela enquanto a voz segue.
    if (!figuraEmFoco.cuidar() && !acompanhar.solto && !rolagem.hidden) {
      if (!visivel(sp) || sp.getBoundingClientRect().top > rolagem.getBoundingClientRect().top + rolagem.clientHeight * 0.6) {
        sp.scrollIntoView({ block: 'center', behavior: visivel(sp) ? 'smooth' : 'auto' });
      }
    }
    acompanhar.atualizar();
  }

  // Clicar numa frase começa a tocar dali (se nada estiver selecionado). O
  // clique espera um instante: o duplo clique (escolher a palavra para ver o
  // significado) não pode pular o áudio para a frase.
  let cliqueEsperando = null;
  artigo.addEventListener('click', (e) => {
    clearTimeout(cliqueEsperando);
    const sp = e.target.closest('.fr');
    if (!sp || e.detail > 1) return;
    cliqueEsperando = setTimeout(() => {
      if (String(getSelection()).length) return;
      acompanhar.seguir();
      motor.tocarEm(s.cap, Number(sp.dataset.i));
    }, 260);
  });

  // Marcadores e destaques (tela/anotacoes/).
  const pintor = criarPintor();
  function pintar() {
    if (desenhado?.doc === s.doc && desenhado?.cap === s.cap) pintor.pintar(spans, s.doc?.info.id, s.cap);
  }
  anotacoes.addEventListener('mudou', (e) => { if (e.detail === s.doc?.info.id) pintar(); });
  ligarSelecao(motor, { artigo, rolagem, spans: () => spans });
  const figuraEmFoco = ligarFiguraNaLeitura(motor, {
    artigo,
    rolagem,
    solto: () => acompanhar.solto,
    voltarAoDestaque: () => marcada?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  });

  motor.eventos.addEventListener('capitulo', desenhar);
  motor.eventos.addEventListener('frase', () => { desenhar(); destacar(); });

  return {
    desenhar,
    centralizar() { acompanhar.seguir(); destacar(); },
    voltar: () => acompanhar.voltar(),
    esquecer() { desenhado = null; },
  };
}
