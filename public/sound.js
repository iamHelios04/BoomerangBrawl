export class Sound {
  enabled = true;
  context = null;

  unlock() {
    if (!this.enabled) return;
    try {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      this.context ??= new Context();
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
    } catch {}
  }

  play(event) {
    if (!this.enabled || this.context?.state !== 'running') return;
    const tones = {
      throw: [360, 100, 0.15, 'triangle'], bounce: [260, 340, 0.07, 'sine'],
      hit: [140, 48, 0.22, 'triangle'], dodge: [220, 80, 0.1, 'sine'],
      catch: [500, 850, 0.14, 'sine'], steal: [600, 1000, 0.19, 'triangle'],
      start: [340, 660, 0.22, 'triangle'], overtime: [230, 440, 0.2, 'triangle'],
    };
    if (event === 'win') {
      [392, 494, 587, 784].forEach((note, i) => this.tone(note, note, 0.27, 'triangle', i * 0.11));
    } else if (tones[event]) this.tone(...tones[event]);
  }

  tone(from, to, duration, shape, delay = 0) {
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = shape;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
  }
}
