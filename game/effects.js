// Small additive particle field and glow sprites shared by shards, anchors, mining and crumble.

import * as THREE from 'three';

let sparkTexture = null;
let glowTexture = null;

export function sparkSprite() {
  if (sparkTexture) return sparkTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(180,255,255,0.9)');
  gradient.addColorStop(1, 'rgba(0,240,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  sparkTexture = new THREE.CanvasTexture(canvas);
  sparkTexture.colorSpace = THREE.SRGBColorSpace;
  return sparkTexture;
}

export function glowSpriteTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(220,255,255,0.95)');
  gradient.addColorStop(0.2, 'rgba(0,240,255,0.65)');
  gradient.addColorStop(0.55, 'rgba(0,190,220,0.18)');
  gradient.addColorStop(1, 'rgba(0,120,180,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

export function makeGlowSprite(color = 0x00f0ff, scale = 2, opacity = 0.8) {
  const material = new THREE.SpriteMaterial({
    map: glowSpriteTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

const MAX_PARTICLES = 700;

export class ParticleField {
  constructor(scene) {
    this.count = MAX_PARTICLES;
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.velocities = new Float32Array(MAX_PARTICLES * 3);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    this.gravity = new Float32Array(MAX_PARTICLES);
    this.cursor = 0;
    this.active = 0;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry = geometry;
    this.material = new THREE.PointsMaterial({
      size: 0.16,
      map: sparkSprite(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < MAX_PARTICLES; i++) this.positions[i * 3 + 1] = -9999;
  }

  spawn(x, y, z, color, options = {}) {
    const {
      count = 8, speed = 2.2, up = 1.5, spread = 1, life = 0.9, gravity = 9,
    } = options;
    for (let n = 0; n < count; n++) {
      const index = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      const i3 = index * 3;
      this.positions[i3] = x + (Math.random() - 0.5) * spread;
      this.positions[i3 + 1] = y + (Math.random() - 0.5) * spread;
      this.positions[i3 + 2] = z + (Math.random() - 0.5) * spread;
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * speed;
      this.velocities[i3] = Math.cos(angle) * radius;
      this.velocities[i3 + 1] = up * (0.4 + Math.random() * 0.9);
      this.velocities[i3 + 2] = Math.sin(angle) * radius;
      const c = new THREE.Color(color);
      const tint = 0.7 + Math.random() * 0.5;
      this.colors[i3] = c.r * tint;
      this.colors[i3 + 1] = c.g * tint;
      this.colors[i3 + 2] = c.b * tint;
      this.life[index] = life * (0.6 + Math.random() * 0.8);
      this.maxLife[index] = this.life[index];
      this.gravity[index] = gravity;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      alive++;
      this.life[i] -= dt;
      const i3 = i * 3;
      this.velocities[i3 + 1] -= this.gravity[i] * dt;
      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
      const fade = Math.max(0, this.life[i] / Math.max(0.001, this.maxLife[i]));
      const c = this.colors;
      // Fade toward black rather than deleting, so bursts thin out smoothly.
      if (fade < 0.35) {
        c[i3] *= 0.96;
        c[i3 + 1] *= 0.96;
        c[i3 + 2] *= 0.96;
      }
      if (this.life[i] <= 0) this.positions[i3 + 1] = -9999;
    }
    this.active = alive;
    if (alive > 0) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }
}
