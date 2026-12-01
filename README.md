# Vtt-4all

Tablero virtual (VTT) open source para partidas de rol con reglas 5e (2024).
Autoalojable: corre en una PC con Linux o en un celular Android con Termux.

*Open-source virtual tabletop for 5e (2024 rules). Self-hostable on Linux or on Android via Termux. English summary at the end.*

> **Estado:** versión 0.0.1 (MVP) en pruebas. Ya se puede crear cuenta, personajes y partidas, mover tokens y tirar dados en tiempo real. La interfaz es provisional.

## Qué hará

- Cuentas de usuario, hasta 10 personajes por cuenta, creados con un cuestionario guiado.
- Partidas con hasta 10 jugadores y 10 escenas, unirse con un código.
- Mapa con tokens que se mueven libremente, sin cuadrícula.
- Chat y tiradas de dados en tiempo real, calculadas en el servidor.
- Compendio del SRD 5.2 vía [Open5e](https://open5e.com), en inglés y español, guardado en el proyecto (funciona sin internet).
- Importar personajes y conjuros desde el JSON de Forge VTT / Foundry (dnd5e).
- Homebrew del GM e IA local opcional con [Ollama](https://ollama.com).
- Español e inglés.

La ruta completa está en [docs/roadmap.md](docs/roadmap.md).

## Requisitos

- Node.js **22.13 o superior** (usa el módulo integrado `node:sqlite`).
- npm 10 o superior.

## Desarrollo

```bash
git clone https://github.com/BrianLeonMage/vtt-4all.git
cd vtt-4all
npm install
npm run dev
```

- Cliente: http://localhost:5173
- Servidor: http://localhost:3000 (API en `/api`, tiempo real en `/socket.io`)

Desde otro dispositivo de tu red, usa la IP de tu computadora, por ejemplo `http://192.168.1.20:5173`.

Otros comandos:

| Comando | Qué hace |
|---|---|
| `npm test` | Corre las pruebas (Vitest) |
| `npm run typecheck` | Revisa los tipos de todo el proyecto |
| `npm run build` | Compila `shared`, servidor y cliente |
| `npm start` | Arranca el servidor ya compilado, que también sirve el cliente |
| `npm run format` | Da formato con Prettier |
| `npm run srd:import` | Vuelve a descargar el SRD 5.2 de Open5e a `content/books/srd-2024` |
| `npm run srd:import-es` | Regenera la traducción al español en `content/books/srd-2024/i18n/es` |

## Instalar en Linux o Termux

```bash
bash scripts/install.sh
npm start
```

En Termux, instala la app desde **F-Droid o GitHub**, no desde Play Store (esa versión está desactualizada). Para que Android no cierre el servidor, ejecuta `termux-wake-lock` antes de `npm start`.

## Estructura

```
apps/
  server/     API (Fastify), tiempo real (Socket.io) y SQLite
  web/        Cliente (React + Vite)
packages/
  shared/     Tipos, límites, reglas y motor de dados compartidos
content/books Libros de reglas que vienen con Vtt-4all (el SRD 5.2)
docs/         Roadmap, decisiones, formato de libros y licencias de contenido
scripts/      Instalación e importación del SRD
```

## Contenido y licencias

El código es MIT. El contenido de reglas viene del SRD 5.2, publicado bajo CC-BY-4.0; los detalles de atribución están en [docs/contenido-y-licencias.md](docs/contenido-y-licencias.md).

### Libros de reglas propios

Cada servidor puede importar sus propios libros de reglas (subclases, conjuros, objetos, criaturas o unas reglas completas) desde la página *Libros de reglas*. Cómo escribir uno, campo por campo: [docs/guia-libros.md](docs/guia-libros.md). El diseño del formato está en [docs/formato-libros.md](docs/formato-libros.md).

Vtt-4all no está afiliado a Wizards of the Coast, Foundry Gaming ni The Forge. "Compatible con el JSON de Forge VTT" describe un formato de importación, no una asociación.

## Colaborar

Lee [CONTRIBUTING.md](CONTRIBUTING.md).

---

## English

Vtt-4all is an open-source virtual tabletop for 5e (2024 rules), designed to be self-hosted on a Linux PC or on an Android phone through Termux. It is in early development (v0.0.1). Requirements: Node.js 22.13+. Run `npm install && npm run dev` to start the dev servers. Code is MIT-licensed; rules content comes from the SRD 5.2 (CC-BY-4.0). See [CONTRIBUTING.md](CONTRIBUTING.md) to help.
