export const STALE_MS = 650;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const magnitude = v => Math.hypot(v.x, v.y, v.z);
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
    this.calibrationAt = null;
    this.calibrationFailed = false;
    this.x = this.z = 0;
    this.actions = {};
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
          const action = { buttonA: 'catch', buttonB: 'dodge' }[button] ?? button;
          if (action === 'recalibrate') this.beginCalibration();
          else if (action !== 'aim') this.actions[action] = now;
        }
        this.buttons[button] = value;
      }
    }

    if (freshTilt) {
      if (now - this.last > STALE_MS) this.beginCalibration();
      const dt = clamp((now - this.last) / 1000, 0.006, 0.12);
      this.last = now;
      const gravity = (now - this.gravityAt < 350 ? this.raw.gravity : this.raw.accelerometer);
      if (gravity) this.updateTilt(gravity, dt, now);
    }

    if (freshGyro) {
      const gyro = this.raw.gyroscope;
      const dt = clamp((now - this.lastGyro) / 1000, 0, 0.05);
      this.lastGyro = now;
      if (!this.neutral) return;
      const strength = magnitude(gyro);
      const threshold = 5.8 / Math.sqrt(this.sensitivity);
      if (strength < threshold * 0.42) this.swingArmed = true;
      if (strength >= threshold && this.swingArmed) {
        this.swingArmed = false;
        if (now - this.lastSwing >= 440) {
          this.lastSwing = now;
          this.actions.throw = now;
        }
      } else if (this.aim && strength < threshold) {
        const gravity = this.filter;
        const norm = magnitude(gravity) || 1;
        const yaw = (gyro.x * gravity.x + gyro.y * gravity.y + gyro.z * gravity.z) / norm;
        if (Math.abs(yaw) > 0.14) this.angle -= yaw * dt * 1.25 * this.sensitivity;
      }
    }
  }

  updateTilt(gravity, dt, now) {
    this.calibrationAt ??= now;
    const still = Math.abs(magnitude(gravity) - 9.81) < 2.8 &&
      (now - this.lastGyro > 200 || magnitude(this.raw.gyroscope) < 0.9);
    if (!this.neutral) {
      if (!still) {
        this.samples = 0;
        if (now - this.calibrationAt > 2000) this.calibrationFailed = true;
        return;
      }
      if (!this.samples) this.filter = { ...gravity };
      this.samples++;
      for (const axis of ['x', 'y', 'z']) this.filter[axis] += (gravity[axis] - this.filter[axis]) / this.samples;
      if (this.samples >= 12) {
        this.neutral = { ...this.filter };
        this.calibrationFailed = false;
      }
      return;
    }

    const alpha = 1 - Math.exp(-dt * 16);
    this.filter.x += alpha * (gravity.x - this.filter.x);
    this.filter.y += alpha * (gravity.y - this.filter.y);
    this.filter.z += alpha * (gravity.z - this.filter.z);
    const normalize = delta => {
      const scaled = delta * this.sensitivity / 5;
      return Math.sign(scaled) * clamp((Math.abs(scaled) - 0.13) / 0.87, 0, 1);
    };
    this.x = normalize(this.filter.x - this.neutral.x);
    // Project onto the pitch tangent so portrait grips still work near vertical.
    const { y, z } = this.neutral;
    const pitchLength = Math.hypot(y, z) || 1;
    const pitch = ((y - this.filter.y) * z - (z - this.filter.z) * y) / pitchLength;
    this.z = normalize(pitch * (Math.sign(z) || 1));
    if (!this.aim && Math.hypot(this.x, this.z) > 0.03) this.angle = Math.atan2(this.z, this.x);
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
    const input = { x: this.aim ? 0 : this.x, z: this.aim ? 0 : this.z, angle: this.angle };
    if (consume) {
      for (const action of ['throw', 'catch', 'dodge']) input[action] = now - this.actions[action] <= 240;
      this.actions = {};
    }
    return input;
  }
}
