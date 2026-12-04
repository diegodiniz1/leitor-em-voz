'use strict';

// Baixa uma página ou PDF de um link. Com cabeçalho de navegador, porque site
// atrás da Cloudflare recusa pedido sem ele. Só baixa: nada de página é
// executado, e nenhum som toca.

const { baixarComCurl } = require('./baixar-curl');

const LIMITE = 60 * 1024 * 1024;

const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6',
};

// Site que barra quem se passa por navegador (Wikipédia, Wikisource: 429 ou
// 403) aceita um programa que se identifica. Primeiro vai o cabeçalho de
// navegador (a Cloudflare pede); recusado, tenta uma vez como o leitor.
const IDENTIFICADO = 'LeitorEmVoz/1.0 (leitor de livros pessoal)';

// Site que já pediu identificação recebe o leitor identificado de cara (livro
// em várias páginas faz dezenas de pedidos ao mesmo site).
const pedemIdentificacao = new Set();
// Site que só aceitou pelo curl recebe o curl de cara (as várias páginas e a capa).
const pedemCurl = new Set();

async function pedir(url, cabecalhos, tempo) {
  const host = new URL(url).host;
  const identificado = { ...cabecalhos, 'User-Agent': IDENTIFICADO };
  const opcoes = (h) => ({ headers: h, redirect: 'follow', signal: AbortSignal.timeout(tempo) });
  if (pedemCurl.has(host)) return baixarComCurl(url, cabecalhos, tempo);
  if (pedemIdentificacao.has(host)) return fetch(url, opcoes(identificado));
  let resp = await fetch(url, opcoes(cabecalhos));
  if (resp.status === 429 || resp.status === 403) {
    const espera = Math.min(5, Number(resp.headers.get('retry-after')) || 1);
    await new Promise((r) => setTimeout(r, espera * 1000));
    const comoLeitor = await fetch(url, opcoes(identificado));
    if (comoLeitor.ok) {
      pedemIdentificacao.add(host);
      return comoLeitor;
    }
    // Recusou os dois: a Cloudflare pode estar barrando o fetch do Node pela
    // conexão; o curl do sistema, com cabeçalho de navegador, costuma passar.
    if (comoLeitor.status === 403 || resp.status === 403) {
      const pelaCurl = await baixarComCurl(url, cabecalhos, tempo).catch(() => null);
      if (pelaCurl?.ok) {
        pedemCurl.add(host);
        return pelaCurl;
      }
    }
    return comoLeitor;
  }
  return resp;
}

// O código do site numa frase de gente, com o número entre parênteses.
function motivoDoSite(status) {
  if (status === 404 || status === 410) return `a página não existe ou saiu do ar (${status})`;
  if (status === 401 || status === 403) return `o site não deixou baixar; ele pode pedir login (${status})`;
  if (status === 429) return 'o site pediu para esperar; tente de novo daqui a pouco (429)';
  if (status >= 500) return `o site está com problema agora; tente mais tarde (${status})`;
  return `o site respondeu com o código ${status}`;
}

function charsetDe(tipo, inicio) {
  const doCabecalho = /charset=([\w-]+)/i.exec(tipo || '');
  if (doCabecalho) return doCabecalho[1];
  const daPagina = /<meta[^>]+charset=["']?([\w-]+)/i.exec(inicio);
  return daPagina ? daPagina[1] : 'utf-8';
}

async function baixarLink(endereco) {
  let url;
  try {
    url = new URL(endereco);
  } catch {
    throw new Error('link inválido');
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error('só links http ou https');
  const resp = await pedir(url, CABECALHOS, 30000);
  if (!resp.ok) throw new Error(motivoDoSite(resp.status));
  const tamanho = Number(resp.headers.get('content-length') || 0);
  if (tamanho > LIMITE) throw new Error('arquivo grande demais (mais de 60 MB)');
  const buffer = Buffer.from(await resp.arrayBuffer());
  if (buffer.length > LIMITE) throw new Error('arquivo grande demais (mais de 60 MB)');
  const tipo = resp.headers.get('content-type') || '';
  const ehPdf = /pdf/i.test(tipo) || buffer.subarray(0, 5).toString('latin1') === '%PDF-';
  if (ehPdf) return { tipo: 'pdf', buffer, urlFinal: resp.url };
  let charset = charsetDe(tipo, buffer.subarray(0, 4096).toString('latin1'));
  let texto;
  try {
    texto = new TextDecoder(charset).decode(buffer);
  } catch {
    charset = 'utf-8';
    texto = buffer.toString('utf8');
  }
  if (/text\/plain/i.test(tipo)) return { tipo: 'txt', buffer: Buffer.from(texto, 'utf8'), urlFinal: resp.url };
  return { tipo: 'html', html: texto, urlFinal: resp.url };
}

// Uma imagem (capa, figura). Só aceita o que o site diz ser imagem, até `limite`.
async function baixarImagem(endereco, limite = 5 * 1024 * 1024) {
  const url = new URL(endereco);
  if (!/^https?:$/.test(url.protocol)) throw new Error('só links http ou https');
  const resp = await pedir(url, { ...CABECALHOS, Accept: 'image/*' }, 20000);
  if (!resp.ok) throw new Error(motivoDoSite(resp.status));
  const tipo = (resp.headers.get('content-type') || '').split(';')[0].trim();
  if (!/^image\//.test(tipo)) throw new Error(`não é imagem (${tipo || 'sem tipo'})`);
  const buffer = Buffer.from(await resp.arrayBuffer());
  if (buffer.length > limite) throw new Error('imagem grande demais');
  return { buffer, tipo };
}

module.exports = { baixarLink, baixarImagem };
