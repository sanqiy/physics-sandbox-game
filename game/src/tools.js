// The toolbar: every tool the player can pick, and what its mouse drag does to the
// world. Tools never touch the DOM; input.js calls them with world coordinates and
// they write into `view` (ghost beam, aim line) for the renderer.

export const TOOLS = [
  {
    id: 'beam', label: 'Beam', key: '1', icon: '╱',
    hint: 'Drag between two points to build a wooden beam. It snaps to nearby joints.',
    down(world, x, y, t) {
      t.start = { x, y };
      t.snapA = world.snapPoint(x, y, 18);
      return true;
    },
    move(world, x, y, t) {
      if (!t.start) return;
      const a = t.snapA ?? t.start;
      const snapB = world.snapPoint(x, y, 18);
      const b = snapB ?? { x, y };
      t.view.ghost = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, lengthLabel: `${Math.round(Math.hypot(b.x - a.x, b.y - a.y))} px` };
    },
    up(world, x, y, t) {
      t.view.ghost = null;
      if (!t.start) return;
      const a = t.snapA;
      const b = world.snapPoint(x, y, 18);
      const len = Math.hypot(x - t.start.x, y - t.start.y);
      if (len < 24) return;
      const beam = world.makeBeam(t.start.x, t.start.y, x, y, { a: a ?? undefined, b: b ?? undefined });
      if (beam) t.audio.pop();
      t.start = null;
      t.snapA = null;
    },
  },
  {
    id: 'ball', label: 'Ball', key: '2', icon: '●',
    hint: 'Click to drop a bouncy ball. Heavy balls smash through weak beams.',
    down(world, x, y, t) {
      world.makeBall(x, y, 18);
      t.audio.pop();
      return true;
    },
    move() {},
    up() {},
  },
  {
    id: 'box', label: 'Crate', key: '3', icon: '▣',
    hint: 'Click to drop a wooden crate. Stack them into towers and walls.',
    down(world, x, y, t) {
      world.makeBox(x, y, 46, 46);
      t.audio.pop();
      return true;
    },
    move() {},
    up() {},
  },
  {
    id: 'wheel', label: 'Wheel', key: '4', icon: '◉',
    hint: 'Click to drop a wheel. Wheels roll — bolt two under a crate to make a cart.',
    down(world, x, y, t) {
      world.makeWheel(x, y, 17);
      t.audio.pop();
      return true;
    },
    move() {},
    up() {},
  },
  {
    id: 'rope', label: 'Rope', key: '5', icon: '∿',
    hint: 'Drag down from a beam to hang a rope. Ropes hold weight but never push.',
    down(world, x, y, t) {
      t.start = { x, y };
      return true;
    },
    move(world, x, y, t) {
      if (!t.start) return;
      t.view.ghost = { x1: t.start.x, y1: t.start.y, x2: x, y2: y, lengthLabel: '' };
    },
    up(world, x, y, t) {
      t.view.ghost = null;
      if (!t.start) return;
      const len = Math.hypot(x - t.start.x, y - t.start.y);
      if (len >= 40) {
        world.makeRope(t.start.x, t.start.y, x, y, Math.max(4, Math.round(len / 22)));
        t.audio.pop();
      }
      t.start = null;
    },
  },
  {
    id: 'grab', label: 'Grab', key: '6', icon: '✥',
    hint: 'Drag any part around. Hold a structure up while you build under it.',
    down(world, x, y, t) {
      const p = world.engine.pointAt(x, y, 26);
      if (!p) return false;
      t.grabbed = p;
      t.grabOffset = { x: p.x - x, y: p.y - y };
      return true;
    },
    move(world, x, y, t) {
      if (!t.grabbed) return;
      const p = t.grabbed;
      const tx = x + t.grabOffset.x;
      const ty = y + t.grabOffset.y;
      // Drag it firmly toward the cursor: set position, keep velocity for flinging.
      p.px = p.x;
      p.py = p.y;
      p.x = tx;
      p.y = ty;
      t.view.aim = { x1: p.x, y1: p.y, x2: x, y2: y };
    },
    up(world, x, y, t) {
      if (t.grabbed) {
        // Fling: leave a little velocity from the last movement.
        t.grabbed = null;
      }
      t.view.aim = null;
    },
  },
  {
    id: 'erase', label: 'Erase', key: '7', icon: '⌫',
    hint: 'Click a part to remove it. Drag to clear a whole area.',
    down(world, x, y, t) {
      eraseAt(world, x, y);
      t.erasing = true;
      return true;
    },
    move(world, x, y, t) {
      if (t.erasing) eraseAt(world, x, y);
    },
    up(world, x, y, t) { t.erasing = false; },
  },
  {
    id: 'blast', label: 'Blast', key: '8', icon: '✹',
    hint: 'Click to detonate. The blast shoves parts and snaps beams nearby.',
    down(world, x, y, t) {
      world.engine.explode(x, y, 26, 190);
      t.particles.explosion(x, y);
      t.audio.boom();
      return true;
    },
    move() {},
    up() {},
  },
];

function eraseAt(world, x, y) {
  const e = world.entityAt(x, y);
  if (!e) return;
  // A vehicle is a composite: erase its body and wheels with it.
  if (e.kind === 'vehicle') {
    if (e.body) world.removeEntity(e.body);
    if (e.wheelL) world.removeEntity(e.wheelL);
    if (e.wheelR) world.removeEntity(e.wheelR);
  }
  world.removeEntity(e);
}

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

export function toolByKey(key) {
  return TOOLS.find((t) => t.key === key) ?? null;
}
