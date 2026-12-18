import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createApp } from '../server.mjs';
import { sensorPacket } from './fixtures.mjs';

async function open(url) {
  const socket = new WebSocket(url);
  await once(socket, 'open');
  return socket;
}

function waitFor(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { cleanup(); reject(new Error('Missing WebSocket event')); }, 1200);
    function cleanup() { clearTimeout(timeout); socket.off('message', receive); }
    function receive(raw) {
      const message = JSON.parse(raw);
      if (!predicate(message)) return;
      cleanup();
      resolve(message);
    }
    socket.on('message', receive);
  });
}

test('official QR data and two isolated raw sockets support duplicate rejection and reconnect', async t => {
  const app = createApp({ getHosts: () => ['127.0.0.1'] });
  t.after(() => app.close());
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base = '127.0.0.1:' + app.server.address().port;
  const { players } = await (await fetch('http://' + base + '/api/pair')).json();
  assert.equal(players.length, 2);
  assert.match(players[0].image, /^data:image\/png;base64,/);
  const link = new URL(players[0].link);
  assert.equal(link.protocol, 'comote:');
  assert.equal(link.searchParams.get('ws-url'), players[0].endpoint);
  assert.equal(link.searchParams.get('webview'), 'http://' + base + '/phone.html');

  const viewer = new WebSocket('ws://' + base + '/live');
  const state = waitFor(viewer, message => message.type === 'state');
  assert.deepEqual((await state).connected, [false, false]);
  const phones = await Promise.all(players.map(player => open(player.endpoint)));
  const samples = phones.map((phone, index) => {
    const received = waitFor(viewer, message => message.type === 'frame' && message.index === index);
    phone.send(JSON.stringify(sensorPacket(index + 1, { x: index * 3 })));
    return received;
  });
  assert.deepEqual((await Promise.all(samples)).map(message => message.frame.accelerometer.x), [0, 3]);

  const duplicate = await open(players[0].endpoint);
  const rejection = once(duplicate, 'close');
  duplicate.send(JSON.stringify(sensorPacket(1)));
  assert.equal((await rejection)[0], 1008);

  for (let i = 0; i < 20; i++) phones[1].send(JSON.stringify(sensorPacket(1)));
  const disconnected = await waitFor(viewer, message => message.type === 'status' && !message.connected);
  assert.equal(disconnected.index, 1);
  const reconnect = await open(players[1].endpoint);
  const recovered = waitFor(viewer, message => message.type === 'status' && message.connected);
  reconnect.send(JSON.stringify(sensorPacket(2)));
  assert.equal((await recovered).index, 1);
});

test('refreshing pairing after a Wi-Fi change issues codes for the new address', async t => {
  let hosts = ['192.168.0.169'];
  const app = createApp({ getHosts: () => hosts });
  t.after(() => app.close());
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const pair = async host => (await fetch(base + '/api/pair?host=' + host)).json();
  const old = await pair(hosts[0]);

  hosts = ['192.168.1.105'];
  const current = await pair(old.host);
  assert.deepEqual(current.hosts, hosts);
  assert.equal(current.host, hosts[0]);
  for (const [i, player] of current.players.entries()) {
    assert.notEqual(player.image, old.players[i].image);
    const endpoint = new URL(player.endpoint);
    assert.equal(endpoint.hostname, hosts[0]);
    assert.equal(endpoint.pathname, new URL(old.players[i].endpoint).pathname);
    assert.equal(new URL(player.link).searchParams.get('ws-url'), player.endpoint);
    assert.equal(new URL(new URL(player.link).searchParams.get('webview')).hostname, hosts[0]);
    assert.equal(new URL(player.touch.link).hostname, hosts[0]);
    assert.notEqual(player.touch.image, old.players[i].touch.image);
  }
});

test('browser touch controllers claim individual slots and can take over from CoMote', async t => {
  const app = createApp({ getHosts: () => ['127.0.0.1'] });
  t.after(() => app.close());
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base = '127.0.0.1:' + app.server.address().port;
  const { players } = await (await fetch('http://' + base + '/api/pair')).json();
  const viewer = await open('ws://' + base + '/live');

  const native = await open(players[0].endpoint);
  const nativeReady = waitFor(viewer, msg => msg.kind === 'motion');
  native.send(JSON.stringify(sensorPacket(1)));
  assert.equal((await nativeReady).index, 0);

  for (const [index, player] of players.entries()) {
    const link = new URL(player.touch.link);
    assert.match(player.touch.image, /^data:image\/png;base64,/);
    const page = await fetch(link);
    assert.equal(page.status, 200);
    const wsUrl = 'ws://' + base + '/touch/' + link.searchParams.get('key');
    const controller = await open(wsUrl);
    const ready = waitFor(controller, msg => msg.type === 'ready');
    const received = waitFor(viewer, msg => msg.type === 'touch-frame');
    controller.send(JSON.stringify({ x: index ? -0.5 : 0.5, z: -0.4, action: 'throw' }));
    await ready;
    const msg = await received;
    assert.equal(msg.index, index);
    assert.equal(msg.frame.x, index ? -0.5 : 0.5);
    assert.equal(msg.frame.action, 'throw');

    const duplicate = await open(wsUrl);
    const refused = once(duplicate, 'close');
    duplicate.send(JSON.stringify({ x: 0, z: 0 }));
    assert.equal((await refused)[0], 1008);

    const dropped = waitFor(viewer, msg => msg.type === 'status' && !msg.connected && msg.index === index);
    controller.close();
    await dropped;
  }
});
