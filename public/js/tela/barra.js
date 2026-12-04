// A barra do player: controles, barra de tempo do capítulo, velocidade, voz,
// volume e timer. Só reage aos eventos do motor; quem manda é o motor.

import { $, relogio, velocidadeTexto, capa, duracao, espacar } from '../util.js';
import { tempoDoLivro } from '../player/tempo-livro.js';
import { trocarIcone } from '../icones.js';
import { abrirVelocidade } from './painel-velocidade.js';
import { abrirVozes, nomeDaVoz } from './painel-voz.js';
import { abrirDormir } from './painel-dormir.js';
import { mudarPref } from '../prefs.js';
import * as tempo from '../player/tempo.js';
import { rotulo } from '../documento/rotulo.js';

export function ligarBarra(motor, dormir) {
  const s = motor.estado;
  const trilho = $('br-trilho');
  const cheio = trilho.querySelector('.cheio');
  const bolinha = trilho.querySelector('.bolinha');
  const dica = trilho.querySelector('.dica');
  let arrastando = null; // fração enquanto arrasta

  function mostrarFracao(f) {
    cheio.style.transform = `scaleX(${f})`;
    bolinha.style.left = `${f * 100}%`;
  }

  function desenharTempo() {
    const { atual, total } = motor.tempos();
    if (arrastando === null) mostrarFracao(total ? Math.min(1, atual / total) : 0);
    $('br-atual').textContent = relogio(arrastando === null ? atual : arrastando * total);
    $('br-resto').textContent = `-${relogio(Math.max(0, total - (arrastando === null ? atual : arrastando * total)))}`;
  }

  function desenharCapitulo() {
    if (!s.doc || s.cap < 0) return;
    document.body.classList.add('com-barra');
    $('barra').hidden = false;
    const r = rotulo(s.doc, s.cap);
    $('br-cap').textContent = r.nome;
    $('br-livro').textContent = r.contexto ? `${s.doc.titulo} · ${r.contexto}` : s.doc.titulo;
    if ($('br-capa').dataset.doc !== s.doc.info.id) {
      $('br-capa').replaceChildren(capa(s.doc.info));
      $('br-capa').dataset.doc = s.doc.info.id;
    }
    $('br-cap-ant').disabled = false;
    $('br-cap-prox').disabled = s.cap + 1 >= s.doc.capitulos.length;
    desenharTempo();
  }

  // A troca de uma frase para a seguinte também passa por "esperando", mas
  // dura ~20 ms quando a próxima já está pronta. O ícone de carregando só
  // aparece se a espera passar de 0,3 s: sem isso o botão pisca a cada frase.
  let relogioEspera = null;
  function desenharEstado() {
    clearTimeout(relogioEspera);
    if (s.esperando) {
      relogioEspera = setTimeout(() => { if (s.esperando) desenharBotao(true); }, 300);
      desenharBotao(false);
      return;
    }
    desenharBotao(false);
  }

  function desenharBotao(mostrarEspera) {
    const b = $('br-tocar');
    const icone = mostrarEspera ? 'girando' : s.tocando ? 'pausar' : 'tocar';
    if (b.dataset.icone !== icone) trocarIcone(b, icone);
    b.classList.toggle('esperando', mostrarEspera);
    b.title = s.tocando ? 'Pausar (espaço)' : 'Tocar (espaço)';
    document.body.classList.toggle('tocando', s.tocando && !mostrarEspera);
  }

  function desenharVelocidade() {
    $('br-velocidade').textContent = velocidadeTexto(s.velocidade);
    $('br-velocidade').classList.toggle('mudada', s.velocidade !== 1);
  }

  // "faltam 6 h 20 min do livro · 23%": o livro inteiro, não só a faixa.
  const desenharLivro = espacar(() => {
    if (!s.doc) return;
    const { total, resta } = tempoDoLivro(motor);
    const pct = total ? Math.round(((total - resta) / total) * 100) : 0;
    $('br-livro-resta').textContent = `faltam ${duracao(resta)} do livro · ${pct}%`;
  }, 1000);

  async function desenharVoz() {
    $('br-voz-nome').textContent = await nomeDaVoz(s.voz);
  }

  // Volume: a parte cheia da régua sai de --vol (o CSS pinta o trilho), e o
  // ícone tem três estados: mudo, baixo e alto.
  function desenharVolume() {
    const regua = $('br-volume');
    const pct = Math.round(s.volume * 100);
    regua.value = s.volume;
    regua.style.setProperty('--vol', `${pct}%`);
    regua.title = `Volume ${pct}%`;
    const icone = s.volume === 0 ? 'mudo' : s.volume < 0.5 ? 'volume-baixo' : 'volume';
    if ($('br-mudo').dataset.icone !== icone) trocarIcone($('br-mudo'), icone);
    $('br-mudo').title = s.volume === 0 ? 'Com som (M)' : 'Sem som (M)';
    $('br-mudo').classList.toggle('mudo', s.volume === 0);
  }

  // ---------- trilho: clicar e arrastar ----------
  const fracaoDe = (e) => {
    const r = trilho.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  };
  trilho.addEventListener('pointermove', (e) => {
    const f = fracaoDe(e);
    const { total } = motor.tempos();
    dica.textContent = relogio(f * total);
    dica.style.left = `${f * 100}%`;
    if (arrastando !== null) {
      arrastando = f;
      mostrarFracao(f);
      desenharTempo();
    }
  });
  trilho.addEventListener('pointerdown', (e) => {
    trilho.setPointerCapture(e.pointerId);
    arrastando = fracaoDe(e);
    mostrarFracao(arrastando);
  });
  trilho.addEventListener('pointerup', () => {
    if (arrastando === null) return;
    const f = arrastando;
    arrastando = null;
    motor.irParaFracao(f);
  });

  // ---------- botões ----------
  $('br-tocar').addEventListener('click', () => motor.alternar());
  $('br-voltar').addEventListener('click', () => motor.pular(-15));
  $('br-avancar').addEventListener('click', () => motor.pular(15));
  $('br-cap-ant').addEventListener('click', () => motor.capituloAnterior());
  $('br-cap-prox').addEventListener('click', () => motor.proximoCapitulo());
  $('br-velocidade').addEventListener('click', (e) => abrirVelocidade(e.currentTarget, motor));
  $('br-voz').addEventListener('click', (e) => abrirVozes(e.currentTarget, motor, (v) => { $('br-voz-nome').textContent = v.nome; }));
  $('br-dormir').addEventListener('click', (e) => abrirDormir(e.currentTarget, dormir));
  $('br-esq').addEventListener('click', () => { if (s.doc) location.hash = `#/livro/${s.doc.info.id}`; });

  let volumeAntes = 1;
  $('br-mudo').addEventListener('click', () => {
    if (s.volume > 0) {
      volumeAntes = s.volume;
      motor.definirVolume(0);
    } else motor.definirVolume(volumeAntes || 1);
    mudarPref('volume', s.volume);
    desenharVolume();
  });
  $('br-volume').addEventListener('input', (e) => {
    motor.definirVolume(Number(e.target.value));
    mudarPref('volume', s.volume);
    desenharVolume();
  });

  // ---------- eventos do motor ----------
  const ev = motor.eventos;
  ev.addEventListener('capitulo', desenharCapitulo);
  ev.addEventListener('tempo', desenharTempo);
  ev.addEventListener('estado', desenharEstado);
  ev.addEventListener('velocidade', desenharVelocidade);
  ev.addEventListener('voz', desenharVoz);
  for (const nome of ['capitulo', 'tempo', 'velocidade', 'voz']) ev.addEventListener(nome, desenharLivro);

  desenharEstado();
  desenharVelocidade();
  desenharVoz();
  desenharVolume();

  return {
    timer(estado) {
      $('br-dormir').classList.toggle('ativo', Boolean(estado.modo));
      $('br-dormir-resto').textContent = estado.texto;
    },
    desenharVoz,
    // A medida de caracteres por segundo muda com o uso: a barra acompanha.
    cps: () => tempo.cps(s.voz),
  };
}
