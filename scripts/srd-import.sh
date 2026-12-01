#!/usr/bin/env bash
# Descarga los datos del SRD 5.2 de Open5e y regenera content/books/srd-2024/content.
# Solo hace falta cuando Open5e publica correcciones; el resultado se guarda en el repo.
set -euo pipefail

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "→ Descargando datos de Open5e…"
git clone --quiet --depth 1 --filter=blob:none --sparse https://github.com/open5e/open5e-api.git "$TMP/open5e"
git -C "$TMP/open5e" sparse-checkout set data/v2/wizards-of-the-coast/srd-2024

node "$(dirname "$0")/import-open5e.mjs" "$TMP/open5e/data/v2/wizards-of-the-coast/srd-2024"
