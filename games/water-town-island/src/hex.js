export const HEX_RADIUS = 1.48;
export const GRID_RINGS = 4; // 61 cozy hex cells on the floating island

export const HEX_DIRS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
];

export function hexKey(q, r) {
  return `${q},${r}`;
}

export function hexToWorld(q, r) {
  const x = HEX_RADIUS * Math.sqrt(3) * (q + r / 2);
  const z = HEX_RADIUS * 1.5 * r;
  return { x, z };
}

export function hexDist(q, r) {
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
}

export function createHexGrid() {
  const map = new Map();
  for (let q = -GRID_RINGS; q <= GRID_RINGS; q++) {
    const r1 = Math.max(-GRID_RINGS, -q - GRID_RINGS);
    const r2 = Math.min(GRID_RINGS, -q + GRID_RINGS);
    for (let r = r1; r <= r2; r++) {
      const { x, z } = hexToWorld(q, r);
      const key = hexKey(q, r);
      map.set(key, {
        key,
        q,
        r,
        x,
        z,
        ring: hexDist(q, r),
        type: 'water', // 'water' | 'house' | 'bridge' | 'garden' | 'lotus'
        level: 0,      // 1..4 for houses
        seed: Math.abs(Math.sin(q * 127.1 + r * 311.7) * 43758.5453) % 1,
        variant: Math.abs(q * 7 + r * 13) % 3,
        bridgeAngle: 0
      });
    }
  }
  return map;
}

export function getNeighbors(grid, cell) {
  const list = [];
  for (let i = 0; i < HEX_DIRS.length; i++) {
    const [dq, dr] = HEX_DIRS[i];
    const n = grid.get(hexKey(cell.q + dq, cell.r + dr));
    if (n) list.push({ dir: i, cell: n });
  }
  return list;
}

// Automatically orient a stone arch bridge to connect opposite built/garden shores
export function computeBridgeAngle(grid, cell) {
  const dirPairs = [
    [0, 3],
    [1, 4],
    [2, 5]
  ];
  let bestScore = -1;
  let bestPair = 0;

  for (let p = 0; p < dirPairs.length; p++) {
    const [dA, dB] = dirPairs[p];
    const [aq, ar] = HEX_DIRS[dA];
    const [bq, br] = HEX_DIRS[dB];
    const nA = grid.get(hexKey(cell.q + aq, cell.r + ar));
    const nB = grid.get(hexKey(cell.q + bq, cell.r + br));

    const isLand = (c) => c && (c.type === 'house' || c.type === 'garden' || c.type === 'bridge');
    const score = (isLand(nA) ? 2 : 0) + (isLand(nB) ? 2 : 0) + (isLand(nA) && isLand(nB) ? 3 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestPair = p;
    }
  }

  // Angle connecting direction dA -> dB in XZ plane
  const [dq, dr] = HEX_DIRS[dirPairs[bestPair][0]];
  const p0 = hexToWorld(0, 0);
  const p1 = hexToWorld(dq, dr);
  return Math.atan2(p1.x - p0.x, p1.z - p0.z);
}

// Hand-crafted starter Jiangnan water-town village so frame 1 looks poetic & alive
export function applyStarterVillage(grid) {
  for (const cell of grid.values()) {
    cell.type = 'water';
    cell.level = 0;
  }

  const preset = [
    // Central grand pagoda + courtyard cluster (West Bank)
    [-1, 0, 'house', 3],
    [-2, 0, 'house', 2],
    [-1, -1, 'house', 2],
    [-2, 1, 'house', 1],
    [-1, 1, 'garden', 1],
    [-3, 1, 'garden', 1],
    [-2, -1, 'garden', 1],

    // Stone arch bridges spanning the central jade canal
    [0, 0, 'bridge', 1],
    [0, -2, 'bridge', 1],

    // East Bank teahouses, pavilion & weeping willows
    [1, 0, 'house', 2],
    [2, -1, 'house', 2],
    [1, -1, 'house', 1],
    [2, 0, 'house', 1],
    [1, 1, 'garden', 1],
    [2, -2, 'garden', 1],
    [3, -1, 'house', 1],

    // North quiet pavilion & garden
    [-1, -2, 'house', 2],
    [1, -2, 'house', 1],
    [0, -3, 'garden', 1],

    // Canal lotus ponds & moored sampan boats
    [0, 1, 'lotus', 1],
    [0, 2, 'lotus', 1],
    [0, -1, 'lotus', 1],
    [-1, 2, 'lotus', 1],
    [2, 1, 'lotus', 1],
    [-2, 2, 'house', 1]
  ];

  for (const [q, r, type, level] of preset) {
    const c = grid.get(hexKey(q, r));
    if (c) {
      c.type = type;
      c.level = level;
    }
  }

  // A red maple marks the near bank across from the willow courtyard.
  grid.get(hexKey(1, 1)).variant = 1;

  for (const cell of grid.values()) {
    if (cell.type === 'bridge') {
      cell.bridgeAngle = computeBridgeAngle(grid, cell);
    }
  }
}

export function applyRandomVillage(grid) {
  for (const cell of grid.values()) {
    cell.type = 'water';
    cell.level = 0;
    cell.seed = Math.random();
    cell.variant = Math.floor(Math.random() * 3);
  }

  // Carve a graceful canal ribbon across the island
  const canalAxis = Math.floor(Math.random() * 3);
  for (const cell of grid.values()) {
    const coord = canalAxis === 0 ? cell.q : canalAxis === 1 ? cell.r : cell.q + cell.r;
    if (coord === 0) {
      if (cell.ring <= 2 && Math.random() < 0.36) {
        cell.type = 'bridge';
        cell.level = 1;
      } else if (Math.random() < 0.45) {
        cell.type = 'lotus';
        cell.level = 1;
      }
      continue;
    }

    if (cell.ring >= GRID_RINGS && Math.random() < 0.62) continue;

    const p = Math.random();
    if (p < 0.44) {
      cell.type = 'house';
      cell.level = cell.ring <= 1 ? (2 + Math.floor(Math.random() * 2)) : (1 + Math.floor(Math.random() * 2));
    } else if (p < 0.66) {
      cell.type = 'garden';
      cell.level = 1;
    } else if (p < 0.78) {
      cell.type = 'lotus';
      cell.level = 1;
    }
  }

  // Ensure at least one focal 3-story pagoda near center
  const centerCandidates = [...grid.values()].filter((c) => c.type === 'house' && c.ring <= 2);
  if (centerCandidates.length > 0) {
    centerCandidates[0].level = 3;
  }

  for (const cell of grid.values()) {
    if (cell.type === 'bridge') {
      cell.bridgeAngle = computeBridgeAngle(grid, cell);
    }
  }
}

export function computeHarmony(grid) {
  let score = 0;
  let builtCount = 0;

  for (const cell of grid.values()) {
    if (cell.type === 'water') continue;
    builtCount += 1;
    const neighbors = getNeighbors(grid, cell);

    if (cell.type === 'house') {
      score += 18 * cell.level;
      const touchesWater = neighbors.some((n) => n.cell.type === 'water' || n.cell.type === 'lotus');
      const touchesGarden = neighbors.some((n) => n.cell.type === 'garden');
      if (touchesWater) score += 12; // 临水而居
      if (touchesGarden) score += 10; // 推窗见绿
      if (cell.level >= 3) score += 25; // 飞檐重楼
    } else if (cell.type === 'bridge') {
      score += 24;
      const landCount = neighbors.filter((n) => n.cell.type === 'house' || n.cell.type === 'garden').length;
      if (landCount >= 2) score += 26; // 虹桥连岸
    } else if (cell.type === 'garden') {
      score += 20;
      const touchesLotus = neighbors.some((n) => n.cell.type === 'lotus');
      if (touchesLotus) score += 14; // 垂柳映荷
    } else if (cell.type === 'lotus') {
      score += 15;
    }
  }

  let rank = '烟波初成';
  if (score >= 1200) rank = '蓬莱画境';
  else if (score >= 820) rank = '姑苏烟雨';
  else if (score >= 480) rank = '枕水人家';
  else if (score >= 200) rank = '青瓦映波';

  return { score, builtCount, rank };
}
