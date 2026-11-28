// Anchor Pylons: cyan beacons that project a stabilization ring, freeze the crumble inside it and
// rebuild the island's original blocks in that radius. The player chooses which ground survives.

import * as THREE from 'three';
import { makeGlowSprite } from './effects.js';
import { parseKey, worldKey } from './world.js';

export const ANCHOR_RADIUS = 5;

export class AnchorSystem {
  constructor(scene, effects, audio) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.pylons = [];
    this.regenerateTimer = 0;
  }

  reset() {
    for (const pylon of this.pylons) this.scene.remove(pylon.group);
    this.pylons.length = 0;
    this.regenerateTimer = 0;
  }

  count() {
    return this.pylons.length;
  }

  protects(x, y, z) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    for (const pylon of this.pylons) {
      if (Math.hypot(cx - pylon.cx, cz - pylon.cz) <= ANCHOR_RADIUS + 0.2 && Math.abs(y - pylon.y) <= 10) return true;
    }
    return false;
  }

  place(x, y, z, world) {
    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.5, 0.18, 6),
      new THREE.MeshBasicMaterial({ color: 0x27333f }),
    );
    base.position.y = 0.09;
    group.add(base);

    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.19, 2.4, 6),
      new THREE.MeshBasicMaterial({ color: 0x142029 }),
    );
    column.position.y = 1.2;
    group.add(column);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshBasicMaterial({ color: 0x9ffcff }),
    );
    core.position.y = 2.65;
    core.scale.set(1, 1.7, 1);
    group.add(core);

    const halo = makeGlowSprite(0x00f0ff, 3.2, 0.85);
    halo.position.y = 2.6;
    group.add(halo);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.2, 6, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    beam.position.y = 5.2;
    group.add(beam);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x00f0ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(ANCHOR_RADIUS - 0.35, ANCHOR_RADIUS, 72), ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    group.add(ring);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.18, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffb000, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.14;
    group.add(innerRing);

    const ticks = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.02, 0.55),
        new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xffb000 : 0x9ffcff, transparent: true, opacity: 0.8 }),
      );
      const angle = (i / 16) * Math.PI * 2;
      tick.position.set(Math.cos(angle) * (ANCHOR_RADIUS - 0.6), 0.14, Math.sin(angle) * (ANCHOR_RADIUS - 0.6));
      tick.rotation.y = -angle;
      ticks.add(tick);
    }
    group.add(ticks);

    this.scene.add(group);

    // Precompute the original blocks this anchor will keep rebuilding.
    const patch = [];
    for (const [key, id] of world.original) {
      const p = parseKey(key);
      if (Math.hypot(p.x + 0.5 - (x + 0.5), p.z + 0.5 - (z + 0.5)) <= ANCHOR_RADIUS && Math.abs(p.y - y) <= 9) {
        patch.push({ key, x: p.x, y: p.y, z: p.z, id });
      }
    }

    this.pylons.push({
      x, y, z, cx: x + 0.5, cz: z + 0.5, group, ring, innerRing, ticks, core, halo, patch,
      ringMaterial,
    });
    this.audio?.anchorPulse?.();
    this.effects.spawn(x + 0.5, y + 1, z + 0.5, 0x00f0ff, {
      count: 34, speed: 5.5, up: 1.6, spread: 0.5, life: 1.4, gravity: 2,
    });
  }

  // Freeze, repair and push the edge back inside the ring.
  update(dt, time, world, crumble, player) {
    for (const pylon of this.pylons) {
      pylon.ring.rotation.z += dt * 0.25;
      pylon.ticks.rotation.y -= dt * 0.35;
      pylon.innerRing.rotation.z -= dt * 0.6;
      pylon.core.rotation.y += dt * 1.1;
      const pulse = 0.42 + Math.sin(time * 2.2) * 0.12;
      pylon.ringMaterial.opacity = pulse;
      pylon.halo.material.opacity = 0.7 + Math.sin(time * 3) * 0.12;
    }

    this.regenerateTimer += dt;
    if (this.regenerateTimer < 1.2) return false;
    this.regenerateTimer = 0;
    let changed = false;
    for (const pylon of this.pylons) {
      for (const block of pylon.patch) {
        if (world.blocks.has(block.key)) continue;
        if (player && Math.abs(block.x + 0.5 - player.x) < 0.6 && Math.abs(block.z + 0.5 - player.z) < 0.6
          && block.y >= Math.floor(player.y) && block.y <= Math.floor(player.y + 1.8)) continue;
        world.set(block.x, block.y, block.z, block.id);
        changed = true;
        this.effects.spawn(block.x + 0.5, block.y + 0.9, block.z + 0.5, 0x00f0ff, {
          count: 2, speed: 0.4, up: 1.2, spread: 0.6, life: 0.9, gravity: -0.5,
        });
      }
      if (crumble.clearWarningsNear(pylon.x, pylon.y, pylon.z, ANCHOR_RADIUS)) changed = true;
    }
    if (changed) this.effects.spawn(this.pylons[0]?.cx ?? 0, this.pylons[0]?.y ?? 0, this.pylons[0]?.cz ?? 0, 0x00f0ff, { count: 0 });
    return changed;
  }

  // Is this cell a legal spot for a pylon? Empty, with solid ground below, not inside the player.
  static canPlace(world, player, x, y, z) {
    if (world.solid(x, y, z)) return false;
    if (!world.solid(x, y - 1, z)) return false;
    if (world.isProtected(x, y, z)) return false;
    return !player.intersectsBlock(x, y, z);
  }
}
