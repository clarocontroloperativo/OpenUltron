@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
title Instalador de OpenUltron en Español
cd /d "%~dp0"

echo.
echo  =========================================================
echo     OpenUltron en Español - Instalador para Windows
echo  =========================================================
echo.

rem 1. Comprobar uv
where uv >nul 2>nul
if errorlevel 1 (
  echo [!] No se encontró "uv" ^(gestor de Python requerido^).
  echo     Intentando instalar uv automáticamente...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"
  set "PATH=%USERPROFILE%\.local\bin;%USERPROFILE%\.cargo\bin;%PATH%"
  where uv >nul 2>nul
  if errorlevel 1 (
    echo.
    echo [X] No se pudo instalar uv automáticamente.
    echo     Instálalo manualmente desde: https://docs.astral.sh/uv/getting-started/installation/
    echo     Luego cierra esta ventana y vuelve a ejecutar "Instalar Ultron.cmd".
    echo.
    pause
    exit /b 1
  )
)
echo [OK] uv detectado.

rem 2. Comprobar Node.js 22+
where node >nul 2>nul
if errorlevel 1 (
  echo [!] No se encontró Node.js.
  where winget >nul 2>nul
  if not errorlevel 1 (
    echo     Instalando Node.js LTS con winget...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"
  )
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo [X] Falta Node.js 22 o superior.
    echo     Descárgalo desde: https://nodejs.org
    echo     Al terminar la instalación, cierra esta ventana y vuelve a ejecutar "Instalar Ultron.cmd".
    echo.
    pause
    exit /b 1
  )
)
for /f "tokens=1 delims=." %%v in ('node -v') do set "NODE_MAJOR=%%v"
set "NODE_MAJOR=!NODE_MAJOR:v=!"
if !NODE_MAJOR! LSS 22 (
  echo [!] Tienes Node.js v!NODE_MAJOR!, pero OpenUltron recomienda Node.js 22.22 o superior.
  echo     Si algo falla en el frontend, actualiza Node.js desde: https://nodejs.org
) else (
  echo [OK] Node.js detectado ^(v!NODE_MAJOR!^).
)

echo.
echo [1/3] Instalando entorno Python, voz y control de PC con uv...
echo       ^(Esto puede tardar unos minutos la primera vez^)
uv sync --extra desktop --extra voice --extra ultron-desktop --extra browser
if errorlevel 1 (
  echo.
  echo [X] Falló la instalación de dependencias de Python ^(uv sync^).
  echo     Revisa tu conexión a internet y vuelve a intentarlo.
  echo.
  pause
  exit /b 1
)

echo.
echo [2/3] Instalando dependencias de la interfaz web ^(frontend^)...
pushd "%~dp0frontend"
call npx -y npm@11.19.0 install
if errorlevel 1 (
  echo [!] Reintentando con npm local...
  call npm install --engine-strict=false
  if errorlevel 1 (
    popd
    echo.
    echo [X] Falló la instalación del frontend.
    echo.
    pause
    exit /b 1
  )
)
popd

echo.
echo [3/3] Creando accesos directos en el Escritorio y Menú Inicio...
".venv\Scripts\python.exe" -m ultron.launcher --shortcut
if errorlevel 1 (
  echo [!] No se pudieron crear los accesos directos automáticamente ^(puedes iniciar siempre con "Iniciar Ultron.cmd"^).
)

echo.
echo  =========================================================
echo     Instalación completada correctamente.
echo  =========================================================
echo.
echo  En el primer inicio, el asistente en español te ayudará a:
echo   - Elegir tu cerebro de IA ^(NVIDIA / OpenRouter / Google gratis, u Ollama offline^)
echo   - Configurar opcionalmente Telegram, clima o búsqueda web
echo.
set /p "RUN_NOW=¿Quieres configurar e iniciar Ultron ahora mismo? [S/n]: "
if /i "!RUN_NOW!"=="n" goto :done
if /i "!RUN_NOW!"=="no" goto :done

call "%~dp0Start Ultron.cmd"
exit /b %errorlevel%

:done
echo.
echo Puedes iniciar Ultron cuando quieras haciendo doble clic en "Iniciar Ultron.cmd"
echo o desde el acceso directo "Ultron" en tu Escritorio.
echo.
pause
exit /b 0
