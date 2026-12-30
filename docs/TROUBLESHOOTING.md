# Troubleshooting

## Phone says it cannot connect
The QR code probably contains `localhost`. Open the "Phones on the same Wi-Fi" address on the computer, start a new chat and scan again.

## Still cannot connect
- Put both devices on the same network
- Allow `node` through the computer's firewall
- Avoid guest or public Wi-Fi, which may block device-to-device traffic

## Messages are not translated
- Check `ANTHROPIC_API_KEY` in `.env` and restart
- Look for `translation failed` in the terminal

## Port already in use
Set a different `PORT` in `.env`.
