# Roadmap

## 0.0.1 · MVP

Flujo completo: me registro → creo un personaje → creo una partida → mi amigo entra → movemos tokens y tiramos dados juntos.

| # | Bloque | Estado |
|---|---|---|
| 1 | Repositorio base: `server`, `web`, `shared`, pruebas, licencia | ✅ |
| 2 | Servidor y base de datos: Fastify, SQLite, migraciones | ✅ |
| 3 | Cuentas: registro, inicio de sesión, sesión con cookie; el primer usuario es admin | ✅ |
| 4 | Idiomas: i18next con español e inglés | ✅ (los mensajes de validación de reglas siguen solo en español) |
| 5 | Datos del SRD 5.2 empaquetados con el release | ✅ compendio local de Open5e en `content/srd-2024` (en inglés) |
| 6 | Personajes: cuestionario, hoja básica, máximo 10 por cuenta | ✅ |
| 7 | Partidas: crear (máx. 2), unirse con código, máx. 10 jugadores, roles | ✅ |
| 8 | Tiempo real: salas, chat y dados calculados en el servidor | ✅ |
| 9 | Escena: imagen de fondo, tokens libres, lista de tokens activos, máx. 10 escenas | ✅ (UI provisional hasta el diseño) |
| 10 | Termux: script de instalación y prueba en un celular real | 🟡 script inicial |

También en el MVP:
- Token automático para cada jugador con personaje, en la escena activa. Solo lo mueven él y el GM.
- Menú contextual del token (clic derecho o mantener presionado) para abrir la hoja.
- Hoja con pestañas: hoja de personaje, inventario (objetos, peso y monedas) y conjuros (anotados a mano, con CD y ataque calculados).

- Disposición de tokens (aliado, neutral, enemigo) con colores; el GM la cambia desde el menú.
- Barras de vida en los tokens: personajes con los PV de su hoja, criaturas con los suyos propios. Los jugadores solo ven números de aliados; de los demás, si están malheridos. Con 0 PV el token se pone gris.
- Equipo: armas equipadas como opción de ataque (característica, competencia de la clase y bono mágico; daño con su tipo y las defensas del objetivo); armadura y escudo equipados calculan la CA; objetos como la Varita del mago de guerra suman al ataque de conjuro.
- El GM ataca con el token que elija: criaturas del bestiario con sus acciones de ataque (bonificador, dados y tipo de daño del SRD) o personajes con sus conjuros.
- Atacar desde el menú del token: elegir conjuro con tirada de ataque, comparar con la CA del objetivo en el servidor y, si impacta, tirar el daño (crítico con dados dobles).
- Compendio SRD 5.2 local en inglés y español (según el idioma de la interfaz): buscar y agregar conjuros y objetos a la hoja; bestiario del GM con estadísticas de criaturas.
- Niveles 1 a 20: el dueño sube o baja el nivel desde la hoja. PV máximos con el promedio del dado de golpe, bono de competencia, trucos que escalan y espacios de conjuro hasta el nivel que puede lanzar.
- Los jugadores solo ven en el compendio los conjuros de su clase hasta el nivel que pueden lanzar (más los de Iniciado en la magia de su trasfondo); el GM ve todos.
- Subclases del SRD 5.2 (una por clase): el dueño la elige en la hoja desde el nivel 3; se muestra junto a la clase.
- Libros de reglas ([formato](formato-libros.md)): el SRD 5.2 es el libro base; cualquier usuario puede importar libros propios (`.json`) con clases, subclases, especies, trasfondos, dotes, conjuros, objetos o criaturas. Cada partida y cada personaje eligen sus libros al crearse; el personaje no cambia de reglas y solo entra a partidas que tengan sus libros.

Fuera del MVP: editor de escenas completo, dados 3D, rasgos de clase y de subclase por nivel, combate, homebrew, e IA.

## Después del MVP

- **0.1** — Hoja completa (diseño propio), dados 3D, importar JSON de Forge VTT / Foundry.
- **0.2** — Editor de escenas e importar libros en `.zip`.
- **0.3** — Iniciativa, PV, condiciones y monstruos de Open5e.
- **0.4** — Rasgos de clase y de subclase por nivel, niebla de guerra, IA local con Ollama.
- **1.0** — Instalable en Linux y Termux, pulido, listo para desplegar en la nube.
- **2.0** — Cuadrícula, generador de mapas y modo proyector para partidas presenciales.
