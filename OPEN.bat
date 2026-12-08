@echo off
cd /d "%~dp0"
start "" http://localhost:4800/#parent
node serve.mjs
