export const TRACKS = [
  { id: 'day', title: 'Dreamer · 霁夜微澜', file: 'dreamer.m4a', isrc: 'USUAN1600043' },
  { id: 'night', title: 'Dream Culture · 听雨深巷', file: 'dream-culture.m4a', isrc: 'USUAN1300046' }
];

// Audio defaults to enabled when entering the courtyard; if browser autoplay blocks initial playback,
// it stays enabled and unlocks seamlessly on the first pointer/key gesture.
// Music streams locally; subtle procedural rain ambience & UI chimes share the same gain.
export class RoomAudio {
  constructor(onChange = () => {}) {
    this.onChange = onChange;
    this.enabled = true;
    this.active = false;
    this.playing = false;
    this.status = 'paused';
    this.night = true;
    this.volume = .35;
    this.selection = 'auto';
    this.channels = new Map();
    this.revision = 0;
    this.rainMix = 1;
    this._unlockCleanup = null;
    try {
      const saved = JSON.parse(localStorage.getItem('cl-pet-audio-v1'));
      if (Number.isFinite(saved?.volume)) this.volume = Math.max(0, Math.min(1, saved.volume));
      if (['auto', 'day', 'night'].includes(saved?.selection)) this.selection = saved.selection;
    } catch (_) { /* Playback does not depend on storage. */ }
  }

  _unbindUnlock() {
    if (this._unlockCleanup) {
      this._unlockCleanup();
      this._unlockCleanup = null;
    }
  }

  _bindUnlock() {
    if (this._unlockCleanup) return;
    const retry = () => {
      this._unbindUnlock();
      if (this.enabled && this.active) this.reconcile();
    };
    window.addEventListener('pointerdown', retry, { capture: true, once: true });
    window.addEventListener('keydown', retry, { capture: true, once: true });
    this._unlockCleanup = () => {
      window.removeEventListener('pointerdown', retry, { capture: true });
      window.removeEventListener('keydown', retry, { capture: true });
    };
  }

  notify() { this.onChange(this); }
  save() {
    try {
      localStorage.setItem('cl-pet-audio-v1', JSON.stringify({ volume: this.volume, selection: this.selection }));
    } catch (_) { /* Optional preferences. */ }
  }

  init() {
    if (this.context) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error('Audio unavailable');
    this.context = new Context();
    this.gain = this.context.createGain();
    this.gain.gain.value = this.volume;
    this.gain.connect(this.context.destination);

    // Subtle procedural soft rain patter loop (pink-filtered noise, zero network fetch)
    try {
      const len = this.context.sampleRate * 2;
      const buf = this.context.createBuffer(1, len, this.context.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = .997 * b0 + white * .029;
        b1 = .985 * b1 + white * .032;
        b2 = .950 * b2 + white * .048;
        data[i] = (b0 + b1 + b2 + white * .018) * .35;
      }
      const src = this.context.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = .65;
      this.rainGain = this.context.createGain();
      this.rainGain.gain.value = 0;
      src.connect(filter);
      filter.connect(this.rainGain);
      this.rainGain.connect(this.gain);
      src.start();
    } catch (_) { /* Rain ambience is optional. */ }
  }

  setEnabled(enabled) {
    if (enabled) {
      try { this.init(); } catch (_) { this.status = 'error'; this.notify(); return false; }
    }
    this.enabled = enabled;
    this.reconcile();
    return this.enabled;
  }

  toggle() { return this.setEnabled(!this.enabled); }

  setActive(active) {
    if (this.active === active) return;
    this.active = active;
    this.reconcile();
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (this.context) this.gain.gain.setTargetAtTime(this.volume, this.context.currentTime, .06);
    this.save();
    this.notify();
  }

  select(value) {
    if (!['auto', 'day', 'night'].includes(value)) return;
    this.selection = value;
    this.save();
    this.reconcile();
  }

  channel(id) {
    if (this.channels.has(id)) return this.channels.get(id);
    const track = TRACKS.find(track => track.id === id);
    const media = new Audio();
    media.preload = 'none';
    media.loop = true;
    media.src = '/audio/pet-room/' + track.file;
    const source = this.context.createMediaElementSource(media);
    const gain = this.context.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.gain);
    const channel = { media, gain, track };
    media.addEventListener('error', () => { if (this.current === channel && this.enabled) this.fail(); });
    media.addEventListener('waiting', () => {
      if (this.current === channel && this.enabled && this.active) {
        this.status = 'loading'; this.playing = false; this.notify();
      }
    });
    media.addEventListener('playing', () => {
      if (this.current === channel && this.enabled && this.active) {
        this.status = 'playing'; this.playing = true; this.notify();
      }
    });
    this.channels.set(id, channel);
    return channel;
  }

  fail() {
    this.enabled = false;
    this.reconcile();
    this.status = 'error';
    this.notify();
  }

  reconcile() {
    const revision = ++this.revision;
    if (!this.enabled || !this.active) {
      this._unbindUnlock();
      for (const channel of this.channels.values()) { channel.media.pause(); channel.stopAt = 0; }
      if (this.rainGain && this.context) {
        this.rainGain.gain.setTargetAtTime(0, this.context.currentTime, .15);
      }
      this.context?.suspend().catch(() => {});
      this.playing = false;
      this.status = this.enabled ? 'paused' : 'off';
      this.notify();
      return;
    }
    try {
      this.init();
    } catch (_) {
      this.fail();
      return;
    }
    const id = this.selection === 'auto' ? (this.night ? 'night' : 'day') : this.selection;
    const next = this.channel(id);
    if (next.media.error) next.media.load();
    this.current = next;
    this.status = 'loading';
    this.notify();
    const resume = this.context.resume(), play = next.media.play();
    Promise.all([resume, play]).then(() => {
      if (revision !== this.revision || !this.active || !this.enabled) return;
      this._unbindUnlock();
      const now = this.context.currentTime;
      for (const channel of this.channels.values()) {
        channel.gain.gain.cancelScheduledValues(now);
        channel.gain.gain.setTargetAtTime(channel === next ? 1 : 0, now, .35);
        channel.stopAt = channel === next ? 0 : now + 2;
      }
      if (this.rainGain) {
        this.rainGain.gain.setTargetAtTime(this.rainMix * .16, now, .45);
      }
      this.status = 'playing';
      this.playing = true;
      this.notify();
    }).catch(err => {
      if (revision !== this.revision || !this.active || !this.enabled) return;
      if (err?.name === 'AbortError') return;
      if (err?.name === 'NotAllowedError' || this.context?.state === 'suspended') {
        this.playing = false;
        this.status = 'paused';
        this._bindUnlock();
        this.notify();
        return;
      }
      this.fail();
    });
  }

  tone(frequency, length = .55, volume = .3) {
    if (!this.enabled || !this.active || this.context?.state !== 'running') return;
    const oscillator = this.context.createOscillator(), envelope = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(volume * .12, now + .02);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + length);
    oscillator.connect(envelope);
    envelope.connect(this.gain);
    oscillator.start(now);
    oscillator.stop(now + length + .02);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  update(night, rainMix = 1) {
    this.rainMix = rainMix;
    if (this.night !== night) {
      this.night = night;
      if (this.enabled && this.active && this.selection === 'auto') this.reconcile();
    }
    if (this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    if (this.rainGain && this.enabled && this.active) {
      this.rainGain.gain.setTargetAtTime(rainMix * .16, now, .35);
    }
    for (const channel of this.channels.values()) {
      if (channel.stopAt && now >= channel.stopAt) {
        channel.media.pause();
        channel.stopAt = 0;
      }
    }
  }
}
