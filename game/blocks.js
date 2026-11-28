// Block types, their names, mining hardness and generated 16x16-ish textures.
// Every texture is painted here on a canvas at load time: nothing is loaded from disk or the network.

export const BLOCK = {
  GRID_SLAB: 1,
  CARBON_TILE: 2,
  BASALT_ROCK: 3,
  METAL_PLATE: 4,
  NEON_TURF: 5,
  DARK_WOOD: 6,
  GLOW_LEAF: 7,
  GLASS: 8,
  STABILIZER_CORE: 9,
};

// The atlas order is the tile order used by tileRect().
export const TILES = [
  'grid_slab', 'carbon_tile', 'basalt_rock', 'metal_plate', 'neon_turf',
  'dark_wood', 'glow_leaf', 'glass', 'stabilizer_core', 'shard_crystal',
  'warning_crack', 'crack_1', 'crack_2', 'crack_3', 'crack_4', 'conduit',
];

export const BLOCKS = {
  [BLOCK.GRID_SLAB]: {
    key: 'grid_slab', name: 'GRID SLAB', tile: 'grid_slab', hardness: 0.25,
    doubleNearEdge: false, item: 'grid_slab',
  },
  [BLOCK.CARBON_TILE]: {
    key: 'carbon_tile', name: 'CARBON TILE', tile: 'carbon_tile', hardness: 0.34,
    doubleNearEdge: false, item: 'carbon_tile',
  },
  [BLOCK.BASALT_ROCK]: {
    key: 'basalt_rock', name: 'BASALT ROCK', tile: 'basalt_rock', hardness: 0.6,
    doubleNearEdge: false, item: 'basalt_rock',
  },
  [BLOCK.METAL_PLATE]: {
    key: 'metal_plate', name: 'METAL PLATE', tile: 'metal_plate', hardness: 0.5,
    doubleNearEdge: false, item: 'metal_plate',
  },
  [BLOCK.NEON_TURF]: {
    key: 'neon_turf', name: 'NEON TURF', tile: 'neon_turf', hardness: 0.28,
    doubleNearEdge: false, item: 'neon_turf',
  },
  [BLOCK.DARK_WOOD]: {
    key: 'dark_wood', name: 'DARK WOOD', tile: 'dark_wood', hardness: 0.42,
    doubleNearEdge: false, item: 'dark_wood',
  },
  [BLOCK.GLOW_LEAF]: {
    key: 'glow_leaf', name: 'GLOW LEAF', tile: 'glow_leaf', hardness: 0.18,
    doubleNearEdge: false, item: 'glow_leaf',
  },
  [BLOCK.GLASS]: {
    key: 'glass', name: 'GLASS', tile: 'glass', hardness: 0.22,
    doubleNearEdge: false, item: 'glass', transparent: true,
  },
  [BLOCK.STABILIZER_CORE]: {
    key: 'stabilizer_core', name: 'STABILIZER CORE', tile: 'stabilizer_core', hardness: 0.95,
    doubleNearEdge: false, item: 'anchor_pylon',
  },
};

// Item ids and their display names. anchor_pylon is the crafted-from-core beacon item.
export const ITEM = {
  grid_slab: { name: 'GRID SLAB', block: BLOCK.GRID_SLAB, tile: 'grid_slab' },
  carbon_tile: { name: 'CARBON TILE', block: BLOCK.CARBON_TILE, tile: 'carbon_tile' },
  anchor_pylon: { name: 'ANCHOR PYLON', block: null, tile: 'stabilizer_core' },
  basalt_rock: { name: 'BASALT ROCK', block: BLOCK.BASALT_ROCK, tile: 'basalt_rock' },
  metal_plate: { name: 'METAL PLATE', block: BLOCK.METAL_PLATE, tile: 'metal_plate' },
  neon_turf: { name: 'NEON TURF', block: BLOCK.NEON_TURF, tile: 'neon_turf' },
  dark_wood: { name: 'DARK WOOD', block: BLOCK.DARK_WOOD, tile: 'dark_wood' },
  glow_leaf: { name: 'GLOW LEAF', block: BLOCK.GLOW_LEAF, tile: 'glow_leaf' },
  glass: { name: 'GLASS', block: BLOCK.GLASS, tile: 'glass' },
};

export function blockDef(id) {
  return BLOCKS[id];
}

export function itemName(item) {
  return ITEM[item] ? ITEM[item].name : item;
}

export function isSolid(id) {
  return id !== 0 && id !== undefined && id !== null;
}

// --- deterministic noise helpers -------------------------------------------------------------
function hash2(x, y, seed) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (n & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

const TILE = 32;

function makeCanvas(size = TILE) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function speckle(ctx, base, count, seed, palette, min = 1, max = 3) {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(hash2(i, 3, seed) * TILE);
    const y = Math.floor(hash2(i, 9, seed + 5) * TILE);
    const w = min + Math.floor(hash2(i, 17, seed + 9) * (max - min + 1));
    ctx.fillStyle = palette[Math.floor(hash2(i, 23, seed + 2) * palette.length)];
    ctx.fillRect(x, y, w, w);
  }
}

function drawTile(name) {
  const ctx = makeCanvas().getContext('2d');
  const seed = name.length * 977 + 31;
  switch (name) {
    case 'grid_slab': {
      ctx.fillStyle = '#1b2833';
      ctx.fillRect(0, 0, 32, 32);
      speckle(ctx, '', 42, seed, ['#202f3b', '#16222d', '#24343f'], 1, 3);
      ctx.strokeStyle = '#2b4658';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 32; i += 4) {
        ctx.beginPath(); ctx.moveTo(i + 0.5, 0); ctx.lineTo(i + 0.5, 32); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i + 0.5); ctx.lineTo(32, i + 0.5); ctx.stroke();
      }
      ctx.strokeStyle = '#00F0FF';
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(0, 8.5); ctx.lineTo(16, 8.5); ctx.lineTo(16, 24.5); ctx.lineTo(32, 24.5); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#FFB000';
      ctx.fillRect(24, 4, 2, 2);
      break;
    }
    case 'carbon_tile': {
      ctx.fillStyle = '#0b1017';
      ctx.fillRect(0, 0, 32, 32);
      speckle(ctx, '', 40, seed, ['#101821', '#0a0e14', '#141d26'], 1, 2);
      // Repeating hazard chevrons, very dark.
      ctx.strokeStyle = '#1a2632';
      ctx.lineWidth = 2;
      for (let i = -32; i < 32; i += 8) {
        ctx.beginPath(); ctx.moveTo(i, 32); ctx.lineTo(i + 16, 0); ctx.stroke();
      }
      // Glowing cyan rim: this is what makes built bridges read as neon edges.
      ctx.strokeStyle = '#00F0FF';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 30, 30);
      ctx.strokeStyle = 'rgba(0,240,255,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(4.5, 4.5, 23, 23);
      ctx.fillStyle = '#00F0FF';
      ctx.fillRect(0, 0, 3, 3); ctx.fillRect(29, 0, 3, 3);
      ctx.fillRect(0, 29, 3, 3); ctx.fillRect(29, 29, 3, 3);
      break;
    }
    case 'basalt_rock': {
      ctx.fillStyle = '#1e232b';
      ctx.fillRect(0, 0, 32, 32);
      speckle(ctx, '', 110, seed, ['#262d37', '#171c23', '#2e3641', '#13171d'], 1, 4);
      ctx.strokeStyle = '#101318';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const x = Math.floor(hash2(i, 4, seed) * 32);
        const y = Math.floor(hash2(i, 7, seed) * 32);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 6 - i, y + 5);
        ctx.lineTo(x + 3, y + 11);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,176,0,0.25)';
      ctx.beginPath(); ctx.moveTo(5, 26); ctx.lineTo(12, 20); ctx.stroke();
      break;
    }
    case 'metal_plate': {
      ctx.fillStyle = '#202833';
      ctx.fillRect(0, 0, 32, 32);
      ctx.strokeStyle = '#2f3d4c';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, 28, 28);
      ctx.strokeStyle = '#131920';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, 32); ctx.stroke();
      for (const [x, y] of [[5, 5], [27, 5], [5, 27], [27, 27]]) {
        ctx.fillStyle = '#40505f'; ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = '#0d1218'; ctx.fillRect(x, y, 1, 1);
      }
      // Hazard chevrons in the corner.
      ctx.save();
      ctx.beginPath(); ctx.rect(18, 18, 12, 12); ctx.clip();
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#FFB000' : '#1a1207';
        ctx.fillRect(16 + i * 4, 18, 4, 12);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(0,240,255,0.5)';
      ctx.strokeRect(18.5, 18.5, 11, 11);
      break;
    }
    case 'neon_turf': {
      ctx.fillStyle = '#102226';
      ctx.fillRect(0, 0, 32, 32);
      speckle(ctx, '', 54, seed, ['#14292c', '#0b1a1e', '#183034', '#0f2428'], 1, 3);
      // A few disciplined glowing seams: neon trim, not a light show.
      ctx.strokeStyle = 'rgba(0,240,255,0.62)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(4, 24); ctx.lineTo(10, 17); ctx.lineTo(9, 9);
      ctx.moveTo(19, 27); ctx.lineTo(24, 20); ctx.lineTo(24, 13);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const x = Math.floor(hash2(i, 5, seed) * 30) + 1;
        const y = Math.floor(hash2(i, 8, seed) * 30) + 1;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(0,240,255,0.85)' : (i % 3 === 1 ? 'rgba(255,176,0,0.8)' : '#1e4a4a');
        ctx.fillRect(x, y, 1, 2);
      }
      // Neon trim around the block edge keeps the island silhouette legible.
      ctx.strokeStyle = 'rgba(0,240,255,0.38)';
      ctx.strokeRect(1.5, 1.5, 29, 29);
      break;
    }
    case 'dark_wood': {
      ctx.fillStyle = '#2a1e15';
      ctx.fillRect(0, 0, 32, 32);
      for (let x = 0; x < 32; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? '#241a12' : '#33251a';
        ctx.fillRect(x, 0, 2, 32);
      }
      ctx.strokeStyle = '#150f0a';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(11, 32); ctx.moveTo(23, 0); ctx.lineTo(23, 32); ctx.stroke();
      ctx.fillStyle = 'rgba(255,176,0,0.55)';
      ctx.fillRect(20, 6, 1, 9);
      ctx.fillRect(20, 20, 1, 5);
      break;
    }
    case 'glow_leaf': {
      ctx.fillStyle = '#0b211f';
      ctx.fillRect(0, 0, 32, 32);
      for (let i = 0; i < 26; i++) {
        const x = Math.floor(hash2(i, 2, seed) * 28);
        const y = Math.floor(hash2(i, 6, seed) * 28);
        const w = 3 + Math.floor(hash2(i, 11, seed) * 4);
        ctx.fillStyle = i % 4 === 0 ? '#123b37' : '#0f2e2b';
        ctx.fillRect(x, y, w, w);
      }
      for (let i = 0; i < 14; i++) {
        const x = 1 + Math.floor(hash2(i, 13, seed) * 29);
        const y = 1 + Math.floor(hash2(i, 19, seed) * 29);
        ctx.fillStyle = i % 4 === 0 ? '#FFB000' : '#00F0FF';
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x, y, 1, 1);
        ctx.globalAlpha = 0.25;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'glass': {
      ctx.clearRect(0, 0, 32, 32);
      ctx.fillStyle = 'rgba(120,210,255,0.20)';
      ctx.fillRect(0, 0, 32, 32);
      ctx.strokeStyle = 'rgba(160,240,255,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 30, 30);
      ctx.strokeStyle = 'rgba(255,255,255,0.30)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, 22); ctx.lineTo(18, 4); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,240,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(24, 28); ctx.lineTo(29, 23); ctx.stroke();
      break;
    }
    case 'stabilizer_core': {
      ctx.fillStyle = '#0a161d';
      ctx.fillRect(0, 0, 32, 32);
      ctx.strokeStyle = '#25394a';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, 28, 28);
      // Crystal heart.
      ctx.beginPath();
      ctx.moveTo(16, 4); ctx.lineTo(27, 16); ctx.lineTo(16, 28); ctx.lineTo(5, 16); ctx.closePath();
      ctx.fillStyle = '#00b8c8'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(16, 8); ctx.lineTo(23, 16); ctx.lineTo(16, 24); ctx.lineTo(9, 16); ctx.closePath();
      ctx.fillStyle = '#9ffcff'; ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(15, 13, 2, 6);
      ctx.strokeStyle = '#FFB000'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(5, 16); ctx.lineTo(27, 16); ctx.stroke();
      break;
    }
    case 'shard_crystal': {
      ctx.fillStyle = '#04161b';
      ctx.fillRect(0, 0, 32, 32);
      ctx.beginPath();
      ctx.moveTo(16, 1); ctx.lineTo(26, 12); ctx.lineTo(20, 31); ctx.lineTo(11, 28); ctx.lineTo(6, 12); ctx.closePath();
      ctx.fillStyle = '#00F0FF'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(16, 3); ctx.lineTo(21, 12); ctx.lineTo(16, 25); ctx.lineTo(11, 12); ctx.closePath();
      ctx.fillStyle = '#d8ffff'; ctx.fill();
      ctx.fillStyle = 'rgba(255,176,0,0.8)';
      ctx.fillRect(15, 8, 2, 12);
      break;
    }
    case 'warning_crack': {
      ctx.fillStyle = '#241a10';
      ctx.fillRect(0, 0, 32, 32);
      speckle(ctx, '', 80, seed, ['#2e2013', '#1a130c', '#39290e'], 1, 4);
      ctx.strokeStyle = '#FFB000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3, 2); ctx.lineTo(12, 12); ctx.lineTo(7, 19); ctx.lineTo(16, 30);
      ctx.moveTo(12, 12); ctx.lineTo(25, 8); ctx.lineTo(29, 3);
      ctx.moveTo(7, 19); ctx.lineTo(20, 22);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,120,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(16, 30); ctx.lineTo(24, 25); ctx.stroke();
      break;
    }
    case 'crack_1':
    case 'crack_2':
    case 'crack_3':
    case 'crack_4': {
      const stage = Number(name.slice(-1));
      ctx.clearRect(0, 0, 32, 32);
      ctx.strokeStyle = 'rgba(6,8,10,0.85)';
      ctx.lineWidth = 1;
      const lines = stage * 3;
      for (let i = 0; i < lines; i++) {
        const x = Math.floor(hash2(i, 31, seed + stage) * 30) + 1;
        const y = Math.floor(hash2(i, 37, seed + stage) * 30) + 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.floor(hash2(i, 41, seed) * 8) - 4, y + Math.floor(hash2(i, 43, seed) * 8) - 4);
        ctx.lineTo(x + Math.floor(hash2(i, 47, seed) * 10) - 5, y + Math.floor(hash2(i, 53, seed) * 10) - 5);
        ctx.stroke();
      }
      if (stage >= 3) {
        ctx.strokeStyle = 'rgba(255,176,0,0.55)';
        ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(27, 28); ctx.stroke();
      }
      break;
    }
    case 'conduit': {
      ctx.fillStyle = '#062026';
      ctx.fillRect(0, 0, 32, 32);
      ctx.strokeStyle = '#00F0FF';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, 32); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, 32); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,176,0,0.5)';
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(8, 32); ctx.moveTo(24, 0); ctx.lineTo(24, 32); ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = '#ff00ff';
      ctx.fillRect(0, 0, 32, 32);
    }
  }
  // A crisp dark edge on every tile so block boundaries read against the void.
  ctx.strokeStyle = 'rgba(3,6,9,0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(1, 1, 30, 1);
  return ctx.canvas;
}

let atlasCache = null;
let crackCache = null;

// One atlas texture holding every block tile; UVs point at the right cell.
export function blockAtlas() {
  if (atlasCache) return atlasCache;
  const count = TILES.length;
  const atlas = document.createElement('canvas');
  atlas.width = TILE * count;
  atlas.height = TILE;
  const ctx = atlas.getContext('2d');
  const images = {};
  TILES.forEach((name, index) => {
    const image = drawTile(name);
    images[name] = index;
    ctx.drawImage(image, index * TILE, 0);
  });
  ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  atlasCache = {
    canvas: atlas,
    count,
    indexOf(name) { return images[name] ?? 0; },
    tileSize: TILE,
    // A small inset keeps neighbouring tiles out of linear filtering.
    uv(name) {
      const i = images[name] ?? 0;
      const pad = 0.04;
      return {
        u0: (i + pad) / count,
        u1: (i + 1 - pad) / count,
        v0: 1 - 1 + 0.02,
        v1: 0.98,
      };
    },
  };
  return atlasCache;
}

export function crackTexture(stage) {
  if (!crackCache) {
    crackCache = [1, 2, 3, 4].map((n) => drawTile(`crack_${n}`));
  }
  return crackCache[Math.max(0, Math.min(3, stage - 1))];
}

export function warningTexture() {
  return drawTile('warning_crack');
}

// A tiny standalone texture for one block, used by the held-item viewmodel and HUD icons.
export function blockSwatch(tileName, size = 32) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  c.getContext('2d').drawImage(drawTile(tileName), 0, 0, size, size);
  return c;
}

export function textureDataURL(tileName, size = 48) {
  return blockSwatch(tileName, size).toDataURL('image/png');
}
