import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore, RoomError } from '../server/rooms.js';

const fake = async (text, lang) => `[${lang}] ${text}`;
const client = () => { const events = []; const send = (e) => events.push(e);
  return { events, send, last: (type) => events.findLast((e) => e.type === type) }; };

function pair(opts = {}) {
  const store = createRoomStore({ translate: fake, ...opts });
  const a = client(); const b = client();
  const host = store.create({ name: 'A', lang: 'en' }, a.send);
  const guest = store.requestJoin(host.code, { name: 'B', lang: 'ja' }, b.send);
  return { store, a, b, host, guest };
}

test('a guest cannot talk until the host accepts', () => {
  const { store, host, guest } = pair();
  assert.throws(() => store.message(host.code, guest.memberId, 'hi'), RoomError);
  assert.throws(() => store.decide(host.code, guest.memberId, guest.memberId, true), RoomError);
  store.closeAll();
});

test('each person reads their own language', async () => {
  const { store, a, b, host, guest } = pair();
  store.decide(host.code, host.memberId, guest.memberId, true);
  await store.message(host.code, host.memberId, 'hello');
  assert.equal(a.last('message').text, 'hello');
  assert.equal(b.last('message').text, '[ja] hello');
  assert.equal(b.last('message').original, 'hello');
  store.closeAll();
});

test('a failed translation still delivers the original', async () => {
  const { store, b, host, guest } = pair({ translate: async () => { throw new Error('down'); } });
  store.decide(host.code, host.memberId, guest.memberId, true);
  await store.message(host.code, host.memberId, 'hello');
  assert.equal(b.last('message').text, 'hello');
  assert.equal(b.last('message').failed, true);
  store.closeAll();
});

test('a quiet chat closes and cannot be reopened', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { store, a, host } = pair({ idleMs: 1000 });
  t.mock.timers.tick(1001);
  assert.equal(a.last('closed').reason, 'idle');
  assert.throws(() => store.requestJoin(host.code, {}, () => {}), RoomError);
});

test('messages sent while a phone is locked arrive on return', async () => {
  const { store, b, host, guest } = pair();
  store.decide(host.code, host.memberId, guest.memberId, true);
  const { token } = b.last('joined');
  store.disconnect(host.code, guest.memberId);
  await store.message(host.code, host.memberId, 'still there?');
  const back = client();
  store.resume(host.code, token, back.send);
  assert.equal(back.last('message').text, '[ja] still there?');
  store.closeAll();
});

test('flooding is limited', () => {
  const { store, host } = pair();
  for (let i = 0; i < 8; i++) store.message(host.code, host.memberId, 'x');
  assert.throws(() => store.message(host.code, host.memberId, 'x'), /Slow down/);
  store.closeAll();
});
