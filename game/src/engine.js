// Tumbleyard physics: a small verlet engine written for this game.
// Points carry position and previous position; constraints (beams, ropes, rods) pull
// them back to their rest length; circles collide with each other and with the static
// ground segments. Everything is fixed-step (1/60s) so a scene replays identically.

export const KIND_POINT = 'point';
export const KIND_BALL = 'ball';
export const KIND_WHEEL = 'wheel';

export const LINK_BEAM = 'beam'; // stiff wooden beam, snaps when over-strained
export const LINK_ROD = 'rod'; // stiff steel rod, never snaps
export const LINK_ROPE = 'rope'; // only resists stretching, never compression

export function createEngine(options) {
  const width = options.width;
  const height = options.height;
  let gravity = options.gravity ?? 1500;
  // Six relaxation passes: a crate is six links holding four corners rigid,
  // and three passes leave enough residual stretch that a stack creeps and
  // sinks through itself a little more every step under its own weight.
  const iterations = options.iterations ?? 6;
  const damping = options.damping ?? 0.999;

  let nextId = 1;
  const points = [];
  const links = [];
  const grounds = options.grounds ? options.grounds.slice() : [];
  const events = [];
  let wind = 0;

  function addPoint(x, y, opts = {}) {
    const p = {
      id: nextId++,
      x, y, px: x, py: y,
      r: opts.r ?? 0,
      invMass: opts.pinned ? 0 : 1 / (opts.mass ?? 1),
      pinned: !!opts.pinned,
      kind: opts.kind ?? KIND_POINT,
      color: opts.color ?? null,
      angle: opts.angle ?? 0,
      spin: 0,
      group: opts.group ?? 0,
    };
    points.push(p);
    return p;
  }

  function addLink(a, b, opts = {}) {
    const rest = opts.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    const link = {
      id: nextId++,
      a, b, rest,
      stiff: opts.stiff ?? 1,
      kind: opts.kind ?? LINK_BEAM,
      maxStrain: opts.maxStrain ?? 0.14,
      width: opts.width ?? 7,
      color: opts.color ?? null,
      broken: false,
    };
    links.push(link);
    return link;
  }

  function removePoint(p) {
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].a === p || links[i].b === p) links.splice(i, 1);
    }
    const at = points.indexOf(p);
    if (at >= 0) points.splice(at, 1);
  }

  function removeLink(link) {
    const at = links.indexOf(link);
    if (at >= 0) links.splice(at, 1);
  }

  function pointAt(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const p of points) {
      if (p.pinned) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD + p.r) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  function linksOf(p) {
    return links.filter((l) => l.a === p || l.b === p);
  }

  // Pushes a point out of a segment (a ground line, or a beam or crate edge
  // widened by segRadius). a and b are the segment's endpoint points when it
  // is a link: when the closest point is an endpoint that is itself a real
  // point (a crate corner, r > 0), the contact is left to the circle phase,
  // which pushes the two points apart once. Otherwise a point resting against
  // a corner where three links meet is shoved by each of them in turn, and the
  // pushes add up and drive it through the crate below.
  function collidePointSegment(p, s, segRadius = 0, a = null, b = null) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    if ((t === 0 && a && a.r > 0) || (t === 1 && b && b.r > 0)) return 0;
    const cx = s.x1 + dx * t;
    const cy = s.y1 + dy * t;
    let nx = p.x - cx;
    let ny = p.y - cy;
    const dist = Math.hypot(nx, ny);
    const minDist = p.r + segRadius;
    if (dist >= minDist) return 0;
    if (dist === 0) {
      // Exactly on the line: push back toward the side the point came from,
      // or up the segment's normal when it did not move at all.
      nx = p.px - cx;
      ny = p.py - cy;
      const nl = Math.hypot(nx, ny);
      if (nl === 0) {
        nx = dy;
        ny = -dx;
        const nn = Math.hypot(nx, ny) || 1;
        nx /= nn;
        ny /= nn;
      } else {
        nx /= nl;
        ny /= nl;
      }
    } else {
      nx /= dist;
      ny /= dist;
    }
    const push = minDist - dist;
    const impact = Math.abs((p.x - p.px) * nx + (p.y - p.py) * ny);
    p.x += nx * push;
    p.y += ny * push;
    // Friction: bleed off the velocity a little. Sharp corners grip — a crate
    // corner on a crate edge should stay put, or a tall stack of crates shears
    // itself apart as it settles — while round things keep rolling.
    const grip = p.r <= 2 ? 0.35 : 0.12;
    const vx = (p.x - p.px) * (1 - grip);
    const vy = (p.y - p.py) * (1 - grip);
    p.px = p.x - vx;
    p.py = p.y - vy;
    return impact;
  }

  function collideCircles(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minDist = a.r + b.r;
    if (dist >= minDist || dist === 0) return 0;
    const nx = dx / dist;
    const ny = dy / dist;
    const push = (minDist - dist) / 2;
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) return 0;
    const wa = a.invMass / totalInv;
    const wb = b.invMass / totalInv;
    const impact = Math.abs((b.x - b.px - (a.x - a.px)) * nx + (b.y - b.py - (a.y - a.py)) * ny);
    a.x -= nx * push * 2 * wa;
    a.y -= ny * push * 2 * wa;
    b.x += nx * push * 2 * wb;
    b.y += ny * push * 2 * wb;
    return impact;
  }

  // If the point's motion this step crossed the segment (x1,y1)-(x2,y2), put it
  // back on the side it came from, its radius clear of the line, and bounce it
  // off with the given restitution. Returns the impact speed, or 0 when the
  // motion did not cross. Without this, a fast point jumps clean over a thin
  // ground line or beam in one step and is lost below it.
  function sweptResolve(p, x1, y1, x2, y2, segRadius, restitution) {
    const rx = p.x - p.px;
    const ry = p.y - p.py;
    const sx = x2 - x1;
    const sy = y2 - y1;
    const denom = rx * sy - ry * sx;
    if (Math.abs(denom) < 1e-9) return 0;
    const t = ((x1 - p.px) * sy - (y1 - p.py) * sx) / denom;
    const u = ((x1 - p.px) * ry - (y1 - p.py) * rx) / denom;
    if (t < 0 || t > 1 || u < 0 || u > 1) return 0;
    const ix = p.px + rx * t;
    const iy = p.py + ry * t;
    // The segment's normal, pointing at the side the point came from.
    let nx = sy;
    let ny = -sx;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    if ((p.px - ix) * nx + (p.py - iy) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const vn = rx * nx + ry * ny;
    const minDist = p.r + segRadius;
    p.x = ix + nx * (minDist + 0.5);
    p.y = iy + ny * (minDist + 0.5);
    p.px = p.x - (rx - (1 + restitution) * vn * nx);
    p.py = p.y - (ry - (1 + restitution) * vn * ny);
    return Math.abs(vn);
  }

  // One fixed step. (Two half-steps were tried and reverted: the stored
  // velocity is a whole-step displacement, so halving the step without also
  // rescaling it doubles how fast everything moves and halves gravity.)
  function step(dt) {
    events.length = 0;
    substep(dt);
    return events;
  }

  // Satisfy links, several passes. A link past its strain snaps. Run once
  // before the contacts and once after them: the contacts are stiff position
  // corrections that deform a crate, and the second pass restores its shape
  // in the same step instead of letting the deformation ratchet.
  function solveLinks(passes) {
    for (let iter = 0; iter < passes; iter += 1) {
      for (const l of links) {
        if (l.broken) continue;
        const dx = l.b.x - l.a.x;
        const dy = l.b.y - l.a.y;
        const dist = Math.hypot(dx, dy);
        if (dist === 0) continue;
        const strain = Math.abs(dist - l.rest) / l.rest;
        if (l.kind === LINK_BEAM && strain > l.maxStrain) {
          l.broken = true;
          events.push({ type: 'snap', x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, strength: strain });
          continue;
        }
        if (l.kind === LINK_ROPE && dist <= l.rest) continue;
        const diff = ((dist - l.rest) / dist) * l.stiff * 0.5;
        const totalInv = l.a.invMass + l.b.invMass;
        if (totalInv === 0) continue;
        const wa = l.a.invMass / totalInv;
        const wb = l.b.invMass / totalInv;
        l.a.x += dx * diff * 2 * wa;
        l.a.y += dy * diff * 2 * wa;
        l.b.x -= dx * diff * 2 * wb;
        l.b.y -= dy * diff * 2 * wb;
      }
    }
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].broken) links.splice(i, 1);
    }
  }

  function substep(dt) {
    const dtSq = dt * dt;
    // 1. Integrate.
    for (const p of points) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * damping;
      const vy = (p.y - p.py) * damping;
      const nx = p.x + vx + wind * dtSq;
      const ny = p.y + vy + gravity * dtSq;
      p.px = p.x;
      p.py = p.y;
      p.x = nx;
      p.y = ny;
      if (p.kind === KIND_WHEEL || p.kind === KIND_BALL) {
        p.spin = vx / Math.max(6, p.r);
        p.angle += p.spin;
      }
    }
    // 2. Satisfy links, several passes. A link past its strain snaps.
    solveLinks(iterations);
    // 3. Collide with the ground segments, with every beam as a solid edge, and
    // the world edges. Beams are solid so a cart can drive across a player-built
    // bridge and a ball can rest on a crate's edge.
    // Two passes: the first pass settles the contacts, the second
    // re-solves them after the links were restored, so a tall stack
    // of crates does not ratchet apart one step at a time.
    for (let pass = 0; pass < 2; pass += 1) {
      for (const p of points) {
        if (p.pinned) continue;
        // Swept crossing first: a fast point can jump clean over a thin ground
        // line or beam in one step, and once past it the push-out below would
        // shove it further through instead of back out.
        for (const s of grounds) {
          const impact = sweptResolve(p, s.x1, s.y1, s.x2, s.y2, 0, 0.2);
          if (impact > 9) events.push({ type: 'impact', x: p.x, y: p.y, strength: Math.min(1, impact / 40) });
        }
        for (const l of links) {
          // Every link, not just beams: a crate corner falls through the edge of
          // the crate below it exactly the same way it falls through the ground.
          if (l.a === p || l.b === p) continue;
          const impact = sweptResolve(p, l.a.x, l.a.y, l.b.x, l.b.y, l.width / 2, 0.1);
          if (impact > 9) events.push({ type: 'impact', x: p.x, y: p.y, strength: Math.min(1, impact / 40) });
        }
        for (const s of grounds) {
          const impact = collidePointSegment(p, s);
          if (impact > 9) events.push({ type: 'impact', x: p.x, y: p.y, strength: Math.min(1, impact / 40) });
        }
        for (const l of links) {
          if (l.a === p || l.b === p) continue;
          const impact = collidePointSegment(p, { x1: l.a.x, y1: l.a.y, x2: l.b.x, y2: l.b.y }, l.width / 2, l.a, l.b);
          if (impact > 9) events.push({ type: 'impact', x: p.x, y: p.y, strength: Math.min(1, impact / 40) });
        }
        if (p.x < p.r) { p.x = p.r; }
        if (p.x > width - p.r) { p.x = width - p.r; }
        // No floor at the bottom of the screen: a pit is a real pit. Things that
        // fall in settle far below, out of sight.
        if (p.y > height + 400 - p.r) {
          p.y = height + 400 - p.r;
          const vy = p.y - p.py;
          if (Math.abs(vy) > 9) events.push({ type: 'impact', x: p.x, y: p.y, strength: Math.min(1, Math.abs(vy) / 40) });
          p.py = p.y + vy * 0.35; // bounce a little
        }
        if (p.y < -400) { p.y = -400; p.py = p.y; }
      }
      // 3b. Restore the links' shape after the contacts deformed it, in the
      // same step, so a stack of crates does not ratchet shorter every step.
      // Only between passes: a restore after the last pass yanks the cart's
      // wheels back down through the deck via the stiff suspension rods.
      if (pass === 0) solveLinks(2);
    }
    // 4. Circle against circle (only points with a radius).
    const circles = points.filter((p) => p.r > 0);
    for (let i = 0; i < circles.length; i += 1) {
      for (let j = i + 1; j < circles.length; j += 1) {
        const impact = collideCircles(circles[i], circles[j]);
        if (impact > 12) {
          events.push({
            type: 'impact',
            x: (circles[i].x + circles[j].x) / 2,
            y: (circles[i].y + circles[j].y) / 2,
            strength: Math.min(1, impact / 45),
          });
        }
      }
    }
  }

  function explode(x, y, power, radius) {
    let hit = 0;
    for (const p of points) {
      if (p.pinned) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist === 0) continue;
      const force = (1 - dist / radius) * power;
      const nx = dx / dist;
      const ny = dy / dist;
      p.px -= nx * force;
      p.py -= ny * force - force * 0.35;
      hit += 1;
    }
    // Beams near the blast snap.
    for (const l of links) {
      const mx = (l.a.x + l.b.x) / 2;
      const my = (l.a.y + l.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.55 && l.kind === LINK_BEAM) {
        l.broken = true;
        events.push({ type: 'snap', x: mx, y: my, strength: 0.5 });
      }
    }
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].broken) links.splice(i, 1);
    }
    return hit;
  }

  function clear() {
    points.length = 0;
    links.length = 0;
    nextId = 1;
  }

  return {
    width, height,
    get gravity() { return gravity; },
    setGravity(v) { gravity = v; },
    points, links, grounds,
    get wind() { return wind; },
    setWind(v) { wind = v; },
    addPoint, addLink, removePoint, removeLink, pointAt, linksOf,
    step, explode, clear,
  };
}
