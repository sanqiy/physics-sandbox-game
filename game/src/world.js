// The world: everything the player builds and breaks. Entities are groups of engine
// points and links with a kind, so the renderer, the tools and the challenges can all
// talk about "the bridge" or "the tower" instead of raw points.
import { createEngine, KIND_BALL, KIND_WHEEL, LINK_BEAM, LINK_ROD, LINK_ROPE } from './engine.js';
import { makeRandom, hashSeed } from './random.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;
export const GROUND_Y = 720;

const WOOD = '#b07a45';
const WOOD_DARK = '#8a5f33';
const STEEL = '#7d8590';
const BALL_COLORS = ['#e4572e', '#2e86e4', '#f2b705', '#7bc950', '#9b5de5', '#ef476f'];

export function createWorld(opts = {}) {
  const random = opts.random ?? makeRandom(hashSeed('tumbleyard'));
  // Gravity is 3000 in the engine because the world is stepped at 1/120s
  // (two half-steps per 1/60s frame): the verlet term is gravity*dt^2, so
  // two half-steps at 3000 give the same effective 1500 as one 1/60 step.
  const engine = createEngine({ width: WORLD_WIDTH, height: WORLD_HEIGHT, gravity: 3000 });
  const entities = [];
  let nextGroup = 1;
  let beamsUsed = 0;
  let shotsFired = 0;
  let sceneName = 'sandbox';
  let mode = 'sandbox';
  let running = true;

  function track(kind, points, links, extra = {}) {
    const entity = { kind, points, links, group: nextGroup++, ...extra };
    entities.push(entity);
    return entity;
  }

  function removeEntity(entity) {
    for (const l of entity.links) engine.removeLink(l);
    for (const p of entity.points) {
      // A joint may belong to several beams: only drop the point when nothing
      // else holds it (another link, or another entity's point list).
      const stillUsed = engine.links.some((l) => l.a === p || l.b === p)
        || entities.some((e) => e !== entity && e.points.includes(p));
      if (!stillUsed) engine.removePoint(p);
    }
    const at = entities.indexOf(entity);
    if (at >= 0) entities.splice(at, 1);
  }

  function entityAt(x, y) {
    for (let i = entities.length - 1; i >= 0; i -= 1) {
      const e = entities[i];
      for (const p of e.points) {
        if (Math.hypot(p.x - x, p.y - y) < Math.max(18, p.r + 8)) return e;
      }
    }
    return null;
  }

  function snapPoint(x, y, radius = 16) {
    let best = null;
    let bestD = radius;
    for (const p of engine.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  function makeBeam(x1, y1, x2, y2, opts = {}) {
    const a = opts.a ?? snapPoint(x1, y1) ?? engine.addPoint(x1, y1, { r: 0, mass: 0.6 });
    const b = opts.b ?? snapPoint(x2, y2) ?? engine.addPoint(x2, y2, { r: 0, mass: 0.6 });
    if (a === b) return null;
    const link = engine.addLink(a, b, {
      kind: LINK_BEAM,
      stiff: 1,
      maxStrain: opts.maxStrain ?? 0.14,
      width: opts.width ?? 7,
      color: opts.color ?? WOOD,
    });
    beamsUsed += 1;
    return track('beam', [a, b], [link], { color: opts.color ?? WOOD });
  }

  function makeBall(x, y, r = 18, opts = {}) {
    const color = opts.color ?? BALL_COLORS[Math.floor(random() * BALL_COLORS.length)];
    const p = engine.addPoint(x, y, { r, mass: (r / 18) * 1.4, kind: KIND_BALL, color });
    return track('ball', [p], [], { color, r });
  }

  function makeBox(x, y, w = 46, h = 46, opts = {}) {
    const hw = w / 2;
    const hh = h / 2;
    const corners = [
      engine.addPoint(x - hw, y - hh, { r: 2, mass: 0.4 }),
      engine.addPoint(x + hw, y - hh, { r: 2, mass: 0.4 }),
      engine.addPoint(x + hw, y + hh, { r: 2, mass: 0.4 }),
      engine.addPoint(x - hw, y + hh, { r: 2, mass: 0.4 }),
    ];
    const links = [];
    const edge = (i, j) => links.push(engine.addLink(corners[i], corners[j], { kind: LINK_ROD, stiff: 1, width: 4, color: opts.color ?? '#c98f4e' }));
    edge(0, 1); edge(1, 2); edge(2, 3); edge(3, 0); edge(0, 2); edge(1, 3);
    return track('box', corners, links, { w, h, color: opts.color ?? '#c98f4e', home: { x, y } });
  }

  function makeWheel(x, y, r = 17, opts = {}) {
    const p = engine.addPoint(x, y, { r, mass: 1.6, kind: KIND_WHEEL, color: opts.color ?? '#2b2d42' });
    return track('wheel', [p], [], { r, color: opts.color ?? '#2b2d42', drive: !!opts.drive });
  }

  function makeRope(x1, y1, x2, y2, segments = 8) {
    const pts = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const pinned = i === 0;
      pts.push(engine.addPoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { r: 1.5, mass: 0.25, pinned, kind: 'point' }));
    }
    const links = [];
    for (let i = 0; i < segments; i += 1) {
      links.push(engine.addLink(pts[i], pts[i + 1], { kind: LINK_ROPE, stiff: 1, width: 2.5, color: '#d9c9a8' }));
    }
    return track('rope', pts, links, {});
  }

  function makeVehicle(x, y, opts = {}) {
    // The body rides high enough that the wheels clear it: a wheel's top must
    // stay further than its radius plus half a beam's width from the body's
    // bottom and side edges, or the edge shoves the wheel down every step and
    // the rods yank the body over. (Wheels at y + 2, body bottom at y - 23.)
    const body = makeBox(x, y - 40, 96, 34, { color: opts.color ?? '#e4572e' });
    const wheelL = makeWheel(x - 26, y + 2, 17, { drive: true });
    const wheelR = makeWheel(x + 26, y + 2, 17, { drive: true });
    const links = [
      engine.addLink(body.points[2], wheelL.points[0], { kind: LINK_ROD, stiff: 1, width: 4, color: STEEL }),
      engine.addLink(body.points[3], wheelL.points[0], { kind: LINK_ROD, stiff: 1, width: 4, color: STEEL }),
      engine.addLink(body.points[1], wheelR.points[0], { kind: LINK_ROD, stiff: 1, width: 4, color: STEEL }),
      engine.addLink(body.points[2], wheelR.points[0], { kind: LINK_ROD, stiff: 1, width: 4, color: STEEL }),
    ];
    const vehicle = track('vehicle', [...body.points, ...wheelL.points, ...wheelR.points], links, {
      body, wheelL, wheelR, autoDrive: !!opts.autoDrive, driveSpeed: opts.driveSpeed ?? 560,
    });
    return vehicle;
  }

  // A pyramid of crates: floor f (0 is the bottom) has floors - f crates,
  // centred on the one below. A pyramid stands where a rectangular stack
  // shears itself apart — each crate rests centred on the crates below it, the
  // centre of mass stays low, and the wide base resists tipping.
  function makeTower(x, baseY, floors, boxSize = 46) {
    const boxes = [];
    for (let f = 0; f < floors; f += 1) {
      const count = floors - f;
      for (let i = 0; i < count; i += 1) {
        // Boxes in a floor sit boxSize + 6 apart: their corners are 6px apart,
        // past the 4px at which corners shove each other, so the floor does not
        // press itself outward and shear the tower apart.
        const bx = x + (i - (count - 1) / 2) * (boxSize + 6);
        // Floors sit boxSize + 4 apart: a crate corner rests 4px above the edge
        // below it (its radius plus half the edge's width), so this spawns the
        // stack already at its resting distance instead of dropping it 2px and
        // letting the landing jolt shear the tower apart.
        const by = baseY - boxSize / 2 - f * (boxSize + 4);
        boxes.push(makeBox(bx, by, boxSize, boxSize, { color: f % 2 === 0 ? '#c98f4e' : '#a86f3c' }));
      }
    }
    return boxes;
  }

  // A truss bridge from x1 to x2 at height y. By default the deck is the
  // bottom chord and the truss rises above it. With deckTop, the deck is the
  // top chord and the truss hangs below it, so a cart can drive across the
  // deck without the top chord and diagonals blocking its body.
  function makeTrussBridge(x1, x2, y, opts = {}) {
    const span = x2 - x1;
    const panels = opts.panels ?? 6;
    const depth = opts.depth ?? 44;
    const deckTop = !!opts.deckTop;
    const top = [];
    const bottom = [];
    for (let i = 0; i <= panels; i += 1) {
      const x = x1 + (span * i) / panels;
      // With deckTop the deck beams' TOP surface sits at y (their centreline is
      // half a beam width lower), so a wheel rolls from the bank onto the deck
      // with no step to trip over — a 3px lip at the edge flips the cart.
      top.push(engine.addPoint(x, deckTop ? y + 3.5 : y - depth, { r: 0, mass: 0.6 }));
      bottom.push(engine.addPoint(x, deckTop ? y + depth : y, { r: 0, mass: 0.6 }));
    }
    // Pin the ends to the cliffs. With deckTop the lower chord's ends pin into
    // the cliff face below ground level, inside the dirt, out of sight.
    top[0].pinned = true; top[0].invMass = 0;
    bottom[0].pinned = true; bottom[0].invMass = 0;
    top[panels].pinned = true; top[panels].invMass = 0;
    bottom[panels].pinned = true; bottom[panels].invMass = 0;
    const links = [];
    const add = (a, b, kind = LINK_BEAM) => links.push(engine.addLink(a, b, { kind, stiff: 1, width: 7, color: WOOD }));
    for (let i = 0; i < panels; i += 1) {
      add(top[i], top[i + 1]);
      add(bottom[i], bottom[i + 1]);
      add(top[i], bottom[i]);
      add(top[i], bottom[i + 1]);
      add(top[i + 1], bottom[i]);
    }
    beamsUsed += links.length;
    return track('bridge', [...top, ...bottom], links, { x1, x2, y });
  }

  function setGrounds(list) {
    engine.grounds.length = 0;
    for (const g of list) engine.grounds.push(g);
  }

  function flatGround() {
    setGrounds([{ x1: -50, y1: GROUND_Y, x2: WORLD_WIDTH + 50, y2: GROUND_Y }]);
  }

  function clearAll() {
    engine.clear();
    entities.length = 0;
    beamsUsed = 0;
    shotsFired = 0;
  }

  function loadScene(name) {
    clearAll();
    sceneName = name;
    if (name === 'bridge') {
      mode = 'challenge-bridge';
      setGrounds([
        { x1: -50, y1: GROUND_Y, x2: 460, y2: GROUND_Y },
        { x1: 820, y1: GROUND_Y, x2: WORLD_WIDTH + 50, y2: GROUND_Y },
      ]);
      makeVehicle(210, GROUND_Y - 20, { color: '#e4572e' });
    } else if (name === 'tower') {
      mode = 'challenge-tower';
      flatGround();
      makeTower(980, GROUND_Y, 4);
      makeBall(300, GROUND_Y - 60, 22, { color: '#e4572e' });
      makeBall(350, GROUND_Y - 60, 18, { color: '#2e86e4' });
    } else if (name === 'target') {
      mode = 'challenge-target';
      flatGround();
      // A pole with a target ring high on the right.
      const poleBase = engine.addPoint(1060, GROUND_Y, { r: 0, pinned: true });
      const poleTop = engine.addPoint(1060, 210, { r: 0, pinned: true });
      const pole = engine.addLink(poleBase, poleTop, { kind: LINK_ROD, stiff: 1, width: 8, color: STEEL });
      track('pole', [poleBase, poleTop], [pole], {});
      const ring = engine.addPoint(1060, 210, { r: 34, mass: 1, kind: KIND_BALL, color: '#f2b705' });
      track('target', [ring], [], { x: 1060, y: 210, r: 40 });
    } else if (name === 'vehicle') {
      mode = 'sandbox';
      setGrounds([
        { x1: -50, y1: GROUND_Y, x2: 560, y2: GROUND_Y },
        { x1: 560, y1: GROUND_Y, x2: 700, y2: GROUND_Y - 150 },
        { x1: 700, y1: GROUND_Y - 150, x2: 760, y2: GROUND_Y - 150 },
        { x1: 900, y1: GROUND_Y, x2: WORLD_WIDTH + 50, y2: GROUND_Y },
      ]);
      const car = makeVehicle(240, GROUND_Y - 20, { color: '#2e86e4', autoDrive: true, driveSpeed: 720 });
      car.autoDrive = true;
      makeBall(1000, GROUND_Y - 60, 20, { color: '#f2b705' });
      makeBox(1120, GROUND_Y - 23, 46, 46);
    } else {
      mode = 'sandbox';
      flatGround();
      makeTower(990, GROUND_Y, 3);
      // A beam A-frame with a rope swing. The ball is tied to the rope's end
      // with a short rod so it hangs and swings instead of rolling off.
      makeBeam(240, GROUND_Y, 300, GROUND_Y - 190);
      makeBeam(360, GROUND_Y, 300, GROUND_Y - 190);
      makeBeam(240, GROUND_Y - 60, 360, GROUND_Y - 60);
      const swing = makeRope(300, GROUND_Y - 190, 300, GROUND_Y - 90, 6);
      const swingBall = makeBall(300, GROUND_Y - 70, 16, { color: '#9b5de5' });
      engine.addLink(swingBall.points[0], swing.points[swing.points.length - 1], { kind: LINK_ROD, stiff: 1, width: 3, color: '#d9c9a8' });
      makeBall(120, GROUND_Y - 40, 20, { color: '#e4572e' });
      makeBall(180, GROUND_Y - 40, 16, { color: '#2e86e4' });
      makeBox(520, GROUND_Y - 23, 46, 46);
      makeBox(570, GROUND_Y - 23, 46, 46);
      makeBox(545, GROUND_Y - 69, 46, 46);
    }
    return sceneName;
  }

  function fireCannon(fromX, fromY, power = 620, angle = -0.32) {
    if (shotsFired >= 3 && mode.startsWith('challenge')) return null;
    shotsFired += 1;
    const ball = makeBall(fromX, fromY, 26, { color: '#3a3d4d' });
    const p = ball.points[0];
    // A wrecking ball has to be heavy: at its stock mass it bounces off a
    // stiff crate pyramid (which must stand on its own) without moving a
    // block. 5 units of mass lets it smash the tower apart on a solid hit.
    p.mass = 5;
    p.invMass = 1 / 5;
    // The world steps at 1/120s, so the per-step velocity is power / 120.
    p.px = p.x - Math.cos(angle) * power * (1 / 120);
    p.py = p.y - Math.sin(angle) * power * (1 / 120);
    return ball;
  }

  function step(dt, onEvent) {
    // Auto-drive: push the wheels of any auto-driving vehicle.
    for (const e of entities) {
      if (e.kind !== 'vehicle' || !e.autoDrive) continue;
      for (const w of [e.wheelL, e.wheelR]) {
        const p = w.points[0];
        const vx = p.x - p.px;
        const maxV = e.driveSpeed * dt;
        if (vx < maxV) p.px -= Math.min(270 * dt, maxV - vx) * 0.55;
      }
    }
    const events = engine.step(dt);
    if (onEvent) {
      for (const ev of events) onEvent(ev);
    }
    return events;
  }

  function stats() {
    let balls = 0;
    let boxes = 0;
    let beams = 0;
    let ropes = 0;
    for (const e of entities) {
      if (e.kind === 'ball' || e.kind === 'wheel') balls += 1;
      if (e.kind === 'box') boxes += 1;
      if (e.kind === 'beam' || e.kind === 'bridge') beams += e.links.length;
      if (e.kind === 'rope') ropes += 1;
    }
    return { points: engine.points.length, links: engine.links.length, balls, boxes, beams, ropes, entities: entities.length, beamsUsed, shotsFired };
  }

  return {
    engine, entities, random,
    get sceneName() { return sceneName; },
    get mode() { return mode; },
    get running() { return running; },
    setRunning(v) { running = !!v; },
    get beamsUsed() { return beamsUsed; },
    get shotsFired() { return shotsFired; },
    track, removeEntity, entityAt, snapPoint,
    makeBeam, makeBall, makeBox, makeWheel, makeRope, makeVehicle, makeTower, makeTrussBridge,
    loadScene, fireCannon, step, stats, clearAll,
  };
}
