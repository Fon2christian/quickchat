import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { createRoomStore, RoomError } from './rooms.js';
import { createTranslator, LANGUAGES } from './translate.js';

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

const HEADERS = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
};

export function createApp({ translate = null, idleMs, graceMs } = {}) {
  const store = createRoomStore({ translate, idleMs, graceMs });

  const server = createServer(async (req, res) => {
    const reply = (status, type, body) => {
      res.writeHead(status, { ...HEADERS, 'content-type': type });
      res.end(body);
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/languages') return reply(200, 'application/json', JSON.stringify(LANGUAGES));
      if (url.pathname === '/qr') {
        const text = url.searchParams.get('text') ?? '';
        if (!text || text.length > 300) return reply(400, 'text/plain', 'Bad request');
        return reply(200, 'image/svg+xml', await QRCode.toString(text, { type: 'svg', margin: 2 }));
      }
      const file = FILES[url.pathname];
      if (!file) return reply(404, 'text/plain', 'Not found');
      reply(200, file[1], await readFile(new URL(`../public/${file[0]}`, import.meta.url)));
    } catch (err) {
      console.error(err);
      reply(500, 'text/plain', 'Server error');
    }
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  wss.on('connection', (ws) => {
    let session = null; // { code, memberId }
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', (err) => console.error(err.message));

    const send = (event) => {
      if (ws.readyState !== ws.OPEN) return;
      ws.send(JSON.stringify(event));
      if (event.type === 'closed') session = null;
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (!session) {
          if (msg.type === 'create') session = store.create(msg, send);
          else if (msg.type === 'join') session = store.requestJoin(String(msg.code), msg, send);
          else if (msg.type === 'resume') session = store.resume(String(msg.code), String(msg.token), send);
          return;
        }
        const { code, memberId } = session;
        if (msg.type === 'decide') store.decide(code, memberId, String(msg.id), msg.accept === true);
        else if (msg.type === 'message') store.message(code, memberId, msg.text);
        else if (msg.type === 'leave') {
          session = null;
          store.leave(code, memberId);
          send({ type: 'closed', reason: 'left' });
        }
      } catch (err) {
        if (!(err instanceof RoomError)) console.error(err.message);
        send({ type: 'error', message: err instanceof RoomError ? err.message : 'Something went wrong.',
          fatal: !session });
      }
    });

    ws.on('close', () => { if (session) store.disconnect(session.code, session.memberId); });
  });

  // Drop connections that silently died (dead battery, lost signal).
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30_000);
  wss.on('close', () => clearInterval(heartbeat));

  return {
    server,
    close() {
      store.closeAll();
      wss.clients.forEach((c) => c.terminate());
      wss.close();
      server.close();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const translate = createTranslator({
    apiKey: process.env.ANTHROPIC_API_KEY,
    model: process.env.TRANSLATE_MODEL || undefined,
  });
  const port = Number(process.env.PORT) || 3000;
  const idleMs = (Number(process.env.IDLE_MINUTES) || 10) * 60_000;
  createApp({ translate, idleMs }).server.listen(port, () => {
    console.log(`Open on this computer: http://localhost:${port}`);
    for (const net of Object.values(networkInterfaces()).flat()) {
      if (net?.family === 'IPv4' && !net.internal) console.log(`Phones on the same Wi-Fi: http://${net.address}:${port}`);
    }
    if (!translate) console.log('No ANTHROPIC_API_KEY set: translation is off.');
  });
}
