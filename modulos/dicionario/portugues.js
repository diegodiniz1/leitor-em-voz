'use strict';

// Significado em português pelo Wikcionário (pt.wiktionary.org), com internet.
// Lê o texto do verbete, só a parte em português (={{-pt-}}=), e tira dele as
// classes (==Substantivo==, ==Verbo==...) e as definições (linhas "# ...").
// Palavra flexionada ("corria", "casas") aponta no verbete para a forma do
// dicionário ("do verbo [[correr]]"): o leitor busca essa também.
// Sem o verbete, tenta o Dicionário Aberto (dicionario-aberto.net).

const AGENTE = 'leitor-voz/1.0 (leitor pessoal de audiobooks)';
const MAX_SENTIDOS = 6;

// O Wikimedia responde 429 a pedidos em rajada: espera um pouco e tenta de novo.
async function pedir(url, tentativa = 0) {
  const r = await fetch(url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(10000) });
  if (r.status === 429 && tentativa < 2) {
    await new Promise((ok) => setTimeout(ok, 1500 * (tentativa + 1)));
    return pedir(url, tentativa + 1);
  }
  if (!r.ok) throw new Error(`o dicionário respondeu ${r.status}`);
  return r.json();
}

async function verbete(palavra) {
  const p = new URLSearchParams({ action: 'parse', page: palavra, prop: 'wikitext', formatversion: '2', redirects: '1' });
  p.set('format', 'json');
  const r = await pedir(`https://pt.wiktionary.org/w/api.php?${p}`);
  return r.parse?.wikitext || null;
}

// Wikitexto → texto: links viram a palavra, {{escopo|..|X}} vira "(X)", o
// resto das predefinições sai.
function limpar(t) {
  return String(t)
    .replace(/\{\{escopo2?\|(?:[^|}]*\|)?([^}]*)\}\}/g, '($1)')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^\s*[:;,.]\s*/, '')
    .trim();
}

const CLASSE = /^=+\s*\{?\{?(substantivo|verbo|adjetivo|advérbio|pronome|preposição|conjunção|interjeição|numeral|artigo|locução[^=}]*|contração|forma verbal|forma flexionada|forma de [a-zà-ú]+)[^=]*=+\s*$/i;

function lerVerbete(texto) {
  const ini = texto.search(/^=\s*\{\{-pt-\}\}\s*=/m);
  if (ini < 0) return null;
  const resto = texto.slice(ini + 1);
  const fim = resto.search(/^=\s*\{\{-[a-z-]+-\}\}\s*=/m);
  const parte = fim < 0 ? resto : resto.slice(0, fim);
  const classes = [];
  let atual = null;
  for (const linha of parte.split('\n')) {
    const c = CLASSE.exec(linha);
    if (c) {
      atual = { classe: c[1].toLowerCase(), defs: [], bruto: [] };
      classes.push(atual);
      continue;
    }
    if (/^==/.test(linha)) { atual = null; continue; }
    if (!atual) continue;
    if (/^#[^:*#]/.test(linha) && atual.defs.length < MAX_SENTIDOS) {
      const texto = limpar(linha.slice(1));
      if (texto) {
        atual.defs.push({ texto });
        atual.bruto.push(linha);
      }
    } else if (/^#\*:?/.test(linha) && atual.defs.length && !atual.defs.at(-1).exemplo) {
      const ex = limpar(linha.replace(/^#\*:?/, '')).replace(/\s*\([^)]*\d{4}\)\s*$/, '');
      if (ex) atual.defs.at(-1).exemplo = ex;
    }
  }
  return classes.filter((c) => c.defs.length);
}

// Definição que é só flexão começa por ela: "terceira pessoa do singular ...
// do verbo [[correr]]", "plural de [[casa]]", "feminino de [[belo]]".
const FLEXAO = /^#\s*(?:\{\{[^}]*\}\}\s*)?(?:primeira|segunda|terceira|plural|feminino|masculino|particípio|gerúndio|infinitivo|imperativo|diminutivo|aumentativo|superlativo|forma)\b[^[]*\[\[([^\]|#]+)/i;

// Até duas formas do dicionário ("casas": casa e casar).
function lemasDe(classes, palavra) {
  const lemas = [];
  for (const c of classes) {
    for (const b of c.bruto) {
      const m = FLEXAO.exec(b);
      const lema = m?.[1].trim();
      if (lema && lema.toLowerCase() !== palavra.toLowerCase() && !lemas.includes(lema)) lemas.push(lema);
    }
  }
  return lemas.slice(0, 2);
}

async function doWikcionario(palavra) {
  let texto = await verbete(palavra);
  if (!texto && palavra !== palavra.toLowerCase()) texto = await verbete(palavra.toLowerCase());
  const classes = texto ? lerVerbete(texto) : null;
  if (!classes?.length) return null;
  const resultado = { palavra, lingua: 'pt', fonte: 'Wikcionário', classes };
  for (const lema of lemasDe(classes, palavra)) {
    const doLema = await verbete(lema).then((t) => (t ? lerVerbete(t) : null)).catch(() => null);
    if (!doLema?.length) continue;
    resultado.lema ??= lema;
    resultado.classes.push(...doLema.map((c) => ({ ...c, forma: lema })));
  }
  for (const c of resultado.classes) delete c.bruto;
  return resultado;
}

async function doDicionarioAberto(palavra) {
  const lista = await pedir(`https://api.dicionario-aberto.net/word/${encodeURIComponent(palavra.toLowerCase())}`);
  if (!Array.isArray(lista) || !lista.length) return null;
  const classes = [];
  for (const e of lista.slice(0, 3)) {
    for (const s of String(e.xml).matchAll(/<sense>([\s\S]*?)<\/sense>/g)) {
      const classe = (/<gramGrp>([^<]*)<\/gramGrp>/.exec(s[1])?.[1] || '').trim();
      const defs = (/<def>([\s\S]*?)<\/def>/.exec(s[1])?.[1] || '')
        .split('\n').map((d) => d.replace(/_/g, '').trim()).filter(Boolean).slice(0, MAX_SENTIDOS)
        .map((texto) => ({ texto }));
      if (defs.length) classes.push({ classe, defs });
    }
  }
  return classes.length ? { palavra, lingua: 'pt', fonte: 'Dicionário Aberto', classes } : null;
}

async function significadoPortugues(palavra) {
  const p = String(palavra).trim();
  if (!p) return null;
  let falha = null;
  const doWik = await doWikcionario(p).catch((err) => { falha = err; return null; });
  if (doWik) return doWik;
  const doAberto = await doDicionarioAberto(p).catch((err) => { falha ??= err; return null; });
  // Sem resposta por falha de rede: erro (não fica guardado como "não achou").
  if (!doAberto && falha) throw falha;
  return doAberto;
}

module.exports = { significadoPortugues };
