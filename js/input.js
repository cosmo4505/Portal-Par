// Turns mouse and touch into one drag. It knows nothing about golf: the game
// reads `drag` each frame and is told when the drag is released or cancelled.
export function createInput(canvas, { onPress, onRelease, onCancel }) {
  const input = { drag: null };
  let pointer = null;

  const end = (callback) => {
    const { drag } = input;
    input.drag = null;
    if (drag) callback?.(drag);
  };
  input.cancel = () => end(onCancel);

  canvas.addEventListener('pointerdown', (e) => {
    onPress?.();
    if (input.drag) { input.cancel(); return; } // a second finger cancels
    if (e.button !== 0) return;
    pointer = e.pointerId;
    try { canvas.setPointerCapture(pointer); } catch { /* pointer already gone */ }
    input.drag = { startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!input.drag || e.pointerId !== pointer) return;
    if (e.buttons & 2) { input.cancel(); return; }
    input.drag.x = e.clientX;
    input.drag.y = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!input.drag || e.pointerId !== pointer) return;
    input.drag.x = e.clientX;
    input.drag.y = e.clientY;
    end(onRelease);
  });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === pointer) input.cancel(); });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 2) input.cancel(); });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  // Portals show the game inside a longer page. Only our own scrolling lists may scroll.
  window.addEventListener('wheel', (e) => { if (!e.target.closest?.('#looks, .panel')) e.preventDefault(); }, { passive: false });
  window.addEventListener('blur', input.cancel);
  return input;
}
