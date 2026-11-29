#!/usr/bin/env bash
# Instala Vtt-4all en Linux o en Android con Termux.
# Uso: bash scripts/install.sh
set -euo pipefail

REQUIRED_MAJOR=22
REQUIRED_MINOR=13

info() { printf '\033[1;34m→\033[0m %s\n' "$1"; }
fail() { printf '\033[1;31m✗\033[0m %s\n' "$1" >&2; exit 1; }

is_termux() { [[ -n "${PREFIX:-}" && "$PREFIX" == *com.termux* ]]; }

if is_termux; then
  info "Termux detectado"
  if ! command -v node >/dev/null 2>&1; then
    info "Instalando Node.js y Git…"
    pkg update -y
    pkg install -y nodejs git
  fi
fi

command -v node >/dev/null 2>&1 || fail "No se encontró Node.js. Instala Node ${REQUIRED_MAJOR}.${REQUIRED_MINOR} o superior."

version="$(node -p 'process.versions.node')"
major="${version%%.*}"
rest="${version#*.}"
minor="${rest%%.*}"
if (( major < REQUIRED_MAJOR || (major == REQUIRED_MAJOR && minor < REQUIRED_MINOR) )); then
  fail "Node ${version} es muy viejo. Se necesita ${REQUIRED_MAJOR}.${REQUIRED_MINOR} o superior."
fi
info "Node ${version}"

cd "$(dirname "$0")/.."

info "Instalando dependencias…"
npm install

info "Compilando…"
npm run build

[[ -f .env ]] || cp .env.example .env

echo
info "Listo. Arranca el servidor con:  npm start"
if is_termux; then
  info "Para que Android no lo cierre, ejecuta antes:  termux-wake-lock"
fi
