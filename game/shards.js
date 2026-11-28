// Shard crystals: three on each satellite, six in the main island's shallow data vaults.
// Owns their glow, the vault conduits that break the surface, the sparkle hints and the HUD
// signal strength. Collecting all twelve wins the run.

import * as THREE from 'three';
import { makeGlowSprite } from './effects.js';

const COUNT_BLOCKS = 3;

function crystalMesh(scale = 1) {
  const group = new THREE.Group();
  const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x9ffcff });
  const glowMaterial = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.55 });
  const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), coreMaterial);
  main.scale.set(0.8 * scale, 1.9 * scale, 0.8 * scale);
  main.position.y = 0.55 * scale;
  group.add(main);

  const shardGeometry = new THREE.OctahedronGeometry(0.26, 0);
  const offsets = [
    [0.34, 0.22, 0.1, 0.7], [-0.3, 0.16, -0.2, 0.55], [0.06, 0.9, 0.32, 0.45], [-0.18, 0.62, -0.34, 0.4],
  ];
  for (const [ox, oy, oz, s] of offsets) {
    const shard = new THREE.Mesh(shardGeometry, glowMaterial);
    shard.position.set(ox * scale, oy * scale, oz * scale);
    shard.scale.set(s * scale, s * 2 * scale, s * scale);
    group.add(shard);
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62 * scale, 0.025 * scale, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  ring.rotation.x = Math.PI / 2.4;
  ring.position.y = 0.5 * scale;
  group.add(ring);

  const halo = makeGlowSprite(0x00f0ff, 2.4 * scale, 0.7);
  halo.position.y = 0.45 * scale;
  group.add(halo);
  group.userData = { main, ring, halo, scale };
  return group;
}

export class ShardSystem {
  constructor(world, scene, effects, audio) {
    this.world = world;
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.entries = [];
    this.collected = 0;
    this.sparkleTimers = new Map();
    this.sceneObjects = [];
    this.buildShards();
    this.buildConduits();
  }

  dispose() {
    for (const object of this.sceneObjects) {
      this.scene.remove(object);
      object.traverse?.((child) => {
        child.geometry?.dispose?.();
        if (child.material && child.material !== undefined) {
          child.material.map?.dispose?.();
          child.material.dispose?.();
        }
      });
    }
    this.sceneObjects.length = 0;
    this.entries.length = 0;
    this.sparkleTimers.clear();
  }

  buildShards() {
    for (const shard of this.world.shards) {
      const vault = shard.kind === 'vault';
      const scale = vault ? 0.62 : 1.15;
      const group = crystalMesh(scale);
      group.position.set(shard.x, shard.y, shard.z);
      this.scene.add(group);
      this.sceneObjects.push(group);
      const halo = group.userData.halo;
      if (vault) {
        halo.material.depthTest = false;
        halo.material.opacity = 0;
        halo.renderOrder = 8;
      }
      const entry = { shard, group, halo, vault, beacon: null, surfaceNode: null };
      if (!vault) {
        // A faint vertical beacon makes every satellite crystal readable from the main island.
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.18, 10, 8, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0x00f0ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending,
            depthWrite: false, side: THREE.DoubleSide,
          }),
        );
        beam.position.set(shard.x, shard.y + 5, shard.z);
        this.scene.add(beam);
        this.sceneObjects.push(beam);
        entry.beacon = beam;
      }
      this.entries.push(entry);
    }
  }

  buildConduits() {
    for (const vault of this.world.vaults) {
      const shard = vault.shard;
      const topY = vault.surfaceY; // surface block top
      const height = Math.max(0.8, topY - shard.y + 0.3);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, height, 6, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x00f0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
        }),
      );
      beam.position.set(shard.x, shard.y + height / 2, shard.z);
      this.scene.add(beam);
      this.sceneObjects.push(beam);

      const node = new THREE.Group();
      node.position.set(shard.x, topY + 0.02, shard.z);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.045, 6, 28),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      ring.rotation.x = Math.PI / 2;
      node.add(ring);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.02, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xffb000, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      inner.rotation.x = Math.PI / 2;
      inner.position.y = 0.01;
      node.add(inner);
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: 0xd8ffff }),
      );
      spark.position.y = 0.28;
      node.add(spark);
      const halo = makeGlowSprite(0x00f0ff, 1.8, 0.5);
      halo.position.y = 0.3;
      node.add(halo);
      this.scene.add(node);
      this.sceneObjects.push(node);

      const entry = this.entries.find((e) => e.shard === shard);
      entry.surfaceNode = node;
      entry.nodeRing = ring;
      entry.nodeSpark = spark;
      entry.conduitBeam = beam;
      this.sparkleTimers.set(shard.id, 0);
    }
  }

  vaultRemaining() {
    return this.entries.filter((entry) => entry.vault && !entry.shard.collected).length;
  }

  // 5 bars when the player is within ~8 blocks of the nearest vault shard, 1 bar past ~40.
  signalStrength(player) {
    let nearest = Infinity;
    for (const entry of this.entries) {
      if (!entry.vault || entry.shard.collected) continue;
      const shard = entry.shard;
      const distance = Math.hypot(player.x - shard.x, player.eyeY - shard.y, player.z - shard.z);
      nearest = Math.min(nearest, distance);
    }
    if (nearest === Infinity) return 0;
    if (nearest <= 8) return 5;
    if (nearest >= 40) return 1;
    return Math.max(1, Math.round(5 - ((nearest - 8) / 32) * 4));
  }

  // Count solid blocks between the eye and the shard (used for the see-through hint).
  occlusionCount(world, eye, target) {
    const dx = target.x - eye.x;
    const dy = target.y - eye.y;
    const dz = target.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    const steps = Math.ceil(distance / 0.18);
    const seen = new Set();
    let solids = 0;
    let last = '';
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = Math.floor(eye.x + dx * t);
      const y = Math.floor(eye.y + dy * t);
      const z = Math.floor(eye.z + dz * t);
      const key = `${x},${y},${z}`;
      if (key === last) continue;
      if (seen.has(key)) continue;
      last = key;
      if (world.solid(x, y, z)) {
        seen.add(key);
        solids++;
      }
    }
    return solids;
  }

  update(dt, time, player, camera, onCollect) {
    for (const entry of this.entries) {
      const shard = entry.shard;
      if (shard.collected) continue;
      const group = entry.group;
      const { main, ring, halo } = group.userData;
      main.rotation.y += dt * 0.9;
      ring.rotation.z += dt * 0.6;
      const pulse = 0.86 + Math.sin(time * 2.6 + shard.x) * 0.14;
      group.position.y = shard.y + Math.sin(time * 1.8 + shard.z) * 0.06;
      if (entry.vault) {
        const distance = Math.hypot(player.x - shard.x, player.eyeY - shard.y, player.z - shard.z);
        // The hint: a soft glow visible through at most two blocks of rock.
        if (distance < 26) {
          const solid = this.occlusionCount(this.world, { x: player.x, y: player.eyeY, z: player.z }, shard);
          if (solid <= 2) {
            halo.material.opacity = (solid === 0 ? 0.75 : 0.4) * pulse;
          } else {
            halo.material.opacity = 0;
          }
        } else {
          halo.material.opacity = 0;
        }
      } else {
        halo.material.opacity = 0.55 + Math.sin(time * 2.2) * 0.15;
        if (entry.beacon) entry.beacon.material.opacity = 0.1 + Math.sin(time * 1.7 + shard.x) * 0.04;
        entry.beacon.visible = true;
      }

      // Surface conduit node animation and sparkles.
      if (entry.surfaceNode) {
        entry.nodeRing.rotation.z += dt * 0.8;
        entry.nodeSpark.rotation.y += dt * 1.8;
        entry.nodeSpark.position.y = 0.28 + Math.sin(time * 2.4 + shard.x) * 0.08;
        const timer = (this.sparkleTimers.get(shard.id) ?? 0) + dt;
        if (timer > 0.42) {
          this.sparkleTimers.set(shard.id, 0);
          this.effects.spawn(shard.x, 1.4, shard.z, 0x00f0ff, {
            count: 1, speed: 0.25, up: 1.1, spread: 0.5, life: 1.5, gravity: -1.2,
          });
        } else {
          this.sparkleTimers.set(shard.id, timer);
        }
      }

      const reach = entry.vault ? 1.5 : 2.1;
      const vertical = Math.abs(player.eyeY - shard.y);
      const horizontal = Math.hypot(player.x - shard.x, player.z - shard.z);
      if (horizontal < reach && vertical < 2.4) {
        this.collect(entry);
        onCollect?.(shard, this.collected);
      }
    }
  }

  collect(entry) {
    entry.shard.collected = true;
    entry.group.visible = false;
    if (entry.beacon) entry.beacon.visible = false;
    if (entry.surfaceNode) entry.surfaceNode.visible = false;
    if (entry.conduitBeam) entry.conduitBeam.visible = false;
    this.collected++;
    this.effects.spawn(entry.shard.x, entry.shard.y + 0.4, entry.shard.z, 0x00f0ff, {
      count: 26, speed: 3.2, up: 2.2, spread: 0.8, life: 1.3, gravity: 3,
    });
    this.audio?.shardChime?.(this.collected);
  }
}

export { COUNT_BLOCKS };
