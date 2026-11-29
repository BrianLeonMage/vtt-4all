# Decisiones del proyecto

| Tema | Decisión |
|---|---|
| Reglas | 2024 (SRD 5.2) |
| Cuentas | Ilimitadas por servidor; el primer usuario registrado es administrador |
| Límites por cuenta | 10 personajes y 2 partidas propias; unirse a partidas ajenas no tiene límite |
| Escenas | 10 por partida |
| Jugadores | Máximo 10 por partida, sin contar al GM |
| Idiomas | Español e inglés desde la 0.0.1 |
| Mapa | Sin cuadrícula hasta la 2.0; posiciones en píxeles y escala `px_per_5ft` para medir |
| Dispositivos | Web app responsive: celular, tablet y PC |
| Despliegue | Servidor propio en Termux o Linux; después, la nube |
| Homebrew | El GM crea objetos y conjuros propios |
| IA | Local con Ollama en cada instalación, opcional y desactivable |
| Licencia | MIT |

## Decisiones técnicas

- **SQLite con `node:sqlite`.** Viene con Node 22.13+, no compila nada nativo y funciona en Termux.
- **Un solo proceso.** El servidor Node sirve la API, Socket.io y el cliente compilado.
- **Dados en el servidor.** El cliente solo anima el resultado; así nadie puede alterar una tirada.
- **La nube y Vercel.** Vercel no mantiene conexiones WebSocket, así que ahí solo podría ir el cliente. El servidor tendría que ir en Fly.io, Railway o un VPS. Cuando llegue ese momento se agregará un adaptador para Postgres.
- **Importación de Foundry.** Se apunta primero a Foundry v14 con dnd5e 5.3.x. Se guarda el JSON original junto al dato convertido, y el HTML de las descripciones se limpia antes de mostrarse.
