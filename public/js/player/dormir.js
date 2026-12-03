// Timer de dormir: para depois de N minutos (baixando o som nos últimos 10 s)
// ou no fim do capítulo. O relógio só anda enquanto o timer está ligado.

const ABAFAR_S = 10;

export function criarDormir(motor, aoMudar) {
  let fim = 0;
  let modo = null; // null | 'minutos' | 'capitulo'
  let relogio = null;

  function desligar() {
    clearInterval(relogio);
    relogio = null;
    fim = 0;
    modo = null;
    motor.estado.pararNoFimDoCapitulo = false;
    motor.abafar(1);
    aoMudar(estado());
  }

  function passo() {
    if (!motor.estado.tocando) return; // pausado: o tempo do timer não corre
    const falta = (fim - Date.now()) / 1000;
    if (falta <= 0) {
      motor.pausar();
      desligar();
      return;
    }
    motor.abafar(falta < ABAFAR_S ? Math.max(0.05, falta / ABAFAR_S) : 1);
    aoMudar(estado());
  }

  let ultimoPasso = Date.now();
  function contar() {
    // Pausado não gasta o timer: empurra o fim pelo tempo que ficou parado.
    const agora = Date.now();
    if (!motor.estado.tocando) fim += agora - ultimoPasso;
    ultimoPasso = agora;
    passo();
  }

  function estado() {
    if (modo === 'capitulo') return { modo, texto: 'fim do cap.' };
    if (modo === 'minutos') {
      const min = Math.max(0, Math.ceil((fim - Date.now()) / 60000));
      return { modo, texto: `${min} min`, minutosRestantes: min };
    }
    return { modo: null, texto: '' };
  }

  motor.eventos.addEventListener('dormiu', () => desligar());

  return {
    estado,
    desligar,
    minutos(m) {
      desligar();
      modo = 'minutos';
      fim = Date.now() + m * 60000;
      ultimoPasso = Date.now();
      relogio = setInterval(contar, 1000);
      aoMudar(estado());
    },
    fimDoCapitulo() {
      desligar();
      modo = 'capitulo';
      motor.estado.pararNoFimDoCapitulo = true;
      aoMudar(estado());
    },
  };
}
