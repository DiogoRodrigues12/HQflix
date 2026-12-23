@echo off
setlocal
cd /d "%~dp0"
set PORT=8787

where node >nul 2>nul
if %errorlevel%==0 (
  if not exist "node_modules" (
    echo Instalando dependencias do HQflix (primeira execucao)...
    call npm.cmd install --omit=dev
    if %errorlevel% neq 0 (
      echo Falha ao instalar dependencias.
      pause
      exit /b 1
    )
  )
  echo Iniciando HQflix em http://localhost:%PORT%/catalogo/
  start "HQflix Server" cmd /c "set PORT=%PORT% && node server.js"
  timeout /t 2 /nobreak >nul
  start "" "http://localhost:%PORT%/catalogo/"
  exit /b
)

echo Node.js nao encontrado.
echo Instale o Node.js (https://nodejs.org) e tente novamente.
pause
