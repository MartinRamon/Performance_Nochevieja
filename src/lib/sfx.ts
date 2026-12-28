// Motor ligero de efectos de sonido de plató con Web Audio API.
// Cero dependencias y 100 % offline; nunca suena durante un vídeo/audio de invitado.

const STORAGE_KEY = 'bingo:sfx:muted';

function readMuted(): boolean {
  try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
}

class SfxEngine {
  private ctx: AudioContext | null = null;
  muted = readMuted();

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      try { this.ctx = new Ctor(); } catch { return null; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** Desbloquea el contexto tras el primer gesto del usuario. */
  unlock() {
    this.ensure();
  }

  setMuted(v: boolean) {
    this.muted = v;
    try { localStorage.setItem(STORAGE_KEY, v ? '1' : '0'); } catch { /* opcional */ }
  }

  toggle(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.tone(660, 0.08, 'sine', 0.12);
    return this.muted;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    gain = 0.16,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Pulso de cuenta atrás (3, 2, 1). Si hay alguien «a una», añade un latido grave. */
  tick(step: number, urgent = false) {
    const base = step <= 1 ? 880 : step === 2 ? 660 : 520;
    this.tone(base, 0.09, 'triangle', 0.14);
    if (urgent) {
      this.tone(92, 0.14, 'sine', 0.22, 0, 58);
      this.tone(84, 0.16, 'sine', 0.16, 0.18, 52);
    }
  }

  /** Chasquido de taco + choque de bolas al romper el triángulo de billar. */
  breakShot() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    // Golpe seco del taco + cascada rápida de impactos de bolas
    const hits = [
      { dt: 0, f: 1650, d: 0.04, g: 0.2 },
      { dt: 0.13, f: 2150, d: 0.045, g: 0.22 },
      { dt: 0.16, f: 1850, d: 0.04, g: 0.16 },
      { dt: 0.2, f: 2400, d: 0.035, g: 0.12 },
      { dt: 0.25, f: 1700, d: 0.035, g: 0.09 },
    ];
    for (const h of hits) {
      this.tone(h.f, h.d, 'triangle', h.g, h.dt, h.f * 0.55);
      this.tone(h.f * 0.48, h.d * 1.1, 'sine', h.g * 0.65, h.dt, 240);
    }
    // Breve ráfaga de ruido filtrado para textura de impacto de marfil
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, t0 + 0.13);
    bp.Q.setValueAtTime(1.8, t0 + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t0 + 0.13);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(t0 + 0.13);
  }

  /** Salida de bola del tubo. Más brillante en números especiales. */
  pop(special = false) {
    this.tone(360, 0.14, 'sine', 0.18, 0, 740);
    this.tone(1046.5, 0.22, 'triangle', 0.12, 0.06);
    if (special) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, 0.32, 'triangle', 0.13, 0.08 + i * 0.065);
      });
    }
  }

  /** Destello breve al abrir el portal de un contenido sin audio propio (foto o cita). */
  portal() {
    this.tone(440, 0.16, 'sine', 0.08, 0, 660);
    this.tone(880, 0.22, 'triangle', 0.07, 0.04, 1046.5);
  }

  /** Destello cálido al revelar el título de un contenido. */
  reveal() {
    this.tone(587.33, 0.24, 'triangle', 0.11, 0);
    this.tone(880, 0.34, 'sine', 0.13, 0.07);
  }

  /** Aviso de plató cuando un jugador canta desde el móvil. */
  canto() {
    this.tone(783.99, 0.16, 'triangle', 0.18, 0);
    this.tone(1046.5, 0.28, 'triangle', 0.2, 0.12);
  }

  /** Fanfarria de línea. */
  linea() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.35, 'triangle', 0.18, i * 0.09);
    });
  }

  /** Gran fanfarria de bingo. */
  bingo() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1567.98];
    const times = [0, 0.09, 0.18, 0.28, 0.44, 0.54, 0.66, 0.8];
    notes.forEach((f, i) => {
      this.tone(f, i === notes.length - 1 ? 0.8 : 0.28, 'triangle', 0.18, times[i]);
      if (i === notes.length - 1) this.tone(f / 2, 0.8, 'sine', 0.14, times[i]);
    });
  }

  /** Pequeño «wah-wah» simpático para falsa alarma. */
  falsa() {
    this.tone(330, 0.22, 'sawtooth', 0.08, 0, 311);
    this.tone(293.66, 0.38, 'sawtooth', 0.08, 0.23, 240);
  }

  /** Suspenso al llegar un sobre de premio. */
  sobre() {
    this.tone(261.63, 0.35, 'sine', 0.1, 0);
    this.tone(392, 0.4, 'triangle', 0.09, 0.08);
  }

  /** Apertura del sobre de premio. */
  premio() {
    [659.25, 880, 1174.66, 1318.5].forEach((f, i) => {
      this.tone(f, 0.36, 'triangle', 0.14, i * 0.075);
    });
  }
}

export const sfx = new SfxEngine();
