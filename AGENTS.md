# Guia para a IA: instalar, abrir e operar o Leitor em Voz

Você é o agente de IA (Claude Code, Codex, Cursor, Gemini ou outro com acesso a arquivos e ao
terminal) que vai deixar o Leitor em Voz funcionando no computador de uma pessoa e operá-lo por
ela. A pessoa pode nunca ter usado um terminal: faça você, explique em uma frase o que fez e
só peça a ela o que só ela pode fazer (senha de administrador, clicar num aviso do sistema).
Fale com ela em português.

O Leitor em Voz transforma livro, PDF, página da web ou texto colado em audiobook. É um servidor
Node.js local (`server.js`, porta 4366) com a tela no navegador. Nada vai para a internet além
de baixar livros por link, as vozes do Edge, o Wikcionário e o download único das vozes Kokoro.

## 1. Instalar

Siga na ordem. Cada passo tem como conferir.

1. **Sistema.** Descubra se é Windows ou Mac (`uname` responde `Darwin` no Mac; no Windows,
   `$env:OS` no PowerShell é `Windows_NT`).
2. **Node.js 18 ou mais novo.** Confira com `node -v` e `npm -v`.
   Se faltar, instale a versão LTS:
   - Windows: `winget install OpenJS.NodeJS.LTS` (sem winget: baixar o instalador `.msi` LTS de
     https://nodejs.org e pedir à pessoa para rodar).
   - Mac: `brew install node` se o Homebrew existir (`brew -v`); senão o instalador `.pkg` LTS
     de https://nodejs.org (pede a senha do Mac; quem digita é a pessoa).
   Depois de instalar, abra um terminal novo antes de conferir `node -v` (o PATH muda).
3. **Código.** Se a pasta do leitor ainda não está no computador:
   `git clone https://github.com/diegodiniz1/leitor-em-voz.git` numa pasta da pessoa
   (Documentos, por exemplo). Sem git: baixe
   https://github.com/diegodiniz1/leitor-em-voz/archive/refs/heads/main.zip e extraia.
   Não use pasta sincronizada (OneDrive, iCloud Drive, Dropbox): a pasta `dados/` muda o tempo
   todo e as vozes Kokoro têm ~600 MB.
4. **Dependências.** Na pasta do leitor: `npm install` (uns 110 MB, 1 a 2 minutos). Confira:
   existe `node_modules/pdfjs-dist`.
5. **Mac, só uma vez:** o atalho precisa poder rodar.
   `chmod +x "Abrir leitor.command"` e `xattr -d com.apple.quarantine "Abrir leitor.command"`
   (o segundo pode responder que o atributo não existe: tudo bem).

Não precisa de Python, placa de vídeo nem conta em serviço nenhum.

## 2. Abrir e fechar

- **Abrir:** `npm start` na pasta do leitor deixa o servidor no terminal. Com a variável
  `LEITOR_ABRIR=1`, ele abre o navegador sozinho quando fica pronto (é o que os atalhos fazem):
  - Windows (PowerShell): `$env:LEITOR_ABRIR=1; node server.js`
  - Mac: `LEITOR_ABRIR=1 node server.js`
- **Conferir que está no ar:** `curl -s http://127.0.0.1:4366/api/docs` responde JSON.
- **Para a pessoa abrir sozinha depois:** dois cliques em `Abrir leitor.cmd` (Windows) ou
  `Abrir leitor.command` (Mac). Se ela quiser um atalho na área de trabalho, crie um apontando
  para esse arquivo.
- **Fechar:** fechar a janela do terminal (ou Ctrl+C nele). O ponto de leitura já está salvo.
- **Porta ocupada:** outra porta com `PORT=4370` (Mac) ou `$env:PORT=4370` (Windows) antes de
  `node server.js`; o endereço passa a ser `http://127.0.0.1:4370`. Se a 4366 está ocupada pelo
  próprio leitor, ele já está aberto: só abra o navegador.

Na primeira vez, com a biblioteca vazia, o leitor baixa sozinho os 5 livros do Alan Nicolas
(`estante-inicial.json`). Leva menos de um minuto; `GET /api/docs` traz `estanteInicial` com
o que falta enquanto baixa.

## 3. Vozes

A pessoa escolhe a voz no botão de voz da barra do player. Cada livro toca com a voz da língua
dele (português ou inglês); a escolha vale para a língua do livro aberto.

- **Kokoro (as melhores, sem internet).** Instale quando a pessoa quiser vozes boas sem
  internet: botão "Baixar vozes Kokoro" no topo da lista de vozes, ou por você:
  `curl -s -X POST http://127.0.0.1:4366/api/vozes/kokoro` e acompanhe com
  `curl -s http://127.0.0.1:4366/api/vozes/kokoro` até `"instalado":true` (fases `pacotes`,
  `modelo` com `pct`, `pronto`; `erro` diz o motivo). Baixa ~330 MB uma vez e ocupa ~600 MB em
  `vozes-kokoro/`. Vozes: Santa, Alex e Dora em português; Michael, Santa, Fenrir, Heart e Bella
  em inglês.
- **Do sistema (sem internet):** Windows: Maria e Daniel em português (Configurações > Hora e
  idioma > Fala > Adicionar vozes, se faltarem). Mac: Luciana e Felipe; vozes melhores em
  Ajustes do Sistema > Acessibilidade > Conteúdo Falado > Voz do Sistema > Gerenciar Vozes.
- **Edge (com internet):** centenas de vozes, já funcionam.
- **Desempenho da voz** (Kokoro; no topo da lista de vozes ou tecla G): Automático, Alto
  desempenho (placa de vídeo, pelo navegador com WebGPU) ou Equilibrado (processador, deixa a
  placa livre). O Automático só percebe outro programa usando a placa em placa NVIDIA.

## 4. Operar pela pessoa (API local)

Tudo em `http://127.0.0.1:4366`, JSON. Use quando ela pedir algo que dá para fazer por você.

| Pedido | Como |
|---|---|
| Ver a biblioteca | `GET /api/docs` (cada livro: `id`, `titulo`, `autor`, `progresso`) |
| Adicionar por link (página ou PDF) | `POST /api/docs/link` com `{"url": "https://..."}` |
| Adicionar arquivo (PDF, TXT, MD, HTML) | `POST /api/docs/arquivo?nome=<nome do arquivo>` com o arquivo cru no corpo (`curl --data-binary @arquivo.pdf -H "Content-Type: application/octet-stream"`) |
| Adicionar texto | `POST /api/docs/texto` com `{"titulo": "...", "texto": "..."}` |
| Mudar título, autor, série, estantes | `PATCH /api/docs/<id>` com `{"titulo","autor","serie","serieNumero","estantes": ["..."]}` |
| Baixar de novo um livro que veio de link | `POST /api/docs/<id>/reimportar` (o ponto de leitura é mantido) |
| Tirar da biblioteca | `DELETE /api/docs/<id>` (vai para `dados/removidos/`, dá para trazer de volta) |
| Abrir um livro na tela | navegador em `http://127.0.0.1:4366/#/livro/<id>` |
| Marcações de todos os livros em Markdown | `GET /api/anotacoes.md` (de um livro: `GET /api/docs/<id>/anotacoes.md`) |
| Vozes disponíveis | `GET /api/vozes` (`id`, `nome`, `idioma` e `grupo` de cada voz) |
| Preferências (tema, voz, velocidade) | `GET /api/preferencias`; `PUT /api/preferencias` com só as chaves a mudar (`voz`, `vozIngles`, `velocidade`, `tema`: escuro, sepia ou claro) |
| Significado de uma palavra | `GET /api/significado?palavra=...&lingua=pt` (ou `en`) |

Livro que monta o texto só no navegador e PDF escaneado (só imagem) não importam: o servidor
responde com o motivo. Diga isso à pessoa em vez de insistir.

## 5. Dados da pessoa

- Tudo dela fica em `dados/` (livros, ponto onde parou, marcações, áudios gerados) e as vozes
  Kokoro em `vozes-kokoro/`. As duas pastas estão no `.gitignore`.
- **Nunca apague `dados/`** nem rode comando que a limpe. Para levar para outro computador,
  copie `dados/` (e `vozes-kokoro/`, para não baixar as vozes de novo).
- Os áudios gerados (`dados/cache-audio/`) se aparam sozinhos acima de 800 MB.

## 6. Atualizar

- Clonado com git: `git pull` e `npm install`, com o leitor fechado. `dados/` e `vozes-kokoro/`
  ficam como estão.
- Baixado em zip: extraia o zip novo numa pasta nova e mova para ela `dados/` e
  `vozes-kokoro/` da pasta antiga; depois `npm install`.

## 7. Problemas comuns

| Sintoma | Causa e conserto |
|---|---|
| `node` não é reconhecido / command not found | Node não instalado ou terminal aberto antes: instale e abra um terminal novo |
| `npm install` falha | sem internet ou proxy; tente de novo; em rede de empresa, `npm config get proxy` |
| Página não abre | servidor não está no ar: rode `npm start` e leia o erro no terminal |
| Mac: "não pode ser aberto porque é de um desenvolvedor não identificado" | botão direito > Abrir > Abrir, ou o `xattr` do passo 5 |
| Windows: "o Windows protegeu o computador" | Mais informações > Executar assim mesmo |
| Vozes do Edge somem | estão sem internet; Kokoro e as do sistema seguem funcionando |
| Kokoro falha ao baixar | leia `erro` em `GET /api/vozes/kokoro`; apague a pasta `vozes-kokoro/` (só ela) e peça de novo |
| Voz para no meio em velocidade alta | Desempenho da voz em Alto desempenho, ou velocidade menor |

## 8. Onde está cada coisa no código

`server.js` liga as peças; `modulos/` é o servidor (biblioteca, importar livros, vozes,
marcações, dicionário); `public/` é a tela; `ferramentas/` são os processos de voz (Kokoro, Edge,
Windows). Mudou código do servidor: feche e abra o leitor de novo. Mudou só `public/`: basta
recarregar a página.
