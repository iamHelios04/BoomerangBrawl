import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { WebSocketServer } from 'ws';
import * as qr from '@ircam/comote-helpers/qrcode.js';
import QRCode from 'qrcode';
import { validateFrame } from './public/motion.js';

const touchActions = new Set(['throw', 'catch', 'dodge']);
function touchFrame(packet) {
  if (!packet || ![packet.x, packet.z].every(value => Number.isFinite(value) && Math.abs(value) <= 1)) return null;
  if (packet.action !== undefined && !touchActions.has(packet.action)) return null;
  return { x: packet.x, z: packet.z, action: packet.action };
}

const files = new Map();
for (const [name, type] of Object.entries({
  'index.html': 'text/html', 'phone.html': 'text/html', 'phone.js': 'text/javascript',
  'touch.html': 'text/html', 'touch.js': 'text/javascript',
  'style.css': 'text/css', 'app.js': 'text/javascript', 'game.js': 'text/javascript',
  'motion.js': 'text/javascript', 'render.js': 'text/javascript', 'sound.js': 'text/javascript',
  'input.js': 'text/javascript',
})) files.set('/' + name, [new URL('./public/' + name, import.meta.url), type]);
for (const name of ['three.module.js', 'three.core.js']) {
  files.set('/vendor/' + name, [new URL('./node_modules/three/build/' + name, import.meta.url), 'text/javascript']);
}
files.set('/', files.get('/index.html'));

export function addresses(interfaces = networkInterfaces()) {
  return Object.values(interfaces).flat().filter(info => info.family === 'IPv4' && !info.internal)
    .map(info => info.address);
}

export function createApp({ getHosts = addresses } = {}) {
  const slots = [1, 2].map(number => ({
    id: String(number), path: '/sensor/' + randomBytes(9).toString('hex'),
    touchKey: randomBytes(9).toString('hex'), socket: null, last: 0,
  }));
  const pairing = new Map();
  const ws = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  const viewers = new Set();
  const send = (socket, json) => {
    if (socket.readyState === 1 && socket.bufferedAmount < 64000) socket.send(json);
  };
  function broadcast(event) {
    if (!viewers.size) return;
    const json = JSON.stringify(event);
    for (const viewer of viewers) send(viewer, json);
  }

  async function makePairing(host, port) {
    return Promise.all(slots.map(async slot => {
      const config = {
        id: slot.id, interval: 20,
        ws: { hostname: host, port, pathname: slot.path, autostart: true },
        webview: 'http://' + host + ':' + port + '/phone.html',
      };
      const touchLink = 'http://' + host + ':' + port + '/touch.html?key=' + slot.touchKey + '&player=' + slot.id;
      const [image, touchImage] = await Promise.all([qr.dataURL(config), QRCode.toDataURL(touchLink)]);
      return {
        link: qr.rawLink(config), image, endpoint: 'ws://' + host + ':' + port + slot.path,
        touch: { link: touchLink, image: touchImage },
      };
    }));
  }

  const server = createServer(async (req, res) => {
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/pair') {
        const hosts = getHosts();
        const requested = url.searchParams.get('host');
        const browserHost = req.headers.host?.split(':')[0];
        const host = [requested, browserHost].find(address => hosts.includes(address)) ?? hosts[0] ?? '127.0.0.1';
        for (const cachedHost of pairing.keys()) {
          if (cachedHost !== host && !hosts.includes(cachedHost)) pairing.delete(cachedHost);
        }
        const port = server.address().port;
        if (!pairing.has(host)) pairing.set(host, makePairing(host, port));
        const players = await pairing.get(host);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ host, hosts, players }));
        return;
      }
      const file = files.get(url.pathname);
      if (!file) { res.writeHead(404).end(); return; }
      const body = await readFile(file[0]);
      res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      res.end(body);
    } catch (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });

  server.on('upgrade', (req, socket, head) => {
    const kind = req.url.startsWith('/touch/') ? 'touch' : 'motion';
    const index = slots.findIndex(slot => (kind === 'touch' ? '/touch/' + slot.touchKey : slot.path) === req.url);
    if (index < 0 && req.url !== '/live') { socket.destroy(); return; }
    ws.handleUpgrade(req, socket, head, client => {
      client.on('error', () => {});
      if (index < 0) {
        viewers.add(client);
        client.on('close', () => viewers.delete(client));
        send(client, JSON.stringify({
          type: 'state', connected: slots.map(slot => !!slot.socket), kinds: slots.map(slot => slot.socket?.kind ?? null),
        }));
        return;
      }
      const slot = slots[index];
      client.kind = kind;
      let count = 0;
      let windowStart = Date.now();
      let badFrames = 0;
      client.on('message', (data, binary) => {
        const now = Date.now();
        if (now - windowStart >= 1000) {
          windowStart = now;
          count = 0;
        }
        if (++count > 180) { client.close(1008, 'Sensor flood'); return; }
        let frame = null;
        if (!binary) {
          try {
            const packet = JSON.parse(data.toString());
            frame = kind === 'touch' ? touchFrame(packet) : validateFrame(packet, slot.id);
          } catch {}
        }
        if (!frame) {
          if (++badFrames >= 20) {
            if (kind === 'motion') broadcast({ type: 'sensor-error', index, message: 'Use CoMote v3 and device ID ' + slot.id });
            client.close(1008, 'Invalid controller input');
          }
          return;
        }
        badFrames = 0;
        if (slot.socket !== client) {
          const switchingToTouch = kind === 'touch' && slot.socket?.kind === 'motion';
          if (slot.socket && now - slot.last <= 1000 && !switchingToTouch) {
            client.close(1008, 'Player already connected');
            return;
          }
          if (slot.socket) {
            slot.socket.close(1000, 'Reconnected');
            broadcast({ type: 'status', index, connected: false });
          }
          slot.socket = client;
          broadcast({ type: 'status', index, connected: true, kind });
          if (kind === 'touch') send(client, JSON.stringify({ type: 'ready' }));
        }
        slot.last = now;
        broadcast({ type: kind === 'touch' ? 'touch-frame' : 'frame', index, frame });
      });
      client.on('close', () => {
        if (slot.socket !== client) return;
        slot.socket = null;
        broadcast({ type: 'status', index, connected: false });
      });
    });
  });

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const slot of slots) {
      if (slot.socket && now - slot.last > 3000) slot.socket.terminate();
    }
    for (const client of ws.clients) {
      if (client.unresponsive) { client.terminate(); continue; }
      client.unresponsive = true;
      client.once('pong', () => { client.unresponsive = false; });
      client.ping();
    }
  }, 3000);
  cleanup.unref();

  return {
    server,
    async close() {
      clearInterval(cleanup);
      for (const client of ws.clients) client.terminate();
      ws.close();
      if (server.listening) await new Promise(resolve => server.close(resolve));
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { help: { type: 'boolean', short: 'h' }, port: { type: 'string' } },
  });
  if (values.help) {
    console.log('Start Boomerang Brawl with npm start. Open the URL printed in the terminal.');
    console.log('For a different port, run npm start -- --port 8081.');
    process.exit(0);
  }
  const requestedPort = values.port ?? process.env.PORT ?? '8080';
  const port = Number(requestedPort);
  if (!/^\d+$/.test(requestedPort) || !Number.isInteger(port) || port > 65535) {
    console.error('Choose a port from 1 to 65535, for example npm start -- --port 8081.');
    process.exit(1);
  }
  const getHosts = process.env.LAN_IP ? () => [process.env.LAN_IP] : addresses;
  const { server } = createApp({ getHosts });
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? 'Port in use. Try npm start -- --port 8081.' : error.message);
    process.exitCode = 1;
  });
  server.listen(port, '0.0.0.0', () => {
    const actualPort = server.address().port;
    console.log('Boomerang Brawl · http://localhost:' + actualPort);
    for (const host of getHosts()) console.log('LAN · http://' + host + ':' + actualPort);
  });
}
