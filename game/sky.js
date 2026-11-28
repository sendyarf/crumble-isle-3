// The cyberpunk sky: gradient dome with stars and aurora ribbons, a ringed planet landmark,
// silhouetted monolith towers, clouds far below the islands, the void's cyan wireframe grid and
// drifting ember particles. Built entirely from generated materials.

import * as THREE from 'three';
import { sparkSprite } from './effects.js';

const CYAN = new THREE.Color(0x00f0ff);
const AMBER = new THREE.Color(0xffb000);

function makeDome() {
  const geometry = new THREE.SphereGeometry(900, 48, 32);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x05070e) },
      uMid: { value: new THREE.Color(0x131b33) },
      uHorizon: { value: new THREE.Color(0xffb000) },
      uBelow: { value: new THREE.Color(0x04060c) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uBelow;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(uMid, uTop, smoothstep(0.0, 0.55, h));

        // Thin amber glow band hugging the horizon, with mauve haze above it.
        float band = exp(-pow(max(h + 0.012, 0.0) * 12.0, 2.0));
        col += uHorizon * band * 0.52;
        float haze = exp(-pow(max(h + 0.005, 0.0) * 4.2, 2.0));
        col += vec3(0.20, 0.09, 0.22) * haze * 0.55;
        float lowGlow = exp(-pow(max(h + 0.002, 0.0) * 26.0, 2.0));
        col += vec3(1.0, 0.42, 0.04) * lowGlow * 0.4;
        // A fine cyan seam where the sky meets the void.
        col += vec3(0.0, 0.55, 0.65) * exp(-pow(abs(h + 0.004) * 42.0, 2.0)) * 0.28;

        if (h < 0.0) {
          col = mix(col, uBelow, smoothstep(0.0, -0.4, h));
        }

        // Stars above the glow band.
        float az = atan(dir.z, dir.x);
        vec2 starUV = floor(vec2(az * 55.0, h * 130.0));
        float star = step(0.9965, hash21(starUV));
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + hash21(starUV + 3.0) * 6.2831);
        col += vec3(0.65, 0.9, 1.0) * star * twinkle * smoothstep(0.2, 0.45, h) * 1.9;
        vec2 starUV2 = floor(vec2(az * 33.0 + 4.0, h * 78.0 + 9.0));
        float star2 = step(0.998, hash21(starUV2));
        col += vec3(1.0, 0.7, 0.25) * star2 * smoothstep(0.16, 0.36, h) * 1.0;

        // Cyan aurora ribbons drifting high above.
        float r1 = exp(-pow((h - (0.30 + 0.06 * sin(az * 2.0 + uTime * 0.05))) * 18.0, 2.0));
        float ribbon1 = r1 * (0.6 + 0.4 * sin(az * 7.0 - uTime * 0.12));
        float r2 = exp(-pow((h - (0.44 + 0.04 * sin(az * 3.0 - uTime * 0.07))) * 26.0, 2.0));
        float ribbon2 = r2 * (0.5 + 0.5 * sin(az * 11.0 + uTime * 0.17));
        col += vec3(0.0, 0.85, 1.0) * (ribbon1 * 0.5 + ribbon2 * 0.3);
        float r3 = exp(-pow((h - (0.17 + 0.03 * sin(az * 5.0 + uTime * 0.09))) * 40.0, 2.0));
        col += vec3(0.0, 0.6, 0.8) * r3 * (0.4 + 0.3 * sin(az * 9.0 + uTime * 0.2)) * 0.5;

        // A faint cyan latitude grid in the lower sky, fading into the horizon.
        float lat = abs(fract(h * 14.0) - 0.5);
        float latLine = smoothstep(0.47, 0.5, lat) * smoothstep(0.06, -0.25, h) * 0.1;
        float lonLine = smoothstep(0.47, 0.5, abs(fract(az * 6.2831 / 12.0 * 2.0) - 0.5)) * smoothstep(0.05, -0.2, h) * 0.06;
        col += vec3(0.0, 0.85, 1.0) * (latLine + lonLine);

        // Horizon haze that keeps the sky from banding.
        col += uHorizon * 0.06 * exp(-abs(h) * 12.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

function planetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, '#26384f');
  gradient.addColorStop(0.45, '#172536');
  gradient.addColorStop(1, '#0a1220');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(0,240,255,0.12)' : 'rgba(255,176,0,0.07)';
    ctx.fillRect(0, 18 + i * 14, 256, 4 + (i % 3));
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 256;
    const y = 20 + Math.random() * 95;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,176,0,0.55)' : 'rgba(120,220,240,0.35)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makePlanet() {
  const group = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(56, 40, 28),
    new THREE.MeshBasicMaterial({ map: planetTexture(), fog: false }),
  );
  group.add(planet);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sparkSprite(), color: 0x2a5f7a, transparent: true, opacity: 0.28,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  glow.scale.set(190, 190, 1);
  group.add(glow);
  const rimGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sparkSprite(), color: 0x4fb8d8, transparent: true, opacity: 0.2,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  rimGlow.scale.set(250, 250, 1);
  group.add(rimGlow);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: 0xffb000, transparent: true, opacity: 0.22, side: THREE.DoubleSide,
    depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(70, 88, 72), ringMaterial);
  ring.rotation.x = Math.PI / 2.3;
  ring.rotation.y = 0.2;
  group.add(ring);
  const ring2 = new THREE.Mesh(
    new THREE.RingGeometry(52, 56, 64),
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }),
  );
  ring2.rotation.x = Math.PI / 2.3;
  ring2.rotation.y = 0.2;
  group.add(ring2);
  group.position.set(-250, 82, -330);
  group.rotation.z = -0.18;
  return group;
}

function monolithTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#060a12';
  ctx.fillRect(0, 0, 64, 256);
  for (let y = 6; y < 250; y += 7) {
    for (let x = 4; x < 60; x += 6) {
      if (Math.random() > 0.86) {
        ctx.fillStyle = Math.random() > 0.35 ? 'rgba(0,240,255,0.75)' : 'rgba(255,176,0,0.8)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  ctx.fillStyle = 'rgba(0,240,255,0.3)';
  ctx.fillRect(0, 0, 1, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeMonoliths() {
  const group = new THREE.Group();
  const sideTexture = monolithTexture();
  const material = new THREE.MeshBasicMaterial({ map: sideTexture, color: 0x8899aa, fog: false });
  const topMaterial = new THREE.MeshBasicMaterial({ color: 0x060a12, fog: false });
  const random = (() => {
    let s = 991;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  })();
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + random() * 0.2;
    const distance = 330 + random() * 220;
    const width = 10 + random() * 18;
    const height = 50 + random() * 120;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, width),
      [material, material, topMaterial, topMaterial, material, material],
    );
    box.position.set(Math.cos(angle) * distance, -22 + height / 2, Math.sin(angle) * distance);
    box.rotation.y = random() * 0.8;
    group.add(box);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(box.geometry),
      new THREE.LineBasicMaterial({ color: 0x00c0d8, transparent: true, opacity: 0.16, fog: false }),
    );
    box.add(edges);
  }
  return group;
}

function cloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 40 + Math.random() * 176;
    const y = 70 + Math.random() * 110;
    const r = 24 + Math.random() * 48;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(255,255,255,0.22)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.08)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeClouds() {
  const group = new THREE.Group();
  const texture = cloudTexture();
  const random = (() => {
    let s = 3571;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  })();
  for (let i = 0; i < 16; i++) {
    const material = new THREE.SpriteMaterial({
      map: texture, color: i % 3 === 0 ? 0x5a4020 : 0x2a3a4c, transparent: true,
      opacity: 0.34 + random() * 0.16, depthWrite: false, fog: false,
    });
    const sprite = new THREE.Sprite(material);
    const angle = random() * Math.PI * 2;
    const distance = 30 + random() * 150;
    sprite.position.set(Math.cos(angle) * distance, -38 - random() * 24, Math.sin(angle) * distance);
    const scale = 55 + random() * 110;
    sprite.scale.set(scale, scale * 0.55, 1);
    group.add(sprite);
  }
  return group;
}

function makeVoidGrid() {
  const geometry = new THREE.PlaneGeometry(2600, 2600);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vWorld;
      uniform float uTime;
      void main() {
        vec2 cell = vWorld.xz / 12.0;
        vec2 grid = abs(fract(cell - 0.5) - 0.5) / fwidth(cell);
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);
        vec2 cell2 = vWorld.xz / 60.0;
        vec2 grid2 = abs(fract(cell2 - 0.5) - 0.5) / fwidth(cell2);
        float line2 = 1.0 - min(min(grid2.x, grid2.y), 1.0);
        float distance = length(vWorld.xz);
        float fade = exp(-distance * 0.0065);
        float pulse = 0.55 + 0.45 * sin(distance * 0.05 - uTime * 0.6);
        vec3 color = vec3(0.0, 0.9, 1.0) * (line * 0.4 + line2 * 0.8) * fade * pulse;
        gl_FragColor = vec4(color, (line * 0.18 + line2 * 0.35) * fade);
      }
    `,
  });
  const plane = new THREE.Mesh(geometry, material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -95;
  plane.renderOrder = -5;
  return plane;
}

function makeEmbers() {
  const count = 260;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 10 + Math.random() * 110;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = -55 + Math.random() * 90;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    const color = Math.random() > 0.35 ? CYAN : AMBER;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    speeds[i] = 0.4 + Math.random() * 1.2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.5,
    map: sparkSprite(),
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, positions, speeds, geometry };
}

export class SkyEnvironment {
  constructor(scene) {
    this.scene = scene;
    this.dome = makeDome();
    this.scene.add(this.dome);
    this.planet = makePlanet();
    this.scene.add(this.planet);
    this.monoliths = makeMonoliths();
    this.scene.add(this.monoliths);
    this.clouds = makeClouds();
    this.scene.add(this.clouds);
    this.grid = makeVoidGrid();
    this.scene.add(this.grid);
    this.embers = makeEmbers();
    this.scene.add(this.embers.points);
    this.time = 0;
  }

  update(dt, camera) {
    this.time += dt;
    this.dome.position.copy(camera.position);
    this.dome.material.uniforms.uTime.value = this.time;
    this.grid.material.uniforms.uTime.value = this.time;
    this.planet.rotation.y += dt * 0.005;
    this.clouds.rotation.y += dt * 0.004;
    this.monoliths.rotation.y += dt * 0.0008;

    const { positions, speeds, geometry } = this.embers;
    for (let i = 0; i < speeds.length; i++) {
      positions[i * 3 + 1] += speeds[i] * dt;
      if (positions[i * 3 + 1] > 55) {
        positions[i * 3 + 1] = -58;
        const angle = Math.random() * Math.PI * 2;
        const radius = 10 + Math.random() * 110;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
      }
    }
    geometry.attributes.position.needsUpdate = true;
  }
}
