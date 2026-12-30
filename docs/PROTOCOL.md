# Protocol

## HTTP routes
- `GET /`, `/app.js`, `/style.css`: the web app
- `GET /languages`: supported languages
- `GET /qr?text=...`: QR code image (up to 300 characters)

## WebSocket messages (`/ws`, JSON)
Browser to server:

| `type` | Fields | When |
|---|---|---|
| `create` | `name`, `lang` | Start a chat |
| `join` | `code`, `name`, `lang` | Ask to join |
| `resume` | `code`, `token` | Reconnect after a drop or reload |
| `decide` | `id`, `accept` | Host answers a request |
| `message` | `text` | Send a message |
| `leave` | | Leave the chat |

Server to browser:

| `type` | Meaning |
|---|---|
| `waiting` | Request sent, awaiting the host |
| `joined` | You are in |
| `roster` | Who is in the chat and who is away |
| `request` / `request-cancelled` | Someone wants to join, or gave up (host only) |
| `message` | A chat message in your language |
| `closed` | Chat over: `idle`, `host-left`, `declined` or `left` |
| `error` | Something was refused |

## Limits
- 8 members and 5 waiting requests per chat
- 1,000 chats per server
- 500 characters per message, 24 per nickname
- 8 messages per 10 seconds per person
- A disconnected person keeps their place for 90 seconds, with up to 50 held messages
