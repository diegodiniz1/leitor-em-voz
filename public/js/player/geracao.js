// Onde o Kokoro gera a fala: na placa de vídeo (pela página, WebGPU) ou no
// processador (pelo servidor). A escolha fica na preferência `geracao`:
//   auto         placa, a não ser que outro programa esteja usando a placa
//                (o servidor lê o uso pelo nvidia-smi: GET /api/placa)
//   placa        sempre a placa
//   processador  sempre o processador
// Trocar vale na hora, com o livro tocando: a próxima frase já sai do outro
// lado. Evento 'mudou' a cada troca de onde está gerando.

import { api } from '../api.js';
import { pref, mudarPref } from '../prefs.js';

export const eventos = new EventTarget();
export const temWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;

const estado = { ocupada: false, leitura: null, uso: null, falhou: '' };
const avisar = () => eventos.dispatchEvent(new CustomEvent('mudou'));

export const modoGeracao = () => pref('geracao') || 'auto';

export function escolherModo(modo) {
  estado.falhou = ''; // escolher de novo dá outra chance à placa
  mudarPref('geracao', modo);
  if (modo === 'auto') olhar();
  avisar();
}

// Só o Kokoro tem as duas formas; as outras vozes geram onde sempre geraram.
export function usarPlaca(vozId) {
  if (!String(vozId).startsWith('kokoro:') || !temWebGPU || estado.falhou) return false;
  const modo = modoGeracao();
  if (modo === 'processador') return false;
  if (modo === 'placa') return true;
  return !estado.ocupada;
}

// A placa falhou (WebGPU recusou, modelo não carregou): segue no processador
// até a pessoa escolher o modo de novo.
export function placaFalhou(motivo) {
  estado.falhou = motivo || 'a placa de vídeo não gerou';
  avisar();
}

// Para a tela: onde está gerando e por quê.
export function situacao() {
  if (!temWebGPU) return { onde: 'processador', porque: 'este navegador não usa a placa de vídeo (sem WebGPU)' };
  if (estado.falhou) return { onde: 'processador', porque: `a placa de vídeo falhou: ${estado.falhou}` };
  const modo = modoGeracao();
  if (modo === 'processador') return { onde: 'processador', porque: 'escolhido por você' };
  if (modo === 'placa') return { onde: 'placa', porque: 'escolhido por você' };
  if (estado.leitura === false) return { onde: 'placa', porque: 'não dá para ver o uso desta placa de vídeo (só NVIDIA): troque para Equilibrado quando precisar dela' };
  if (estado.ocupada) return { onde: 'processador', porque: `outro programa está usando a placa de vídeo${estado.uso !== null ? ` (${estado.uso}%)` : ''}` };
  return { onde: 'placa', porque: estado.uso !== null ? `placa de vídeo livre (${estado.uso}% de uso)` : 'placa de vídeo livre' };
}

// No automático, olha o uso da placa a cada 5 s, com a janela à vista ou tocando.
let relogio = null;
let tocando = () => false;
async function olhar() {
  clearTimeout(relogio);
  if (modoGeracao() === 'auto' && temWebGPU && (document.visibilityState === 'visible' || tocando())) {
    try {
      const r = await api.get('/api/placa');
      const antes = usarPlaca('kokoro:x');
      Object.assign(estado, { leitura: r.leitura, ocupada: Boolean(r.ocupada), uso: r.uso ?? null });
      if (antes !== usarPlaca('kokoro:x')) avisar();
      else eventos.dispatchEvent(new CustomEvent('leitura'));
    } catch { /* servidor ocupado: tenta na próxima */ }
  }
  relogio = setTimeout(olhar, 5000);
}

export function ligarGeracao(motor) {
  tocando = () => motor.estado.tocando;
  document.addEventListener('visibilitychange', olhar);
  olhar();
}
