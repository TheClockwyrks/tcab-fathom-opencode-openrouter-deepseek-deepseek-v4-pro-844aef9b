// Grid dimensions
export const COLS = 36;
export const ROWS = 18;
export const TILE = 32;
export const MAZE_X = 64;
export const MAZE_Y = 80;
export const MAZE_W = COLS * TILE; // 1152
export const MAZE_H = ROWS * TILE; // 576
export const STAGE_W = 1280;
export const STAGE_H = 720;

// Forager
export const FORAGER_SPEED = 128; // px/s = 4 tiles/s
export const FORAGER_VISION_BASE = 96; // px = 3 tiles at rest
export const FORAGER_VISION_MAX = 160; // px = 5 tiles at full glow

// Brightness
export const BRIGHTNESS_PER_PLANKTON = 0.34;
export const BRIGHTNESS_HALF_LIFE = 0.9; // seconds

// Sonar
export const SONAR_RANGE_BASE = 9; // tiles
export const SONAR_COOLDOWN = 3.5; // seconds
export const SONAR_MARK_DURATION = 1.5; // seconds

// Ink
export const INK_COOLDOWN = 8; // seconds
export const INK_RADIUS = 80; // px (~2.5 tiles)
export const INK_DURATION = 3; // seconds

// Predators
export const LURE_SPEED = 116;
export const LURE_DETECT_BASE = 128; // px at dim
export const LURE_DETECT_MAX = 320; // px at full glow (128 + 192)
export const LURE_LINGER = 2; // seconds
export const LURE_TELL_RANGE = 3 * TILE; // 3 tiles

export const LISTENER_PATROL_SPEED = 120;
export const LISTENER_CHASE_TOP = 184;
export const LISTENER_ACCEL = 50;
export const LISTENER_CORNER_SPEED = 130;
export const LISTENER_HUNT_DURATION = 5; // seconds after a pulse
export const LISTENER_CLOSE_RANGE = 2 * TILE;
export const LISTENER_PULSE_INTERVAL = 3; // seconds

export const FLAREFISH_SPEED = 116;
export const FLAREFISH_FLARE_INTERVAL = 7; // seconds
export const FLAREFISH_FLARE_RADIUS = 192; // px = 6 tiles
export const FLAREFISH_FLARE_CHARGE = 0.5; // seconds
export const FLAREFISH_FLARE_BLOOM = 1.0; // seconds
export const FLAREFISH_HUNT_DURATION = 4; // seconds

// Depth scaling
export const DEPTH_SPEED_SCALE = 0.08;
export const DEPTH_SPEED_CAP = 1.40;

// Scoring
export const PLANKTON_SCORE = 10;
export const DRIFTER_SCORE = 200;
export const TRENCH_CLEAR_BONUS = 500;

// Game
export const STARTING_LIVES = 3;
export const DRIFTER_INTERVAL = 25; // seconds
export const DRIFTER_LIFETIME = 12; // seconds
export const DRIFTER_SPEED = 64; // px/s

// Fixed timestep
export const SIM_HZ = 120;
export const SIM_DT = 1 / SIM_HZ;

// Pulse animation
export const PULSE_ANIM_FRAMES = 8;
export const PULSE_ANIM_DURATION = 0.5; // seconds for the full ring animation

// Flare bloom animation
export const FLARE_CHARGE_FRAMES = 3; // 0-2
export const FLARE_BLOOM_FRAMES = 3; // 3-5
export const FLARE_FADE_FRAMES = 2; // 6-7
export const FLARE_TOTAL_FRAMES = 8;

// Colors from spec
export const COLOR_FOG = "#03060c";
export const COLOR_FLOOR = "#0a1422";
export const COLOR_WALL = "#16293d";
export const COLOR_WALL_EDGE = "#24506b";
export const COLOR_FORAGER = "#46f0e0";
export const COLOR_PLANKTON = "#b8f5c8";
export const COLOR_SONAR = "#5ef2ff";
export const COLOR_LURE = "#ffd166";
export const COLOR_LISTENER = "#c46bff";
export const COLOR_FLAREFISH = "#ff7a59";
export const COLOR_INK = "#0b0a1f";
export const COLOR_TEXT_PRIMARY = "#e6edf3";
export const COLOR_TEXT_SECONDARY = "#8a94a6";

// Direction vectors
export const DIRS: { dx: number; dy: number; name: string }[] = [
  { dx: 0, dy: 1, name: "down" },
  { dx: 0, dy: -1, name: "up" },
  { dx: -1, dy: 0, name: "left" },
  { dx: 1, dy: 0, name: "right" },
];

export const N_BIT = 1;
export const E_BIT = 2;
export const S_BIT = 4;
export const W_BIT = 8;

// Frames: forager
// 0,1=down 2,3=up 4,5=left 6,7=right
export const FORAGER_FRAMES = [0, 1, 2, 3, 4, 5, 6, 7];
export const FORAGER_FACING_FRAMES: Record<string, [number, number]> = {
  down: [0, 1],
  up: [2, 3],
  left: [4, 5],
  right: [6, 7],
};