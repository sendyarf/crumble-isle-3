// The twist: island edges crumble into the void. Edge blocks enter a 2.5 s warning state, then
// detach as tumbling glowing debris. Ticks accelerate over the run, and anchors freeze and repair
// the ground inside their radius.

import * as THREE from 'three';
import { parseKey, worldKey, VOID_FLOOR } from './world.js';
import { blockSwatch, BLOCK, BLOCKS } from './blocks.js';

export const WARNING_SECONDS = 2.5;
export const RUN_SECONDS = 360;

export class CrumbleSystem {
  constructor(world, scene, effects, audio) {
    this.world = world;
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.warnings = new Map();      // key -> seconds remaining
    this.debris = [];
    this.tickTimer = 0;
    this.elapsed = 0;
    this.nextTickIn = 1.2;
    this.dirty = false;
    this.detachedCount = 0;
    this.random = Math.random;
    this.debrisMaterials = new Map();
  }

  reset() {
    this.warnings.clear();
    for (const piece of this.debris) {
      this.scene.remove(piece.mesh);
      piece.mesh.geometry.dispose();
    }
    this.debris.length = 0;
    this.tickTimer = 0;
    this.elapsed = 0;
    this.nextTickIn = 1.2;
    this.detachedCount = 0;
    this.dirty = true;
  }

  isWarning(key) {
    return this.warnings.has(key);
  }

  warningAt(x, y, z) {
    return this.warnings.has(worldKey(x, y, z));
  }

  // Interval shrinks from 1.2 s to ~0.4 s across the 360 s run.
  currentInterval() {
    const t = Math.min(1, this.elapsed / RUN_SECONDS);
    return 1.2 * Math.pow(1 / 3, t);
  }

  blocksPerTick() {
    const t = Math.min(1, this.elapsed / RUN_SECONDS);
    return Math.min(4, 1 + Math.floor(t * 2.4) + (Math.random() < 0.35 ? 1 : 0));
  }

  markWarning(x, y, z) {
    const key = worldKey(x, y, z);
    if (this.warnings.has(key) || this.world.isProtected(x, y, z)) return;
    // Player-built Carbon Tile bridges resist the decay about 2.4x longer than natural rock.
    const id = this.world.get(x, y, z);
    const duration = id === BLOCK.CARBON_TILE ? WARNING_SECONDS * 2.4 : WARNING_SECONDS;
    this.warnings.set(key, duration);
    this.dirty = true;
    this.effects.spawn(x + 0.5, y + 0.8, z + 0.5, 0xffb000, { count: 2, speed: 0.5, up: 1, spread: 0.7, life: 0.8, gravity: -1 });
  }

  // Pick exposed rim blocks that no anchor covers.
  chooseEdgeBlock(anchors) {
    const candidates = this.world.exposedEdgeBlocks().filter((block) => {
      const key = worldKey(block.x, block.y, block.z);
      if (this.warnings.has(key)) return false;
      if (anchors && anchors.protects(block.x, block.y, block.z)) return false;
      return true;
    });
    if (!candidates.length) return null;
    // Prefer the outer rim of the main island and the satellites over deep underside blocks.
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 12; i++) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      const score = pick.y * 0.5 + Math.random() * 3;
      if (score > bestScore) {
        bestScore = score;
        best = pick;
      }
    }
    return best;
  }

  update(dt, anchors, onDetach) {
    this.elapsed = Math.min(RUN_SECONDS, this.elapsed + dt);
    this.tickTimer += dt;
    const interval = this.currentInterval();

    if (this.tickTimer >= interval) {
      this.tickTimer = 0;
      const amount = this.blocksPerTick();
      for (let i = 0; i < amount; i++) {
        const block = this.chooseEdgeBlock(anchors);
        if (block) this.markWarning(block.x, block.y, block.z);
      }
    }

    for (const [key, time] of [...this.warnings]) {
      const remaining = time - dt;
      if (remaining <= 0) {
        this.warnings.delete(key);
        const { x, y, z } = parseKey(key);
        const id = this.world.get(x, y, z);
        if (id && !this.world.isProtected(x, y, z)) {
          this.spawnDebris(x, y, z, id);
          this.world.remove(x, y, z);
          this.detachedCount++;
          this.effects.spawn(x + 0.5, y + 0.5, z + 0.5, 0xffb000, {
            count: 14, speed: 2.6, up: 1.4, spread: 1, life: 1.2, gravity: 7,
          });
          onDetach?.(x, y, z, id);
          this.audio?.crumbleBreak?.(x, y, z);
        }
        this.dirty = true;
      } else {
        this.warnings.set(key, remaining);
      }
    }

    this.updateDebris(dt);
  }

  spawnDebris(x, y, z, id) {
    const def = BLOCKS[id];
    const tile = def ? def.tile : 'basalt_rock';
    let material = this.debrisMaterials.get(tile);
    if (!material) {
      const texture = new THREE.CanvasTexture(blockSwatch(tile, 32));
      texture.magFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      material = new THREE.MeshBasicMaterial({ map: texture });
      this.debrisMaterials.set(tile, material);
    }
    const geometry = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(mesh);
    this.debris.push({
      mesh,
      vy: -0.6 - Math.random() * 1.2,
      vx: (Math.random() - 0.5) * 1.2,
      vz: (Math.random() - 0.5) * 1.2,
      spin: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4),
      trail: 0,
      glowUntil: 1.8,
      age: 0,
    });
  }

  updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const piece = this.debris[i];
      piece.age += dt;
      piece.vy -= 12 * dt;
      piece.mesh.position.x += piece.vx * dt;
      piece.mesh.position.y += piece.vy * dt;
      piece.mesh.position.z += piece.vz * dt;
      piece.mesh.rotation.x += piece.spin.x * dt;
      piece.mesh.rotation.y += piece.spin.y * dt;
      piece.mesh.rotation.z += piece.spin.z * dt;
      piece.trail += dt;
      if (piece.trail > 0.06) {
        piece.trail = 0;
        const p = piece.mesh.position;
        this.effects.spawn(p.x, p.y, p.z, 0xffb000, {
          count: 1, speed: 0.4, up: 0.2, spread: 0.35, life: 0.55, gravity: -1,
        });
      }
      if (piece.mesh.position.y < VOID_FLOOR - 6) {
        this.scene.remove(piece.mesh);
        piece.mesh.geometry.dispose();
        this.debris.splice(i, 1);
      }
    }
  }

  // Used by anchors: cancel warnings and repair removed blocks in a radius.
  clearWarningsNear(x, y, z, radius) {
    let cleared = 0;
    for (const key of [...this.warnings.keys()]) {
      const p = parseKey(key);
      if (Math.hypot(p.x - x, p.z - z) <= radius && Math.abs(p.y - y) <= 8) {
        this.warnings.delete(key);
        cleared++;
      }
    }
    if (cleared) this.dirty = true;
    return cleared;
  }

  warningCountNear(point, radius) {
    let count = 0;
    for (const key of this.warnings.keys()) {
      const p = parseKey(key);
      if (Math.hypot(p.x + 0.5 - point.x, p.y - point.y, p.z + 0.5 - point.z) <= radius) count++;
    }
    return count;
  }
}
