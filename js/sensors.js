// Senzory: počítání kroků (akcelerometr), GPS, tepový pás (Web Bluetooth), Wake Lock.
// Parametr ?sim=1 v adrese zapne simulaci (pro vyzkoušení na počítači).

export const SIM = new URLSearchParams(location.search).has('sim');

// ======================= KROKY =======================
export class StepCounter {
  constructor(onSteps) {
    this.onSteps = onSteps;
    this.running = false;
    this.lastEvent = 0;
    this._handler = e => this._onMotion(e);
    this.reset();
  }
  reset() {
    this.gravity = null; this.smooth = 0; this.env = 0; this.above = false;
    this.lastT = 0; this.lastStep = 0; this.streak = 0; this.pending = 0; this.confirmed = false; this.times = [];
  }
  static needsPermission() {
    return typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
  }
  static supported() { return SIM || 'DeviceMotionEvent' in window; }

  /** Musí se volat z reakce na klepnutí (kvůli iOS). */
  async start() {
    if (this.running) return true;
    if (SIM) { this._sim = setInterval(() => this.onSteps(1), 360); this.running = true; return true; }
    if (!StepCounter.supported()) return false;
    if (StepCounter.needsPermission()) {
      try { if (await DeviceMotionEvent.requestPermission() !== 'granted') return false; }
      catch { return false; }
    }
    this.reset();
    window.addEventListener('devicemotion', this._handler);
    this.running = true;
    return true;
  }
  stop() {
    clearInterval(this._sim);
    window.removeEventListener('devicemotion', this._handler);
    this.running = false;
  }
  /** Zda v posledních sekundách přišla data ze senzoru. */
  alive() { return SIM ? this.running : performance.now() - this.lastEvent < 3000; }

  cadence() {
    const now = performance.now();
    if (now - this.lastStep > 2500 || this.times.length < 4) return 0;
    const span = this.times[this.times.length - 1] - this.times[0];
    return span > 0 ? Math.round(((this.times.length - 1) / span) * 60000) : 0;
  }

  _onMotion(e) {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a || a.x == null) return;
    const t = performance.now();
    this.lastEvent = t;
    const mag = Math.hypot(a.x, a.y, a.z);
    const dt = this.lastT ? Math.min(0.2, (t - this.lastT) / 1000) : 0.016;
    this.lastT = t;
    if (this.gravity === null) this.gravity = mag;
    // dolní propust ~1 s = gravitace, zbytek je pohyb
    this.gravity += (mag - this.gravity) * (1 - Math.exp(-dt / 1.0));
    const lin = mag - this.gravity;
    this.smooth += (lin - this.smooth) * (1 - Math.exp(-dt / 0.05));
    const s = this.smooth;
    this.env = Math.max(Math.abs(s), this.env * Math.exp(-dt / 3));
    const thr = Math.max(1.1, this.env * 0.45);
    if (!this.above && s > thr) { this.above = true; this._step(t); }
    else if (this.above && s < thr * 0.3) this.above = false;
  }

  _step(t) {
    const dt = t - this.lastStep;
    if (dt < 250) return;                      // rychleji než 240 kroků/min = šum
    this.lastStep = t;
    if (dt > 2000) { this.streak = 1; this.pending = 1; this.confirmed = false; this.times = [t]; return; }
    this.times.push(t); if (this.times.length > 12) this.times.shift();
    if (this.confirmed) { this.onSteps(1); return; }
    this.streak++; this.pending++;
    // kroky se započítají až po 5 v rytmu (odfiltruje otřesy a manipulaci s telefonem)
    if (this.streak >= 5) { this.confirmed = true; this.onSteps(this.pending); this.pending = 0; }
  }
}

// ======================= GPS =======================
export class GeoTracker {
  constructor(onFix, onError) { this.onFix = onFix; this.onError = onError; this.id = null; }
  static supported() { return SIM || 'geolocation' in navigator; }
  start() {
    if (SIM) return this._startSim();
    if (!navigator.geolocation) { this.onError && this.onError({ code: 0 }); return; }
    this.id = navigator.geolocation.watchPosition(
      p => this.onFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, alt: p.coords.altitude, speed: p.coords.speed, t: p.timestamp }),
      err => this.onError && this.onError(err),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  }
  stop() {
    if (this.id !== null) navigator.geolocation.clearWatch(this.id);
    clearInterval(this._sim); this.id = null;
  }
  _startSim() {
    let lat = 50.0755, lon = 14.4378, heading = 30, alt = 240;
    this._sim = setInterval(() => {
      heading += (Math.random() - 0.5) * 25;
      const d = 3.2; // m/s
      lat += (d * Math.cos(heading * Math.PI / 180)) / 111320;
      lon += (d * Math.sin(heading * Math.PI / 180)) / (111320 * Math.cos(lat * Math.PI / 180));
      alt += (Math.random() - 0.45) * 1.5;
      this.onFix({ lat, lon, acc: 6, alt, speed: d, t: Date.now() });
    }, 1000);
  }
}

export function haversine(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ======================= TEPOVÝ PÁS =======================
export class HeartRate {
  constructor(onBpm, onState) { this.onBpm = onBpm; this.onState = onState; this.device = null; this.bpm = 0; }
  static supported() { return SIM || !!navigator.bluetooth; }
  get connected() { return SIM ? !!this._sim : !!(this.device && this.device.gatt && this.device.gatt.connected); }
  get name() { return SIM ? 'Simulovaný pás' : this.device?.name || 'Tepový pás'; }

  async connect() {
    if (SIM) {
      let b = 138;
      this._sim = setInterval(() => { b = Math.max(95, Math.min(178, b + (Math.random() - 0.4) * 4)); this._emit(Math.round(b)); }, 1000);
      this.onState && this.onState(true); return true;
    }
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    this.device = device;
    device.addEventListener('gattserverdisconnected', () => { this.bpm = 0; this.onState && this.onState(false); });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService('heart_rate');
    const ch = await service.getCharacteristic('heart_rate_measurement');
    ch.addEventListener('characteristicvaluechanged', e => {
      const v = e.target.value, flags = v.getUint8(0);
      this._emit(flags & 1 ? v.getUint16(1, true) : v.getUint8(1));
    });
    await ch.startNotifications();
    this.onState && this.onState(true);
    return true;
  }
  disconnect() {
    clearInterval(this._sim); this._sim = null;
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    this.bpm = 0; this.onState && this.onState(false);
  }
  _emit(bpm) { this.bpm = bpm; this.onBpm && this.onBpm(bpm); }
}

// ======================= WAKE LOCK =======================
let lock = null;
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen');
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* nepodporováno */ }
}
