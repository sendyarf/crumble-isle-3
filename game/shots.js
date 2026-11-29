// Staged but honest screenshot scenes behind ?shot=start|play|anchor|climax (and ?shot=end).
// Each scene arranges real blocks, warnings, anchors and counters, then the normal renderer draws it.

import { BLOCK } from './blocks.js';
import { worldKey } from './world.js';

function findSolidNear(world, x, y, z, radius = 3) {
  for (let r = 0; r <= radius; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = 0; dy >= -2; dy--) {
          if (world.solid(x + dx, y + dy, z + dz)) return { x: x + dx, y: y + dy, z: z + dz };
        }
      }
    }
  }
  return null;
}

function clearTree(world, x, z, height = 6) {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let y = 1; y <= height; y++) world.remove(x + dx, y, z + dz);
    }
  }
}

// Mark real exposed edge blocks near a point as crumbling, returning where they are.
function markEdgeNear(game, px, pz, count, minDistanceFrom) {
  const world = game.world;
  const candidates = world.exposedEdgeBlocks()
    .filter((block) => {
      if (game.crumble.warnings.has(block.key)) return false;
      if (block.y < -1) return false;
      const distance = Math.hypot(block.x - px, block.z - pz);
      if (distance > 7) return false;
      if (minDistanceFrom && Math.hypot(block.x - minDistanceFrom.x, block.z - minDistanceFrom.z) < minDistanceFrom.distance) return false;
      return true;
    })
    .sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
  const marked = [];
  for (const block of candidates) {
    if (marked.length >= count) break;
    game.crumble.markWarning(block.x, block.y, block.z);
    marked.push(block);
  }
  return marked;
}

// Mark a few real solid blocks near a point as crumbling (used when the exposed-edge search
// finds nothing outside an anchor's protected radius).
function markBlocksNear(game, px, pz, count) {
  const world = game.world;
  const blocks = [];
  for (const [key, id] of world.blocks) {
    if (!id) continue;
    const [x, y, z] = key.split(',').map(Number);
    if (y < -1 || y > 1) continue;
    if (world.isProtected(x, y, z)) continue;
    if (game.crumble.warnings.has(key)) continue;
    if (Math.hypot(x - px, z - pz) > 4) continue;
    blocks.push({ x, y, z });
  }
  blocks.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
  const marked = [];
  for (const block of blocks) {
    if (marked.length >= count) break;
    game.crumble.markWarning(block.x, block.y, block.z);
    marked.push(block);
  }
  return marked;
}

function layBridge(world, from, to, y) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const steps = Math.max(1, Math.round(Math.hypot(dx, dz)));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(from.x + (dx * i) / steps);
    const z = Math.round(from.z + (dz * i) / steps);
    if (world.solid(x, y, z)) continue;
    world.set(x, y, z, BLOCK.CARBON_TILE);
  }
}

export class ShotDirector {
  constructor(game, name) {
    this.game = game;
    this.name = name === 'title' ? 'start' : name === 'end' ? 'climax' : name;
    this.cameraSpec = null;
    this.crumbleTimer = 0;
    this.readyFrames = 0;
  }

  setup() {
    const game = this.game;
    game.hud.show(true);
    game.screens.showPlaying();
    game.state = 'playing';
    game.audio.ensure = () => null; // no autoplay attempts while capturing
    game.integrity = 70;
    game.lives = 3;
    game.shardsCollected = 0;
    game.runTime = 100;

    if (this.name === 'start') this.setupTitle();
    else if (this.name === 'play') this.setupPlay();
    else if (this.name === 'anchor') this.setupAnchor();
    else this.setupClimax();

    setTimeout(() => { window.__shotReady = true; }, 900);
  }

  setupTitle() {
    const game = this.game;
    game.state = 'title';
    game.hud.show(false);
    game.screens.showTitle();
    game.titleTime = 11.4;
    this.cameraSpec = {
      position: [10, 22, 48],
      target: [-2, 1, 0],
    };
    const world = game.world;
    // A bridge partway out to the low satellite.
    layBridge(world, { x: 11, z: 10 }, { x: 20, z: 15 }, 0);
    layBridge(world, { x: 10, z: 5 }, { x: 15, z: 7 }, 1);
    // Amber warning blocks on the main rim and high satellite.
    const rim = [
      [12, 0, 4], [12, 1, 3], [11, 0, 8], [10, 1, 10], [-11, 0, 5], [-8, 0, 11],
    ];
    for (const [x, y, z] of rim) {
      if (world.solid(x, y, z)) game.crumble.markWarning(x, y, z);
    }
    for (const [x, y, z] of [[-33, 9, -24], [-31, 10, -27], [-23, 9, -25]]) {
      if (world.solid(x, y, z)) game.crumble.markWarning(x, y, z);
    }
    // Debris already shedding into the void.
    game.crumble.spawnDebris(13, 0, 2, BLOCK.BASALT_ROCK);
    game.crumble.spawnDebris(-33, 9, -23, BLOCK.NEON_TURF);
    game.crumble.spawnDebris(11, 0, 7, BLOCK.NEON_TURF);
    game.effects.spawn(13, 0.4, 2, 0xffb000, { count: 16, speed: 1.2, up: 0.4, spread: 1, life: 2, gravity: 1 });
    game.dirty = true;
  }

  setupPlay() {
    const game = this.game;
    const world = game.world;
    game.state = 'playing';
    game.screens.showPlaying();
    game.hud.show(true);
    game.lives = 3;
    game.integrity = 74;
    game.shardsCollected = 3;
    game.runTime = 128;

    // Excavate the first vault into a readable stepped crater, exactly as a player would dig it.
    const vault = world.vaults[0];
    for (let x = vault.x - 2; x <= vault.x + 2; x++) {
      for (let z = vault.z - 2; z <= vault.z + 2; z++) {
        world.remove(x, 0, z);
      }
    }
    for (let x = vault.x - 1; x <= vault.x + 1; x++) {
      for (let z = vault.z - 1; z <= vault.z + 1; z++) {
        world.remove(x, -1, z);
      }
    }
    game.player.teleport(5.5, 1.02, 0.7, 0);
    game.player.pitch = -1.02;
    game.player.yaw = 0;

    // Some rim warnings in view and a little bridge behind the pit.
    for (const [x, y, z] of [[-10, 0, 8], [-11, 0, 7], [12, 0, -3]]) {
      if (world.solid(x, y, z)) game.crumble.markWarning(x, y, z);
    }
    layBridge(world, { x: 10, z: 7 }, { x: 16, z: 11 }, 0);
    game.selected = 1;
    game.renderer.setHeldItem('carbon_tile');
    game.dirty = true;
  }

  setupAnchor() {
    const game = this.game;
    const world = game.world;
    game.state = 'playing';
    game.lives = 2;
    game.integrity = 58;
    game.shardsCollected = 7;
    game.runTime = 210;

    // Clear a sightline tree so the ring reads, then anchor one stretch of rim.
    clearTree(world, 7, 8);
    const spot = { x: 9, z: 8 };
    const ground = world.surfaceY(spot.x, spot.z);
    if (ground !== null) game.anchors.place(spot.x, ground + 1, spot.z, world);
    this.cameraSpec = { position: [19.5, 9.6, 18.5], target: [8, 1.2, 7] };

    // ...while the un-anchored edge just outside the ring sheds amber blocks.
    let marked = markEdgeNear(game, 12, 12, 5, { x: 9, z: 8, distance: 5.4 });
    if (marked.length < 3) marked = marked.concat(markBlocksNear(game, 14, 6, 4));
    for (const block of marked) {
      game.crumble.spawnDebris(block.x, block.y, block.z, BLOCK.BASALT_ROCK);
      game.effects.spawn(block.x + 0.5, block.y + 0.6, block.z + 0.5, 0xffb000, {
        count: 8, speed: 1.1, up: 0.6, spread: 1, life: 2.2, gravity: 2,
      });
    }
    const shed = findSolidNear(world, 13, 0, 3, 2);
    if (shed) game.crumble.spawnDebris(shed.x, shed.y, shed.z, BLOCK.BASALT_ROCK);
    game.crumble.spawnDebris(12, 0, 6, BLOCK.NEON_TURF);
    game.crumble.spawnDebris(12, -1, 7, BLOCK.BASALT_ROCK);
    game.crumble.spawnDebris(12, 1, 10, BLOCK.NEON_TURF);
    game.crumble.spawnDebris(13, 0, 9, BLOCK.BASALT_ROCK);
    game.effects.spawn(12, 0.5, 6, 0xffb000, { count: 22, speed: 1.4, up: 0.6, spread: 1.5, life: 2.2, gravity: 2 });
    game.selected = 0;
    game.renderer.setHeldItem('grid_slab');
    game.dirty = true;
  }

  setupClimax() {
    const game = this.game;
    const world = game.world;
    game.state = 'playing';
    game.lives = 1;
    game.integrity = 18;
    game.shardsCollected = 10;
    game.runTime = 312;

    // Ten shards down, the last two wait on the high satellite.
    const entries = game.shards.entries;
    const keep = new Set(['high-1', 'high-2']);
    for (const entry of entries) {
      if (keep.has(entry.shard.id)) continue;
      entry.shard.collected = true;
      entry.group.visible = false;
      if (entry.beacon) entry.beacon.visible = false;
      if (entry.surfaceNode) entry.surfaceNode.visible = false;
      if (entry.conduitBeam) entry.conduitBeam.visible = false;
    }
    game.shards.collected = 10;

    // Hang just off the satellite's failing rim, looking back across the last cluster.
    this.cameraSpec = { position: [-17.5, 13.2, -18.5], target: [-29, 9.4, -24.5] };

    // The satellite's edge is failing beneath the approach.
    const marked = markEdgeNear(game, -33, -18, 5, null);
    for (const block of marked) {
      game.crumble.spawnDebris(block.x, block.y, block.z, Math.random() > 0.5 ? BLOCK.BASALT_ROCK : BLOCK.NEON_TURF);
      game.effects.spawn(block.x + 0.5, block.y + 0.5, block.z + 0.5, 0xffb000, {
        count: 9, speed: 1.2, up: 0.5, spread: 1.2, life: 2.4, gravity: 2,
      });
    }
    game.crumble.spawnDebris(-34, 9, -22, BLOCK.BASALT_ROCK);
    game.crumble.spawnDebris(-33, 8, -20, BLOCK.NEON_TURF);
    game.crumble.spawnDebris(-36, 7, -23, BLOCK.BASALT_ROCK);
    game.selected = 2;
    game.renderer.setHeldItem('stabilizer_core');
    game.dirty = true;
  }

  // Screen-space shake in the last seconds of the climax.
  update(dt) {
    this.readyFrames++;
    this.game.crumble.updateDebris(dt);
    if (this.name === 'anchor' && this.readyFrames % 9 === 0) {
      this.game.crumble.spawnDebris(
        12.5 + Math.random() * 2,
        1.1 + Math.random() * 0.8,
        4.5 + Math.random() * 2.5,
        Math.random() > 0.5 ? BLOCK.BASALT_ROCK : BLOCK.NEON_TURF,
      );
    }
    if (this.name === 'climax' && this.readyFrames % 6 === 0) {
      this.game.crumble.spawnDebris(
        -34 + Math.random() * 2,
        8 + Math.random(),
        -22 + Math.random() * 2,
        Math.random() > 0.5 ? BLOCK.BASALT_ROCK : BLOCK.NEON_TURF,
      );
    }
  }

  applyCamera(camera, player) {
    if (this.cameraSpec) {
      camera.position.set(...this.cameraSpec.position);
      camera.lookAt(...this.cameraSpec.target);
      camera.rotation.order = 'YXZ';
      return;
    }
    this.game.renderer.setCameraFromPlayer(player);
    camera.position.x += Math.sin(this.game.time * 13) * 0.01;
    camera.position.y += Math.cos(this.game.time * 9) * 0.006;
  }
}
