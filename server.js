'use strict';

// Leitor em Voz — servidor. Só liga as peças:
//   modulos/biblioteca.js    documentos e onde parei
//   modulos/anotacoes.js     marcadores e destaques
//   modulos/dicionario/      significado da palavra (WordNet e Wikcionário)
//   modulos/vozes/           vozes do Edge e do Windows, áudio por frase
//   modulos/preferencias.js  tema, letra, voz, velocidade
//   public/                  a tela

const http = require('node:http');
const path = require('node:path');
const { json, arquivo } = require('./nucleo/http');
const { pedidoDeFora } = require('./nucleo/origem');
const biblioteca = require('./modulos/biblioteca');
const anotacoes = require('./modulos/anotacoes');
const dicionario = require('./modulos/dicionario');
const vozes = require('./modulos/vozes');
const preferencias = require('./modulos/preferencias');

const PORTA = Number(process.env.PORT) || 4366;
const PUBLICO = path.join(__dirname, 'public');
const PDFJS = path.join(__dirname, 'node_modules', 'pdfjs-dist');

const servidor = http.createServer(async (req, res) => {
  const recusa = pedidoDeFora(req, PORTA);
  if (recusa) {
    json(res, 403, { erro: recusa });
    return;
  }
  let url;
  try {
    url = new URL(req.url, `http://127.0.0.1:${PORTA}`);
  } catch {
    res.writeHead(400).end('400');
    return;
  }
  try {
    if (url.pathname.startsWith('/api/')) {
      for (const modulo of [biblioteca, anotacoes, vozes, preferencias, dicionario]) {
        if (await modulo.rotas(req, res, url)) return;
      }
      json(res, 404, { erro: 'rota desconhecida' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end('405');
      return;
    }
    // pdf.js sai direto do pacote instalado: build, mapas de caracteres e fontes.
    // Kokoro na placa de vídeo: o que a página carrega, da instalação do Kokoro.
    if (await vozes.servirPlaca(req, res, url)) return;
    const vendor = /^\/vendor\/pdfjs\/((?:build|cmaps|standard_fonts|wasm|iccs)\/[\w.\-/]+)$/.exec(url.pathname);
    if (vendor) {
      await arquivo(req, res, PDFJS, vendor[1], { cache: true });
      return;
    }
    const relativo = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    await arquivo(req, res, PUBLICO, relativo);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { erro: err.message });
    else res.end();
  }
});

// Aberto pelo atalho ("Abrir leitor"): o navegador abre sozinho quando o
// servidor está pronto; se o leitor já estava aberto, só abre o navegador.
const ENDERECO = `http://127.0.0.1:${PORTA}`;
function abrirNavegador() {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', ENDERECO]]
    : process.platform === 'darwin' ? ['open', [ENDERECO]] : ['xdg-open', [ENDERECO]];
  require('node:child_process').spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).unref();
}
servidor.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && process.env.LEITOR_ABRIR) {
    console.log(`O leitor já está aberto em ${ENDERECO}.`);
    abrirNavegador();
    setTimeout(() => process.exit(0), 500);
    return;
  }
  throw err;
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`Leitor em Voz  ->  ${ENDERECO}`);
  if (process.env.LEITOR_ABRIR) abrirNavegador();
  vozes.aparar().catch(() => {});
  biblioteca.comecarEstanteInicial().catch((err) => console.error(`estante inicial: ${err.message}`));
  // O leitor pode ficar dias no ar: o cache de áudio é aparado de hora em hora.
  setInterval(() => vozes.aparar().catch(() => {}), 60 * 60 * 1000).unref();
});

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => {
    vozes.fechar();
    process.exit(0);
  });
}
process.on('exit', () => vozes.fechar());
