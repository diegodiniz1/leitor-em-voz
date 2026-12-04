// Balão de vozes: português primeiro, busca, e um botão para ouvir a amostra
// de cada voz antes de escolher.

import { api } from '../api.js';
import { criar, aviso } from '../util.js';
import { svg } from '../icones.js';
import { abrirBalao } from './baloes.js';
import { escolherVoz } from '../player/voz-lingua.js';
import { blocoGeracao } from './painel-geracao.js';

const ORDEM = [
  'Escolhidas em português (sem internet)',
  'Escolhidas em inglês (sem internet)',
  'Português do Brasil',
  'Português de Portugal',
  'Multilíngues (leem português com sotaque)',
  'Instaladas no Windows (offline)',
  'Instaladas no Mac (offline)',
  'Outros idiomas',
];

let lista = null;
let kokoroInstalado = true;
export async function vozes() {
  if (!lista) {
    const r = await api.get('/api/vozes');
    lista = r.vozes;
    kokoroInstalado = r.kokoro?.instalado !== false;
    for (const a of r.avisos || []) aviso(a, { erro: true });
  }
  return lista;
}

// Cartão do Kokoro no topo do balão, enquanto ele não foi baixado: o botão
// instala por trás (modulos/vozes/kokoro-instalar.js) e o cartão mostra o
// andamento. Pronto, a lista de vozes se refaz com as dele.
function cartaoKokoro(aoInstalar) {
  const texto = criar('p', { class: 'suave', texto: 'As melhores vozes sem internet, em português (Santa, Alex, Dora) e inglês. Baixa uma vez só e ocupa cerca de 600 MB no disco.' });
  const botao = criar('button', { class: 'botao principal', type: 'button', texto: 'Baixar vozes Kokoro' });
  const andamento = criar('div', { class: 'kokoro-andamento', hidden: true }, criar('span'));
  const cartao = criar('div', { class: 'kokoro-cartao' }, criar('strong', { texto: 'Vozes Kokoro' }), texto, andamento, botao);
  let vigia = null;
  function mostrar(e) {
    if (e.fase === 'erro') {
      texto.textContent = `Não consegui baixar: ${e.erro}`;
      botao.hidden = false;
      botao.textContent = 'Tentar de novo';
      andamento.hidden = true;
      return true;
    }
    if (e.instalado || e.fase === 'pronto') {
      cartao.remove();
      aoInstalar();
      return true;
    }
    if (e.fase === 'pacotes' || e.fase === 'modelo') {
      botao.hidden = true;
      andamento.hidden = false;
      andamento.firstChild.style.transform = `scaleX(${e.fase === 'modelo' ? Math.max(0.03, e.pct / 100) : 0.02})`;
      texto.textContent = e.fase === 'pacotes' ? 'Instalando o motor do Kokoro…' : `Baixando o modelo… ${e.pct}%`;
    }
    return false;
  }
  async function acompanhar(primeiro) {
    clearTimeout(vigia);
    try {
      const e = primeiro ? await api.post('/api/vozes/kokoro', {}) : await api.get('/api/vozes/kokoro');
      if (mostrar(e)) return;
    } catch (err) {
      texto.textContent = err.message;
    }
    // Só segue olhando enquanto o cartão está na tela.
    if (cartao.isConnected) vigia = setTimeout(() => acompanhar(false), 1500);
  }
  botao.addEventListener('click', () => acompanhar(true));
  // Balão aberto de novo: se ainda baixa, mostra o andamento; se terminou com
  // o balão fechado, o cartão sai e a lista se refaz com as vozes Kokoro.
  api.get('/api/vozes/kokoro').then((e) => {
    if (e.instalado) mostrar(e);
    else if (['pacotes', 'modelo'].includes(e.fase)) acompanhar(false);
  }).catch(() => {});
  return cartao;
}

export async function nomeDaVoz(id) {
  const v = (await vozes().catch(() => [])).find((x) => x.id === id);
  return v ? v.nome : id.split(':').pop();
}

const amostra = new Audio();
async function ouvirAmostra(v, botao) {
  botao.innerHTML = svg('girando');
  try {
    const texto = v.idioma.startsWith('pt') || v.grupo.startsWith('Multi')
      ? `Olá! Eu sou ${v.nome.replace(/ \(.*\)$/, '')}. É assim que eu leio o seu livro, frase por frase, no ritmo que você escolher.`
      : `Hello! This is how I would read your book, sentence by sentence.`;
    const r = await api.post('/api/falar', { voz: v.id, texto });
    amostra.src = r.audio;
    await amostra.play();
  } catch (err) {
    aviso(`Amostra falhou: ${err.message}`, { erro: true });
  } finally {
    botao.innerHTML = svg('tocar');
  }
}

export async function abrirVozes(ancora, motor, aoEscolher) {
  const busca = criar('input', { class: 'campo busca', type: 'search', placeholder: 'Buscar voz ou idioma (ex.: pt, en-GB, Emma)' });
  const corpo = criar('div', {}, criar('p', { class: 'suave', texto: 'Carregando vozes…' }));
  const raiz = criar('div', { class: 'lista-vozes' }, busca, corpo);
  if (!abrirBalao(ancora, raiz, { aoFechar: () => amostra.pause() })) return;

  let todas;
  try {
    todas = await vozes();
  } catch (err) {
    corpo.replaceChildren(criar('p', { class: 'suave', texto: `Não consegui listar as vozes: ${err.message}` }));
    return;
  }

  function linha(v) {
    const botaoAmostra = criar('button', { class: 'icone amostra', type: 'button', title: 'Ouvir amostra', html: svg('tocar') });
    botaoAmostra.addEventListener('click', (e) => {
      e.stopPropagation();
      ouvirAmostra(v, botaoAmostra);
    });
    const genero = { Female: 'feminina', Male: 'masculina' }[v.genero] || v.genero || '';
    const el = criar('div', { class: `voz${v.id === motor.estado.voz ? ' ativa' : ''}`, role: 'button', tabindex: 0 },
      criar('span', { class: 'nome', texto: v.nome }),
      criar('span', { class: 'meta', texto: [genero, v.idioma].filter(Boolean).join(' · ') }),
      botaoAmostra);
    el.addEventListener('click', () => {
      escolherVoz(motor, v.id);
      aoEscolher(v);
      for (const outra of raiz.querySelectorAll('.voz.ativa')) outra.classList.remove('ativa');
      el.classList.add('ativa');
    });
    return el;
  }

  function desenhar() {
    const termo = busca.value.trim().toLowerCase();
    const filtradas = todas.filter((v) => !termo || `${v.nome} ${v.idioma} ${v.grupo}`.toLowerCase().includes(termo));
    const grupos = new Map(ORDEM.map((g) => [g, []]));
    for (const v of filtradas) (grupos.get(v.grupo) || grupos.get('Outros idiomas')).push(v);
    const blocos = [];
    for (const [nome, itens] of grupos) {
      if (!itens.length) continue;
      const linhas = itens.map(linha);
      // "Outros idiomas" tem centenas: fica fechado, a não ser na busca.
      if (nome === 'Outros idiomas' && !termo) {
        blocos.push(criar('details', { class: 'grupo-vozes' }, criar('summary', { texto: `Outros idiomas (${itens.length})` }), ...linhas));
      } else {
        blocos.push(criar('div', { class: 'grupo-vozes' }, criar('span', { class: 'rotulo', texto: nome }), ...linhas));
      }
    }
    const cartao = !kokoroInstalado && !termo ? [cartaoKokoro(async () => {
      lista = null;
      todas = await vozes();
      desenhar();
    })] : [];
    // Kokoro instalado: onde ele gera (placa de vídeo ou processador).
    const geracao = kokoroInstalado && !termo ? [blocoGeracao()] : [];
    corpo.replaceChildren(...cartao, ...geracao, ...(blocos.length ? blocos : [criar('p', { class: 'suave', texto: 'Nenhuma voz com esse nome.' })]));
  }

  busca.addEventListener('input', desenhar);
  desenhar();
  busca.focus();
}
