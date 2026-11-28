const ZONE_DEFINITIONS = {
  medical: { name: "Forgotten Medical Ward", color: "#b8c5bd" },
  storage: { name: "Contaminated Storage", color: "#aa9277" },
  residential: { name: "Abandoned Residential", color: "#9b8176" },
  extraction: { name: "Extraction Sector", color: "#9aabb0" },
  research: { name: "Restricted Research", color: "#8da2a1" },
  flooded: { name: "Flooded Maintenance", color: "#759398" },
  utility: { name: "Underground Utilities", color: "#858c83" },
  cargo: { name: "Cargo Bay", color: "#a18a70" },
  facility: { name: "Facility Spine", color: "#a09b91" },
  ritual: { name: "Ritual Chamber", color: "#9d7773" }
};

function createRandom(seed) {
  let state = (Math.imul(seed | 0, 0x9e3779b1) + 0x85ebca6b) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function shuffle(items, random) {
  for (let index = items.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

function graphPath(adjacency, start, target) {
  const previous = new Int32Array(adjacency.length);
  previous.fill(-1);
  previous[start] = start;
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (current === target) break;
    for (const neighbor of adjacency[current]) {
      if (previous[neighbor] !== -1) continue;
      previous[neighbor] = current;
      queue.push(neighbor);
    }
  }
  if (previous[target] === -1) return null;

  const path = [];
  for (let current = target; current !== start; current = previous[current]) {
    path.push(current);
  }
  path.push(start);
  return path.reverse();
}

function graphDistances(adjacency, start) {
  const distances = new Int32Array(adjacency.length);
  distances.fill(-1);
  distances[start] = 0;
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    for (const neighbor of adjacency[current]) {
      if (distances[neighbor] !== -1) continue;
      distances[neighbor] = distances[current] + 1;
      queue.push(neighbor);
    }
  }
  return distances;
}

function carveSegment(map, zoneMap, start, end, width, zone) {
  const dx = Math.sign(end.x - start.x);
  const dy = Math.sign(end.y - start.y);
  const length = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
  const firstOffset = -Math.floor((width - 1) / 2);
  for (let step = 0; step <= length; step++) {
    const x = start.x + dx * step;
    const y = start.y + dy * step;
    for (let offset = firstOffset; offset < firstOffset + width; offset++) {
      const tileX = x + (dx === 0 ? offset : 0);
      const tileY = y + (dy === 0 ? offset : 0);
      if (tileX <= 0 || tileY <= 0 || tileX >= map[0].length - 1 ||
          tileY >= map.length - 1) continue;
      map[tileY][tileX] = 0;
      zoneMap[tileY][tileX] ||= zone;
    }
  }
}

function carveConnection(map, zoneMap, from, to, width, random) {
  if (Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)) {
    const middleX = Math.round((from.x + to.x) / 2) +
      Math.floor(random() * 5) - 2;
    const bendY = Math.round((from.y + to.y) / 2) +
      Math.floor(random() * 5) - 2;
    const points = [
      { x: from.x, y: from.y },
      { x: middleX, y: from.y },
      { x: middleX, y: bendY },
      { x: to.x, y: bendY },
      { x: to.x, y: to.y }
    ];
    for (let index = 1; index < points.length; index++) {
      carveSegment(map, zoneMap, points[index - 1], points[index], width, from.zone);
    }
  } else {
    const middleY = Math.round((from.y + to.y) / 2) +
      Math.floor(random() * 5) - 2;
    const bendX = Math.round((from.x + to.x) / 2) +
      Math.floor(random() * 5) - 2;
    const points = [
      { x: from.x, y: from.y },
      { x: from.x, y: middleY },
      { x: bendX, y: middleY },
      { x: bendX, y: to.y },
      { x: to.x, y: to.y }
    ];
    for (let index = 1; index < points.length; index++) {
      carveSegment(map, zoneMap, points[index - 1], points[index], width, from.zone);
    }
  }
}

function validateMap(map, start, targets) {
  const height = map.length;
  const width = map[0].length;
  const visited = new Uint8Array(width * height);
  const startIndex = Math.floor(start.y) * width + Math.floor(start.x);
  visited[startIndex] = 1;
  const queue = [startIndex];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    const x = current % width;
    const y = Math.floor(current / width);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = x + dx;
      const nextY = y + dy;
      if (nextX <= 0 || nextY <= 0 || nextX >= width - 1 || nextY >= height - 1) continue;
      const next = nextY * width + nextX;
      if (map[nextY][nextX] !== 0 || visited[next]) continue;
      visited[next] = 1;
      queue.push(next);
    }
  }
  if (targets.some((point) => !visited[Math.floor(point.y) * width + Math.floor(point.x)])) {
    throw new Error("Generated facility contains an unreachable objective or room.");
  }
}

function roomZone(row, column) {
  if (row === 2 && column === 2) return "ritual";
  if (row <= 1 && column <= 1) return "medical";
  if (row <= 1 && column >= 3) return "storage";
  if (row >= 3 && column <= 1) return "residential";
  if (row >= 3 && column >= 3) return "extraction";
  if (row <= 1) return "research";
  if (row >= 3) return "flooded";
  if (row === 2 && column === 1) return "facility";
  if (column <= 1) return "utility";
  if (column >= 3) return "cargo";
  return "facility";
}

function placeLandmark(node, random) {
  const side = Math.floor(random() * 4);
  const marginX = Math.max(0, node.halfWidth - 2);
  const marginY = Math.max(0, node.halfHeight - 2);
  const offsetX = side === 0 ? marginX : side === 1 ? -marginX : 0;
  const offsetY = side === 2 ? marginY : side === 3 ? -marginY : 0;
  return {
    x: node.x + offsetX + 0.5,
    y: node.y + offsetY + 0.5
  };
}

export function generateFacility(source) {
  const { width, height } = source;
  if (width < 45 || height < 45) {
    throw new Error("The facility generator requires a level at least 45 tiles wide and high.");
  }

  const random = createRandom(source.id * 7919 + width * 101 + height * 17);
  const rows = 5;
  const columns = 5;
  const centerX = Array.from({ length: columns }, (_, index) =>
    Math.round(6 + (width - 13) * index / (columns - 1))
  );
  const centerY = Array.from({ length: rows }, (_, index) =>
    Math.round(6 + (height - 13) * index / (rows - 1))
  );
  const nodes = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      nodes.push({
        id: row * columns + column,
        row,
        column,
        x: centerX[column],
        y: centerY[row],
        halfWidth: 2 + Math.floor(random() * 3),
        halfHeight: 2 + Math.floor(random() * 3),
        zone: roomZone(row, column)
      });
    }
  }

  const candidates = [];
  for (const node of nodes) {
    if (node.column < columns - 1) candidates.push([node.id, node.id + 1]);
    if (node.row < rows - 1) candidates.push([node.id, node.id + columns]);
  }
  const adjacency = Array.from({ length: nodes.length }, () => []);
  const edges = [];
  const edgeKey = (left, right) => `${Math.min(left, right)}:${Math.max(left, right)}`;
  const edgeSet = new Set();
  const connectNodes = (left, right, loop) => {
    const key = edgeKey(left, right);
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    adjacency[left].push(right);
    adjacency[right].push(left);
    edges.push({ from: left, to: right, loop });
  };

  const visited = new Uint8Array(nodes.length);
  const visit = (nodeId) => {
    visited[nodeId] = 1;
    const neighbors = [];
    if (nodes[nodeId].column > 0) neighbors.push(nodeId - 1);
    if (nodes[nodeId].column < columns - 1) neighbors.push(nodeId + 1);
    if (nodes[nodeId].row > 0) neighbors.push(nodeId - columns);
    if (nodes[nodeId].row < rows - 1) neighbors.push(nodeId + columns);
    for (const neighbor of shuffle(neighbors, random)) {
      if (visited[neighbor]) continue;
      connectNodes(nodeId, neighbor, false);
      visit(neighbor);
    }
  };
  visit(0);

  const loopCandidates = shuffle(
    candidates.filter(([left, right]) => !edgeSet.has(edgeKey(left, right))),
    random
  );
  const loopCount = Math.max(5, Math.floor(nodes.length * 0.14));
  for (const [left, right] of loopCandidates.slice(0, loopCount)) {
    connectNodes(left, right, true);
  }

  const map = Array.from({ length: height }, () => new Array(width).fill(1));
  const zoneMap = Array.from({ length: height }, () => new Array(width).fill(null));
  for (const node of nodes) {
    for (let y = node.y - node.halfHeight; y <= node.y + node.halfHeight; y++) {
      for (let x = node.x - node.halfWidth; x <= node.x + node.halfWidth; x++) {
        map[y][x] = 0;
        zoneMap[y][x] = node.zone;
      }
    }
  }

  for (const edge of edges) {
    const from = nodes[edge.from];
    const to = nodes[edge.to];
    const widthRoll = random();
    const corridorWidth = edge.loop && widthRoll < 0.24
      ? 1
      : widthRoll < 0.32 ? 3 : 2;
    edge.width = corridorWidth;
    edge.damaged = edge.loop && random() < 0.34;
    const start = { x: from.x, y: from.y, zone: from.zone };
    const end = { x: to.x, y: to.y, zone: to.zone };
    carveConnection(map, zoneMap, start, end, corridorWidth, random);
  }
  const exitRoom = nodes[nodes.length - 1];
  const exitTile = { x: width - 2, y: exitRoom.y };
  carveSegment(
    map,
    zoneMap,
    { x: exitRoom.x, y: exitRoom.y },
    exitTile,
    1,
    exitRoom.zone
  );

  nodes.forEach((node) => {
    node.degree = adjacency[node.id].length;
    node.role = node.degree <= 1 ? "dead-end" : node.degree >= 4 ? "junction" : "room";
    node.center = { x: node.x + 0.5, y: node.y + 0.5 };
  });

  const mainPath = graphPath(adjacency, 0, nodes.length - 1);
  if (!mainPath) throw new Error("Generated facility graph is disconnected.");
  const keyCount = Math.max(0, source.keysRequired || 0);
  const keyRoomIds = mainPath.slice(1, -1);
  if (keyCount > keyRoomIds.length) {
    throw new Error("Generated progression path has too few rooms for the required keys.");
  }
  const objectiveNodeIds = [];
  for (let index = 1; index <= keyCount; index++) {
    const candidateIndex = Math.min(
      keyRoomIds.length - 1,
      Math.floor(keyRoomIds.length * index / (keyCount + 1))
    );
    objectiveNodeIds.push(keyRoomIds[candidateIndex]);
  }
  const keys = objectiveNodeIds.map((id) => ({
    x: nodes[id].center.x,
    y: nodes[id].center.y,
    collected: false,
    nodeId: id
  }));
  const start = { ...nodes[0].center };
  const exitNodeId = nodes.length - 1;
  const exit = { x: exitTile.x + 0.5, y: exitTile.y + 0.5 };
  const distances = graphDistances(adjacency, 0);
  const spawnNodeIds = nodes
    .filter((node) =>
      node.id !== 0 &&
      node.id !== exitNodeId &&
      !objectiveNodeIds.includes(node.id) &&
      distances[node.id] >= 3
    )
    .sort((left, right) => distances[right.id] - distances[left.id])
    .slice(0, Math.max(0, source.enemyCount || 0))
    .map((node) => node.id);
  const spawns = spawnNodeIds.map((id) => ({ ...nodes[id].center, nodeId: id }));
  const reservedNodeIds = new Set([0, exitNodeId, ...objectiveNodeIds, ...spawnNodeIds]);
  const secretRooms = nodes
    .filter((node) => node.degree === 1 && !reservedNodeIds.has(node.id))
    .sort((left, right) => left.id - right.id)
    .slice(0, 2);
  for (const node of secretRooms) node.role = "hidden-cache";

  const occupiedLandmarks = new Set(reservedNodeIds);
  const landmarks = [];
  for (const zone of Object.keys(ZONE_DEFINITIONS)) {
    const node = nodes
      .filter((candidate) =>
        candidate.zone === zone &&
        candidate.degree > 1 &&
        !occupiedLandmarks.has(candidate.id)
      )
      .sort((left, right) => right.degree - left.degree || left.id - right.id)[0];
    if (!node) continue;
    occupiedLandmarks.add(node.id);
    landmarks.push({
      zone,
      nodeId: node.id,
      ...placeLandmark(node, random)
    });
  }

  const targets = [
    exit,
    ...keys,
    ...spawns,
    ...nodes.map((node) => node.center)
  ];
  validateMap(map, start, targets);

  const zoneIds = new Set(nodes.map((node) => node.zone));
  const zones = [...zoneIds].map((id) => ({
    id,
    ...ZONE_DEFINITIONS[id],
    rooms: nodes.filter((node) => node.zone === id).map((node) => node.id)
  }));
  const mapData = map.map((row) => row.map((tile) => tile ? "1" : "0"));
  const mark = (point, symbol) => {
    mapData[Math.floor(point.y)][Math.floor(point.x)] = symbol;
  };
  mark(start, "5");
  mark(exit, "3");
  keys.forEach((key) => mark(key, "2"));
  spawns.forEach((spawn) => mark(spawn, "4"));

  return {
    ...source,
    width,
    height,
    map,
    mapData: mapData.map((row) => row.join("")).join("\n"),
    start,
    exit,
    keys,
    spawns,
    architecture: {
      nodes,
      edges,
      mainPath,
      zones,
      zoneMap,
      secretRooms: secretRooms.map((node) => node.id),
      landmarks
    }
  };
}
