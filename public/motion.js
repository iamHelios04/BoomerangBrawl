export const STALE_MS = 650;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const magnitude = v => Math.hypot(v.x, v.y, v.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function unit(v) {
  const size = magnitude(v) || 1;
  return { x: v.x / size, y: v.y / size, z: v.z / size };
}
const vector = (v, bound) => v && ['x', 'y', 'z'].every(axis =>
  Number.isFinite(v[axis]) && Math.abs(v[axis]) <= bound)
  ? { x: v.x, y: v.y, z: v.z, timestamp: Number.isFinite(v.timestamp) ? v.timestamp : null }
  : null;

export function validateFrame(packet, id) {
  if (packet?.source !== 'comote' || packet.api !== 'v3' || String(packet.id) !== id) return null;
  const frame = {};
  for (const [key, max] of [['accelerometer', 160], ['gravity', 25], ['gyroscope', 60]]) {
    const reading = vector(packet[key], max);
    if (reading) frame[key] = reading;
  }
  // The v3 wire format uses "control". The webview API page also calls it "controls".
  const control = packet.control ?? packet.controls;
  if (control && typeof control === 'object') {
    for (const key of ['aim', 'throw', 'catch', 'dodge', 'recalibrate', 'buttonA', 'buttonB']) {
      const value = control[key];
      if ([0, 1, '0', '1', true, false].includes(value)) {
        (frame.control ??= {})[key] = Number(value);
      }
    }
  }
  return Object.keys(frame).length ? frame : null;
}

export class Motion {
  sensitivity = 1;
  reverseX = false;
  reverseZ = false;
  buttonAThrows = false;

  constructor(angle) {
    this.initialAngle = angle;
    this.disconnect();
  }

  disconnect() {
    this.raw = {};
    this.seen = {};
    this.connected = false;
    this.last = -Infinity;
    this.lastGyro = -Infinity;
    this.gravityAt = -Infinity;
    this.aim = false;
    this.angle = this.initialAngle;
    this.buttons = {};
    this.actions = {};
    this.lastSwing = -Infinity;
    this.swingArmed = true;
    this.beginCalibration();
  }

  beginCalibration() {
    this.neutral = null;
    this.filter = null;
    this.samples = 0;
    this.stillSince = null;
    this.lastSteady = -Infinity;
    this.calibrationAt = null;
    this.calibrationFailed = false;
    this.x = this.z = 0;
    this.actions = {};
    this.steerAt = -Infinity;
    this.aimLock = -Infinity;
  }

  ingest(frame, now) {
    this.connected = true;
    let freshTilt = false;
    let freshGyro = false;
    for (const key of ['accelerometer', 'gyroscope', 'gravity']) {
      const value = frame[key];
      if (!value || (value.timestamp !== null && value.timestamp === this.seen[key])) continue;
      this.raw[key] = value;
      this.seen[key] = value.timestamp;
      if (key === 'gyroscope') freshGyro = true;
      else freshTilt = true;
      if (key === 'gravity') this.gravityAt = now;
    }

    if (frame.control) {
      for (const [button, value] of Object.entries(frame.control)) {
        if (button === 'aim') this.aim = !!value;
        if (value && !this.buttons[button]) {
          const action = { buttonA: this.buttonAThrows ? 'throw' : 'catch', buttonB: 'dodge' }[button] ?? button;
          if (action === 'recalibrate') this.beginCalibration();
          else if (action !== 'aim') this.actions[action] = now;
        }
        this.buttons[button] = value;
      }
    }

    if (freshTilt && now - this.last > STALE_MS) this.beginCalibration();
    if (this.actions.throw === now) this.aimLock = now + 150;

    if (freshGyro) {
      const gyro = this.raw.gyroscope;
      const dt = clamp((now - this.lastGyro) / 1000, 0, 0.05);
      this.lastGyro = now;
      if (this.neutral) {
        const strength = magnitude(gyro);
        const yaw = dot(gyro, this.filter);
        const threshold = 5.8;
        if (strength < threshold * 0.42) this.swingArmed = true;
        if (strength >= threshold && this.swingArmed) {
          this.swingArmed = false;
          const flick = !this.aim || strength ** 2 - yaw ** 2 >= threshold ** 2;
          if (flick && !this.buttonAThrows && now - this.lastSwing >= 440) {
            this.lastSwing = now;
            this.actions.throw = now;
            this.aimLock = now + 170;
          }
        }
        if (this.aim && now >= this.aimLock) {
          if (Math.abs(yaw) > 0.14) {
            const speed = clamp(yaw, -3.2, 3.2);
            this.angle = Math.atan2(Math.sin(this.angle - speed * dt), Math.cos(this.angle - speed * dt));
          }
        }
      }
    }

    if (freshTilt) {
      const dt = clamp((now - this.last) / 1000, 0.006, 0.12);
      this.last = now;
      const gravity = now - this.gravityAt < 350 ? this.raw.gravity : this.raw.accelerometer;
      if (gravity) this.updateTilt(gravity, dt, now);
    }
  }

  updateTilt(gravity, dt, now) {
    this.calibrationAt ??= now;
    const plausible = Math.abs(magnitude(gravity) - 9.81) < 2.5;
    const sample = unit(gravity);
    if (!this.neutral) {
      const still = plausible && (now - this.lastGyro > 200 || magnitude(this.raw.gyroscope) < 0.65);
      if (!still) {
        this.samples = 0;
        this.stillSince = null;
        if (now - this.calibrationAt > 2000) this.calibrationFailed = true;
        return;
      }
      if (!this.samples || dot(this.filter, sample) < Math.cos(4 * Math.PI / 180)) {
        this.stillSince = now;
        this.samples = 0;
        this.filter = { ...sample };
      }
      this.samples++;
      for (const axis of ['x', 'y', 'z']) this.filter[axis] += (sample[axis] - this.filter[axis]) / this.samples;
      if (this.samples >= 8 && now - this.stillSince >= 210) {
        const n = this.neutral = unit(this.filter);
        this.right = unit({ x: 1 - n.x * n.x, y: -n.x * n.y, z: -n.x * n.z });
        this.forward = unit({ x: 0, y: -n.z, z: n.y });
        this.lastSteady = now;
        this.calibrationFailed = false;
      } else if (now - this.calibrationAt > 2000) {
        this.calibrationFailed = true;
      }
      return;
    }

    if (now < this.aimLock || !plausible) {
      if (now - this.lastSteady > 140) this.x = this.z = 0;
      return;
    }
    this.lastSteady = now;
    const alpha = 1 - Math.exp(-dt * 23);
    for (const axis of ['x', 'y', 'z']) this.filter[axis] += alpha * (sample[axis] - this.filter[axis]);
    const upright = Math.max(0.18, dot(this.filter, this.neutral));
    const tiltX = Math.atan2(dot(this.filter, this.right), upright) * (this.reverseX ? -1 : 1);
    const tiltZ = Math.atan2(dot(this.filter, this.forward), upright) * (this.reverseZ ? -1 : 1);
    const tilt = Math.hypot(tiltX, tiltZ);
    const strength = clamp((tilt * this.sensitivity - 0.075) / 0.39, 0, 1) ** 1.35;
    const scale = tilt ? strength / tilt : 0;
    this.x = tiltX * scale;
    this.z = tiltZ * scale;

    // Only deliberate motion steers the throw. Releasing tilt keeps the last heading.
    if (!this.aim && strength > 0.16) {
      const target = Math.atan2(this.z, this.x);
      const delta = Math.atan2(Math.sin(target - this.angle), Math.cos(target - this.angle));
      this.angle = now - this.steerAt > 130 ? target : this.angle + delta * alpha;
      this.steerAt = now;
    }
  }

  status(now) {
    if (!this.connected) return 'Disconnected';
    if (now - this.last > STALE_MS) return 'No motion stream';
    if (this.calibrationFailed) return 'Hold still to calibrate';
    if (!this.neutral) return 'Calibrating…';
    if (now - this.lastGyro > STALE_MS) return 'Tilt only · no gyroscope';
    return 'Connected';
  }

  input(now, consume = true) {
    if (!this.connected || !this.neutral || now - this.last > STALE_MS) return { inactive: true };
    const stationary = this.aim || now < this.aimLock;
    const input = { x: stationary ? 0 : this.x, z: stationary ? 0 : this.z, angle: this.angle, aiming: this.aim };
    if (consume) {
      for (const action of ['throw', 'catch', 'dodge']) input[action] = now - this.actions[action] <= 240;
      this.actions = {};
    }
    return input;
  }
}
