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

// Decorative patrol drones: four tiny rotor craft circling the isles with blinking cyan/amber
// nav lights. Scene-only, so they never touch the voxel map, collision, HUD or gameplay.
// Geometry and materials are created once and shared; update() allocates nothing.
const DRONE_ORBITS = [
  { cx: 0, cz: 0, radius: 18.5, height: 7.0, speed: 0.17, phase: 0.6, bob: 0.8 },
  { cx: 0, cz: 0, radius: 24, height: 13.5, speed: -0.12, phase: 2.5, bob: 1.1 },
  { cx: -28, cz: -23, radius: 10.5, height: 14.5, speed: 0.21, phase: 4.0, bob: 0.7 },
  { cx: 27, cz: 20, radius: 11.5, height: -1.0, speed: 0.18, phase: 5.2, bob: 0.9 },
];

export class PatrolDrones {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.bodyGeometry = new THREE.BoxGeometry(0.62, 0.26, 0.78);
    this.bellyGeometry = new THREE.BoxGeometry(0.4, 0.05, 0.5);
    this.rotorGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.035, 16);
    this.lightGeometry = new THREE.BoxGeometry(0.14, 0.09, 0.14);
    this.bodyMaterial = new THREE.MeshBasicMaterial({ color: 0x1a2530 });
    this.trimMaterial = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    this.rotorMaterial = new THREE.MeshBasicMaterial({
      color: 0x9ffcff, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });

    this.drones = DRONE_ORBITS.map((orbit) => {
      const drone = new THREE.Group();
      drone.add(new THREE.Mesh(this.bodyGeometry, this.bodyMaterial));
      const belly = new THREE.Mesh(this.bellyGeometry, this.trimMaterial);
      belly.position.y = -0.14;
      drone.add(belly);
      const rotor = new THREE.Mesh(this.rotorGeometry, this.rotorMaterial);
      rotor.position.y = 0.17;
      drone.add(rotor);
      const lightMaterial = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
      const light = new THREE.Mesh(this.lightGeometry, lightMaterial);
      light.position.set(0, 0.05, 0.45);
      drone.add(light);
      const glow = makeGlowSprite(0x00f0ff, 1.5, 0.7);
      glow.position.copy(light.position);
      drone.add(glow);
      this.group.add(drone);
      return { drone, rotor, lightMaterial, glow, ...orbit };
    });
  }

  update(dt, time) {
    for (const drone of this.drones) {
      const angle = drone.phase + time * drone.speed;
      drone.drone.position.set(
        drone.cx + Math.cos(angle) * drone.radius,
        drone.height + Math.sin(time * 0.6 + drone.phase) * drone.bob,
        drone.cz + Math.sin(angle) * drone.radius,
      );
      drone.drone.rotation.y = -angle;
      drone.rotor.rotation.y += dt * 24;
      const blink = Math.sin(time * 2.6 + drone.phase * 3) > 0;
      drone.lightMaterial.color.setHex(blink ? 0x00f0ff : 0xffb000);
      drone.glow.material.color.setHex(blink ? 0x00f0ff : 0xffb000);
      drone.glow.material.opacity = blink ? 0.75 : 0.3;
    }
  }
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
