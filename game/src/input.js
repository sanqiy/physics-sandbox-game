// Mouse, touch and keyboard: turns pointer events into world coordinates, hands
// them to the active tool, and tells the UI what changed. Nothing here knows what
// a tool does — tools.js owns that.
import { TOOLS, toolById, toolByKey } from './tools.js';

export function createInput(canvas, world, ui) {
  let activeTool = TOOLS[0];
  let dragging = false;
  let lastPointer = { x: 0, y: 0 };

  // Shared per-drag state, handed to the tool: its scratch space, the view the
  // renderer reads (ghost beam, aim line), and the sound/particle helpers.
  const toolState = {
    start: null,
    snapA: null,
    grabbed: null,
    grabOffset: null,
    erasing: false,
    view: ui.view,
    audio: ui.audio,
    particles: ui.particles,
  };

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 800,
    };
  }

  function setTool(id) {
    const tool = toolById(id);
    if (tool === activeTool) return;
    activeTool = tool;
    toolState.start = null;
    toolState.grabbed = null;
    toolState.view.ghost = null;
    toolState.view.aim = null;
    canvas.style.cursor = tool.id === 'grab' ? 'grab' : 'crosshair';
    ui.onToolChange(tool);
  }

  function pointerDown(event) {
    ui.audio.unlock();
    const p = toWorld(event.clientX, event.clientY);
    lastPointer = p;
    dragging = true;
    canvas.setPointerCapture?.(event.pointerId);
    const handled = activeTool.down(world, p.x, p.y, toolState);
    if (handled === false) dragging = false;
  }

  function pointerMove(event) {
    const p = toWorld(event.clientX, event.clientY);
    lastPointer = p;
    if (!dragging) return;
    activeTool.move(world, p.x, p.y, toolState);
  }

  function pointerUp(event) {
    if (!dragging) return;
    dragging = false;
    const p = toWorld(event.clientX, event.clientY);
    activeTool.up(world, p.x, p.y, toolState);
  }

  function onKey(event) {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    const tool = toolByKey(event.key);
    if (tool) {
      setTool(tool.id);
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      ui.onTogglePlay();
    } else if (event.key === 'f' || event.key === 'F') {
      ui.onFire();
    } else if (event.key === 'c' || event.key === 'C') {
      ui.onClear();
    } else if (event.key === 'Escape') {
      toolState.view.ghost = null;
      toolState.view.aim = null;
    }
  }

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('keydown', onKey);

  return {
    get tool() { return activeTool; },
    setTool,
    get lastPointer() { return lastPointer; },
  };
}
