@echo off
rem Leitor em Voz no Windows: dois cliques aqui. Na primeira vez instala o que
rem falta (uns 2 minutos); depois abre direto. Esta janela fica aberta enquanto
rem o leitor estiver em uso: fechar ela fecha o leitor.
chcp 65001 >nul
cd /d "%~dp0"
title Leitor em Voz

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  O Leitor em Voz precisa do Node.js, que e gratis.
  echo  Vou abrir a pagina dele: baixe a versao LTS, instale e abra este atalho de novo.
  echo.
  start "" https://nodejs.org/pt
  pause
  exit /b 1
)

if not exist node_modules (
  echo.
  echo  Primeira vez: instalando o leitor. Leva uns 2 minutos...
  echo.
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo  A instalacao falhou. Confira a internet e abra este atalho de novo.
    pause
    exit /b 1
  )
)

if not defined PORT set PORT=4366
echo.
echo  Leitor em Voz aberto em http://127.0.0.1:%PORT%
echo  Deixe esta janela aberta enquanto ouve. Para fechar o leitor, feche esta janela.
echo.
set LEITOR_ABRIR=1
node server.js
pause
