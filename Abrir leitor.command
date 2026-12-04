#!/bin/bash
# Leitor em Voz no Mac: dois cliques aqui (na primeira vez, clique com o botão
# direito > Abrir). Na primeira vez instala o que falta (uns 2 minutos); depois
# abre direto. Esta janela do Terminal fica aberta enquanto o leitor estiver em
# uso: fechar ela fecha o leitor.
cd "$(dirname "$0")" || exit 1
# Node instalado pelo site (usr/local) ou pelo Homebrew (opt/homebrew).
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  O Leitor em Voz precisa do Node.js, que é grátis."
  echo "  Vou abrir a página dele: baixe a versão LTS, instale e abra este atalho de novo."
  echo
  open "https://nodejs.org/pt"
  read -r -p "  Aperte Enter para fechar."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo
  echo "  Primeira vez: instalando o leitor. Leva uns 2 minutos..."
  echo
  if ! npm install --no-audit --no-fund; then
    echo
    echo "  A instalação falhou. Confira a internet e abra este atalho de novo."
    read -r -p "  Aperte Enter para fechar."
    exit 1
  fi
fi

echo
echo "  Leitor em Voz aberto em http://127.0.0.1:${PORT:-4366}"
echo "  Deixe esta janela aberta enquanto ouve. Para fechar o leitor, feche esta janela."
echo
LEITOR_ABRIR=1 node server.js
