import { chromium } from "playwright";
import { createServer } from "http";
import { readFileSync, existsSync, readdirSync, renameSync } from "fs";
import { join, extname } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const distDir = join(__dirname, "dist");

const mimeTypes = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".png": "image/png",
  ".css": "text/css",
  ".json": "application/json",
};

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const subPath = "/sub/path";
  let pathname = url.pathname;
  if (pathname.startsWith(subPath)) {
    pathname = pathname.slice(subPath.length) || "/";
  }
  const filePath = pathname === "/" ? join(distDir, "index.html") : join(distDir, pathname.slice(1));
  if (existsSync(filePath)) {
    const ext = extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(readFileSync(filePath));
  } else {
    console.log("404:", pathname);
    res.writeHead(404);
    res.end();
  }
});

server.listen(8081, async () => {
  console.log("Server at http://localhost:8081/sub/path/");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  const errors = [];
  page.on("console", (msg) => {
    errors.push(msg.type() + ": " + msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));

  try {
    await page.goto("http://localhost:8081/sub/path/", { waitUntil: "networkidle", timeout: 15000 });
    await page.waitForTimeout(1000);
    await page.click("canvas");
    await page.waitForTimeout(100);

    if (errors.length > 0) {
      console.error("Initial errors:", errors.slice(0, 5));
    }

    let gs = await page.evaluate(() => {
      const fn = window.__fathomState;
      if (!fn) return "no state fn";
      const s = fn();
      return { name: s.name, score: s.score, lives: s.lives, depth: s.depth, menuIndex: s.menuIndex };
    });
    console.log("Initial state:", JSON.stringify(gs));

    await page.screenshot({ path: join(__dirname, "proof", "title.png") });
    console.log("Saved title.png");

    // Navigate to How to Play
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(100);
    gs = await page.evaluate(() => {
      const s = window.__fathomState();
      return { name: s.name, menuIndex: s.menuIndex };
    });
    console.log("After down:", JSON.stringify(gs));

    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(100);

    // Start game
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    gs = await page.evaluate(() => {
      const s = window.__fathomState();
      return { name: s.name, diveCountdown: s.diveCountdown };
    });
    console.log("After enter:", JSON.stringify(gs));

    // Wait for dive countdown
    await page.waitForTimeout(3000);
    gs = await page.evaluate(() => {
      const s = window.__fathomState();
      return { name: s.name, score: s.score, lives: s.lives, forager: { r: s.forager.r, c: s.forager.c, dir: s.forager.dir, moving: s.forager.moving }, predators: s.predators.map(p => ({ type: p.type, state: p.state, r: Math.round(p.r), c: Math.round(p.c), releaseTimer: p.releaseTimer })) };
    });
    console.log("Trench state:", JSON.stringify(gs));

// Move around
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(500);
    gs = await page.evaluate(() => {
      const s = window.__fathomState();
      return { forager: { r: s.forager.r, c: s.forager.c, dir: s.forager.dir, moving: s.forager.moving }, desiredDir: s.desiredDir };
    });
    console.log("During right:", JSON.stringify(gs));
    await page.keyboard.up("ArrowRight");

    await page.keyboard.down("ArrowDown");
    await page.waitForTimeout(500);
    await page.keyboard.up("ArrowDown");
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    gs = await page.evaluate(() => {
      const s = window.__fathomState();
      return { forager: { r: s.forager.r, c: s.forager.c, dir: s.forager.dir, moving: s.forager.moving }, sonarCooldown: s.sonarCooldown };
    });
    console.log("After move+sonar:", JSON.stringify(gs));

    await page.screenshot({ path: join(__dirname, "proof", "gameplay.png") });
    console.log("Saved gameplay.png");

    // Move around to try to get caught
    for (let round = 0; round < 10; round++) {
      for (let i = 0; i < 40; i++) {
        const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
        await page.keyboard.down(keys[i % 4]);
        await page.waitForTimeout(80);
        await page.keyboard.up(keys[i % 4]);
        if (i % 4 === 0) {
          await page.keyboard.press("Space");
          await page.waitForTimeout(80);
        }
      }
      await page.waitForTimeout(2500);
      gs = await page.evaluate(() => {
        const s = window.__fathomState();
        return { name: s.name, lives: s.lives, score: s.score, dyingTimer: s.dyingTimer };
      });
      console.log(`Round ${round} state:`, JSON.stringify(gs));
      if (gs.name === "gameover") break;
    }

    await page.screenshot({ path: join(__dirname, "proof", "game-over.png") });
    console.log("Saved game-over.png");

    // Record sonar clip
    const sonarCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: join(__dirname, "proof"), size: { width: 1280, height: 720 } },
    });
    const sonarPage = await sonarCtx.newPage();
    await sonarPage.goto("http://localhost:8081/sub/path/", { waitUntil: "networkidle", timeout: 15000 });
    await sonarPage.waitForTimeout(500);
    await sonarPage.keyboard.press("Enter");
    await sonarPage.waitForTimeout(2500);
    for (let i = 0; i < 8; i++) {
      const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
      await sonarPage.keyboard.down(keys[i % 4]);
      await sonarPage.waitForTimeout(200);
      await sonarPage.keyboard.up(keys[i % 4]);
      if (i % 2 === 0) {
        await sonarPage.keyboard.press("Space");
        await sonarPage.waitForTimeout(400);
      }
    }
    await sonarCtx.close();
    const sonarFiles = readdirSync(join(__dirname, "proof"));
    const sonarWebm = sonarFiles.find(f => f.endsWith(".webm") && f !== "hunt.webm");
    if (sonarWebm) {
      renameSync(join(__dirname, "proof", sonarWebm), join(__dirname, "proof", "sonar.webm"));
      console.log("Saved sonar.webm");
    }

    // Record hunt clip
    const huntCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: join(__dirname, "proof"), size: { width: 1280, height: 720 } },
    });
    const huntPage = await huntCtx.newPage();
    await huntPage.goto("http://localhost:8081/sub/path/", { waitUntil: "networkidle", timeout: 15000 });
    await huntPage.waitForTimeout(500);
    await huntPage.keyboard.press("Enter");
    await huntPage.waitForTimeout(3000);
    for (let i = 0; i < 20; i++) {
      const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
      await huntPage.keyboard.down(keys[i % 4]);
      await huntPage.waitForTimeout(100);
      await huntPage.keyboard.up(keys[i % 4]);
      if (i % 3 === 0) await huntPage.keyboard.press("Space");
      await huntPage.waitForTimeout(50);
    }
    await huntPage.keyboard.press("Shift");
    await huntPage.waitForTimeout(500);
    await huntCtx.close();
    const huntFiles = readdirSync(join(__dirname, "proof"));
    const huntWebm = huntFiles.find(f => f.endsWith(".webm") && f !== "sonar.webm");
    if (huntWebm) {
      renameSync(join(__dirname, "proof", huntWebm), join(__dirname, "proof", "hunt.webm"));
      console.log("Saved hunt.webm");
    }

    console.log("All proof files captured!");
    console.log("All console messages:", errors.slice(0, 20));

  } catch (err) {
    console.error("Error:", err);
    try { await page.screenshot({ path: join(__dirname, "proof", "error.png") }); } catch (e) {}
  } finally {
    await browser.close();
    server.close();
    process.exit(0);
  }
});