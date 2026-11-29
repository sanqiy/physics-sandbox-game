# Tumbleyard — a physics sandbox game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sanqiy/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sanqiy/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Tumbleyard is a 2D physics sandbox you play in a browser: build structures out of wooden beams, balls, crates, wheels and ropes, then watch them stand — or spectacularly fall apart. A small verlet engine (written for this game, no libraries) gives every beam a breaking point, every ball weight, and every tower a bad day.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No network requests, no build step — `game/` is plain static files.

## Tools

- **Beam** (1) — drag between two points to build. Beams snap to joints and snap apart when over-strained.
- **Ball** (2) — drop a heavy bouncy ball.
- **Crate** (3) — drop a wooden crate. Stack them.
- **Wheel** (4) — drop a wheel. Bolt two under a crate to make a cart.
- **Rope** (5) — drag down from a beam to hang a rope.
- **Grab** (6) — drag any part around, or fling it.
- **Erase** (7) — remove parts.
- **Blast** (8) — detonate. Shoves parts and snaps nearby beams.

**Space** pauses, **F** fires the cannon, **C** clears the yard. Gravity and wind sliders live in the side panel.

## Missions

- **Bridge the Gap** — span the pit with beams so the cart can drive across. Fewer beams, more stars.
- **Topple the Tower** — three cannon shots to knock the tower down.
- **Hit the Target** — lob a ball through the golden ring. Move the mouse to aim; the dotted arc shows the flight.
- **Ramp Run** — a car, a ramp, and a pit. See how far it flies.
- **Sandbox** — free play: a tower, an A-frame with a rope swing, and a pile of things to knock over.

## How it works

`game/src/engine.js` is the verlet physics core (points, links, collisions). `game/src/world.js` builds entities and scenes. `game/src/render.js` draws everything on canvas. `game/src/tools.js` and `game/src/input.js` are the toolbar and pointer handling. `game/src/challenges.js` is the missions. `game/src/particles.js` and `game/src/audio.js` are dust, splinters and synthesized sound. `main.ts` hands the game in: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=76bvwkvt&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
