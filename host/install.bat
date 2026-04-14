@echo off
setlocal

set EXT_ID=%1
if "%EXT_ID%"=="" (
    echo Usage: install.bat ^<EXTENSION_ID^>
    echo.
    echo Find your extension ID at brave://extensions (enable Developer mode)
    pause
    exit /b 1
)

:: Paths
set HOST_DIR=%~dp0
set PYTHON_EXE=C:\Users\honoh\AppData\Local\Programs\Python\Python313\python.exe
set HOST_SCRIPT=%HOST_DIR%rmx_host.py
set MANIFEST_PATH=%HOST_DIR%rmx_host.json

:: Normalise backslashes for JSON (double them)
set HOST_SCRIPT_JSON=%HOST_SCRIPT:\=\\%
set PYTHON_EXE_JSON=%PYTHON_EXE:\=\\%

:: Write the native messaging manifest
(
echo {
echo   "name": "com.rmx.host",
echo   "description": "rmX silent screenshot writer",
echo   "path": "%PYTHON_EXE_JSON%",
echo   "type": "stdio",
echo   "allowed_origins": ["chrome-extension://%EXT_ID%/"]
echo }
) > "%MANIFEST_PATH%"

:: Patch the manifest to include the script as an argument
:: Chrome native messaging calls: path [args...] but for Python scripts
:: we wrap with a .bat launcher instead
set LAUNCHER=%HOST_DIR%rmx_host_launcher.bat
(
echo @echo off
echo "%PYTHON_EXE%" "%HOST_SCRIPT%"
) > "%LAUNCHER%"

:: Re-write manifest pointing to launcher
(
echo {
echo   "name": "com.rmx.host",
echo   "description": "rmX silent screenshot writer",
echo   "path": "%LAUNCHER:\=\\%",
echo   "type": "stdio",
echo   "allowed_origins": ["chrome-extension://%EXT_ID%/"]
echo }
) > "%MANIFEST_PATH%"

:: Register for Brave
reg add "HKCU\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\com.rmx.host" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f

:: Also register for Chrome (in case user runs in Chrome too)
reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.rmx.host" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f

echo.
echo ============================================
echo  rmX host installed successfully!
echo  Extension ID: %EXT_ID%
echo  Manifest: %MANIFEST_PATH%
echo ============================================
echo  Reload the extension in brave://extensions
echo ============================================
pause
