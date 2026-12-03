// Motor do player. Toca o documento trecho por trecho, sempre com os próximos
// já pedidos à voz, e diz à tela qual frase está tocando (pelo tempo de cada
// palavra que o Edge devolve; sem ele, pela proporção do texto).
//
// Eventos: 'capitulo', 'frase', 'tempo', 'estado' (tocando/esperando),
// 'velocidade', 'voz', 'erro', 'fim', 'dormiu'.

import { api } from '../api.js';
import * as tempo from './tempo.js';
import { usarPlaca } from './geracao.js';
import { falarNaPlaca } from './kokoro-placa.js';

const ADIANTAR = 3; // trechos pedidos à frente do que está tocando

export function criarMotor() {
  const eventos = new EventTarget();
  const emitir = (nome, detail) => eventos.dispatchEvent(new CustomEvent(nome, { detail }));

  const audio = new Audio();
  audio.preload = 'auto';
  audio.preservesPitch = true;

  const s = {
    doc: null, cap: -1, dados: null, frase: 0, atual: null,
    tocando: false, esperando: false,
    voz: 'edge:pt-BR-FranciscaNeural', velocidade: 1, volume: 1, abafar: 1,
    pararNoFimDoCapitulo: false,
  };
  let geracao = 0; // cada novo "tocar daqui" invalida o que estava em andamento
  const pedidos = new Map();

  // ---------- pedir áudio ----------
  // `agora`: é o trecho que vai tocar já. O servidor põe esse na frente da
  // fila das vozes locais; se ele já tinha sido pedido como adiantado, o aviso
  // vai de novo só para subir na fila.
  // Kokoro com a placa de vídeo escolhida (geracao.js): a página gera; o
  // resto, o servidor.
  function pedir(texto, { agora = false } = {}) {
    const k = `${s.voz}\n${texto}`;
    if (pedidos.has(k) && agora && !usarPlaca(s.voz)) api.post('/api/falar', { voz: s.voz, texto, agora: true }).catch(() => {});
    if (!pedidos.has(k)) {
      const pedido = usarPlaca(s.voz) ? falarNaPlaca(s.voz, texto, agora) : api.post('/api/falar', { voz: s.voz, texto, agora });
      const p = pedido.then((r) => {
        // Já baixa o arquivo para o cache do navegador: a troca de trecho fica instantânea.
        fetch(r.audio).then((x) => x.blob()).catch(() => {});
        return r;
      });
      p.catch(() => pedidos.delete(k));
      pedidos.set(k, p);
      if (pedidos.size > 400) pedidos.delete(pedidos.keys().next().value);
    }
    return pedidos.get(k);
  }

  const textoDe = (dados, ini, fim) => dados.frases.slice(ini, fim).map((f) => f.fala).join(' ');

  async function adiantar(dados, capIdx, t) {
    for (let k = 1; k <= ADIANTAR; k++) {
      const tr = trechosDe(dados)[t + k];
      if (tr) {
        pedir(textoDe(dados, tr.ini, tr.fim)).catch(() => {});
        continue;
      }
      // Fim do capítulo perto: adianta o começo do próximo.
      if (capIdx + 1 < s.doc.capitulos.length) {
        const prox = await s.doc.carregar(capIdx + 1).catch(() => null);
        const tr0 = prox && trechosDe(prox)[0];
        if (tr0) pedir(textoDe(prox, tr0.ini, tr0.fim)).catch(() => {});
      }
      break;
    }
  }

  // ---------- tempo de cada frase dentro do trecho ----------
  function temposDasFrases(falas, marcas) {
    const inicios = [];
    let pos = 0;
    for (const f of falas) {
      inicios.push(pos);
      pos += f.length + 1;
    }
    const tempos = new Array(falas.length).fill(null);
    tempos[0] = 0;
    if (marcas?.length) {
      const base = falas.join(' ').toLowerCase();
      let cursor = 0;
      let k = 0;
      for (const [seg, palavra] of marcas) {
        const p = base.indexOf(String(palavra).toLowerCase(), cursor);
        if (p < 0 || p - cursor > 120) continue; // palavra não achada por perto: pula
        cursor = p + String(palavra).length;
        while (k + 1 < inicios.length && inicios[k + 1] <= p) {
          k++;
          if (tempos[k] === null) tempos[k] = seg;
        }
      }
    }
    return { inicios, tempos, chars: Math.max(1, pos - 1) };
  }

  // Frase sem tempo (palavra do Edge não achada no texto): pela proporção do texto.
  function completarTempos(a, duracao) {
    for (let k = 1; k < a.tempos.length; k++) {
      if (a.tempos[k] === null) a.tempos[k] = (duracao * a.inicios[k]) / a.chars;
    }
  }

  // Trechos para a voz atual. O Edge recebe algumas frases de uma vez e diz o
  // tempo de cada palavra. As outras (Windows, Kokoro, Piper) não dizem;
  // recebem uma frase por vez, e o destaque fica exato.
  function trechosDe(dados) {
    if (String(s.voz).startsWith('edge:')) return dados.trechos;
    dados.trechosFrase ??= dados.frases.map((_, i) => ({ ini: i, fim: i + 1 }));
    return dados.trechosFrase;
  }

  // ---------- estado ----------
  function definir(tocando, esperando) {
    if (s.tocando === tocando && s.esperando === esperando) return;
    s.tocando = tocando;
    s.esperando = esperando;
    emitir('estado', { tocando, esperando });
  }

  function aplicarSom() {
    audio.volume = Math.max(0, Math.min(1, s.volume * s.abafar));
    audio.playbackRate = s.velocidade;
    audio.defaultPlaybackRate = s.velocidade;
  }

  function trechoDa(frase) {
    const ts = trechosDe(s.dados);
    let lo = 0;
    let hi = ts.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (ts[m].ini <= frase) lo = m;
      else hi = m - 1;
    }
    return lo;
  }

  function fraseNaPos(pos) {
    const fs = s.dados.frases;
    let lo = 0;
    let hi = fs.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (fs[m].pos <= pos) lo = m;
      else hi = m - 1;
    }
    return lo;
  }

  function mudarFrase(f) {
    if (f === s.frase) return;
    s.frase = f;
    emitir('frase', { cap: s.cap, frase: f });
  }

  // ---------- tocar ----------
  async function tocarEm(capIdx, frase = 0, { tocar = true } = {}) {
    const minha = ++geracao;
    audio.pause();
    s.atual = null;
    if (capIdx !== s.cap || !s.dados) {
      definir(tocar, tocar);
      const dados = await s.doc.carregar(capIdx);
      if (minha !== geracao) return;
      s.dados = dados;
      s.cap = capIdx;
      s.frase = -1;
      emitir('capitulo', { cap: capIdx });
    }
    if (!s.dados.frases.length) {
      // Capítulo sem texto (página só de imagem): segue para o próximo.
      if (tocar && capIdx + 1 < s.doc.capitulos.length) return tocarEm(capIdx + 1, 0);
      definir(false, false);
      return;
    }
    s.frase = -1;
    mudarFrase(Math.max(0, Math.min(frase, s.dados.frases.length - 1)));
    emitir('tempo');
    if (!tocar) {
      definir(false, false);
      return;
    }
    await tocarTrecho(trechoDa(s.frase), s.frase, minha);
  }

  async function tocarTrecho(t, deFrase, minha) {
    const dados = s.dados;
    const tr = trechosDe(dados)[t];
    const ini = Math.max(tr.ini, deFrase ?? tr.ini);
    const falas = dados.frases.slice(ini, tr.fim).map((f) => f.fala);
    definir(true, true);
    // O trecho atual sai antes dos adiantados: nas vozes locais, que geram
    // um por vez, ele é o primeiro da fila.
    const pedido = pedir(falas.join(' '), { agora: true });
    adiantar(dados, s.cap, t);
    let r;
    try {
      r = await pedido;
    } catch (err) {
      if (minha !== geracao) return;
      definir(false, false);
      emitir('erro', err);
      return;
    }
    if (minha !== geracao) return;
    s.atual = { t, ini, fim: tr.fim, ...temposDasFrases(falas, r.marcas), aprendido: false };
    audio.src = r.audio;
    aplicarSom();
    try {
      await audio.play();
    } catch (err) {
      if (minha !== geracao || err.name === 'AbortError') return;
      definir(false, false);
      emitir('erro', new Error('O navegador segurou o som. Aperte tocar de novo.'));
      return;
    }
    if (minha !== geracao) return;
    definir(true, false);
  }

  function proximoCapitulo(automatico) {
    if (automatico && s.pararNoFimDoCapitulo) {
      s.pararNoFimDoCapitulo = false;
      emitir('dormiu');
      if (s.cap + 1 < s.doc.capitulos.length) tocarEm(s.cap + 1, 0, { tocar: false });
      else definir(false, false);
      return;
    }
    if (s.cap + 1 < s.doc.capitulos.length) return tocarEm(s.cap + 1, 0);
    definir(false, false);
    emitir('fim');
  }

  // ---------- eventos do áudio ----------
  audio.addEventListener('loadedmetadata', () => {
    const a = s.atual;
    if (!a || !Number.isFinite(audio.duration)) return;
    completarTempos(a, audio.duration);
    if (!a.aprendido) {
      a.aprendido = true;
      tempo.aprender(s.voz, a.chars, audio.duration);
    }
  });

  audio.addEventListener('timeupdate', () => {
    const a = s.atual;
    if (!a) return;
    const t = audio.currentTime + 0.05;
    let k = 0;
    for (let i = 1; i < a.tempos.length; i++) if (a.tempos[i] !== null && a.tempos[i] <= t) k = i;
    mudarFrase(a.ini + k);
    emitir('tempo');
  });

  audio.addEventListener('ended', () => {
    if (!s.atual) return;
    const prox = s.atual.t + 1;
    if (prox < trechosDe(s.dados).length) tocarTrecho(prox, null, ++geracao);
    else proximoCapitulo(true);
  });

  audio.addEventListener('error', () => {
    if (!s.atual) return;
    definir(false, false);
    emitir('erro', new Error('Não consegui tocar este trecho.'));
  });

  // ---------- posição ----------
  function posicao() {
    if (!s.dados) return 0;
    const a = s.atual;
    if (a && Number.isFinite(audio.duration) && audio.duration > 0) {
      const ini = s.dados.frases[a.ini].pos;
      return ini + Math.min(1, audio.currentTime / audio.duration) * a.chars;
    }
    return s.dados.frases[s.frase]?.pos || 0;
  }

  function irParaPos(pos) {
    if (!s.dados) return;
    const a = s.atual;
    if (a && Number.isFinite(audio.duration)) {
      const ini = s.dados.frases[a.ini].pos;
      if (pos >= ini && pos <= ini + a.chars) {
        audio.currentTime = ((pos - ini) / a.chars) * audio.duration;
        emitir('tempo');
        return;
      }
    }
    if (pos < 0) return tocarEm(s.cap, 0, { tocar: s.tocando });
    if (pos > s.dados.chars) return s.tocando ? proximoCapitulo(false) : tocarEm(Math.min(s.cap + 1, s.doc.capitulos.length - 1), 0, { tocar: false });
    return tocarEm(s.cap, fraseNaPos(pos), { tocar: s.tocando });
  }

  // ---------- comandos ----------
  const motor = {
    eventos,
    audio,
    get estado() { return s; },

    async carregar(doc, cap = 0, frase = 0) {
      ++geracao;
      audio.pause();
      audio.removeAttribute('src');
      definir(false, false);
      s.doc = doc;
      s.cap = -1;
      s.dados = null;
      s.atual = null;
      await tocarEm(Math.min(cap, doc.capitulos.length - 1), frase, { tocar: false });
    },

    tocarEm,

    tocar() {
      if (!s.doc) return;
      if (s.atual && audio.src && !audio.ended) {
        aplicarSom();
        audio.play().then(() => definir(true, false)).catch(() => tocarEm(s.cap, s.frase));
        definir(true, false);
        return;
      }
      tocarEm(s.cap, s.frase);
    },

    pausar() {
      ++geracao;
      audio.pause();
      definir(false, false);
    },

    alternar() {
      if (s.tocando) motor.pausar();
      else motor.tocar();
    },

    capituloAnterior() {
      // Como nos apps de música: no meio do capítulo, volta ao começo dele.
      if (posicao() > 300 || s.cap === 0) return tocarEm(s.cap, 0, { tocar: s.tocando });
      return tocarEm(s.cap - 1, 0, { tocar: s.tocando });
    },

    proximoCapitulo() {
      if (s.cap + 1 < s.doc.capitulos.length) return tocarEm(s.cap + 1, 0, { tocar: s.tocando });
    },

    frase(delta) {
      const f = s.frase + delta;
      if (f < 0) return motor.capituloAnterior();
      if (f >= s.dados.frases.length) return motor.proximoCapitulo();
      return tocarEm(s.cap, f, { tocar: s.tocando });
    },

    pular(segundos) {
      if (!s.dados) return;
      return irParaPos(posicao() + segundos * tempo.cps(s.voz));
    },

    irParaFracao(fracao) {
      if (!s.dados) return;
      return irParaPos(fracao * s.dados.chars);
    },

    definirVoz(voz) {
      if (voz === s.voz) return;
      s.voz = voz;
      emitir('voz', voz);
      if (s.dados) tocarEm(s.cap, s.frase, { tocar: s.tocando });
    },

    definirVelocidade(v) {
      s.velocidade = Math.max(0.5, Math.min(3.5, Number(v) || 1));
      aplicarSom();
      emitir('velocidade', s.velocidade);
      emitir('tempo');
    },

    definirVolume(v) {
      s.volume = Math.max(0, Math.min(1, Number(v)));
      aplicarSom();
    },

    // Usado pelo timer de dormir para baixar o som aos poucos.
    abafar(fator) {
      s.abafar = fator;
      aplicarSom();
    },

    posicao,

    // Tempo do capítulo atual, já na velocidade escolhida.
    tempos() {
      if (!s.dados) return { atual: 0, total: 0 };
      return {
        atual: tempo.segundos(posicao(), s.voz, s.velocidade),
        total: tempo.segundos(s.dados.chars, s.voz, s.velocidade),
      };
    },
  };
  return motor;
}
