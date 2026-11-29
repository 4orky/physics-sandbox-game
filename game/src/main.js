// Scrapyard Tumble — boot and the one loop.
//
// ?seed=N fixes the random stream. ?shot=motion|collapse|toolbar|result
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and marks data-shot-ready on the document for a screenshot. Otherwise the game
// runs: title, play, paused and win screens, fixed 1/60 s steps, and the
// toolbar tools from input.js.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import {
  ACTION_CLEAR,
  ACTION_CONFIRM,
  ACTION_GRAVITY,
  ACTION_LEVEL,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_QUAKE,
  ACTION_RESET,
  ACTION_WRECK,
  TOOL_BALL,
  TOOL_BEAM,
  TOOL_CRATE,
  TOOL_ERASER,
  TOOL_PIN,
  TOOL_ROPE,
  TOOL_WHEEL,
  TOOLS,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const TOOLBAR_WIDTH = 96;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.best = readBest();
  const renderState = world.stateForRender(scene.tool ?? 'beam', scene.mouse ?? { x: 640, y: 300 }, scene.drag ?? null);
  renderState.screen = scene.screen;
  // Paint twice, synchronously: headless browsers may never fire a second
  // requestAnimationFrame, so the ready flag must not depend on the loop.
  // The flag lives on the document, not on window: this browser setup runs
  // page scripts and automation evaluates in separate realms, so a window
  // property set by the game is invisible to the screenshot driver, while
  // a DOM attribute reads back fine.
  renderer.draw(renderState);
  renderer.draw(renderState);
  document.documentElement.setAttribute('data-shot-ready', 'true');
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  world.best = best;
  world.reset(0);
  let accumulator = 0;
  let last = performance.now();
  let drag = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(world.parts.levelId);
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.parts.level.name}.`);
  }

  function finishWin() {
    screen = SCREEN_WIN;
    if (world.score > best) {
      best = world.score;
      world.best = best;
      saveBest(best);
    }
    announce(`You win! Score ${world.score}. Best ${best}.`);
  }

  function applyBuildAction(start) {
    const { physics, parts } = world;
    const tool = start.tool;
    const mx = input.mouse.x;
    const my = input.mouse.y;
    if (tool === TOOL_BEAM || tool === TOOL_ROPE) {
      const a = physics.nearestParticle(start.x, start.y, 26);
      const b = physics.nearestParticle(mx, my, 26);
      const ax = a ? a.x : start.x;
      const ay = a ? a.y : start.y;
      const bx = b ? b.x : mx;
      const by = b ? b.y : my;
      if (Math.hypot(bx - ax, by - ay) < 18) return;
      if (tool === TOOL_BEAM) {
        const part = parts.addBeam(ax, ay, bx, by);
        // Snap onto the joint particle itself, not a copy beside it: a
        // shared particle is a real joint, two coincident ones are not.
        if (a) physics.weldParticles(a, part.particles[0]);
        if (b) physics.weldParticles(b, part.particles[1]);
      } else {
        const part = parts.addRope(ax, ay, bx, by);
        if (a) physics.weldParticles(a, part.particles[0]);
        if (b) physics.weldParticles(b, part.particles[1]);
      }
      world.audio.clink();
      return;
    }
    if (tool === TOOL_BALL) parts.addBall(mx, my);
    else if (tool === TOOL_WHEEL) parts.addWheel(mx, my);
    else if (tool === TOOL_CRATE) parts.addCrate(mx, my);
    else if (tool === TOOL_PIN) {
      const p = physics.nearestParticle(mx, my, 30);
      if (p) {
        p.pinned = !p.pinned;
        world.audio.clink();
      }
    } else if (tool === TOOL_ERASER) {
      const p = physics.nearestParticle(mx, my, 34);
      if (p) {
        const part = parts.parts.find((candidate) => candidate.id === p.partId);
        if (part) parts.dropPart(part);
        world.audio.click();
      } else {
        const link = physics.nearestLink(mx, my, 20);
        if (link) physics.removeLink(link);
      }
    }
  }

  function handleToolbarClick(x, y) {
    if (x > TOOLBAR_WIDTH) return false;
    const index = Math.floor((y - 44) / 74);
    if (index >= 0 && index < TOOLS.length) {
      input.setTool(TOOLS[index].id);
      world.audio.click();
      return true;
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const on = world.audio.toggle();
      announce(on ? 'Sound on.' : 'Sound off.');
    }
    // The title screen says "Press Space or click to play": Space and
    // Enter and a click must all start the game. Space alone is only a
    // pause action, and a click is a build drag — neither reached startGame
    // before, so the title screen was a dead end for mouse and Space.
    if (screen === SCREEN_TITLE || screen === SCREEN_WIN) {
      if (actions & (ACTION_CONFIRM | ACTION_PAUSE)) startGame();
      else if (input.takeDragStart()) startGame();
      else if (screen === SCREEN_WIN && actions & ACTION_LEVEL) {
        // The win banner promises "L for the next level": honour it here,
        // or the key the banner names does nothing on this screen.
        world.reset((world.parts.levelId + 1) % 3);
        screen = SCREEN_PLAY;
        announce(`Playing. ${world.parts.level.name}.`);
      }
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_WRECK) {
      world.parts.swingBall(1);
      announce('Wrecking ball!');
    }
    if (actions & ACTION_QUAKE) {
      renderer.addShake(world.quake());
      announce('Quake!');
    }
    if (actions & ACTION_GRAVITY) {
      const flipped = world.flipGravity();
      announce(flipped ? 'Gravity flipped!' : 'Gravity normal.');
    }
    if (actions & ACTION_CLEAR) {
      world.reset(world.parts.levelId);
      announce('Yard cleared.');
    }
    if (actions & ACTION_RESET) {
      world.reset(world.parts.levelId);
      announce('Level reset.');
    }
    if (actions & ACTION_LEVEL) {
      const next = (world.parts.levelId + 1) % 3;
      world.reset(next);
      announce(`Level ${next + 1}: ${world.parts.level.name}.`);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step();
      return;
    }
    // Grab: pull the grabbed joint toward the mouse, hard.
    const grabbed = input.grabbed;
    if (grabbed) {
      const p = world.physics.nearestParticle(grabbed.x, grabbed.y, 40);
      if (p && !p.pinned) {
        p.x += (grabbed.x - p.x) * 0.35;
        p.y += (grabbed.y - p.y) * 0.35;
      }
    }
    const direction = input.driveDirection();
    if (direction !== 0) world.parts.drive(direction);
    const dragStart = input.takeDragStart();
    if (dragStart) {
      if (!handleToolbarClick(dragStart.x, dragStart.y)) {
        world.audio.unlock();
        if (dragStart.tool === TOOL_BEAM || dragStart.tool === TOOL_ROPE) {
          // Beams and ropes are drawn by dragging; apply on release.
          drag = dragStart;
        } else {
          // Click tools apply at once, where the mouse is now.
          applyBuildAction({ ...dragStart, tool: input.tool });
        }
      }
    }
    if (drag && !input.mouseDown) {
      applyBuildAction({ ...drag, tool: input.tool });
      drag = null;
    }
    const events = world.step();
    for (const event of events) {
      if (event.type === 'shake' || event.type === 'break') renderer.addShake(event.shake ?? event.amount ?? 2);
      if (event.type === 'win') finishWin();
    }
    if (screen === SCREEN_PLAY && world.screen === 'win') finishWin();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const renderState = world.stateForRender(input.tool, input.mouse, drag);
    renderState.screen = screen;
    renderer.draw(renderState);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Scrapyard Tumble. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
