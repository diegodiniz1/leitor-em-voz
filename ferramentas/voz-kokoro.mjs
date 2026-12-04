// Processo das vozes Kokoro em Node (pacote kokoro-js, sem Python). Fica
// aberto e atende por linha JSON, um pedido por vez (o modelo usa os núcleos
// do processador; dois ao mesmo tempo só deixariam os dois mais lentos):
//   {"id": 1, "cmd": "vozes"}
//   {"id": 2, "cmd": "falar", "voz": "pm_santa", "texto": "...", "arquivo": "/.../x.wav"}
//   {"id": 3, "cmd": "ids", "voz": "pm_santa", "texto": "..."}  (a pronúncia em código, para a placa de vídeo)
// O kokoro-js, o espeak-ng e o modelo ficam em LEITOR_KOKORO (vozes-kokoro/),
// baixados pelo botão do leitor (modulos/vozes/kokoro-instalar.js).
//
// A pronúncia sai do prefixo da voz: p = português (espeak-ng pt-br, a mesma
// do Kokoro em Python), a = inglês americano, b = inglês britânico (as do
// próprio kokoro-js).

import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

const PASTA = process.env.LEITOR_KOKORO;
const MODELO = 'onnx-community/Kokoro-82M-v1.0-ONNX';
// fp32: 2,4× mais rápido que a fala no i5-10400F; o q8 menor fica abaixo de 1×.
const PRECISAO = 'fp32';

export const VOZES = {
  pf_dora: ['Dora', 'Female'],
  pm_alex: ['Alex', 'Male'],
  pm_santa: ['Santa', 'Male'],
  am_michael: ['Michael', 'Male'],
  am_santa: ['Santa', 'Male'],
  am_fenrir: ['Fenrir', 'Male'],
  am_puck: ['Puck', 'Male'],
  af_heart: ['Heart', 'Female'],
  af_bella: ['Bella', 'Female'],
  bf_emma: ['Emma', 'Female'],
  bm_george: ['George', 'Male'],
};
const IDIOMA = { p: 'pt-BR', a: 'en-US', b: 'en-GB' };

const modulo = (...partes) => import(pathToFileURL(path.join(PASTA, 'node_modules', ...partes)).href);

let tts = null;
async function kokoro() {
  if (!tts) {
    // A versão CommonJS acha as vozes ao lado dela (voices/*.bin) pelo __dirname.
    const { KokoroTTS } = await modulo('kokoro-js', 'dist', 'kokoro.cjs');
    tts = await KokoroTTS.from_pretrained(MODELO, { dtype: PRECISAO, device: 'cpu' });
  }
  return tts;
}

let espeak = null;
const PONTUACAO = /(\s*[;:,.!?¡¿—…"«»“”()]+\s*)+/g;
// Português: o espeak-ng completo (WASM) diz os fonemas de cada pedaço entre
// pontuações; a pontuação fica, para a voz fazer a pausa.
async function fonemasPt(texto) {
  espeak ??= (await modulo('espeak-ng', 'dist', 'espeak-ng.js')).default;
  let saida = '';
  let ultimo = 0;
  const pedaco = async (t) => {
    if (!t.trim()) return t;
    const es = await espeak({ arguments: ['--phonout', 'saida', '-q', '--ipa', '-v', 'pt-br', t] });
    return es.FS.readFile('saida', { encoding: 'utf8' }).replace(/\s+/g, ' ').trim();
  };
  for (const m of texto.matchAll(PONTUACAO)) {
    saida += await pedaco(texto.slice(ultimo, m.index));
    saida += m[0];
    ultimo = m.index + m[0].length;
  }
  saida += await pedaco(texto.slice(ultimo));
  return saida.trim();
}

async function falar(p) {
  const modelo = await kokoro();
  let audio;
  if (p.voz.startsWith('p')) {
    const { input_ids: ids } = modelo.tokenizer(await fonemasPt(p.texto), { truncation: true });
    audio = await modelo.generate_from_ids(ids, { voice: p.voz, speed: 1 });
  } else {
    audio = await modelo.generate(p.texto, { voice: p.voz, speed: 1 });
  }
  const temporario = `${p.arquivo}.parcial`;
  await audio.save(temporario);
  await fs.rename(temporario, p.arquivo);
  return { ok: true };
}

// Só a pronúncia em código (input_ids), sem gerar: a página gera na placa de
// vídeo com eles (public/js/player/kokoro-placa.js). Usa só o tokenizador, não
// carrega o modelo. Inglês: o kokoro-js monta os ids dentro do generate(); um
// KokoroTTS sem modelo, com o generate_from_ids trocado, devolve esses ids.
let soTokenizador = null;
async function ids(p) {
  if (!soTokenizador) {
    const { KokoroTTS } = await modulo('kokoro-js', 'dist', 'kokoro.cjs');
    // CommonJS importado por ESM: as exportações vêm no "default".
    const tf = await modulo('@huggingface', 'transformers', 'dist', 'transformers.node.cjs');
    const AutoTokenizer = tf.AutoTokenizer ?? tf.default?.AutoTokenizer;
    soTokenizador = new KokoroTTS(null, await AutoTokenizer.from_pretrained(MODELO));
  }
  let saida;
  if (p.voz.startsWith('p')) {
    saida = soTokenizador.tokenizer(await fonemasPt(p.texto), { truncation: true }).input_ids;
  } else {
    soTokenizador.generate_from_ids = async (l) => { saida = l; };
    await soTokenizador.generate(p.texto, { voice: p.voz });
  }
  return { ok: true, ids: Array.from(saida.data, Number) };
}

function vozes() {
  return {
    ok: true,
    vozes: Object.entries(VOZES).map(([nome, [rotulo, genero]]) => ({ nome, rotulo: `${rotulo} (Kokoro)`, idioma: IDIOMA[nome[0]], genero })),
  };
}

// `node voz-kokoro.mjs --baixar`: só baixa o modelo (o botão do leitor chama
// assim), escrevendo o andamento em linhas JSON {"pct": 42}, e sai.
if (process.argv[2] === '--baixar') {
  const { KokoroTTS } = await modulo('kokoro-js', 'dist', 'kokoro.cjs');
  let ultimo = -1;
  const baixado = await KokoroTTS.from_pretrained(MODELO, {
    dtype: PRECISAO,
    device: 'cpu',
    progress_callback: (e) => {
      if (e.status !== 'progress' || !/\.onnx$/.test(e.file || '')) return;
      const pct = Math.floor(e.progress || 0);
      if (pct !== ultimo) process.stdout.write(JSON.stringify({ pct }) + '\n');
      ultimo = pct;
    },
  });
  process.stdout.write(JSON.stringify({ pct: 100, pronto: true }) + '\n');
  // No Mac, o onnxruntime aborta o processo ("mutex lock failed") se ele sai
  // com o modelo ainda carregado: solta o modelo antes de sair.
  try { await baixado.model?.dispose?.(); } catch { /* sai do mesmo jeito */ }
  process.exit(0);
}

// Parado por 10 min, o processo se fecha e devolve a memória do modelo
// (~900 MB); o próximo pedido o abre de novo.
const OCIOSO_MS = Number(process.env.LEITOR_OCIOSO_S || 600) * 1000;
let relogio = null;
const armarSaida = () => {
  clearTimeout(relogio);
  relogio = setTimeout(async () => {
    try { await tts?.model?.dispose?.(); } catch { /* sai do mesmo jeito */ }
    process.exit(0);
  }, OCIOSO_MS);
};

const responder = (dados) => process.stdout.write(JSON.stringify(dados) + '\n');
let fila = Promise.resolve();
responder({ id: 0, ok: true, pronto: true });
armarSaida();
readline.createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', (linha) => {
  if (!linha.trim()) return;
  let pedido;
  try { pedido = JSON.parse(linha); } catch { return; }
  armarSaida();
  fila = fila.then(async () => {
    let r;
    try {
      r = pedido.cmd === 'vozes' ? vozes()
        : pedido.cmd === 'falar' ? await falar(pedido)
        : pedido.cmd === 'ids' ? await ids(pedido)
        : { ok: false, erro: 'comando desconhecido' };
    } catch (err) {
      r = { ok: false, erro: String(err?.message || err) };
    }
    responder({ ...r, id: pedido.id });
  });
});
