import {
  COLS, ROWS, TILE, MAZE_X, MAZE_Y, FORAGER_SPEED, FORAGER_VISION_BASE,
  BRIGHTNESS_PER_PLANKTON, BRIGHTNESS_HALF_LIFE, SONAR_RANGE_BASE,
  SONAR_COOLDOWN, SONAR_MARK_DURATION, INK_COOLDOWN, INK_RADIUS, INK_DURATION,
  LURE_SPEED, LURE_DETECT_BASE, LURE_DETECT_MAX, LURE_LINGER,
  LISTENER_PATROL_SPEED, LISTENER_CHASE_TOP, LISTENER_ACCEL, LISTENER_CORNER_SPEED,
  LISTENER_HUNT_DURATION, LISTENER_CLOSE_RANGE, LISTENER_PULSE_INTERVAL,
  FLAREFISH_SPEED, FLAREFISH_FLARE_INTERVAL, FLAREFISH_FLARE_RADIUS,
  FLAREFISH_FLARE_CHARGE, FLAREFISH_FLARE_BLOOM, FLAREFISH_HUNT_DURATION,
  PLANKTON_SCORE, DRIFTER_SCORE, TRENCH_CLEAR_BONUS, STARTING_LIVES,
  DRIFTER_INTERVAL, DRIFTER_LIFETIME, DRIFTER_SPEED, SIM_HZ, SIM_DT,
  DIRS, COLOR_FORAGER, COLOR_LURE, COLOR_LISTENER, COLOR_FLAREFISH, COLOR_INK,
  DEPTH_SPEED_SCALE, DEPTH_SPEED_CAP, PULSE_ANIM_DURATION,
} from "./constants";
import {
  mazeData, isOpen, isWall, isDen, isDenGate, pxToTile, tileCenter, tileTL,
  foragerStartCol, foragerStartRow, wrapTunnelRow, denGateTiles, floodCorridors, wallAutotileFrame,
} from "./maze";
import { Assets } from "./assets";
import {
  playEat, playSonar, playInk, playDeath, playTrenchCleared, playDescend,
  playPredatorPulse, playFlare, initAudio,
} from "./audio";

// ---------------------------------------------------------------
// Types
// ---------------------------------------------------------------

export type Direction = "down" | "up" | "left" | "right";

export interface Entity {
  r: number; // current row (can be fractional)
  c: number; // current col (can be fractional)
  dir: Direction;
  // For tile-based movement, the entity is on a path toward a target tile center
  // We track the current position and direction
  speed: number; // px/s
  moving: boolean;
}

export interface Predator extends Entity {
  type: "lure" | "listener" | "flarefish";
  state: "patrol" | "hunt" | "inDen";
  huntTimer: number;
  fixTile: { r: number; c: number } | null;
  currentSpeed: number;
  flareTimer: number;
  flareState: "idle" | "charging" | "blooming" | "fading";
  flareStateTimer: number;
  pulseTimer: number;
  bobTimer: number;
  bobFrame: number;
  animFrame: number;
  animTimer: number;
  releaseTimer: number; // how long until released from den
}

export interface InkCloud {
  r: number;
  c: number;
  x: number;
  y: number;
  timer: number; // how long remaining
  radius: number;
}

export interface SonarMark {
  r: number;
  c: number;
  timer: number;
}

export interface PulseEffect {
  r: number;
  c: number;
  timer: number;
  tint: string;
  x: number;
  y: number;
}

export interface FlareEffect {
  r: number;
  c: number;
  timer: number;
  state: "charging" | "blooming" | "fading";
  stateTimer: number;
  x: number;
  y: number;
}

export type GameStateName = "title" | "howtoplay" | "dive" | "trench" | "paused" | "trenchCleared" | "gameover";

export interface GameState {
  name: GameStateName;
  menuIndex: number;
  score: number;
  lives: number;
  depth: number;
  plankton: boolean[][]; // true = plankton present
  planktonEaten: number;
  totalPlankton: number;
  fog: ("unrevealed" | "remembered" | "lit")[][];
  sonarCooldown: number;
  inkCooldown: number;
  brightness: number; // G in [0,1]
  visionRadius: number; // V
  forager: Entity;
  // Predators
  predators: Predator[];
  inkClouds: InkCloud[];
  sonarMarks: SonarMark[];
  pulseEffects: PulseEffect[];
  flareEffects: FlareEffect[];
  // Dive countdown
  diveCountdown: number;
  // Drifter
  drifter: Entity | null;
  drifterTimer: number;
  // Trench cleared splash
  clearedTimer: number;
  // Pause
  pauseMenuIndex: number;
  // Input buffer
  desiredDir: Direction | null;
  // Die animation
  dyingTimer: number;
  // Sonar mark timer
  sonarMarkTimer: number;
}

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

function depthSpeedMult(depth: number): number {
  return Math.min(1 + DEPTH_SPEED_SCALE * (depth - 1), DEPTH_SPEED_CAP);
}

function sonarRange(depth: number): number {
  return Math.max(5, SONAR_RANGE_BASE - (depth - 1));
}

function dirToVec(dir: Direction): { dx: number; dy: number } {
  switch (dir) {
    case "down": return { dx: 0, dy: 1 };
    case "up": return { dx: 0, dy: -1 };
    case "left": return { dx: -1, dy: 0 };
    case "right": return { dx: 1, dy: 0 };
  }
}

function oppositeDir(dir: Direction): Direction {
  switch (dir) {
    case "down": return "up";
    case "up": return "down";
    case "left": return "right";
    case "right": return "left";
  }
}

function dirFromDxDy(dx: number, dy: number): Direction {
  if (dx === 1) return "right";
  if (dx === -1) return "left";
  if (dy === 1) return "down";
  return "up";
}

function tileDist(r1: number, c1: number, r2: number, c2: number): number {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

function pxDist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

function entityTile(e: Entity): { r: number; c: number } {
  return { r: Math.round(e.r), c: Math.round(e.c) };
}

function entityTileCenter(e: Entity): { x: number; y: number } {
  return tileCenter(Math.round(e.r), Math.round(e.c));
}

// Count plankton in the maze
function countPlankton(maze: boolean[][]): number {
  let count = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (maze[r][c] && !isDen(r, c) && !isDenGate(r, c)) {
        // Not a wrap tunnel edge
        if (!(r === wrapTunnelRow && (c === 0 || c === COLS - 1))) {
          count++;
        }
      }
    }
  }
  return count;
}

// ---------------------------------------------------------------
// Fog of war
// ---------------------------------------------------------------

// Line of sight: check if line from (x1,y1) to (x2,y2) is blocked by walls
// Sample along the line at tile boundaries
function lineOfSight(
  x1: number, y1: number, x2: number, y2: number,
  isWall: (r: number, c: number) => boolean
): boolean {
  const dist = pxDist(x1, y1, x2, y2);
  if (dist < 1) return true;
  const steps = Math.ceil(dist / 4);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    const { c, r } = pxToTile(x, y);
    if (isWall(r, c)) return false;
  }
  return true;
}

function computeLitTiles(
  forager: Entity,
  visionRadius: number,
  sonarFlooded: Set<string> | null,
  flareLits: { x: number; y: number; radius: number }[],
  lit: ("unrevealed" | "remembered" | "lit")[][],
): void {
  // Reset lit to remembered
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (lit[r][c] === "lit") lit[r][c] = "remembered";
    }
  }

  const { x: fx, y: fy } = tileCenter(Math.round(forager.r), Math.round(forager.c));

  // Forager's passive vision (line of sight)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const { x, y } = tileCenter(r, c);
      const dist = pxDist(fx, fy, x, y);
      if (dist <= visionRadius && lineOfSight(fx, fy, x, y, (rr, cc) => isWall(rr, cc))) {
        lit[r][c] = "lit";
      }
    }
  }

  // Sonar flooded tiles
  if (sonarFlooded) {
    for (const key of sonarFlooded) {
      const [r, c] = key.split(",").map(Number);
      lit[r][c] = "lit";
    }
  }

  // Flare lit tiles
  for (const flare of flareLits) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const { x, y } = tileCenter(r, c);
        if (pxDist(flare.x, flare.y, x, y) <= flare.radius) {
          // Also line of sight from flare
          if (lineOfSight(flare.x, flare.y, x, y, (rr, cc) => isWall(rr, cc))) {
            lit[r][c] = "lit";
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------
// Entity movement
// ---------------------------------------------------------------

function moveEntity(e: Entity, dt: number, speedMult: number): void {
  if (!e.moving) return;
  const vec = dirToVec(e.dir);
  const speed = e.speed * speedMult;
  const dr = (vec.dy * speed * dt) / TILE;
  const dc = (vec.dx * speed * dt) / TILE;
  e.r += dr;
  e.c += dc;
}

// Handle wrap tunnel
function wrapEntity(e: Entity): void {
  if (Math.round(e.r) === wrapTunnelRow) {
    if (e.c < -0.5) e.c += COLS;
    if (e.c >= COLS - 0.5) e.c -= COLS;
  }
}

// Move entity with tile-based turning
function moveForagerEntity(
  e: Entity,
  desiredDir: Direction | null,
  dt: number,
): void {
  // Check if we're at a tile center (or close enough)
  const tileR = Math.round(e.r);
  const tileC = Math.round(e.c);
  const atCenter = Math.abs(e.r - tileR) < 0.001 && Math.abs(e.c - tileC) < 0.001;

  if (atCenter) {
    // Snap to center
    e.r = tileR;
    e.c = tileC;

    if (desiredDir) {
      // Try to turn to desired direction
      const vec = dirToVec(desiredDir);
      const nextR = tileR + vec.dy;
      const nextC = tileC + vec.dx;
      let checkR = nextR, checkC = nextC;
      if (nextR === wrapTunnelRow && nextC === -1) checkC = COLS - 1;
      if (nextR === wrapTunnelRow && nextC === COLS) checkC = 0;
      if (isOpen(checkR, checkC) && !isDen(checkR, checkC) && !isDenGate(checkR, checkC)) {
        e.dir = desiredDir;
        e.moving = true;
      }
    }

    // Check if we can continue forward
    const vec = dirToVec(e.dir);
    const nextR = tileR + vec.dy;
    const nextC = tileC + vec.dx;
    let checkR = nextR, checkC = nextC;
    if (nextR === wrapTunnelRow && nextC === -1) checkC = COLS - 1;
    if (nextR === wrapTunnelRow && nextC === COLS) checkC = 0;
    if (!isOpen(checkR, checkC) || isDen(checkR, checkC) || isDenGate(checkR, checkC)) {
      e.moving = false;
    }
  }

  // Move in current direction
  if (e.moving) {
    const speed = e.speed;
    const vec = dirToVec(e.dir);
    const dr = (vec.dy * speed * dt) / TILE;
    const dc = (vec.dx * speed * dt) / TILE;
    e.r += dr;
    e.c += dc;
    // Snap to center if we passed it
    const newTileR = Math.round(e.r);
    const newTileC = Math.round(e.c);
    if (newTileR !== tileR || newTileC !== tileC) {
      e.r = newTileR;
      e.c = newTileC;
    }
  }

  // Handle wrap
  wrapEntity(e);
}

function movePredatorEntity(
  p: Predator,
  dt: number,
  speedMult: number,
  forager: Entity,
  gameState: GameState,
): void {
  const tileR = Math.round(p.r);
  const tileC = Math.round(p.c);
  const atCenter = Math.abs(p.r - tileR) < 0.001 && Math.abs(p.c - tileC) < 0.001;

  if (atCenter) {
    p.r = tileR;
    p.c = tileC;

    // Choose direction
    const nextDir = choosePredatorDir(p, forager, gameState);
    if (nextDir) {
      p.dir = nextDir;
      p.moving = true;
    }

    // Check if forward is blocked
    const vec = dirToVec(p.dir);
    const nextR = tileR + vec.dy;
    const nextC = tileC + vec.dx;
    let checkR = nextR, checkC = nextC;
    if (nextR === wrapTunnelRow && nextC === -1) checkC = COLS - 1;
    if (nextR === wrapTunnelRow && nextC === COLS) checkC = 0;

    const isDenGateTile = isDenGate(checkR, checkC);
    if (!isOpen(checkR, checkC) && !isDenGateTile) {
      p.moving = false;
    }
  }

  // Move in current direction
  if (p.moving) {
    const speed = p.currentSpeed * speedMult;
    const vec = dirToVec(p.dir);
    const dr = (vec.dy * speed * dt) / TILE;
    const dc = (vec.dx * speed * dt) / TILE;
    p.r += dr;
    p.c += dc;
    // Snap to center if we passed it
    const newTileR = Math.round(p.r);
    const newTileC = Math.round(p.c);
    if (newTileR !== tileR || newTileC !== tileC) {
      p.r = newTileR;
      p.c = newTileC;
    }
  }

  wrapEntity(p);
}

function choosePredatorDir(p: Predator, forager: Entity, gs: GameState): Direction | null {
  const tr = Math.round(p.r);
  const tc = Math.round(p.c);

  const options: Direction[] = [];
  const oppDir = oppositeDir(p.dir);

  const ft = entityTile(forager);
  const ftR = ft.r;
  const ftC = ft.c;

  const currentlyInDen = isDen(tr, tc);

  for (const d of ["down", "up", "left", "right"] as Direction[]) {
    const vec = dirToVec(d);
    const nr = tr + vec.dy;
    const nc = tc + vec.dx;
    let checkR = nr, checkC = nc;
    if (nr === wrapTunnelRow && nc === -1) checkC = COLS - 1;
    if (nr === wrapTunnelRow && nc === COLS) checkC = 0;

    // Predators can only pass through den gate if inside the den (exiting)
    if (isDenGate(checkR, checkC) && !currentlyInDen) continue;

    if (isOpen(checkR, checkC) && d !== oppDir) {
      options.push(d);
    }
  }

  // If no non-reverse options, allow reverse
  if (options.length === 0) {
    for (const d of ["down", "up", "left", "right"] as Direction[]) {
      const vec = dirToVec(d);
      const nr = tr + vec.dy;
      const nc = tc + vec.dx;
      let checkR = nr, checkC = nc;
      if (nr === wrapTunnelRow && nc === -1) checkC = COLS - 1;
      if (nr === wrapTunnelRow && nc === COLS) checkC = 0;
      if (isOpen(checkR, checkC)) options.push(d);
    }
  }

  if (options.length === 0) {
    // Stuck in den? Force through gate
    if (isDen(tr, tc)) {
      // Go toward the gate (row 7)
      if (tr > 7) return "up";
      if (tr < 7) return "down";
    }
    return null;
  }

  if (p.state === "hunt" && p.fixTile) {
    // Hunt: pick the direction that minimizes Manhattan distance to fix
    let bestDir = options[0];
    let bestDist = Infinity;
    for (const d of options) {
      const vec = dirToVec(d);
      const nr = tr + vec.dy;
      const nc = tc + vec.dx;
      // Handle wrap
      let dr = nr, dc = nc;
      if (nr === -1 && tc === wrapTunnelRow) { dr = ROWS - 1; dc = COLS - 1; }
      if (nr === ROWS && tc === wrapTunnelRow) { dr = 0; dc = 0; }
      const dist = tileDist(dr, dc, p.fixTile.r, p.fixTile.c);
      if (dist < bestDist) {
        bestDist = dist;
        bestDir = d;
      }
    }
    return bestDir;
  }

  // Patrol: random, prefer not to reverse
  return options[Math.floor(Math.random() * options.length)];
}

// ---------------------------------------------------------------
// Is a predator in ink?
// ---------------------------------------------------------------

function isInInk(r: number, c: number, inkClouds: InkCloud[]): boolean {
  const { x, y } = tileCenter(r, c);
  for (const ink of inkClouds) {
    if (pxDist(x, y, ink.x, ink.y) <= ink.radius) return true;
  }
  return false;
}

// Check if line between two entities passes through ink
function lineThroughInk(
  x1: number, y1: number, x2: number, y2: number,
  inkClouds: InkCloud[],
): boolean {
  for (const ink of inkClouds) {
    // Check if the line segment intersects the ink circle
    const dx = x2 - x1;
    const dy = y2 - y1;
    const fx = x1 - ink.x;
    const fy = y1 - ink.y;
    const a = dx * dx + dy * dy;
    if (a === 0) return pxDist(x1, y1, ink.x, ink.y) <= ink.radius;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - ink.radius * ink.radius;
    let disc = b * b - 4 * a * c;
    if (disc < 0) continue;
    disc = Math.sqrt(disc);
    const t1 = (-b - disc) / (2 * a);
    const t2 = (-b + disc) / (2 * a);
    if ((t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1)) return true;
  }
  return false;
}

// ---------------------------------------------------------------
// Create initial state
// ---------------------------------------------------------------

function createInitialForager(): Entity {
  return {
    r: foragerStartRow,
    c: foragerStartCol,
    dir: "up",
    speed: FORAGER_SPEED,
    moving: false,
  };
}

function createPredator(type: "lure" | "listener" | "flarefish"): Predator {
  const baseSpeed = type === "lure" ? LURE_SPEED
    : type === "listener" ? LISTENER_PATROL_SPEED
    : FLAREFISH_SPEED;
  const releaseDelay = type === "lure" ? 0 : type === "listener" ? 5 : 10;
  return {
    r: 8, // den interior
    c: type === "lure" ? 17 : type === "listener" ? 17 : 18,
    dir: "up",
    speed: baseSpeed,
    moving: false,
    type,
    state: "inDen",
    huntTimer: 0,
    fixTile: null,
    currentSpeed: baseSpeed,
    flareTimer: type === "flarefish" ? FLAREFISH_FLARE_INTERVAL * 0.5 + Math.random() * FLAREFISH_FLARE_INTERVAL * 0.5 : 0,
    flareState: "idle",
    flareStateTimer: 0,
    pulseTimer: type === "listener" ? 1 + Math.random() * 2 : 0,
    bobTimer: 0,
    bobFrame: 8,
    animFrame: 0,
    animTimer: 0,
    releaseTimer: releaseDelay,
  };
}

export function createInitialState(): GameState {
  const plankton: boolean[][] = [];
  for (let r = 0; r < ROWS; r++) {
    plankton[r] = [];
    for (let c = 0; c < COLS; c++) {
      if (mazeData[r][c] && !isDen(r, c) && !isDenGate(r, c)) {
        if (!(r === wrapTunnelRow && (c === 0 || c === COLS - 1))) {
          plankton[r][c] = true;
        } else {
          plankton[r][c] = false;
        }
      } else {
        plankton[r][c] = false;
      }
    }
  }

  const fog: ("unrevealed" | "remembered" | "lit")[][] = [];
  for (let r = 0; r < ROWS; r++) {
    fog[r] = [];
    for (let c = 0; c < COLS; c++) {
      fog[r][c] = "unrevealed";
    }
  }

  return {
    name: "title",
    menuIndex: 0,
    score: 0,
    lives: STARTING_LIVES,
    depth: 1,
    plankton,
    planktonEaten: 0,
    totalPlankton: countPlankton(mazeData),
    fog,
    sonarCooldown: 0,
    inkCooldown: 0,
    brightness: 0,
    visionRadius: FORAGER_VISION_BASE,
    forager: createInitialForager(),
    predators: [],
    inkClouds: [],
    sonarMarks: [],
    pulseEffects: [],
    flareEffects: [],
    diveCountdown: 0,
    drifter: null,
    drifterTimer: DRIFTER_INTERVAL,
    clearedTimer: 0,
    pauseMenuIndex: 0,
    desiredDir: null,
    dyingTimer: 0,
    sonarMarkTimer: 0,
  };
}

export function resetForTrench(gs: GameState): void {
  gs.forager = createInitialForager();
  gs.predators = [
    createPredator("lure"),
    createPredator("listener"),
    createPredator("flarefish"),
  ];
  gs.inkClouds = [];
  gs.sonarMarks = [];
  gs.pulseEffects = [];
  gs.flareEffects = [];
  gs.drifter = null;
  gs.drifterTimer = DRIFTER_INTERVAL;
  gs.sonarCooldown = 0;
  gs.inkCooldown = 0;
  gs.brightness = 0;
  gs.visionRadius = FORAGER_VISION_BASE;
  gs.desiredDir = null;
  gs.dyingTimer = 0;
  gs.sonarMarkTimer = 0;
  gs.diveCountdown = 2.0; // 2 second countdown
}

export function resetForNewDepth(gs: GameState): void {
  // Reset fog
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      gs.fog[r][c] = "unrevealed";
    }
  }

  // Reset plankton
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (mazeData[r][c] && !isDen(r, c) && !isDenGate(r, c)) {
        if (!(r === wrapTunnelRow && (c === 0 || c === COLS - 1))) {
          gs.plankton[r][c] = true;
        } else {
          gs.plankton[r][c] = false;
        }
      } else {
        gs.plankton[r][c] = false;
      }
    }
  }
  gs.planktonEaten = 0;
  gs.totalPlankton = countPlankton(mazeData);

  resetForTrench(gs);
  gs.diveCountdown = 2.0;
}

export function startNewGame(gs: GameState): void {
  gs.score = 0;
  gs.lives = STARTING_LIVES;
  gs.depth = 1;
  gs.name = "dive";
  gs.planktonEaten = 0;
  gs.totalPlankton = countPlankton(mazeData);

  // Reset fog
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      gs.fog[r][c] = "unrevealed";
    }
  }

  // Reset plankton
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (mazeData[r][c] && !isDen(r, c) && !isDenGate(r, c)) {
        if (!(r === wrapTunnelRow && (c === 0 || c === COLS - 1))) {
          gs.plankton[r][c] = true;
        } else {
          gs.plankton[r][c] = false;
        }
      } else {
        gs.plankton[r][c] = false;
      }
    }
  }

  resetForTrench(gs);
}

// ---------------------------------------------------------------
// Update
// ---------------------------------------------------------------

export function update(gs: GameState, dt: number, input: { desiredDir: Direction | null }): void {
  gs.desiredDir = input.desiredDir;

  if (gs.name === "dive") {
    updateDive(gs, dt);
    return;
  }
  if (gs.name === "trench") {
    updateTrench(gs, dt);
    return;
  }
  if (gs.name === "trenchCleared") {
    updateTrenchCleared(gs, dt);
    return;
  }
  if (gs.name === "paused") {
    return;
  }
  if (gs.name === "gameover") {
    return;
  }
  if (gs.name === "title" || gs.name === "howtoplay") {
    return;
  }
}

function updateDive(gs: GameState, dt: number): void {
  gs.diveCountdown -= dt;
  if (gs.diveCountdown <= 0) {
    gs.name = "trench";
    gs.diveCountdown = 0;
  }
}

function updateTrenchCleared(gs: GameState, dt: number): void {
  gs.clearedTimer -= dt;
  if (gs.clearedTimer <= 0) {
    gs.depth++;
    resetForNewDepth(gs);
    gs.name = "dive";
  }
}

function updateTrench(gs: GameState, dt: number): void {
  const speedMult = depthSpeedMult(gs.depth);

  // Dying timer
  if (gs.dyingTimer > 0) {
    gs.dyingTimer -= dt;
    if (gs.dyingTimer <= 0) {
      gs.dyingTimer = 0;
      if (gs.lives <= 0) {
        gs.name = "gameover";
        return;
      }
      // Reset for next life
      resetForTrench(gs);
      gs.diveCountdown = 1.0;
      gs.name = "dive";
      return;
    }
    return;
  }

  // Cooldowns
  if (gs.sonarCooldown > 0) gs.sonarCooldown -= dt;
  if (gs.inkCooldown > 0) gs.inkCooldown -= dt;

  // Brightness decay
  gs.brightness *= Math.pow(0.5, dt / BRIGHTNESS_HALF_LIFE);
  if (gs.brightness < 0.01) gs.brightness = 0;
  gs.visionRadius = FORAGER_VISION_BASE + 64 * gs.brightness;

  // Sonar mark timer
  if (gs.sonarMarkTimer > 0) {
    gs.sonarMarkTimer -= dt;
    // Update sonar marks
    for (const mark of gs.sonarMarks) {
      mark.timer -= dt;
    }
    gs.sonarMarks = gs.sonarMarks.filter(m => m.timer > 0);
  }

  // Pulse effects
  for (const p of gs.pulseEffects) {
    p.timer -= dt;
  }
  gs.pulseEffects = gs.pulseEffects.filter(p => p.timer > 0);

  // Flare effects
  for (const f of gs.flareEffects) {
    f.stateTimer -= dt;
    if (f.state === "charging" && f.stateTimer <= 0) {
      f.state = "blooming";
      f.stateTimer = FLAREFISH_FLARE_BLOOM;
    } else if (f.state === "blooming" && f.stateTimer <= 0) {
      f.state = "fading";
      f.stateTimer = 0.5;
    }
  }
  gs.flareEffects = gs.flareEffects.filter(f => f.stateTimer > 0);

  // Ink clouds
  for (const ink of gs.inkClouds) {
    ink.timer -= dt;
  }
  gs.inkClouds = gs.inkClouds.filter(i => i.timer > 0);

  // Move forager
  moveForagerEntity(gs.forager, gs.desiredDir, dt);

  // Eat plankton
  const ft = entityTile(gs.forager);
  if (gs.plankton[ft.r] && gs.plankton[ft.r][ft.c]) {
    gs.plankton[ft.r][ft.c] = false;
    gs.planktonEaten++;
    gs.score += PLANKTON_SCORE;
    gs.brightness = Math.min(1, gs.brightness + BRIGHTNESS_PER_PLANKTON);
    playEat();

    // Check if all cleared
    if (gs.planktonEaten >= gs.totalPlankton) {
      gs.score += TRENCH_CLEAR_BONUS;
      gs.clearedTimer = 2.0;
      gs.name = "trenchCleared";
      playTrenchCleared();
      return;
    }
  }

  // Drifter
  updateDrifter(gs, dt, speedMult);

  // Move predators
  for (const p of gs.predators) {
    updatePredator(p, gs, dt, speedMult);
  }

  // Compute lit tiles
  const sonarFlooded = gs.sonarMarkTimer > 0 ? floodCorridors(ft.r, ft.c, sonarRange(gs.depth)) : null;
  const flareLits = gs.flareEffects
    .filter(f => f.state === "blooming")
    .map(f => ({ x: f.x, y: f.y, radius: FLAREFISH_FLARE_RADIUS }));
  computeLitTiles(gs.forager, gs.visionRadius, sonarFlooded, flareLits, gs.fog);

  // Mark revealed tiles as remembered
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (gs.fog[r][c] === "lit") {
        gs.fog[r][c] = "lit"; // stays lit this frame
      }
    }
  }

  // Check predator contact
  for (const p of gs.predators) {
    if (p.state === "inDen") continue;
    const pt = entityTile(p);
    if (ft.r === pt.r && ft.c === pt.c) {
      gs.lives--;
      gs.dyingTimer = 1.0;
      playDeath();
      return;
    }
  }

  // Check drifter contact
  if (gs.drifter) {
    const dtile = entityTile(gs.drifter);
    if (ft.r === dtile.r && ft.c === dtile.c) {
      gs.score += DRIFTER_SCORE;
      gs.brightness = Math.min(1, gs.brightness + 0.5);
      gs.drifter = null;
      playEat();
    }
  }
}

function updateDrifter(gs: GameState, dt: number, speedMult: number): void {
  if (gs.drifter) {
    // Move drifter along corridors
    gs.drifter.speed = DRIFTER_SPEED;
    moveForagerEntity(gs.drifter, null, dt);
    // Timer
    gs.drifterTimer -= dt;
    if (gs.drifterTimer <= 0) {
      gs.drifter = null;
      gs.drifterTimer = DRIFTER_INTERVAL;
    }
  } else {
    gs.drifterTimer -= dt;
    if (gs.drifterTimer <= 0) {
      // Spawn drifter at den gate
      const gate = denGateTiles[0];
      gs.drifter = {
        r: gate.r,
        c: gate.c,
        dir: "down",
        speed: DRIFTER_SPEED,
        moving: true,
      };
      gs.drifterTimer = DRIFTER_LIFETIME;
    }
  }
}

function updatePredator(p: Predator, gs: GameState, dt: number, speedMult: number): void {
  // Handle release timer
  if (p.state === "inDen") {
    p.releaseTimer -= dt;
    if (p.releaseTimer <= 0) {
      // Release at the den gate
      const gate = denGateTiles[p.type === "lure" ? 0 : 1];
      p.r = gate.r;
      p.c = gate.c;
      p.dir = "up"; // heading away from den
      p.state = "patrol";
      p.moving = false;
    }
    return;
  }

  const ft = entityTile(gs.forager);
  const pt = entityTile(p);
  const { x: fx, y: fy } = tileCenter(ft.r, ft.c);
  const { x: px, y: py } = tileCenter(pt.r, pt.c);

  if (p.type === "lure") {
    updateLure(p, gs, dt, ft, fx, fy, px, py);
  }

  if (p.type === "listener") {
    updateListener(p, gs, dt, ft, speedMult);
  }

  if (p.type === "flarefish") {
    updateFlarefish(p, gs, dt, ft, fx, fy, px, py);
  }

  // Move
  movePredatorEntity(p, dt, speedMult, gs.forager, gs);

  // Animation
  p.animTimer -= dt;
  if (p.animTimer <= 0) {
    p.animTimer = 0.15;
    p.animFrame = 1 - p.animFrame;
  }
}

function updateLure(p: Predator, gs: GameState, dt: number, ft: {r: number, c: number}, fx: number, fy: number, px: number, py: number): void {
  const detectionRange = LURE_DETECT_BASE + 192 * gs.brightness;
  const dist = pxDist(fx, fy, px, py);
  const los = lineOfSight(fx, fy, px, py, (rr, cc) => isWall(rr, cc));
  const inInk = isInInk(pt_xy(p).r, pt_xy(p).c, gs.inkClouds) ||
    (los && lineThroughInk(fx, fy, px, py, gs.inkClouds));

  if (inInk) {
    p.state = "patrol";
    p.huntTimer = 0;
    p.fixTile = null;
  } else if (dist <= detectionRange && los) {
    p.state = "hunt";
    p.fixTile = ft;
    p.huntTimer = LURE_LINGER;
  } else if (p.state === "hunt") {
    p.huntTimer -= dt;
    if (p.huntTimer <= 0) {
      p.state = "patrol";
      p.fixTile = null;
    }
  }

  p.currentSpeed = LURE_SPEED;

  p.bobTimer -= dt;
  if (p.bobTimer <= 0 && p.state === "patrol") {
    p.bobTimer = 0.15;
    p.bobFrame = p.bobFrame < 13 ? p.bobFrame + 1 : 8;
  }
}

function updateListener(p: Predator, gs: GameState, dt: number, ft: {r: number, c: number}, speedMult: number): void {
  const pt = entityTile(p);
  const dist = tileDist(ft.r, ft.c, pt.r, pt.c);
  const closeEnough = dist <= 2;

  if (p.state === "hunt") {
    p.huntTimer -= dt;
    if (p.huntTimer <= 0) {
      p.state = "patrol";
      p.fixTile = null;
    }
    const targetSpeed = LISTENER_CHASE_TOP * speedMult;
    if (p.currentSpeed < targetSpeed) {
      p.currentSpeed = Math.min(targetSpeed, p.currentSpeed + LISTENER_ACCEL * dt);
    }
  } else {
    const patrolSpeed = LISTENER_PATROL_SPEED * speedMult;
    if (p.currentSpeed > patrolSpeed) {
      p.currentSpeed = Math.max(patrolSpeed, p.currentSpeed - LISTENER_ACCEL * dt * 2);
    } else {
      p.currentSpeed = patrolSpeed;
    }
  }

  if (closeEnough && p.state !== "hunt") {
    p.state = "hunt";
    p.fixTile = ft;
    p.huntTimer = LISTENER_HUNT_DURATION;
  }

  p.pulseTimer -= dt;
  if (p.pulseTimer <= 0) {
    p.pulseTimer = LISTENER_PULSE_INTERVAL;
    const et = entityTile(p);
    const ec = tileCenter(et.r, et.c);
    gs.pulseEffects.push({
      r: et.r,
      c: et.c,
      timer: PULSE_ANIM_DURATION,
      tint: "#c46bff",
      x: ec.x,
      y: ec.y,
    });
    playPredatorPulse();
  }
}

function updateFlarefish(p: Predator, gs: GameState, dt: number, ft: {r: number, c: number}, fx: number, fy: number, px: number, py: number): void {
  const pt = entityTile(p);
  const inInk = isInInk(pt.r, pt.c, gs.inkClouds);

  if (inInk && p.state === "hunt") {
    p.state = "patrol";
    p.huntTimer = 0;
    p.fixTile = null;
  }

  if (p.state === "hunt") {
    p.huntTimer -= dt;
    if (p.huntTimer <= 0) {
      p.state = "patrol";
      p.fixTile = null;
    }
  }

  p.currentSpeed = FLAREFISH_SPEED;

  p.flareTimer -= dt;
  if (p.flareTimer <= 0 && p.flareState === "idle") {
    p.flareState = "charging";
    p.flareStateTimer = FLAREFISH_FLARE_CHARGE;
    p.flareTimer = FLAREFISH_FLARE_INTERVAL;
    const et = entityTile(p);
    const ec = tileCenter(et.r, et.c);
    gs.flareEffects.push({
      r: et.r,
      c: et.c,
      timer: FLAREFISH_FLARE_CHARGE + FLAREFISH_FLARE_BLOOM + 0.5,
      state: "charging",
      stateTimer: FLAREFISH_FLARE_CHARGE,
      x: ec.x,
      y: ec.y,
    });
  }

  if (p.flareState === "charging") {
    p.flareStateTimer -= dt;
    if (p.flareStateTimer <= 0) {
      p.flareState = "blooming";
      p.flareStateTimer = FLAREFISH_FLARE_BLOOM;
      const dist = pxDist(fx, fy, px, py);
      if (dist <= FLAREFISH_FLARE_RADIUS && !inInk) {
        const los = lineOfSight(fx, fy, px, py, (rr, cc) => isWall(rr, cc));
        if (los) {
          p.state = "hunt";
          p.fixTile = ft;
          p.huntTimer = FLAREFISH_HUNT_DURATION;
        }
      }
      playFlare();
    }
  } else if (p.flareState === "blooming") {
    p.flareStateTimer -= dt;
    if (p.flareStateTimer <= 0) {
      p.flareState = "fading";
      p.flareStateTimer = 0.5;
    }
  } else if (p.flareState === "fading") {
    p.flareStateTimer -= dt;
    if (p.flareStateTimer <= 0) {
      p.flareState = "idle";
      p.flareStateTimer = 0;
    }
  }
}

function pt_xy(p: Entity): {r: number, c: number, x: number, y: number} {
  const t = entityTile(p);
  const c = tileCenter(t.r, t.c);
  return {r: t.r, c: t.c, x: c.x, y: c.y};
}

// ---------------------------------------------------------------
// Input actions
// ---------------------------------------------------------------

export function emitSonar(gs: GameState): void {
  if (gs.sonarCooldown > 0 || gs.dyingTimer > 0) return;
  gs.sonarCooldown = SONAR_COOLDOWN;
  const ft = entityTile(gs.forager);
  const flooded = floodCorridors(ft.r, ft.c, sonarRange(gs.depth));

  // Mark predators in flooded tiles
  for (const p of gs.predators) {
    const pt = entityTile(p);
    if (flooded.has(`${pt.r},${pt.c}`)) {
      gs.sonarMarks.push({ r: pt.r, c: pt.c, timer: SONAR_MARK_DURATION });
    }
  }
  if (gs.drifter) {
    const dt = entityTile(gs.drifter);
    if (flooded.has(`${dt.r},${dt.c}`)) {
      gs.sonarMarks.push({ r: dt.r, c: dt.c, timer: SONAR_MARK_DURATION });
    }
  }

  // Reveal flooded tiles
  for (const key of flooded) {
    const [r, c] = key.split(",").map(Number);
    if (gs.fog[r][c] === "unrevealed") gs.fog[r][c] = "remembered";
  }

  // Add pulse effect
  const ec = tileCenter(ft.r, ft.c);
  gs.pulseEffects.push({
    r: ft.r,
    c: ft.c,
    timer: PULSE_ANIM_DURATION,
    tint: "#5ef2ff",
    x: ec.x,
    y: ec.y,
  });

  // Alert Listener
  for (const p of gs.predators) {
    if (p.type === "listener") {
      p.state = "hunt";
      p.fixTile = ft;
      p.huntTimer = LISTENER_HUNT_DURATION;
    }
  }

  gs.sonarMarkTimer = Math.max(gs.sonarMarkTimer, SONAR_MARK_DURATION);
  playSonar();
}

export function releaseInk(gs: GameState): void {
  if (gs.inkCooldown > 0 || gs.dyingTimer > 0) return;
  gs.inkCooldown = INK_COOLDOWN;
  const ft = entityTile(gs.forager);
  const ec = tileCenter(ft.r, ft.c);
  gs.inkClouds.push({
    r: ft.r,
    c: ft.c,
    x: ec.x,
    y: ec.y,
    timer: INK_DURATION,
    radius: INK_RADIUS,
  });
  playInk();
}