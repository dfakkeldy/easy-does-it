@echo off
rem Opens the game full screen, with sound. Quit with Alt+F4. Set the PC's own sleep and screen timers to Never.
rem Three arcade buttons wired as buttons 1, 2 and 3 (left, big, right)? Change 0 to 3.
set "BOARD=0"
set "GAME=%~dp0Easy Does It.html"
if "%BOARD%"=="3" set "GAME=file:///%~dp0Easy Does It.html?board=3"
set "FLAGS=--kiosk --no-first-run --hide-crash-restore-bubble --disable-pinch --overscroll-history-navigation=0 --autoplay-policy=no-user-gesture-required --edge-kiosk-type=fullscreen"
set "PROFILE=%LOCALAPPDATA%\Easy Does It booth"
for %%P in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
  if exist %%P ( start "" %%P %FLAGS% --user-data-dir="%PROFILE%" "%GAME%" & exit /b )
)
start "" "%GAME%"
