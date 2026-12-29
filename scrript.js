'use strict';

// ============================================================================
// HALCYON QUADRUPOLE — 2D Action-Puzzle Engine (HTML5 Canvas + Vanilla JS)
// ============================================================================

const CANVAS_W = 960;
const CANVAS_H = 600;

const COLORS = {
  bg: '#050811',
  grid: 'rgba(60, 120, 200, 0.08)',
  wall: '#1a2744',
  wallBorder: '#324b7a',
  cyan: '#00f0ff',
  magenta: '#ff2a85',
  emerald: '#00ff9d',
  amber: '#ffb800',
  danger: '#ff3b5c',
  white: '#e6f0ff',
};

// ============================================================================
// Procedural Web Audio Synthesizer (Zero External Assets)
// ============================================================================
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sfxVolume = 0.7;
    this.musicVolume = 0.35;
    this.ambienceGain = null;
    this.ambienceStarted = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (this.ctx && !this.ambienceStarted) {
      this.startOceanAmbience();
    }
  }

  startOceanAmbience() {
    this.ambienceStarted = true;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = this.muted ? 0 : this.musicVolume * 0.25;

    noise.connect(filter);
    filter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.ctx.destination);
    noise.start();
  }

  setMusicVolume(val) {
    this.musicVolume = val;
    if (this.ambienceGain) {
      this.ambienceGain.gain.value = this.muted ? 0 : this.musicVolume * 0.25;
    }
  }

  setSfxVolume(val) {
    this.sfxVolume = val;
  }

  playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    const scaledVol = Math.max(0.001, volume * this.sfxVolume);
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  buttonClick() {
    this.playTone(680, 0.06, 'sine', 0.08, 820);
  }

  polaritySwitch(isCyan) {
    this.playTone(isCyan ? 520 : 380, 0.12, 'triangle', 0.12, isCyan ? 780 : 260);
  }

  pulse() {
    this.playTone(220, 0.18, 'sine', 0.14, 640);
  }

  nodeCharge() {
    this.playTone(440, 0.25, 'sine', 0.15, 880);
  }

  portalOpen() {
    this.playTone(330, 0.35, 'triangle', 0.15, 660);
    setTimeout(() => this.playTone(660, 0.4, 'sine', 0.14, 990), 120);
  }

  hit() {
    this.playTone(150, 0.35, 'sawtooth', 0.16, 45);
  }

  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.25, 'triangle', 0.13), i * 90);
    });
  }
}

// ============================================================================
// Particle & Visual Effects System
// ============================================================================
class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
  }

  emit(x, y, color, count = 10, speed = 120) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        color,
        size: 2 + Math.random() * 2.5,
      });
    }
  }

  ring(x, y, color, maxRadius = 60) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius,
      life: 0.35,
      maxLife: 0.35,
      color,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - r.life / r.maxLife;
      r.radius = 8 + (r.maxRadius - 8) * t;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
  }

  render(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

// ============================================================================
// Geometry & Collision Helpers
// ============================================================================
function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

// ============================================================================
// Level Definitions (5 Complete Playable Chambers)
// ============================================================================
const LEVELS = [
  {
    id: 1,
    name: 'First Resonance',
    hint: 'Press E or Click a Quadrupole to focus drifting ions through the winding tube and charge both nodes.',
    reward: 'Tidepool Resonance Badge Unlocked (+100 Energy)',
    playerStart: { x: 120, y: 300 },
    portal: { x: 840, y: 300 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 460, y: 24, w: 28, h: 160 },
      { x: 460, y: 416, w: 28, h: 160 },
    ],
    gates: [],
    emitters: [
      { x: 140, y: 140, vx: 220, vy: 0, polarity: 1, interval: 2.0 },
    ],
    quadrupoles: [
      { x: 340, y: 140, angle: 0, polarity: 1, rotatable: true },
      { x: 340, y: 460, angle: Math.PI * 1.5, polarity: 1, rotatable: true },
    ],
    nodes: [
      { x: 340, y: 340, polarity: 1 },
      { x: 740, y: 460, polarity: 1 },
    ],
    tubes: [
      {
        points: [
          { x: 500, y: 460 },
          { x: 570, y: 400 },
          { x: 640, y: 460 },
          { x: 700, y: 460 },
        ],
        polarity: 1,
      },
    ],
    sentinels: [],
    hazards: [],
  },
  {
    id: 2,
    name: 'Moon-Tide Eddies',
    hint: 'Press F to alternate Friction, SPACE for Polarity, and E/Click to align Quadrupoles against receding moon-tide eddies.',
    reward: 'Moon-Tide Navigator Badge (+200 Energy)',
    playerStart: { x: 110, y: 300 },
    portal: { x: 850, y: 300 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 300, y: 24, w: 24, h: 210 },
      { x: 300, y: 366, w: 24, h: 210 },
      { x: 640, y: 24, w: 24, h: 210 },
      { x: 640, y: 366, w: 24, h: 210 },
    ],
    gates: [
      { x: 300, y: 234, w: 24, h: 132, polarity: 1 },  // Cyan gate
      { x: 640, y: 234, w: 24, h: 132, polarity: -1 }, // Magenta gate
    ],
    emitters: [
      { x: 480, y: 90, vx: 0, vy: 230, polarity: 1, interval: 2.0 },
    ],
    quadrupoles: [
      { x: 480, y: 280, angle: 0, polarity: 1, rotatable: true },
      { x: 190, y: 280, angle: Math.PI / 2, polarity: 1, rotatable: true },
      { x: 760, y: 280, angle: Math.PI, polarity: -1, rotatable: true },
    ],
    nodes: [
      { x: 190, y: 120, polarity: 1 },
      { x: 760, y: 480, polarity: -1 },
      { x: 480, y: 500, polarity: 1 },
    ],
    tubes: [
      {
        points: [
          { x: 360, y: 460 },
          { x: 420, y: 380 },
          { x: 540, y: 380 },
          { x: 600, y: 460 },
          { x: 700, y: 480 },
        ],
        polarity: 1,
      },
    ],
    sentinels: [
      { x: 480, y: 180, vx: 110, vy: 0, minX: 350, maxX: 610, minY: 180, maxY: 180 },
    ],
    hazards: [],
  },
  {
    id: 3,
    name: 'Crossfire Chamber',
    hint: 'Coordinate 4 Quadrupoles to route dual ion streams through interconnected winding tubes while dodging eddies.',
    reward: 'Crossfire Resonance Badge (+300 Energy)',
    playerStart: { x: 100, y: 500 },
    portal: { x: 860, y: 100 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 240, y: 180, w: 24, h: 240 },
      { x: 700, y: 180, w: 24, h: 240 },
    ],
    gates: [
      { x: 470, y: 24, w: 24, h: 156, polarity: -1 },
      { x: 470, y: 420, w: 24, h: 156, polarity: 1 },
    ],
    emitters: [
      { x: 120, y: 100, vx: 240, vy: 0, polarity: 1, interval: 2.1 },
      { x: 840, y: 500, vx: -240, vy: 0, polarity: -1, interval: 2.3 },
    ],
    quadrupoles: [
      { x: 360, y: 100, angle: 0, polarity: 1, rotatable: true },
      { x: 360, y: 480, angle: Math.PI / 2, polarity: 1, rotatable: true },
      { x: 600, y: 100, angle: Math.PI, polarity: -1, rotatable: true },
      { x: 600, y: 480, angle: Math.PI * 1.5, polarity: -1, rotatable: true },
    ],
    nodes: [
      { x: 580, y: 300, polarity: 1 },
      { x: 820, y: 400, polarity: -1 },
      { x: 140, y: 300, polarity: 1 },
    ],
    sentinels: [
      { x: 480, y: 220, vx: 140, vy: 0, minX: 290, maxX: 670, minY: 220, maxY: 220 },
      { x: 480, y: 380, vx: -140, vy: 0, minX: 290, maxX: 670, minY: 380, maxY: 380 },
    ],
    hazards: [
      { x: 460, y: 280, w: 40, h: 40 },
    ],
    tubes: [
      {
        points: [
          { x: 360, y: 200 },
          { x: 420, y: 250 },
          { x: 520, y: 250 },
          { x: 560, y: 300 },
        ],
        polarity: 1,
      },
      {
        points: [
          { x: 600, y: 400 },
          { x: 660, y: 350 },
          { x: 760, y: 350 },
          { x: 800, y: 400 },
        ],
        polarity: -1,
      },
    ],
  },
  {
    id: 4,
    name: 'Quadrupole Cascade',
    hint: 'Time your room transitions through polarity gates, dodge stronger moon-tide eddies, and chain 4 Quadrupoles.',
    reward: 'Abyssal Cascade Badge (+400 Energy)',
    playerStart: { x: 100, y: 300 },
    portal: { x: 860, y: 300 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 420, y: 180, w: 120, h: 240 },
    ],
    gates: [
      { x: 740, y: 24, w: 24, h: 200, polarity: 1 },
      { x: 740, y: 376, w: 24, h: 200, polarity: -1 },
    ],
    emitters: [
      { x: 120, y: 100, vx: 250, vy: 0, polarity: 1, interval: 1.9 },
    ],
    quadrupoles: [
      { x: 300, y: 100, angle: 0, polarity: 1, rotatable: true },
      { x: 300, y: 500, angle: 0, polarity: 1, rotatable: true },
      { x: 640, y: 500, angle: 0, polarity: 1, rotatable: true },
      { x: 640, y: 180, angle: Math.PI / 2, polarity: -1, rotatable: true },
    ],
    nodes: [
      { x: 640, y: 100, polarity: 1 },
      { x: 840, y: 120, polarity: 1 },
      { x: 840, y: 480, polarity: -1 },
    ],
    tubes: [
      {
        points: [
          { x: 340, y: 480 },
          { x: 480, y: 520 },
          { x: 600, y: 480 },
        ],
        polarity: 1,
      },
      {
        points: [
          { x: 680, y: 140 },
          { x: 760, y: 100 },
          { x: 820, y: 120 },
        ],
        polarity: 1,
      },
    ],
    sentinels: [
      { x: 200, y: 200, vx: 0, vy: 155, minX: 200, maxX: 200, minY: 140, maxY: 460 },
      { x: 600, y: 340, vx: 0, vy: -155, minX: 600, maxX: 600, minY: 140, maxY: 460 },
    ],
    hazards: [
      { x: 420, y: 24, w: 120, h: 18 },
      { x: 420, y: 558, w: 120, h: 18 },
    ],
  },
  {
    id: 5,
    name: 'Halcyon Core',
    hint: 'Final Chamber: Coordinate all 4 Quadrupoles, winding tubes, polarity gates, and friction states to stabilize the Core!',
    reward: 'Halcyon Core Master Badge (+500 Energy)',
    playerStart: { x: 480, y: 300 },
    portal: { x: 480, y: 76 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 220, y: 220, w: 24, h: 160 },
      { x: 716, y: 220, w: 24, h: 160 },
    ],
    gates: [
      { x: 380, y: 140, w: 200, h: 20, polarity: 1 },
      { x: 380, y: 440, w: 200, h: 20, polarity: -1 },
    ],
    emitters: [
      { x: 100, y: 100, vx: 260, vy: 0, polarity: 1, interval: 1.8 },
      { x: 860, y: 500, vx: -260, vy: 0, polarity: -1, interval: 1.8 },
    ],
    quadrupoles: [
      { x: 300, y: 100, angle: 0, polarity: 1, rotatable: true },
      { x: 660, y: 500, angle: 0, polarity: -1, rotatable: true },
      { x: 120, y: 480, angle: 0, polarity: 1, rotatable: true },
      { x: 840, y: 120, angle: 0, polarity: -1, rotatable: true },
    ],
    nodes: [
      { x: 120, y: 300, polarity: 1 },
      { x: 840, y: 300, polarity: -1 },
      { x: 300, y: 500, polarity: 1 },
      { x: 660, y: 100, polarity: -1 },
    ],
    tubes: [
      {
        points: [
          { x: 160, y: 480 },
          { x: 220, y: 520 },
          { x: 280, y: 500 },
        ],
        polarity: 1,
      },
      {
        points: [
          { x: 800, y: 120 },
          { x: 740, y: 80 },
          { x: 680, y: 100 },
        ],
        polarity: -1,
      },
    ],
    sentinels: [
      { x: 300, y: 240, vx: 165, vy: 0, minX: 280, maxX: 680, minY: 240, maxY: 240 },
      { x: 660, y: 360, vx: -165, vy: 0, minX: 280, maxX: 680, minY: 360, maxY: 360 },
    ],
    hazards: [
      { x: 24, y: 24, w: 18, h: 552 },
      { x: 918, y: 24, w: 18, h: 552 },
    ],
  },
  {
    id: 6,
    name: 'Abyssal Trench',
    hint: 'Navigate the vertical trench, route ions through 3 winding tubes, and avoid vertical eddies.',
    reward: 'Abyssal Trench Explorer (+600 Energy)',
    playerStart: { x: 100, y: 300 },
    portal: { x: 860, y: 300 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 280, y: 24, w: 24, h: 200 },
      { x: 280, y: 376, w: 24, h: 200 },
      { x: 656, y: 24, w: 24, h: 200 },
      { x: 656, y: 376, w: 24, h: 200 },
    ],
    gates: [
      { x: 280, y: 224, w: 24, h: 152, polarity: 1 },
      { x: 656, y: 224, w: 24, h: 152, polarity: -1 },
    ],
    emitters: [
      { x: 120, y: 100, vx: 250, vy: 0, polarity: 1, interval: 1.9 },
      { x: 840, y: 500, vx: -250, vy: 0, polarity: -1, interval: 1.9 },
    ],
    quadrupoles: [
      { x: 220, y: 100, angle: 0, polarity: 1, rotatable: true },
      { x: 480, y: 120, angle: Math.PI / 2, polarity: 1, rotatable: true },
      { x: 480, y: 480, angle: Math.PI * 1.5, polarity: -1, rotatable: true },
      { x: 740, y: 500, angle: Math.PI, polarity: -1, rotatable: true },
    ],
    nodes: [
      { x: 480, y: 260, polarity: 1 },
      { x: 480, y: 340, polarity: -1 },
      { x: 180, y: 480, polarity: 1 },
      { x: 780, y: 120, polarity: -1 },
    ],
    tubes: [
      {
        points: [
          { x: 360, y: 140 },
          { x: 420, y: 200 },
          { x: 460, y: 250 },
        ],
        polarity: 1,
      },
      {
        points: [
          { x: 600, y: 460 },
          { x: 540, y: 400 },
          { x: 500, y: 350 },
        ],
        polarity: -1,
      },
    ],
    sentinels: [
      { x: 380, y: 160, vx: 0, vy: 175, minX: 380, maxX: 380, minY: 100, maxY: 500 },
      { x: 580, y: 440, vx: 0, vy: -175, minX: 580, maxX: 580, minY: 100, maxY: 500 },
    ],
    hazards: [],
  },
  {
    id: 7,
    name: 'Biolume Nexus',
    hint: 'Master Chamber: Align all 4 Quadrupoles and dodge 3 high-speed eddies to awaken the Biolume Nexus!',
    reward: 'Biolume Nexus Grandmaster (+1000 Energy)',
    playerStart: { x: 480, y: 300 },
    portal: { x: 480, y: 520 },
    walls: [
      { x: 0, y: 0, w: 960, h: 24 },
      { x: 0, y: 576, w: 960, h: 24 },
      { x: 0, y: 0, w: 24, h: 600 },
      { x: 936, y: 0, w: 24, h: 600 },
      { x: 340, y: 200, w: 24, h: 200 },
      { x: 596, y: 200, w: 24, h: 200 },
    ],
    gates: [
      { x: 364, y: 200, w: 232, h: 20, polarity: 1 },
      { x: 364, y: 380, w: 232, h: 20, polarity: -1 },
    ],
    emitters: [
      { x: 100, y: 120, vx: 270, vy: 0, polarity: 1, interval: 1.7 },
      { x: 860, y: 480, vx: -270, vy: 0, polarity: -1, interval: 1.7 },
    ],
    quadrupoles: [
      { x: 260, y: 120, angle: 0, polarity: 1, rotatable: true },
      { x: 700, y: 480, angle: Math.PI, polarity: -1, rotatable: true },
      { x: 260, y: 480, angle: Math.PI * 1.5, polarity: 1, rotatable: true },
      { x: 700, y: 120, angle: Math.PI / 2, polarity: -1, rotatable: true },
    ],
    nodes: [
      { x: 120, y: 300, polarity: 1 },
      { x: 840, y: 300, polarity: -1 },
      { x: 480, y: 100, polarity: 1 },
      { x: 480, y: 440, polarity: -1 },
    ],
    tubes: [
      {
        points: [
          { x: 200, y: 160 },
          { x: 140, y: 220 },
          { x: 120, y: 270 },
        ],
        polarity: 1,
      },
      {
        points: [
          { x: 760, y: 440 },
          { x: 820, y: 380 },
          { x: 840, y: 330 },
        ],
        polarity: -1,
      },
    ],
    sentinels: [
      { x: 200, y: 240, vx: 185, vy: 0, minX: 140, maxX: 320, minY: 240, maxY: 240 },
      { x: 760, y: 360, vx: -185, vy: 0, minX: 640, maxX: 820, minY: 360, maxY: 360 },
      { x: 480, y: 160, vx: 150, vy: 0, minX: 360, maxX: 600, minY: 160, maxY: 160 },
    ],
    hazards: [
      { x: 24, y: 24, w: 912, h: 16 },
    ],
  },
];

// ============================================================================
// Sheltered Cove Tidepool Environment (Optimized Offscreen Cache + Live FX)
// ============================================================================
class UnderwaterBackground {
  constructor() {
    this.time = 0;
    this.bubbles = Array.from({ length: 45 }, () => this.createBubble(true));
    this.plankton = Array.from({ length: 34 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      r: 1.2 + Math.random() * 2.0,
      vx: (Math.random() - 0.5) * 14,
      vy: -4 - Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      hue: Math.random() > 0.35 ? '20, 241, 217' : '0, 210, 255',
    }));

    // Pre-render static cove rocks, coral, and winding tubes to an offscreen canvas
    this.staticLayer = document.createElement('canvas');
    this.staticLayer.width = CANVAS_W;
    this.staticLayer.height = CANVAS_H;
    this.buildStaticLayer(this.staticLayer.getContext('2d'));
  }

  buildStaticLayer(ctx) {
    // 1. Deep cove seawater gradient
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#073454');
    grad.addColorStop(0.45, '#041d34');
    grad.addColorStop(1, '#020b16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // 2. Winding bioluminescent tubes in the background
    ctx.save();
    ctx.lineCap = 'round';
    const tubes = [
      { pts: [[0, 440], [180, 390], [340, 470], [560, 410], [780, 460], [960, 420]], w: 14, col: 'rgba(20, 241, 217, 0.14)' },
      { pts: [[0, 180], [140, 230], [290, 160], [490, 220], [710, 150], [960, 200]], w: 10, col: 'rgba(0, 210, 255, 0.12)' },
    ];
    for (const t of tubes) {
      ctx.strokeStyle = t.col;
      ctx.lineWidth = t.w;
      ctx.beginPath();
      ctx.moveTo(t.pts[0][0], t.pts[0][1]);
      for (let i = 1; i < t.pts.length - 1; i++) {
        const xc = (t.pts[i][0] + t.pts[i + 1][0]) / 2;
        const yc = (t.pts[i][1] + t.pts[i + 1][1]) / 2;
        ctx.quadraticCurveTo(t.pts[i][0], t.pts[i][1], xc, yc);
      }
      ctx.stroke();

      // Inner tube highlight
      ctx.strokeStyle = 'rgba(166, 255, 246, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    // 3. Sheltered cove underwater rocks (back & front silhouettes)
    ctx.fillStyle = '#031324';
    ctx.beginPath();
    ctx.moveTo(0, CANVAS_H);
    ctx.lineTo(0, 490);
    ctx.quadraticCurveTo(120, 440, 240, 505);
    ctx.quadraticCurveTo(380, 550, 510, 485);
    ctx.quadraticCurveTo(680, 430, 820, 500);
    ctx.quadraticCurveTo(900, 530, CANVAS_W, 475);
    ctx.lineTo(CANVAS_W, CANVAS_H);
    ctx.closePath();
    ctx.fill();

    // Foreground rock ledges
    ctx.fillStyle = '#020c18';
    ctx.beginPath();
    ctx.moveTo(0, CANVAS_H);
    ctx.lineTo(0, 540);
    ctx.quadraticCurveTo(160, 515, 310, 555);
    ctx.quadraticCurveTo(490, 585, 670, 535);
    ctx.quadraticCurveTo(840, 500, CANVAS_W, 545);
    ctx.lineTo(CANVAS_W, CANVAS_H);
    ctx.closePath();
    ctx.fill();

    // 4. Coral clusters along the seabed
    const corals = [
      { x: 95, y: 525, h: 42, col: '#ff4d8d' },
      { x: 120, y: 530, h: 30, col: '#14f1d9' },
      { x: 265, y: 545, h: 36, col: '#ffb800' },
      { x: 690, y: 530, h: 44, col: '#14f1d9' },
      { x: 720, y: 535, h: 32, col: '#ff4d8d' },
      { x: 865, y: 520, h: 38, col: '#00d2ff' },
    ];
    for (const c of corals) {
      ctx.strokeStyle = c.col;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.quadraticCurveTo(c.x - 10, c.y - c.h * 0.6, c.x - 14, c.y - c.h);
      ctx.moveTo(c.x, c.y - c.h * 0.35);
      ctx.quadraticCurveTo(c.x + 12, c.y - c.h * 0.7, c.x + 10, c.y - c.h * 0.95);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  createBubble(randomY = false) {
    return {
      x: Math.random() * CANVAS_W,
      y: randomY ? Math.random() * CANVAS_H : CANVAS_H + 20,
      r: 2 + Math.random() * 6.5,
      speed: 22 + Math.random() * 48,
      sway: 0.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.2 + Math.random() * 0.38,
    };
  }

  update(dt) {
    this.time += dt;
    for (const b of this.bubbles) {
      b.y -= b.speed * dt;
      b.x += Math.sin(this.time * b.sway + b.phase) * 12 * dt;
      if (b.y < -20) {
        Object.assign(b, this.createBubble(false));
      }
    }
    for (const p of this.plankton) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -10) p.y = CANVAS_H + 10;
      if (p.x < -10) p.x = CANVAS_W + 10;
      if (p.x > CANVAS_W + 10) p.x = -10;
    }
  }

  render(ctx, causticsEnabled = true) {
    // Blit pre-rendered static cove rocks, coral, and winding tubes
    ctx.drawImage(this.staticLayer, 0, 0);

    if (!causticsEnabled) return;

    // Animated seawater surface shimmer
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= CANVAS_W; x += 24) {
      const y = 14 + Math.sin(x * 0.02 + this.time * 1.8) * 4;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Volumetric light rays from the ocean surface
    for (let i = 0; i < 5; i++) {
      const baseX = 110 + i * 195 + Math.sin(this.time * 0.4 + i) * 35;
      const rayGrad = ctx.createLinearGradient(baseX, 0, baseX + 90, CANVAS_H * 0.85);
      rayGrad.addColorStop(0, 'rgba(20, 241, 217, 0.11)');
      rayGrad.addColorStop(1, 'rgba(20, 241, 217, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(baseX - 30, 0);
      ctx.lineTo(baseX + 45, 0);
      ctx.lineTo(baseX + 170, CANVAS_H * 0.9);
      ctx.lineTo(baseX + 10, CANVAS_H * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Glowing bioluminescent particles
    for (const p of this.plankton) {
      const pulse = 0.35 + 0.4 * Math.sin(this.time * 2.2 + p.phase);
      ctx.fillStyle = `rgba(${p.hue}, ${pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising bubbles with specular highlight
    for (const b of this.bubbles) {
      ctx.strokeStyle = `rgba(166, 255, 246, ${b.alpha})`;
      ctx.fillStyle = `rgba(0, 210, 255, ${b.alpha * 0.22})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

// ============================================================================
// Main Game Controller
// ============================================================================
class HalcyonGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.sfx = new SoundFX();
    this.fx = new ParticleSystem();
    this.underwater = new UnderwaterBackground();
    this.causticsEnabled = true;

    this.state = 'MENU'; // MENU, PLAYING, PAUSED, WIN, GAMEOVER
    this.currentLevelIdx = 0;
    this.elapsedTime = 0;
    this.score = 0;
    this.keys = {};
    this.frictionMode = 'ZERO'; // 'ZERO' (smooth glide) or 'HIGH' (slow damped)
    this.mouse = { x: 0, y: 0, hoveredQuad: null };

    this.player = {
      x: 100,
      y: 300,
      vx: 0,
      vy: 0,
      radius: 14,
      polarity: 1, // 1 = North (Cyan), -1 = South (Magenta)
      speed: 280,
    };

    this.orbs = [];
    this.quadrupoles = [];
    this.nodes = [];
    this.emitters = [];
    this.sentinels = [];
    this.portalOpen = false;

    this.bindUI();
    this.bindInput();
    this.loadProgress();
    this.buildLevelGrid();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  bindUI() {
    const showOverlay = (id) => {
      document.querySelectorAll('.overlay').forEach((el) => el.classList.remove('active'));
      if (id) document.getElementById(id).classList.add('active');
    };
    this.showOverlay = showOverlay;

    document.getElementById('btn-play').onclick = () => this.startLevel(0);
    document.getElementById('btn-levels').onclick = () => showOverlay('overlay-levels');
    document.getElementById('btn-instructions').onclick = () => {
      this.returnToState = 'MENU';
      showOverlay('overlay-instructions');
    };
    document.getElementById('btn-settings').onclick = () => {
      this.settingsReturnOverlay = 'overlay-start';
      showOverlay('overlay-settings');
    };
    document.getElementById('btn-pause-settings').onclick = () => {
      this.settingsReturnOverlay = 'overlay-pause';
      showOverlay('overlay-settings');
    };
    document.getElementById('btn-back-start').onclick = () => showOverlay('overlay-start');
    document.getElementById('btn-back-instructions').onclick = () => {
      if (this.returnToState === 'PLAYING') {
        this.state = 'PLAYING';
        showOverlay(null);
      } else {
        showOverlay('overlay-start');
      }
    };
    document.getElementById('btn-back-settings').onclick = () => showOverlay(this.settingsReturnOverlay || 'overlay-start');

    const soundCheckbox = document.getElementById('setting-sound');
    soundCheckbox.onchange = (e) => {
      this.sfx.muted = !e.target.checked;
      this.sfx.setMusicVolume(this.sfx.musicVolume);
      document.getElementById('btn-mute').textContent = this.sfx.muted ? '🔇' : '🔊';
    };

    const musicSlider = document.getElementById('setting-music-vol');
    if (musicSlider) {
      musicSlider.oninput = (e) => this.sfx.setMusicVolume(parseFloat(e.target.value));
    }

    const sfxSlider = document.getElementById('setting-sfx-vol');
    if (sfxSlider) {
      sfxSlider.oninput = (e) => this.sfx.setSfxVolume(parseFloat(e.target.value));
    }

    document.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => this.sfx.buttonClick());
    });

    const causticsCheckbox = document.getElementById('setting-caustics');
    causticsCheckbox.onchange = (e) => {
      this.causticsEnabled = e.target.checked;
    };
    document.getElementById('btn-resume').onclick = () => this.togglePause();
    document.getElementById('btn-pause-restart').onclick = () => this.startLevel(this.currentLevelIdx);
    document.getElementById('btn-pause-menu').onclick = () => {
      this.state = 'MENU';
      showOverlay('overlay-start');
    };
    document.getElementById('btn-next-level').onclick = () => {
      if (this.currentLevelIdx + 1 < LEVELS.length) {
        this.startLevel(this.currentLevelIdx + 1);
      } else {
        this.state = 'MENU';
        showOverlay('overlay-start');
      }
    };
    document.getElementById('btn-win-menu').onclick = () => {
      this.state = 'MENU';
      showOverlay('overlay-start');
    };
    document.getElementById('btn-retry').onclick = () => this.startLevel(this.currentLevelIdx);
    document.getElementById('btn-go-menu').onclick = () => {
      this.state = 'MENU';
      showOverlay('overlay-start');
    };

    document.getElementById('btn-restart').onclick = () => {
      if (this.state === 'PLAYING' || this.state === 'PAUSED') {
        this.startLevel(this.currentLevelIdx);
      }
    };
    document.getElementById('btn-pause').onclick = () => this.togglePause();
    document.getElementById('btn-fullscreen').onclick = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };
    document.getElementById('btn-help').onclick = () => {
      if (this.state === 'PLAYING') {
        this.returnToState = 'PLAYING';
        this.state = 'PAUSED';
        showOverlay('overlay-instructions');
      } else if (this.state === 'MENU') {
        this.returnToState = 'MENU';
        showOverlay('overlay-instructions');
      }
    };
    document.getElementById('btn-mute').onclick = (e) => {
      this.sfx.muted = !this.sfx.muted;
      e.currentTarget.textContent = this.sfx.muted ? '🔇' : '🔊';
    };
  }

  loadProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem('halcyon_progress') || '{}');
      this.unlockedIdx = typeof saved.unlockedIdx === 'number' ? saved.unlockedIdx : 0;
      this.completedIds = new Set(Array.isArray(saved.completedIds) ? saved.completedIds : []);
    } catch {
      this.unlockedIdx = 0;
      this.completedIds = new Set();
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(
        'halcyon_progress',
        JSON.stringify({
          unlockedIdx: this.unlockedIdx,
          completedIds: Array.from(this.completedIds),
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  buildLevelGrid() {
    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    const difficulties = ['Intro', 'Easy', 'Medium', 'Hard', 'Expert', 'Master', 'Grandmaster'];
    LEVELS.forEach((lvl, idx) => {
      const locked = idx > this.unlockedIdx;
      const completed = this.completedIds.has(lvl.id);
      const diff = difficulties[idx] || 'Challenge';
      const btn = document.createElement('button');
      btn.className = `level-btn${locked ? ' locked' : ''}${completed ? ' completed' : ''}`;
      btn.disabled = locked;
      const statusText = locked ? '🔒 Locked' : completed ? '✓ Cleared' : '▶ Ready';
      btn.innerHTML = `
        <span class="lvl-num">0${lvl.id}</span>
        <span class="lvl-name">${lvl.name}</span>
        <span class="lvl-diff">${diff}</span>
        <span class="lvl-status">${statusText}</span>
      `;
      btn.onclick = () => {
        if (!locked) this.startLevel(idx);
      };
      grid.appendChild(btn);
    });
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys[code]) {
        this.keys[code] = true;
        this.onKeyPress(code);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // Mouse Controls: Hover highlight, Left-Click to operate Quadrupole, Right-Click to switch polarity
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
      this.mouse.y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;

      if (this.state === 'PLAYING') {
        this.mouse.hoveredQuad = this.quadrupoles.find(
          (q) => q.rotatable && dist(this.mouse.x, this.mouse.y, q.x, q.y) < 32
        ) || null;
        this.canvas.style.cursor = this.mouse.hoveredQuad ? 'pointer' : 'crosshair';
      } else {
        this.mouse.hoveredQuad = null;
        this.canvas.style.cursor = 'default';
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'PLAYING') return;
      if (e.button === 0) {
        if (this.mouse.hoveredQuad) {
          this.operateQuadrupole(this.mouse.hoveredQuad);
        } else {
          this.fx.ring(this.mouse.x, this.mouse.y, 'rgba(20, 241, 217, 0.45)', 28);
        }
      } else if (e.button === 2) {
        this.switchPolarity();
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Touch support for tablets & mobile devices
    this.canvas.addEventListener('touchstart', (e) => {
      if (this.state !== 'PLAYING' || e.touches.length === 0) return;
      const touch = e.touches[0];
      const rect = this.canvas.getBoundingClientRect();
      const tx = ((touch.clientX - rect.left) / rect.width) * CANVAS_W;
      const ty = ((touch.clientY - rect.top) / rect.height) * CANVAS_H;
      const tappedQuad = this.quadrupoles.find(
        (q) => q.rotatable && dist(tx, ty, q.x, q.y) < 36
      );
      if (tappedQuad) {
        this.operateQuadrupole(tappedQuad);
      } else {
        this.fx.ring(tx, ty, 'rgba(20, 241, 217, 0.45)', 28);
      }
    }, { passive: true });
  }

  onKeyPress(code) {
    if (code === 'KeyP' || code === 'Escape') {
      if (this.state === 'PLAYING' || this.state === 'PAUSED') this.togglePause();
      return;
    }
    if (code === 'KeyR' && (this.state === 'PLAYING' || this.state === 'PAUSED')) {
      this.startLevel(this.currentLevelIdx);
      return;
    }
    if (code === 'KeyM') {
      this.sfx.muted = !this.sfx.muted;
      document.getElementById('btn-mute').textContent = this.sfx.muted ? '🔇' : '🔊';
      return;
    }

    if (this.state !== 'PLAYING') return;

    if (code === 'Space') {
      this.switchPolarity();
    }

    if (code === 'KeyF') {
      this.toggleFriction();
    }

    if (code === 'KeyE') {
      this.pulseNearestQuadrupole();
    }
  }

  toggleFriction() {
    this.frictionMode = this.frictionMode === 'ZERO' ? 'HIGH' : 'ZERO';
    const isZero = this.frictionMode === 'ZERO';
    this.sfx.playTone(isZero ? 620 : 280, 0.14, 'sine', 0.11, isZero ? 840 : 190);
    this.fx.ring(this.player.x, this.player.y, isZero ? COLORS.cyan : COLORS.amber, 42);
    this.updateHUD();
  }

  switchPolarity() {
    this.player.polarity *= -1;
    const isCyan = this.player.polarity === 1;
    this.sfx.polaritySwitch(isCyan);
    this.fx.ring(this.player.x, this.player.y, isCyan ? COLORS.cyan : COLORS.magenta, 45);
    this.updateHUD();
  }

  operateQuadrupole(q) {
    if (!q || !q.rotatable) return;
    // Rotate active 4-pole field clockwise
    q.angle = (q.angle + Math.PI / 2) % (Math.PI * 2);
    const last = q.poles.pop();
    q.poles.unshift(last);
    q.pulseAnim = 1.0;
    this.sfx.pulse();
    this.fx.ring(q.x, q.y, COLORS.amber, 58);
    this.fx.emit(q.x, q.y, COLORS.amber, 14, 110);
  }

  pulseNearestQuadrupole() {
    let closest = null;
    let bestDist = 85;
    for (const q of this.quadrupoles) {
      const d = dist(this.player.x, this.player.y, q.x, q.y);
      if (d < bestDist) {
        bestDist = d;
        closest = q;
      }
    }
    if (closest) {
      this.operateQuadrupole(closest);
    }
  }

  togglePause() {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.showOverlay('overlay-pause');
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.showOverlay(null);
    }
  }

  startLevel(idx) {
    this.currentLevelIdx = idx;
    const lvl = LEVELS[idx];
    this.elapsedTime = 0;
    this.score = 0;
    this.frictionMode = 'ZERO';
    this.portalOpen = false;
    this.orbs = [];
    this.fx = new ParticleSystem();

    this.player.x = lvl.playerStart.x;
    this.player.y = lvl.playerStart.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.polarity = 1;

    this.quadrupoles = lvl.quadrupoles.map((q) => {
      const dirIdx = Math.round(((q.angle || 0) / (Math.PI / 2)) % 4);
      const poles = [false, false, false, false];
      poles[dirIdx] = true;
      return { ...q, poles, pulseAnim: 0 };
    });
    this.nodes = lvl.nodes.map((n) => ({ ...n, active: false }));
    this.emitters = lvl.emitters.map((em) => ({ ...em, timer: 0.4 }));
    this.sentinels = lvl.sentinels.map((s) => ({ ...s, radius: 14 }));
    this.tubes = (lvl.tubes || []).map((t) => ({ ...t, energyPulse: 0 }));

    this.state = 'PLAYING';
    this.showOverlay(null);
    this.updateHUD();
  }

  updateHUD() {
    const lvl = LEVELS[this.currentLevelIdx];
    document.getElementById('hud-level').textContent = `0${lvl.id} / 0${LEVELS.length}`;

    const polEl = document.getElementById('hud-polarity');
    if (this.player.polarity === 1) {
      polEl.textContent = 'NORTH (+)';
      polEl.className = 'hud-value polarity-cyan';
    } else {
      polEl.textContent = 'SOUTH (-)';
      polEl.className = 'hud-value polarity-magenta';
    }

    const fricEl = document.getElementById('hud-friction');
    if (fricEl) {
      if (this.frictionMode === 'ZERO') {
        fricEl.textContent = 'ZERO';
        fricEl.className = 'hud-value polarity-cyan';
      } else {
        fricEl.textContent = 'HIGH';
        fricEl.style.color = COLORS.amber;
      }
    }

    const activeCount = this.nodes.filter((n) => n.active).length;
    document.getElementById('hud-nodes').textContent = `${activeCount} / ${this.nodes.length}`;

    const polesEl = document.getElementById('hud-poles');
    if (polesEl) {
      const activePoles = this.quadrupoles.reduce((sum, q) => sum + q.poles.filter(Boolean).length, 0);
      polesEl.textContent = `${activePoles} ACTIVE`;
    }

    const ionsEl = document.getElementById('hud-ions');
    if (ionsEl) {
      const focusedIons = this.orbs.filter((o) => o.focused).length;
      ionsEl.textContent = `${this.orbs.length} (${focusedIons} FOC)`;
    }

    const scoreEl = document.getElementById('hud-score');
    if (scoreEl) scoreEl.textContent = String(this.score).padStart(4, '0');

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    document.getElementById('hud-time').textContent = `${mins}:${secs}`;
  }

  loop(now) {
    const dt = Math.min(0.033, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.state === 'PLAYING') {
      this.update(dt);
    } else if (this.state === 'MENU') {
      this.underwater.update(dt);
    }
    this.render();

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    this.elapsedTime += dt;
    this.updateHUD();
    this.fx.update(dt);

    const lvl = LEVELS[this.currentLevelIdx];

    // 1. Player Movement
    let ax = 0;
    let ay = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) ay -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) ay += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ax -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ax += 1;

    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      ax /= len;
      ay /= len;
    }

    if (this.frictionMode === 'HIGH') {
      // High-friction: slower, heavily damped movement
      this.player.vx = ax * 185;
      this.player.vy = ay * 185;
    } else {
      // Zero-friction: smooth momentum-based glide
      const accel = 820;
      this.player.vx += ax * accel * dt;
      this.player.vy += ay * accel * dt;
      this.player.vx *= 0.985;
      this.player.vy *= 0.985;
      const spd = Math.hypot(this.player.vx, this.player.vy);
      if (spd > 340) {
        this.player.vx = (this.player.vx / spd) * 340;
        this.player.vy = (this.player.vy / spd) * 340;
      }
    }

    const obstacles = [
      ...lvl.walls,
      ...lvl.gates.filter((g) => g.polarity !== this.player.polarity),
    ];

    // Move X
    this.player.x += this.player.vx * dt;
    for (const obs of obstacles) {
      if (circleRectCollide(this.player.x, this.player.y, this.player.radius, obs.x, obs.y, obs.w, obs.h)) {
        this.player.x -= this.player.vx * dt;
        break;
      }
    }

    // Move Y
    this.player.y += this.player.vy * dt;
    for (const obs of obstacles) {
      if (circleRectCollide(this.player.x, this.player.y, this.player.radius, obs.x, obs.y, obs.w, obs.h)) {
        this.player.y -= this.player.vy * dt;
        break;
      }
    }

    // Strict canvas movement boundaries
    this.player.x = Math.max(this.player.radius, Math.min(CANVAS_W - this.player.radius, this.player.x));
    this.player.y = Math.max(this.player.radius, Math.min(CANVAS_H - this.player.radius, this.player.y));

    // 1b. Animate Quadrupole pole transitions & Tube energy pulses
    for (const q of this.quadrupoles) {
      if (q.pulseAnim > 0) q.pulseAnim = Math.max(0, q.pulseAnim - dt * 3);
    }
    for (const t of this.tubes) {
      if (t.energyPulse > 0) t.energyPulse = Math.max(0, t.energyPulse - dt * 1.8);
    }

    // 2. Emitters spawn Energy Orbs
    for (const em of this.emitters) {
      em.timer -= dt;
      if (em.timer <= 0) {
        em.timer = em.interval;
        this.orbs.push({
          x: em.x,
          y: em.y,
          vx: em.vx,
          vy: em.vy,
          polarity: em.polarity,
          radius: 7,
          life: 6.0,
          lastQuad: null,
          focused: false,
          phase: Math.random() * Math.PI * 2,
          trail: [],
        });
      }
    }

    // 3. Update Drifting Ions (Energy Orbs)
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.trail.push({ x: orb.x, y: orb.y });
      if (orb.trail.length > 8) orb.trail.shift();

      // Tube travel mode
      if (orb.inTube) {
        const pts = orb.inTube.points;
        const p0 = pts[orb.tubeSeg];
        const p1 = pts[orb.tubeSeg + 1];
        const segLen = dist(p0.x, p0.y, p1.x, p1.y) || 1;
        orb.tubeT += (280 * dt) / segLen;
        orb.inTube.energyPulse = 1.0;

        if (orb.tubeT >= 1) {
          orb.tubeSeg += 1;
          orb.tubeT = 0;
          if (orb.tubeSeg >= pts.length - 1) {
            // Exit tube
            const lastA = pts[pts.length - 2];
            const lastB = pts[pts.length - 1];
            const ang = Math.atan2(lastB.y - lastA.y, lastB.x - lastA.x);
            const spd = Math.hypot(orb.vx, orb.vy) || 240;
            orb.x = lastB.x;
            orb.y = lastB.y;
            orb.vx = Math.cos(ang) * spd;
            orb.vy = Math.sin(ang) * spd;
            orb.inTube = null;
            orb.focused = true;
            this.score += 50; // Route completion bonus
            this.fx.ring(lastB.x, lastB.y, COLORS.emerald, 38);
            this.fx.emit(lastB.x, lastB.y, COLORS.cyan, 10, 90);
          }
        } else {
          orb.x = p0.x + (p1.x - p0.x) * orb.tubeT;
          orb.y = p0.y + (p1.y - p0.y) * orb.tubeT;
        }
        continue;
      }

      // Check Tube entry points
      for (const tube of this.tubes) {
        const entry = tube.points[0];
        if (dist(orb.x, orb.y, entry.x, entry.y) < 22) {
          orb.inTube = tube;
          orb.tubeSeg = 0;
          orb.tubeT = 0;
          tube.energyPulse = 1.0;
          this.fx.ring(entry.x, entry.y, COLORS.cyan, 32);
          break;
        }
      }
      if (orb.inTube) continue;

      orb.phase += dt * 4.5;
      const drift = Math.sin(orb.phase) * 14;
      const speed = Math.hypot(orb.vx, orb.vy) || 1;
      const nx = -orb.vy / speed;
      const ny = orb.vx / speed;

      orb.x += (orb.vx + nx * drift) * dt;
      orb.y += (orb.vy + ny * drift) * dt;
      orb.life -= dt;

      // Receding moon-tide eddy influence on unfocused ions
      for (const s of this.sentinels) {
        const d = dist(orb.x, orb.y, s.x, s.y);
        if (d < 55 && d > 1) {
          const pull = (1 - d / 55) * 140 * dt;
          orb.vx += ((orb.y - s.y) / d) * pull;
          orb.vy -= ((orb.x - s.x) / d) * pull;
        }
      }

      if (Math.random() < 0.25) {
        this.fx.emit(orb.x, orb.y, orb.focused ? COLORS.emerald : COLORS.cyan, 1, 25);
      }

      if (orb.life <= 0) {
        this.orbs.splice(i, 1);
        continue;
      }

      // Wall collision
      let hitWall = false;
      for (const w of lvl.walls) {
        if (circleRectCollide(orb.x, orb.y, orb.radius, w.x, w.y, w.w, w.h)) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        this.fx.emit(orb.x, orb.y, orb.polarity === 1 ? COLORS.cyan : COLORS.magenta, 6, 80);
        this.orbs.splice(i, 1);
        continue;
      }

      // Quadrupole deflection & focusing
      for (const q of this.quadrupoles) {
        if (orb.lastQuad !== q && dist(orb.x, orb.y, q.x, q.y) < 24) {
          orb.lastQuad = q;
          if (!orb.focused) this.score += 25; // Ion focus bonus
          orb.focused = true;
          const speed = Math.hypot(orb.vx, orb.vy);
          orb.x = q.x;
          orb.y = q.y;
          orb.vx = Math.cos(q.angle + Math.PI / 2) * speed;
          orb.vy = Math.sin(q.angle + Math.PI / 2) * speed;
          this.fx.ring(q.x, q.y, COLORS.emerald, 36);
          this.fx.emit(q.x, q.y, COLORS.amber, 8, 75);
        }
      }

      // Receiver Node activation
      for (const node of this.nodes) {
        if (!node.active && dist(orb.x, orb.y, node.x, node.y) < 24) {
          node.active = true;
          this.score += 100; // Node charge bonus
          this.sfx.nodeCharge();
          this.fx.ring(node.x, node.y, COLORS.emerald, 60);
          this.fx.emit(node.x, node.y, COLORS.emerald, 16, 130);
          this.orbs.splice(i, 1);

          if (this.nodes.every((n) => n.active) && !this.portalOpen) {
            this.portalOpen = true;
            this.sfx.portalOpen();
            this.fx.ring(lvl.portal.x, lvl.portal.y, COLORS.emerald, 90);
          }
          break;
        }
      }
    }

    // 4. Sentinels & Hazards
    for (const s of this.sentinels) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < s.minX || s.x > s.maxX) s.vx *= -1;
      if (s.y < s.minY || s.y > s.maxY) s.vy *= -1;

      if (dist(this.player.x, this.player.y, s.x, s.y) < this.player.radius + s.radius) {
        this.triggerGameOver();
        return;
      }
    }

    for (const h of lvl.hazards) {
      if (circleRectCollide(this.player.x, this.player.y, this.player.radius, h.x, h.y, h.w, h.h)) {
        this.triggerGameOver();
        return;
      }
    }

    // 5. Exit Portal Check
    if (this.portalOpen && dist(this.player.x, this.player.y, lvl.portal.x, lvl.portal.y) < 28) {
      this.triggerWin();
    }
  }

  triggerGameOver() {
    this.state = 'GAMEOVER';
    this.sfx.hit();
    this.fx.emit(this.player.x, this.player.y, COLORS.danger, 24, 180);
    this.showOverlay('overlay-gameover');
  }

  triggerWin() {
    this.state = 'WIN';
    this.sfx.win();
    const timeBonus = Math.max(50, Math.round(500 - this.elapsedTime * 5));
    this.score += timeBonus;
    this.updateHUD();
    const lvl = LEVELS[this.currentLevelIdx];
    this.completedIds.add(lvl.id);
    if (this.currentLevelIdx + 1 > this.unlockedIdx && this.currentLevelIdx + 1 < LEVELS.length) {
      this.unlockedIdx = this.currentLevelIdx + 1;
    }
    this.saveProgress();
    this.buildLevelGrid();
    const isFinal = this.currentLevelIdx === LEVELS.length - 1;
    document.getElementById('win-title').textContent = isFinal
      ? 'HALCYON CORE STABILIZED!'
      : `CHAMBER 0${lvl.id} CLEARED`;
    const rewardText = lvl.reward ? ` • ${lvl.reward}` : '';
    document.getElementById('win-stats').textContent = `Time: ${document.getElementById('hud-time').textContent} • Score: ${this.score} — ${lvl.name}${rewardText}`;
    document.getElementById('btn-next-level').textContent = isFinal ? 'PLAY AGAIN' : 'NEXT CHAMBER';
    this.showOverlay('overlay-win');
  }

  render() {
    const ctx = this.ctx;
    if (this.state === 'MENU') {
      this.underwater.render(ctx, this.causticsEnabled);
      return;
    }

    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle background grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= CANVAS_W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_H);
      ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
      ctx.stroke();
    }

    const lvl = LEVELS[this.currentLevelIdx];

    // Winding Tubes (glowing outlines + entry/exit + energy pulse)
    for (const tube of this.tubes) {
      const pts = tube.points;
      if (pts.length < 2) continue;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer glowing outline
      ctx.strokeStyle = tube.energyPulse > 0 ? COLORS.emerald : 'rgba(20, 241, 217, 0.45)';
      ctx.shadowColor = tube.energyPulse > 0 ? COLORS.emerald : COLORS.cyan;
      ctx.shadowBlur = 10 + tube.energyPulse * 14;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();

      // Inner translucent channel
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(4, 25, 47, 0.85)';
      ctx.lineWidth = 11;
      ctx.stroke();

      // Entry point ring
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, 13, 0, Math.PI * 2);
      ctx.stroke();

      // Exit point ring
      const last = pts[pts.length - 1];
      ctx.strokeStyle = COLORS.emerald;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Walls
    for (const w of lvl.walls) {
      ctx.fillStyle = COLORS.wall;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = COLORS.wallBorder;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    // Polarity Gates
    for (const g of lvl.gates) {
      const col = g.polarity === 1 ? COLORS.cyan : COLORS.magenta;
      const passable = g.polarity === this.player.polarity;
      ctx.save();
      ctx.globalAlpha = passable ? 0.25 : 0.85;
      ctx.fillStyle = col;
      ctx.fillRect(g.x, g.y, g.w, g.h);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.strokeRect(g.x, g.y, g.w, g.h);
      ctx.restore();
    }

    // Hazards
    for (const h of lvl.hazards) {
      ctx.fillStyle = 'rgba(255, 59, 92, 0.35)';
      ctx.fillRect(h.x, h.y, h.w, h.h);
      ctx.strokeStyle = COLORS.danger;
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.w, h.h);
    }

    // Exit Portal
    const pCol = this.portalOpen ? COLORS.emerald : '#3a4b6e';
    ctx.save();
    ctx.strokeStyle = pCol;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(lvl.portal.x, lvl.portal.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    if (this.portalOpen) {
      ctx.fillStyle = 'rgba(0, 255, 157, 0.18)';
      ctx.fill();
    }
    ctx.restore();

    // Emitters
    for (const em of this.emitters) {
      const col = em.polarity === 1 ? COLORS.cyan : COLORS.magenta;
      ctx.fillStyle = '#121c33';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(em.x, em.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Quadrupoles (4-pole tidepool-eddy rigs with independently controlled poles)
    const poleOffsets = [
      { dx: 0, dy: 20 },   // South / Down (angle 0)
      { dx: -20, dy: 0 },  // West / Left (angle PI/2)
      { dx: 0, dy: -20 },  // North / Up (angle PI)
      { dx: 20, dy: 0 },   // East / Right (angle 3PI/2)
    ];

    for (const q of this.quadrupoles) {
      const inRange = dist(this.player.x, this.player.y, q.x, q.y) < 85;
      const isHovered = this.mouse.hoveredQuad === q;

      if (inRange || isHovered) {
        ctx.save();
        ctx.strokeStyle = isHovered ? COLORS.cyan : 'rgba(255, 184, 0, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(q.x, q.y, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Central core ring + animated rotating field arc
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 241, 217, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 16 + q.pulseAnim * 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 184, 0, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const fieldRot = performance.now() * 0.002;
      ctx.arc(q.x, q.y, 24, fieldRot, fieldRot + Math.PI * 0.75);
      ctx.stroke();

      // 4 independent poles around the unit
      for (let i = 0; i < 4; i++) {
        const px = q.x + poleOffsets[i].dx;
        const py = q.y + poleOffsets[i].dy;
        const active = q.poles[i];

        ctx.beginPath();
        ctx.arc(px, py, active ? 6.5 : 4.5, 0, Math.PI * 2);
        if (active) {
          ctx.fillStyle = COLORS.amber;
          ctx.shadowColor = COLORS.amber;
          ctx.shadowBlur = 12;
        } else {
          ctx.fillStyle = '#273a5e';
          ctx.shadowBlur = 0;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    // Receiver Nodes
    for (const n of this.nodes) {
      const col = n.active ? COLORS.emerald : '#4a5c80';
      ctx.fillStyle = n.active ? 'rgba(0, 255, 157, 0.25)' : 'rgba(20, 30, 50, 0.8)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Drifting Ions (Energy Orbs) with motion trails & focus halo
    for (const orb of this.orbs) {
      const col = orb.polarity === 1 ? COLORS.cyan : COLORS.magenta;

      // Motion trail
      for (let t = 0; t < orb.trail.length; t++) {
        const pt = orb.trail[t];
        const alpha = ((t + 1) / orb.trail.length) * 0.35;
        ctx.fillStyle = orb.polarity === 1 ? `rgba(0, 240, 255, ${alpha})` : `rgba(255, 42, 133, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, orb.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Focus indicator halo
      if (orb.focused) {
        ctx.strokeStyle = COLORS.emerald;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.radius + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Receding Moon-Tide Eddies (swirling vortex + outer warning ring)
    const nowSec = performance.now() * 0.004;
    for (const s of this.sentinels) {
      ctx.save();
      // Outer influence warning ring
      ctx.strokeStyle = 'rgba(255, 71, 111, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating vortex arms
      ctx.translate(s.x, s.y);
      ctx.rotate(nowSec);
      ctx.strokeStyle = COLORS.danger;
      ctx.lineWidth = 2.5;
      for (let a = 0; a < 3; a++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(6, 0, 10, 0, Math.PI * 1.1);
        ctx.stroke();
      }

      // Inner core
      ctx.fillStyle = COLORS.danger;
      ctx.shadowColor = COLORS.danger;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // Player Probe + Friction state visual indicator
    const playerCol = this.player.polarity === 1 ? COLORS.cyan : COLORS.magenta;
    ctx.strokeStyle = this.frictionMode === 'ZERO' ? 'rgba(20, 241, 217, 0.45)' : 'rgba(255, 184, 0, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.player.x, this.player.y, this.player.radius + 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = playerCol;
    ctx.shadowColor = playerCol;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(this.player.x, this.player.y, this.player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.player.x, this.player.y, this.player.radius - 4, 0, Math.PI * 2);
    ctx.stroke();

    // Particles
    this.fx.render(ctx);

    // Level Hint Banner
    if (this.state === 'PLAYING' && lvl.hint) {
      ctx.fillStyle = 'rgba(230, 240, 255, 0.72)';
      ctx.font = '13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lvl.hint, CANVAS_W / 2, CANVAS_H - 34);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new HalcyonGame();
});
