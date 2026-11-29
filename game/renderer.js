// Scene, camera, face-culled voxel meshing, the placement ghost, the mining crack overlay and
// the first-person held-block viewmodel. Everything the player sees of the islands is built here.

import * as THREE from 'three';
import { BLOCKS, blockAtlas, blockSwatch, crackTexture, warningTexture } from './blocks.js';
import { worldKey } from './world.js';
import { sparkSprite } from './effects.js';

const FACES = [
  { dir: [1, 0, 0], shade: 0.78, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.92, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], shade: 1.32, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.42, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.9, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], shade: 1.04, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

function tileHash(x, y, z) {
  let h = Math.imul(x + 91, 374761393) ^ Math.imul(y + 47, 668265263) ^ Math.imul(z + 13, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return 0.9 + (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 0.17;
}

export class VoxelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = true;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x080c16, 0.0065);
    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.06, 1400);
    this.camera.rotation.order = 'YXZ';

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.atlas = blockAtlas();
    this.atlasTexture = new THREE.CanvasTexture(this.atlas.canvas);
    this.atlasTexture.magFilter = THREE.NearestFilter;
    this.atlasTexture.minFilter = THREE.LinearFilter;
    this.atlasTexture.generateMipmaps = false;
    this.atlasTexture.colorSpace = THREE.SRGBColorSpace;

    this.solidMaterial = new THREE.MeshBasicMaterial({ map: this.atlasTexture, vertexColors: true });
    this.rimMaterial = new THREE.LineBasicMaterial({
      color: 0x00f0ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.warningGlowMaterial = new THREE.PointsMaterial({
      size: 2.6, map: sparkSprite(), color: 0xffb000, transparent: true, opacity: 0.8,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.glassMaterial = new THREE.MeshBasicMaterial({
      map: this.atlasTexture, vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false,
    });

    this.warningTexture = new THREE.CanvasTexture(warningTexture());
    this.warningTexture.magFilter = THREE.NearestFilter;
    this.warningTexture.colorSpace = THREE.SRGBColorSpace;
    this.warningMaterial = new THREE.MeshBasicMaterial({ map: this.warningTexture, color: 0xffb000 });

    this.crackTextures = [1, 2, 3, 4].map((stage) => {
      const texture = new THREE.CanvasTexture(crackTexture(stage));
      texture.magFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    });
    this.crackMaterial = new THREE.MeshBasicMaterial({
      map: this.crackTextures[0], transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    this.crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), this.crackMaterial);
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);

    this.outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.outlineMaterial = new THREE.LineBasicMaterial({ color: 0x9ffcff, transparent: true, opacity: 0.85 });
    this.outline = new THREE.LineSegments(this.outlineGeometry, this.outlineMaterial);
    this.outline.visible = false;
    this.scene.add(this.outline);

    this.ghost = this.makeGhost();
    this.scene.add(this.ghost);

    this.buildHeldItemViewmodel();
    this.resize();
  }

  // ---- world meshing -----------------------------------------------------------------------
  buildWorldMesh(world, warnings) {
    for (const child of this.worldGroup.children) {
      child.geometry?.dispose?.();
      if (child.material && child.material !== this.solidMaterial && child.material !== this.glassMaterial
        && child.material !== this.warningMaterial && child.material !== this.rimMaterial
        && child.material !== this.warningGlowMaterial) {
        child.material.dispose?.();
      }
    }
    this.worldGroup.clear();

    const solid = { pos: [], uv: [], col: [], idx: [] };
    const glass = { pos: [], uv: [], col: [], idx: [] };
    const warning = { pos: [], uv: [], col: [], idx: [] };
    const atlas = this.atlas;

    for (const [key, id] of world.blocks) {
      const [x, y, z] = key.split(',').map(Number);
      const def = BLOCKS[id];
      if (!def) continue;
      const isWarning = warnings && warnings.has(key);
      let target = solid;
      let tile = def.tile;
      if (def.transparent) target = glass;
      if (isWarning) {
        target = warning;
        tile = 'warning_crack';
      }
      const uv = atlas.uv(tile);
      const jitter = tileHash(x, y, z);
      // Rim blocks catch the neon a little more strongly, so island silhouettes glow.
      const rim = !world.solid(x + 1, y, z) || !world.solid(x - 1, y, z)
        || !world.solid(x, y, z + 1) || !world.solid(x, y, z - 1);
      for (const face of FACES) {
        const [nx, ny, nz] = face.dir;
        if (world.solid(x + nx, y + ny, z + nz)) continue;
        const base = target.pos.length / 3;
        for (const [cx, cy, cz] of face.corners) {
          target.pos.push(x + cx, y + cy, z + cz);
        }
        target.uv.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);
        for (let i = 0; i < 4; i++) {
          let shade = face.shade * jitter;
          if (isWarning) shade = 1;
          if (rim && !isWarning) target.col.push(shade * 0.9, shade * 1.05, shade * 1.12);
          else target.col.push(shade, shade, shade);
        }
        target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }

    const solidMesh = this.meshFrom(solid, this.solidMaterial);
    if (solidMesh) this.worldGroup.add(solidMesh);
    this.buildRimLines(world);
    const glassMesh = this.meshFrom(glass, this.glassMaterial);
    if (glassMesh) this.worldGroup.add(glassMesh);
    this.warningMesh = this.meshFrom(warning, this.warningMaterial);
    if (this.warningMesh) this.worldGroup.add(this.warningMesh);
    this.buildWarningGlow(warnings);
  }

  // A thin additive line traces the top contour of every island, so the silhouette glows
  // against the void even when the screenshot is shrunk to a thumbnail.
  buildRimLines(world) {
    const positions = [];
    for (const [key, id] of world.blocks) {
      if (!id) continue;
      // Landmark voxels (the mech tower and robot wrecks) keep their own materials clean;
      // the island contours still glow around them.
      if (world.landmark && world.landmark.has(key)) continue;
      const [x, y, z] = key.split(',').map(Number);
      if (world.solid(x, y + 1, z)) continue;
      if (Math.abs(y) > 12) continue;
      const top = y + 1.012;
      if (!world.solid(x + 1, y, z)) positions.push(x + 1, top, z, x + 1, top, z + 1);
      if (!world.solid(x - 1, y, z)) positions.push(x, top, z + 1, x, top, z);
      if (!world.solid(x, y, z + 1)) positions.push(x + 1, top, z + 1, x, top, z + 1);
      if (!world.solid(x, y, z - 1)) positions.push(x, top, z, x + 1, top, z);
    }
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geometry, this.rimMaterial);
    lines.frustumCulled = false;
    this.worldGroup.add(lines);
  }

  // Amber sparks hovering on warning blocks make the crumbling rim legible from far away.
  buildWarningGlow(warnings) {
    if (!warnings || !warnings.size) return;
    const positions = [];
    for (const key of warnings.keys()) {
      const [x, y, z] = key.split(',').map(Number);
      positions.push(x + 0.5, y + 1.2, z + 0.5);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, this.warningGlowMaterial);
    points.frustumCulled = false;
    this.worldGroup.add(points);
  }

  meshFrom(data, material) {
    if (!data.pos.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    geometry.setIndex(data.idx);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  // ---- interaction feedback ----------------------------------------------------------------
  makeGhost() {
    const group = new THREE.Group();
    this.ghostMaterial = new THREE.MeshBasicMaterial({
      color: 0x00f0ff, transparent: true, opacity: 0.22, depthWrite: false,
    });
    this.ghostFill = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.98), this.ghostMaterial);
    group.add(this.ghostFill);
    this.ghostEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x9ffcff, transparent: true, opacity: 0.95 }),
    );
    group.add(this.ghostEdges);
    group.visible = false;
    group.renderOrder = 5;
    return group;
  }

  showGhost(x, y, z, itemTile, valid) {
    this.ghost.visible = true;
    this.ghost.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.ghostMaterial.color.setHex(valid ? 0x00f0ff : 0xff4a2a);
    this.ghostEdges.material.color.setHex(valid ? 0x9ffcff : 0xffb000);
    if (itemTile && this.ghostTile !== itemTile) {
      this.ghostTile = itemTile;
      const texture = new THREE.CanvasTexture(blockSwatch(itemTile, 32));
      texture.magFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      this.ghostFill.material = new THREE.MeshBasicMaterial({
        map: texture, transparent: true, opacity: 0.4, depthWrite: false,
      });
    }
  }

  hideGhost() {
    this.ghost.visible = false;
  }

  showTarget(x, y, z) {
    this.outline.visible = true;
    this.outline.position.set(x + 0.5, y + 0.5, z + 0.5);
  }

  hideTarget() {
    this.outline.visible = false;
    this.crackMesh.visible = false;
  }

  showCracks(x, y, z, progress) {
    if (progress <= 0) {
      this.crackMesh.visible = false;
      return;
    }
    const stage = Math.max(1, Math.min(4, Math.ceil(progress * 4)));
    this.crackMesh.visible = true;
    this.crackMesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.crackMaterial.map = this.crackTextures[stage - 1];
  }

  animateWarnings(time) {
    if (!this.warningMaterial) return;
    const pulse = 0.72 + Math.sin(time * 7.5) * 0.28;
    this.warningMaterial.color.setRGB(1.0 * pulse, 0.62 * pulse, 0.05 * pulse);
  }

  // ---- held item viewmodel -----------------------------------------------------------------
  buildHeldItemViewmodel() {
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(48, 1, 0.01, 10);
    this.viewCamera.position.set(0, 0, 0);
    this.viewCamera.lookAt(0, 0, -1);
    this.heldGroup = new THREE.Group();
    this.heldGroup.position.set(0.8, -0.54, -2.4);
    this.heldGroup.rotation.set(0.25, -0.55, 0.16);
    this.viewScene.add(this.heldGroup);
    this.heldMesh = null;
    this.heldTile = null;
    this.heldBounce = 0;
  }

  setHeldItem(tile) {
    if (tile === this.heldTile) return;
    this.heldTile = tile;
    this.heldGroup.visible = Boolean(tile);
    if (!tile) return;
    if (this.heldMesh) {
      this.heldGroup.remove(this.heldMesh);
      this.heldMesh.geometry.dispose();
      this.heldMesh.material.map?.dispose();
      this.heldMesh.material.dispose();
    }
    const texture = new THREE.CanvasTexture(blockSwatch(tile, 64));
    texture.magFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.BoxGeometry(0.36, 0.36, 0.36);
    this.heldMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture }));
    this.heldGroup.add(this.heldMesh);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0x9ffcff, transparent: true, opacity: 0.8 }),
    );
    this.heldMesh.add(edges);
  }

  swingHeld() {
    this.heldBounce = 1;
  }

  updateHeld(dt, time, sprinting) {
    this.heldBounce = Math.max(0, this.heldBounce - dt * 3.5);
    const bob = Math.sin(time * (sprinting ? 11 : 6)) * (sprinting ? 0.018 : 0.008);
    this.heldGroup.position.y = -0.54 + bob - this.heldBounce * 0.12;
    this.heldGroup.rotation.z = 0.16 + Math.sin(time * 3) * 0.03 - this.heldBounce * 0.5;
    this.heldGroup.rotation.x = 0.25 + this.heldBounce * 0.4;
  }

  // ---- frame -------------------------------------------------------------------------------
  setCameraFromPlayer(player) {
    this.camera.position.set(player.x, player.y + player.eyeHeight, player.z);
    this.camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }

  render(showHeld = true) {
    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);
    if (!showHeld) {
      this.renderer.autoClear = true;
      return;
    }
    // Held item over the world, in its own scene so it never clips into blocks.
    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    this.renderer.render(this.viewScene, this.viewCamera);
    this.renderer.autoClear = true;
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.viewCamera.aspect = width / height;
    this.viewCamera.updateProjectionMatrix();
    // Keep the held block in the lower-right corner on any aspect ratio.
    this.viewCamera.setViewOffset(width, height, 0, 0, width, height);
  }
}

export function blockTileFor(id) {
  return BLOCKS[id] ? BLOCKS[id].tile : 'grid_slab';
}

export function warningKeyOf(x, y, z) {
  return worldKey(x, y, z);
}
