@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "PORT=8137"
set "URL=http://127.0.0.1:%PORT%/"

call :check
if not errorlevel 1 goto :open

where python.exe >nul 2>nul
if errorlevel 1 goto :nopython

echo Starting SeqStudio local preview at %URL% ...
rem A minimized Python console is intentional: http.server needs a valid stderr handle.
start "" /min python.exe -m http.server %PORT% --bind 127.0.0.1
goto :wait

:wait
for /l %%I in (1,1,30) do (
  ping -n 2 127.0.0.1 >nul
  call :check
  if not errorlevel 1 goto :open
)
goto :failed

:check
python.exe -c "import urllib.request,sys; r=urllib.request.urlopen('http://127.0.0.1:8137/', timeout=2); sys.exit(0 if b'SeqStudio' in r.read() else 1)" >nul 2>nul
exit /b %errorlevel%

:open
if not "%SEQ_PREVIEW_NO_OPEN%"=="1" start "" "%URL%"
echo SeqStudio preview: %URL%
exit /b 0

:nopython
echo Python 3 was not found. Opening the self-contained local file instead.
if exist "%~dp0index.html" start "" "%~dp0index.html"
exit /b 0

:failed
echo The local server did not answer at %URL%.
echo If another program is using port %PORT%, free it and run this launcher again.
if not "%SEQ_PREVIEW_NO_OPEN%"=="1" pause
exit /b 1
