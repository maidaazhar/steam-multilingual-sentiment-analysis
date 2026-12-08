@echo off
setlocal
set "ROOT=%~dp0"
set "DATA=%ROOT%TextMining_Project\data"
set "NLTK_DATA=%ROOT%.nltk_data"
if not exist "%DATA%\dashboard_v6\app.py" (
  echo Project files not found in "%DATA%".
  pause
  exit /b 1
)
cd /d "%DATA%"
"C:\Users\maida\AppData\Local\Programs\Python\Python313\python.exe" -u "dashboard_v6\app.py"
if errorlevel 1 pause
