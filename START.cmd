@echo off
cd /d "%~dp0"
title AgroWater - ARNA
if exist node.exe (
  ".\node.exe" server.mjs --open
) else (
  if not exist dist\index.html (
    echo Run npm ci and npm run build first. See README.md.
  ) else (
    node server.mjs --open
  )
)
pause
