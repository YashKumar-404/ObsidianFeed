@echo off
setlocal
cd /d "%~dp0"
py -3 -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>nul
if not errorlevel 1 goto launcher
python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>nul
if not errorlevel 1 goto python
echo ObsidianFeed needs Python 3.10 or newer. Install Python from https://www.python.org/downloads/windows/
pause
exit /b 1
:launcher
py -3 server.py --open
goto finish
:python
python server.py --open
:finish
if errorlevel 1 pause
