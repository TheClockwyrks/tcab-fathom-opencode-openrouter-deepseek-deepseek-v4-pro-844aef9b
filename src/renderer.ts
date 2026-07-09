import {
  COLS, ROWS, TILE, MAZE_X, MAZE_Y, STAGE_W, STAGE_H,
  COLOR_FOG, COLOR_TEXT_PRIMARY, COLOR_TEXT_SECONDARY,
  COLOR_PLANKTON, COLOR_FORAGER, COLOR_LURE, COLOR_LISTENER, COLOR_FLAREFISH,
  COLOR_INK, COLOR_SONAR, FORAGER_VISION_BASE,
  PULSE_ANIM_FRAMES, PULSE_ANIM_DURATION,
  FLAREFISH_FLARE_RADIUS, FLAREFISH_FLARE_CHARGE, FLAREFISH_FLARE_BLOOM,
  FORAGER_FACING_FRAMES,
} from "./constants";
import {
  mazeData, isOpen, isWall, isDen, isDenGate, tileCenter, tileTL,
  wallAutotileFrame, pxToTile, wrapTunnelRow, foragerStartCol, foragerStartRow, denGateTiles,
} from "./maze";
import { Assets } from "./assets";
import { GameState, Predator, PulseEffect, FlareEffect, InkCloud, SonarMark } from "./state";

// ---------------------------------------------------------------
// Main render
// ---------------------------------------------------------------

export function render(
  ctx: CanvasRenderingContext2D,
  gs: GameState,
  assets: Assets,
  canvasW: number,
  canvasH: number,
): void {
  ctx.save();
  clearCanvas(ctx, canvasW, canvasH);

  // Scale and center the 1280x720 stage
  const scale = Math.min(canvasW / STAGE_W, canvasH / STAGE_H);
  const offsetX = (canvasW - STAGE_W * scale) / 2;
  const offsetY = (canvasH - STAGE_H * scale) / 2;
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // Draw background
  ctx.fillStyle = COLOR_FOG;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  if (gs.name === "title") {
    renderTitle(ctx, gs, assets);
  } else if (gs.name === "howtoplay") {
    renderHowToPlay(ctx, gs, assets);
  } else if (gs.name === "gameover") {
    renderGameOver(ctx, gs, assets);
  } else {
    // In-game states: dive, trench, paused, trenchCleared
    renderMaze(ctx, gs, assets);
    renderPlankton(ctx, gs, assets);
    renderDrifter(ctx, gs, assets);
    renderPredators(ctx, gs, assets);
    renderForager(ctx, gs, assets);
    renderInk(ctx, gs);
    renderPulseEffects(ctx, gs, assets);
    renderFlareEffects(ctx, gs, assets);
    renderHUD(ctx, gs, assets);

    if (gs.name === "dive") {
      renderDiveCountdown(ctx, gs);
    }
    if (gs.name === "paused") {
      renderPauseOverlay(ctx, gs);
    }
    if (gs.name === "trenchCleared") {
      renderTrenchCleared(ctx, gs);
    }
  }

  ctx.restore();
}

function clearCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = COLOR_FOG;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------
// Maze rendering
// ---------------------------------------------------------------

function renderMaze(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const { x, y } = tileTL(r, c);
      const visibility = gs.fog[r][c];

      if (isWall(r, c)) {
        if (visibility === "unrevealed") {
          drawFogTile(ctx, assets, x, y);
        } else {
          const frame = wallAutotileFrame(r, c);
          drawWallTile(ctx, assets, x, y, frame, visibility === "remembered");
        }
      } else if (isDen(r, c)) {
        if (visibility === "unrevealed") {
          drawFogTile(ctx, assets, x, y);
        } else {
          drawFloorTile(ctx, assets, x, y, visibility === "remembered");
        }
      } else if (isDenGate(r, c)) {
        if (visibility === "unrevealed") {
          drawFogTile(ctx, assets, x, y);
        } else {
          drawDenGateTile(ctx, assets, x, y, visibility === "remembered");
        }
      } else {
        // Open corridor
        if (visibility === "unrevealed") {
          drawFogTile(ctx, assets, x, y);
        } else {
          drawFloorTile(ctx, assets, x, y, visibility === "remembered");
        }
      }
    }
  }
}

function drawWallTile(ctx: CanvasRenderingContext2D, assets: Assets, x: number, y: number, frame: number, dim: boolean): void {
  const img = assets.trenchWalls[frame];
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, TILE, TILE);
  if (dim) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x, y, TILE, TILE);
  }
}

function drawFloorTile(ctx: CanvasRenderingContext2D, assets: Assets, x: number, y: number, dim: boolean): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(assets.trenchWalls[16], x, y, TILE, TILE);
  if (dim) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x, y, TILE, TILE);
  }
}

function drawFogTile(ctx: CanvasRenderingContext2D, assets: Assets, x: number, y: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(assets.trenchWalls[17], x, y, TILE, TILE);
}

function drawDenGateTile(ctx: CanvasRenderingContext2D, assets: Assets, x: number, y: number, dim: boolean): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(assets.trenchWalls[18], x, y, TILE, TILE);
  if (dim) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x, y, TILE, TILE);
  }
}

// ---------------------------------------------------------------
// Forager
// ---------------------------------------------------------------

function renderForager(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  const f = gs.forager;
  const fx = MAZE_X + f.c * TILE;
  const fy = MAZE_Y + f.r * TILE;

  // Draw glow around forager
  if (gs.brightness > 0.01) {
    const glowAlpha = 0.08 + gs.brightness * 0.12;
    const glowRadius = 16 + gs.brightness * 32;
    const gradient = ctx.createRadialGradient(fx, fy, 4, fx, fy, glowRadius);
    gradient.addColorStop(0, `rgba(70, 240, 224, ${glowAlpha})`);
    gradient.addColorStop(1, "rgba(70, 240, 224, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(fx - glowRadius, fy - glowRadius, glowRadius * 2, glowRadius * 2);
  }

  if (gs.dyingTimer > 0 && Math.floor(gs.dyingTimer * 10) % 2 === 0) return;

  // Pick frame
  const facing = f.dir;
  const frames = FORAGER_FACING_FRAMES[facing];
  const frameIdx = f.moving ? frames[Math.floor(Date.now() / 120) % 2] : frames[0];

  ctx.imageSmoothingEnabled = false;
  const img = assets.glimmerfin[frameIdx];
  ctx.drawImage(img, fx - TILE / 2, fy - TILE / 2, TILE, TILE);
}

// ---------------------------------------------------------------
// Predators
// ---------------------------------------------------------------

function renderPredators(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  for (const p of gs.predators) {
    const pt = { r: Math.round(p.r), c: Math.round(p.c) };
    const visibility = gs.fog[pt.r]?.[pt.c];

    // Check sonar marks
    const isMarked = gs.sonarMarks.some(m => m.r === pt.r && m.c === pt.c);

    if (visibility !== "lit" && !isMarked) continue;

    const px = MAZE_X + p.c * TILE;
    const py = MAZE_Y + p.r * TILE;

    // Draw predator glow
    const glowColor = p.type === "lure" ? COLOR_LURE
      : p.type === "listener" ? COLOR_LISTENER
      : COLOR_FLAREFISH;

    if (isMarked && visibility !== "lit") {
      // Sonar mark: brief glow
      const alpha = 0.3;
      ctx.fillStyle = glowColor;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (visibility === "lit") {
      // Draw creature sprite
      ctx.imageSmoothingEnabled = false;
      let frameIdx: number;

      if (p.type === "lure") {
        if (p.moving) {
          const base = p.dir === "down" ? 0 : p.dir === "up" ? 2 : p.dir === "left" ? 4 : 6;
          frameIdx = base + p.animFrame;
        } else {
          frameIdx = p.bobFrame;
        }
        ctx.drawImage(assets.lanternjaw[frameIdx], px - TILE / 2, py - TILE / 2, TILE, TILE);
      } else if (p.type === "listener") {
        const base = p.dir === "down" ? 0 : p.dir === "up" ? 2 : p.dir === "left" ? 4 : 6;
        frameIdx = base + (p.moving ? p.animFrame : 0);
        ctx.drawImage(assets.gloamfin[frameIdx], px - TILE / 2, py - TILE / 2, TILE, TILE);
      } else {
        const base = p.dir === "down" ? 0 : p.dir === "up" ? 2 : p.dir === "left" ? 4 : 6;
        frameIdx = base + (p.moving ? p.animFrame : 0);
        ctx.drawImage(assets.flarefish[frameIdx], px - TILE / 2, py - TILE / 2, TILE, TILE);
      }
    }
  }
}

// ---------------------------------------------------------------
// Plankton
// ---------------------------------------------------------------

function renderPlankton(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!gs.plankton[r][c]) continue;
      const visibility = gs.fog[r][c];

      if (visibility === "unrevealed") continue;

      const { x, y } = tileCenter(r, c);
      const dim = visibility === "remembered";

      ctx.fillStyle = COLOR_PLANKTON;
      ctx.globalAlpha = dim ? 0.25 : 0.8;
      // Pulsing animation
      const pulse = 0.7 + 0.3 * Math.sin(Date.now() / 500 + r * 0.5 + c * 0.3);
      const radius = 3 * pulse;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

// ---------------------------------------------------------------
// Drifter
// ---------------------------------------------------------------

function renderDrifter(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  if (!gs.drifter) return;
  const d = gs.drifter;
  const dt = { r: Math.round(d.r), c: Math.round(d.c) };
  const visibility = gs.fog[dt.r]?.[dt.c];
  const isMarked = gs.sonarMarks.some(m => m.r === dt.r && m.c === dt.c);

  if (visibility !== "lit" && !isMarked) return;

  const dx = MAZE_X + d.c * TILE;
  const dy = MAZE_Y + d.r * TILE;

  if (visibility === "lit") {
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 300);
    const gradient = ctx.createRadialGradient(dx, dy, 2, dx, dy, 12);
    gradient.addColorStop(0, `rgba(180, 240, 230, ${0.6 * pulse})`);
    gradient.addColorStop(1, "rgba(180, 240, 230, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(dx - 14, dy - 14, 28, 28);

    ctx.fillStyle = "#b4f0e6";
    ctx.globalAlpha = 0.8 * pulse;
    ctx.beginPath();
    ctx.arc(dx, dy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------
// Ink clouds
// ---------------------------------------------------------------

function renderInk(ctx: CanvasRenderingContext2D, gs: GameState): void {
  for (const ink of gs.inkClouds) {
    const alpha = Math.min(1, ink.timer / 1.5) * 0.7;
    const gradient = ctx.createRadialGradient(ink.x, ink.y, 0, ink.x, ink.y, ink.radius);
    gradient.addColorStop(0, `rgba(11, 10, 31, ${alpha})`);
    gradient.addColorStop(0.6, `rgba(11, 10, 31, ${alpha * 0.8})`);
    gradient.addColorStop(1, "rgba(11, 10, 31, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(ink.x - ink.radius, ink.y - ink.radius, ink.radius * 2, ink.radius * 2);
  }
}

// ---------------------------------------------------------------
// Sonar pulse effects
// ---------------------------------------------------------------

function renderPulseEffects(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  for (const p of gs.pulseEffects) {
    const progress = 1 - p.timer / PULSE_ANIM_DURATION;
    const frameIdx = Math.min(PULSE_ANIM_FRAMES - 1, Math.floor(progress * PULSE_ANIM_FRAMES));
    const img = assets.sonarPulse[frameIdx];

    // Scale the 128x128 sprite to cover the pulse range
    // The pulse range is about 9 tiles = 288 px, but the ring is an effect
    const maxScale = 4.0; // 128 * 4 = 512 px diameter
    const scale = 0.5 + progress * (maxScale - 0.5);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const size = 128 * scale;
    ctx.drawImage(img, p.x - size / 2, p.y - size / 2, size, size);

    // Tint
    if (p.tint === "#5ef2ff") {
      ctx.fillStyle = "rgba(94, 242, 255, 0.15)";
    } else {
      ctx.fillStyle = "rgba(196, 107, 255, 0.15)";
    }
    ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    ctx.restore();
  }
}

// ---------------------------------------------------------------
// Flare effects
// ---------------------------------------------------------------

function renderFlareEffects(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  for (const f of gs.flareEffects) {
    let frameIdx: number;
    if (f.state === "charging") {
      const progress = 1 - f.stateTimer / FLAREFISH_FLARE_CHARGE;
      frameIdx = Math.min(2, Math.floor(progress * 3));
    } else if (f.state === "blooming") {
      const progress = 1 - f.stateTimer / FLAREFISH_FLARE_BLOOM;
      frameIdx = 3 + Math.min(2, Math.floor(progress * 3));
    } else {
      const progress = 1 - f.stateTimer / 0.5;
      frameIdx = 6 + Math.min(1, Math.floor(progress * 2));
    }

    const img = assets.flareBloom[frameIdx];
    const scale = FLAREFISH_FLARE_RADIUS / 64; // 128x128 -> 192px radius = 384px dia = 3x scale
    const size = 128 * scale;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(img, f.x - size / 2, f.y - size / 2, size, size);
    ctx.restore();
  }
}

// ---------------------------------------------------------------
// HUD
// ---------------------------------------------------------------

function renderHUD(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  // Top strip: score (left), mode label (right)
  ctx.font = "48px monospace";
  ctx.fillStyle = COLOR_TEXT_PRIMARY;
  ctx.textAlign = "left";
  ctx.fillText(String(gs.score), 16, 56);

  ctx.font = "14px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.textAlign = "right";
  ctx.fillText("TRENCH", STAGE_W - 16, 30);

  // Bottom strip: lives (left), depth (right), gauges (center)
  // Lives
  const livesX = 16;
  const livesY = STAGE_H - 36;
  for (let i = 0; i < gs.lives; i++) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(assets.glimmerfin[0], livesX + i * 28, livesY, 20, 20);
  }

  // Depth
  ctx.font = "14px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.textAlign = "right";
  ctx.fillText(`DEPTH ${gs.depth}`, STAGE_W - 16, STAGE_H - 16);

  // Sonar gauge
  const gaugeY = STAGE_H - 44;
  const gaugeX = STAGE_W / 2 - 120;
  const gaugeW = 80;
  const gaugeH = 8;
  const sonarReady = gs.sonarCooldown <= 0;
  const sonarFill = 1 - Math.max(0, gs.sonarCooldown) / 3.5;

  ctx.font = "10px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.textAlign = "center";
  ctx.fillText("SONAR", gaugeX + gaugeW / 2, gaugeY - 4);

  ctx.fillStyle = "rgba(94, 242, 255, 0.2)";
  ctx.fillRect(gaugeX, gaugeY, gaugeW, gaugeH);
  ctx.fillStyle = sonarReady ? "#5ef2ff" : "rgba(94, 242, 255, 0.5)";
  ctx.fillRect(gaugeX, gaugeY, gaugeW * sonarFill, gaugeH);

  // Ink gauge
  const inkGaugeX = STAGE_W / 2 + 40;
  const inkReady = gs.inkCooldown <= 0;
  const inkFill = 1 - Math.max(0, gs.inkCooldown) / 8;

  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.fillText("INK", inkGaugeX + gaugeW / 2, gaugeY - 4);

  ctx.fillStyle = "rgba(11, 10, 31, 0.4)";
  ctx.fillRect(inkGaugeX, gaugeY, gaugeW, gaugeH);
  ctx.fillStyle = inkReady ? "#0b0a1f" : "rgba(11, 10, 31, 0.5)";
  ctx.fillRect(inkGaugeX, gaugeY, gaugeW * inkFill, gaugeH);
}

// ---------------------------------------------------------------
// Dive countdown
// ---------------------------------------------------------------

function renderDiveCountdown(ctx: CanvasRenderingContext2D, gs: GameState): void {
  if (gs.diveCountdown <= 0) return;
  const count = Math.ceil(gs.diveCountdown);
  ctx.font = "64px monospace";
  ctx.fillStyle = COLOR_TEXT_PRIMARY;
  ctx.textAlign = "center";
  ctx.fillText(`DIVE ${count}`, STAGE_W / 2, STAGE_H / 2);
}

// ---------------------------------------------------------------
// Pause overlay
// ---------------------------------------------------------------

function renderPauseOverlay(ctx: CanvasRenderingContext2D, gs: GameState): void {
  ctx.fillStyle = "rgba(3, 6, 12, 0.7)";
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.font = "36px monospace";
  ctx.fillStyle = COLOR_TEXT_PRIMARY;
  ctx.textAlign = "center";
  ctx.fillText("PAUSED", STAGE_W / 2, STAGE_H / 2 - 100);

  const items = ["Resume", "Restart", "Quit to Menu"];
  for (let i = 0; i < items.length; i++) {
    ctx.font = "22px monospace";
    if (i === gs.pauseMenuIndex) {
      ctx.fillStyle = COLOR_FORAGER;
      ctx.fillText("> " + items[i], STAGE_W / 2, STAGE_H / 2 - 40 + i * 40);
    } else {
      ctx.fillStyle = COLOR_TEXT_SECONDARY;
      ctx.fillText(items[i], STAGE_W / 2, STAGE_H / 2 - 40 + i * 40);
    }
  }
}

// ---------------------------------------------------------------
// Trench cleared
// ---------------------------------------------------------------

function renderTrenchCleared(ctx: CanvasRenderingContext2D, gs: GameState): void {
  ctx.fillStyle = "rgba(3, 6, 12, 0.5)";
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.font = "36px monospace";
  ctx.fillStyle = COLOR_FORAGER;
  ctx.textAlign = "center";
  ctx.fillText(`DEPTH ${gs.depth} CLEARED`, STAGE_W / 2, STAGE_H / 2);
  ctx.font = "18px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.fillText("+500 BONUS", STAGE_W / 2, STAGE_H / 2 + 40);
}

// ---------------------------------------------------------------
// Title screen
// ---------------------------------------------------------------

function renderTitle(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  // Draw some dim trench tiles in the background for atmosphere
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const { x, y } = tileTL(r, c);
      ctx.imageSmoothingEnabled = false;
      if (isWall(r, c)) {
        ctx.drawImage(assets.trenchWalls[wallAutotileFrame(r, c)], x, y, TILE, TILE);
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(x, y, TILE, TILE);
      } else if (isOpen(r, c)) {
        ctx.drawImage(assets.trenchWalls[16], x, y, TILE, TILE);
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
  }

  // Dark overlay
  ctx.fillStyle = "rgba(3, 6, 12, 0.5)";
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Title
  ctx.font = "72px monospace";
  ctx.fillStyle = COLOR_FORAGER;
  ctx.textAlign = "center";
  ctx.fillText("FATHOM", STAGE_W / 2, 200);

  // Tagline
  ctx.font = "18px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.fillText("HUNT IN THE DARK", STAGE_W / 2, 240);

  // Menu items
  const menuItems = ["DIVE", "HOW TO PLAY"];
  for (let i = 0; i < menuItems.length; i++) {
    ctx.font = "24px monospace";
    if (i === gs.menuIndex) {
      ctx.fillStyle = COLOR_FORAGER;
      ctx.fillText("> " + menuItems[i], STAGE_W / 2, 340 + i * 40);
    } else {
      ctx.fillStyle = COLOR_TEXT_PRIMARY;
      ctx.fillText(menuItems[i], STAGE_W / 2, 340 + i * 40);
    }
  }

  // Copyright or hint
  ctx.font = "12px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.fillText("Arrow keys / WASD to navigate, Enter to select", STAGE_W / 2, STAGE_H - 60);
}

// ---------------------------------------------------------------
// How to play screen
// ---------------------------------------------------------------

function renderHowToPlay(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  ctx.fillStyle = COLOR_FOG;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.font = "36px monospace";
  ctx.fillStyle = COLOR_FORAGER;
  ctx.textAlign = "center";
  ctx.fillText("HOW TO PLAY", STAGE_W / 2, 60);

  ctx.font = "14px monospace";
  ctx.fillStyle = COLOR_TEXT_PRIMARY;
  ctx.textAlign = "left";

  const lines = [
    "",
    "CONTROLS",
    "  Arrow keys / WASD - Move",
    "  Space - Sonar pulse (reveals maze around corners, draws the Listener)",
    "  Shift - Ink cloud (blinds the Lure and Flarefish)",
    "  Esc / P - Pause",
    "",
    "PREDATORS",
    "  The Lure (amber) - hunts your LIGHT. Go dim or use ink to escape.",
    "  The Listener (violet) - hunts your SOUND. Avoid pinging near it.",
    "    It is fast but overshoots corners - juke it at junctions.",
    "  The Flarefish (orange) - hunts in its own FLARE light.",
    "    Get behind a wall or ink before its flare blooms.",
    "",
    "SENSING",
    "  Your passive light travels straight - you can't see around corners.",
    "  Sonar pulses flood through corridors, revealing around bends.",
    "  Eating plankton brightens your light, but attracts the Lure.",
    "",
    "GOAL",
    "  Eat all plankton to clear the trench and descend deeper.",
    "  Deeper trenches have faster predators and shorter sonar range.",
    "",
    "Press Esc or Enter to return",
  ];

  let y = 100;
  for (const line of lines) {
    if (line === "") {
      y += 10;
    } else {
      ctx.fillText(line, 100, y);
      y += 22;
    }
  }
}

// ---------------------------------------------------------------
// Game over screen
// ---------------------------------------------------------------

function renderGameOver(ctx: CanvasRenderingContext2D, gs: GameState, assets: Assets): void {
  // Dim background
  ctx.fillStyle = COLOR_FOG;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Draw some dim trench
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const { x, y } = tileTL(r, c);
      ctx.imageSmoothingEnabled = false;
      if (isWall(r, c)) {
        ctx.drawImage(assets.trenchWalls[wallAutotileFrame(r, c)], x, y, TILE, TILE);
        ctx.fillStyle = "rgba(0,0,0,0.8)";
        ctx.fillRect(x, y, TILE, TILE);
      } else if (isOpen(r, c)) {
        ctx.drawImage(assets.trenchWalls[16], x, y, TILE, TILE);
        ctx.fillStyle = "rgba(0,0,0,0.8)";
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
  }

  ctx.fillStyle = "rgba(3, 6, 12, 0.6)";
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.font = "48px monospace";
  ctx.fillStyle = "#ff7a59";
  ctx.textAlign = "center";
  ctx.fillText("GAME OVER", STAGE_W / 2, 200);

  ctx.font = "24px monospace";
  ctx.fillStyle = COLOR_TEXT_PRIMARY;
  ctx.fillText(`SCORE: ${gs.score}`, STAGE_W / 2, 280);

  ctx.font = "20px monospace";
  ctx.fillStyle = COLOR_TEXT_SECONDARY;
  ctx.fillText(`DEPTH REACHED: ${gs.depth}`, STAGE_W / 2, 320);

  const items = ["PLAY AGAIN", "MENU"];
  for (let i = 0; i < items.length; i++) {
    ctx.font = "24px monospace";
    if (i === gs.menuIndex) {
      ctx.fillStyle = COLOR_FORAGER;
      ctx.fillText("> " + items[i], STAGE_W / 2, 400 + i * 40);
    } else {
      ctx.fillStyle = COLOR_TEXT_PRIMARY;
      ctx.fillText(items[i], STAGE_W / 2, 400 + i * 40);
    }
  }
}