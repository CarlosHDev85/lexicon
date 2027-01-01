#!/usr/bin/env bash
# Rust tests on a disposable keyring and without one. Then the real application
# against a simulated provider. Nothing here touches your keys, screen or microphone.
set -euo pipefail
cd "$(dirname "$0")/.."
binary=${1:-target/release/lexicon}

cargo test --locked
DBUS_SESSION_BUS_ADDRESS=unix:path=/nonexistent \
  cargo test --locked -- --ignored --exact credentials::tests::without_a_keyring_keys_live_in_memory_or_the_environment

home=$(mktemp -d)
trap 'rm -rf "$home"' EXIT
XDG_DATA_HOME=$home XDG_RUNTIME_DIR=$home dbus-run-session -- bash -c '
  printf synthetic | gnome-keyring-daemon --unlock --components=secrets >/dev/null
  cargo test --locked -- --ignored --exact credentials::tests::persists_replaces_and_removes_separate_keys'

voice=()
if command -v pulseaudio >/dev/null && command -v espeak-ng >/dev/null; then
  voice=(--voice)
else
  echo "Sin pulseaudio y espeak-ng se omite la prueba de voz."
fi
if [[ -x $binary ]]; then
  dbus-run-session -- node linux/native-test.mjs "$binary" "${voice[@]}"
else
  echo "Falta $binary. Ejecuta npm run linux:bin para la prueba de la app."
  exit 1
fi
