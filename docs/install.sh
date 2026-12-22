#!/bin/sh
# Installs or updates Trace, live video scopes for the Mac:
#   curl -fsSL https://malloyjoshua.github.io/trace-releases/install.sh | sh
# Downloads the newest Trace from its public release page (the same feed the app's own updater reads), checks it, and
# puts Trace.app in /Applications (or ~/Applications when /Applications can't be written to). No sudo, no password.
# macOS flags what a browser downloads, not what curl does, so it has nothing to ask about when Trace opens.
# Running it again is safe: it reinstalls over the old copy, which also repairs a broken install.
#
# What it trusts. Trace isn't notarized by Apple. The feed and the zip come over HTTPS from GitHub
# (malloyjoshua/trace-releases). Before anything is installed the zip must be the exact size the feed lists, unpack to an
# app with Trace's bundle id and the feed's version, and pass a full code signature check (a damaged or edited app fails
# it). Updates after this are Sparkle's: each one is checked against the key inside the app.
#
# The whole script is one function called on the last line, so a download
# that stops halfway runs nothing instead of half an install.
#
# Settings (all optional; mostly for tests):
#   TRACE_FEED         appcast to read (default: the trace-releases appcast)
#   TRACE_INSTALL_DIR  folder that gets Trace.app (default /Applications, else ~/Applications)
#   TRACE_NO_OPEN=1    install but do not open the app
#   TRACE_FORCE=1      reinstall even when the same version is already there
set -eu

main() {
  FEED="${TRACE_FEED:-https://raw.githubusercontent.com/malloyjoshua/trace-releases/main/appcast.xml}"
  BUNDLE_ID="com.joshmalloy.trace"
  APP="Trace.app"
  LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
  TMP=""
  STAGE=""
  BG=""

  # A step running in the background (the download, unpacking, the
  # signature check) is stopped with the script.
  stop_bg() { [ -z "$BG" ] || kill "$BG" 2>/dev/null || true; BG=""; }
  cleanup() {
    stop_bg
    [ -z "$TMP" ] || rm -rf "$TMP"
    [ -z "$STAGE" ] || rm -rf "$STAGE" 2>/dev/null || true
  }
  trap cleanup EXIT
  trap 'printf "\nStopped.\n" >&2; exit 1' INT TERM HUP

  say() { printf '%s\n' "$*"; }
  fail() { printf '\n%s\n' "$*" >&2; exit 1; }
  plist() { plutil -extract "$2" raw -o - "$1/Contents/Info.plist" 2>/dev/null || true; }

  # Progress. Drawn only when a person is watching (stderr is a terminal);
  # sent to a log, the script prints plain lines instead.
  if [ -t 2 ]; then TTY=1; else TTY=""; fi
  dur() { if [ "$1" -lt 60 ]; then printf '%s s' "$1"; else printf '%s min' $(( ($1 + 30) / 60 )); fi; }
  mb1() { printf '%s.%s' $(( $1 / 1000000 )) $(( $1 % 1000000 / 100000 )); }

  # One line, redrawn in place:
  #   ██████████░░░░░░░░░░░░░░  42%  126 of 299 MB  8.4 MB/s  about 21 s left
  # Speed and time left are averaged over this attempt, so they stay steady.
  draw_bar() {
    have=$(stat -f %z "$ZIP" 2>/dev/null || echo 0)
    pct=$(( have * 100 / LEN ))
    [ "$pct" -le 100 ] || pct=100
    fill=$(( pct * 24 / 100 ))
    bar=""
    i=0
    while [ "$i" -lt 24 ]; do
      if [ "$i" -lt "$fill" ]; then bar="${bar}█"; else bar="${bar}░"; fi
      i=$((i + 1))
    done
    el=$(( $(date +%s) - T0 ))
    moved=$(( have - H0 ))
    extra=""
    if [ "$el" -ge 2 ] && [ "$moved" -gt 0 ]; then
      bps=$(( moved / el ))
      extra="  $(mb1 "$bps") MB/s  about $(dur $(( (LEN - have) / bps + 1 ))) left"
    fi
    printf '\r\033[K  %s %3s%%  %s of %s MB%s' "$bar" "$pct" $(( have / 1000000 )) $(( LEN / 1000000 )) "$extra" >&2
  }

  # One download attempt. -C - carries on from the bytes already saved.
  # Returns curl's exit status.
  fetch_zip() {
    if [ -z "$TTY" ]; then
      curl -fsSL --retry 5 --retry-delay 3 --connect-timeout 20 -C - -o "$ZIP" "$URL" </dev/null
      return
    fi
    H0=$(stat -f %z "$ZIP" 2>/dev/null || echo 0)
    T0=$(date +%s)
    curl -fsSL --retry 5 --retry-delay 3 --connect-timeout 20 -C - -o "$ZIP" "$URL" </dev/null 2>/dev/null &
    BG=$!
    while kill -0 "$BG" 2>/dev/null; do
      draw_bar
      sleep 0.5
    done
    frc=0
    wait "$BG" || frc=$?
    BG=""
    draw_bar
    printf '\r\033[K' >&2
    return "$frc"
  }

  # A slow step with a ticking clock so it never looks frozen:
  #   Unpacking... 12 s
  busy() {
    label=$1
    shift
    if [ -z "$TTY" ]; then
      say "$label..."
      "$@" </dev/null >/dev/null 2>&1
      return
    fi
    t=$(date +%s)
    "$@" </dev/null >/dev/null 2>&1 &
    BG=$!
    while kill -0 "$BG" 2>/dev/null; do
      printf '\r\033[K%s... %s' "$label" "$(dur $(( $(date +%s) - t )))" >&2
      sleep 0.5
    done
    brc=0
    wait "$BG" || brc=$?
    BG=""
    if [ "$brc" -eq 0 ]; then printf '\r\033[K%s... done\n' "$label" >&2; else printf '\r\033[K%s... failed\n' "$label" >&2; fi
    return "$brc"
  }

  [ "$(uname -s)" = Darwin ] || fail "Trace only runs on a Mac. Nothing was installed."
  [ "$(id -u)" -ne 0 ] || fail "Run the line without sudo, as yourself. It needs no password. Nothing was installed."
  osver=$(sw_vers -productVersion 2>/dev/null || echo 0)
  osmajor=${osver%%.*}
  case "$osmajor" in
    ''|*[!0-9]*) ;;
    *) [ "$osmajor" -ge 14 ] || fail "Trace needs macOS 14 (Sonoma) or newer, and this Mac has $osver. Update macOS in System Settings, then run the line again. Nothing was installed." ;;
  esac

  # Where it goes: next to an existing copy if there is one, else
  # /Applications when this user can write there, else ~/Applications.
  if [ -n "${TRACE_INSTALL_DIR:-}" ]; then
    DEST_DIR="${TRACE_INSTALL_DIR%/}"
  elif [ -d "/Applications/$APP" ] && [ -w "/Applications/$APP" ]; then
    DEST_DIR="/Applications"
  elif [ -d "$HOME/Applications/$APP" ]; then
    DEST_DIR="$HOME/Applications"
  elif [ -w /Applications ]; then
    DEST_DIR="/Applications"
  else
    DEST_DIR="$HOME/Applications"
  fi
  mkdir -p "$DEST_DIR" || fail "Could not create $DEST_DIR. Nothing was installed."
  [ -w "$DEST_DIR" ] || fail "The installer cannot write to $DEST_DIR. Nothing was installed."
  TARGET="$DEST_DIR/$APP"
  if [ -e "$TARGET" ] && [ -n "$(find "$TARGET" ! -user "$(id -u)" -print 2>/dev/null | head -n 1)" ]; then
    fail "$TARGET belongs to another user (it was probably installed with sudo or by another account). Drag it to the Trash, then run the line again."
  fi

  TMP=$(mktemp -d "${TMPDIR:-/tmp}/trace-install.XXXXXX")

  say "Checking for the newest Trace..."
  curl -fsSL --retry 3 --connect-timeout 20 -o "$TMP/appcast.xml" "$FEED" \
    || fail "Could not reach Trace's release feed. Check the internet connection and run the line again. Nothing was installed."
  # The newest release is the first <item>; its full download is the first
  # enclosure that is a .zip (the deltas after it are .delta files).
  ENCL=$(grep -m 1 -o '<enclosure url="[^"]*\.zip" length="[0-9]*"' "$TMP/appcast.xml" || true)
  URL=$(printf '%s' "$ENCL" | sed -n 's/.*url="\([^"]*\)".*/\1/p')
  LEN=$(printf '%s' "$ENCL" | sed -n 's/.*length="\([0-9]*\)".*/\1/p')
  VER=$(sed -n 's:.*<sparkle\:shortVersionString>\([^<]*\)</sparkle\:shortVersionString>.*:\1:p' "$TMP/appcast.xml" | head -n 1)
  case "$URL" in https://*) ;; *) fail "Trace's release feed did not list a download. Nothing was installed. Report it at https://github.com/malloyjoshua/trace-releases/issues" ;; esac
  [ -n "$LEN" ] && [ -n "$VER" ] || fail "Trace's release feed was incomplete. Nothing was installed. Report it at https://github.com/malloyjoshua/trace-releases/issues"

  if [ -d "$TARGET" ] && [ "$(plist "$TARGET" CFBundleIdentifier)" = "$BUNDLE_ID" ] \
    && [ "$(plist "$TARGET" CFBundleShortVersionString)" = "$VER" ] && [ -z "${TRACE_FORCE:-}" ] \
    && codesign --verify --deep --strict "$TARGET" >/dev/null 2>&1; then
    say "Trace $VER is already installed in $DEST_DIR and up to date."
    [ -n "${TRACE_NO_OPEN:-}" ] || open "$TARGET" || true
    return 0
  fi

  # Only the copy being replaced has to be closed (ps shows each running
  # Trace's full program path; a copy somewhere else can stay open).
  for pid in $(pgrep -x Trace 2>/dev/null || true); do
    if [ "$(ps -o comm= -p "$pid" 2>/dev/null)" = "$TARGET/Contents/MacOS/Trace" ]; then
      fail "Trace is open. Quit it first (Trace menu > Quit Trace), then run the line again. Nothing was changed."
    fi
  done

  ZIP="$TMP/Trace.zip"
  say "Downloading Trace $VER ($(( LEN / 1000000 )) MB)..."
  started=$(date +%s)
  tries=0
  until fetch_zip; do
    tries=$((tries + 1))
    [ "$tries" -lt 4 ] || fail "The download kept failing. Check the internet connection and run the line again. Nothing was installed."
    say "The connection dropped. Picking up where it stopped..."
    sleep 3
  done
  got=$(stat -f %z "$ZIP" 2>/dev/null || echo 0)
  [ "$got" = "$LEN" ] || fail "The download is $got bytes but should be $LEN. Run the line again. Nothing was installed."

  say "Downloaded in $(dur $(( $(date +%s) - started )))."

  # Unpack beside the destination so the final move is a rename on one disk.
  STAGE="$DEST_DIR/.trace-stage.$$"
  rm -rf "$STAGE"
  mkdir -p "$STAGE"
  busy "Unpacking" ditto -x -k "$ZIP" "$STAGE" \
    || fail "The download could not be unpacked. Run the line again. Nothing was installed."
  rm -rf "$ZIP" "$STAGE/__MACOSX"
  NEW="$STAGE/$APP"
  [ -d "$NEW" ] || fail "The download did not contain Trace.app. Nothing was installed. Report it at https://github.com/malloyjoshua/trace-releases/issues"
  [ "$(plist "$NEW" CFBundleIdentifier)" = "$BUNDLE_ID" ] || fail "The download is not Trace. Nothing was installed. Report it at https://github.com/malloyjoshua/trace-releases/issues"
  [ "$(plist "$NEW" CFBundleShortVersionString)" = "$VER" ] || fail "The download is not the version the feed lists. Nothing was installed. Report it at https://github.com/malloyjoshua/trace-releases/issues"
  busy "Checking the app" codesign --verify --deep --strict "$NEW" \
    || fail "The downloaded app failed its signature check (it is damaged). Run the line again. Nothing was installed."

  # Swap: the old copy steps aside, the new one moves in, then the old one
  # goes. Another app that happens to be called Trace.app is kept, renamed.
  if [ -e "$TARGET" ]; then
    if [ "$(plist "$TARGET" CFBundleIdentifier)" = "$BUNDLE_ID" ]; then
      mv "$TARGET" "$STAGE/old.app" || fail "Could not move the old Trace aside. Nothing was changed."
    else
      KEEP="$DEST_DIR/Trace (previous).app"
      [ ! -e "$KEEP" ] || KEEP="$DEST_DIR/Trace (previous $$).app"
      mv "$TARGET" "$KEEP" || fail "Could not move the other Trace.app aside. Nothing was changed."
      say "An older Trace app was kept as \"$KEEP\"; drag it to the Trash once the new one works."
    fi
  fi
  if ! mv "$NEW" "$TARGET"; then
    [ ! -d "$STAGE/old.app" ] || mv "$STAGE/old.app" "$TARGET" || true
    fail "Could not put Trace in $DEST_DIR. The old copy, if any, is back in place."
  fi
  rm -rf "$STAGE"
  STAGE=""
  [ ! -x "$LSREGISTER" ] || "$LSREGISTER" -f "$TARGET" >/dev/null 2>&1 || true

  say ""
  say "Trace $VER is installed in $DEST_DIR."
  say "It checks for updates once a day (Trace menu > Check for Updates)."
  if [ -z "${TRACE_NO_OPEN:-}" ]; then
    open "$TARGET" || say "Open it from $DEST_DIR."
  fi
}

main "$@"
