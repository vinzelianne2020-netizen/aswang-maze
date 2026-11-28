export function bfs(map, startX, startY, targetX, targetY, blockedTiles = null) {
  const height = map.length;
  const width = map[0].length;
  const start = (startY * width) + startX;
  const target = (targetY * width) + targetX;
  const previous = new Int32Array(width * height);
  previous.fill(-1);

  const queue = [start];
  previous[start] = start;
  let closestTarget = start;
  let closestDistance = (startX - targetX) ** 2 + (startY - targetY) ** 2;

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const x = current % width;
    const y = (current / width) | 0;
    const targetDistance = (x - targetX) ** 2 + (y - targetY) ** 2;
    if (targetDistance < closestDistance) {
      closestDistance = targetDistance;
      closestTarget = current;
    }
    if (current === target) {
      closestTarget = target;
      break;
    }

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = x + dx;
      const nextY = y + dy;
      if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
      if (map[nextY][nextX] === 1 || blockedTiles?.[nextY]?.[nextX]) continue;

      const next = (nextY * width) + nextX;
      if (previous[next] !== -1) continue;

      previous[next] = current;
      queue.push(next);
    }
  }

  const targetInBounds = targetX >= 0 && targetY >= 0 &&
    targetX < width && targetY < height;
  const destination = targetInBounds && previous[target] !== -1
    ? target
    : closestTarget;
  if (destination === start && start !== target) return null;

  const path = [];
  let current = destination;
  while (current !== start) {
    path.push([current % width, (current / width) | 0]);
    current = previous[current];
  }
  path.reverse();
  return path;
}

export function findReachable(map, startX, startY, blockedTiles = null) {
  const height = map.length;
  const width = map[0].length;
  const start = (startY * width) + startX;
  const previous = new Int32Array(width * height);
  previous.fill(-1);

  const queue = [start];
  previous[start] = start;
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const x = current % width;
    const y = (current / width) | 0;

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = x + dx;
      const nextY = y + dy;
      if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
      if (map[nextY][nextX] === 1 || blockedTiles?.[nextY]?.[nextX]) continue;

      const next = (nextY * width) + nextX;
      if (previous[next] !== -1) continue;
      previous[next] = current;
      queue.push(next);
    }
  }

  const reachable = [];
  for (let index = 0; index < previous.length; index++) {
    if (previous[index] !== -1) {
      reachable.push([index % width, (index / width) | 0]);
    }
  }
  return reachable;
}
