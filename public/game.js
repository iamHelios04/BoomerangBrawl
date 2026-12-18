export const ARENA = { x: 9, z: 5.3 };
export const MATCH_SECONDS = 60;
export const TARGET = 5;
export const STEP = 1 / 120;
const RADIUS = 0.64;
const THROW_OFFSET = 0.81;
const THROW_SPEED = 18;
const OUTBOUND_TIME = 1.04;
const clamp = (value, max) => Math.min(max, Math.max(-max, value));

export function createMatch({ practice = false } = {}) {
  return {
    time: MATCH_SECONDS, practice, winner: null, overtime: false, events: [],
    players: [0, 1].map(id => ({
      id, x: id ? 5.8 : -5.8, z: 0, angle: id ? Math.PI : 0,
      score: 0, combo: 0, cooldown: 0, dashCooldown: 0, dash: 0, catch: 0,
      catchCooldown: 0, hit: 0, throwTime: 0, moving: 0, aiming: false, kx: 0, kz: 0, disc: null,
    })),
  };
}

function launchState(player) {
  const dx = Math.cos(player.angle);
  const dz = Math.sin(player.angle);
  return { x: clamp(player.x + dx * THROW_OFFSET, ARENA.x), z: clamp(player.z + dz * THROW_OFFSET, ARENA.z), dx, dz };
}

export function aimPath(player, range = THROW_SPEED * OUTBOUND_TIME) {
  let { x, z, dx, dz } = launchState(player);
  const path = [{ x, z }];
  while (range > 0.001) {
    const tx = Math.abs(dx) > 1e-9 ? ((dx > 0 ? ARENA.x : -ARENA.x) - x) / dx : Infinity;
    const tz = Math.abs(dz) > 1e-9 ? ((dz > 0 ? ARENA.z : -ARENA.z) - z) / dz : Infinity;
    const distance = Math.min(range, tx, tz);
    x = clamp(x + distance * dx, ARENA.x);
    z = clamp(z + distance * dz, ARENA.z);
    if (distance > 0.001) path.push({ x, z });
    range -= distance;
    if (tx <= distance + 1e-9) dx = -dx;
    if (tz <= distance + 1e-9) dz = -dz;
  }
  return path;
}

export function reflect(position, velocity, bound) {
  if (position > bound) return [2 * bound - position, -Math.abs(velocity)];
  if (position < -bound) return [-2 * bound - position, Math.abs(velocity)];
  return [position, velocity];
}

export function intersects(x1, z1, x2, z2, x, z, radius) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = dx * dx + dz * dz;
  const fraction = length ? Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / length)) : 0;
  return (x1 + dx * fraction - x) ** 2 + (z1 + dz * fraction - z) ** 2 <= radius ** 2;
}

function finish(match, player, x, z, shot = false) {
  match.winner = player.id;
  match.events.push({ type: 'win', id: player.id, x, z, shot });
}

function updatePlayer(match, player, input, dt) {
  for (const timer of ['cooldown', 'dashCooldown', 'dash', 'catch', 'catchCooldown', 'hit', 'throwTime']) {
    player[timer] = Math.max(0, player[timer] - dt);
  }
  if (input.inactive) player.dash = player.catch = 0;
  player.aiming = !!input.aiming;
  let { x = 0, z = 0 } = input;
  const length = Math.hypot(x, z);
  if (length > 1) { x /= length; z /= length; }
  if (Number.isFinite(input.angle)) player.angle = input.angle;
  else if (length > 0.02) player.angle = Math.atan2(z, x);

  if (input.dodge && !player.dashCooldown && !player.hit) {
    player.dash = 0.19;
    player.dashCooldown = 1.15;
    const dodgeAngle = input.dodgeAngle ?? player.angle;
    player.dx = length > 0.02 ? x / Math.min(1, length) : Math.cos(dodgeAngle);
    player.dz = length > 0.02 ? z / Math.min(1, length) : Math.sin(dodgeAngle);
    match.events.push({ type: 'dodge', id: player.id, x: player.x, z: player.z });
  }
  if (input.catch && !player.catchCooldown && !player.hit) {
    player.catch = 0.24;
    player.catchCooldown = 0.82;
  }
  if (player.dash) {
    x = player.dx * 3;
    z = player.dz * 3;
  }
  player.moving = Math.min(1, Math.hypot(x, z));
  const speed = player.hit ? 1.9 : 5.7;
  player.x = clamp(player.x + (x * speed + player.kx) * dt, ARENA.x - RADIUS);
  player.z = clamp(player.z + (z * speed + player.kz) * dt, ARENA.z - RADIUS);
  player.kx *= Math.exp(-8 * dt);
  player.kz *= Math.exp(-8 * dt);

  if (input.throw && !player.disc && !player.cooldown && !player.hit) {
    const launch = launchState(player);
    player.disc = {
      x: launch.x, z: launch.z,
      vx: launch.dx * THROW_SPEED, vz: launch.dz * THROW_SPEED, age: 0, returning: false, scored: false,
    };
    player.cooldown = 0.52;
    player.throwTime = 0.29;
    match.events.push({ type: 'throw', id: player.id, x: player.x, z: player.z });
  }
}

function updateDisc(match, owner, target, dt) {
  const disc = owner.disc;
  if (!disc) return;
  disc.age += dt;
  disc.returning ||= disc.age >= OUTBOUND_TIME;
  if (disc.returning) {
    const dx = owner.x - disc.x;
    const dz = owner.z - disc.z;
    const length = Math.hypot(dx, dz) || 1;
    disc.vx = dx / length * 15;
    disc.vz = dz / length * 15;
  }

  const x = disc.x;
  const z = disc.z;
  disc.x += disc.vx * dt;
  disc.z += disc.vz * dt;
  const { vx, vz } = disc;
  [disc.x, disc.vx] = reflect(disc.x, vx, ARENA.x);
  [disc.z, disc.vz] = reflect(disc.z, vz, ARENA.z);
  if (disc.vx !== vx || disc.vz !== vz) match.events.push({ type: 'bounce', id: owner.id, x: disc.x, z: disc.z });
  if (disc.returning && (disc.age > 3.5 || intersects(x, z, disc.x, disc.z, owner.x, owner.z, owner.catch ? 1.6 : 0.77))) {
    owner.disc = null;
    owner.cooldown = owner.catch ? 0 : 0.42;
    if (owner.catch) {
      owner.catch = 0;
      match.events.push({ type: 'catch', id: owner.id, x: owner.x, z: owner.z });
    }
    return;
  }
  if (disc.scored || target.dash || target.hit ||
      !intersects(x, z, disc.x, disc.z, target.x, target.z, RADIUS + 0.24)) return;

  if (target.catch && !target.disc) {
    target.catch = 0;
    target.cooldown = 0;
    owner.disc = null;
    owner.cooldown = 0.83;
    match.events.push({ type: 'steal', id: target.id, x: target.x, z: target.z });
    return;
  }
  disc.scored = true;
  target.hit = 0.47;
  const speed = Math.hypot(disc.vx, disc.vz);
  target.kx = disc.vx / speed * 11;
  target.kz = disc.vz / speed * 11;
  owner.score++;
  owner.combo++;
  target.combo = 0;
  match.events.push({ type: 'hit', id: owner.id, combo: owner.combo, x: target.x, z: target.z });
  if (!match.practice && (match.overtime || owner.score >= TARGET)) finish(match, owner, target.x, target.z, true);
}

export function stepMatch(match, inputs, dt = STEP) {
  match.events.length = 0;
  if (match.winner !== null) return;
  const [one, two] = match.players;
  updatePlayer(match, one, inputs[0] ?? {}, dt);
  updatePlayer(match, two, inputs[1] ?? {}, dt);
  const dx = two.x - one.x;
  const dz = two.z - one.z;
  const gap = Math.hypot(dx, dz);
  if (gap < 2 * RADIUS) {
    const offset = RADIUS - gap / 2;
    const ox = (gap ? dx / gap : 1) * offset;
    const oz = (gap ? dz / gap : 0) * offset;
    one.x = clamp(one.x - ox, ARENA.x - RADIUS);
    two.x = clamp(two.x + ox, ARENA.x - RADIUS);
    one.z = clamp(one.z - oz, ARENA.z - RADIUS);
    two.z = clamp(two.z + oz, ARENA.z - RADIUS);
  }
  // Alternate processing order on a fixed clock to avoid preferring a side on trades.
  const first = match.tick = ((match.tick ?? 0) + 1) % 2;
  updateDisc(match, match.players[first], match.players[1 - first], dt);
  if (match.winner !== null) return;
  updateDisc(match, match.players[1 - first], match.players[first], dt);
  if (match.practice || match.winner !== null || match.overtime) return;
  match.time = Math.max(0, match.time - dt);
  if (match.time > 1e-8) return;
  match.time = 0;
  if (one.score === two.score) {
    match.overtime = true;
    match.events.push({ type: 'overtime' });
  } else {
    const leader = one.score > two.score ? one : two;
    finish(match, leader, leader.x, leader.z);
  }
}
