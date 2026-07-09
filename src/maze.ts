import { COLS, ROWS, TILE, MAZE_X, MAZE_Y } from "./constants";

function buildMaze(): boolean[][] {
  const m: boolean[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(false));

  // Horizontal corridors
  const hCorridors = [1, 3, 5, 7, 9, 11, 13, 15, 16];
  // Vertical corridors (left half, mirrored)
  const vCorridors = [1, 3, 5, 7, 9, 11, 13, 15, 17];

  // Carve horizontal corridors (cols 1 to COLS-2, except wrap tunnel row)
  for (const row of hCorridors) {
    for (let c = 1; c < COLS - 1; c++) {
      m[row][c] = true;
    }
    // Wrap tunnel row: pierce the border
    if (row === 11) {
      m[row][0] = true;
      m[row][COLS - 1] = true;
    }
  }

  // Carve vertical corridors
  for (const col of vCorridors) {
    for (let r = 1; r < ROWS - 1; r++) {
      m[r][col] = true;
      m[r][COLS - 1 - col] = true;
    }
  }

  // Den area: open chamber rows 8-9, cols 16-19
  for (let r = 8; r <= 9; r++) {
    for (let c = 16; c <= 19; c++) {
      m[r][c] = true;
    }
  }
  // Den gate at row 7, cols 17-18
  m[7][17] = true;
  m[7][18] = true;

  return m;
}

function validateMaze(maze: boolean[][], denGate: {r: number, c: number}[]): string[] {
  const errors: string[] = [];
  
  // Check border (except wrap tunnel)
  for (let c = 0; c < COLS; c++) {
    if (maze[0][c]) errors.push(`Border open at (0,${c})`);
    if (maze[ROWS-1][c]) errors.push(`Border open at (${ROWS-1},${c})`);
  }
  for (let r = 0; r < ROWS; r++) {
    if (maze[r][0] && r !== 11) errors.push(`Border open at (${r},0)`);
    if (maze[r][COLS-1] && r !== 11) errors.push(`Border open at (${r},${COLS-1})`);
  }

  const denGateSet = new Set(denGate.map(g => `${g.r},${g.c}`));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!maze[r][c]) continue;
      if (denGateSet.has(`${r},${c}`)) continue;
      if (r >= 8 && r <= 9 && c >= 16 && c <= 19) continue; // Den interior
      if (r === 11 && (c === 0 || c === COLS - 1)) continue; // Wrap tunnel edges
      let openNeighbors = 0;
      if (r > 0 && maze[r-1][c]) openNeighbors++;
      if (r < ROWS-1 && maze[r+1][c]) openNeighbors++;
      if (c > 0 && maze[r][c-1]) openNeighbors++;
      if (c < COLS-1 && maze[r][c+1]) openNeighbors++;
      if (openNeighbors < 2) {
        errors.push(`Dead end at (${r},${c}): ${openNeighbors} open neighbors`);
      }
    }
  }

  // Check connectivity
  const startR = 16, startC = 17;
  if (!maze[startR][startC]) {
    errors.push(`Start tile (${startR},${startC}) is not open`);
  } else {
    const visited = new Set<string>();
    const queue: [number, number][] = [[startR, startC]];
    visited.add(`${startR},${startC}`);
    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      for (const [nr, nc] of [[r-1, c], [r+1, c], [r, c-1], [r, c+1]]) {
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && maze[nr][nc] && !visited.has(`${nr},${nc}`)) {
          visited.add(`${nr},${nc}`);
          queue.push([nr, nc]);
        }
      }
    }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (maze[r][c] && !visited.has(`${r},${c}`)) {
          errors.push(`Unreachable tile at (${r},${c})`);
        }
      }
    }
  }

  return errors;
}

export const mazeData = buildMaze();
export const denGateTiles: {r: number, c: number}[] = [
  {r: 7, c: 17}, {r: 7, c: 18}
];
export const foragerStartCol = 17;
export const foragerStartRow = 16;
export const wrapTunnelRow = 11;

const errors = validateMaze(mazeData, denGateTiles);
if (errors.length > 0) {
  console.warn("Maze validation errors:", errors);
}

export function isOpen(r: number, c: number): boolean {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  return mazeData[r][c];
}

export function isDen(r: number, c: number): boolean {
  return r >= 8 && r <= 9 && c >= 16 && c <= 19 && mazeData[r][c];
}

export function isDenGate(r: number, c: number): boolean {
  return denGateTiles.some(g => g.r === r && g.c === c);
}

export function isWall(r: number, c: number): boolean {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return true;
  return !mazeData[r][c];
}

export function pxToTile(x: number, y: number): {c: number, r: number} {
  const c = Math.floor((x - MAZE_X) / TILE);
  const r = Math.floor((y - MAZE_Y) / TILE);
  return {c, r};
}

export function tileCenter(r: number, c: number): {x: number, y: number} {
  return {
    x: MAZE_X + c * TILE + TILE / 2,
    y: MAZE_Y + r * TILE + TILE / 2,
  };
}

export function tileTL(r: number, c: number): {x: number, y: number} {
  return {
    x: MAZE_X + c * TILE,
    y: MAZE_Y + r * TILE,
  };
}

export function wallAutotileFrame(r: number, c: number): number {
  let mask = 0;
  if (r > 0 && isWall(r-1, c)) mask |= 1;
  if (c < COLS-1 && isWall(r, c+1)) mask |= 2;
  if (r < ROWS-1 && isWall(r+1, c)) mask |= 4;
  if (c > 0 && isWall(r, c-1)) mask |= 8;
  return mask;
}

export function inMazeBounds(r: number, c: number): boolean {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

export function floodCorridors(startR: number, startC: number, range: number): Set<string> {
  const visited = new Set<string>();
  const queue: {r: number, c: number, dist: number}[] = [
    {r: startR, c: startC, dist: 0}
  ];
  visited.add(`${startR},${startC}`);
  while (queue.length > 0) {
    const {r, c, dist} = queue.shift()!;
    if (dist >= range) continue;
    for (const [nr, nc] of [[r-1, c], [r+1, c], [r, c-1], [r, c+1]]) {
      let wr = nr, wc = nc;
      if (nr === wrapTunnelRow && nc === -1) wc = COLS - 1;
      else if (nr === wrapTunnelRow && nc === COLS) wc = 0;
      if (wr >= 0 && wr < ROWS && wc >= 0 && wc < COLS && isOpen(wr, wc) && !visited.has(`${wr},${wc}`)) {
        visited.add(`${wr},${wc}`);
        queue.push({r: wr, c: wc, dist: dist + 1});
      }
    }
  }
  return visited;
}