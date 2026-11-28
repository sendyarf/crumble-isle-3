// Drives the perimeter HUD: power cells, integrity segments, void clock, shard pips, the shard
// signal meter, the hotbar and toasts. Only writes what changed, once per frame at most.

import { ITEM, textureDataURL } from './blocks.js';

const iconCache = new Map();

function iconFor(item) {
  if (!item) return '';
  if (!iconCache.has(item)) {
    const tile = ITEM[item]?.tile ?? 'grid_slab';
    iconCache.set(item, textureDataURL(tile, 48));
  }
  return iconCache.get(item);
}

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.lifeCells = [...document.querySelectorAll('.life-cell')];
    this.integrityWrap = document.querySelector('.hud-integrity');
    this.integrityValue = document.getElementById('integrity-value');
    this.integritySegments = [...document.querySelectorAll('#integrity-bar span')];
    this.clock = document.getElementById('clock');
    this.shardCount = document.getElementById('shard-count');
    this.shardPips = [...document.querySelectorAll('#shard-pips span')];
    this.signalBars = [...document.querySelectorAll('#signal-bars span')];
    this.slots = [...document.querySelectorAll('.slot')];
    this.mineRing = document.getElementById('mine-ring');
    this.toastRoot = document.getElementById('toasts');
    this.flash = document.getElementById('flash');
    this.cache = {};
  }

  show(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  formatTime(seconds) {
    const clamped = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(clamped / 60);
    const rest = clamped % 60;
    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  update(state) {
    if (state.lives !== this.cache.lives) {
      this.lifeCells.forEach((cell, index) => cell.classList.toggle('lost', index >= state.lives));
      this.cache.lives = state.lives;
    }

    const segments = Math.max(0, Math.min(16, Math.round((state.integrity / 100) * 16)));
    if (segments !== this.cache.segments) {
      this.integritySegments.forEach((segment, index) => segment.classList.toggle('on', index < segments));
      this.cache.segments = segments;
    }
    const integrityRounded = Math.max(0, Math.round(state.integrity));
    if (integrityRounded !== this.cache.integrityText) {
      this.integrityValue.innerHTML = `${integrityRounded}<span class="unit">%</span>`;
      this.cache.integrityText = integrityRounded;
    }
    const low = state.integrity < 25;
    if (low !== this.cache.low) {
      this.integrityWrap.classList.toggle('low', low);
      this.cache.low = low;
    }
    const timeText = this.formatTime(state.timeLeft);
    if (timeText !== this.cache.timeText) {
      this.clock.textContent = timeText;
      this.cache.timeText = timeText;
    }

    if (state.shards !== this.cache.shards) {
      this.shardCount.innerHTML = `${state.shards}<span class="unit">/12</span>`;
      this.shardPips.forEach((pip, index) => pip.classList.toggle('on', index < state.shards));
      this.cache.shards = state.shards;
    }

    if (state.signal !== this.cache.signal) {
      this.signalBars.forEach((bar, index) => {
        const on = index < state.signal;
        bar.classList.toggle('on', on);
        bar.classList.toggle('hot', on && index >= 3 && state.signal >= 4);
      });
      this.cache.signal = state.signal;
    }

    const hotbarKey = state.hotbar.join('|');
    if (hotbarKey !== this.cache.hotbarKey || state.selected !== this.cache.selected || state.countsKey !== this.cache.countsKey) {
      this.slots.forEach((slot, index) => {
        const item = state.hotbar[index];
        const count = item ? state.inventory[item] || 0 : 0;
        slot.classList.toggle('selected', index === state.selected);
        slot.classList.toggle('empty', !item || count <= 0);
        const icon = slot.querySelector('.slot-icon');
        const image = iconFor(item);
        if (icon.dataset.icon !== image) {
          icon.style.backgroundImage = image ? `url("${image}")` : '';
          icon.dataset.icon = image;
        }
        const countElement = slot.querySelector('.slot-count');
        const text = item ? String(count) : '';
        if (countElement.textContent !== text) countElement.textContent = text;
      });
      this.cache.hotbarKey = hotbarKey;
      this.cache.selected = state.selected;
      this.cache.countsKey = state.countsKey;
    }

    const ring = Math.max(0, Math.min(1, state.mining || 0));
    if (ring !== this.cache.mining) {
      this.mineRing.style.setProperty('--mine', ring.toFixed(3));
      this.cache.mining = ring;
    }
  }

  toast(text, amber = false) {
    const toast = document.createElement('div');
    toast.className = `toast cyber-panel${amber ? ' amber' : ''}`;
    const inner = document.createElement('div');
    inner.className = 'panel-inner';
    inner.textContent = text;
    toast.appendChild(inner);
    this.toastRoot.appendChild(toast);
    while (this.toastRoot.children.length > 3) this.toastRoot.removeChild(this.toastRoot.firstChild);
    setTimeout(() => toast.classList.add('fade'), 2100);
    setTimeout(() => toast.remove(), 2700);
  }

  glitchFlash() {
    this.flash.classList.remove('active');
    // Restart the CSS animation.
    void this.flash.offsetWidth;
    this.flash.classList.add('active');
  }
}
