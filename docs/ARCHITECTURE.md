# Architecture

## Shape
    phone browser <-- WebSocket --> Node server --> Anthropic API (translation)

One server process. Rooms are held in memory, with no database.

## Files
| File | Purpose |
|---|---|
| `server/index.js` | Serves the page and QR image, handles WebSocket connections |
| `server/rooms.js` | Chat rules: create, join, approve, send, leave, expire |
| `server/translate.js` | Language list and the translation call |
| `public/index.html` | The screens: start, waiting, chat |
| `public/app.js` | Browser logic |
| `public/style.css` | Appearance, including dark mode |
| `test/app.test.js` | Automated tests (`npm test`) |

## Message flow
1. A browser sends `message`.
2. The server checks membership, length and rate.
3. It translates once for each other language in the room.
4. Each member receives the text in their language.

Messages in a room are processed one at a time, so everyone sees the same order.
