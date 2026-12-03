# Leitor em Voz

Transforma livro, PDF, página da web ou texto colado em audiobook. Os capítulos viram
faixas, como num app de música, o texto fica na tela com a frase lida em destaque, e o
ponto onde você parou fica salvo sozinho.

Roda no seu computador, Windows ou Mac. Já vem com os 5 livros do Alan Nicolas na
estante: Vida Lendária, Mente Lendária, Pareto ao Cubo, A 8ª Revolução e Company Brain.

## Com IA (o jeito mais fácil)

Abra o Claude Code, o Codex ou outra IA que mexe no computador e cole:

> Instale e abra para mim o Leitor em Voz, de https://github.com/diegodiniz1/leitor-em-voz.
> Siga o AGENTS.md do repositório. Depois baixe as vozes Kokoro.

O [AGENTS.md](AGENTS.md) é o guia para a IA: instalar no Windows ou no Mac, abrir, baixar as
vozes, adicionar livros por você, atualizar sem perder nada e resolver os problemas comuns.
Depois de instalado, dá para pedir à IA coisas como "adicione este PDF ao leitor" ou "baixe de
novo o Company Brain".

## Instalar à mão (uma vez só)

1. **Instale o Node.js**, que é grátis: entre em [nodejs.org](https://nodejs.org/pt),
   baixe a versão **LTS** e instale, clicando em "Próximo" até o fim.
2. **Baixe o leitor:** nesta página do GitHub, botão verde **Code** > **Download ZIP**.
   Extraia o zip numa pasta sua (Documentos, por exemplo).
3. **Abra o leitor:**
   - **Windows:** dois cliques em `Abrir leitor.cmd`. Se o Windows avisar que protegeu o
     computador, clique em **Mais informações** > **Executar assim mesmo**.
   - **Mac:** na primeira vez, clique com o botão direito em `Abrir leitor.command` >
     **Abrir** > **Abrir**. Nas próximas, dois cliques bastam.

Na primeira vez ele instala o que falta (uns 2 minutos) e baixa os livros do Alan. O
navegador abre sozinho em `http://127.0.0.1:4366`. A janela preta (Windows) ou do
Terminal (Mac) fica aberta enquanto você ouve: fechar ela fecha o leitor.

## Vozes

Escolha a voz no botão de voz da barra do player. Cada livro usa a voz da língua dele:
livro em inglês toca com a voz de inglês, e o resto com a de português.

| Vozes | Internet | Como ter |
|---|---|---|
| **Kokoro** (Santa, Alex e Dora em português; Michael, Heart e outras em inglês) | não precisa | botão **Baixar vozes Kokoro**, no topo da lista de vozes (cerca de 600 MB no disco) |
| **Instaladas no computador** | não precisa | já vêm no sistema |
| **Edge** (Francisca, Antonio e centenas de outras) | precisa | já funcionam |

- **Windows:** em português vêm a Maria e o Daniel (Configurações > Hora e idioma > Fala >
  Adicionar vozes, se não aparecerem). As vozes naturais do Narrador, melhores, só aparecem
  para os programas com o adaptador gratuito
  [NaturalVoiceSAPIAdapter](https://github.com/gexgd0419/NaturalVoiceSAPIAdapter).
- **Mac:** a Luciana e o Felipe falam português. Vozes melhores, as "Aprimoradas" e
  "Premium", se baixam em Ajustes do Sistema > Acessibilidade > Conteúdo Falado > Voz do
  Sistema > Gerenciar Vozes.

**Desempenho da voz** (no topo da lista de vozes, ou a tecla G), para o Kokoro:

- **Automático:** usa a placa de vídeo e passa para o processador sozinho quando outro
  programa (um jogo, edição de vídeo) está usando a placa. Só sabe disso com placa NVIDIA;
  nas outras, use os dois abaixo.
- **Alto desempenho:** gera na placa de vídeo, mais rápido, e deixa o processador livre.
- **Equilibrado:** gera no processador e deixa a placa de vídeo livre.

Dá para trocar a qualquer hora, com o livro tocando. Num computador comum, o processador gera
cerca de 3 vezes mais rápido que a fala, e a placa de vídeo, de 4 a 5 vezes. Em computador mais
fraco, no Equilibrado, pode haver pausa entre as frases nas velocidades mais altas.

## O que dá para fazer

- **Adicionar:** PDF, TXT, Markdown ou HTML (ou arrastar o arquivo para a janela), link de
  página ou de PDF, ou texto colado.
- **Ouvir:** tocar e pausar, 15 s para trás e para a frente, trocar de capítulo, velocidade
  de 0,5× a 3,5× sem mudar o tom, timer para dormir.
- **Ler junto:** a frase lida fica acesa e a tela acompanha. Clicar numa frase toca dali.
- **Marcar:** a bandeira no topo (ou a tecla B) marca a frase que está tocando. Selecionar
  um trecho deixa destacar em 4 cores e anotar. Tudo fica na aba **Marcações** e baixa em
  Markdown.
- **Buscar no livro:** a lupa no topo, ou Ctrl+F (no Mac, Cmd+F).
- **Significado:** duplo clique numa palavra e **Significado**. Em inglês funciona sem
  internet; em português vem do Wikcionário.

Teclado: espaço toca e pausa, ← e → pulam 15 s, Page Up e Page Down trocam de capítulo,
`[` e `]` mudam a velocidade, B marca, C volta à frase em destaque, G troca o desempenho da
voz, Esc fecha o que estiver aberto.

## Onde ficam seus livros

Na pasta `dados/`, dentro da pasta do leitor: os livros, o ponto onde você parou, as
marcações e os áudios já gerados. Para levar tudo para outro computador, copie a pasta
`dados/` para o leitor de lá.

Para atualizar o leitor, baixe o zip novo e copie para ele a sua pasta `dados/` (e a
`vozes-kokoro/`, para não baixar as vozes de novo).

## Problemas comuns

- **"node não é reconhecido" ou "command not found: node":** o Node.js não foi instalado,
  ou foi instalado com a janela aberta. Instale e abra o atalho de novo.
- **A página não abre:** confira se a janela do leitor está aberta e entre em
  `http://127.0.0.1:4366`.
- **Vozes do Edge não aparecem:** elas precisam de internet. As do computador e as do
  Kokoro funcionam sem.
- **Sem os atalhos:** abra o Terminal (ou o Prompt de Comando) na pasta do leitor e rode
  `npm install` e depois `npm start`.

Livro que monta o texto só no navegador e PDF escaneado (só imagem) não têm texto para ler.
