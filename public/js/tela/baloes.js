// Balão (popover preso a um botão) e folha (janela no meio da tela).
// Um de cada por vez; clicar fora ou apertar Esc fecha.

import { criar } from '../util.js';

let balao = null;
let folha = null;

function fora(e) {
  if (balao && !balao.el.contains(e.target) && !balao.ancora.contains(e.target)) fecharBalao();
}

export function fecharBalao() {
  if (!balao) return;
  balao.el.remove();
  balao.aoFechar?.();
  balao = null;
  document.removeEventListener('pointerdown', fora, true);
}

// Clicar de novo no mesmo botão fecha o balão.
export function abrirBalao(ancora, conteudo, { aoFechar } = {}) {
  if (balao?.ancora === ancora) {
    fecharBalao();
    return null;
  }
  fecharBalao();
  const el = criar('div', { class: 'balao', role: 'dialog' }, conteudo);
  document.body.append(el);
  // Acima do botão quando cabe; senão abaixo. Refeito quando o conteúdo
  // cresce (a lista de vozes chega depois de o balão abrir).
  const posicionar = () => {
    const r = ancora.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const esquerda = Math.min(innerWidth - b.width - 12, Math.max(12, r.left + r.width / 2 - b.width / 2));
    let topo = r.top - b.height - 10;
    if (topo < 12) topo = Math.max(12, Math.min(innerHeight - b.height - 12, r.bottom + 10));
    el.style.left = `${esquerda}px`;
    el.style.top = `${topo}px`;
  };
  posicionar();
  const vigia = new ResizeObserver(posicionar);
  vigia.observe(el);
  balao = { el, ancora, aoFechar: () => { vigia.disconnect(); aoFechar?.(); } };
  document.addEventListener('pointerdown', fora, true);
  return el;
}

export function fecharFolha() {
  if (!folha) return;
  folha.remove();
  folha = null;
}

export function abrirFolha(titulo, conteudo) {
  fecharFolha();
  fecharBalao();
  const caixa = criar('div', { class: 'folha', role: 'dialog', 'aria-modal': 'true' }, criar('h2', { texto: titulo }), conteudo);
  folha = criar('div', { class: 'folha-fundo', onpointerdown: (e) => { if (e.target === folha) fecharFolha(); } }, caixa);
  document.body.append(folha);
  caixa.querySelector('input, textarea, button')?.focus();
  return { caixa, fechar: fecharFolha };
}

export function algoAberto() {
  return Boolean(balao || folha);
}

export function fecharTudo() {
  fecharBalao();
  fecharFolha();
}

// Pergunta de sim ou não numa folha. Resolve true no "sim".
export function confirmar(titulo, texto, rotuloSim = 'Confirmar') {
  return new Promise((resolve) => {
    let respondeu = false;
    const responder = (v) => {
      respondeu = true;
      fecharFolha();
      resolve(v);
    };
    abrirFolha(titulo, criar('div', {},
      criar('p', { class: 'suave', texto }),
      criar('div', { class: 'pe' },
        criar('button', { class: 'botao', type: 'button', texto: 'Cancelar', onclick: () => responder(false) }),
        criar('button', { class: 'botao principal', type: 'button', texto: rotuloSim, onclick: () => responder(true) }),
      ),
    ));
    const obs = new MutationObserver(() => {
      if (!document.querySelector('.folha-fundo')) {
        obs.disconnect();
        if (!respondeu) resolve(false);
      }
    });
    obs.observe(document.body, { childList: true });
  });
}
