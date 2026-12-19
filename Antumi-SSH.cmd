@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "ANTUMI_HOME=%USERPROFILE%\.antumi-ssh"
set "ELECTRON_RUN_AS_NODE="
node --import ../antumi-host/node_modules/tsx/dist/loader.mjs launch-ssh.mjs %1
if errorlevel 1 pause
