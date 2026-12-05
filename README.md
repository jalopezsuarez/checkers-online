# Checkers Online

Damas minimalistas para jugar con un amigo mediante un enlace de invitación o contra la IA.
HTML, CSS y JavaScript nativos, sin dependencias ni proceso de compilación. Compatible con iOS 12+.

- **Online por enlace**: «Invitar a un amigo» crea la partida y comparte el enlace (WhatsApp, correo…). Quien lo abre entra a jugar; los siguientes ven la partida como espectadores.
- **Contra la IA**: cuatro niveles (fácil, media, difícil, experta).
- **Varias partidas a la vez**, online y contra la IA, guardadas en el dispositivo.
- **Ajustes**: alias, apariencia clara u oscura y color del tablero.

## Reglas

Damas españolas en tablero de 8×8:

- Los peones avanzan una casilla en diagonal y solo capturan hacia delante.
- Las damas se mueven y capturan a distancia por toda la diagonal.
- Capturar es obligatorio: hay que tomar el mayor número de piezas (ley de cantidad) y, a igualdad, el mayor número de damas (ley de calidad).
- Pierde quien se queda sin piezas o sin movimientos. Son tablas tras 50 jugadas seguidas de dama sin capturas.

## Estructura

```
index.html            Página única: tablero, dos botones y las hojas de Partidas y Ajustes
css/styles.css        Estilos, temas de tablero y apariencia clara/oscura
js/
  main.js             Arranque: une tablero, partidas, IA y juego online
  engine.js           Reglas del juego (funciones puras; también las usa el Worker)
  ai.js               IA: negamax con poda alfa-beta y profundización iterativa
  board.js            Dibujo del tablero, animaciones y jugadas con toques
  ui.js               Rótulos, hojas de Partidas y Ajustes, avisos y compartir
  online.js           Cliente del Worker (WebSocket con reconexión)
  store.js            Ajustes y partidas en localStorage
  i18n.js             Textos en español e inglés
  config.js           Dirección del Worker
  boot.js             Aplica el tema guardado antes del primer pintado
worker/               Backend en Cloudflare Workers
  src/index.js        Rutas HTTP y CORS
  src/game-room.js    Durable Object (SQLite): una sala por partida
tests/                Pruebas del motor de reglas y de la IA
```

## Arquitectura

- **Frontend** en GitHub Pages: archivos estáticos servidos desde la raíz del repositorio.
- **Backend** en Cloudflare Workers (plan gratuito): cada partida es un Durable Object con almacenamiento SQLite.
  Guarda el estado, valida cada jugada con el mismo `engine.js` del navegador y la retransmite por WebSocket.
  Usa la API de hibernación, así que una partida en espera no consume tiempo de cómputo, y las partidas
  sin actividad se borran solas a los 30 días.
- No hay cuentas: cada dispositivo genera un identificador secreto que demuestra qué asiento es el suyo.

| Petición | Uso |
| --- | --- |
| `GET /games/:id/ws?player=…` | WebSocket de la partida (`create=1` la crea, `alias=…` opcional) |
| `GET /games/:id?player=…` | Estado actual de la partida |
| `DELETE /games/:id?player=…` | Abandonar la partida |

## Desarrollo

```sh
npm test                 # pruebas del motor y de la IA (Node 22+)
npm start                # sirve el frontend en http://localhost:3000

cd worker
npm install
npm run dev              # backend local en http://localhost:8787
```

En `localhost` el frontend usa automáticamente el backend local.

## Despliegue

1. **Backend**: `cd worker && npx wrangler login && npm run deploy`.
   La dirección resultante (`https://checkers-online.jalopezsuarez.workers.dev`) va en `PRODUCTION_API` de `js/config.js`.
2. **Frontend**: GitHub Pages sirve la rama `gh-pages` en <https://jalopezsuarez.github.io/checkers-online/>; publicar es subir `main` a esa rama (`git push origin main:gh-pages`).
