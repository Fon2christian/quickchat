# QuickChat

Instant, temporary, translated chat. No accounts, no contacts, no history.

## Run
    npm install
    cp .env.example .env    # add ANTHROPIC_API_KEY to turn translation on
    npm run dev
    npm test

To try it with two phones, open the "Phones on the same Wi-Fi" address printed
at startup (not localhost, or the QR code will not work on the other phone).

## How it behaves
- The host starts a chat and shows a QR code; each guest must be accepted.
- Up to 8 people. The chat ends when the host leaves or after 10 quiet minutes.
- Nothing is written to disk. Messages for a briefly disconnected phone are held
  in memory for up to 90 seconds.
- With translation on, message text is sent to the Anthropic API.

## Before going public
- Serve over HTTPS.
- Run a single server instance (rooms live in memory).
- Add per-IP limits on chat creation and a spending cap on the API key.
- Write a privacy notice covering translation.

## Next
Tap or bump to connect.

## Documentation
- [Overview](docs/OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Protocol](docs/PROTOCOL.md)
- [Configuration](docs/CONFIGURATION.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Security](SECURITY.md)
- [Privacy](PRIVACY.md)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
