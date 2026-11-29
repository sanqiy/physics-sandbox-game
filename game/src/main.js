// Tumbleyard boot: builds the world, the renderer and the input, runs the fixed
// step loop, keeps the HUD honest, and stages the demo scenes the screenshots use
// (?demo=bridge|collapse|vehicle|target|sandbox fast-forwards the sim so the shot
// is the same every time). The game is also playable with no query at all.
import { createWorld, WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createParticles } from './particles.js';
import { createAudio } from './audio.js';
import { TOOLS } from './tools.js';
import { MISSIONS, missionByScene, checkTargetHit } from './challenges.js';
import { makeRandom, hashSeed } from './random.js';

const STEP = 1 / 60;

const params = new URLSearchParams(location.search);
const demo = params.get('demo');
const sceneParam = params.get('scene');

const canvas = document.getElementById('game');
const toolbarEl = document.getElementById('toolbar');
const statusEl = document.getElementById('status');
const statsEl = document.getElementById('stats');
const missionEl = document.getElementById('mission');
const bannerEl = document.getElementById('banner');
const modeButtons = [...document.querySelectorAll('[data-mode]')];

const audio = createAudio();
const particles = createParticles();
const view = { ghost: null, aim: null, particles, cannon: null };
const world = createWorld({ random: makeRandom(hashSeed('tumbleyard')) });
const renderer = createRenderer(canvas);

let mission = null;
let missionState = 'playing'; // playing | won | failed
let aimAngle = -0.32;
let lastImpactSound = 0;
let accumulator = 0;
let lastTime = performance.now();

function cannonPos() {
  return { x: 120, y: GROUND_Y - 60 };
}

function missionPower() {
  // The tower needs a harder hit than the ring: 2300 smashes the pyramid
  // apart. The ring is a long high lob and needs 2700 to get up to it.
  return mission?.id === 'tower' ? 2300 : mission?.id === 'target' ? 2700 : 1900;
}

function fire() {
  if (!mission || missionState !== 'playing') return;
  if (world.mode !== 'challenge-tower' && world.mode !== 'challenge-target') return;
  const from = cannonPos();
  const ball = world.fireCannon(from.x, from.y, missionPower(), aimAngle);
  if (ball) {
    audio.pop();
    updateMissionCard();
  }
}

function loadMissionScene(scene) {
  world.loadScene(scene);
  mission = missionByScene(scene);
  missionState = 'playing';
  aimAngle = mission?.id === 'target' ? -0.67 : -0.32;
  view.cannon = mission ? cannonPos() : null;
  bannerEl.hidden = true;
  updateMissionCard();
  updateModeButtons();
  updateStats();
}

function updateModeButtons() {
  for (const b of modeButtons) {
    const active = (b.dataset.mode === 'sandbox' && world.sceneName === 'sandbox')
      || (b.dataset.mode === 'vehicle' && world.sceneName === 'vehicle')
      || (mission && b.dataset.mode === mission.id);
    b.classList.toggle('active', !!active);
  }
}

function starsHtml(n) {
  return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
}

function updateMissionCard() {
  if (!mission) {
    missionEl.innerHTML = `<strong>Free play</strong><span>Build anything. Beams snap, towers fall, balls bounce. Try the missions for a goal.</span>`;
    return;
  }
  const stars = mission.stars(world);
  missionEl.innerHTML = `
    <strong>${mission.name} ${missionState === 'won' ? starsHtml(stars) : ''}</strong>
    <span>${mission.short}</span>
    <span class="goal">${mission.goal}</span>
    <span class="detail">${mission.detail}</span>
    ${mission.id === 'tower' || mission.id === 'target'
      ? `<span class="shots">Shots left: ${Math.max(0, 3 - world.shotsFired)} of 3</span>`
      : `<span class="shots">Beams used: ${world.beamsUsed}</span>`}
    ${mission.id === 'tower' || mission.id === 'target'
      ? `<button id="fireBtn" type="button">FIRE (F)</button>` : ''}
    ${mission.id === 'bridge' ? `<button id="testBtn" type="button">Send the cart</button>` : ''}
    <button id="retryBtn" type="button">Restart</button>`;
  const fireBtn = document.getElementById('fireBtn');
  if (fireBtn) fireBtn.addEventListener('click', fire);
  const testBtn = document.getElementById('testBtn');
  if (testBtn) {
    testBtn.addEventListener('click', () => {
      const cart = world.entities.find((e) => e.kind === 'vehicle');
      if (cart) cart.autoDrive = true;
    });
  }
  document.getElementById('retryBtn').addEventListener('click', () => loadMissionScene(world.sceneName));
}

function showBanner(text, won) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('won', !!won);
  bannerEl.classList.toggle('lost', !won);
}

function updateStats() {
  const s = world.stats();
  statsEl.textContent = `${s.points} parts · ${s.links} joints · ${s.balls} balls · ${s.boxes} crates · ${s.beams} beams`;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function buildToolbar() {
  for (const tool of TOOLS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool';
    b.dataset.tool = tool.id;
    b.title = `${tool.label} (${tool.key}) — ${tool.hint}`;
    b.innerHTML = `<span class="icon">${tool.icon}</span><span class="name">${tool.label}</span><span class="key">${tool.key}</span>`;
    b.addEventListener('click', () => input.setTool(tool.id));
    toolbarEl.appendChild(b);
  }
}

function onToolChange(tool) {
  for (const b of toolbarEl.querySelectorAll('.tool')) {
    b.classList.toggle('active', b.dataset.tool === tool.id);
  }
  setStatus(tool.hint);
}

function onTogglePlay() {
  world.setRunning(!world.running);
  document.getElementById('playBtn').textContent = world.running ? '❚❚ Pause' : '▶ Play';
  setStatus(world.running ? 'Simulation running.' : 'Paused — build in peace, then press Play.');
}

function onClear() {
  const scene = world.sceneName;
  world.loadScene(scene);
  missionState = 'playing';
  bannerEl.hidden = true;
  updateMissionCard();
  updateStats();
  setStatus('Cleared. Fresh yard.');
}

const input = createInput(canvas, world, {
  view, audio, particles,
  onToolChange,
  onTogglePlay,
  onFire: fire,
  onClear,
});

// Cannon aim: the dotted arc follows the mouse in cannon missions.
canvas.addEventListener('pointermove', (event) => {
  if (!mission || missionState !== 'playing') { view.aim = null; return; }
  if (world.mode !== 'challenge-tower' && world.mode !== 'challenge-target') { view.aim = null; return; }
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH;
  const y = ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT;
  const from = cannonPos();
  if (x < from.x + 40) { view.aim = null; return; }
  aimAngle = Math.max(-0.7, Math.min(-0.05, Math.atan2(from.y - y, x - from.x)));
  // Dotted predicted arc. The engine's verlet step adds gravity*dt^2 per
  // half-step, which makes the effective gravity 3000 (twice the 1500 the
  // world is tuned around) — the dots must use 3000 or they overshoot the
  // real arc and the aim lies.
  const power = missionPower();
  const vx = Math.cos(aimAngle) * power;
  const vy = Math.sin(aimAngle) * power;
  const dots = [];
  for (let i = 1; i <= 14; i += 1) {
    const t = i * 0.09;
    dots.push({ x: from.x + vx * t, y: from.y + vy * t + 0.5 * 3000 * t * t });
  }
  view.aim = { dots };
});

function handleEvent(ev) {
  const now = performance.now();
  if (ev.type === 'snap') {
    particles.splinters(ev.x, ev.y);
    audio.snap();
  } else if (ev.type === 'impact') {
    particles.dust(ev.x, ev.y, ev.strength);
    if (ev.strength > 0.45 && now - lastImpactSound > 120) {
      lastImpactSound = now;
      audio.thud(ev.strength);
    }
  }
}

function stepOnce() {
  // Two half-steps at 1/120s per 1/60s frame: the finer timestep is what
  // keeps a tall stack of crates standing (a single 1/60 step deforms the
  // contacts too much per step and the tower ratchets apart).
  world.step(STEP / 2, handleEvent);
  world.step(STEP / 2, handleEvent);
  if (mission && missionState === 'playing') {
    if (mission.id === 'target') checkTargetHit(world);
    const result = mission.check(world);
    if (result.done) {
      missionState = 'won';
      audio.win();
      showBanner(`${mission.name} — ${result.text} ${starsHtml(mission.stars(world))}`, true);
      updateMissionCard();
    } else if (result.failed) {
      missionState = 'failed';
      showBanner(`${mission.name} — ${result.text}`, false);
      updateMissionCard();
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (world.running) {
    accumulator += elapsed;
    let n = 0;
    while (accumulator >= STEP && n < 5) {
      stepOnce();
      accumulator -= STEP;
      n += 1;
    }
    if (n === 5) accumulator = 0;
  }
  particles.update(elapsed);
  renderer.draw(world, view);
  if (Math.floor(now / 250) !== Math.floor((now - elapsed * 1000) / 250)) updateStats();
}

// ---- demo scenes for screenshots: build, act, fast-forward, then paint ----
function runDemo(name) {
  if (name === 'bridge') {
    loadMissionScene('bridge');
    // An under-truss: the deck is on top and the structure hangs below it, so
    // the cart can drive across without the truss blocking its body.
    world.makeTrussBridge(460, 820, GROUND_Y, { panels: 6, depth: 46, deckTop: true });
    const cart = world.entities.find((e) => e.kind === 'vehicle');
    if (cart) { cart.autoDrive = true; cart.driveSpeed = 560; }
    // 45 steps: the cart crosses at ~40 and is just past the bridge, won, not
    // yet piled into the far wall.
    for (let i = 0; i < 45; i += 1) stepOnce();
  } else if (name === 'collapse') {
    loadMissionScene('tower');
    // A flat-ish shot: -0.3 rad drives the heavy ball straight into the
    // pyramid's middle, where it smashes the crates apart. Steeper lobs sail
    // over the top and graze it; flatter ones fall short of the base.
    aimAngle = -0.3;
    fire();
    for (let i = 0; i < 108; i += 1) stepOnce();
  } else if (name === 'vehicle') {
    loadMissionScene('vehicle');
    // 50 steps: the car is mid-flight over the pit, just after launching off
    // the ramp, not yet piled into the far wall.
    for (let i = 0; i < 50; i += 1) stepOnce();
  } else if (name === 'target') {
    loadMissionScene('target');
    aimAngle = -0.67;
    fire();
    for (let i = 0; i < 40; i += 1) stepOnce();
  } else {
    loadMissionScene('sandbox');
    for (let i = 0; i < 60; i += 1) stepOnce();
  }
  updateStats();
}

// ---- wire the chrome ----
buildToolbar();
input.setTool('beam');
document.getElementById('playBtn').addEventListener('click', onTogglePlay);
document.getElementById('clearBtn').addEventListener('click', onClear);
document.getElementById('soundBtn').addEventListener('click', (event) => {
  audio.setEnabled(!audio.enabled);
  event.currentTarget.textContent = audio.enabled ? '🔊 Sound on' : '🔇 Sound off';
});
document.getElementById('gravity').addEventListener('input', (event) => {
  const v = Number(event.target.value);
  world.engine.setGravity(3000 * v);
  document.getElementById('gravityVal').textContent = `${v.toFixed(1)}×`;
});
document.getElementById('wind').addEventListener('input', (event) => {
  const v = Number(event.target.value);
  world.engine.setWind(v * 260);
  document.getElementById('windVal').textContent = v > 0 ? `→ ${v.toFixed(1)}` : v < 0 ? `← ${Math.abs(v).toFixed(1)}` : '0';
});
for (const b of modeButtons) {
  b.addEventListener('click', () => {
    const mode = b.dataset.mode;
    if (mode === 'sandbox' || mode === 'vehicle') loadMissionScene(mode);
    else {
      const m = MISSIONS.find((x) => x.id === mode);
      if (m) loadMissionScene(m.scene);
    }
  });
}

// ---- start ----
if (demo) {
  runDemo(demo);
} else if (sceneParam) {
  loadMissionScene(sceneParam);
} else {
  loadMissionScene('sandbox');
}
setStatus('Drag with the Beam tool to build. Everything you build can break.');
requestAnimationFrame(frame);

window.__game = { world, mission: () => mission, state: () => missionState, view, stepOnce, loadMissionScene };
window.__ready = true;
