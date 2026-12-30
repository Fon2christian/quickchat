# Deployment

## Requirements
- Node 22 or newer
- A host that supports long-running processes and WebSockets
- HTTPS
- Exactly one instance

## Run
    npm ci
    npm start

Set the values in `docs/CONFIGURATION.md` as environment variables.

## Before opening to the public
- [ ] Per-IP limit on creating chats
- [ ] Spending cap on the API key
- [ ] Privacy notice published
- [ ] Tested on real phones

Restarting or redeploying ends all open chats.
