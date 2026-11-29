# Cómo colaborar

¡Gracias por tu interés en Vtt-4all! / *Thanks for your interest! Issues and PRs in English are welcome too.*

## Antes de empezar

1. Revisa el [roadmap](docs/roadmap.md) y los issues abiertos.
2. Para cambios grandes, abre primero un issue para hablarlo.
3. Haz un fork, crea una rama desde `main` (`feat/escenas`, `fix/dados-negativos`) y abre un pull request.

## Reglas del código

- TypeScript estricto. Nada de `any` sin un comentario que explique por qué.
- La lógica de reglas y dados va en `packages/shared`, con pruebas.
- Toda validación de permisos y límites se hace en el servidor. El cliente solo avisa.
- **Sin dependencias nativas** (paquetes que compilan C/C++ al instalarse). Deben funcionar en Termux.
- Todo texto visible pasa por i18n, con su traducción en `es.json` y `en.json`.
- Antes de abrir el PR: `npm run typecheck && npm test && npm run format:check`.

## Contenido con derechos de autor

**No subas contenido que no sea del SRD o de Open5e**: nada del Player's Handbook u otros libros, ni JSON exportados desde Foundry con contenido de pago, ni imágenes ajenas. Para pruebas, usa conjuros del SRD o inventados. Ver [docs/contenido-y-licencias.md](docs/contenido-y-licencias.md).

## Mensajes de commit

Formato corto en imperativo, en español o inglés: `Agrega tiradas con ventaja`, `Fix token drag on touch`.
