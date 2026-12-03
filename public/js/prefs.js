// Preferências (tema, letra, voz, velocidade...). Vivem no servidor; a tela
// aplica na hora e grava por trás, esperando o controle parar de mexer.

import { api } from './api.js';
import { esperarParar } from './util.js';

const ouvintes = new Set();
let prefs = {};
let pendentes = {};

const gravar = esperarParar(() => {
  const corpo = pendentes;
  pendentes = {};
  api.put('/api/preferencias', corpo).catch(() => {});
}, 400);

export function aplicarAparencia() {
  const raiz = document.documentElement.style;
  document.body.dataset.tema = prefs.tema;
  raiz.setProperty('--tamanho-texto', `${prefs.tamanho}px`);
  raiz.setProperty('--largura-texto', `${prefs.largura}ch`);
  raiz.setProperty('--entrelinha', prefs.entrelinha);
  raiz.setProperty('--fonte-texto', prefs.fonte === 'sem-serifa' ? 'var(--fonte-sem-serifa)' : 'var(--fonte-serifa)');
}

export async function carregarPrefs() {
  prefs = await api.get('/api/preferencias');
  aplicarAparencia();
  return prefs;
}

export const pref = (k) => prefs[k];

export function mudarPref(k, v) {
  if (prefs[k] === v) return;
  prefs[k] = v;
  pendentes[k] = v;
  aplicarAparencia();
  gravar();
  for (const fn of ouvintes) fn(k, v);
}

export function aoMudarPref(fn) {
  ouvintes.add(fn);
}
