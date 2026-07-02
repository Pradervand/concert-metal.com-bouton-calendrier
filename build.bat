@echo off
setlocal

cd /d "%~dp0"

for /f "delims=" %%V in ('
    powershell -NoProfile -Command "(Get-Content manifest.json -Raw | ConvertFrom-Json).version"
') do set VERSION=%%V

if not exist dist mkdir dist

set ZIP=dist\concerts-metal-calendar-%VERSION%.zip
set XPI=dist\concerts-metal-calendar-%VERSION%.xpi

if exist "%ZIP%" del "%ZIP%"
if exist "%XPI%" del "%XPI%"

powershell -NoProfile -Command ^
    "Compress-Archive -Path manifest.json,content.js,content.css,README.md -DestinationPath '%ZIP%'"

ren "%ZIP%" "concerts-metal-calendar-%VERSION%.xpi"

echo Built %XPI%

pause