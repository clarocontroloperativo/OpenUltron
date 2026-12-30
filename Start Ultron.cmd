@echo off
chcp 65001 >nul
setlocal
rem Inicia Ultron en español: icono en la bandeja junto al reloj, orbe flotante y ventana de Ultron.
rem   "Start Ultron.cmd"            inicia (la primera vez pide tu clave de IA; puedes omitirla)
rem   "Start Ultron.cmd" --setup    cambia tu IA, claves y extras
rem   "Start Ultron.cmd" --no-start solo configuración y comprobaciones
rem   "Start Ultron.cmd" --shortcut crea accesos directos en el Escritorio y el Menú Inicio
rem Esta ventana muestra qué falló si Ultron no puede iniciar, y queda abierta para que puedas leerlo.
title Ultron
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
  echo [X] Ultron aún no está instalado en esta carpeta: falta la carpeta .venv.
  echo.
  echo     Ejecuta primero "Instalar Ultron.cmd" ^(doble clic^) o instala manualmente con uv:
  echo       uv sync --extra desktop --extra voice --extra ultron-desktop --extra browser
  echo       cd frontend
  echo       npx -y npm@11.19.0 install
  echo.
  pause
  exit /b 1
)

".venv\Scripts\python.exe" -m ultron.launcher %*
if errorlevel 1 (
  echo.
  pause
  exit /b 1
)
rem Iniciado: deja el mensaje visible unos segundos y luego cierra.
timeout /t 6 >nul
exit /b 0
