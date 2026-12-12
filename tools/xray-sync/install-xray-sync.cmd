@echo off
rem SAMRIV Fund X-Ray sync - one-time setup. Put this file and samriv-xray-sync.ps1 in D:\SAMRIV X-RAY and double-click it.
setlocal
set "HERE=%~dp0"
where git >nul 2>nul || (echo Git is not installed. Install it from https://git-scm.com/download/win and run this again. & pause & exit /b 1)
echo Creating the AMC folders and connecting to GitHub (a GitHub sign-in window may open)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%samriv-xray-sync.ps1"
if errorlevel 1 (echo. & echo Setup did not finish - see sync-log.txt in this folder. & pause & exit /b 1)
echo Scheduling the sync every 2 hours...
schtasks /Create /F /SC HOURLY /MO 2 /TN "SAMRIV X-Ray sync" /TR "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%HERE%samriv-xray-sync.ps1\"" >nul
if errorlevel 1 (echo Could not create the scheduled task. & pause & exit /b 1)
echo.
echo Done. Save each month's portfolio files into the AMC folders here (ICICI, HDFC, Kotak ...).
echo They are uploaded every 2 hours and samriv.in updates by itself.
pause
