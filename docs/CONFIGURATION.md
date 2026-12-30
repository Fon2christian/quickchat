# Configuration

## Settings (`.env`)
| Name | Default | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | empty | Turns translation on |
| `TRANSLATE_MODEL` | `claude-haiku-5-5` | Model used to translate |
| `PORT` | `3000` | Server port |
| `IDLE_MINUTES` | `10` | Quiet time before a chat closes |

Copy `.env.example` to `.env`, then restart the server after any change. Never commit `.env`.
