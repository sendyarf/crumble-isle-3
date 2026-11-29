// GLITCH ISLES: boot, game loop and the rules that tie mining, placing, the crumble, anchors and
// shard collection together. Every subsystem has its own file; this one is the conductor.

import * as THREE from 'three';
import { VoxelRenderer, blockTileFor } from './renderer.js';
import { World, SPAWN, worldKey } from './world.js';
import { BLOCK, BLOCKS, ITEM } from './blocks.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { CrumbleSystem, RUN_SECONDS } from './crumble.js';
import { ShardSystem } from './shards.js';
import { AnchorSystem } from './anchors.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';
import { Synth } from './audio.js';
import { SkyEnvironment } from './sky.js';
import { ParticleField, PatrolDrones } from './effects.js';
import { ShotDirector } from './shots.js';

const REACH = 5;
const HOTBAR_SIZE = 5;

const DROP_COLORS = {
  [BLOCK.GRID_SLAB]: 0x7fe6ff,
  [BLOCK.CARBON_TILE]: 0x00f0ff,
  [BLOCK.BASALT_ROCK]: 0x6f7d8a,
  [BLOCK.METAL_PLATE]: 0x9fb8c8,
  [BLOCK.NEON_TURF]: 0x2fd4b0,
  [BLOCK.DARK_WOOD]: 0xb07a3a,
  [BLOCK.GLOW_LEAF]: 0x00f0ff,
  [BLOCK.GLASS]: 0xbff6ff,
  [BLOCK.STABILIZER_CORE]: 0x00f0ff,
};

class Game {
  constructor() {
    const params = new URLSearchParams(location.search);
    this.baseSeed = Number(params.get('seed')) || 7;
    this.seed = this.baseSeed;
    this.params = params;

    this.canvas = document.getElementById('game');
    this.renderer = new VoxelRenderer(this.canvas);
    this.effects = new ParticleField(this.renderer.scene);
    this.drones = new PatrolDrones(this.renderer.scene);
    this.sky = new SkyEnvironment(this.renderer.scene);
    this.audio = new Synth();
    this.hud = new Hud();
    this.input = new Input(this.canvas);
    this.player = new Player(SPAWN);
    this.player.yaw = 0;

    this.state = 'title';
    this.time = 0;
    this.titleTime = 0;
    this.runTime = 0;
    this.lives = 3;
    this.integrity = 100;
    this.integrityTimer = 0;
    this.shardsCollected = 0;
    this.miningKey = null;
    this.miningProgress = 0;
    this.miningHeld = false;
    this.mineSoundTimer = 0;
    this.dirty = false;
    this.shot = null;
    this.lockIntentional = false;

    this.inventory = {};
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    this.selected = 0;

    this.screens = new Screens({
      start: () => this.startRun(),
      resume: () => this.resumeRun(),
      restart: () => this.startRun(),
      title: () => this.backToTitle(),
      mute: () => this.toggleMute(),
    });

    this.sky.update(0, this.renderer.camera);
    this.buildWorld(this.seed);
    this.wireInput();
    window.addEventListener('resize', () => this.renderer.resize());

    const shotName = params.get('shot');
    if (shotName) {
      this.shot = new ShotDirector(this, shotName);
      this.shot.setup();
    } else {
      this.screens.showTitle();
      this.hud.show(false);
    }

    this.exposeTestHooks();
    this.lastFrame = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  }

  // ---- world lifecycle ---------------------------------------------------------------------
  buildWorld(seed) {
    this.shards?.dispose();
    this.anchors?.reset();
    this.world = new World(seed);
    this.shards = new ShardSystem(this.world, this.renderer.scene, this.effects, this.audio);
    this.anchors = new AnchorSystem(this.renderer.scene, this.effects, this.audio);
    this.crumble = new CrumbleSystem(this.world, this.renderer.scene, this.effects, this.audio);
    this.renderer.buildWorldMesh(this.world, this.crumble.warnings);
    this.player.teleport(SPAWN.x, SPAWN.y, SPAWN.z, 0);
    this.inventory = {};
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    this.selected = 0;
    this.addItem('grid_slab', 24, { silent: true, noSelect: true });
    this.hotbar[0] = 'grid_slab';
    this.hotbar[1] = 'carbon_tile';
    this.hotbar[2] = 'anchor_pylon';
    this.inventory.grid_slab = 24;
    this.inventory.carbon_tile = 0;
    this.inventory.anchor_pylon = 1;
    this.renderer.setHeldItem('grid_slab');
    this.miningProgress = 0;
    this.miningKey = null;
  }

  resetRunStats() {
    this.runTime = 0;
    this.lives = 3;
    this.integrity = 100;
    this.integrityTimer = 0;
    this.shardsCollected = 0;
    this.time = 0;
    this.miningProgress = 0;
    this.miningKey = null;
    this.dirty = false;
  }

  startRun() {
    this.audio.ensure();
    this.buildWorld(this.seed);
    this.resetRunStats();
    this.state = 'playing';
    this.shot = null;
    this.hud.show(true);
    this.hud.cache = {};
    this.screens.showPlaying();
    this.input.requestLock();
    this.hud.update(this.hudState());
    this.audio.setRumble(0);
  }

  backToTitle() {
    this.lockIntentional = true;
    this.state = 'title';
    this.shot = null;
    this.input.releaseLock();
    this.buildWorld(this.seed);
    this.resetRunStats();
    this.screens.showTitle();
    this.hud.show(false);
    this.audio.setRumble(0);
    setTimeout(() => { this.lockIntentional = false; }, 100);
  }

  pauseRun() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.leftDown = false;
    this.miningProgress = 0;
    this.screens.showPause();
    this.audio.setRumble(0);
  }

  resumeRun() {
    // requestPointerLock must run inside the click handler itself.
    this.input.requestLock();
    if (this.input.locked || this.input.testMode) {
      this.state = 'playing';
      this.screens.hidePause();
    }
  }

  toggleMute() {
    this.audio.ensure();
    const muted = this.audio.toggleMute();
    this.screens.setMuted(muted);
  }

  wireInput() {
    this.input.onLook = (dx, dy) => {
      if (this.state === 'playing' && !this.shot) this.player.look(dx, dy);
    };
    this.input.onMineStart = () => {
      if (this.state === 'playing' && !this.shot) this.miningHeld = true;
    };
    this.input.onMineStop = () => {
      this.miningHeld = false;
      this.miningProgress = 0;
      this.miningKey = null;
      this.renderer.showCracks(0, 0, 0, 0);
      this.renderer.hideTarget();
    };
    this.input.onPlace = () => {
      if (this.state === 'playing' && !this.shot) this.placeSelected();
    };
    this.input.onSelect = (index) => this.selectSlot(index);
    this.input.onHotbarWheel = (direction) => {
      if (this.state !== 'playing') return;
      let index = this.selected;
      for (let i = 0; i < HOTBAR_SIZE; i++) {
        index = (index + direction + HOTBAR_SIZE) % HOTBAR_SIZE;
        if (this.hotbar[index]) break;
      }
      this.selectSlot(index);
    };
    this.input.onMute = () => this.toggleMute();
    this.input.onLockChange = (locked) => {
      if (locked) {
        if (this.state === 'paused') {
          this.state = 'playing';
          this.screens.hidePause();
        }
        return;
      }
      if (this.state === 'playing' && !this.lockIntentional && !this.shot) this.pauseRun();
    };
  }

  // ---- inventory ---------------------------------------------------------------------------
  addItem(item, count = 1, options = {}) {
    if (!item) return;
    this.inventory[item] = (this.inventory[item] || 0) + count;
    if (!this.hotbar.includes(item) && !options.noSelect) {
      const free = this.hotbar.indexOf(null);
      if (free >= 0) this.hotbar[free] = item;
      else this.hotbar[this.selected] = item;
    }
  }

  selectSlot(index) {
    if (index < 0 || index >= HOTBAR_SIZE) return;
    this.selected = index;
    const item = this.hotbar[index];
    this.renderer.setHeldItem(item ? ITEM[item]?.tile ?? blockTileFor(ITEM[item]?.block) : null);
    this.miningProgress = 0;
  }

  totalBlocksHeld() {
    return Object.entries(this.inventory)
      .filter(([item]) => item !== 'anchor_pylon')
      .reduce((sum, [, count]) => sum + count, 0);
  }

  // ---- targeting and interaction ------------------------------------------------------------
  getTarget() {
    const direction = this.player.forwardVector();
    const origin = { x: this.player.x, y: this.player.eyeY, z: this.player.z };
    return this.world.raycast(origin, direction, REACH);
  }

  // The player's own box decides whether a placement is legal, never the target block's box.
  canPlaceAt(x, y, z) {
    if (this.world.solid(x, y, z)) return false;
    return !this.player.intersectsBlock(x, y, z);
  }

  // While looking down at your own footing, the block lands one step forward instead: the
  // forgiving edge-bridging case the twist needs. This also works with the crosshair over the void.
  bridgePlacement(item) {
    if (!item || item === 'anchor_pylon') return null;
    if (this.player.pitch > -0.55) return null;
    const feetX = Math.floor(this.player.x);
    const feetY = Math.floor(this.player.y - 0.12);
    const feetZ = Math.floor(this.player.z);
    if (!this.world.solid(feetX, feetY, feetZ)) return null;
    const forwardX = -Math.sin(this.player.yaw);
    const forwardZ = -Math.cos(this.player.yaw);
    const dx = Math.abs(forwardX) > Math.abs(forwardZ) ? Math.sign(forwardX) : 0;
    const dz = dx === 0 ? Math.sign(forwardZ) : 0;
    const nx = feetX + dx;
    const nz = feetZ + dz;
    if (this.world.solid(nx, feetY, nz)) return null;
    if (this.player.intersectsBlock(nx, feetY, nz)) return null;
    return { x: nx, y: feetY, z: nz };
  }

  resolvePlacement(target, item) {
    const bridge = this.bridgePlacement(item);
    if (bridge) {
      const feetY = Math.floor(this.player.y - 0.12);
      const nearFooting = !target || (target.y === feetY
        && Math.abs(target.x + 0.5 - this.player.x) <= 2.2
        && Math.abs(target.z + 0.5 - this.player.z) <= 2.2);
      if (nearFooting) return bridge;
    }
    return {
      x: target.x + target.normal.x,
      y: target.y + target.normal.y,
      z: target.z + target.normal.z,
    };
  }

  placeSelected() {
    const item = this.hotbar[this.selected];
    if (!item || (this.inventory[item] || 0) <= 0) return;
    const target = this.getTarget();
    const bridge = this.bridgePlacement(item);
    if (!target && !bridge) return;
    const { x, y, z } = target ? this.resolvePlacement(target, item) : bridge;

    if (item === 'anchor_pylon') {
      if (!AnchorSystem.canPlace(this.world, this.player, x, y, z)) return;
      this.inventory[item]--;
      this.anchors.place(x, y, z, this.world);
      this.hud.toast('ANCHOR ONLINE — GROUND HELD', false);
      this.renderer.swingHeld();
      this.dirty = true;
      return;
    }

    if (!this.canPlaceAt(x, y, z)) return;
    const blockId = ITEM[item]?.block;
    if (!blockId) return;
    this.world.set(x, y, z, blockId);
    this.inventory[item]--;
    this.dirty = true;
    this.effects.spawn(x + 0.5, y + 0.5, z + 0.5, 0x00f0ff, {
      count: 6, speed: 1.4, up: 1.1, spread: 0.7, life: 0.4, gravity: 4,
    });
    this.audio.placeClick();
    this.renderer.swingHeld();
  }

  breakBlock(target) {
    const id = this.world.get(target.x, target.y, target.z);
    if (!id) return;
    const def = BLOCKS[id];
    const key = worldKey(target.x, target.y, target.z);
    const wasWarning = this.crumble.warnings.has(key);
    const multiplier = wasWarning ? 2 : 1;

    if (id === BLOCK.STABILIZER_CORE) {
      this.addItem('anchor_pylon', 1 * multiplier);
      this.hud.toast('STABILIZER CORE → ANCHOR PYLON READY', true);
    } else {
      const drops = this.dropsFor(id);
      for (const drop of drops) this.addItem(drop, multiplier);
      if (wasWarning) this.hud.toast('EDGE-MINED ×2', true);
    }

    this.crumble.warnings.delete(key);
    this.world.remove(target.x, target.y, target.z);
    this.dirty = true;
    const color = DROP_COLORS[id] ?? 0x00f0ff;
    this.effects.spawn(target.x + 0.5, target.y + 0.5, target.z + 0.5, color, {
      count: 14, speed: 2.4, up: 1.6, spread: 0.95, life: 0.75, gravity: 8,
    });
    this.audio.breakCrunch();
    this.miningProgress = 0;
    this.miningKey = null;
    this.renderer.showCracks(0, 0, 0, 0);
    this.renderer.hideTarget();
    this.renderer.swingHeld();
  }

  dropsFor(id) {
    switch (id) {
      case BLOCK.GRID_SLAB: return ['grid_slab'];
      case BLOCK.CARBON_TILE: return ['carbon_tile'];
      case BLOCK.BASALT_ROCK: return ['basalt_rock', 'carbon_tile'];
      case BLOCK.METAL_PLATE: return ['metal_plate'];
      case BLOCK.NEON_TURF: return ['neon_turf'];
      case BLOCK.DARK_WOOD: return ['dark_wood'];
      case BLOCK.GLOW_LEAF: return ['glow_leaf'];
      case BLOCK.GLASS: return ['glass'];
      default: return ['grid_slab'];
    }
  }

  updateMining(dt) {
    if (!this.input.leftDown) {
      this.miningProgress = 0;
      this.renderer.showCracks(0, 0, 0, 0);
      return;
    }
    const target = this.getTarget();
    if (!target) {
      this.miningProgress = 0;
      this.miningKey = null;
      this.renderer.showCracks(0, 0, 0, 0);
      return;
    }
    const key = worldKey(target.x, target.y, target.z);
    if (key !== this.miningKey) {
      this.miningKey = key;
      this.miningProgress = 0;
    }
    const def = BLOCKS[target.id];
    const duration = 0.2 + (def?.hardness ?? 0.3) * 0.45;
    this.miningProgress += dt / duration;
    this.renderer.showCracks(target.x, target.y, target.z, this.miningProgress);
    this.mineSoundTimer += dt;
    if (this.mineSoundTimer > 0.12) {
      this.mineSoundTimer = 0;
      this.audio.mineTick((def?.hardness ?? 0.3) > 0.45);
    }
    if (this.miningProgress >= 1) this.breakBlock(target);
  }

  updateGhost() {
    const target = this.getTarget();
    const item = this.hotbar[this.selected];
    const bridge = this.bridgePlacement(item);
    if ((!target && !bridge) || this.state !== 'playing') {
      this.renderer.hideGhost();
      this.renderer.hideTarget();
      return;
    }
    if (target) this.renderer.showTarget(target.x, target.y, target.z);
    else this.renderer.hideTarget();
    if (!item) {
      this.renderer.hideGhost();
      return;
    }
    const { x, y, z } = target ? this.resolvePlacement(target, item) : bridge;
    const have = (this.inventory[item] || 0) > 0;
    let valid = have;
    if (item === 'anchor_pylon') valid = valid && AnchorSystem.canPlace(this.world, this.player, x, y, z);
    else valid = valid && this.canPlaceAt(x, y, z);
    this.renderer.showGhost(x, y, z, ITEM[item]?.tile, valid);
  }

  // ---- run rules ---------------------------------------------------------------------------
  loseLife(reason) {
    if (this.state !== 'playing') return;
    this.lives--;
    this.audio.fallWhoosh();
    this.audio.respawnGlitch();
    this.hud.glitchFlash();
    if (this.lives <= 0) {
      this.endRun('lose', 'SIGNAL LOST', reason || 'No power cells remain.');
      return;
    }
    this.player.teleport(SPAWN.x, SPAWN.y, SPAWN.z, this.player.yaw);
    this.crumble.warnings.forEach(() => {});
    if (this.totalBlocksHeld() < 8) {
      const grant = 8 - this.totalBlocksHeld();
      this.addItem('grid_slab', grant);
      this.hud.toast(`EMERGENCY SLABS +${grant}`, true);
    }
    this.hud.toast(`VOID RECLAIM — ${this.lives} POWER CELL${this.lives === 1 ? '' : 'S'} LEFT`, true);
  }

  onShardCollected(shard, total) {
    this.shardsCollected = total;
    this.hud.toast(`DATA SHARD ${total}/12 SECURED`, false);
    if (total >= 12) this.endRun('win');
  }

  endRun(result, code = '', copy = '') {
    if (this.state === 'won' || this.state === 'lost') return;
    this.state = result === 'win' ? 'won' : 'lost';
    this.miningHeld = false;
    this.miningProgress = 0;
    this.renderer.hideGhost();
    this.renderer.hideTarget();
    this.renderer.showCracks(0, 0, 0, 0);
    this.lockIntentional = true;
    this.input.releaseLock();
    this.audio.setRumble(0);
    const stats = {
      time: this.hud.formatTime(this.runTime),
      integrity: Math.max(0, Math.round(this.integrity)),
      shards: this.shardsCollected,
      anchors: this.anchors.count(),
      code,
      copy,
    };
    if (result === 'win') {
      this.audio.winSting();
      this.screens.showWin(stats);
    } else {
      this.audio.loseSting();
      this.screens.showLose(stats);
    }
    this.hud.show(true);
    setTimeout(() => { this.lockIntentional = false; }, 100);
  }

  hudState() {
    return {
      lives: this.lives,
      integrity: this.integrity,
      timeLeft: Math.max(0, RUN_SECONDS - this.runTime),
      shards: this.shardsCollected,
      inventory: this.inventory,
      hotbar: this.hotbar,
      selected: this.selected,
      countsKey: this.hotbar.map((item) => (item ? this.inventory[item] || 0 : 0)).join(','),
      signal: this.shards ? this.shards.signalStrength(this.player) : 0,
      mining: this.miningProgress,
    };
  }

  // ---- per-frame ---------------------------------------------------------------------------
  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;

    if (this.state === 'playing' && !this.shot) {
      this.player.update(dt, this.input, this.world);
      this.runTime += dt;
      this.crumble.update(dt, this.anchors, () => { this.dirty = true; });
      if (this.anchors.update(dt, this.time, this.world, this.crumble, this.player)) this.dirty = true;
      this.shards.update(dt, this.time, this.player, this.renderer.camera, (shard, total) => this.onShardCollected(shard, total));
      this.updateMining(dt);
      this.updateGhost();

      this.integrityTimer += dt;
      if (this.integrityTimer > 0.22) {
        this.integrityTimer = 0;
        this.integrity = this.world.mainIntegrity();
      }

      if (this.player.y < -15) this.loseLife('Fell into the void.');
      if (this.state === 'playing' && this.integrity <= 0) {
        this.endRun('lose', 'INTEGRITY 0%', 'The main island has been consumed.');
      }
      if (this.state === 'playing' && this.runTime >= RUN_SECONDS) {
        this.endRun('lose', 'VOID CLOCK 00:00', 'The sky finished deleting the isles.');
      }

      const nearWarnings = this.crumble.warningCountNear(this.player, 15);
      this.audio.setRumble(Math.min(0.5, nearWarnings * 0.09));
    } else if (this.state === 'title') {
      this.titleTime += dt;
      this.crumble.update(dt, this.anchors, () => { this.dirty = true; });
      this.shards.update(dt, this.time, this.player, this.renderer.camera, null);
      this.audio.setRumble(0);
    } else if (this.shot) {
      this.shot.update(dt, this.time);
    }

    if (this.dirty) {
      this.renderer.buildWorldMesh(this.world, this.crumble?.warnings);
      this.dirty = false;
      this.crumble && (this.crumble.dirty = false);
    } else if (this.crumble?.dirty) {
      this.renderer.buildWorldMesh(this.world, this.crumble.warnings);
      this.crumble.dirty = false;
    }

    this.renderer.animateWarnings(this.time);
    this.sky.update(dt, this.renderer.camera);
    this.drones.update(dt, this.time);
    this.effects.update(dt);

    // Camera: title orbit, shot override, or first-person.
    if (this.state === 'title' && !this.shot) {
      const angle = 0.55 + this.titleTime * 0.075;
      const radius = 46;
      this.renderer.camera.position.set(Math.cos(angle) * radius, 22, Math.sin(angle) * radius);
      this.renderer.camera.lookAt(-2, 0, 0);
      this.renderer.camera.rotation.order = 'YXZ';
    } else if (this.shot) {
      this.shot.applyCamera(this.renderer.camera, this.player);
    } else {
      this.renderer.setCameraFromPlayer(this.player);
    }

    if (this.state === 'playing') {
      this.hud.update(this.hudState());
      this.renderer.updateHeld(dt, this.time, this.player.sprinting);
    }

    this.renderer.render(this.state !== 'title');
    requestAnimationFrame((time) => this.loop(time));
  }

  exposeTestHooks() {
    // Small read-only window for automated input tests and the screenshot scenes.
    window.__glitch = {
      game: this,
      status: () => ({
        state: this.state,
        lives: this.lives,
        shards: this.shardsCollected,
        integrity: Math.round(this.integrity * 10) / 10,
        timeLeft: Math.round((RUN_SECONDS - this.runTime) * 10) / 10,
        x: Math.round(this.player.x * 100) / 100,
        y: Math.round(this.player.y * 100) / 100,
        z: Math.round(this.player.z * 100) / 100,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        selected: this.selected,
        inventory: { ...this.inventory },
        hotbar: [...this.hotbar],
        anchors: this.anchors.count(),
        collected: this.world?.shards.filter((shard) => shard.collected).length ?? 0,
        warnings: this.crumble?.warnings.size ?? 0,
        target: this.getTarget(),
        onGround: this.player.onGround,
        locked: this.input.locked,
      }),
      look: (yaw, pitch) => {
        this.player.yaw = yaw;
        this.player.pitch = pitch;
      },
      teleport: (x, y, z) => this.player.teleport(x, y, z, this.player.yaw),
      setSlot: (index) => this.selectSlot(index),
      blockAt: (x, y, z) => this.world.get(x, y, z),
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
