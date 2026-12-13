@echo off
setlocal
chcp 65001 >nul

set "DIR=%~dp0"
set "TARGET=%DIR%index.html"
set "URL=file:///%TARGET:\=/%"
if not "%~1"=="" set "URL=%URL%?scene=%~1"

set "BROWSER="
set "EXTRA="

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  set "EXTRA=--guest"
)
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  set "EXTRA=--guest"
)

if not defined BROWSER (
  echo 未找到 Chrome 或 Edge，尝试用默认浏览器打开（打开后请按 F 或点击「全屏」按钮）。
  start "" "%TARGET%"
  exit /b 0
)

set "PROFILE=%TEMP%\hologram-anim-fullscreen-profile"
start "" "%BROWSER%" --app="%URL%" --start-fullscreen --new-window --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --disable-features=Translate %EXTRA%
endlocal
