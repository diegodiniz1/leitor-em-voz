// Acompanhar a leitura: a tela segue a frase lida até a pessoa rolar por conta
// própria (roda, dedo, teclado ou a barra de rolagem). Daí em diante ela fica
// parada onde a pessoa deixou, tocando ou pausado, e só volta a seguir quando:
// - aperta o botão "Voltar à frase em destaque" ou a tecla C;
// - clica numa frase;
// - rola de volta até a frase em destaque, depois de ter saído dela;
// - o capítulo troca.
// O texto e o PDF usam uma peça cada, sobre o mesmo botão; só age a que está
// à vista.

import { $ } from '../util.js';

// `naVista()`: a frase em destaque aparece na área de leitura.
// `irAte()`: rola até a frase em destaque.
export function ligarAcompanhar({ rolagem, naVista, irAte }) {
  const botao = $('voltar-leitura');
  let solto = false;
  let saiu = false; // a frase em destaque já ficou fora da vista desde que soltou

  const ativa = () => !rolagem.hidden && rolagem.isConnected;

  function atualizar() {
    if (!ativa()) return;
    const vendo = naVista();
    if (solto && !vendo) saiu = true;
    // Rolou de volta até a frase: volta a acompanhar sozinho.
    if (solto && saiu && vendo) {
      solto = false;
      saiu = false;
    }
    botao.hidden = !solto || vendo;
  }

  function soltar() {
    solto = true;
  }

  function seguir() {
    solto = false;
    saiu = false;
    botao.hidden = true;
  }

  function voltar() {
    if (!ativa()) return;
    seguir();
    irAte();
  }

  rolagem.addEventListener('wheel', soltar, { passive: true });
  rolagem.addEventListener('touchmove', soltar, { passive: true });
  rolagem.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) soltar();
  });
  // Clique à direita da área útil é na barra de rolagem.
  rolagem.addEventListener('pointerdown', (e) => {
    if (e.target === rolagem && e.offsetX >= rolagem.clientWidth) soltar();
  });
  rolagem.addEventListener('scroll', atualizar, { passive: true });
  botao.addEventListener('click', voltar);

  return {
    get solto() { return solto; },
    atualizar,
    seguir,
    voltar,
  };
}
