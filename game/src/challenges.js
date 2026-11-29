// The three missions and the sandbox. Each mission names its goal in plain words,
// checks it against the world every step, and awards stars. The sandbox has no goal:
// it is free play, and the score is the mess you made.
export const MISSIONS = [
  {
    id: 'bridge',
    scene: 'bridge',
    name: 'Bridge the Gap',
    short: 'Build a bridge the cart can drive across.',
    detail: 'The cart rolls on its own. Span the pit with beams — fewer beams, more stars. A beam snaps if it is pulled too far.',
    goal: 'Get the cart to the far bank.',
    stars: (world) => {
      const cart = world.entities.find((e) => e.kind === 'vehicle');
      if (!cart) return 0;
      const cx = (cart.body.points[0].x + cart.body.points[2].x) / 2;
      if (cx < 820) return 0;
      if (world.beamsUsed <= 12) return 3;
      if (world.beamsUsed <= 20) return 2;
      return 1;
    },
    check: (world) => {
      const cart = world.entities.find((e) => e.kind === 'vehicle');
      if (!cart) return { done: false };
      const cx = (cart.body.points[0].x + cart.body.points[2].x) / 2;
      const lowest = Math.max(...cart.body.points.map((p) => p.y), ...cart.wheelL.points.map((p) => p.y), ...cart.wheelR.points.map((p) => p.y));
      if (cx >= 820) return { done: true, text: 'The cart made it across!' };
      if (lowest > 745) return { done: false, failed: true, text: 'The cart fell in the pit.' };
      return { done: false };
    },
  },
  {
    id: 'tower',
    scene: 'tower',
    name: 'Topple the Tower',
    short: 'Knock the tower down with the cannon.',
    detail: 'Press FIRE (or F) to launch a wrecking ball. You have 3 shots. A block counts as toppled when it has moved well away from where it started.',
    goal: 'Topple at least 7 of the 10 blocks.',
    stars: (world) => {
      const toppled = countToppled(world);
      if (toppled >= 10) return 3;
      if (toppled >= 9) return 2;
      if (toppled >= 7) return 1;
      return 0;
    },
    check: (world) => {
      const toppled = countToppled(world);
      if (toppled >= 7) return { done: true, text: `Tower down! ${toppled} of 10 blocks toppled.` };
      if (world.shotsFired >= 3) {
        const balls = world.entities.filter((e) => e.kind === 'ball');
        const still = balls.some((b) => Math.abs(b.points[0].x - b.points[0].px) + Math.abs(b.points[0].y - b.points[0].py) > 0.6);
        // 0.6 px per 1/120s step: the per-step velocity is half what it was at 1/60s.
        if (!still) return { done: false, failed: true, text: `Out of shots — ${toppled} of 10 toppled. Try again!` };
      }
      return { done: false };
    },
  },
  {
    id: 'target',
    scene: 'target',
    name: 'Hit the Target',
    short: 'Lob a ball through the golden ring.',
    detail: 'Press FIRE (or F) to launch from the cannon on the left. The ball arcs — aim high. 3 shots, and a hit on the first shot is worth 3 stars.',
    goal: 'Land a ball inside the golden ring.',
    stars: (world) => {
      if (!world._targetHit) return 0;
      if (world.shotsFired <= 1) return 3;
      if (world.shotsFired <= 2) return 2;
      return 1;
    },
    check: (world) => {
      if (world._targetHit) return { done: true, text: 'Bullseye! Right through the ring.' };
      if (world.shotsFired >= 3) {
        const balls = world.entities.filter((e) => e.kind === 'ball');
        const still = balls.some((b) => Math.abs(b.points[0].x - b.points[0].px) + Math.abs(b.points[0].y - b.points[0].py) > 0.6);
        if (!still) return { done: false, failed: true, text: 'Out of shots — the ring is still waiting.' };
      }
      return { done: false };
    },
  },
];

export function countToppled(world) {
  let toppled = 0;
  for (const e of world.entities) {
    if (e.kind !== 'box' || !e.home) continue;
    const cx = (e.points[0].x + e.points[2].x) / 2;
    const cy = (e.points[0].y + e.points[2].y) / 2;
    if (Math.hypot(cx - e.home.x, cy - e.home.y) > 70) toppled += 1;
  }
  return toppled;
}

export function checkTargetHit(world) {
  const target = world.entities.find((e) => e.kind === 'target');
  if (!target) return false;
  for (const e of world.entities) {
    if (e.kind !== 'ball') continue;
    const p = e.points[0];
    if (Math.hypot(p.x - target.x, p.y - target.y) < target.r + 6) {
      world._targetHit = true;
      return true;
    }
  }
  return !!world._targetHit;
}

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) ?? null;
}

export function missionByScene(scene) {
  return MISSIONS.find((m) => m.scene === scene) ?? null;
}
