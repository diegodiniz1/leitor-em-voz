// Kokoro na placa de vídeo, gerado aqui na página pelo WebGPU. O servidor manda
// a pronúncia em código (ids); a página roda o modelo na placa, monta o WAV e o
// manda de volta para o cache do servidor (PUT /api/audio/<nome>). O modelo, a
// voz e o transformers.js vêm da instalação do Kokoro no servidor
// (/vendor/kokoro/), sem internet e sem baixar o modelo outra vez.
// Uma frase por vez; a que vai tocar agora passa na frente das adiantadas.

import { api } from '../api.js';
import { usarPlaca, placaFalhou } from './geracao.js';

const MODELO = 'onnx-community/Kokoro-82M-v1.0-ONNX';

let carregando = null;
function modelo() {
  carregando ??= (async () => {
    const t = await import('/vendor/kokoro/transformers/transformers.min.js');
    t.env.allowRemoteModels = false;
    t.env.allowLocalModels = true;
    t.env.localModelPath = '/vendor/kokoro/modelos/';
    t.env.useBrowserCache = false; // o modelo já está no servidor: nada de 330 MB a mais no navegador
    t.env.backends.onnx.wasm.wasmPaths = '/vendor/kokoro/transformers/';
    const m = await t.StyleTextToSpeech2Model.from_pretrained(MODELO, { dtype: 'fp32', device: 'webgpu' });
    return { t, m };
  })();
  carregando.catch(() => { carregando = null; });
  return carregando;
}

const estilos = new Map();
function estilo(voz) {
  if (!estilos.has(voz)) {
    const p = fetch(`/vendor/kokoro/vozes/${voz}.bin`).then((r) => {
      if (!r.ok) throw new Error(`voz ${voz} não encontrada`);
      return r.arrayBuffer();
    }).then((b) => new Float32Array(b));
    p.catch(() => estilos.delete(voz));
    estilos.set(voz, p);
  }
  return estilos.get(voz);
}

// Amostras (−1 a 1) em WAV de 16 bits, mono.
function wav(amostras, taxa) {
  const buf = new ArrayBuffer(44 + amostras.length * 2);
  const v = new DataView(buf);
  const escrever = (pos, texto) => { for (let i = 0; i < texto.length; i++) v.setUint8(pos + i, texto.charCodeAt(i)); };
  escrever(0, 'RIFF');
  v.setUint32(4, 36 + amostras.length * 2, true);
  escrever(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  escrever(36, 'data');
  v.setUint32(40, amostras.length * 2, true);
  for (let i = 0; i < amostras.length; i++) {
    const s = Math.max(-1, Math.min(1, amostras[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

// Mesma conta do kokoro-js (generate_from_ids): o estilo da voz depende do
// tamanho da frase.
async function gerar(ids, voz) {
  const [{ t, m }, dados] = await Promise.all([modelo(), estilo(voz)]);
  const n = 256 * Math.min(Math.max(ids.length - 2, 0), 509);
  const { waveform } = await m({
    input_ids: new t.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    style: new t.Tensor('float32', dados.slice(n, n + 256), [1, 256]),
    speed: new t.Tensor('float32', [1], [1]),
  });
  return wav(waveform.data, 24000);
}

// ---------- fila ----------
const fila = [];
let ocupado = false;
class Trocou extends Error {}

async function andar() {
  if (ocupado || !fila.length) return;
  ocupado = true;
  const item = fila.shift();
  try {
    // A pessoa trocou para o processador com esta frase ainda na fila.
    if (!usarPlaca(item.vozId)) throw new Trocou('trocou para o processador');
    item.resolver(await gerar(item.ids, item.voz));
  } catch (err) {
    item.rejeitar(err);
  } finally {
    ocupado = false;
    andar();
  }
}

function naFila(item, agora) {
  return new Promise((resolver, rejeitar) => {
    Object.assign(item, { resolver, rejeitar });
    if (agora) fila.unshift(item);
    else fila.push(item);
    andar();
  });
}

// Pede o trecho com a placa: áudio já no cache volta direto; senão a página
// gera e guarda no servidor. Qualquer falha cai no processador (servidor).
export async function falarNaPlaca(vozId, texto, agora) {
  const r = await api.post('/api/falar', { voz: vozId, texto, agora, placa: true });
  if (!r.gerarNaPlaca) return r;
  try {
    const audio = await naFila({ vozId, ids: r.gerarNaPlaca.ids, voz: r.gerarNaPlaca.voz }, agora);
    return await api.put(r.audio, audio);
  } catch (err) {
    if (!(err instanceof Trocou)) placaFalhou(err.message);
    return api.post('/api/falar', { voz: vozId, texto, agora });
  }
}

// Carrega o modelo na placa antes da primeira frase (alguns segundos).
export function prepararPlaca() {
  return modelo().then(() => true, (err) => { placaFalhou(err.message); return false; });
}
