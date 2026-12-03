'use strict';

// Significado em inglês pelo WordNet 3.1 (pacote wordnet-db), sem internet.
//   index.<classe>  uma linha por palavra: palavra, classe, ... e os endereços
//                   (posição em bytes) de cada sentido no data.<classe>
//   data.<classe>   um sentido por linha: as palavras dele e, depois do "|",
//                   a definição e os exemplos entre aspas
// Palavra flexionada ("went", "houses", "running") volta à forma do dicionário
// pelas regras de sufixo do WordNet (morphy) e por uma lista dos irregulares.

const fs = require('node:fs');
const path = require('node:path');

const PASTA = require('wordnet-db').path;
const CLASSES = [
  ['noun', 'substantivo'],
  ['verb', 'verbo'],
  ['adj', 'adjetivo'],
  ['adv', 'advérbio'],
];

// Regras de sufixo do morphy do WordNet: [fim da palavra, troca].
const SUFIXOS = {
  noun: [['s', ''], ['ses', 's'], ['xes', 'x'], ['zes', 'z'], ['ches', 'ch'], ['shes', 'sh'], ['men', 'man'], ['ies', 'y']],
  verb: [['s', ''], ['ies', 'y'], ['es', 'e'], ['es', ''], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', '']],
  adj: [['er', ''], ['est', ''], ['er', 'e'], ['est', 'e']],
  adv: [],
};

// Irregulares mais comuns, por classe (o pacote não traz os arquivos .exc do
// WordNet): "went" é forma de "go" só como verbo.
const IRREGULARES = { verb: {}, noun: {}, adj: {}, adv: {} };
function irregulares(...partes) {
  let classe = 'verb';
  for (const p of partes) {
    if (IRREGULARES[p]) { classe = p; continue; }
    for (const par of p.trim().split(/\s+/)) {
      const [forma, base] = par.split(':');
      IRREGULARES[classe][forma] = base;
    }
  }
}
irregulares(`
was:be were:be been:be am:be is:be are:be had:have has:have did:do does:do done:do went:go gone:go
made:make said:say saw:see seen:see took:take taken:take came:come got:get gotten:get knew:know known:know
thought:think told:tell found:find gave:give given:give felt:feel left:leave brought:bring began:begin
begun:begin kept:keep held:hold stood:stand heard:hear meant:mean met:meet ran:run paid:pay sat:sit spoke:speak
spoken:speak led:lead grew:grow grown:grow lost:lose fell:fall fallen:fall sent:send built:build understood:understand
drew:draw drawn:draw broke:break broken:break spent:spend rose:rise risen:rise drove:drive driven:drive bought:buy
wore:wear worn:wear chose:choose chosen:choose sought:seek threw:throw thrown:throw caught:catch dealt:deal won:win
forgot:forget forgotten:forget lay:lie lain:lie fought:fight taught:teach ate:eat eaten:eat slept:sleep sold:sell
wrote:write written:write shook:shake shaken:shake hung:hang flew:fly flown:fly sang:sing sung:sing swam:swim
struck:strike stricken:strike woke:wake woken:wake tore:tear torn:tear hid:hide hidden:hide rode:ride ridden:ride
bit:bite bitten:bite fed:feed fled:flee bent:bend lent:lend burnt:burn dreamt:dream learnt:learn leapt:leap
knelt:kneel crept:creep wept:weep swept:sweep shone:shine shot:shoot slid:slide stuck:stick stole:steal
stolen:steal froze:freeze frozen:freeze forbade:forbid forgave:forgive forgiven:forgive sank:sink sunk:sink
sprang:spring sprung:spring stank:stink strove:strive swore:swear sworn:swear wound:wind withdrew:withdraw
became:become overcame:overcome undertook:undertake beheld:behold arose:arise arisen:arise awoke:awake bore:bear
borne:bear born:bear beat:beat beaten:beat bid:bid bound:bind bred:breed clung:cling dug:dig fled:flee flung:fling
ground:grind laid:lay lit:light mistook:mistake rang:ring rung:ring shrank:shrink slung:sling sped:speed spun:spin
spat:spit strode:stride strung:string stung:sting swung:swing trod:tread trodden:tread wove:weave woven:weave
`, 'noun', `
men:man women:woman children:child feet:foot teeth:tooth mice:mouse geese:goose people:person lives:life
wives:wife knives:knife leaves:leaf halves:half selves:self shelves:shelf wolves:wolf thieves:thief
`, 'adj', `
better:good best:good worse:bad worst:bad further:far furthest:far farther:far farthest:far elder:old eldest:old
`);

let indices = null;
function carregarIndices() {
  if (indices) return indices;
  indices = {};
  for (const [classe] of CLASSES) {
    const mapa = new Map();
    for (const linha of fs.readFileSync(path.join(PASTA, `index.${classe}`), 'utf8').split('\n')) {
      if (!linha || linha.startsWith(' ')) continue;
      const partes = linha.trim().split(' ');
      const nSentidos = Number(partes[2]);
      mapa.set(partes[0], partes.slice(partes.length - nSentidos).map(Number));
    }
    indices[classe] = mapa;
  }
  return indices;
}

const arquivos = {};
function lerSentido(classe, endereco) {
  arquivos[classe] ??= fs.openSync(path.join(PASTA, `data.${classe}`), 'r');
  const buf = Buffer.alloc(4096);
  const lidos = fs.readSync(arquivos[classe], buf, 0, buf.length, endereco);
  const linha = buf.subarray(0, lidos).toString('utf8').split('\n')[0];
  const [antes, glosa = ''] = linha.split(' | ');
  const campos = antes.split(' ');
  const nPalavras = parseInt(campos[3], 16);
  const sinonimos = [];
  for (let k = 0; k < nPalavras; k++) sinonimos.push(campos[4 + k * 2].replace(/\(.*\)$/, '').replace(/_/g, ' '));
  const exemplos = [...glosa.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const definicao = glosa.split(/;\s*"/)[0].replace(/"/g, '').trim();
  return { texto: definicao, exemplo: exemplos[0], sinonimos };
}

// Formas do dicionário possíveis para a palavra, numa classe.
function formas(palavra, classe, mapa) {
  const saida = [];
  if (mapa.has(palavra)) saida.push(palavra);
  const irregular = IRREGULARES[classe][palavra];
  if (irregular && mapa.has(irregular)) saida.push(irregular);
  for (const [fim, troca] of SUFIXOS[classe]) {
    if (palavra.endsWith(fim) && palavra.length > fim.length + 1) {
      const base = palavra.slice(0, -fim.length) + troca;
      if (mapa.has(base)) saida.push(base);
      // Consoante dobrada: "running" → "run", "stopped" → "stop", "bigger" → "big".
      if (!troca && /([b-df-hj-np-tv-z])\1$/.test(base) && mapa.has(base.slice(0, -1))) saida.push(base.slice(0, -1));
    }
  }
  return [...new Set(saida)];
}

const MAX_SENTIDOS = 5;

function significadoIngles(bruta) {
  const palavra = String(bruta).toLowerCase().trim().replace(/[’']s$/, '').replace(/\s+/g, '_');
  if (!palavra) return null;
  const idx = carregarIndices();
  const classes = [];
  let lema = null;
  for (const [classe, nome] of CLASSES) {
    for (const forma of formas(palavra, classe, idx[classe])) {
      lema ??= forma;
      const defs = idx[classe].get(forma).slice(0, MAX_SENTIDOS).map((end) => lerSentido(classe, end));
      classes.push({ classe: nome, forma: forma.replace(/_/g, ' '), defs });
      break;
    }
  }
  if (!classes.length) return null;
  return { palavra: bruta, lema: lema.replace(/_/g, ' '), lingua: 'en', fonte: 'WordNet 3.1 (Princeton)', classes };
}

module.exports = { significadoIngles };
