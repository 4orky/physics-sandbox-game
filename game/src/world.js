// Scrapyard Tumble — the world: physics plus parts plus juice.
//
// Owns one level at a time, steps the engine on a fixed clock, turns raw
// physics events (snapped links, hard impacts) into particles, shake, sound
// and floating score text, and answers the questions the renderer and the
// screenshot stager ask: what is on screen, what is the score, did we win.
import { GRAVITY, LEVELS, STEP, WIN_BONUS } from './config.js';
import { createPhysics } from './physics.js';
import { createParts } from './parts.js';
import { createAudio } from './audio.js';

export function createWorld(random) {
  const physics = createPhysics();
  const parts = createParts(physics);
  const audio = createAudio();
  const burstParticles = [];
  const floaters = [];
  let screen = 'title';
  let score = 0;
  let best = 0;
  let gravityFlipped = false;
  let winShownAt = 0;
  let elapsed = 0;

  function reset(levelId = 0) {
    parts.buildLevel(levelId);
    burstParticles.length = 0;
    floaters.length = 0;
    score = 0;
    winShownAt = 0;
    elapsed = 0;
    gravityFlipped = false;
    physics.setGravityScale(1);
    screen = 'title';
  }

  function spawnBurst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.next() * Math.PI * 2;
      const power = speed * (0.4 + random.next() * 0.8);
      burstParticles.push({
        x, y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power - speed * 0.3,
        size: 2 + random.next() * 4,
        color,
        life: 0.6 + random.next() * 0.5,
        maxLife: 1.1,
      });
    }
  }

  function spawnDust(x, y, count) {
    spawnBurst(x, y, '#b8a888', count, 90);
  }

  function addFloater(x, y, text, star) {
    floaters.push({ x, y, text, star, life: 1.4, maxLife: 1.4 });
  }

  function onLinkBreak(link) {
    const mx = (link.a.x + link.b.x) / 2;
    const my = (link.a.y + link.b.y) / 2;
    spawnBurst(mx, my, link.kind === 'rope' ? '#d8cfc0' : '#d9a45b', 10, 160);
    audio.snap();
    return { shake: 3 };
  }

  /** One fixed step. Returns events for the main loop to announce. */
  function step() {
    const events = [];
    elapsed += STEP;
    physics.step(STEP, (link) => {
      const effect = onLinkBreak(link);
      events.push({ type: 'break', shake: effect.shake });
    });
    parts.updateScoring(events);
    for (const event of events) {
      if (event.type === 'score') {
        score = parts.score;
        addFloater(event.x, event.y - 20, `+${event.points}`, event.star);
        spawnBurst(event.x, event.y, event.star ? '#ffd94d' : '#ffffff', event.star ? 22 : 10, 200);
        audio.score();
        events.push({ type: 'shake', amount: event.star ? 6 : 2 });
      } else if (event.type === 'win') {
        score = parts.score;
        winShownAt = elapsed;
        screen = 'win';
        audio.win();
        spawnBurst(640, 300, '#ffd94d', 60, 320);
        events.push({ type: 'shake', amount: 10 });
      }
    }
    // Hard impacts thud and kick up dust. Impact is a per-step displacement
    // in pixels, so a walking-speed bump is ~5 and a hard fall is ~20.
    for (const p of physics.particles) {
      if (p.impact > 7) {
        spawnDust(p.x, p.y + p.radius, 3);
        if (p.impact > 13) audio.thud(p.impact);
        p.impact = 0;
      } else {
        p.impact *= 0.8;
      }
    }
    // Particles and floaters age.
    for (let i = burstParticles.length - 1; i >= 0; i -= 1) {
      const pt = burstParticles[i];
      pt.life -= STEP;
      pt.x += pt.vx * STEP;
      pt.y += pt.vy * STEP;
      pt.vy += GRAVITY * 0.4 * STEP;
      if (pt.life <= 0) burstParticles.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      const f = floaters[i];
      f.life -= STEP;
      f.y -= 34 * STEP;
      if (f.life <= 0) floaters.splice(i, 1);
    }
    return events;
  }

  function quake() {
    physics.shake(26);
    audio.boom();
    spawnDust(640, 640, 40);
    return 12;
  }

  function flipGravity() {
    gravityFlipped = !gravityFlipped;
    physics.setGravityScale(gravityFlipped ? -0.7 : 1);
    audio.clink();
    return gravityFlipped;
  }

  function stateForRender(tool, mouse, drag) {
    return {
      parts: parts.parts,
      segments: physics.segments,
      particles: burstParticles,
      floaters,
      screen,
      score: parts.score,
      best,
      levelId: parts.levelId,
      levelName: parts.level.name,
      hint: parts.level.hint,
      starsLeft: parts.starsLeft,
      starsTotal: parts.starsTotal,
      flagX: parts.levelId === 1 ? parts.flagX : 0,
      tool,
      mouse,
      drag,
    };
  }

  return {
    physics,
    parts,
    audio,
    reset,
    step,
    quake,
    flipGravity,
    stateForRender,
    get screen() { return screen; },
    set screen(next) { screen = next; },
    get score() { return parts.score; },
    get best() { return best; },
    set best(value) { best = value; },
    get won() { return parts.won; },
    get elapsed() { return elapsed; },
    get winShownAt() { return winShownAt; },
    spawnBurst,
    addFloater,
    LEVELS,
    WIN_BONUS,
  };
}
