@echo off
rem SAMRIV Fund X-Ray sync - one-time setup. Put this file and samriv-xray-sync.ps1 in D:\SAMRIV X-RAY and double-click it.
setlocal
set "HERE=%~dp0"
where git >nul 2>nul || (echo Git is not installed. Install it from https://git-scm.com/download/win and run this again. & pause & exit /b 1)
echo Creating the AMC folders, connecting to GitHub (a sign-in window may open) and scheduling the daily upload...
powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%samriv-xray-sync.ps1" -Install
if errorlevel 1 (echo. & echo Setup did not finish - see sync-log.txt in this folder. & pause & exit /b 1)
echo.
echo Done. Save each month's portfolio files into the AMC folders here (ICICI, HDFC, Kotak ...).
echo They are uploaded every day at 7 pm and samriv.in updates by itself.
pause
