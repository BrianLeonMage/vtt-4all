#!/usr/bin/env bash
# Regenera la versión en español del compendio (content/books/srd-2024/i18n/es) a partir de la
# traducción comunitaria del SRD 5.2.1 (CC BY 4.0) y de las fuentes del sistema dnd5e de Foundry.
set -euo pipefail

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "→ Descargando la traducción al español…"
git clone --quiet --depth 1 https://github.com/foundryvtt-sinregistrar/translate-dnd5e-sdr2-es.git "$TMP/es"

echo "→ Descargando los nombres en inglés del sistema dnd5e…"
git clone --quiet --depth 1 --filter=blob:none --sparse https://github.com/foundryvtt/dnd5e.git "$TMP/dnd5e"
git -C "$TMP/dnd5e" sparse-checkout set packs/_source

node "$(dirname "$0")/import-srd-es.mjs" "$TMP/es" "$TMP/dnd5e"
