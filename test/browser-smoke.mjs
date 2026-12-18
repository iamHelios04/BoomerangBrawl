import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');

const base = process.env.BRAWL_URL ?? 'http://127.0.0.1:8080';
const screenshotDir = process.env.BRAWL_SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const args = process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
const snapshot = name => screenshotDir && page.screenshot({ path: join(screenshotDir, name + '.png') });
page.on('pageerror', error => errors.push(error.stack));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const model = i => page.locator('.fighter').nth(i);
const waitText = async (selector, value, options = {}) =>
  page.waitForFunction(([selector, value]) => document.querySelector(selector)?.textContent === value, [selector, value], options);
const phones = [];
const touchScreens = [];
let stream;
try {
  await page.goto(base + '/?debug');
  await page.getByRole('button', { name: 'Play brawl' }).waitFor();
  await page.waitForFunction(() => document.querySelector('#world').width > 300);
  assert.equal(await page.locator('#graphics-error').isHidden(), true);
  await snapshot('menu');
  await page.getByRole('button', { name: 'Play brawl' }).click();
  await page.getByRole('button', { name: 'CoMote motion' }).click();
  await page.locator('.controller img[src]').nth(1).waitFor();
  await page.getByRole('button', { name: 'Show diagnostics' }).click();
  const pair = await (await fetch(base + '/api/pair')).json();
  let timestamp = 0;
  let tilt = 0;
  let spin = 0;
  for (const player of pair.players) {
    const endpoint = new URL(player.endpoint);
    endpoint.host = new URL(base).host;
    const socket = new WebSocket(endpoint);
    phones.push(socket);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  }
  stream = setInterval(() => {
    timestamp += 20;
    for (const [index, phone] of phones.entries()) {
      if (phone.readyState !== 1) continue;
      phone.send(JSON.stringify({
        source: 'comote', api: 'v3', id: String(index + 1),
        accelerometer: { x: index ? tilt : 0, y: 0, z: 9.81, timestamp, frequency: 50 },
        gyroscope: { x: 0, y: 0, z: index ? 0 : spin, timestamp, frequency: 50 },
      }));
    }
  }, 20);
  await page.waitForFunction(() => [...document.querySelectorAll('.controller .status-tag')].every(badge => badge.textContent === 'Connected'));
  tilt = 3;
  await page.waitForFunction(() => document.querySelectorAll('#diagnostics pre')[1].textContent.includes('3.00'));
  assert.ok(!((await page.locator('#diagnostics pre').nth(0).textContent()).includes('3.00')));
  await waitText('.controller.player-orange .tilt-direction', 'Right');
  const orangeControls = page.locator('.controller.player-orange');
  await orangeControls.getByText('Motion options').click();
  await orangeControls.getByLabel('Reverse left / right').check();
  await waitText('.controller.player-orange .tilt-direction', 'Left');
  await orangeControls.getByLabel('Reverse left / right').uncheck();
  await orangeControls.getByLabel('Use A to throw instead of flicking').check();
  tilt = 0;
  await waitText('.controller.player-orange .tilt-direction', 'Centered · stopped');
  await snapshot('lobby');
  await page.getByRole('button', { name: 'Choose fighters' }).click();
  await model(0).getByRole('button', { name: 'Robot' }).click();
  await model(0).getByRole('textbox', { name: 'Fighter name' }).fill('Orbit');
  await model(0).getByLabel('Accessory').selectOption('Crown');
  await model(0).getByLabel('Costume').selectOption('Scarf');
  await model(0).getByLabel('Body', { exact: true }).fill('#91b5fd');
  await model(0).getByLabel('Boomerang', { exact: true }).fill('#a2fff1');
  await snapshot('fighters');
  await page.getByRole('button', { name: 'Practice controls' }).click();
  await waitText('#objective', 'PRACTICE');
  assert.equal(await page.locator('#clock').textContent(), '∞');
  await page.keyboard.down('q');
  await waitText('#ready-0', 'Aiming');
  await snapshot('aim-practice');
  await page.keyboard.up('q');
  phones[1].send(JSON.stringify({ source: 'comote', api: 'v3', id: '2', control: { buttonA: 1 } }));
  await waitText('#score-1', '1');
  phones[1].send(JSON.stringify({ source: 'comote', api: 'v3', id: '2', control: { buttonA: 0 } }));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start match' }).click();
  await waitText('#announcement', 'Brawl!');
  assert.equal(await page.locator('#name-0').textContent(), 'Orbit');
  spin = 8;
  await sleep(100);
  spin = 0;
  await waitText('#score-0', '1');
  await snapshot('arena');
  for (const phone of phones) phone.close();
  clearInterval(stream);
  await page.waitForFunction(() => document.querySelector('#input-0').textContent.startsWith('WASD'));
  for (let score = 2; score <= 5; score++) {
    await waitText('#ready-0', 'Ready');
    await page.keyboard.press('f');
    await waitText('#score-0', String(score), { timeout: 5000 });
  }
  await page.getByRole('heading', { name: 'Orbit wins!' }).waitFor();
  assert.equal(await page.locator('#result-score').textContent(), '5 – 0');
  await snapshot('results');
  await page.getByRole('button', { name: 'Rematch' }).click();
  await waitText('#score-0', '0');
  assert.equal(await page.locator('#score-1').textContent(), '0');
  assert.equal(await page.locator('#clock').textContent(), '1:00');
  assert.equal(await page.locator('#name-0').textContent(), 'Orbit');
  if (await page.getByRole('button', { name: 'Normal graphics' }).isVisible()) await page.getByRole('button', { name: 'Normal graphics' }).click();
  await page.waitForFunction(() => document.querySelector('#world').width <= 896);
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.waitForFunction(() => document.querySelector('#world').height <= 504);
  await waitText('#announcement', 'Brawl!');
  await page.keyboard.press('j');
  await waitText('#score-1', '1');
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: 'Paused' }).waitFor();
  await page.getByRole('button', { name: 'Reconnect phones' }).click();
  await page.locator('#pause-pairing img[src]').nth(1).waitFor();
  await page.getByRole('button', { name: 'Resume match' }).click();
  assert.equal(await page.getByRole('heading', { name: 'Paused' }).isHidden(), true);
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null;
  });
  await page.locator('.brand').click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await snapshot('narrow-menu');

  const phonePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phonePage.addInitScript(() => {
    window.demoEvents = [];
    window.sendEvent = (key, value) => window.demoEvents.push([key, value]);
  });
  await phonePage.goto(base + '/phone.html');
  await phonePage.getByRole('button', { name: 'Catch' }).click();
  await phonePage.waitForFunction(() => window.demoEvents.length === 2);
  assert.deepEqual(await phonePage.evaluate(() => window.demoEvents), [['catch', '1'], ['catch', '0']]);
  await phonePage.close();

  await page.getByRole('button', { name: 'Play brawl' }).click();
  await page.getByRole('button', { name: 'Touch controls' }).click();
  await page.waitForFunction(() => document.querySelector('.pair-link').getAttribute('href')?.includes('/touch.html'));
  for (const player of pair.players) {
    const location = new URL(player.touch.link);
    location.host = new URL(base).host;
    const touchPage = await browser.newPage({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });
    touchScreens.push(touchPage);
    await touchPage.goto(location.href);
    await touchPage.getByText('Connected', { exact: true }).waitFor();
  }
  await waitText('.controller.player-blue .status-tag', 'Touch connected');
  await waitText('.controller.player-orange .status-tag', 'Touch connected');
  await snapshot('touch-lobby');
  await page.getByRole('button', { name: 'Practice controls' }).click();
  await waitText('#objective', 'PRACTICE');
  const controller = touchScreens[0];
  if (screenshotDir) await controller.screenshot({ path: join(screenshotDir, 'phone-touch.png') });
  const touchSession = await controller.context().newCDPSession(controller);
  const stick = await controller.locator('#thumbstick').boundingBox();
  const stickPoint = { x: stick.x + stick.width / 2, y: stick.y + stick.height * 0.2, id: 1 };
  const throwButton = await controller.getByRole('button', { name: 'Throw' }).boundingBox();
  const throwPoint = { x: throwButton.x + throwButton.width / 2, y: throwButton.y + throwButton.height / 2, id: 2 };
  const initialDirection = await page.locator('#direction-0').getAttribute('style');
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stickPoint] });
  await page.waitForFunction(previous => document.querySelector('#direction-0').getAttribute('style') !== previous, initialDirection);
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stickPoint, throwPoint] });
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitText('#score-0', '1');
  await controller.close();
  await page.waitForFunction(() => document.querySelector('#input-0').textContent.startsWith('WASD'));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ browser: browser.version(), gpu, flow: 'full match and rematch, two CoMote streams and touch bridge, two browser touch players, multitouch movement and auto-aimed scoring, disconnect fallback', errors }, null, 2));
} finally {
  clearInterval(stream);
  for (const phone of phones) phone.close();
  for (const page of touchScreens) if (!page.isClosed()) await page.close();
  await browser.close();
}
