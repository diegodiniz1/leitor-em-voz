'use strict';

// Processo auxiliar que fica aberto e responde por linha JSON. Abrir um
// processo por frase custaria ~1 s de Python ou PowerShell a cada vez; aberto
// uma vez só, cada pedido custa só o trabalho dele.
// Se o processo cair, os pedidos em andamento falham e o próximo pedido o
// abre de novo.

const { spawn } = require('node:child_process');
const readline = require('node:readline');

function criarProcesso({ nome, comando, args, ambiente = {}, prazoMs = 60000 }) {
  let filho = null;
  let pronto = null;
  let proximoId = 1;
  const pendentes = new Map();
  let ultimoErro = '';

  function abrir() {
    if (pronto) return pronto;
    pronto = new Promise((resolve, reject) => {
      filho = spawn(comando, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...ambiente } });
      const linhas = readline.createInterface({ input: filho.stdout, crlfDelay: Infinity });
      let iniciou = false;
      linhas.on('line', (linha) => {
        let msg;
        try { msg = JSON.parse(linha); } catch { return; }
        if (msg.id === 0 && msg.pronto) {
          iniciou = true;
          resolve();
          return;
        }
        const p = pendentes.get(msg.id);
        if (!p) return;
        pendentes.delete(msg.id);
        clearTimeout(p.relogio);
        if (msg.ok) p.resolve(msg);
        else p.reject(new Error(msg.erro || 'falhou'));
      });
      filho.stderr.on('data', (d) => { ultimoErro = (ultimoErro + d.toString()).slice(-2000); });
      filho.on('error', (err) => { ultimoErro = err.message; });
      filho.on('exit', (codigo) => {
        const motivo = new Error(`${nome} parou (código ${codigo}). ${ultimoErro.trim().split('\n').pop() || ''}`.trim());
        if (!iniciou) reject(motivo);
        for (const p of pendentes.values()) { clearTimeout(p.relogio); p.reject(motivo); }
        pendentes.clear();
        filho = null;
        pronto = null;
      });
    });
    return pronto;
  }

  async function pedir(dados, prazo = prazoMs) {
    await abrir();
    const id = proximoId++;
    return new Promise((resolve, reject) => {
      const relogio = setTimeout(() => {
        // Resposta atrasada é descartada: o id não está mais na lista.
        pendentes.delete(id);
        reject(new Error(`${nome} não respondeu em ${Math.round(prazo / 1000)} s`));
      }, prazo);
      pendentes.set(id, { resolve, reject, relogio });
      filho.stdin.write(JSON.stringify({ ...dados, id }) + '\n');
    });
  }

  function fechar() {
    if (filho) filho.kill();
  }

  return { pedir, fechar };
}

module.exports = { criarProcesso };
