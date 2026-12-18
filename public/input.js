export const KEYMAP = [
  { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD',
    aim: 'KeyQ', throw: 'KeyF', catch: 'KeyG', dodge: 'KeyH' },
  { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight',
    aim: 'KeyO', throw: 'KeyJ', catch: 'KeyK', dodge: 'KeyL' },
];

export function keyboardInput(map, down, pressed, player, dt) {
  const x = Number(down.has(map.right)) - Number(down.has(map.left));
  const z = Number(down.has(map.down)) - Number(down.has(map.up));
  const aim = down.has(map.aim);
  return {
    x: aim ? 0 : x, z: aim ? 0 : z,
    angle: aim ? player.angle + x * dt * 3.6 : undefined,
    aiming: aim,
    throw: pressed.has(map.throw), dodge: pressed.has(map.dodge), catch: pressed.has(map.catch),
    active: !!(x || z || aim || pressed.has(map.throw) || pressed.has(map.catch) || pressed.has(map.dodge)),
  };
}
