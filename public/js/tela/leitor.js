// Tela do livro aberto: lateral (capa, ouvir, capítulos) e palco (texto, PDF
// ou o "tocando agora" grande). O capítulo mostrado é sempre o do player.

import { $, criar, capa, aviso, contagem } from '../util.js';
import { trocarIcone } from '../icones.js';
import { api } from '../api.js';
import { pref, mudarPref } from '../prefs.js';
import { abrirLivro } from '../documento/livro.js';
import { abrirPdf } from '../documento/pdf.js';
import { rotulo } from '../documento/rotulo.js';
import { aplicarVozDoLivro } from '../player/voz-lingua.js';
import { carregarAnotacoes } from '../anotacoes.js';
import { abrirAparencia } from './painel-aparencia.js';
import { ligarTexto } from './texto.js';
import { ligarPdfVista } from './pdf-vista.js';

export function ligarLeitor(motor) {
  const s = motor.estado;
  const texto = ligarTexto(motor);
  const pdf = ligarPdfVista(motor);
  let abrindo = null;

  function origemTexto(info) {
    const o = info.origem || {};
    if (o.link) {
      try { return new URL(o.link).hostname; } catch { return o.link; }
    }
    if (o.arquivo) return o.arquivo;
    return o.colado ? 'texto colado' : '';
  }

  function desenharLateral() {
    const info = s.doc.info;
    $('lt-capa').replaceChildren(capa(s.doc.info));
    $('lt-titulo').textContent = s.doc.titulo;
    $('lt-sub').textContent = [s.doc.tipo === 'pdf' ? (s.doc.paginas ? `PDF · ${contagem(s.doc.paginas, 'página', 'páginas')}` : 'PDF') : 'Livro', origemTexto(info)].filter(Boolean).join(' · ');
  }

  function desenharTopo() {
    if (!s.doc || s.cap < 0) return;
    const r = rotulo(s.doc, s.cap);
    $('pt-cap').replaceChildren(r.contexto ? criar('small', { texto: r.contexto }) : '', r.nome);
    $('ag-cap').textContent = r.nome;
    $('ag-livro').textContent = r.contexto ? `${s.doc.titulo} · ${r.contexto}` : s.doc.titulo;
    const pct = s.doc.info.progresso?.pct;
    $('lt-progresso').textContent = pct ? `${Math.round(pct)}% ouvido` : '';
  }

  function desenharBotaoOuvir() {
    const b = $('lt-tocar');
    const ja = (s.doc?.info.progresso?.pct || 0) > 0;
    const texto = s.tocando ? 'Pausar' : ja ? 'Continuar' : 'Ouvir';
    b.replaceChildren(criar('span', { 'data-icone': s.tocando ? 'pausar' : 'tocar' }), criar('span', { texto }));
    // O nome para o leitor de tela não depende do ícone que a troca redesenha.
    b.setAttribute('aria-label', texto);
    trocarIcone(b.firstChild, s.tocando ? 'pausar' : 'tocar');
  }

  function aplicarModo() {
    const capaModo = pref('modo') === 'capa';
    const ehPdf = s.doc?.tipo === 'pdf';
    // PDF abre como texto no fundo do app; a página original é escolha.
    const pagina = ehPdf && pref('pdfPagina') === true;
    $('palco-texto').hidden = capaModo || pagina;
    $('palco-pdf').hidden = capaModo || !pagina;
    $('palco-capa').hidden = !capaModo;
    trocarIcone($('pt-modo'), capaModo ? 'texto' : 'capa');
    $('pt-modo').title = capaModo ? 'Mostrar o texto (T)' : 'Mostrar só a capa (T)';
    $('pt-pagina').hidden = !ehPdf || capaModo;
    trocarIcone($('pt-pagina'), pagina ? 'texto' : 'arquivo');
    $('pt-pagina').title = pagina ? 'Ler como texto' : 'Ver a página original do PDF';
    if (capaModo && s.doc) $('ag-capa').replaceChildren(capa(s.doc.info));
    if (!capaModo) (pagina ? pdf : texto).centralizar();
    $('voltar-leitura').hidden = true;
  }

  // Tela larga: o sumário fica ao lado, e abrir ou fechar vira preferência.
  // Tela estreita (celular): o sumário cobre o texto quando aberto pelo botão
  // do topo e fecha ao escolher uma faixa; o botão do topo fica sempre lá.
  const estreita = matchMedia('(max-width: 760px)');
  function aplicarLateral() {
    if (estreita.matches) {
      document.body.classList.remove('sem-lateral');
      $('pt-lateral').hidden = false;
      return;
    }
    document.body.classList.remove('lateral-aberta');
    const aberta = pref('sumario') !== false;
    document.body.classList.toggle('sem-lateral', !aberta);
    $('pt-lateral').hidden = aberta;
  }
  estreita.addEventListener('change', aplicarLateral);
  const fecharNoCelular = () => document.body.classList.remove('lateral-aberta');

  // `ir`: { cap, frase } para abrir num trecho (uma marcação) em vez do ponto salvo.
  async function abrir(id, { tocar = false, ir = null } = {}) {
    $('tela-biblioteca').hidden = true;
    $('tela-leitor').hidden = false;
    if (s.doc?.info.id === id) {
      aplicarModo();
      if (ir) await motor.tocarEm(ir.cap, ir.frase, { tocar: s.tocando });
      if (tocar && !s.tocando) motor.tocar();
      return;
    }
    if (abrindo === id) return;
    abrindo = id;
    try {
      const info = await api.get(`/api/docs/${id}`);
      const doc = info.tipo === 'pdf' ? await abrirPdf(info) : await abrirLivro(info);
      // Pausar antes de trocar: o progresso do livro anterior fica gravado nele.
      if (s.tocando) motor.pausar();
      try { s.doc?.fechar(); } catch { /* fechar o anterior não pode impedir de abrir o próximo */ }
      texto.esquecer();
      carregarAnotacoes(id);
      const pos = ir || info.progresso?.pos || { cap: 0, frase: 0 };
      await motor.carregar(doc, pos.cap || 0, pos.frase || 0);
      await aplicarVozDoLivro(motor);
      desenharLateral();
      desenharTopo();
      aplicarModo();
      desenharBotaoOuvir();
      if (tocar) motor.tocar();
    } catch (err) {
      aviso(`Não consegui abrir: ${err.message}`, { erro: true });
      location.hash = '';
    } finally {
      abrindo = null;
    }
  }

  // ---------- botões ----------
  $('lt-voltar').addEventListener('click', () => { location.hash = ''; });
  $('lt-tocar').addEventListener('click', () => motor.alternar());
  $('lt-fechar').addEventListener('click', () => {
    if (estreita.matches) return fecharNoCelular();
    mudarPref('sumario', false);
    aplicarLateral();
  });
  $('pt-lateral').addEventListener('click', () => {
    if (estreita.matches) return document.body.classList.add('lateral-aberta');
    mudarPref('sumario', true);
    aplicarLateral();
  });
  // No celular, escolher uma faixa ou uma marcação leva de volta ao texto.
  motor.eventos.addEventListener('capitulo', fecharNoCelular);
  $('pt-modo').addEventListener('click', alternarModo);
  $('pt-pagina').addEventListener('click', () => {
    mudarPref('pdfPagina', pref('pdfPagina') !== true);
    aplicarModo();
  });
  $('pt-tipo').addEventListener('click', (e) => abrirAparencia(e.currentTarget));

  function alternarModo() {
    mudarPref('modo', pref('modo') === 'capa' ? 'texto' : 'capa');
    aplicarModo();
  }

  // ---------- eventos do motor ----------
  const ev = motor.eventos;
  ev.addEventListener('capitulo', () => { desenharTopo(); });
  ev.addEventListener('estado', desenharBotaoOuvir);
  ev.addEventListener('frase', () => {
    if (!s.dados) return;
    $('ag-frase').textContent = s.dados.frases[s.frase]?.texto || '';
  });

  aplicarLateral();

  return {
    abrir,
    alternarModo,
    // Tecla C: volta a tela para a frase em destaque e torna a acompanhar.
    voltarAoTrecho() {
      if (!s.doc || pref('modo') === 'capa') return;
      (s.doc.tipo === 'pdf' && pref('pdfPagina') === true ? pdf : texto).voltar();
    },
    mostrarBiblioteca() {
      $('tela-leitor').hidden = true;
      $('tela-biblioteca').hidden = false;
    },
  };
}
