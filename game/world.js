// Generates the Glitch Isles archipelago: three floating islands over the void, their ruins,
// the six main-island data vaults and the six satellite shard crystals.
// Also owns the voxel map, protection rules, integrity accounting and block raycasting.

import { BLOCK } from './blocks.js';

export const ISLANDS = {
  main: { id: 'main', x: 0, z: 0, radius: 13, top: 0, thickness: 6 },
  high: { id: 'high', x: -28, z: -23, radius: 7, top: 9, thickness: 5 },
  low: { id: 'low', x: 27, z: 20, radius: 7, top: -7, thickness: 4 },
};

export const SPAWN = { x: 0.5, y: 1.02, z: 0.5 };
export const VOID_FLOOR = -42;

export function worldKey(x, y, z) {
  return `${x},${y},${z}`;
}

export function parseKey(key) {
  const [x, y, z] = key.split(',').map(Number);
  return { x, y, z };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z, seed) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(z + 1274126177, 2246822519) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0, seed);
  const b = hash2(x0 + 1, z0, seed);
  const c = hash2(x0, z0 + 1, seed);
  const d = hash2(x0 + 1, z0 + 1, seed);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

export class World {
  constructor(seed = 7) {
    this.seed = seed >>> 0;
    this.random = mulberry32(this.seed);
    this.blocks = new Map();
    this.original = new Map();
    this.protected = new Set();
    this.vaults = [];
    this.crystals = [];
    this.cores = [];
    this.shards = [];
    this.spawnPad = [];
    this.landmark = new Set();
    this.generate();
  }

  get(x, y, z) {
    const id = this.blocks.get(worldKey(x, y, z));
    return id === undefined ? 0 : id;
  }

  solid(x, y, z) {
    return this.get(x, y, z) !== 0;
  }

  set(x, y, z, id) {
    const key = worldKey(x, y, z);
    if (id === 0) this.blocks.delete(key);
    else this.blocks.set(key, id);
  }

  remove(x, y, z) {
    this.blocks.delete(worldKey(x, y, z));
  }

  protect(x, y, z) {
    this.protected.add(worldKey(x, y, z));
  }

  isProtected(x, y, z) {
    return this.protected.has(worldKey(x, y, z));
  }

  // Highest solid block in a column, or null.
  surfaceY(x, z) {
    for (let y = 20; y >= -24; y--) {
      if (this.solid(x, y, z)) return y;
    }
    return null;
  }

  // ---- generation -------------------------------------------------------------------------
  generate() {
    this.carveIslands();
    this.buildSpawnPad();
    this.buildVaults();
    this.buildSatelliteShards();
    this.buildMainCoreRuin();
    this.buildSatelliteCores();
    this.buildRuinSilhouettes();
    this.plantGlowTrees();
    this.scatterBoulders();
    this.buildMainRobotTower();
    this.buildSatelliteRobotWrecks();
    // Remember the island's untouched shape for integrity and anchor regeneration.
    this.original = new Map(this.blocks);
    this.mainOriginalCount = 0;
    for (const key of this.original.keys()) {
      const p = parseKey(key);
      if (this.isOnMainIsland(p.x, p.y, p.z)) this.mainOriginalCount++;
    }
  }

  isOnMainIsland(x, y, z) {
    const dx = x + 0.5 - ISLANDS.main.x;
    const dz = z + 0.5 - ISLANDS.main.z;
    return dx * dx + dz * dz <= 15 * 15 && y >= -9 && y <= 2;
  }

  carveIslands() {
    for (const island of Object.values(ISLANDS)) {
      const { x: cx, z: cz, radius, top, thickness } = island;
      for (let x = Math.floor(cx - radius - 2); x <= Math.ceil(cx + radius + 2); x++) {
        for (let z = Math.floor(cz - radius - 2); z <= Math.ceil(cz + radius + 2); z++) {
          const dx = x + 0.5 - cx;
          const dz = z + 0.5 - cz;
          const dist = Math.sqrt(dx * dx + dz * dz);
          const wobble = (smoothNoise(x * 0.22, z * 0.22, this.seed + 11) - 0.5) * 2.2;
          if (dist + wobble > radius) continue;
          const depthScale = 1 - 0.45 * Math.pow(Math.min(1, dist / radius), 2);
          const bodyDepth = Math.max(2, Math.round(thickness * depthScale));
          const bottom = top - bodyDepth + 1;
          for (let y = top; y >= bottom; y--) {
            let id = BLOCK.BASALT_ROCK;
            if (y === top) {
              id = BLOCK.NEON_TURF;
            } else if (y === top - 1 && hash2(x, z, this.seed + 3) > 0.9) {
              id = BLOCK.METAL_PLATE;
            } else if (hash2(x * y + 7, z - y, this.seed + 9) > 0.985) {
              id = BLOCK.METAL_PLATE;
            }
            this.set(x, y, z, id);
          }
          // Denser basalt core under the island's middle.
          if (dist < 3.2) {
            this.set(x, bottom - 1, z, BLOCK.BASALT_ROCK);
            if (dist < 1.6) this.set(x, bottom - 2, z, BLOCK.BASALT_ROCK);
          }
        }
      }
    }
  }

  buildSpawnPad() {
    for (let x = -1; x <= 1; x++) {
      for (let z = -1; z <= 1; z++) {
        this.set(x, 0, z, BLOCK.METAL_PLATE);
        this.protect(x, 0, z);
        this.protect(x, -1, z);
        this.spawnPad.push(worldKey(x, 0, z));
      }
    }
  }

  // Six shallow chambers 2-3 blocks under the main island's surface, each with a conduit node
  // on the surface so the shard is a short, readable dig rather than a blind tunnel.
  buildVaults() {
    const spots = [
      { x: 5, z: -2, depth: 3 },
      { x: -5, z: 3, depth: 2 },
      { x: 8, z: 5, depth: 3 },
      { x: -3, z: -7, depth: 2 },
      { x: -8, z: -2, depth: 3 },
      { x: 2, z: 8, depth: 2 },
    ];
    spots.forEach((spot, index) => {
      const floorY = -spot.depth;
      // Carve a 3x3 room, two blocks tall, leaving cracked basalt around it.
      for (let x = spot.x - 1; x <= spot.x + 1; x++) {
        for (let z = spot.z - 1; z <= spot.z + 1; z++) {
          this.remove(x, floorY, z);
          this.remove(x, floorY + 1, z);
        }
      }
      // Keep one broken support in a corner.
      const supportX = spot.x + (index % 2 === 0 ? 1 : -1);
      const supportZ = spot.z + (index % 3 === 0 ? 1 : -1);
      this.set(supportX, floorY, supportZ, BLOCK.BASALT_ROCK);
      // Cracked walls read as an old chamber rather than a natural pocket.
      for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
        if (index % 2 === 0) this.set(spot.x + dx, floorY + 1, spot.z + dz, BLOCK.GLASS);
      }
      const shard = {
        id: `vault-${index}`,
        kind: 'vault',
        island: 'main',
        x: spot.x + 0.5,
        y: floorY + 0.55,
        z: spot.z + 0.5,
        surfaceY: 1,
        collected: false,
      };
      this.vaults.push({ ...spot, floorY, surfaceY: 1, shard });
      this.shards.push(shard);
      // Protect the shard, its six neighbours and the conduit column above it.
      this.protect(spot.x, floorY, spot.z);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        this.protect(spot.x + dx, floorY + dy, spot.z + dz);
      }
      for (let y = floorY; y <= 0; y++) this.protect(spot.x, y, spot.z);
    });
  }

  buildSatelliteShards() {
    const placements = [
      { island: 'high', x: -28, z: -20 },
      { island: 'high', x: -32, z: -25 },
      { island: 'high', x: -24, z: -27 },
      { island: 'low', x: 22, z: 20 },
      { island: 'low', x: 32, z: 20 },
      { island: 'low', x: 27, z: 15 },
    ];
    placements.forEach((place, index) => {
      const island = ISLANDS[place.island];
      const surface = island.top;
      this.set(place.x, surface, place.z, BLOCK.METAL_PLATE);
      const shard = {
        id: `${place.island}-${index}`,
        kind: 'crystal',
        island: place.island,
        x: place.x + 0.5,
        y: surface + 1.55,
        z: place.z + 0.5,
        collected: false,
      };
      this.crystals.push({ ...place, surface, shard });
      this.shards.push(shard);
      this.protect(place.x, surface, place.z);
      this.protect(place.x, surface + 1, place.z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        this.protect(place.x + dx, surface, place.z + dz);
      }
    });
  }

  // The first Stabilizer Core, on a small ruin in sight of the spawn pad.
  buildMainCoreRuin() {
    const x = 5;
    const z = -3;
    this.set(x, 0, z, BLOCK.METAL_PLATE);
    this.set(x - 1, 0, z, BLOCK.GRID_SLAB);
    this.set(x + 1, 0, z, BLOCK.GRID_SLAB);
    this.set(x, 1, z, BLOCK.STABILIZER_CORE);
    // A U of slabs behind and beside the core, open toward spawn so the first core is in plain sight.
    for (const [dx, dz] of [[-1, -1], [1, -1], [0, -1]]) {
      this.set(x + dx, 1, z + dz, BLOCK.GRID_SLAB);
    }
    this.set(x - 2, 1, z, BLOCK.METAL_PLATE);
    this.cores.push({ x, y: 1, z, island: 'main' });
    this.protect(x, 1, z);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) {
      this.protect(x + dx, 1 + dy, z + dz);
    }
  }

  buildSatelliteCores() {
    const cores = [
      { x: -25, z: -23, island: 'high', base: 9 },
      { x: -31, z: -21, island: 'high', base: 9 },
      { x: 24, z: 18, island: 'low', base: -7 },
      { x: 30, z: 23, island: 'low', base: -7 },
    ];
    for (const core of cores) {
      this.set(core.x, core.base, core.z, BLOCK.METAL_PLATE);
      this.set(core.x, core.base + 1, core.z, BLOCK.STABILIZER_CORE);
      this.set(core.x, core.base + 2, core.z, 0);
      this.cores.push({ x: core.x, y: core.base + 1, z: core.z, island: core.island });
      for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) {
        this.protect(core.x + dx, core.base + 1 + dy, core.z + dz);
      }
    }
  }

  // Broken pillars make each satellite read as a landmark from the main island.
  buildRuinSilhouettes() {
    // High satellite: broken pillar ring around the crystals.
    const highPillars = [
      { x: -33, z: -27, h: 4 }, { x: -23, z: -27, h: 2 }, { x: -33, z: -19, h: 3 },
      { x: -23, z: -18, h: 5 }, { x: -28, z: -28, h: 3 }, { x: -28, z: -16, h: 2 },
    ];
    for (const pillar of highPillars) {
      const base = ISLANDS.high.top;
      for (let i = 1; i <= pillar.h; i++) {
        this.set(pillar.x, base + i, pillar.z, i === pillar.h ? BLOCK.METAL_PLATE : BLOCK.BASALT_ROCK);
      }
      this.set(pillar.x, base + pillar.h + 1, pillar.z, BLOCK.GLOW_LEAF);
    }
    // Low satellite: a broken generator pylon at its centre.
    const low = ISLANDS.low;
    for (let i = 0; i <= 5; i++) {
      const y = low.top + i;
      if (i === 3) continue; // break in the pylon
      this.set(low.x, y, low.z, i === 5 ? BLOCK.METAL_PLATE : BLOCK.BASALT_ROCK);
      if (i === 2 || i === 4) {
        this.set(low.x + 1, y, low.z, BLOCK.METAL_PLATE);
        this.set(low.x - 1, y, low.z, BLOCK.METAL_PLATE);
        this.set(low.x, y, low.z + 1, BLOCK.METAL_PLATE);
        this.set(low.x, y, low.z - 1, BLOCK.METAL_PLATE);
      }
    }
    this.set(low.x, low.top + 6, low.z, BLOCK.STABILIZER_CORE);
    this.cores.push({ x: low.x, y: low.top + 6, z: low.z, island: 'low', ruin: true });
    this.protect(low.x, low.top + 6, low.z);
    // Arm stubs on the low satellite's rim.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let i = 4; i <= 6; i++) {
        this.set(low.x + dx * i, low.top, low.z + dz * i, BLOCK.METAL_PLATE);
        if (i === 6) this.set(low.x + dx * i, low.top + 1, low.z + dz * i, BLOCK.BASALT_ROCK);
      }
    }
  }

  plantGlowTrees() {
    const trees = [
      { x: -7, z: 6, h: 3 }, { x: 7, z: 8, h: 4 }, { x: -9, z: -6, h: 3 },
      { x: 9, z: -4, h: 4 }, { x: 0, z: -10, h: 3 },
    ];
    for (const tree of trees) {
      const base = this.surfaceY(tree.x, tree.z);
      if (base === null) continue;
      for (let i = 1; i <= tree.h; i++) this.set(tree.x, base + i, tree.z, BLOCK.DARK_WOOD);
      const topY = base + tree.h;
      const leaves = [
        [0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
        [1, 0, 1], [-1, 0, -1], [0, 1, 0], [1, 1, 0], [-1, 1, 0],
      ];
      for (const [dx, dy, dz] of leaves) this.set(tree.x + dx, topY + dy, tree.z + dz, BLOCK.GLOW_LEAF);
    }
  }

  // The landmark: a giant broken mech standing on the main island, 13 blocks tall. It is the
  // tall tower of the skyline, climbable via a service stair on its back, and protected so the
  // crumble never deletes the landmark itself. Only blocks the player already knows are used.
  buildMainRobotTower() {
    const B = BLOCK;
    const put = (x, y, z, id) => {
      if (this.isProtected(x, y, z)) return;
      this.set(x, y, z, id);
      this.protect(x, y, z);
      this.landmark.add(worldKey(x, y, z));
    };

    // Right leg: intact, with a metal foot and knee band. Left leg: one block shorter and bent
    // inward at the knee, so the mech reads as damaged rather than posed.
    for (let x = -3; x <= -2; x++) {
      for (let z = -3; z <= -2; z++) {
        put(x, 1, z, B.METAL_PLATE);
        put(x, 2, z, B.BASALT_ROCK);
        put(x, 3, z, B.METAL_PLATE);
        put(x, 4, z, B.BASALT_ROCK);
      }
    }
    for (let x = -7; x <= -6; x++) {
      for (let z = -3; z <= -2; z++) {
        put(x, 1, z, B.BASALT_ROCK);
        put(x, 2, z, B.METAL_PLATE);
        put(x, 3, z, B.BASALT_ROCK);
      }
    }
    for (let x = -6; x <= -5; x++) {
      for (let z = -3; z <= -2; z++) put(x, 4, z, B.METAL_PLATE);
    }

    // Hips, with one plate missing where the bent leg tore away.
    for (let x = -6; x <= -2; x++) {
      for (let z = -3; z <= -2; z++) {
        if (x === -6 && z === -3) continue;
        put(x, 5, z, B.METAL_PLATE);
      }
    }

    // Torso: 4 wide, 3 deep, 4 tall, with a cyan glass core window in the chest plate.
    for (let y = 6; y <= 9; y++) {
      for (let x = -6; x <= -3; x++) {
        for (let z = -4; z <= -2; z++) {
          if (y === 9 && x === -6 && z === -4) continue; // torn back plate
          if (y === 6 && x === -3 && z === -4) continue; // battle hole
          const front = z === -2;
          const chest = front && (x === -5 || x === -4) && (y === 7 || y === 8);
          const heart = z === -3 && (x === -5 || x === -4) && (y === 7 || y === 8);
          // Armour plating on the chest, dark basalt casing everywhere else, with the glowing
          // heart between them: the torso reads as a machine rather than a wall.
          put(x, y, z, chest ? B.GLASS : heart ? B.GLOW_LEAF : front ? B.METAL_PLATE : B.BASALT_ROCK);
        }
      }
    }
    // Glowing "moss" growing out of the battle damage.
    put(-6, 8, -3, B.GLOW_LEAF);
    put(-3, 9, -3, B.GLOW_LEAF);

    // Shoulder pads. The left one is cracked: one plate torn away and a plate offset upward.
    for (let x = -8; x <= -7; x++) {
      for (let z = -4; z <= -2; z++) {
        if (x === -8 && z === -4) continue;
        put(x, 9, z, B.METAL_PLATE);
      }
    }
    put(-8, 10, -3, B.METAL_PLATE);
    for (let x = -2; x <= -1; x++) {
      for (let z = -4; z <= -2; z++) put(x, 9, z, B.METAL_PLATE);
    }

    // Left arm is torn off at the shoulder: a hanging stump and a snapped cable.
    put(-9, 8, -3, B.METAL_PLATE);
    put(-9, 8, -2, B.METAL_PLATE);
    put(-9, 7, -3, B.DARK_WOOD);

    // Right arm is raised and bent at the elbow, a thick fist up beside the head.
    for (let y = 8; y <= 9; y++) {
      put(0, y, -3, B.METAL_PLATE);
      put(0, y, -2, B.METAL_PLATE);
      put(1, y, -3, B.METAL_PLATE);
      put(1, y, -2, B.METAL_PLATE);
    }
    for (let x = 0; x <= 1; x++) {
      put(x, 10, -3, B.BASALT_ROCK);
      put(x, 10, -2, x === 1 ? B.GLOW_LEAF : B.BASALT_ROCK);
      put(x, 11, -3, B.BASALT_ROCK);
      put(x, 11, -2, B.BASALT_ROCK);
      put(x, 12, -3, B.METAL_PLATE);
      put(x, 12, -2, B.METAL_PLATE);
    }

    // Head: 2x2x2 with a single cyan glass eye and an antenna whose tip is the beacon.
    for (let y = 10; y <= 11; y++) {
      for (let x = -5; x <= -4; x++) {
        for (let z = -3; z <= -2; z++) put(x, y, z, z === -2 ? B.METAL_PLATE : B.BASALT_ROCK);
      }
    }
    put(-5, 11, -2, B.BASALT_ROCK);   // dark socket
    put(-4, 11, -2, B.GLASS);         // the one glowing cyan eye
    put(-4, 11, -3, B.GLOW_LEAF);     // spark leaking from the skull
    put(-5, 12, -3, B.DARK_WOOD);
    put(-5, 13, -3, B.GLOW_LEAF);

    // Climbable service stair up the back: eight 1-block steps, each capped in metal.
    for (let i = 1; i <= 8; i++) {
      for (let y = 1; y <= i; y++) put(-i, y, -5, y === i ? B.METAL_PLATE : B.BASALT_ROCK);
    }
    // Landing at the top of the stair, in the gap where the cracked shoulder plate is missing,
    // plus a guard post so nobody walks straight off the top step.
    put(-8, 8, -4, B.METAL_PLATE);
    put(-9, 9, -5, B.METAL_PLATE);
    put(-9, 10, -5, B.METAL_PLATE);
    // A small catwalk from the shoulder to the top of the head.
    put(-6, 10, -4, B.METAL_PLATE);
    put(-6, 10, -3, B.METAL_PLATE);
    put(-7, 10, -4, B.METAL_PLATE);
    put(-7, 10, -3, B.METAL_PLATE);

    // The fallen arm lies broken on the ground beside the tower.
    put(-9, 1, -1, B.METAL_PLATE);
    put(-10, 1, -1, B.BASALT_ROCK);
    put(-11, 1, -1, B.METAL_PLATE);
    put(-11, 1, -2, B.METAL_PLATE);
    put(-10, 2, -1, B.GLOW_LEAF);
  }

  // Tiny robot wrecks on the satellites: ground props that echo the tower without any gameplay.
  buildSatelliteRobotWrecks() {
    const B = BLOCK;
    const wrecks = [
      { island: 'high', x: -25, z: -19 },
      { island: 'low', x: 24, z: 24 },
    ];
    for (const wreck of wrecks) {
      const island = ISLANDS[wreck.island];
      const base = island.top;
      if (this.surfaceY(wreck.x, wreck.z) !== base) continue;
      const put = (dx, dy, dz, id) => {
        const x = wreck.x + dx;
        const y = base + dy;
        const z = wreck.z + dz;
        if (this.isProtected(x, y, z)) return;
        this.set(x, y, z, id);
        this.protect(x, y, z);
        this.landmark.add(worldKey(x, y, z));
      };
      put(0, 1, 0, B.METAL_PLATE);              // foot
      put(0, 2, 0, B.METAL_PLATE);              // torso
      put(1, 2, 0, B.BASALT_ROCK);              // cracked side
      put(-1, 2, 0, B.METAL_PLATE);             // the one arm
      put(0, 3, 0, B.BASALT_ROCK);              // head
      put(0, 3, 1, B.DARK_WOOD);                // dark eye facing out
      put(-2, 1, 0, B.METAL_PLATE);             // broken forearm on the ground
    }
  }

  scatterBoulders() {
    for (let i = 0; i < 22; i++) {
      const angle = this.random() * Math.PI * 2;
      const radius = 7 + this.random() * 5.2;
      const x = Math.round(ISLANDS.main.x + Math.cos(angle) * radius);
      const z = Math.round(ISLANDS.main.z + Math.sin(angle) * radius);
      const y = this.surfaceY(x, z);
      if (y === null) continue;
      if (this.solid(x, y + 1, z)) continue;
      this.set(x, y + 1, z, this.random() > 0.55 ? BLOCK.BASALT_ROCK : BLOCK.GRID_SLAB);
    }
  }

  // ---- goo / query helpers ----------------------------------------------------------------
  // Every block with an empty horizontal neighbour is on an island edge and can crumble.
  exposedEdgeBlocks() {
    const out = [];
    for (const [key, id] of this.blocks) {
      if (!id) continue;
      const { x, y, z } = parseKey(key);
      if (this.isProtected(x, y, z)) continue;
      if (!this.solid(x + 1, y, z) || !this.solid(x - 1, y, z) || !this.solid(x, y, z + 1) || !this.solid(x, y, z - 1)) {
        // Do not eat the bottom support lines of the spawn pad.
        const below = this.blocks.get(worldKey(x, y - 1, z));
        if (y === 0 && below === undefined && Math.abs(x) <= 2 && Math.abs(z) <= 2) continue;
        out.push({ x, y, z, key });
      }
    }
    return out;
  }

  mainIntegrity() {
    let alive = 0;
    for (const key of this.original.keys()) {
      const p = parseKey(key);
      if (!this.isOnMainIsland(p.x, p.y, p.z)) continue;
      if (this.blocks.has(key)) alive++;
    }
    return (alive / Math.max(1, this.mainOriginalCount)) * 100;
  }

  // Voxel DDA raycast; returns the hit block and the face normal.
  raycast(origin, direction, maxDistance = 5) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = Math.sign(direction.x) || 1;
    const stepY = Math.sign(direction.y) || 1;
    const stepZ = Math.sign(direction.z) || 1;
    const tDeltaX = Math.abs(1 / (direction.x || 1e-9));
    const tDeltaY = Math.abs(1 / (direction.y || 1e-9));
    const tDeltaZ = Math.abs(1 / (direction.z || 1e-9));
    const fracX = direction.x > 0 ? x + 1 - origin.x : origin.x - x;
    const fracY = direction.y > 0 ? y + 1 - origin.y : origin.y - y;
    const fracZ = direction.z > 0 ? z + 1 - origin.z : origin.z - z;
    let tMaxX = tDeltaX * fracX;
    let tMaxY = tDeltaY * fracY;
    let tMaxZ = tDeltaZ * fracZ;
    let distance = 0;
    let normal = { x: 0, y: 0, z: 0 };
    for (let guard = 0; guard < 128; guard++) {
      if (this.solid(x, y, z)) {
        return { x, y, z, normal, distance, id: this.get(x, y, z) };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; distance = tMaxX; tMaxX += tDeltaX; normal = { x: -stepX, y: 0, z: 0 };
      } else if (tMaxY < tMaxZ) {
        y += stepY; distance = tMaxY; tMaxY += tDeltaY; normal = { x: 0, y: -stepY, z: 0 };
      } else {
        z += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; normal = { x: 0, y: 0, z: -stepZ };
      }
      if (distance > maxDistance) return null;
    }
    return null;
  }
}
