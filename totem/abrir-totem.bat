@echo off
rem Abre o autoatendimento da Pastelanches em tela cheia no totem.
rem --kiosk-printing imprime a senha direto na impressora padrao (a Sweda), sem janela.
rem Antes: deixe a Sweda como impressora padrao do Windows, com papel de 80 mm.
rem Agente TEF (cartao no pinpad). So sobe se o Node estiver instalado.
where node >nul 2>nul && start "Agente TEF" /min node "%~dp0agente-tef\agente.mjs"

timeout /t 8 /nobreak >nul

rem Cole aqui o endereco completo que aparece em Painel, Entrega e QR, Totem.
set "URL=https://pastelanches.vercel.app/#/totem"
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"

start "" "%CHROME%" --kiosk "%URL%" --kiosk-printing --no-first-run --disable-pinch --overscroll-history-navigation=0 --disable-session-crashed-bubble --user-data-dir="C:\PastelanchesTotem"
