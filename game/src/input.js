// Scrapyard Tumble — mouse and keyboard.
//
// Tools live on the left toolbar (keys 1–7, or click the button). Left-drag
// draws a beam or a rope between two points; a click drops a ball, wheel or
// crate. Right-drag (or Shift-drag) grabs a joint and pulls it around while
// the world runs. W swings the wrecking ball, Q quakes the yard, G flips
// gravity, A / D drive the cart, Space pauses, C clears, R resets, L changes
// level, M mutes.
export const TOOL_BEAM = 'beam';
export const TOOL_BALL = 'ball';
export const TOOL_WHEEL = 'wheel';
export const TOOL_CRATE = 'crate';
export const TOOL_ROPE = 'rope';
export const TOOL_PIN = 'pin';
export const TOOL_ERASER = 'eraser';

export const TOOLS = [
  { id: TOOL_BEAM, key: '1', label: 'Beam', hint: 'Drag between two points' },
  { id: TOOL_BALL, key: '2', label: 'Ball', hint: 'Click to drop' },
  { id: TOOL_WHEEL, key: '3', label: 'Wheel', hint: 'Click to drop' },
  { id: TOOL_CRATE, key: '4', label: 'Crate', hint: 'Click to drop' },
  { id: TOOL_ROPE, key: '5', label: 'Rope', hint: 'Drag between two points' },
  { id: TOOL_PIN, key: '6', label: 'Pin', hint: 'Click a joint to pin it' },
  { id: TOOL_ERASER, key: '7', label: 'Eraser', hint: 'Click a part to remove' },
];

export const ACTION_PAUSE = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_WRECK = 4;
export const ACTION_QUAKE = 8;
export const ACTION_GRAVITY = 16;
export const ACTION_CLEAR = 32;
export const ACTION_RESET = 64;
export const ACTION_LEVEL = 128;
export const ACTION_MUTE = 256;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let tool = TOOL_BEAM;
  const mouse = { x: 0, y: 0, down: false, rightDown: false, startX: 0, startY: 0 };
  let grabbed = null;
  let dragStart = null;

  function toLocal(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('mousedown', (event) => {
    const pos = toLocal(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
    if (event.button === 2 || event.shiftKey) {
      mouse.rightDown = true;
      grabbed = { x: pos.x, y: pos.y };
    } else {
      mouse.down = true;
      mouse.startX = pos.x;
      mouse.startY = pos.y;
      dragStart = { x: pos.x, y: pos.y, tool };
    }
  });

  canvas.addEventListener('mousemove', (event) => {
    const pos = toLocal(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
    if (grabbed) {
      grabbed.x = pos.x;
      grabbed.y = pos.y;
    }
  });

  canvas.addEventListener('mouseup', (event) => {
    if (event.button === 2) {
      mouse.rightDown = false;
      grabbed = null;
    } else {
      mouse.down = false;
    }
  });

  canvas.addEventListener('mouseleave', () => {
    mouse.down = false;
    mouse.rightDown = false;
    grabbed = null;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    const toolMatch = TOOLS.find((t) => event.key === t.key);
    if (toolMatch) tool = toolMatch.id;
    if (event.code === 'Space') { actions |= ACTION_PAUSE; event.preventDefault(); }
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyW') actions |= ACTION_WRECK;
    if (event.code === 'KeyQ') actions |= ACTION_QUAKE;
    if (event.code === 'KeyG') actions |= ACTION_GRAVITY;
    if (event.code === 'KeyC') actions |= ACTION_CLEAR;
    if (event.code === 'KeyR') actions |= ACTION_RESET;
    if (event.code === 'KeyL') actions |= ACTION_LEVEL;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });

  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  return {
    get tool() { return tool; },
    setTool(next) { tool = next; },
    get mouse() { return mouse; },
    get grabbed() { return grabbed; },
    takeDragStart() {
      const start = dragStart;
      dragStart = null;
      return start;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    driveDirection() {
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    get mouseDown() { return mouse.down; },
  };
}
