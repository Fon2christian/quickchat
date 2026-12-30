const $ = (id) => document.getElementById(id);
const code = () => location.hash.slice(1);
let ws = null;
let me = null;

// sessionStorage lets a reload rejoin; it is cleared when the tab closes.
const saved = {
  get() { try { return JSON.parse(sessionStorage.getItem('qc')); } catch { return null; } },
  set(v) { try { v ? sessionStorage.setItem('qc', JSON.stringify(v)) : sessionStorage.removeItem('qc'); } catch {} },
};

function show(view) {
  for (const id of ['start', 'waiting', 'chat']) $(id).hidden = id !== view;
}

function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}

function send(msg) {
  if (ws?.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(msg));
  return true;
}

function connect(first) {
  ws?.close();
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = socket;
  socket.onopen = () => socket.send(JSON.stringify(first));
  socket.onmessage = (e) => { if (ws === socket) handle(JSON.parse(e.data)); };
  socket.onclose = () => {
    if (ws !== socket) return;
    const s = saved.get();
    if (!s) return reset('Could not reach the server.');
    notice('Reconnecting…');
    setTimeout(() => { if (ws === socket) connect({ type: 'resume', ...s }); }, 2000);
  };
}

function reset(message) {
  const old = ws;
  ws = null;
  old?.close();
  saved.set(null);
  me = null;
  $('messages').replaceChildren();
  $('requests').replaceChildren();
  $('text').value = '';
  history.replaceState(null, '', location.pathname);
  $('start-btn').textContent = 'Start a chat';
  show('start');
  notice(message);
}

const REASONS = {
  idle: 'The chat closed after a quiet spell. Messages are gone.',
  'host-left': 'The host left, so the chat ended.',
  declined: 'Your request was not accepted.',
  left: 'You left the chat.',
};

const handlers = {
  waiting({ token }) {
    saved.set({ code: code(), token });
    notice('');
    show('waiting');
  },
  joined(m) {
    me = m.you;
    saved.set({ code: m.code, token: m.token });
    history.replaceState(null, '', `#${m.code}`);
    notice('');
    show('chat');
    const link = `${location.origin}/#${m.code}`;
    $('link').value = link;
    $('qr').src = `/qr?text=${encodeURIComponent(link)}`;
    $('invite-btn').hidden = !m.host;
    $('invite').hidden = !m.host || $('messages').childElementCount > 0;
    $('hint').textContent =
      `${m.translating ? 'Messages are translated by an AI service.' : 'Translation is off.'} ` +
      `Closes after ${Math.round(m.idleMs / 60000)} quiet minutes.`;
  },
  roster({ members }) {
    $('people').textContent = members
      .map((p) => `${p.id === me ? 'You' : p.name} (${p.lang})${p.online ? '' : ' · away'}`)
      .join(', ');
    if (members.length > 1) $('invite').hidden = true;
  },
  request({ id, name }) {
    document.getElementById(`req-${id}`)?.remove();
    const row = document.createElement('div');
    row.className = 'request';
    row.id = `req-${id}`;
    const label = document.createElement('span');
    label.textContent = `${name} wants to join`;
    row.append(label);
    for (const [text, accept] of [['Accept', true], ['Decline', false]]) {
      const b = document.createElement('button');
      b.textContent = text;
      if (!accept) b.className = 'quiet';
      b.onclick = () => { if (send({ type: 'decide', id, accept })) row.remove(); };
      row.append(b);
    }
    $('requests').append(row);
  },
  'request-cancelled'({ id }) { document.getElementById(`req-${id}`)?.remove(); },
  message(m) {
    const li = document.createElement('li');
    li.dir = 'auto';
    if (m.from === me) li.className = 'mine';
    else {
      const who = document.createElement('small');
      who.textContent = m.name;
      li.append(who);
    }
    const body = document.createElement('span');
    body.textContent = m.text;
    li.append(body);
    if (m.original) {
      const toggle = document.createElement('button');
      toggle.textContent = 'Show original';
      toggle.onclick = () => {
        const showing = body.textContent === m.original;
        body.textContent = showing ? m.text : m.original;
        toggle.textContent = showing ? 'Show original' : 'Show translation';
      };
      li.append(document.createElement('br'), toggle);
    }
    if (m.failed) {
      const warn = document.createElement('small');
      warn.textContent = 'Not translated';
      li.append(warn);
    }
    $('messages').append(li);
    li.scrollIntoView({ block: 'end' });
  },
  closed({ reason }) { reset(REASONS[reason] ?? 'The chat ended.'); },
  error({ message, fatal }) { fatal ? reset(message) : notice(message); },
};

function handle(msg) { handlers[msg.type]?.(msg); }

$('start-form').onsubmit = (e) => {
  e.preventDefault();
  const profile = { name: $('name').value, lang: $('lang').value };
  notice('');
  connect(code() ? { type: 'join', code: code(), ...profile } : { type: 'create', ...profile });
};

$('send-form').onsubmit = (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (text && send({ type: 'message', text })) { $('text').value = ''; notice(''); }
};

for (const b of document.querySelectorAll('.leave')) {
  b.onclick = () => { if (!send({ type: 'leave' })) reset(REASONS.left); };
}
$('invite-btn').onclick = () => { $('invite').hidden = !$('invite').hidden; };

window.addEventListener('hashchange', () => location.reload());

const languages = await (await fetch('/languages')).json();
for (const [value, label] of Object.entries(languages)) $('lang').add(new Option(label, value));
const preferred = navigator.language.slice(0, 2);
$('lang').value = preferred in languages ? preferred : 'en';

const session = saved.get();
if (session && session.code === code()) connect({ type: 'resume', ...session });
else {
  saved.set(null);
  if (code()) $('start-btn').textContent = 'Join chat';
  show('start');
}
