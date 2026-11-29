// Everything the player sees, drawn on one canvas: the blueprint yard, the ground,
// every beam, ball, box, wheel and rope, and the particles. No images are loaded —
// every texture is drawn with canvas calls, so the game has no network requests.
import { WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from './world.js';

const SKY_TOP = '#20242e';
const SKY_BOTTOM = '#2e3242';
const GRID = 'rgba(255,255,255,0.045)';
const DIRT = '#4a3626';
const DIRT_TOP = '#6b9e4a';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(1, SKY_BOTTOM);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    // Blueprint grid.
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_WIDTH; x += 40) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, WORLD_HEIGHT);
    }
    for (let y = 0; y <= WORLD_HEIGHT; y += 40) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(WORLD_WIDTH, y + 0.5);
    }
    ctx.stroke();
    // Distant hills.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(220, GROUND_Y - 120, 480, GROUND_Y - 30);
    ctx.quadraticCurveTo(760, GROUND_Y - 150, 1040, GROUND_Y - 50);
    ctx.quadraticCurveTo(1180, GROUND_Y - 90, WORLD_WIDTH, GROUND_Y - 40);
    ctx.lineTo(WORLD_WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Moon.
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath();
    ctx.arc(1120, 110, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244,234,210,0.25)';
    ctx.beginPath();
    ctx.arc(1120, 110, 48, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGrounds(grounds) {
    for (const s of grounds) {
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      ctx.save();
      ctx.translate(s.x1, s.y1);
      ctx.rotate(angle);
      ctx.fillStyle = DIRT;
      ctx.fillRect(-4, 0, len + 8, WORLD_HEIGHT - Math.min(s.y1, s.y2) + 40);
      ctx.fillStyle = DIRT_TOP;
      ctx.fillRect(-4, -6, len + 8, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(-4, -6, len + 8, 3);
      ctx.restore();
    }
  }

  function drawBeam(a, b, width, color) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    roundRect(ctx, -2, -width / 2, len + 4, width, width / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -width / 2 + 1.5);
    ctx.lineTo(len, -width / 2 + 1.5);
    ctx.moveTo(0, width / 2 - 1.5);
    ctx.lineTo(len, width / 2 - 1.5);
    ctx.stroke();
    // Bolts at both joints.
    ctx.fillStyle = '#3c3a36';
    ctx.beginPath();
    ctx.arc(2, 0, 3, 0, Math.PI * 2);
    ctx.arc(len - 2, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d3c3';
    ctx.beginPath();
    ctx.arc(2, 0, 1.2, 0, Math.PI * 2);
    ctx.arc(len - 2, 0, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall(p, color) {
    const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.15, p.x, p.y, p.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, color);
    g.addColorStop(1, '#1c1c22');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawWheel(p, color) {
    drawBall(p, '#2b2d42');
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeStyle = '#c9c4b4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.lineTo(Math.cos(a) * (p.r - 2), Math.sin(a) * (p.r - 2));
    }
    ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBox(entity) {
    const pts = entity.points;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = entity.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Wood grain: a diagonal line across the box.
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.stroke();
  }

  function drawRope(entity) {
    ctx.strokeStyle = '#d9c9a8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(entity.points[0].x, entity.points[0].y);
    for (let i = 1; i < entity.points.length; i += 1) ctx.lineTo(entity.points[i].x, entity.points[i].y);
    ctx.stroke();
  }

  function drawTarget(entity) {
    const p = entity.points[0];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = '#f2b705';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f2b705';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TARGET', 0, -52);
    ctx.restore();
  }

  function drawGhost(ghost) {
    if (!ghost) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ghost.x1, ghost.y1);
    ctx.lineTo(ghost.x2, ghost.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(ghost.x1, ghost.y1, 6, 0, Math.PI * 2);
    ctx.arc(ghost.x2, ghost.y2, 6, 0, Math.PI * 2);
    ctx.fill();
    if (ghost.lengthLabel) {
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(ghost.lengthLabel, (ghost.x1 + ghost.x2) / 2, (ghost.y1 + ghost.y2) / 2 - 14);
    }
    ctx.restore();
  }

  function drawCannon(x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#3a3d4d';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(angle);
    ctx.fillStyle = '#555867';
    ctx.fillRect(0, -11, 52, 22);
    ctx.fillStyle = '#2b2d42';
    ctx.fillRect(44, -13, 12, 26);
    ctx.restore();
    ctx.fillStyle = '#c9c4b4';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CANNON', x, y + 44);
  }

  function draw(world, view) {
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawBackground();
    drawGrounds(world.engine.grounds);
    for (const e of world.entities) {
      if (e.kind === 'rope') drawRope(e);
      if (e.kind === 'target') drawTarget(e);
    }
    for (const e of world.entities) {
      if (e.kind === 'beam' || e.kind === 'bridge') {
        for (const l of e.links) drawBeam(l.a, l.b, l.width, l.color ?? '#b07a45');
      }
      if (e.kind === 'box') drawBox(e);
      if (e.kind === 'vehicle') {
        // Suspension struts.
        ctx.strokeStyle = '#7d8590';
        ctx.lineWidth = 4;
        for (const l of e.links) {
          ctx.beginPath();
          ctx.moveTo(l.a.x, l.a.y);
          ctx.lineTo(l.b.x, l.b.y);
          ctx.stroke();
        }
        drawBox(e.body);
        drawWheel(e.wheelL.points[0]);
        drawWheel(e.wheelR.points[0]);
      }
    }
    for (const e of world.entities) {
      if (e.kind === 'ball') drawBall(e.points[0], e.color);
      if (e.kind === 'wheel') drawWheel(e.points[0]);
    }
    if (view.cannon) drawCannon(view.cannon.x, view.cannon.y, view.cannon.angle);
    view.particles.draw(ctx);
    drawGhost(view.ghost);
    if (view.aim) {
      ctx.save();
      if (view.aim.dots) {
        // Cannon trajectory preview: a dotted arc.
        ctx.fillStyle = 'rgba(255,224,138,0.85)';
        for (const d of view.aim.dots) {
          ctx.beginPath();
          ctx.arc(d.x, d.y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(view.aim.x1, view.aim.y1);
        ctx.lineTo(view.aim.x2, view.aim.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  return { draw, ctx };
}
