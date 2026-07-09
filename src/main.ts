import { STAGE_W, STAGE_H, SIM_DT, SIM_HZ } from "./constants";
import { loadAssets } from "./assets";
import { render } from "./renderer";
import {
  createInitialState, startNewGame, emitSonar, releaseInk, update,
  GameState, Direction,
} from "./state";
import { initAudio, toggleMute } from "./audio";

// ---------------------------------------------------------------
// Main
// ---------------------------------------------------------------

async function main() {
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  if (!canvas) throw new Error("No canvas");
  canvas.focus();

  initAudio();

  // Load assets
  const assets = await loadAssets();

  const ctx = canvas.getContext("2d")!;
  let gs = createInitialState();

  // Input state
  const keys = new Set<string>();
  let desiredDir: Direction | null = null;

  function updateDesiredDir() {
    if (keys.has("ArrowUp") || keys.has("w") || keys.has("W")) {
      desiredDir = "up";
    } else if (keys.has("ArrowDown") || keys.has("s") || keys.has("S")) {
      desiredDir = "down";
    } else if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) {
      desiredDir = "left";
    } else if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) {
      desiredDir = "right";
    } else {
      desiredDir = null;
    }
  }

  window.addEventListener("keydown", (e) => {
    keys.add(e.key);

    if (e.key === "Enter" || e.key === " ") {
      handleConfirm(gs);
    } else if (e.key === "Escape" || e.key === "p" || e.key === "P") {
      handleEscape(gs);
    } else if (e.key === "Shift") {
      handleInk(gs);
    } else if (e.key === "m" || e.key === "M") {
      toggleMute();
    } else {
      updateDesiredDir();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key);
    updateDesiredDir();
  });

  function handleConfirm(gs: GameState) {
    if (gs.name === "title") {
      if (gs.menuIndex === 0) {
        startNewGame(gs);
      } else if (gs.menuIndex === 1) {
        gs.name = "howtoplay";
      }
    } else if (gs.name === "howtoplay") {
      gs.name = "title";
    } else if (gs.name === "gameover") {
      if (gs.menuIndex === 0) {
        startNewGame(gs);
      } else if (gs.menuIndex === 1) {
        gs.name = "title";
        gs.menuIndex = 0;
      }
    } else if (gs.name === "paused") {
      if (gs.pauseMenuIndex === 0) {
        gs.name = "trench";
      } else if (gs.pauseMenuIndex === 1) {
        startNewGame(gs);
      } else if (gs.pauseMenuIndex === 2) {
        gs.name = "title";
        gs.menuIndex = 0;
      }
    }
  }

  function handleEscape(gs: GameState) {
    if (gs.name === "howtoplay") {
      gs.name = "title";
    } else if (gs.name === "trench") {
      gs.name = "paused";
      gs.pauseMenuIndex = 0;
    } else if (gs.name === "paused") {
      gs.name = "trench";
    }
  }

  function handleInk(gs: GameState) {
    if (gs.name === "trench") {
      releaseInk(gs);
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === " " && gs.name === "trench") {
      e.preventDefault();
      emitSonar(gs);
    }
  });

  window.addEventListener("keydown", (e) => {
    if (gs.name === "title" || gs.name === "gameover" || gs.name === "howtoplay" || gs.name === "paused") {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        menuUp(gs);
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        menuDown(gs);
      }
    }
  });

  function menuUp(gs: GameState) {
    if (gs.name === "title") {
      gs.menuIndex = Math.max(0, gs.menuIndex - 1);
    } else if (gs.name === "gameover") {
      gs.menuIndex = Math.max(0, gs.menuIndex - 1);
    } else if (gs.name === "paused") {
      gs.pauseMenuIndex = Math.max(0, gs.pauseMenuIndex - 1);
    }
  }

  function menuDown(gs: GameState) {
    if (gs.name === "title") {
      gs.menuIndex = Math.min(1, gs.menuIndex + 1);
    } else if (gs.name === "gameover") {
      gs.menuIndex = Math.min(1, gs.menuIndex + 1);
    } else if (gs.name === "paused") {
      gs.pauseMenuIndex = Math.min(2, gs.pauseMenuIndex + 1);
    }
  }

  // Resize handling
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // Debug hook
  (window as any).__fathomState = () => gs;

  // Fixed timestep game loop
  let accumulator = 0;
  let lastTime = performance.now();

  function loop(time: number) {
    const frameTime = Math.min((time - lastTime) / 1000, 0.1); // cap at 100ms
    lastTime = time;
    accumulator += frameTime;

    while (accumulator >= SIM_DT) {
      try {
        update(gs, SIM_DT, { desiredDir });
      } catch (e) {
        console.error("Update error:", e, "forager:", JSON.stringify({r: gs.forager.r, c: gs.forager.c, dir: gs.forager.dir, moving: gs.forager.moving}));
      }
      accumulator -= SIM_DT;
    }

    resize();
    try {
      render(ctx, gs, assets, canvas.width / (window.devicePixelRatio || 1), canvas.height / (window.devicePixelRatio || 1));
    } catch (e) {
      console.error("Render error:", e);
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

main().catch(console.error);