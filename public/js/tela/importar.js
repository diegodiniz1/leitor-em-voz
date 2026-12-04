// Adicionar à biblioteca: arquivo (botão ou arrastar), link de uma página ou
// PDF, ou texto colado.

import { $, criar, aviso } from '../util.js';
import { svg } from '../icones.js';
import { api } from '../api.js';
import { abrirFolha, fecharFolha } from './baloes.js';

export function ligarImportar({ aoImportar }) {
  async function enviarArquivos(arquivos) {
    let ultimo = null;
    for (const arq of arquivos) {
      aviso(`Adicionando "${arq.name}"…`, { ms: 2500 });
      try {
        ultimo = await api.post(`/api/docs/arquivo?nome=${encodeURIComponent(arq.name)}`, arq);
        aviso(`"${ultimo.titulo}" está na biblioteca.`);
      } catch (err) {
        aviso(`"${arq.name}": ${err.message}`, { erro: true, ms: 7000 });
      }
    }
    if (ultimo) aoImportar(ultimo);
  }

  function opcao(icone, titulo, texto, fn) {
    return criar('button', { class: 'opcao', type: 'button', onclick: fn, html: svg(icone) },
      criar('div', {}, criar('b', { texto: titulo }), criar('span', { texto })));
  }

  function porLink() {
    const campo = criar('input', { class: 'campo', type: 'url', placeholder: 'https://… (página de livro, artigo ou PDF)' });
    const botao = criar('button', { class: 'botao principal', type: 'button', texto: 'Adicionar' });
    const estado = criar('p', { class: 'suave', style: { marginTop: '10px', fontSize: '13px' }, texto: 'O leitor baixa só o texto: nenhum vídeo ou som da página toca.' });
    const ir = async () => {
      const url = campo.value.trim();
      if (!url) {
        estado.textContent = 'Cole aqui o link da página ou do PDF.';
        return campo.focus();
      }
      botao.disabled = true;
      estado.textContent = 'Baixando e separando os capítulos…';
      try {
        const doc = await api.post('/api/docs/link', { url });
        fecharFolha();
        aviso(`"${doc.titulo}" está na biblioteca.`);
        aoImportar(doc);
      } catch (err) {
        estado.textContent = `Não deu: ${err.message}`;
        botao.disabled = false;
      }
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); });
    botao.addEventListener('click', ir);
    abrirFolha('Adicionar por link', criar('div', {}, criar('div', { class: 'linha-campos' }, campo, botao), estado));
    campo.focus();
  }

  function porTexto() {
    const titulo = criar('input', { class: 'campo', placeholder: 'Título' });
    const texto = criar('textarea', { class: 'campo', placeholder: 'Cole o texto aqui. Linhas começando com "Capítulo" viram capítulos.', style: { marginTop: '10px', minHeight: '240px' } });
    // O botão trava enquanto salva: clique duplo não cria o livro duas vezes.
    const botao = criar('button', { class: 'botao principal', type: 'button', texto: 'Adicionar' });
    const salvar = async () => {
      if (botao.disabled) return;
      if (!texto.value.trim()) {
        aviso('Cole o texto no campo grande antes de adicionar.');
        return texto.focus();
      }
      botao.disabled = true;
      try {
        const doc = await api.post('/api/docs/texto', { titulo: titulo.value, texto: texto.value });
        fecharFolha();
        aviso(`"${doc.titulo}" está na biblioteca.`);
        aoImportar(doc);
      } catch (err) {
        aviso(err.message, { erro: true });
        botao.disabled = false;
      }
    };
    botao.addEventListener('click', salvar);
    abrirFolha('Colar texto', criar('div', {}, titulo, texto, criar('div', { class: 'pe' },
      criar('button', { class: 'botao', type: 'button', texto: 'Cancelar', onclick: fecharFolha }),
      botao)));
  }

  function abrir() {
    abrirFolha('Adicionar à biblioteca', criar('div', { class: 'opcoes-importar' },
      opcao('arquivo', 'Arquivo do computador', 'PDF, TXT, MD ou HTML. Também dá para arrastar para a janela.', () => { fecharFolha(); $('arquivo').click(); }),
      opcao('link', 'Link', 'Página de um livro ou artigo na web, ou o link direto de um PDF.', porLink),
      opcao('colar', 'Colar texto', 'Qualquer texto copiado, com título.', porTexto),
    ));
  }

  $('arquivo').addEventListener('change', (e) => {
    const lista = [...e.target.files];
    e.target.value = '';
    if (lista.length) enviarArquivos(lista);
  });

  // Arrastar arquivo para qualquer lugar da janela.
  let contador = 0;
  const temArquivo = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (!temArquivo(e)) return; contador++; $('soltar').hidden = false; });
  addEventListener('dragleave', () => { contador = Math.max(0, contador - 1); if (!contador) $('soltar').hidden = true; });
  addEventListener('dragover', (e) => { if (temArquivo(e)) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!temArquivo(e)) return;
    e.preventDefault();
    contador = 0;
    $('soltar').hidden = true;
    enviarArquivos([...e.dataTransfer.files]);
  });

  return { abrir };
}
