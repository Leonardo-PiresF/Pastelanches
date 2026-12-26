@echo off
rem Confere o que ja existe no totem. So le: nao instala, nao altera e nao cobra nada.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0verificar-totem.ps1"
pause
