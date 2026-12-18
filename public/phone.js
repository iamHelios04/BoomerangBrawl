const state = document.querySelector('#bridge-state');
const buttons = [...document.querySelectorAll('button')];
let aimHeld = false;

function bridgeReady() {
  const ready = typeof window.sendEvent === 'function';
  state.textContent = ready ? 'CoMote controls ready' : 'Open this page from CoMote’s WebView.';
  for (const button of buttons) button.disabled = !ready;
}

function send(action, value) {
  if (typeof window.sendEvent === 'function') window.sendEvent(action, String(value));
}

const pulses = new Map();
for (const button of document.querySelectorAll('[data-action]')) {
  button.addEventListener('click', () => {
    const { action } = button.dataset;
    clearTimeout(pulses.get(action));
    send(action, 1);
    pulses.set(action, setTimeout(() => { send(action, 0); pulses.delete(action); }, 100));
  });
}

const aim = document.querySelector('[data-hold]');
function releaseAim() {
  if (!aimHeld) return;
  aimHeld = false;
  send('aim', 0);
  aim.classList.remove('held');
}
aim.addEventListener('pointerdown', event => {
  aim.setPointerCapture(event.pointerId);
  aimHeld = true;
  send('aim', 1);
  aim.classList.add('held');
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) aim.addEventListener(type, releaseAim);
window.addEventListener('blur', releaseAim);
window.addEventListener('comote', bridgeReady, { once: true });
bridgeReady();
setTimeout(bridgeReady, 800);
