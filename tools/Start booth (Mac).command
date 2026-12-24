#!/bin/bash
# Opens the game full screen, with sound, and keeps the screen awake. Quit with Command-Q.
# Three arcade buttons wired as buttons 1, 2 and 3 (left, big, right)? Change 0 to 3.
BOARD=0
cd "$(dirname "$0")" || exit 1
GAME="file://$(pwd | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's/#/%23/g' -e 's/?/%3F/g')/Easy%20Does%20It.html"
[ "$BOARD" = 3 ] && GAME="$GAME?board=3"
for APP in "Google Chrome" "Microsoft Edge" "Chromium" "Brave Browser"; do
  EXE="/Applications/$APP.app/Contents/MacOS/$APP"
  if [ -x "$EXE" ]; then
    exec caffeinate -di "$EXE" --kiosk --no-first-run --no-default-browser-check --disable-pinch --overscroll-history-navigation=0 \
      --autoplay-policy=no-user-gesture-required --hide-crash-restore-bubble --user-data-dir="$HOME/Library/Application Support/Easy Does It booth" "$GAME"
  fi
done
echo "Chrome or Edge isn't installed, so this opens in your usual browser."
open "Easy Does It.html"
