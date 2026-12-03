// Tempo estimado. A voz não diz de antemão quanto um capítulo dura; o leitor
// mede quantos caracteres por segundo cada voz fala (a cada trecho tocado) e
// usa essa medida para a duração dos capítulos, a barra e o "faltam".

// Ponto de partida medido nas vozes daqui (letras por segundo a 1×): as do
// Edge, do Kokoro e do Piper ~16, as naturais do Narrador ~20, as clássicas
// do Windows ~14. Um
// padrão longe do real faz o relógio andar para trás enquanto aprende.
function padrao(voz) {
  const v = String(voz);
  if (v.startsWith('edge:') || v.startsWith('local:')) return 16;
  if (/\(Natural\)/.test(v)) return 20;
  return 14;
}
const medidas = new Map();

function chave(voz) {
  return `cps:${voz}`;
}

export function cps(voz) {
  if (!medidas.has(voz)) {
    const salvo = Number(localStorage.getItem(chave(voz)));
    medidas.set(voz, salvo > 4 && salvo < 40 ? salvo : padrao(voz));
  }
  return medidas.get(voz);
}

// Aprende com um trecho tocado: média que anda devagar, para um trecho
// esquisito (só um título) não bagunçar a estimativa.
export function aprender(voz, chars, segundos) {
  if (!(segundos > 1.5) || chars < 40) return;
  const medida = chars / segundos;
  if (medida < 4 || medida > 40) return;
  const novo = cps(voz) * 0.85 + medida * 0.15;
  medidas.set(voz, novo);
  localStorage.setItem(chave(voz), novo.toFixed(2));
}

// Segundos para ouvir `chars` caracteres na voz e velocidade dadas.
export function segundos(chars, voz, velocidade = 1) {
  return chars / cps(voz) / (velocidade || 1);
}
