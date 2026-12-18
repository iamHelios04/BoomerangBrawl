import { aimPath, createMatch, stepMatch, STEP, TARGET } from './game.js';
import { KEYMAP, keyboardInput } from './input.js';
import { Motion } from './motion.js';
import { ArenaView } from './render.js';
import { Sound } from './sound.js';

const $ = selector => document.querySelector(selector);
const byId = id => document.getElementById(id);
const teams = ['Blue', 'Orange'];
const teamClass = ['player-blue', 'player-orange'];
const keyboardLabel = ['WASD · F / G / H', 'ARROWS · J / K / L'];
const defaults = [
  { kind: 'Panda', name: 'Bamboo', body: '#ddd8f5', disc: '#64dcff', costume: 'Varsity', accessory: 'Visor' },
  { kind: 'Dinosaur', name: 'Chomp', body: '#63d1a3', disc: '#ff9b62', costume: 'Scarf', accessory: 'None' },
];
const speciesColors = { Panda: '#ddd8f5', Dinosaur: '#63d1a3', Robot: '#91b5fd' };
const configs = defaults.map(value => ({ ...value }));
const motion = [new Motion(0), new Motion(Math.PI)];
const touch = [null, null];
const usedPhone = [false, false];
const sound = new Sound();
const canvas = $('#world');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
let view;
let graphicsFallback = false;
let screen = 'menu';
let match = createMatch();
let paused = false;
let fxUntil = 0;
let slowShot = false;
let visualTime = 0;
let announcementUntil = 0;
let readyUntil = 0;
let lastFrame = performance.now();
let lastPaint = 0;
let lastStatus = 0;
let accumulated = 0;
let renderBudget = 0;
let renderFrames = 0;
let sampledAt = performance.now();
let fps = 0;
let choice = 'auto';
let low = false;
let resolutionSaver = false;
let weakSamples = 0;
let pairingRequest = 0;
let hasPairing = false;
let pairType = 'touch';
let linkTimer;
let socketError = ['', ''];

const down = new Set();
const pressed = new Set();
const gameCodes = new Set(KEYMAP.flatMap(map => Object.values(map)));
const screens = ['menu', 'lobby', 'fighters', 'arena', 'results'];
const nodes = Object.fromEntries(screens.map(id => [id, byId(id)]));
const cards = [];
const fighterCards = [];
const diagnostics = [];
const hud = [0, 1].map(index => ({
  name: byId('name-' + index), score: byId('score-' + index), pips: byId('pips-' + index),
  ready: byId('ready-' + index), input: byId('input-' + index),
  direction: byId('direction-' + index),
}));

function useFallback(message) {
  graphicsFallback = true;
  setText($('#graphics-error'), message + ' Match play continues in 2D.');
  $('#graphics-error').hidden = false;
  canvas.hidden = true;
}
try {
  view = new ArenaView(canvas, configs);
} catch {
  useFallback('WebGL 2 is unavailable.');
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  useFallback('The 3D graphics context was lost.');
});
canvas.addEventListener('webglcontextrestored', () => {
  canvas.hidden = false;
  graphicsFallback = false;
  $('#graphics-error').hidden = true;
});

// The backup canvas is only used when WebGL cannot start or its context is lost.
const backup = document.createElement('canvas');
backup.id = 'backup-world';
backup.hidden = true;
backup.setAttribute('aria-hidden', 'true');
$('#stage').prepend(backup);
const backupContext = backup.getContext('2d');

function paintFallback(now) {
  if (!backupContext || !['arena', 'results'].includes(screen)) return;
  const w = Math.min(backup.clientWidth, 960);
  const h = Math.min(backup.clientHeight, 540);
  if (w < 1 || h < 1) return;
  if (backup.width !== w || backup.height !== h) { backup.width = w; backup.height = h; }
  const ctx = backupContext;
  const scale = Math.min(w / 20, h / 12);
  const unit = (x, z) => [w / 2 + x * scale, h / 2 + z * scale];
  ctx.clearRect(0, 0, w, h);
  const [x, y] = unit(-9, -5.3);
  ctx.fillStyle = '#243e5e';
  ctx.fillRect(x, y, 9 * scale, 10.6 * scale);
  ctx.fillStyle = '#4e3e4a';
  ctx.fillRect(w / 2, y, 9 * scale, 10.6 * scale);
  ctx.strokeStyle = '#a4badd';
  ctx.strokeRect(x, y, 18 * scale, 10.6 * scale);
  for (const player of match.players) {
    const [px, py] = unit(player.x, player.z);
    if (!player.disc && !player.cooldown) {
      ctx.beginPath();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = player.id ? '#ff9b62' : '#64dcff';
      ctx.lineWidth = 2;
      aimPath(player, player.aiming ? undefined : 3.5).forEach((point, index) => {
        if (index === 0) ctx.moveTo(...unit(point.x, point.z));
        else ctx.lineTo(...unit(point.x, point.z));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = configs[player.id].body;
    ctx.strokeStyle = player.id ? '#ff9b62' : '#64dcff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, scale * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(player.angle) * scale, py + Math.sin(player.angle) * scale);
    ctx.stroke();
    if (!player.disc) continue;
    ctx.save();
    ctx.translate(...unit(player.disc.x, player.disc.z));
    ctx.rotate(now / 28);
    ctx.strokeStyle = configs[player.id].disc;
    ctx.beginPath();
    ctx.moveTo(-0.5 * scale, -0.22 * scale);
    ctx.lineTo(0, 0.16 * scale);
    ctx.lineTo(0.5 * scale, -0.22 * scale);
    ctx.stroke();
    ctx.restore();
  }
}

function setText(node, text) {
  text = String(text);
  if (node.textContent !== text) node.textContent = text;
}

for (let i = 0; i < 2; i++) {
  const card = $('#controller-template').content.firstElementChild.cloneNode(true);
  card.classList.add(teamClass[i]);
  card.querySelector('h2').textContent = teams[i] + ' · Player ' + (i + 1);
  const qrImage = card.querySelector('img');
  qrImage.alt = 'Pair ' + teams[i] + ' CoMote controller';
  const calibration = card.querySelector('.recalibrate');
  calibration.addEventListener('click', () => motion[i].beginCalibration());
  card.querySelector('input[type="range"]').addEventListener('input', event => { motion[i].sensitivity = Number(event.target.value); });
  for (const name of ['reverseX', 'reverseZ', 'buttonAThrows']) {
    card.querySelector('[name="' + name + '"]').addEventListener('change', event => { motion[i][name] = event.target.checked; });
  }
  $('#controller-cards').append(card);
  cards.push({ qrImage, calibration, badge: card.querySelector('.status-tag'), endpoint: card.querySelector('.endpoint'),
    link: card.querySelector('.pair-link'), direction: card.querySelector('.tilt-direction'), dot: card.querySelector('.tilt-dot'),
    instruction: card.querySelector('.pair-instruction'), settings: card.querySelector('.controller-buttons'), preview: card.querySelector('.tilt-preview') });

  const reading = document.createElement('article');
  reading.className = 'card ' + teamClass[i];
  const label = document.createElement('h2');
  label.textContent = teams[i] + ' sensors';
  label.className = 'status-tag';
  const pre = document.createElement('pre');
  reading.append(label, pre);
  $('#diagnostics').append(reading);
  diagnostics.push(pre);

  const fighter = $('#fighter-template').content.firstElementChild.cloneNode(true);
  fighter.classList.add(teamClass[i]);
  fighter.querySelector('h2').textContent = teams[i] + ' fighter';
  for (const button of fighter.querySelectorAll('[data-kind]')) {
    button.addEventListener('click', () => {
      if (configs[i].kind === button.dataset.kind) return;
      configs[i].kind = button.dataset.kind;
      configs[i].body = speciesColors[configs[i].kind];
      syncFighter(i);
      view?.character(i, configs[i]);
    });
  }
  for (const control of fighter.querySelectorAll('input, select')) {
    control.addEventListener('input', () => {
      configs[i][control.name] = control.value;
      if (control.name !== 'name') view?.character(i, configs[i]);
    });
  }
  $('#fighter-cards').append(fighter);
  fighterCards.push(fighter);
  syncFighter(i);

  for (let point = 0; point < TARGET; point++) hud[i].pips.append(document.createElement('i'));
}

function syncFighter(index) {
  const config = configs[index];
  const fighter = fighterCards[index];
  for (const button of fighter.querySelectorAll('[data-kind]')) button.setAttribute('aria-pressed', String(button.dataset.kind === config.kind));
  for (const control of fighter.querySelectorAll('input, select')) control.value = config[control.name];
}

async function loadPairing(host = '') {
  const number = ++pairingRequest;
  const status = $('#pair-status');
  const pauseStatus = $('#pause-pair-status');
  status.hidden = pauseStatus.hidden = true;
  try {
    const response = await fetch('/api/pair?host=' + encodeURIComponent(host));
    if (!response.ok) throw new Error('Pairing unavailable');
    const data = await response.json();
    if (number !== pairingRequest) return;
    hasPairing = true;
    $('#network').replaceChildren(...data.hosts.map(value => new Option(value, value)));
    $('#network').value = data.host;
    $('#network-picker').hidden = data.hosts.length < 2;
    if (!data.hosts.length) {
      status.textContent = 'No LAN address found. Join Wi-Fi or a hotspot, then refresh the QR codes.';
      status.hidden = false;
      pauseStatus.textContent = status.textContent;
      pauseStatus.hidden = false;
    }
    data.players.forEach((player, index) => {
      const card = cards[index];
      const pairing = pairType === 'touch' ? player.touch : player;
      const pauseImage = document.querySelectorAll('#pause-pairing img')[index];
      for (const image of [card.qrImage, pauseImage]) {
        image.hidden = !data.hosts.length;
        if (data.hosts.length) image.src = pairing.image;
      }
      card.link.href = pairing.link;
      card.link.hidden = !data.hosts.length;
      card.endpoint.textContent = data.hosts.length ? pairType === 'touch' ? 'Thumbstick + auto-aim' : 'Device ID ' + (index + 1) + ' · ' + data.host : '';
      card.endpoint.title = data.hosts.length ? pairing.endpoint ?? pairing.link : '';
    });
  } catch {
    if (number !== pairingRequest) return;
    status.textContent = 'Pairing server unavailable. Refresh the QR codes to retry.';
    status.hidden = false;
    pauseStatus.textContent = 'Pairing server unavailable. Toggle Reconnect phones to retry.';
    pauseStatus.hidden = false;
  }
}

function setControllerKind(index, kind) {
  motion[index].disconnect();
  motion[index].connected = kind === 'motion';
  touch[index] = kind === 'touch' ? { x: 0, z: 0, at: -Infinity, actions: {} } : null;
  if (kind) socketError[index] = '';
}

function connectLive() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(protocol + '//' + location.host + '/live');
  socket.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (msg.type === 'state') {
      msg.connected.forEach((connected, i) => setControllerKind(i, connected ? msg.kinds?.[i] ?? 'motion' : null));
      return;
    }
    const controller = motion[msg.index];
    if (!controller) return;
    if (msg.type === 'status') {
      setControllerKind(msg.index, msg.connected ? msg.kind : null);
    } else if (msg.type === 'sensor-error') {
      if (!controller.connected && !touch[msg.index]) socketError[msg.index] = msg.message;
    } else if (msg.type === 'frame') {
      controller.ingest(msg.frame, performance.now());
    } else if (msg.type === 'touch-frame') {
      const state = touch[msg.index];
      if (!state) return;
      state.at = performance.now();
      state.x = msg.frame.x;
      state.z = msg.frame.z;
      if (msg.frame.action) state.actions[msg.frame.action] = state.at;
    }
  });
  socket.addEventListener('close', () => {
    for (const [i] of motion.entries()) setControllerKind(i, null);
    socketError = ['Reconnecting…', 'Reconnecting…'];
    hasPairing = false;
    clearTimeout(linkTimer);
    linkTimer = setTimeout(connectLive, 1000);
  });
  socket.addEventListener('open', () => {
    socketError = ['', ''];
    if (screen === 'lobby' && !hasPairing) loadPairing();
  });
}

function formatVector(vector) {
  return vector ? [vector.x, vector.y, vector.z].map(value => value.toFixed(2)).join('  ') : '—';
}

function directionName(x, z) {
  if (Math.hypot(x, z) < 0.07) return 'Centered · stopped';
  const names = ['Right', 'Down-right', 'Down', 'Down-left', 'Left', 'Up-left', 'Up', 'Up-right'];
  return names[(Math.round(Math.atan2(z, x) * 4 / Math.PI) + 8) % 8];
}

function refreshSensors(now) {
  for (const [i, controller] of motion.entries()) {
    const touchReady = touch[i] && now - touch[i].at < 380;
    const status = touch[i] ? touchReady ? 'Touch connected' : 'Waiting for touch controller' : socketError[i] || controller.status(now);
    const normalized = controller.input(now, false);
    const motionReady = !normalized.inactive;
    const ready = !!touchReady || motionReady;
    if (screen === 'lobby') {
      setText(cards[i].badge, status);
      cards[i].badge.classList.toggle('online', ready);
      cards[i].calibration.disabled = !controller.connected;
      const x = normalized.x ?? 0;
      const z = normalized.z ?? 0;
      cards[i].dot.style.transform = 'translate(' + (x * 26).toFixed(1) + 'px,' + (z * 26).toFixed(1) + 'px)';
      setText(cards[i].direction, motionReady ? normalized.aiming ? 'Aiming · stopped' : directionName(x, z)
        : controller.connected ? 'Hold still to center' : 'Waiting for phone');
      if (!$('#diagnostics').hidden) {
        setText(diagnostics[i], [
          'Accel  m/s²    ' + formatVector(controller.raw.accelerometer),
          'Gyro   rad/s   ' + formatVector(controller.raw.gyroscope),
          'Gravity m/s²   ' + formatVector(controller.raw.gravity),
          'Move X/Z       ' + (motionReady ? normalized.x.toFixed(2) + '  ' + normalized.z.toFixed(2) : '0  0'),
          'Aim / mode     ' + (motionReady ? (normalized.angle * 180 / Math.PI).toFixed(0) + '° / ' + (controller.aim ? 'aim' : 'move') : '—'),
          'Last flick     ' + (Number.isFinite(controller.lastSwing) ? ((now - controller.lastSwing) / 1000).toFixed(1) + ' s ago' : '—'),
        ].join('\n'));
      }
    } else if (screen === 'fighters') {
      const source = fighterCards[i].querySelector('.fighter-source');
      setText(source, touchReady ? 'Touch ready' : motionReady ? 'CoMote ready' : 'Keyboard');
      source.classList.toggle('online', ready);
    } else if (screen === 'arena') {
      const disconnected = usedPhone[i] ? ' · phone offline' : '';
      setText(hud[i].input, touchReady ? 'Touch · auto-aim' : motionReady ? 'CoMote connected' : controller.connected || touch[i] ? status + ' · keyboard' : keyboardLabel[i] + disconnected);
      if (paused && !$('#pause-pairing').hidden) {
        setText(document.querySelectorAll('#pause-pairing figcaption')[i], teams[i] + ' · ' + status);
      }
    }
  }
}

function go(next) {
  if (!screens.includes(next)) return;
  screen = next;
  document.body.dataset.screen = next;
  for (const [key, section] of Object.entries(nodes)) section.hidden = key !== next;
  canvas.setAttribute('aria-label', next === 'arena' ? 'Boomerang Brawl arena' : 'Fighter preview');
  $('#pause-overlay').hidden = true;
  $('#pause-pairing').hidden = true;
  $('#reconnect').setAttribute('aria-expanded', 'false');
  paused = false;
  $('.topbar').inert = next === 'results';
  nodes.arena.inert = false;
  accumulated = 0;
  down.clear();
  pressed.clear();
  if (next === 'lobby') loadPairing();
  if (next !== 'arena') nodes[next].querySelector('h1')?.focus({ preventScroll: true });
  if (next !== 'arena' && next !== 'results') view?.reset();
  refreshSensors(performance.now());
}

function begin(practice = false) {
  sound.unlock();
  match = createMatch({ practice });
  fxUntil = 0;
  slowShot = false;
  view?.reset();
  for (const [index, controller] of motion.entries()) {
    usedPhone[index] = false;
    controller.angle = index ? Math.PI : 0;
    controller.actions = {};
    if (touch[index]) touch[index].actions = {};
    const name = configs[index].name.trim() || configs[index].kind;
    setText(hud[index].name, name);
  }
  go('arena');
  $('#practice-hint').hidden = !practice;
  $('#practice-match').hidden = !practice;
  setText($('#resume'), practice ? 'Resume practice' : 'Resume match');
  readyUntil = practice ? 0 : performance.now() + 1600;
  if (practice) $('#announcement').hidden = true;
  else announce('Get ready', readyUntil - 450);
  paintHud();
}

function togglePause(value) {
  if (screen !== 'arena' || match.winner !== null) return;
  paused = value;
  accumulated = 0;
  down.clear();
  pressed.clear();
  $('#pause-overlay').hidden = !value;
  $('.topbar').inert = value;
  nodes.arena.inert = value;
  if (value) $('#pause-title').focus();
  else {
    $('#pause-pairing').hidden = true;
    $('#reconnect').setAttribute('aria-expanded', 'false');
    $('#pause').focus();
    sound.unlock();
    for (const [index, controller] of motion.entries()) {
      controller.actions = {};
      if (touch[index]) touch[index].actions = {};
    }
  }
}

function announce(message, until) {
  const node = $('#announcement');
  node.textContent = message;
  node.hidden = false;
  announcementUntil = until;
}

function paintHud() {
  const remaining = Math.ceil(match.time - 1e-8);
  setText($('#clock'), match.practice ? '∞' : match.overtime ? 'OT' : Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0'));
  setText($('#objective'), match.practice ? 'PRACTICE' : match.overtime ? 'NEXT HIT WINS' : 'FIRST TO ' + TARGET);
  for (const [i, player] of match.players.entries()) {
    setText(hud[i].score, player.score);
    setText(hud[i].ready, player.disc ? player.disc.returning ? 'Returning' : 'Boomerang out' : player.cooldown ? 'Recovering' : player.aiming ? 'Aiming' : 'Ready');
    hud[i].direction.style.transform = 'rotate(' + (player.angle + Math.PI / 2) + 'rad)';
    hud[i].pips.hidden = match.practice;
    for (const [point, pip] of [...hud[i].pips.children].entries()) pip.classList.toggle('on', player.score > point);
  }
}

function showResults() {
  const winner = match.winner;
  $('#result-dialog').classList.remove(...teamClass);
  $('#result-dialog').classList.add(teamClass[winner]);
  setText($('#result-side'), teams[winner] + ' wins');
  setText($('#results-title'), (configs[winner].name.trim() || configs[winner].kind) + ' wins!');
  setText($('#result-score'), match.players[0].score + ' – ' + match.players[1].score);
  go('results');
}

function matchInputs(now) {
  return match.players.map((player, index) => {
    const keyboard = keyboardInput(KEYMAP[index], down, pressed, player, STEP);
    const controller = motion[index];
    const phone = controller.input(now);
    const direct = touch[index];
    if (keyboard.active) {
      usedPhone[index] = false;
      controller.angle = keyboard.angle ?? (keyboard.x || keyboard.z
        ? Math.atan2(keyboard.z, keyboard.x) : player.angle);
      return keyboard;
    }
    if (direct) {
      usedPhone[index] = true;
      const rival = match.players[1 - index];
      const angle = Math.atan2(rival.z - player.z, rival.x - player.x);
      const { x, z, actions } = direct;
      direct.actions = {};
      if (now - direct.at >= 380) return { inactive: true };
      return {
        x, z, angle, dodgeAngle: angle + Math.PI,
        throw: now - actions.throw <= 240,
        catch: now - actions.catch <= 240,
        dodge: now - actions.dodge <= 240,
      };
    }
    if (phone.aiming || phone.throw || phone.dodge || phone.catch || Math.hypot(phone.x ?? 0, phone.z ?? 0) > 0.07) {
      usedPhone[index] = true;
    }
    return usedPhone[index] ? phone : keyboard;
  });
}

function eventsAt(now) {
  for (const event of match.events) {
    sound.play(event.type);
    if (!graphicsFallback) view?.effect(event);
    if (event.type === 'hit') {
      const name = configs[event.id].name.trim() || configs[event.id].kind;
      announce(event.combo > 1 ? name + ' ×' + event.combo + ' combo' : name + ' scores!', now + 850);
    } else if (event.type === 'catch' || event.type === 'steal') {
      announce(event.type === 'catch' ? 'Perfect catch · instant reload' : 'Intercepted!', now + 700);
    } else if (event.type === 'overtime') {
      announce('Sudden death', now + 1150);
    } else if (event.type === 'win') {
      slowShot = event.shot && !reduced.matches;
      fxUntil = now + (slowShot ? 950 : 500);
      announce(event.shot ? 'Winning shot' : 'Time!', fxUntil);
    }
  }
}

function qualityButton() {
  setText($('#quality'), low ? 'Low graphics' : 'Normal graphics');
  $('#quality').setAttribute('aria-pressed', String(low));
  if (view) {
    view.low = low;
    view.resolutionSaver = resolutionSaver;
  }
}

function tick(now) {
  const elapsed = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  if (screen === 'arena' && !paused) {
    if (now >= announcementUntil) $('#announcement').hidden = true;
    if (match.winner === null && readyUntil && now >= readyUntil) {
      readyUntil = 0;
      sampledAt = now;
      renderBudget = renderFrames = 0;
      sound.play('start');
      announce('Brawl!', now + 420);
    }
    if (match.winner === null && !readyUntil) {
      accumulated += elapsed;
      while (accumulated >= STEP && match.winner === null) {
        stepMatch(match, matchInputs(now));
        pressed.clear();
        eventsAt(now);
        accumulated -= STEP;
      }
    } else pressed.clear();
    if (match.winner !== null && now >= fxUntil) showResults();
  }
  if (now - lastStatus >= 95) {
    lastStatus = now;
    refreshSensors(now);
    if (screen === 'arena') paintHud();
  }

  const needsPaint = screen !== 'lobby';
  const renderInterval = screen === 'arena' && !paused ? (low ? 29 : 13) : 30;
  const timeBudget = now - lastPaint;
  if (needsPaint && timeBudget >= renderInterval) {
    const slowing = slowShot && fxUntil > now;
    const dt = Math.min(0.1, timeBudget / 1000) * (slowing ? 0.34 : 1);
    visualTime += dt;
    lastPaint = now;
    const isArena = screen === 'arena' || screen === 'results';
    const frameStart = performance.now();
    backup.hidden = !graphicsFallback || !isArena;
    if (graphicsFallback) paintFallback(now);
    else view.draw(isArena ? 'arena' : screen === 'fighters' ? 'selection' : 'showcase',
      match, visualTime, dt, reduced.matches, slowing ? 1 - (fxUntil - now) / 950 : 0);
    if (screen === 'arena' && !paused && !readyUntil && !fxUntil) {
      renderBudget += performance.now() - frameStart;
      renderFrames++;
    }
  }
  if (now - sampledAt >= 2000) {
    if (renderFrames > 0) {
      fps = Math.round(renderFrames / ((now - sampledAt) / 1000));
      if (params.has('debug')) {
        document.body.dataset.fps = fps;
        document.body.dataset.drawMs = (renderBudget / renderFrames).toFixed(2);
        document.body.dataset.drawCalls = view?.renderer.info.render.calls ?? 0;
      }
      const active = screen === 'arena' && !paused && match.winner === null && !document.hidden;
      weakSamples = active && fps < (low ? 25 : 29) ? weakSamples + 1 : 0;
      if (weakSamples >= 2 && choice === 'auto' && (!low || !resolutionSaver)) {
        resolutionSaver = low;
        low = true;
        weakSamples = 0;
        qualityButton();
      }
    }
    sampledAt = now;
    renderBudget = renderFrames = 0;
  }
  requestAnimationFrame(tick);
}

$('#network').addEventListener('change', event => loadPairing(event.target.value));
for (const button of document.querySelectorAll('[data-pair-type]')) {
  button.addEventListener('click', () => {
    if (pairType === button.dataset.pairType) return;
    pairType = button.dataset.pairType;
    const isTouch = pairType === 'touch';
    for (const option of document.querySelectorAll('[data-pair-type]')) option.setAttribute('aria-pressed', String(option === button));
    setText($('#pair-help'), isTouch
      ? 'On the same Wi-Fi, scan your color with your phone’s Camera app. Play with a thumbstick and three buttons.'
      : 'On the same Wi-Fi, scan from inside CoMote. Hold your phone still, then check the movement preview.');
    setText($('#pause-pair-help'), isTouch ? 'Scan your color with your phone’s Camera app.' : 'Rescan your CoMote code, then hold the phone still.');
    $('#diagnostics-toggle').hidden = isTouch;
    if (isTouch) {
      $('#diagnostics').hidden = true;
      $('#diagnostics-toggle').setAttribute('aria-expanded', 'false');
      setText($('#diagnostics-toggle'), 'Show diagnostics');
    }
    for (const card of cards) {
      card.qrImage.hidden = card.link.hidden = true;
      card.settings.hidden = card.preview.hidden = isTouch;
      setText(card.instruction, isTouch ? 'Scan with your phone camera' : 'Scan with CoMote');
      setText(card.link, isTouch ? 'Open touch controller' : 'Open in CoMote');
    }
    loadPairing($('#network').value);
  });
}
$('#refresh-pairing').addEventListener('click', () => loadPairing($('#network').value));
$('#diagnostics-toggle').addEventListener('click', event => {
  const block = $('#diagnostics');
  block.hidden = !block.hidden;
  event.target.setAttribute('aria-expanded', String(!block.hidden));
  event.target.textContent = block.hidden ? 'Show diagnostics' : 'Hide diagnostics';
  refreshSensors(performance.now());
});
$('#pause').addEventListener('click', () => togglePause(true));
$('#resume').addEventListener('click', () => togglePause(false));
$('#reconnect').addEventListener('click', event => {
  const block = $('#pause-pairing');
  block.hidden = !block.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!block.hidden));
  if (!block.hidden) {
    loadPairing($('#network').value);
    refreshSensors(performance.now());
  }
});
$('#sound').addEventListener('click', event => {
  sound.enabled = !sound.enabled;
  if (sound.enabled) sound.unlock();
  setText(event.target, sound.enabled ? 'Sound on' : 'Sound off');
  event.target.setAttribute('aria-pressed', String(sound.enabled));
});
$('#quality').addEventListener('click', () => {
  low = !low;
  resolutionSaver = false;
  choice = low ? 'low' : 'normal';
  qualityButton();
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.go) { sound.unlock(); go(button.dataset.go); }
  if (button.hasAttribute('data-start')) begin(button.dataset.start === 'practice');
});
window.addEventListener('keydown', event => {
  if (screen !== 'arena') return;
  if (event.code === 'Escape' && !event.repeat) { togglePause(!paused); return; }
  if (!gameCodes.has(event.code)) return;
  event.preventDefault();
  if (paused) return;
  down.add(event.code);
  if (!event.repeat) pressed.add(event.code);
});
window.addEventListener('keyup', event => down.delete(event.code));
window.addEventListener('blur', () => { down.clear(); pressed.clear(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'arena' && !paused && match.winner === null) togglePause(true);
});
connectLive();
requestAnimationFrame(tick);
