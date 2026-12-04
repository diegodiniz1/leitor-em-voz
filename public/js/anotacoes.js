// Marcadores e destaques do livro aberto. A tela muda na hora e o servidor
// grava por trás (modulos/anotacoes.js); se ele recusar, a mudança se desfaz.
// Evento 'mudou' (detail: id do documento) a cada mudança.

import { api } from './api.js';
import { aviso } from './util.js';

export const CORES = ['amarelo', 'verde', 'azul', 'rosa'];
export const eventos = new EventTarget();
const porDoc = new Map();

const avisar = (docId) => eventos.dispatchEvent(new CustomEvent('mudou', { detail: docId }));
const naOrdem = (a, b) => a.cap - b.cap || a.ini - b.ini || a.quando - b.quando;
const novoId = () => (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9]/g, '').slice(0, 16);

export async function carregarAnotacoes(docId) {
  try {
    const { itens } = await api.get(`/api/docs/${docId}/anotacoes`);
    porDoc.set(docId, itens);
  } catch (err) {
    porDoc.set(docId, porDoc.get(docId) || []);
    aviso(`Não consegui ler as marcações: ${err.message}`, { erro: true });
  }
  avisar(docId);
}

export const anotacoes = (docId) => porDoc.get(docId) || [];
export const doCapitulo = (docId, cap) => anotacoes(docId).filter((a) => a.cap === cap);
export const marcadorEm = (docId, cap, frase) => anotacoes(docId).find((a) => a.tipo === 'marcador' && a.cap === cap && a.ini === frase);

export function criarAnotacao(docId, campos) {
  const item = { id: novoId(), nota: '', quando: Date.now(), ...campos };
  porDoc.set(docId, [...anotacoes(docId), item].sort(naOrdem));
  avisar(docId);
  api.post(`/api/docs/${docId}/anotacoes`, item).then((salvo) => {
    // Página com versão antiga do livro: o servidor devolve o lugar na versão atual.
    porDoc.set(docId, anotacoes(docId).map((a) => (a.id === item.id ? salvo : a)).sort(naOrdem));
    avisar(docId);
  }).catch((err) => {
    porDoc.set(docId, anotacoes(docId).filter((a) => a.id !== item.id));
    avisar(docId);
    aviso(`Não salvei: ${err.message}`, { erro: true });
  });
  return item;
}

export function mudarAnotacao(docId, id, campos) {
  const antes = anotacoes(docId).find((a) => a.id === id);
  if (!antes) return;
  porDoc.set(docId, anotacoes(docId).map((a) => (a.id === id ? { ...a, ...campos } : a)));
  avisar(docId);
  api.patch(`/api/docs/${docId}/anotacoes/${id}`, campos).catch((err) => {
    porDoc.set(docId, anotacoes(docId).map((a) => (a.id === id ? antes : a)));
    avisar(docId);
    aviso(`Não salvei: ${err.message}`, { erro: true });
  });
}

// Desfazer o apagar: a mesma marcação volta, com o mesmo id, nota e cor.
export function restaurarAnotacao(docId, item) {
  porDoc.set(docId, [...anotacoes(docId).filter((a) => a.id !== item.id), item].sort(naOrdem));
  avisar(docId);
  api.post(`/api/docs/${docId}/anotacoes`, item).catch((err) => {
    porDoc.set(docId, anotacoes(docId).filter((a) => a.id !== item.id));
    avisar(docId);
    aviso(`Não trouxe de volta: ${err.message}`, { erro: true });
  });
}

export function apagarAnotacao(docId, id) {
  const antes = anotacoes(docId);
  porDoc.set(docId, antes.filter((a) => a.id !== id));
  avisar(docId);
  api.del(`/api/docs/${docId}/anotacoes/${id}`).catch((err) => {
    porDoc.set(docId, antes);
    avisar(docId);
    aviso(`Não apaguei: ${err.message}`, { erro: true });
  });
}
