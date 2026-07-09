# Fathom

A bioluminescent deep-sea maze chase that runs entirely in the browser. You are a small glowing forager threading the flooded corridors of a pitch-dark trench, grazing drifting plankton while three very different predators hunt you.

## How to install

```bash
npm ci
```

## How to run in development

```bash
npm run dev
```

Opens a dev server with hot reload. The game runs at the URL shown in the terminal.

## How to build for production

```bash
npm run build
```

Produces a static site in `dist/`. Serve that directory with any static file server — the game runs entirely client-side with no backend.

## Controls

| Key | Action |
| --- | --- |
| Arrow keys / WASD | Move |
| Space | Sonar pulse (reveals maze around corners, draws the Listener) |
| Shift | Ink cloud (blinds the Lure and Flarefish) |
| Esc / P | Pause |
| M | Toggle mute |
| Enter / Space | Confirm menu selection |
| Up/Down / W/S | Navigate menus |

## The predators

- **The Lure** (amber) — hunts your light. Go dim or use ink to escape.
- **The Listener** (violet) — hunts your sound. It is fast but overshoots corners — juke it at junctions.
- **The Flarefish** (orange) — hunts in its own flare light. Get behind a wall or ink before its flare blooms.

## How to play

Eat all plankton in a trench to clear it and descend to the next, deeper trench. Deeper trenches have faster predators and shorter sonar range. Your passive light reveals what is in direct line of sight; sonar pulses flood through corridors and reveal around corners, but alert the Listener. Manage your brightness (eating makes you glow, which attracts the Lure) and use ink to blind the sight-based predators.