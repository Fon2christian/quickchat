// In-memory only. Nothing is written to disk, and a room is gone once it closes.
import { randomBytes, randomUUID } from 'node:crypto';
import { LANGUAGES } from './translate.js';

export const LIMITS = {
  members: 8,
  pending: 5,
  rooms: 1000,
  textLength: 500,
  nameLength: 24,
  burst: 8,
  burstMs: 10_000,
  backlog: 50,
};

export class RoomError extends Error {}

export function createRoomStore({ translate = null, idleMs = 10 * 60_000, graceMs = 90_000 } = {}) {
  const rooms = new Map();

  const cleanName = (n) => String(n ?? '').trim().slice(0, LIMITS.nameLength) || 'Guest';
  const cleanLang = (l) => (Object.hasOwn(LANGUAGES, l) ? l : 'en');

  function newMember(name, lang, send) {
    return { id: randomUUID(), token: randomUUID(), name: cleanName(name), lang: cleanLang(lang),
      send, backlog: [], graceTimer: null, sent: [] };
  }

  // Deliver now, or hold briefly while a phone is locked or switching networks.
  function deliver(member, event) {
    if (member.send) member.send(event);
    else if (member.backlog.push(event) > LIMITS.backlog) member.backlog.shift();
  }

  const broadcast = (room, event) => room.members.forEach((m) => deliver(m, event));

  function roster(room) {
    broadcast(room, {
      type: 'roster',
      members: [...room.members.values()].map((m) => ({
        id: m.id, name: m.name, lang: m.lang, host: m.id === room.hostId, online: Boolean(m.send),
      })),
    });
  }

  function touch(room) {
    clearTimeout(room.idleTimer);
    room.idleTimer = setTimeout(() => close(room, 'idle'), idleMs);
  }

  function close(room, reason) {
    if (!rooms.delete(room.code)) return;
    clearTimeout(room.idleTimer);
    for (const m of [...room.members.values(), ...room.pending.values()]) {
      clearTimeout(m.graceTimer);
      m.send?.({ type: 'closed', reason });
      m.backlog = [];
    }
    room.members.clear();
    room.pending.clear();
  }

  function get(code) {
    const room = rooms.get(code);
    if (!room) throw new RoomError('This chat has ended or does not exist.');
    return room;
  }

  function welcome(room, member) {
    member.send?.({ type: 'joined', code: room.code, you: member.id, token: member.token,
      host: member.id === room.hostId, translating: Boolean(translate), idleMs });
  }

  function remove(room, id) {
    if (room.pending.delete(id)) {
      deliver(room.members.get(room.hostId), { type: 'request-cancelled', id });
      return;
    }
    const member = room.members.get(id);
    if (!member) return;
    clearTimeout(member.graceTimer);
    room.members.delete(id);
    // The host approves newcomers, so the chat ends with them.
    if (id === room.hostId) close(room, 'host-left');
    else roster(room);
  }

  return {
    size: () => rooms.size,

    create({ name, lang }, send) {
      if (rooms.size >= LIMITS.rooms) throw new RoomError('The server is busy. Try again soon.');
      const code = randomBytes(9).toString('base64url');
      const host = newMember(name, lang, send);
      const room = { code, hostId: host.id, members: new Map([[host.id, host]]),
        pending: new Map(), idleTimer: null, queue: Promise.resolve() };
      rooms.set(code, room);
      touch(room);
      welcome(room, host);
      roster(room);
      return { code, memberId: host.id };
    },

    requestJoin(code, { name, lang }, send) {
      const room = get(code);
      if (room.pending.size >= LIMITS.pending) throw new RoomError('Too many people are waiting.');
      if (room.members.size >= LIMITS.members) throw new RoomError('This chat is full.');
      const guest = newMember(name, lang, send);
      room.pending.set(guest.id, guest);
      send({ type: 'waiting', token: guest.token });
      deliver(room.members.get(room.hostId), { type: 'request', id: guest.id, name: guest.name });
      return { code, memberId: guest.id };
    },

    decide(code, hostId, guestId, accept) {
      const room = get(code);
      if (hostId !== room.hostId) throw new RoomError('Only the host can do that.');
      const guest = room.pending.get(guestId);
      if (!guest) return;
      room.pending.delete(guestId);
      if (!accept || room.members.size >= LIMITS.members) {
        clearTimeout(guest.graceTimer);
        guest.send?.({ type: 'closed', reason: 'declined' });
        return;
      }
      room.members.set(guest.id, guest);
      touch(room);
      welcome(room, guest);
      roster(room);
    },

    /** Messages are processed one at a time per room so everyone sees the same order. */
    message(code, senderId, text) {
      const room = get(code);
      const sender = room.members.get(senderId);
      if (!sender) throw new RoomError('You are not in this chat yet.');
      const body = String(text ?? '').trim();
      if (!body) return Promise.resolve();
      if (body.length > LIMITS.textLength) throw new RoomError('That message is too long.');
      const now = Date.now();
      sender.sent = sender.sent.filter((t) => now - t < LIMITS.burstMs);
      if (sender.sent.length >= LIMITS.burst) throw new RoomError('Slow down a little.');
      sender.sent.push(now);
      touch(room);

      room.queue = room.queue.then(async () => {
        const recipients = [...room.members.values()];
        const langs = new Set(recipients.map((m) => m.lang).filter((l) => l !== sender.lang));
        const results = new Map();
        if (translate) {
          await Promise.all([...langs].map(async (lang) => {
            try { results.set(lang, await translate(body, lang)); }
            catch (err) { console.error(err.message); results.set(lang, null); }
          }));
        }
        for (const m of recipients) {
          if (!room.members.has(m.id)) continue;
          const translated = results.get(m.lang);
          deliver(m, { type: 'message', from: sender.id, name: sender.name,
            text: translated || body,
            original: translated && translated !== body ? body : null,
            failed: translated === null });
        }
      }).catch((err) => console.error(err));
      return room.queue;
    },

    leave(code, id) {
      const room = rooms.get(code);
      if (room) remove(room, id);
    },

    disconnect(code, id) {
      const room = rooms.get(code);
      const member = room?.members.get(id) ?? room?.pending.get(id);
      if (!member) return;
      member.send = null;
      clearTimeout(member.graceTimer);
      member.graceTimer = setTimeout(() => remove(room, id), graceMs);
      if (room.members.has(id)) roster(room);
    },

    resume(code, token, send) {
      const room = get(code);
      const member = [...room.members.values(), ...room.pending.values()].find((m) => m.token === token);
      if (!member) throw new RoomError('Your place in this chat has expired.');
      clearTimeout(member.graceTimer);
      member.send = send;
      if (room.pending.has(member.id)) {
        send({ type: 'waiting', token });
      } else {
        welcome(room, member);
        roster(room);
        member.backlog.splice(0).forEach(send);
        if (member.id === room.hostId) {
          for (const p of room.pending.values()) send({ type: 'request', id: p.id, name: p.name });
        }
      }
      return { code, memberId: member.id };
    },

    closeAll() { [...rooms.values()].forEach((r) => close(r, 'idle')); },
  };
}
