'use strict';

// Vozes: lista dos motores, geração de áudio por frase e a pasta de
// áudios já gerados. Frase já falada com a mesma voz não vai de novo ao
// motor: volta do disco na hora (reler um trecho, voltar uma frase).

const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { MOTORES } = require('./motores');
const kokoroInstalar = require('./kokoro-instalar');
const placa = require('./placa');
const { caminho, lerJson, gravarJson } = require('../../nucleo/dados');
const { json, corpoJson, corpoBruto, arquivo } = require('../../nucleo/http');

const PASTA_AUDIO = caminho('cache-audio');
const LIMITE_CACHE = 800 * 1024 * 1024; // passou disso, apaga os mais antigos até 600 MB
const SEMANA = 7 * 24 * 3600 * 1000;

const IDIOMAS = { 'pt-BR': 'Português do Brasil', 'pt-PT': 'Português de Portugal' };

// Vozes sem internet que aparecem no leitor, na ordem e no grupo de cada uma:
// as escolhidas ouvindo as comparações (vozes/comparacao-pt-br e
// vozes/comparacao-en). Kokoro pelo kokoro-js; Piper só onde o Python dele existe.
const PORTUGUES = 'Escolhidas em português (sem internet)';
const INGLES = 'Escolhidas em inglês (sem internet)';
const ESCOLHIDAS = [
  ['kokoro:pm_santa', PORTUGUES],
  ['kokoro:pm_alex', PORTUGUES],
  ['kokoro:pf_dora', PORTUGUES],
  ['local:piper:pt_BR-cadu-medium', PORTUGUES],
  ['local:piper:pt_BR-faber-medium', PORTUGUES],
  ['kokoro:am_michael', INGLES],
  ['kokoro:am_santa', INGLES],
  ['kokoro:am_fenrir', INGLES],
  ['kokoro:af_heart', INGLES],
  ['kokoro:af_bella', INGLES],
];

function rotuloEdge(nome) {
  // "pt-BR-ThalitaMultilingualNeural" → "Thalita (multilíngue)"
  const base = nome.split('-').slice(2).join('-').replace(/Neural$/, '');
  const multi = /Multilingual/.test(base);
  return base.replace('Multilingual', '') + (multi ? ' (multilíngue)' : '');
}

function grupoDe(motor, idioma, nome) {
  // Voz natural do Narrador fica junto do idioma dela; as clássicas, à parte.
  if (motor === 'sapi' && /\(Natural\)/.test(nome) && IDIOMAS[idioma]) return IDIOMAS[idioma];
  if (motor === 'sapi') return 'Instaladas no Windows (offline)';
  if (motor === 'mac') return IDIOMAS[idioma] ? 'Instaladas no Mac (offline)' : 'Outros idiomas';
  if (IDIOMAS[idioma]) return IDIOMAS[idioma];
  if (/Multilingual/.test(nome)) return 'Multilíngues (leem português com sotaque)';
  return 'Outros idiomas';
}

async function vozesEdge() {
  const guardado = await lerJson('vozes-edge.json', null);
  if (guardado && Date.now() - guardado.quando < SEMANA) return guardado.vozes;
  try {
    const vozes = await MOTORES.edge.listar(20000);
    await gravarJson('vozes-edge.json', { quando: Date.now(), vozes });
    return vozes;
  } catch (err) {
    if (guardado) return guardado.vozes; // sem internet: a lista da última vez serve
    throw err;
  }
}

// Lista de um motor guardada na memória: a do sistema e a do Kokoro não mudam
// com o leitor no ar. Motor indisponível nesta máquina devolve lista vazia.
const memoria = {};
async function vozesDe(id, prazo) {
  const motor = MOTORES[id];
  if (!motor.disponivel()) return [];
  memoria[id] ??= motor.listar(prazo);
  try {
    return await memoria[id];
  } catch (err) {
    delete memoria[id];
    throw err;
  }
}

async function listarVozes() {
  const [kokoro, locais, edge, sapi, mac] = await Promise.allSettled([
    vozesDe('kokoro', 30000), vozesDe('local', 60000), vozesEdge(), vozesDe('sapi', 30000), vozesDe('mac', 30000),
  ]);
  const lista = [];
  const avisos = [];
  const semInternet = new Map();
  if (kokoro.status === 'fulfilled') for (const v of kokoro.value) semInternet.set(`kokoro:${v.nome}`, v);
  else avisos.push(`Vozes Kokoro: ${kokoro.reason.message}`);
  if (locais.status === 'fulfilled') for (const v of locais.value) semInternet.set(`local:${v.nome}`, v);
  else avisos.push(`Vozes Piper: ${locais.reason.message}`);
  for (const [id, grupo] of ESCOLHIDAS) {
    const v = semInternet.get(id);
    if (v) lista.push({ id, motor: id.split(':')[0], nome: v.rotulo, idioma: v.idioma, genero: v.genero, grupo });
  }
  if (edge.status === 'fulfilled') {
    for (const v of edge.value) {
      lista.push({ id: `edge:${v.nome}`, motor: 'edge', nome: rotuloEdge(v.nome), idioma: v.idioma, genero: v.genero, grupo: grupoDe('edge', v.idioma, v.nome) });
    }
  } else avisos.push(`Vozes do Edge: ${edge.reason.message}`);
  if (sapi.status === 'fulfilled') {
    for (const v of sapi.value) {
      const nome = v.rotulo.replace(/^Microsoft /, '').replace(/ - .*$/, '').replace('(Natural)', '(sem internet)');
      lista.push({ id: `sapi:${v.nome}`, motor: 'sapi', nome, idioma: v.idioma, genero: v.genero, grupo: grupoDe('sapi', v.idioma, v.nome) });
    }
  } else avisos.push(`Vozes do Windows: ${sapi.reason.message}`);
  if (mac.status === 'fulfilled') {
    for (const v of mac.value) {
      lista.push({ id: `mac:${v.nome}`, motor: 'mac', nome: v.rotulo, idioma: v.idioma, genero: v.genero, grupo: grupoDe('mac', v.idioma, v.nome) });
    }
  } else avisos.push(`Vozes do Mac: ${mac.reason.message}`);
  return { vozes: lista, avisos, kokoro: { instalado: MOTORES.kokoro.disponivel() } };
}

const emAndamento = new Map();

// `agora`: é o trecho que vai tocar já (não um adiantado). Na fila do Kokoro e
// do Piper, ele passa na frente dos adiantados.
// `placa`: a página gera na placa de vídeo (Kokoro). Sem o áudio pronto, a
// resposta leva a pronúncia em código (`gerarNaPlaca`) em vez de gerar aqui; a
// página manda o WAV de volta por PUT /api/audio/<nome>.
async function falar(vozId, texto, { agora = false, placa: naPlaca = false } = {}) {
  const [motorId, ...resto] = String(vozId).split(':');
  const motor = MOTORES[motorId];
  const voz = resto.join(':');
  if (!motor || !voz) throw new Error('voz desconhecida');
  const limpo = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 3000);
  if (!limpo) throw new Error('texto vazio');
  const chave = crypto.createHash('sha1').update(`${vozId}\n${limpo}`).digest('hex');
  const nome = `${chave}.${motor.ext}`;
  const destino = path.join(PASTA_AUDIO, nome);
  // Ao lado do áudio, o tempo de cada palavra (só o Edge informa; as vozes
  // do Windows recebem uma frase por vez, então não precisam).
  const arqMarcas = path.join(PASTA_AUDIO, `${chave}.marcas.json`);
  if (fs.existsSync(destino)) {
    const marcas = await fsp.readFile(arqMarcas, 'utf8').then(JSON.parse).catch(() => []);
    return { nome, marcas };
  }
  if (naPlaca && motorId === 'kokoro' && !emAndamento.has(nome)) {
    if (!motor.disponivel()) throw new Error('esta voz não está instalada nesta máquina');
    const { ids } = await motor.processo.pedir({ cmd: 'ids', voz, texto: limpo });
    placa.marcarGerando();
    return { nome, gerarNaPlaca: { ids, voz } };
  }
  // O mesmo trecho pedido duas vezes ao mesmo tempo (adiantar e tocar) vira um
  // pedido só; se o segundo é o "agora", o pedido que já esperava sobe na fila.
  if (emAndamento.has(nome) && agora && motor.subir) motor.subir(nome);
  if (!emAndamento.has(nome)) {
    if (!motor.disponivel()) throw new Error('esta voz não está instalada nesta máquina');
    const trabalho = (async () => {
      await fsp.mkdir(PASTA_AUDIO, { recursive: true });
      const dados = { cmd: 'falar', voz, texto: limpo, arquivo: destino };
      const r = await motor.falar(dados, { chave: nome, agora });
      const marcas = r.marcas || [];
      if (marcas.length) await fsp.writeFile(arqMarcas, JSON.stringify(marcas));
      return { nome, marcas };
    })().finally(() => emAndamento.delete(nome));
    emAndamento.set(nome, trabalho);
  }
  return emAndamento.get(nome);
}

async function aparar() {
  let itens;
  try {
    itens = await fsp.readdir(PASTA_AUDIO);
  } catch {
    return;
  }
  const infos = [];
  let total = 0;
  for (const nome of itens) {
    try {
      const st = await fsp.stat(path.join(PASTA_AUDIO, nome));
      // Pedaço de geração que ficou para trás (queda no meio). Recente pode
      // estar sendo escrito agora: a limpeza também roda com o leitor no ar.
      if (nome.endsWith('.parcial')) {
        if (Date.now() - st.mtimeMs > 10 * 60 * 1000) await fsp.unlink(path.join(PASTA_AUDIO, nome));
        continue;
      }
      if (nome.endsWith('.marcas.json')) continue; // sai junto com o áudio dele
      infos.push({ nome, tam: st.size, quando: st.mtimeMs });
      total += st.size;
    } catch { /* sumiu no meio */ }
  }
  if (total <= LIMITE_CACHE) return;
  infos.sort((a, b) => a.quando - b.quando);
  for (const i of infos) {
    if (total <= LIMITE_CACHE * 0.75) break;
    await fsp.unlink(path.join(PASTA_AUDIO, i.nome)).catch(() => {});
    await fsp.unlink(path.join(PASTA_AUDIO, i.nome.replace(/\.(mp3|wav)$/, '.marcas.json'))).catch(() => {});
    total -= i.tam;
  }
}

async function rotas(req, res, url) {
  if (url.pathname === '/api/vozes' && req.method === 'GET') {
    json(res, 200, await listarVozes());
    return true;
  }
  if (await kokoroInstalar.rotas(req, res, url, json)) {
    // Kokoro acabou de ser instalado: a lista de vozes passa a ter as dele.
    if (MOTORES.kokoro.disponivel()) delete memoria.kokoro;
    return true;
  }
  if (url.pathname === '/api/falar' && req.method === 'POST') {
    try {
      const { voz, texto, agora, placa: naPlaca } = await corpoJson(req);
      const { nome, marcas, gerarNaPlaca } = await falar(voz, texto, { agora: Boolean(agora), placa: Boolean(naPlaca) });
      json(res, 200, { audio: `/api/audio/${nome}`, marcas, gerarNaPlaca });
    } catch (err) {
      json(res, 502, { erro: err.message });
    }
    return true;
  }
  if (url.pathname === '/api/placa' && req.method === 'GET') {
    json(res, 200, placa.estado());
    return true;
  }
  const m = /^\/api\/audio\/([a-f0-9]{40}\.(?:mp3|wav))$/.exec(url.pathname);
  // Áudio gerado na placa pela página: entra no mesmo cache, só WAV.
  if (m && req.method === 'PUT') {
    try {
      const wav = await corpoBruto(req, 30 * 1024 * 1024);
      if (wav.subarray(0, 4).toString('latin1') !== 'RIFF' || !m[1].endsWith('.wav')) throw new Error('não é WAV');
      await fsp.mkdir(PASTA_AUDIO, { recursive: true });
      const temporario = path.join(PASTA_AUDIO, `${m[1]}.parcial`);
      await fsp.writeFile(temporario, wav);
      await fsp.rename(temporario, path.join(PASTA_AUDIO, m[1]));
      json(res, 200, { audio: `/api/audio/${m[1]}`, marcas: [] });
    } catch (err) {
      json(res, 400, { erro: err.message });
    }
    return true;
  }
  if (m) {
    await arquivo(req, res, PASTA_AUDIO, m[1], { cache: true });
    return true;
  }
  return false;
}

function fechar() {
  for (const m of Object.values(MOTORES)) m.processo.fechar();
}

module.exports = { rotas, aparar, fechar, servirPlaca: placa.servir };
