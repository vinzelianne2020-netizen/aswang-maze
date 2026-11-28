import { bfs, findReachable } from "./pathfinding.js";

export const EnemyState = Object.freeze({
  PATROL: "PATROL",
  INVESTIGATE: "INVESTIGATE",
  STALK: "STALK",
  CHASE: "CHASE",
  SEARCH: "SEARCH",
  AMBUSH: "AMBUSH"
});

export class Aswang {
  constructor(map, spawn, levelSpeed, randomOffset = 0, viewDistance = 8, obstacles = []) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.facing = 0;
    this.baseSpeed = 1.3 * levelSpeed;
    this.state = EnemyState.PATROL;
    this.stateTime = 0;
    this.path = [];
    this.pathTimer = randomOffset;
    this.pathInterval = 0.3;
    this.viewDistance = viewDistance;
    this.lastSeenX = this.x;
    this.lastSeenY = this.y;
    this.searchTime = 0;
    this.graceTime = 5;
    this.noisePoint = null;
    this.ambushPoint = null;
    this.ambushWait = 0;
    this.ambushAttempted = false;
    this.losCacheTime = 0;
    this.losCacheResult = false;
    this.stunnedTime = 0;
    this.map = map;
    this.obstacles = obstacles;
    this.collisionRadius = 0.18;
    this.patrolVisits = map.map((row) => row.map(() => 0));
    this.lastPatrolTile = null;
    this.navigationBlocks = map.map((row, y) => row.map((tile, x) =>
      tile === 0 && obstacles.some((obstacle) =>
        Math.hypot(x + 0.5 - obstacle.x, y + 0.5 - obstacle.y) <
          this.collisionRadius + obstacle.radius + 0.12
      )
    ));
  }

  stun(seconds) {
    this.stunnedTime = Math.max(this.stunnedTime, seconds);
    this.lastSeenX = this.x;
    this.lastSeenY = this.y;
    this.path = [];
    this.setState(EnemyState.SEARCH);
  }

  setState(nextState) {
    if (this.state === nextState) return;
    this.state = nextState;
    this.stateTime = 0;

    if (nextState === EnemyState.SEARCH) {
      this.searchTime = 0;
      this.ambushAttempted = false;
    }
  }

  emitNoise(x, y, radius) {
    if (![EnemyState.PATROL, EnemyState.SEARCH, EnemyState.STALK, EnemyState.AMBUSH]
      .includes(this.state)) return;

    const startX = Math.floor(this.x);
    const startY = Math.floor(this.y);
    const targetX = Math.floor(x);
    const targetY = Math.floor(y);
    const path = bfs(
      this.map,
      startX,
      startY,
      targetX,
      targetY,
      this.navigationBlocks
    );
    if (path && path.length <= radius * 2) {
      this.noisePoint = { x, y };
      this.setState(EnemyState.INVESTIGATE);
    }
  }

  hasLineOfSight(player) {
    if (player.hidden) return false;
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance > this.viewDistance) return false;

    const angleToPlayer = Math.atan2(dy, dx);
    let angleDifference = angleToPlayer - this.facing;
    while (angleDifference > Math.PI) angleDifference -= Math.PI * 2;
    while (angleDifference < -Math.PI) angleDifference += Math.PI * 2;
    if (Math.abs(angleDifference) > Math.PI * 0.39) return false;

    let mapX = Math.floor(this.x);
    let mapY = Math.floor(this.y);
    const targetX = Math.floor(player.x);
    const targetY = Math.floor(player.y);
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dx);
    const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dy);
    let sideX =
      (stepX < 0 ? this.x - mapX : mapX + 1 - this.x) * deltaX;
    let sideY =
      (stepY < 0 ? this.y - mapY : mapY + 1 - this.y) * deltaY;

    while (mapX !== targetX || mapY !== targetY) {
      if (sideX < sideY) {
        sideX += deltaX;
        mapX += stepX;
      } else {
        sideY += deltaY;
        mapY += stepY;
      }

      if (this.map[mapY]?.[mapX] !== 0) return false;
    }

    return true;
  }

  choosePatrolWaypoint() {
    const startX = Math.floor(this.x);
    const startY = Math.floor(this.y);
    const reachable = findReachable(
      this.map,
      startX,
      startY,
      this.navigationBlocks
    );
    const candidates = reachable.filter(([x, y]) => x !== startX || y !== startY);
    if (candidates.length === 0) return null;

    let unexplored = candidates.filter(([x, y]) => this.patrolVisits[y][x] === 0);
    if (unexplored.length === 0) {
      for (const [x, y] of reachable) this.patrolVisits[y][x] = 0;
      this.patrolVisits[startY][startX] = 1;
      unexplored = candidates;
    }

    const distant = unexplored.filter(([x, y]) =>
      Math.hypot(x + 0.5 - this.x, y + 0.5 - this.y) > 3
    );
    const pool = distant.length > 0 ? distant : unexplored;
    const [targetX, targetY] = pool[Math.floor(Math.random() * pool.length)];
    this.patrolVisits[targetY][targetX] = 1;
    return { x: targetX + 0.5, y: targetY + 0.5 };
  }

  recordPatrolVisit() {
    const tileX = Math.floor(this.x);
    const tileY = Math.floor(this.y);
    const tile = tileY * this.map[0].length + tileX;
    if (tile === this.lastPatrolTile) return;
    this.patrolVisits[tileY][tileX]++;
    this.lastPatrolTile = tile;
  }

  update(dt, player, elapsedTime) {
    this.stateTime += dt;
    this.graceTime = Math.max(0, this.graceTime - dt);
    if (player.hidden && this.state === EnemyState.CHASE) {
      this.setState(EnemyState.SEARCH);
    }

    if (this.stunnedTime > 0) {
      this.stunnedTime = Math.max(0, this.stunnedTime - dt);
      return Math.hypot(this.x - player.x, this.y - player.y) < 0.5 &&
        this.graceTime === 0 && !player.hidden;
    }

    if (this.graceTime === 0) {
      this.losCacheTime -= dt;
      if (this.losCacheTime <= 0) {
        this.losCacheTime = 0.1;
        this.losCacheResult = this.hasLineOfSight(player);
      }

      if (this.losCacheResult) {
        this.lastSeenX = player.x;
        this.lastSeenY = player.y;
        const distance = Math.hypot(this.x - player.x, this.y - player.y);
        if (distance <= 5 || (this.state === EnemyState.STALK && this.stateTime >= 2.5)) {
          this.setState(EnemyState.CHASE);
        } else if (this.state !== EnemyState.CHASE) {
          this.setState(EnemyState.STALK);
        }
      } else if (this.state === EnemyState.CHASE) {
        this.setState(EnemyState.SEARCH);
      } else if (this.state === EnemyState.STALK) {
        this.setState(EnemyState.SEARCH);
      }
    }

    if (this.state === EnemyState.PATROL) this.recordPatrolVisit();

    this.pathTimer -= dt;
    if (this.pathTimer <= 0) {
      this.pathTimer = this.pathInterval + Math.random() * 0.08;
      this.recalculatePath(player);
    }

    const speedMultiplier =
      this.state === EnemyState.PATROL ? 0.85 :
      this.state === EnemyState.INVESTIGATE ? 1.25 :
      this.state === EnemyState.STALK ? 0.85 :
      this.state === EnemyState.CHASE ? 2.1 :
      this.state === EnemyState.AMBUSH ? 1.05 :
      1.0;

    const speed = speedMultiplier * this.baseSpeed;
    if (this.state === EnemyState.CHASE && this.losCacheResult) {
      if (this.hasObstacleOnPath(player.x, player.y)) {
        this.moveAlongPath(speed, dt);
      } else if (!this.moveToward(player.x, player.y, speed, dt)) {
        this.recalculatePath(player);
        this.moveAlongPath(speed, dt);
      }
    } else {
      this.moveAlongPath(speed, dt);
    }

    if (this.state === EnemyState.PATROL && this.path.length === 0 && this.stateTime > 1) {
      const waypoint = this.choosePatrolWaypoint();
      if (waypoint) {
        this.path = bfs(
          this.map,
          Math.floor(this.x),
          Math.floor(this.y),
          Math.floor(waypoint.x),
          Math.floor(waypoint.y),
          this.navigationBlocks
        ) || [];
      }
      this.stateTime = 0;
    }

    if (this.state === EnemyState.INVESTIGATE &&
        this.noisePoint &&
        Math.hypot(this.x - this.noisePoint.x, this.y - this.noisePoint.y) < 0.35) {
      this.noisePoint = null;
      this.setState(EnemyState.SEARCH);
    }

    if (this.state === EnemyState.SEARCH) {
      this.searchTime += dt;
      if (!this.ambushAttempted &&
          this.searchTime >= 1.2 &&
          Math.hypot(this.x - this.lastSeenX, this.y - this.lastSeenY) < 0.8) {
        this.ambushAttempted = true;
        this.ambushPoint = this.chooseAmbushWaypoint();
        if (this.ambushPoint) {
          this.ambushWait = 0;
          this.setState(EnemyState.AMBUSH);
          this.path = bfs(
            this.map,
            Math.floor(this.x),
            Math.floor(this.y),
            Math.floor(this.ambushPoint.x),
            Math.floor(this.ambushPoint.y),
            this.navigationBlocks
          ) || [];
        }
      }
      if (this.searchTime >= 5 && this.state === EnemyState.SEARCH) {
        this.setState(EnemyState.PATROL);
      }
    }

    if (this.state === EnemyState.AMBUSH && this.ambushPoint) {
      if (Math.hypot(this.x - this.ambushPoint.x, this.y - this.ambushPoint.y) < 0.5) {
        this.ambushWait += dt;
        if (this.ambushWait >= 3) {
          this.ambushPoint = null;
          this.setState(EnemyState.PATROL);
        }
      }
    }

    const caught = Math.hypot(this.x - player.x, this.y - player.y) < 0.5;
    return caught && this.graceTime === 0 && !player.hidden;
  }

  recalculatePath(player) {
    let targetX;
    let targetY;

    if (this.state === EnemyState.CHASE) {
      targetX = player.x;
      targetY = player.y;
    } else if (this.state === EnemyState.INVESTIGATE && this.noisePoint) {
      targetX = this.noisePoint.x;
      targetY = this.noisePoint.y;
    } else if (this.state === EnemyState.SEARCH) {
      targetX = this.lastSeenX;
      targetY = this.lastSeenY;
    } else if (this.state === EnemyState.AMBUSH && this.ambushPoint) {
      targetX = this.ambushPoint.x;
      targetY = this.ambushPoint.y;
    } else if (this.state === EnemyState.STALK) {
      targetX = this.lastSeenX;
      targetY = this.lastSeenY;
    } else {
      if (this.path.length > 0) return;
      const waypoint = this.choosePatrolWaypoint();
      if (!waypoint) return;
      targetX = waypoint.x;
      targetY = waypoint.y;
    }

    this.path = bfs(
      this.map,
      Math.floor(this.x),
      Math.floor(this.y),
      Math.floor(targetX),
      Math.floor(targetY),
      this.navigationBlocks
    ) || [];
  }

  chooseAmbushWaypoint() {
    const reachable = findReachable(
      this.map,
      Math.floor(this.x),
      Math.floor(this.y),
      this.navigationBlocks
    );
    const candidates = reachable
      .map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }))
      .filter((point) => {
        const distance = Math.hypot(point.x - this.lastSeenX, point.y - this.lastSeenY);
        return distance >= 2.5 &&
          distance <= 5 &&
          this.isOccluded(this.lastSeenX, this.lastSeenY, point.x, point.y);
      });
    candidates.sort((left, right) =>
      Math.hypot(left.x - this.x, left.y - this.y) -
      Math.hypot(right.x - this.x, right.y - this.y)
    );
    return candidates[0] || null;
  }

  isOccluded(fromX, fromY, toX, toY) {
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.ceil(distance * 4);
    for (let step = 1; step < steps; step++) {
      const progress = step / steps;
      const x = Math.floor(fromX + (toX - fromX) * progress);
      const y = Math.floor(fromY + (toY - fromY) * progress);
      if (this.map[y]?.[x] !== 0) return true;
    }
    return false;
  }

  moveAlongPath(speed, dt) {
    while (this.path.length > 0) {
      const [tileX, tileY] = this.path[0];
      const targetX = tileX + 0.5;
      const targetY = tileY + 0.5;
      let dx = targetX - this.x;
      let dy = targetY - this.y;
      const distance = Math.hypot(dx, dy);

      if (distance < 0.05) {
        this.path.shift();
        continue;
      }

      dx /= distance;
      dy /= distance;
      this.facing = Math.atan2(dy, dx);

      const movement = Math.min(speed * dt, distance);
      const nextX = this.x + dx * movement;
      const nextY = this.y + dy * movement;
      if (this.canOccupy(nextX, nextY)) {
        this.x = nextX;
        this.y = nextY;
      } else {
        this.path = [];
        this.pathTimer = 0;
      }
      break;
    }
  }

  moveToward(targetX, targetY, speed, dt) {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.05) return true;

    const movement = Math.min(speed * dt, distance);
    const moveX = (dx / distance) * movement;
    const moveY = (dy / distance) * movement;
    const nextX = this.x + moveX;
    const nextY = this.y + moveY;
    this.facing = Math.atan2(dy, dx);

    if (
      !this.canOccupy(nextX, this.y) ||
      !this.canOccupy(this.x, nextY) ||
      !this.canOccupy(nextX, nextY)
    ) return false;

    this.x = nextX;
    this.y = nextY;
    return true;
  }

  hasObstacleOnPath(targetX, targetY) {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return false;

    return this.obstacles.some((obstacle) => {
      const progress = Math.max(0, Math.min(
        1,
        ((obstacle.x - this.x) * dx + (obstacle.y - this.y) * dy) /
          lengthSquared
      ));
      const closestX = this.x + progress * dx;
      const closestY = this.y + progress * dy;
      return Math.hypot(obstacle.x - closestX, obstacle.y - closestY) <
        this.collisionRadius + obstacle.radius + 0.05;
    });
  }

  canOccupy(x, y) {
    const radius = this.collisionRadius;
    for (const offsetX of [-radius, radius]) {
      for (const offsetY of [-radius, radius]) {
        if (this.map[Math.floor(y + offsetY)]?.[Math.floor(x + offsetX)] !== 0)
          return false;
      }
    }
    if (this.obstacles.some((obstacle) =>
      Math.hypot(x - obstacle.x, y - obstacle.y) < radius + obstacle.radius
    )) return false;
    return true;
  }

  debugText() {
    return `${this.state} grace=${this.graceTime.toFixed(1)}s`;
  }
}
