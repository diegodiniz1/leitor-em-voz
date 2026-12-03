// Parágrafos e títulos de uma página de PDF, para o PDF ser lido como texto no
// fundo do app (e não como a imagem da folha). Pelas linhas da página:
// - a margem é a posição mais comum do começo das linhas;
// - linha que começa recuada (mais que meia letra) abre parágrafo;
// - espaço entre linhas bem maior que o normal abre parágrafo (troca de cena);
// - linha curta e sozinha ("Parte I", "1.", "PRÓLOGO", "***") é título: vem
//   depois de fim de frase, de espaço grande ou do começo da página, e não
//   termina como frase (número com ponto vale);
// - linha que é só número no alto ou no pé da página é número de página.

const FIM_DE_FRASE = /[.!?…:"”»)]\s*$/;
const NUMERO_DE_CAPITULO = /^\s*(\d+|[ivxlcdm]+)\.?\s*$/i;

// linhas: [{ ini, x, y, h }] na ordem da página; ini = posição no texto da página.
export function paragrafosDaPagina(linhas, texto) {
  const inicios = new Set();
  const titulos = []; // [{ ini, fim }] na página
  const numerosDePagina = []; // [{ ini, fim }]
  if (!linhas.length) return { inicios, titulos, numerosDePagina, nLinhas: 0 };
  linhas.forEach((l, i) => { l.fim = i + 1 < linhas.length ? linhas[i + 1].ini : texto.length; l.texto = texto.slice(l.ini, l.fim).trim(); });

  const conta = new Map();
  for (const l of linhas) conta.set(Math.round(l.x), (conta.get(Math.round(l.x)) || 0) + 1);
  const margem = [...conta.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  const alturas = linhas.map((l) => l.h).sort((a, b) => a - b);
  const corpo = alturas[Math.floor(alturas.length / 2)] || 10;
  const passos = [];
  for (let i = 1; i < linhas.length; i++) passos.push(Math.abs(linhas[i - 1].y - linhas[i].y));
  const passo = passos.sort((a, b) => a - b)[Math.floor(passos.length / 2)] || corpo * 1.3;

  linhas.forEach((l, i) => {
    const borda = i === 0 || i === linhas.length - 1;
    if (borda && linhas.length > 1 && /^\d{1,4}$/.test(l.texto)) {
      numerosDePagina.push({ ini: l.ini, fim: l.fim });
      return;
    }
    const anterior = linhas[i - 1];
    const afastada = anterior && Math.abs(anterior.y - l.y) > passo * 1.6;
    const recuada = l.x > margem + corpo * 0.5;
    const aposFrase = !anterior || afastada || FIM_DE_FRASE.test(anterior.texto);
    const maiusculas = /\p{L}/u.test(l.texto) && l.texto === l.texto.toUpperCase();
    const curta = l.texto.length > 0 && l.texto.length <= (maiusculas ? 80 : 40);
    // Linha seguinte que começa com minúscula continua a frase: não é título
    // ("Para Miriam e Holly, por provarem / repetidas vezes…").
    const seguinte = linhas[i + 1];
    const continua = seguinte && !(Math.abs(seguinte.y - l.y) > passo * 1.6) && /^\p{Ll}/u.test(seguinte.texto);
    const titulo = curta && aposFrase && !continua && (NUMERO_DE_CAPITULO.test(l.texto) || !/[.!?…,;:—–-]$/.test(l.texto)) && (l.h > corpo * 1.1 || afastada || !anterior || NUMERO_DE_CAPITULO.test(l.texto) || maiusculas);
    if (titulo) titulos.push({ ini: l.ini, fim: l.fim });
    if (recuada || afastada || titulo) inicios.add(l.ini);
  });
  return { inicios, titulos, numerosDePagina, nLinhas: linhas.length };
}
