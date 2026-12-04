// Bandeira do topo do texto (e a tecla B): marca a frase que está tocando.
// Na frase já marcada, tira o marcador. A bandeira fica acesa enquanto a
// frase em destaque tem marcador.

import { $, aviso } from '../../util.js';
import { rotulo } from '../../documento/rotulo.js';
import { eventos, marcadorEm, criarAnotacao, apagarAnotacao, restaurarAnotacao } from '../../anotacoes.js';

export function ligarBandeira(motor) {
  const s = motor.estado;
  const botao = $('pt-marcar');

  function desenhar() {
    const ativo = Boolean(s.doc && s.dados && marcadorEm(s.doc.info.id, s.cap, s.frase));
    botao.classList.toggle('ativo', ativo);
    botao.title = ativo ? 'Tirar o marcador desta frase (B)' : 'Marcar a frase que está tocando (B)';
  }

  function marcar() {
    if (!s.doc || !s.dados || s.cap < 0) return;
    const docId = s.doc.info.id;
    const ja = marcadorEm(docId, s.cap, s.frase);
    if (ja) {
      const copia = { ...ja };
      apagarAnotacao(docId, ja.id);
      aviso('Marcador tirado.', { acao: { texto: 'Desfazer', fn: () => restaurarAnotacao(docId, copia) } });
      return;
    }
    criarAnotacao(docId, {
      tipo: 'marcador',
      cap: s.cap,
      ini: s.frase,
      fim: s.frase + 1,
      texto: s.dados.frases[s.frase]?.texto || '',
      onde: rotulo(s.doc, s.cap).onde,
      versao: s.doc.info.versao,
    });
    aviso('Marcador salvo. Está em Marcações, no sumário.');
  }

  botao.addEventListener('click', marcar);
  motor.eventos.addEventListener('frase', desenhar);
  motor.eventos.addEventListener('capitulo', desenhar);
  eventos.addEventListener('mudou', desenhar);

  return { marcar };
}
