// First-person controller: walking, sprinting, jumping, gravity, AABB-vs-voxel collision and the
// edge-catch clamp that keeps bridging over the void safe.

const HALF_WIDTH = 0.3;
const HEIGHT = 1.8;
const GRAVITY = 26;
const JUMP_SPEED = Math.sqrt(2 * GRAVITY * 1.28);
const WALK_SPEED = 4.5;
const SPRINT_SPEED = 7.0;
const ACCELERATION = 46;
const AIR_ACCELERATION = 15;
const FRICTION = 34;

export class Player {
  constructor(spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.PI;
    this.pitch = -0.08;
    this.onGround = false;
    this.eyeHeight = 1.62;
    this.sprinting = false;
    this.moving = false;
    this.edgeCaught = false;
    this.jumpBuffer = 0;
    this.fallDistance = 0;
    this.walkTime = 0;
  }

  teleport(x, y, z, yaw = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = yaw;
    this.pitch = -0.08;
    this.fallDistance = 0;
  }

  // Rotation is driven by mouse deltas from input.js.
  look(dx, dy, sensitivity = 0.0022) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  get eyeY() {
    return this.y + this.eyeHeight;
  }

  forwardVector() {
    const cosPitch = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cosPitch,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cosPitch,
    };
  }

  update(dt, input, world) {
    const wish = input.moveVector();
    const sprinting = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    this.sprinting = sprinting && (wish.x !== 0 || wish.z !== 0);
    const targetSpeed = this.sprinting ? SPRINT_SPEED : WALK_SPEED;

    // Camera-relative movement.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // Forward is (-sin yaw, -cos yaw); right is (cos yaw, -sin yaw).
    let wishX = wish.x * cos + wish.z * sin;
    let wishZ = -wish.x * sin + wish.z * cos;
    const length = Math.hypot(wishX, wishZ);
    if (length > 1) {
      wishX /= length;
      wishZ /= length;
    }
    this.moving = length > 0.01;

    const accel = this.onGround ? ACCELERATION : AIR_ACCELERATION;
    this.vx += (wishX * targetSpeed - this.vx) * Math.min(1, accel * dt / Math.max(1, targetSpeed));
    this.vz += (wishZ * targetSpeed - this.vz) * Math.min(1, accel * dt / Math.max(1, targetSpeed));
    if (!this.moving && this.onGround) {
      const damping = Math.max(0, 1 - FRICTION * dt);
      this.vx *= damping;
      this.vz *= damping;
    }

    if (input.isDown('Space')) this.jumpBuffer = 0.14;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0 && this.onGround) {
      this.vy = JUMP_SPEED;
      this.onGround = false;
      this.jumpBuffer = 0;
    }

    this.vy = Math.max(-42, this.vy - GRAVITY * dt);

    const stepX = this.vx * dt;
    const stepZ = this.vz * dt;
    const edgeCatch = input.isDown('KeyC');

    // Edge-catch: while held on solid ground, refuse any step whose footprint would leave the island.
    this.edgeCaught = false;
    if (edgeCatch && this.onGround && (stepX !== 0 || stepZ !== 0)) {
      if (!this.hasGroundAt(world, this.x + stepX, this.z + stepZ)) {
        this.edgeCaught = true;
        this.vx = 0;
        this.vz = 0;
      } else {
        // Test each axis separately so sliding along an edge still works.
        if (!this.hasGroundAt(world, this.x + stepX, this.z)) this.vx = 0;
        if (!this.hasGroundAt(world, this.x, this.z + stepZ)) this.vz = 0;
      }
    }

    const wasOnGround = this.onGround;
    this.moveAxis(world, 'x', this.vx * dt);
    this.moveAxis(world, 'z', this.vz * dt);
    this.moveAxis(world, 'y', this.vy * dt);

    if (this.onGround) {
      if (!wasOnGround && this.fallDistance > 4) this.lastHardLanding = this.fallDistance;
      this.fallDistance = 0;
    } else {
      this.fallDistance += Math.max(0, -this.vy) * dt;
    }
    if (this.moving && this.onGround) this.walkTime += dt * (this.sprinting ? 1.7 : 1);
  }

  hasGroundAt(world, x, z) {
    const footY = Math.floor(this.y - 0.08);
    const inset = HALF_WIDTH - 0.04;
    for (const [dx, dz] of [[-inset, -inset], [inset, -inset], [-inset, inset], [inset, inset]]) {
      if (world.solid(Math.floor(x + dx), footY, Math.floor(z + dz))) return true;
    }
    return false;
  }

  collidesAt(world, x, y, z) {
    const minX = Math.floor(x - HALF_WIDTH);
    const maxX = Math.floor(x + HALF_WIDTH);
    const minY = Math.floor(y + 0.001);
    const maxY = Math.floor(y + HEIGHT - 0.001);
    const minZ = Math.floor(z - HALF_WIDTH);
    const maxZ = Math.floor(z + HALF_WIDTH);
    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (world.solid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  moveAxis(world, axis, amount) {
    if (amount === 0) return;
    const previous = this[axis];
    if (axis === 'x') this.x += amount;
    else if (axis === 'y') this.y += amount;
    else this.z += amount;

    const minX = Math.floor(this.x - HALF_WIDTH + 0.0001);
    const maxX = Math.floor(this.x + HALF_WIDTH - 0.0001);
    const minY = Math.floor(this.y + 0.0001);
    const maxY = Math.floor(this.y + HEIGHT - 0.0001);
    const minZ = Math.floor(this.z - HALF_WIDTH + 0.0001);
    const maxZ = Math.floor(this.z + HALF_WIDTH - 0.0001);

    const solidCells = [];
    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (world.solid(bx, by, bz)) solidCells.push({ bx, by, bz });
        }
      }
    }
    if (!solidCells.length) {
      if (axis === 'y') this.onGround = false;
      return;
    }

    if (axis === 'x') {
      const cell = solidCells[0];
      this.x = amount > 0 ? cell.bx - HALF_WIDTH : cell.bx + 1 + HALF_WIDTH;
      this.vx = 0;
    } else if (axis === 'z') {
      const cell = solidCells[0];
      this.z = amount > 0 ? cell.bz - HALF_WIDTH : cell.bz + 1 + HALF_WIDTH;
      this.vz = 0;
    } else if (amount > 0) {
      // Rising into a ceiling: stop just below the lowest block overhead.
      let ceiling = Infinity;
      for (const cell of solidCells) ceiling = Math.min(ceiling, cell.by);
      if (ceiling !== Infinity) this.y = ceiling - HEIGHT;
      this.vy = 0;
      this.onGround = false;
    } else {
      // Falling: land only on a block that was below the feet before the move. Otherwise the
      // overlap is a ceiling the body is already inside (a teleport or a tight chamber), so
      // push down out of it instead of snapping up onto its roof.
      let floorTop = null;
      let ceilingBottom = Infinity;
      for (const cell of solidCells) {
        if (previous >= cell.by + 1 - 0.001) floorTop = Math.max(floorTop ?? -Infinity, cell.by + 1);
        else ceilingBottom = Math.min(ceilingBottom, cell.by);
      }
      if (floorTop !== null) {
        this.y = floorTop;
        this.onGround = true;
        if (this.vy < -8) this.lastHardLanding = Math.max(this.lastHardLanding || 0, -this.vy);
        this.vy = 0;
      } else {
        this.y = ceilingBottom - HEIGHT;
        this.vy = 0;
        this.onGround = false;
      }
    }
  }

  // True when placing a block at this cell would overlap the player.
  intersectsBlock(bx, by, bz) {
    const pMinX = this.x - HALF_WIDTH;
    const pMaxX = this.x + HALF_WIDTH;
    const pMinY = this.y;
    const pMaxY = this.y + HEIGHT;
    const pMinZ = this.z - HALF_WIDTH;
    const pMaxZ = this.z + HALF_WIDTH;
    return (
      pMaxX > bx && pMinX < bx + 1 &&
      pMaxY > by && pMinY < by + 1 &&
      pMaxZ > bz && pMinZ < bz + 1
    );
  }
}
