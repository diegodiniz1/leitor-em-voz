// A leitura passou por uma figura: a rolagem para nela por uns segundos, com o
// resto do texto esmaecido, enquanto a voz continua. Passado o tempo, a tela
// volta para a frase em destaque. Pausado, ou com a pessoa lendo em outro
// ponto, nada muda.

const PARADA_MS = 4000;

export function ligarFiguraNaLeitura(motor, { artigo, rolagem, solto, voltarAoDestaque }) {
  const s = motor.estado;
  let cena = null; // { figura, parada }
  let relogio = null;

  function apagar() {
    clearTimeout(relogio);
    artigo.classList.remove('mostrando-figura');
    for (const el of artigo.querySelectorAll('.em-cena, .em-cena-texto')) el.classList.remove('em-cena', 'em-cena-texto');
    if (cena) cena.parada = false;
  }

  function sair() {
    apagar();
    cena = null;
  }

  // Figura e legenda juntas no meio; se não cabem, a figura começa no alto.
  function enquadrar(figura, ultimo) {
    const tela = rolagem.getBoundingClientRect();
    const cima = figura.getBoundingClientRect().top;
    const altura = ultimo.getBoundingClientRect().bottom - cima;
    const sobra = Math.max(16, (tela.height - altura) / 2);
    rolagem.scrollBy({ top: cima - tela.top - sobra, behavior: 'smooth' });
  }

  // Chamado a cada frase. Devolve true enquanto a rolagem está parada na figura.
  function cuidar() {
    if (!s.tocando || solto() || !rolagem.offsetParent) {
      sair();
      return false;
    }
    const el = artigo.children[s.dados?.frases[s.frase]?.bloco];
    // Parada em andamento: a voz segue, e o trecho lido continua aceso.
    if (cena?.parada) {
      el?.classList.add('em-cena-texto');
      return true;
    }
    const figura = el?.previousElementSibling;
    if (!figura?.classList.contains('figura')) {
      cena = null;
      return false;
    }
    if (cena?.figura === figura) return false; // esta já foi mostrada
    cena = { figura, parada: true };
    figura.classList.add('em-cena');
    el.classList.add('em-cena-texto');
    artigo.classList.add('mostrando-figura');
    enquadrar(figura, el.classList.contains('legenda') ? el : figura);
    relogio = setTimeout(() => {
      apagar();
      if (!solto()) voltarAoDestaque();
    }, PARADA_MS);
    return true;
  }

  motor.eventos.addEventListener('estado', () => { if (!s.tocando) sair(); });
  motor.eventos.addEventListener('capitulo', sair);
  // A pessoa rolou por conta própria: a parada acaba na hora.
  rolagem.addEventListener('wheel', sair, { passive: true });
  rolagem.addEventListener('touchmove', sair, { passive: true });

  return { cuidar };
}
