import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Motion, validateFrame } from '../public/motion.js';
import { sensorPacket } from './fixtures.mjs';

const frame = values => validateFrame(sensorPacket('1', values), '1');
function calibrated() {
  const motion = new Motion(0);
  for (let i = 0; i < 12; i++) motion.ingest(frame({ timestamp: i * 20 }), i * 20);
  return motion;
}

test('validates player identity, v3, finite values and sensor ranges', () => {
  const packet = sensorPacket('2');
  assert.equal(validateFrame(packet, '1'), null);
  assert.equal(validateFrame({ ...packet, api: 'v2' }, '2'), null);
  packet.accelerometer.x = NaN;
  packet.gyroscope.z = 61;
  assert.equal(validateFrame(packet, '2'), null);
  assert.ok(validateFrame(sensorPacket('2'), '2').accelerometer);
});

test('calibration, dead zone, smoothing, sensitivity and timeout', () => {
  const motion = calibrated();
  assert.equal(motion.status(220), 'Connected');
  motion.ingest(frame({ x: 0.3, timestamp: 240 }), 240);
  assert.ok(Math.abs(motion.input(240).x) === 0);
  motion.ingest(frame({ x: 5, timestamp: 260 }), 260);
  assert.ok(motion.input(260).x > 0 && motion.input(260).x < 0.5);
  motion.sensitivity = 1.6;
  for (let t = 280; t < 620; t += 20) motion.ingest(frame({ x: 5, timestamp: t }), t);
  assert.equal(motion.input(620).x, 1);
  assert.deepEqual(motion.input(1400), { inactive: true });
  motion.disconnect();
  assert.equal(motion.status(1400), 'Disconnected');
});

test('swing triggers once, requires release, and observes gesture cooldown', () => {
  const motion = calibrated();
  motion.ingest(frame({ spin: 4, timestamp: 240 }), 240);
  assert.ok(!motion.input(240).throw);
  motion.ingest(frame({ spin: 6, timestamp: 260 }), 260);
  assert.ok(motion.input(260).throw);
  motion.ingest(frame({ spin: 6, timestamp: 700 }), 700);
  assert.ok(!motion.input(700).throw);
  motion.ingest(frame({ spin: 0, timestamp: 720 }), 720);
  motion.ingest(frame({ spin: 7, timestamp: 740 }), 740);
  assert.ok(motion.input(740).throw);
  motion.ingest(frame({ spin: 0, timestamp: 760 }), 760);
  motion.ingest(frame({ spin: 6, timestamp: 780 }), 780);
  assert.ok(!motion.input(780).throw);
});

test('touch events are edge triggered and aim rotates without movement', () => {
  const motion = calibrated();
  motion.ingest({ control: { catch: 1, aim: 1 } }, 230);
  assert.ok(motion.input(230).catch);
  motion.ingest({ control: { catch: 1 } }, 240);
  assert.ok(!motion.input(240).catch);
  motion.ingest(frame({ spin: 1.5, x: 3, timestamp: 260 }), 260);
  assert.ok(motion.input(260).angle < 0);
  assert.equal(motion.input(260).x, 0);
  motion.ingest({ control: { recalibrate: 1 } }, 280);
  assert.deepEqual(motion.input(280), { inactive: true });
});

test('calibration shows unstable input and can recover', () => {
  const motion = new Motion(0);
  for (let t = 0; t < 2300; t += 20) motion.ingest(frame({ z: 0, timestamp: t }), t);
  assert.equal(motion.status(2300), 'Hold still to calibrate');
  for (let t = 2300; t < 2540; t += 20) motion.ingest(frame({ timestamp: t }), t);
  assert.equal(motion.status(2540), 'Connected');
});

test('portrait pitch is responsive near vertical and repeated samples expire', () => {
  const motion = new Motion(0);
  for (let t = 0; t <= 220; t += 20) motion.ingest(frame({ y: -9.81, z: 0, timestamp: t }), t);
  for (let t = 240; t <= 520; t += 20) motion.ingest(frame({ y: -8.5, z: 4.9, timestamp: t }), t);
  assert.ok(motion.input(520).z < -0.65);
  motion.ingest(frame({ y: -8.5, z: 4.9, timestamp: 520 }), 1300);
  assert.deepEqual(motion.input(1300), { inactive: true });
});
