export function sensorPacket(id, { x = 0, y = 0, z = 9.81, spin = 0, timestamp = 0 } = {}) {
  return {
    source: 'comote', api: 'v3', id: String(id),
    accelerometer: { x, y, z, timestamp, frequency: 50 },
    gyroscope: { x: 0, y: 0, z: spin, timestamp, frequency: 50 },
  };
}
