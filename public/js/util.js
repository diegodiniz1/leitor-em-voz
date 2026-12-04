// Ajudantes da tela: criar elemento, formatar tempo, avisos e a capa gerada.

export const $ = (id) => document.getElementById(id);

export function criar(tag, atributos = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'texto') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) el.append(f);
  return el;
}

// 75 → "1:15"; 3725 → "1:02:05"
export function relogio(segundos) {
  const s = Math.max(0, Math.round(segundos || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// 5400 → "1 h 30 min"; 600 → "10 min"
export function duracao(segundos) {
  const min = Math.max(1, Math.round((segundos || 0) / 60));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const numero = (n, casas = 0) =>
  Number(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

// 1 → "1×", 1.5 → "1,5×", 1.25 → "1,25×"
export function velocidadeTexto(v) {
  const casas = Number.isInteger(v) ? 0 : Number.isInteger(Math.round(v * 100) / 10) ? 1 : 2;
  return `${numero(v, casas)}×`;
}

// "1 faixa", "8 faixas".
export const contagem = (n, um, varios) => `${n} ${Number(n) === 1 ? um : varios}`;

// `acao`: { texto: 'Desfazer', fn } põe um botão no aviso, que fica mais
// tempo na tela; clicar faz a ação e fecha o aviso.
export function aviso(texto, { erro = false, ms, acao = null } = {}) {
  const el = criar('div', { class: `aviso${erro ? ' erro' : ''}${acao ? ' com-acao' : ''}` }, criar('span', { texto }));
  if (acao) {
    el.append(criar('button', { class: 'aviso-acao', type: 'button', texto: acao.texto, onclick: () => { el.remove(); acao.fn(); } }));
  }
  $('avisos').append(el);
  setTimeout(() => el.remove(), ms ?? (acao ? 9000 : 4200));
}

// Matiz estável a partir do título: o mesmo livro tem sempre a mesma cor.
export function matiz(texto) {
  let h = 0;
  for (const c of String(texto)) h = (h * 31 + c.codePointAt(0)) % 360;
  return h;
}

// Capa do documento: a imagem que veio do site, se houver; senão, uma capa
// desenhada com o título. Se a imagem falhar ao carregar, fica a desenhada.
export function capa(info) {
  const { titulo, tipo } = info;
  const el = criar('div', { class: 'capa' });
  el.style.setProperty('--matiz', matiz(titulo));
  el.append(
    criar('span', { class: 'capa-tipo', texto: tipo === 'pdf' ? 'PDF' : 'Livro' }),
    criar('div', { class: 'capa-titulo', texto: titulo }),
  );
  if (info.capa) {
    const src = `/api/docs/${info.id}/capa?v=${encodeURIComponent(info.capa)}`;
    el.style.setProperty('--capa-url', `url("${src}")`);
    const img = criar('img', { class: 'capa-img', src, alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('load', () => el.classList.add('com-imagem'));
    img.addEventListener('error', () => img.remove());
    el.append(img);
  }
  return el;
}

export function trocarFilho(pai, novo) {
  pai.replaceChildren(novo);
}

// Executa no máximo uma vez a cada `ms`, sempre com o último valor.
export function espacar(fn, ms) {
  let ultimo = 0;
  let relogio = null;
  let args = null;
  return (...a) => {
    args = a;
    const falta = ultimo + ms - Date.now();
    if (falta <= 0) {
      ultimo = Date.now();
      fn(...args);
      return;
    }
    if (!relogio) {
      relogio = setTimeout(() => {
        relogio = null;
        ultimo = Date.now();
        fn(...args);
      }, falta);
    }
  };
}

export function esperarParar(fn, ms) {
  let relogio = null;
  return (...a) => {
    clearTimeout(relogio);
    relogio = setTimeout(() => fn(...a), ms);
  };
}
