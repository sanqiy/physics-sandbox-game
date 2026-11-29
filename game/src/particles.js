// Dust, sparks and wooden splinters. A fixed pool, no allocation while the game runs.
export function createParticles(capacity = 420) {
  const parts = [];
  for (let i = 0; i < capacity; i += 1) {
    parts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff', gravity: 1, kind: 'dot' });
  }

  function spawn(x, y, opts = {}) {
    for (const p of parts) {
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = opts.vx ?? 0;
      p.vy = opts.vy ?? 0;
      p.maxLife = opts.life ?? 0.7;
      p.life = p.maxLife;
      p.size = opts.size ?? 2.5;
      p.color = opts.color ?? '#d8c9a3';
      p.gravity = opts.gravity ?? 1;
      p.kind = opts.kind ?? 'dot';
      return p;
    }
    return null;
  }

  function burst(x, y, count, opts = {}) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (opts.speed ?? 120) * (0.3 + Math.random() * 0.9);
      spawn(x, y, {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (opts.up ?? 40),
        life: (opts.life ?? 0.7) * (0.6 + Math.random() * 0.8),
        size: (opts.size ?? 2.5) * (0.6 + Math.random() * 0.9),
        color: opts.color ?? '#d8c9a3',
        gravity: opts.gravity ?? 1,
        kind: opts.kind ?? 'dot',
      });
    }
  }

  function dust(x, y, strength) {
    burst(x, y, Math.round(4 + strength * 10), { speed: 60, up: 10, life: 0.6, size: 3, color: '#cbb98d', gravity: 0.25 });
  }

  function splinters(x, y) {
    burst(x, y, 10, { speed: 190, up: 60, life: 0.8, size: 3.5, color: '#a97c50', gravity: 1.4, kind: 'chip' });
  }

  function explosion(x, y) {
    burst(x, y, 26, { speed: 320, up: 90, life: 0.9, size: 3.5, color: '#ff9a3c', gravity: 0.7 });
    burst(x, y, 14, { speed: 200, up: 60, life: 1.1, size: 4.5, color: '#5c5a55', gravity: 0.4 });
    burst(x, y, 8, { speed: 420, up: 120, life: 0.5, size: 2, color: '#ffe08a', gravity: 0.5 });
  }

  function update(dt) {
    for (const p of parts) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += 900 * p.gravity * dt;
      p.vx *= 0.995;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > 790) { p.y = 790; p.vy *= -0.3; p.vx *= 0.7; }
    }
  }

  function draw(ctx) {
    for (const p of parts) {
      if (!p.active) continue;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 'chip') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 9);
        ctx.fillRect(-p.size, -p.size / 3, p.size * 2, p.size / 3 * 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function clear() {
    for (const p of parts) p.active = false;
  }

  return { spawn, burst, dust, splinters, explosion, update, draw, clear };
}
