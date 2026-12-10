// Multiple fingers may hold the same action; releasing one must not release
// another or a keyboard key. Pointer cancellation and focus loss are explicit.
export function createTouchInput() {
  const pointers = new Map();
  return {
    press(id, action) { pointers.set(id, action); },
    release(id) { pointers.delete(id); },
    has(action) { for (const value of pointers.values()) if (value === action) return true; return false; },
    clearAction(action) { for (const [id,value] of pointers) if (value === action) pointers.delete(id); },
    clear() { pointers.clear(); },
  };
}
export function bindHold(button, action, state) {
  button.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Suppress mobile long-press text selection while preserving pointer capture.
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    state.press(event.pointerId, action);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    button.addEventListener(type, event => state.release(event.pointerId));
}
