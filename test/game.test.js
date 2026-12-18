import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimPath, createMatch, intersects, reflect, stepMatch, STEP, TARGET, ARENA } from '../public/game.js';

function advance(match, seconds, inputs = []) {
  for (let i = 0; i < Math.ceil(seconds / STEP); i++) stepMatch(match, inputs);
}

test('independent movement, facing, arena limits and inactive dodge', () => {
  const match = createMatch();
  advance(match, 0.5, [{ x: 1 }, { z: -1 }]);
  const [one, two] = match.players;
  assert.ok(one.x > -5.8 && two.z < -2);
  assert.equal(two.angle, -Math.PI / 2);
  advance(match, 4, [{ x: -1, z: 1 }]);
  assert.equal(one.x, -ARENA.x + 0.64);
  assert.equal(one.z, ARENA.z - 0.64);
  stepMatch(match, [{ dodge: true }]);
  const position = one.x;
  stepMatch(match, [{ inactive: true }]);
  assert.equal(one.x, position);
});

test('swept collision catches crossings and ignores near misses', () => {
  assert.ok(intersects(-2, 0, 2, 0, 0.03, 0.2, 0.4));
  assert.ok(!intersects(-2, 0, 2, 0, 0.03, 0.5, 0.4));
  assert.ok(!intersects(-2, 0, 2, 0, 2.5, 0, 0.4));
});

test('reflection preserves speed and handles overshoot on both walls', () => {
  assert.deepEqual(reflect(9.25, 18, 9), [8.75, -18]);
  assert.deepEqual(reflect(-9.25, -18, 9), [-8.75, 18]);
  assert.deepEqual(reflect(2, 18, 9), [2, 18]);
  const match = createMatch();
  let ricochet = false;
  stepMatch(match, [{ throw: true, angle: Math.PI }]);
  for (let i = 0; i < 60; i++) {
    stepMatch(match, []);
    ricochet ||= match.events.some(event => event.type === 'bounce');
  }
  assert.ok(ricochet);
});

test('aim guide starts at launch and predicts a corner ricochet', () => {
  const match = createMatch();
  const player = match.players[0];
  player.x = ARENA.x - 2;
  player.z = ARENA.z - 2;
  player.angle = Math.PI / 4;
  const [start, bank, after] = aimPath(player, 5);
  assert.deepEqual(bank, ARENA);
  assert.ok(after.x < bank.x && after.z < bank.z);
  stepMatch(match, [{ throw: true }]);
  assert.ok(Math.abs(player.disc.x - start.x - player.disc.vx * STEP) < 1e-9);
  assert.ok(Math.abs(player.disc.z - start.z - player.disc.vz * STEP) < 1e-9);
});

test('practice lets players keep throwing after five hits without a timer', () => {
  const match = createMatch({ practice: true });
  match.players[0].score = TARGET - 1;
  stepMatch(match, [{ throw: true }]);
  advance(match, 61);
  assert.equal(match.players[0].score, TARGET);
  assert.equal(match.time, 60);
  assert.equal(match.winner, null);
  assert.equal(match.overtime, false);
});

test('boomerang returns with a recovery cooldown and accepts a timed catch', () => {
  const match = createMatch();
  const [player] = match.players;
  stepMatch(match, [{ throw: true, angle: 0 }]);
  const disc = player.disc;
  advance(match, 0.15, [{ throw: true }]);
  assert.equal(player.disc, disc);
  advance(match, 0.95);
  assert.ok(disc.returning);
  while (player.disc && Math.hypot(disc.x - player.x, disc.z - player.z) > 1.5) stepMatch(match, []);
  assert.ok(player.disc);
  stepMatch(match, [{ catch: true }]);
  assert.equal(player.disc, null);
  assert.equal(player.cooldown, 0);

  stepMatch(match, [{ throw: true, angle: Math.PI / 2 }]);
  while (player.disc) stepMatch(match, []);
  assert.ok(player.cooldown > 0);
  stepMatch(match, [{ throw: true }]);
  assert.equal(player.disc, null);
});

test('hits score once per boomerang, knock back, and win at five', () => {
  const match = createMatch();
  const [one, two] = match.players;
  stepMatch(match, [{ throw: true }]);
  advance(match, 0.7);
  assert.equal(one.score, 1);
  assert.ok(two.x > 5.8);
  advance(match, 2);
  assert.equal(one.score, 1);
  one.score = TARGET - 1;
  stepMatch(match, [{ throw: true }]);
  advance(match, 1);
  assert.equal(match.winner, 0);
  assert.equal(one.score, TARGET);
});

test('timer declares the leader, ties go to sudden death, rematch clears state', () => {
  const match = createMatch();
  advance(match, 59);
  assert.ok(Math.abs(match.time - 1) < 1e-6);
  match.players[1].score++;
  advance(match, 1);
  assert.equal(match.winner, 1);

  const tie = createMatch();
  advance(tie, 60);
  assert.ok(tie.overtime);
  assert.equal(tie.winner, null);
  stepMatch(tie, [{}, { throw: true }]);
  advance(tie, 1);
  assert.equal(tie.winner, 1);
  const rematch = createMatch();
  assert.equal(rematch.time, 60);
  assert.equal(rematch.winner, null);
  assert.ok(rematch.players.every(player => !player.score && !player.disc));
});
