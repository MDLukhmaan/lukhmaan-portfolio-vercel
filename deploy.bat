@echo off
setlocal
cd /d "%~dp0"
title Deploy portfolio to Vercel
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install it from https://nodejs.org and run this again.
  goto :end
)
echo Signing in to Vercel...
call npx -y vercel@latest login
if errorlevel 1 goto :fail
echo Publishing...
call npx -y vercel@latest --prod
if errorlevel 1 goto :fail
echo.
echo Done. First time? Add the database and settings described in SETUP.md, then run this again.
goto :end
:fail
echo Something went wrong. Read the message above and try again.
:end
pause
