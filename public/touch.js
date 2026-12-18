const params = new URLSearchParams(location.search);
const key = params.get('key');
const side = params.get('player') === '2' ? 'Orange' : 'Blue';
const status = document.querySelector('#touch-status');
const retry = document.querySelector('#touch-retry');
const controls = document.querySelector('.touch-actions');
const stick = document.querySelector('#thumbstick');
const thumb = document.querySelector('#thumb');
const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
let socket;
let ready = false;
let reconnect;
let pointer = null;
let center;
let x = 0;
let z = 0;

document.querySelector('#touch-side').textContent = side;
document.body.classList.add(side === 'Blue' ? 'player-blue' : 'player-orange');

function send(action) {
  if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 4096) {
    socket.send(JSON.stringify({ x, z, action }));
  }
}

function resetStick() {
  pointer = null;
  x = z = 0;
  thumb.style.transform = '';
  stick.classList.remove('held');
  if (ready) send();
}

function connect() {
  if (!/^[a-f0-9]{18}$/.test(key ?? '')) {
    status.textContent = 'Scan the touch controller QR code on the Mac.';
    return;
  }
  if (socket && socket.readyState <= WebSocket.OPEN) return;
  clearTimeout(reconnect);
  retry.hidden = true;
  status.textContent = 'Connecting…';
  socket = new WebSocket(protocol + '//' + location.host + '/touch/' + key);
  socket.addEventListener('open', () => send());
  socket.addEventListener('message', event => {
    if (JSON.parse(event.data).type !== 'ready') return;
    ready = true;
    controls.disabled = false;
    status.textContent = 'Connected';
    status.classList.add('connected');
  });
  socket.addEventListener('close', event => {
    ready = false;
    controls.disabled = true;
    status.classList.remove('connected');
    resetStick();
    if (event.code === 1008) {
      status.textContent = 'This player already has a controller. Close its other tab or scan the other color.';
      retry.hidden = false;
    } else {
      status.textContent = 'Connection lost. Make sure both devices are on the same Wi-Fi.';
      retry.hidden = false;
      if (!document.hidden) reconnect = setTimeout(connect, 1300);
    }
  });
}

function moveStick(event) {
  if (event.pointerId !== pointer) return;
  const rawX = (event.clientX - center.x) / center.radius;
  const rawZ = (event.clientY - center.y) / center.radius;
  const length = Math.hypot(rawX, rawZ);
  const amount = Math.max(0, Math.min(1, (length - 0.11) / 0.89));
  x = length ? rawX * amount / length : 0;
  z = length ? rawZ * amount / length : 0;
  thumb.style.transform = 'translate(' + (x * center.radius) + 'px,' + (z * center.radius) + 'px)';
}

stick.addEventListener('pointerdown', event => {
  if (!ready || pointer !== null || event.button !== 0) return;
  const bounds = stick.getBoundingClientRect();
  center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, radius: bounds.width * 0.31 };
  pointer = event.pointerId;
  stick.setPointerCapture(pointer);
  stick.classList.add('held');
  moveStick(event);
});
stick.addEventListener('pointermove', moveStick);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stick.addEventListener(type, event => { if (event.pointerId === pointer) resetStick(); });
}

for (const button of controls.querySelectorAll('button')) {
  button.addEventListener('pointerdown', event => {
    if (ready && event.button === 0) send(button.dataset.action);
  });
  button.addEventListener('click', event => {
    if (ready && event.detail === 0) send(button.dataset.action);
  });
}

retry.addEventListener('click', connect);
window.addEventListener('blur', resetStick);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetStick();
  else connect();
});
setInterval(() => {
  if (ready && !document.hidden) send();
}, 35);
connect();
