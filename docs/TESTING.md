# Testing

## Automated
    npm test

Covers host approval, per-language delivery, failed translation, idle expiry, reconnecting and flood limits. Translation is faked, so no API key is needed.

## Manual checklist on two phones
- [ ] Scan the QR code and join
- [ ] Accept, then decline a second guest
- [ ] Chat in two languages
- [ ] Lock one phone for under 90 seconds, then return
- [ ] Host leaves and the guest is told
- [ ] Leave the chat quiet until it closes
