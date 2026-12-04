// Teste do Leitor em Voz como uma pessoa nova faria, seguindo o AGENTS.md:
// com o leitor já aberto (seção 2), confere a estante inicial, cada rota da
// tabela da seção 4, as vozes do sistema e o Kokoro (seção 3).
//   node testes/fluxo-agents.mjs            (leitor em http://127.0.0.1:4366)
//   LEITOR_URL=http://127.0.0.1:4370 node testes/fluxo-agents.mjs
// Sai com código 1 se algum passo falhar. Roda no GitHub Actions
// (.github/workflows/teste.yml), no Windows e no Mac.

const BASE = process.env.LEITOR_URL || 'http://127.0.0.1:4366';
const SEM_KOKORO = process.env.SEM_KOKORO === '1';
const falhas = [];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function passo(nome, fn) {
  const t0 = Date.now();
  try {
    const nota = await fn();
    console.log(`ok      ${nome}${nota ? ` — ${nota}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (err) {
    falhas.push(nome);
    console.log(`FALHOU  ${nome}: ${err.message}`);
  }
}

function exigir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

// Pedido à API: devolve { status, tipo, corpo } (JSON quando é JSON).
async function api(metodo, caminho, corpo, { tipo = 'application/json', esperar = 200 } = {}) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: corpo === undefined ? {} : { 'Content-Type': tipo },
    body: corpo === undefined ? undefined : tipo === 'application/json' ? JSON.stringify(corpo) : corpo,
  });
  const ct = r.headers.get('content-type') || '';
  const dados = ct.includes('json') ? await r.json() : await r.text();
  if (esperar && r.status !== esperar) {
    throw new Error(`${metodo} ${caminho} respondeu ${r.status}: ${JSON.stringify(dados).slice(0, 300)}`);
  }
  return { status: r.status, tipo: ct, corpo: dados, cabecalhos: r.headers };
}

// Áudio gerado por POST /api/falar: baixa e confere que é áudio de verdade.
async function gerarAudio(voz, texto) {
  const { corpo } = await api('POST', '/api/falar', { voz, texto, agora: true });
  exigir(corpo.audio, `sem endereço de áudio: ${JSON.stringify(corpo)}`);
  const r = await fetch(BASE + corpo.audio);
  exigir(r.ok, `${corpo.audio} respondeu ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  const wav = bytes.subarray(0, 4).toString('latin1') === 'RIFF';
  const mp3 = bytes.subarray(0, 3).toString('latin1') === 'ID3' || bytes[0] === 0xff;
  exigir(wav || mp3, 'o arquivo não é WAV nem MP3');
  exigir(bytes.length > 4000, `áudio pequeno demais (${bytes.length} bytes)`);
  return `${voz}, ${(bytes.length / 1024).toFixed(0)} KB ${wav ? 'WAV' : 'MP3'}`;
}

console.log(`Leitor em ${BASE} (${process.platform})\n`);

// ---------- seção 2: aberto e respondendo ----------
await passo('o leitor responde em /api/docs', async () => {
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${BASE}/api/docs`);
      if (r.ok) return `respondeu em ${i * 2} s`;
    } catch { /* ainda subindo */ }
    await espera(2000);
  }
  throw new Error('não respondeu em 3 minutos');
});

await passo('estante inicial: os 5 livros baixam sozinhos', async () => {
  const fs = await import('node:fs/promises');
  const lista = JSON.parse(await fs.readFile(new URL('../estante-inicial.json', import.meta.url), 'utf8'));
  const titulos = (lista.livros || lista).map((l) => l.titulo);
  exigir(titulos.length === 5, `estante-inicial.json tem ${titulos.length} livros`);
  let tem = [];
  let andamento = null;
  for (let i = 0; i < 200; i++) {
    const { corpo } = await api('GET', '/api/docs');
    tem = titulos.filter((t) => corpo.docs.some((d) => d.titulo === t));
    andamento = corpo.estanteInicial;
    if (tem.length === 5 && !andamento) {
      const faixas = corpo.docs.filter((d) => titulos.includes(d.titulo)).map((d) => d.capitulos);
      exigir(faixas.every((n) => n > 1), `livro com uma faixa só: ${faixas.join(', ')}`);
      return `${titulos.join(', ')} (${faixas.join(', ')} faixas, ${i * 3} s)`;
    }
    if (i % 10 === 0) console.log(`        estante: ${tem.length} de 5 na lista, andamento ${JSON.stringify(andamento)}`);
    await espera(3000);
  }
  throw new Error(`os 5 livros não chegaram em 10 minutos; na lista: ${tem.join(', ') || 'nenhum'}; andamento ${JSON.stringify(andamento)}`);
});

// ---------- seção 4: a tabela, rota por rota ----------
const ids = {};

await passo('POST /api/docs/link (página da web)', async () => {
  const { corpo } = await api('POST', '/api/docs/link', { url: 'https://pt.wikipedia.org/wiki/O_Alienista' });
  exigir(corpo.id && corpo.capitulos >= 1, `resposta sem livro: ${JSON.stringify(corpo).slice(0, 200)}`);
  ids.link = corpo.id;
  return `"${corpo.titulo}", ${corpo.capitulos} faixas`;
});

await passo('POST /api/docs/link (PDF)', async () => {
  const { corpo } = await api('POST', '/api/docs/link', { url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' });
  exigir(corpo.id && corpo.tipo === 'pdf', `não veio PDF: ${JSON.stringify(corpo).slice(0, 200)}`);
  ids.pdf = corpo.id;
  return `"${corpo.titulo}", tipo ${corpo.tipo}`;
});

await passo('POST /api/docs/arquivo (TXT com acento no nome)', async () => {
  const txt = 'Capítulo 1\n\nPrimeiro parágrafo do arquivo. Tem duas frases.\n\nCapítulo 2\n\nSegundo capítulo, com ação.\n';
  const { corpo } = await api('POST', `/api/docs/arquivo?nome=${encodeURIComponent('teste ação.txt')}`, Buffer.from(txt), { tipo: 'application/octet-stream' });
  exigir(corpo.capitulos === 2, `esperava 2 capítulos, veio ${corpo.capitulos}`);
  ids.arquivo = corpo.id;
  return `"${corpo.titulo}", ${corpo.capitulos} capítulos`;
});

await passo('POST /api/docs/texto (colado, sem linha vazia)', async () => {
  const texto = 'Capítulo 1\nA canção começa aqui. Ela tem uma segunda frase.\nCapítulo 2\nO segundo capítulo é curto.';
  const { corpo } = await api('POST', '/api/docs/texto', { titulo: 'Texto do teste', texto });
  exigir(corpo.capitulos === 2, `esperava 2 capítulos, veio ${corpo.capitulos}`);
  ids.texto = corpo.id;
  return `${corpo.capitulos} capítulos, ${corpo.blocos} blocos`;
});

await passo('PATCH /api/docs/<id> (título, autor, série, estantes)', async () => {
  const mudar = { titulo: 'Texto do teste editado', autor: 'Autora Teste', serie: 'Série Ação', serieNumero: 2, estantes: ['Testes'] };
  const { corpo } = await api('PATCH', `/api/docs/${ids.texto}`, mudar);
  for (const [k, v] of Object.entries(mudar)) {
    exigir(JSON.stringify(corpo[k]) === JSON.stringify(v), `${k} ficou ${JSON.stringify(corpo[k])}`);
  }
  return 'os 5 campos gravados';
});

await passo('POST /api/docs/<id>/reimportar (mantém o ponto)', async () => {
  await api('PUT', `/api/docs/${ids.link}/progresso`, { pos: { cap: 1, frase: 0 }, pct: 5 }, { esperar: 0 });
  const { corpo } = await api('POST', `/api/docs/${ids.link}/reimportar`);
  const doc = corpo.doc || corpo;
  exigir(doc.id === ids.link, 'voltou outro livro');
  const { corpo: lista } = await api('GET', '/api/docs');
  const depois = lista.docs.find((d) => d.id === ids.link);
  return `ponto depois: ${JSON.stringify(depois?.progresso?.pos || null)}`;
});

await passo('marcações: criar e baixar em Markdown (do livro e de todos)', async () => {
  await api('POST', `/api/docs/${ids.arquivo}/anotacoes`, {
    id: 'teste123', tipo: 'destaque', cap: 0, ini: 1, fim: 2, cor: 'verde',
    texto: 'Primeiro parágrafo do arquivo.', nota: 'Nota com acento: maçã',
  });
  const um = await api('GET', `/api/docs/${ids.arquivo}/anotacoes.md`);
  exigir(um.tipo.includes('text/markdown'), `tipo ${um.tipo}`);
  exigir(um.corpo.includes('maçã'), 'a nota não está no Markdown do livro');
  const todos = await api('GET', '/api/anotacoes.md');
  exigir(todos.corpo.startsWith('# Marcações') && todos.corpo.includes('maçã'), 'o Markdown geral não tem a nota');
  return `${um.cabecalhos.get('content-disposition')}`;
});

await passo('GET e PUT /api/preferencias', async () => {
  const { corpo: antes } = await api('GET', '/api/preferencias');
  const { corpo: depois } = await api('PUT', '/api/preferencias', { tema: 'sepia', velocidade: 1.25 });
  exigir(depois.tema === 'sepia' && depois.velocidade === 1.25, `gravou ${depois.tema} / ${depois.velocidade}`);
  await api('PUT', '/api/preferencias', { tema: antes.tema, velocidade: antes.velocidade });
  return 'tema e velocidade gravados e devolvidos';
});

await passo('GET /api/significado em português (Wikcionário)', async () => {
  const { corpo } = await api('GET', `/api/significado?palavra=${encodeURIComponent('casa')}&lingua=pt`);
  exigir(corpo.classes?.length, `sem definição: ${JSON.stringify(corpo).slice(0, 200)}`);
  return `${corpo.fonte}: ${corpo.classes[0].defs[0].texto.slice(0, 50)}`;
});

await passo('GET /api/significado em inglês (WordNet, sem internet)', async () => {
  const { corpo } = await api('GET', '/api/significado?palavra=time&lingua=en');
  exigir(corpo.classes?.length, 'sem definição');
  return `${corpo.fonte}: ${corpo.classes[0].defs[0].texto.slice(0, 50)}`;
});

await passo('DELETE /api/docs/<id> (vai para dados/removidos)', async () => {
  await api('DELETE', `/api/docs/${ids.texto}`);
  const { corpo } = await api('GET', '/api/docs');
  exigir(!corpo.docs.some((d) => d.id === ids.texto), 'o livro continua na lista');
  return 'saiu da lista';
});

await passo('POST /api/docs/<id>/restaurar (o Desfazer da remoção)', async () => {
  const { corpo } = await api('POST', `/api/docs/${ids.texto}/restaurar`, {});
  exigir(corpo.id === ids.texto, 'voltou outro livro');
  const { corpo: lista } = await api('GET', '/api/docs');
  exigir(lista.docs.some((d) => d.id === ids.texto), 'o livro não voltou para a lista');
  await api('DELETE', `/api/docs/${ids.texto}`);
  return 'voltou para a lista (e saiu de novo)';
});

await passo('link de página que não existe dá mensagem clara', async () => {
  const { corpo } = await api('POST', '/api/docs/link', { url: 'https://pt.wikipedia.org/wiki/Pagina_que_nao_existe_leitor_xyz' }, { esperar: 400 });
  exigir(/não existe/.test(corpo.erro), `mensagem: ${corpo.erro}`);
  return corpo.erro;
});

await passo('fontes servidas pelo leitor (sem internet)', async () => {
  const css = (await api('GET', '/assets/base.css')).corpo;
  exigir(!/https?:\/\//.test(css), 'base.css ainda busca algo na internet');
  const r = await fetch(`${BASE}/assets/fontes/literata-latin-opsz-normal.woff2`);
  exigir(r.ok && Number(r.headers.get('content-length')) > 10000, `fonte respondeu ${r.status}`);
  return `Literata ${(Number(r.headers.get('content-length')) / 1024).toFixed(0)} KB`;
});

await passo('pedido de outro site é recusado', async () => {
  const r = await fetch(`${BASE}/api/docs/texto`, {
    method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://site-de-fora.example' },
    body: JSON.stringify({ titulo: 'de fora', texto: 'x' }),
  });
  exigir(r.status === 403, `respondeu ${r.status}`);
  return '403';
});

// ---------- seção 3: vozes ----------
let vozes = [];
await passo('GET /api/vozes lista as vozes do sistema', async () => {
  const { corpo } = await api('GET', '/api/vozes');
  vozes = corpo.vozes;
  const motor = process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'sapi' : null;
  if (!motor) return `${vozes.length} vozes (sistema sem vozes próprias no leitor)`;
  const doSistema = vozes.filter((v) => v.motor === motor);
  exigir(doSistema.length, `nenhuma voz "${motor}" entre ${vozes.length}`);
  return `${doSistema.length} do sistema: ${doSistema.slice(0, 6).map((v) => `${v.nome} (${v.idioma})`).join(', ')}`;
});

await passo('uma voz do sistema gera áudio', async () => {
  const motor = process.platform === 'darwin' ? 'mac' : 'sapi';
  const doSistema = vozes.filter((v) => v.motor === motor);
  exigir(doSistema.length, 'sem voz do sistema');
  // Português primeiro; se uma voz falhar, tenta as outras e diz quais falharam.
  const ordem = [...doSistema.filter((x) => x.idioma.startsWith('pt')), ...doSistema.filter((x) => !x.idioma.startsWith('pt'))];
  const erros = [];
  for (const v of ordem.slice(0, 6)) {
    const texto = v.idioma.startsWith('pt') ? 'Olá, este é o teste do Leitor em Voz.' : 'Hello, this is the Leitor em Voz test.';
    try {
      const nota = await gerarAudio(v.id, texto);
      return erros.length ? `${nota} (falharam antes: ${erros.join('; ')})` : nota;
    } catch (err) {
      erros.push(`${v.nome}: ${err.message.slice(0, 120)}`);
    }
  }
  throw new Error(`nenhuma voz do sistema gerou áudio: ${erros.join('; ')}`);
});

if (SEM_KOKORO) {
  console.log('pulado  Kokoro (SEM_KOKORO=1)');
} else {
  await passo('POST /api/vozes/kokoro instala até "instalado":true', async () => {
    await api('POST', '/api/vozes/kokoro', {});
    let ultimo = '';
    for (let i = 0; i < 300; i++) {
      const { corpo } = await api('GET', '/api/vozes/kokoro');
      const agora = `${corpo.fase} ${corpo.pct}%`;
      if (agora !== ultimo && i % 5 === 0) console.log(`        Kokoro: ${agora}`);
      ultimo = agora;
      if (corpo.instalado) return `instalado em ${i * 3} s`;
      if (corpo.fase === 'erro') throw new Error(`erro: ${corpo.erro}`);
      await espera(3000);
    }
    throw new Error('não terminou em 15 minutos');
  });

  await passo('Kokoro gera uma frase pelo processador (Santa, português)', async () => {
    await api('PUT', '/api/preferencias', { geracao: 'processador' });
    const { corpo } = await api('GET', '/api/vozes');
    exigir(corpo.vozes.some((v) => v.id === 'kokoro:pm_santa'), 'kokoro:pm_santa não está na lista');
    return gerarAudio('kokoro:pm_santa', 'Olá! Esta frase foi gerada pelo Kokoro, no processador.');
  });

  await passo('Kokoro gera uma frase em inglês (Michael)', async () => gerarAudio('kokoro:am_michael', 'Hello! This sentence was made by Kokoro.'));
}

console.log(falhas.length ? `\n${falhas.length} passo(s) falharam: ${falhas.join('; ')}` : '\nTodos os passos passaram.');
process.exit(falhas.length ? 1 : 0);
