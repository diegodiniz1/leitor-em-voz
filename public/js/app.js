// Entrada da tela: liga as peças e troca entre biblioteca e livro pelo
// endereço (#/ e #/livro/<id>).

import { $, aviso } from './util.js';
import { aplicarIcones } from './icones.js';
import { carregarPrefs, pref, mudarPref } from './prefs.js';
import { criarMotor } from './player/motor.js';
import { criarDormir } from './player/dormir.js';
import { ligarSessaoMidia } from './player/sessao-midia.js';
import { ligarProgresso } from './progresso.js';
import { ligarBarra } from './tela/barra.js';
import { ligarFaixas } from './tela/faixas.js';
import { ligarLeitor } from './tela/leitor.js';
import { ligarBiblioteca } from './tela/biblioteca.js';
import { ligarImportar } from './tela/importar.js';
import { ligarAtalhos } from './tela/atalhos.js';
import { ligarBandeira } from './tela/anotacoes/bandeira.js';
import { ligarListaMarcacoes } from './tela/anotacoes/lista.js';
import { abrirTodasMarcacoes } from './tela/anotacoes/todas.js';
import { ligarBusca } from './tela/busca.js';
import { ligarGeracao } from './player/geracao.js';

async function iniciar() {
  aplicarIcones();
  await carregarPrefs();

  const motor = criarMotor();
  motor.estado.voz = pref('voz');
  motor.definirVelocidade(pref('velocidade'));
  motor.definirVolume(pref('volume'));

  let barra = null;
  const dormir = criarDormir(motor, (estado) => barra?.timer(estado));
  barra = ligarBarra(motor, dormir);
  const faixas = ligarFaixas(motor);
  const leitor = ligarLeitor(motor);
  ligarProgresso(motor);
  ligarSessaoMidia(motor);
  ligarGeracao(motor);
  const bandeira = ligarBandeira(motor);
  ligarListaMarcacoes(motor);
  ligarBusca(motor);
  ligarAtalhos(motor, { alternarModo: leitor.alternarModo, voltarAoTrecho: leitor.voltarAoTrecho, marcar: bandeira.marcar });

  motor.eventos.addEventListener('erro', (e) => aviso(e.detail.message, { erro: true, ms: 7000 }));
  motor.eventos.addEventListener('fim', () => aviso('Fim do livro.'));
  motor.eventos.addEventListener('dormiu', () => aviso('Timer: parei no fim da faixa.'));
  // PDF: quando a medição por trás termina um capítulo, a duração se ajusta.
  motor.eventos.addEventListener('capitulo', () => {
    const doc = motor.estado.doc;
    if (doc && !doc.aoMedir) doc.aoMedir = () => faixas.desenharDuracoes();
  });

  const biblioteca = ligarBiblioteca({ abrir: (id, opcoes) => abrirLivro(id, opcoes) });
  const importar = ligarImportar({ aoImportar: (doc) => { biblioteca.carregar(); location.hash = `#/livro/${doc.id}`; } });
  $('bib-adicionar').addEventListener('click', importar.abrir);
  $('bib-vazio-adicionar').addEventListener('click', importar.abrir);
  $('bib-tema').addEventListener('click', () => {
    const ordem = ['escuro', 'sepia', 'claro'];
    mudarPref('tema', ordem[(ordem.indexOf(pref('tema')) + 1) % ordem.length]);
  });

  $('bib-marcas').addEventListener('click', () => abrirTodasMarcacoes((id, ir) => abrirLivro(id, { ir })));

  // O que vale na próxima abertura: tocar já, ou ir a um trecho (marcação).
  let aoAbrir = {};
  function abrirLivro(id, { tocar = false, ir = null } = {}) {
    aoAbrir = { tocar, ir };
    if (location.hash === `#/livro/${id}`) rota();
    else location.hash = `#/livro/${id}`;
  }

  function rota() {
    const m = /^#\/livro\/([a-f0-9]{10})$/.exec(location.hash);
    if (m) {
      const opcoes = aoAbrir;
      aoAbrir = {};
      leitor.abrir(m[1], opcoes);
    } else {
      leitor.mostrarBiblioteca();
      biblioteca.carregar();
    }
  }
  addEventListener('hashchange', rota);
  rota();
  window.leitorPronto = true;
}

iniciar().catch((err) => {
  console.error(err);
  aviso(`O leitor não abriu: ${err.message}`, { erro: true, ms: 15000 });
});
