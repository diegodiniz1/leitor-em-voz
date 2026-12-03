// Processo de voz do Edge (vozes neurais da Microsoft, com internet), em Node,
// pelo pacote msedge-tts. Fica aberto e atende por linha JSON:
//   {"id": 1, "cmd": "vozes"}
//   {"id": 2, "cmd": "falar", "voz": "pt-BR-FranciscaNeural", "texto": "...", "arquivo": "/.../x.mp3"}
// Resposta, uma linha por pedido, com o mesmo id. O "falar" devolve "marcas":
// [[segundos, "palavra"], ...], que a tela usa para destacar a frase lida.
// Vários pedidos rodam ao mesmo tempo (o servidor adianta os próximos trechos).

import fs from 'node:fs/promises';
import readline from 'node:readline';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const responder = (dados) => process.stdout.write(JSON.stringify(dados) + '\n');
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Os metadados chegam como objetos JSON emendados: o tempo (em 100 ns) e o
// texto de cada palavra se tiram por expressão.
function marcasDe(texto) {
  const marcas = [];
  for (const m of texto.matchAll(/"Offset":\s*(\d+)[\s\S]*?"Text":\s*"((?:[^"\\]|\\.)*)"/g)) {
    marcas.push([Math.round(Number(m[1]) / 1e4) / 1e3, JSON.parse(`"${m[2]}"`)]);
  }
  return marcas;
}

async function gerar(voz, texto) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voz, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const { audioStream, metadataStream } = tts.toStream(texto);
    const partes = [];
    const meta = [];
    audioStream.on('data', (d) => partes.push(d));
    metadataStream?.on('data', (d) => meta.push(d.toString()));
    await new Promise((ok, falha) => {
      audioStream.on('end', ok);
      audioStream.on('close', ok);
      audioStream.on('error', falha);
    });
    return { audio: Buffer.concat(partes), marcas: marcasDe(meta.join('')) };
  } finally {
    tts.close?.();
  }
}

async function falar(p) {
  const temporario = `${p.arquivo}.parcial`;
  let ultimo;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const { audio, marcas } = await gerar(p.voz, p.texto);
      if (!audio.length) throw new Error('áudio vazio');
      await fs.writeFile(temporario, audio);
      await fs.rename(temporario, p.arquivo);
      return { ok: true, marcas };
    } catch (err) {
      ultimo = err; // rede caiu ou limite do serviço: tenta de novo
      await esperar(600 * (tentativa + 1));
    }
  }
  await fs.rm(temporario, { force: true });
  return { ok: false, erro: String(ultimo?.message || ultimo) };
}

async function vozes() {
  const lista = await new MsEdgeTTS().getVoices();
  return {
    ok: true,
    vozes: lista.map((v) => ({ nome: v.ShortName, idioma: v.Locale, genero: v.Gender || '', rotulo: v.FriendlyName || v.ShortName })),
  };
}

async function atender(pedido) {
  let resposta;
  try {
    if (pedido.cmd === 'vozes') resposta = await vozes();
    else if (pedido.cmd === 'falar') resposta = await falar(pedido);
    else resposta = { ok: false, erro: 'comando desconhecido' };
  } catch (err) {
    resposta = { ok: false, erro: String(err?.message || err) };
  }
  responder({ ...resposta, id: pedido.id });
}

responder({ id: 0, ok: true, pronto: true });
readline.createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', (linha) => {
  if (!linha.trim()) return;
  try {
    atender(JSON.parse(linha));
  } catch { /* linha que não é JSON */ }
});
