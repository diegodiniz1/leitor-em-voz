// Busca no livro inteiro: a lupa no topo do texto (ou Ctrl+F). Procura sem
// diferença de maiúscula e acento, capítulo por capítulo, e mostra cada frase
// achada com o capítulo; clicar vai até ela (tocando, continua tocando de lá).

import { $, criar } from '../util.js';
import { abrirBalao, fecharBalao } from './baloes.js';
import { rotulo } from '../documento/rotulo.js';

const LIMITE = 300;
const MINIMO = 2;

// "Ação" → "acao": a busca acha "acao", "ação" e "AÇÃO".
const simples = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Trecho em volta do achado, com o achado em negrito.
function trecho(texto, ini, fim) {
  const antes = texto.slice(Math.max(0, ini - 70), ini);
  const depois = texto.slice(fim, fim + 110);
  return criar('span', { class: 'busca-trecho' },
    (ini > 70 ? '…' : '') + antes,
    criar('mark', { texto: texto.slice(ini, fim) }),
    depois + (fim + 110 < texto.length ? '…' : ''));
}

export function ligarBusca(motor) {
  const s = motor.estado;
  const botao = $('pt-buscar');
  let ultima = ''; // a última busca do livro aberto, para reabrir com ela
  let docDaBusca = null;

  function abrir() {
    if (!s.doc) return;
    if (docDaBusca !== s.doc) {
      ultima = '';
      docDaBusca = s.doc;
    }
    const campo = criar('input', { class: 'campo busca', type: 'search', placeholder: 'Buscar no livro', 'aria-label': 'Buscar no livro' });
    campo.value = ultima;
    const estado = criar('p', { class: 'suave busca-estado' });
    const lista = criar('ol', { class: 'busca-lista' });
    const raiz = criar('div', { class: 'busca-livro' }, campo, estado, lista);
    let rodada = 0;
    if (!abrirBalao(botao, raiz, { aoFechar: () => { rodada++; } })) return;

    async function buscar() {
      const minha = ++rodada;
      const termo = campo.value.trim();
      ultima = termo;
      lista.replaceChildren();
      if (termo.length < MINIMO) {
        estado.textContent = termo ? 'Digite ao menos 2 letras.' : '';
        return;
      }
      const alvo = simples(termo);
      const doc = s.doc;
      let achados = 0;
      for (let cap = 0; cap < doc.capitulos.length; cap++) {
        estado.textContent = `Procurando… ${cap + 1} de ${doc.capitulos.length}`;
        const dados = await doc.carregar(cap).catch(() => null);
        if (minha !== rodada) return;
        if (!dados) continue;
        const onde = rotulo(doc, cap).onde;
        dados.frases.forEach((f, i) => {
          if (achados >= LIMITE) return;
          const p = simples(f.texto).indexOf(alvo);
          if (p < 0) return;
          achados++;
          // A forma simples tem o mesmo tamanho que o texto quando o acento
          // vem junto da letra (NFC); a posição vale nos dois.
          const li = criar('li', { class: 'busca-item', tabindex: 0 },
            criar('span', { class: 'busca-onde', texto: onde }),
            trecho(f.texto, p, p + termo.length));
          const ir = () => {
            fecharBalao();
            motor.tocarEm(cap, i, { tocar: s.tocando });
          };
          li.addEventListener('click', ir);
          li.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); });
          lista.append(li);
        });
        if (achados >= LIMITE) break;
        // Deixa a tela respirar entre capítulos (PDF grande lê página por página).
        await new Promise((r) => setTimeout(r, 0));
      }
      if (minha !== rodada) return;
      estado.textContent = !achados ? 'Nada achado no livro.'
        : achados >= LIMITE ? `Os primeiros ${LIMITE} achados.` : `${achados} ${achados === 1 ? 'achado' : 'achados'}.`;
    }

    let espera = null;
    campo.addEventListener('input', () => {
      clearTimeout(espera);
      espera = setTimeout(buscar, 300);
    });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { clearTimeout(espera); buscar(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); lista.querySelector('.busca-item')?.focus(); }
    });
    campo.focus();
    campo.select();
    if (ultima) buscar();
  }

  botao.addEventListener('click', abrir);
  // Ctrl+F no livro aberto busca no livro inteiro, não só no capítulo da tela.
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !$('tela-leitor').hidden && s.doc) {
      e.preventDefault();
      abrir();
    }
  });

  return { abrir };
}
