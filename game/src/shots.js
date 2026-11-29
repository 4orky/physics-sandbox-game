// Scrapyard Tumble — the screenshot scenes behind ?shot=.
//
// Each scene plays the real rules forward from a fresh level for a fixed
// number of steps, steered by a tiny scripted pilot (swing the ball, drive
// the cart, drop a beam), so the frame is what a short game really looks
// like and the same seed always gives the same frame. No scene is faked:
// every pixel comes from the physics engine.
import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** Drop a wrecking-ball swing, then let the tower fall for a while. */
function runCollapse(world, seconds) {
  // One full pump per pendulum period (~3.7 s for the long rope): kick at
  // the bottom of the swing so each pass hits at full amplitude.
  const periodSteps = Math.floor(3.68 / STEP);
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (i % periodSteps === 0) world.parts.swingBall(1);
    world.step();
  }
}

/** Drive the cart forward while the ball swings overhead. */
function runMotion(world, seconds) {
  world.parts.swingBall(-1);
  for (let i = 0; i < seconds / STEP; i += 1) {
    world.parts.drive(1);
    world.step();
  }
}

/**
 * Stage the named scene on `world` and return the screen to draw over it.
 * Names: motion (parts in motion), collapse (tower mid-fall), toolbar (a
 * half-built bridge, level 2), result (the tower down, win banner up).
 */
export function stageShot(name, world) {
  if (name === 'toolbar') {
    world.reset(1);
    // A half-built bridge: three beams spanning the gap, snapped onto shared
    // joints (separate addBeam calls make separate sticks, so the coincident
    // endpoints are welded into single particles, as the game's snap does),
    // plus a rope hung from a sky pin and a crate waiting on the deck.
    const beamA = world.parts.addBeam(540, 556, 640, 556);
    const beamB = world.parts.addBeam(640, 556, 740, 556);
    const beamC = world.parts.addBeam(740, 556, 820, 556);
    world.physics.weldParticles(beamB.particles[0], beamA.particles[1]);
    world.physics.weldParticles(beamB.particles[1], beamC.particles[0]);
    // A 280 px chain of beams with only end support sags, slides its ends
    // off the cliff edges and drops the bridge — and the cart bulldozes
    // anything in its path. Pin every joint of the staged bridge to the
    // cliffs and sky (gold pins), so it holds as a half-built bridge, and
    // leave the cart parked on the near cliff for this scene.
    beamA.particles[0].pinned = true;
    beamB.particles[0].pinned = true;
    beamB.particles[1].pinned = true;
    beamC.particles[1].pinned = true;
    const rope = world.parts.addRope(640, 556, 640, 430);
    rope.particles[1].pinned = true;
    world.physics.weldParticles(beamB.particles[0], rope.particles[0]);
    world.parts.addCrate(600, 520, 40, false);
    for (let i = 0; i < 1.0 / STEP; i += 1) world.step();
    return { screen: SCREEN_PLAY, drag: { x: 740, y: 556 }, tool: 'beam', mouse: { x: 700, y: 480 } };
  }
  if (name === 'collapse') {
    world.reset(0);
    runCollapse(world, 1.6);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'result') {
    world.reset(0);
    runCollapse(world, 7.5);
    // Make sure the win banner is up even if one crate is stubborn: the
    // pilot's job is a real collapse, and the banner only shows on a real win.
    if (!world.won) {
      const periodSteps = Math.floor(3.68 / STEP);
      for (let i = 0; i < 6 / STEP; i += 1) {
        if (i % periodSteps === 0) world.parts.swingBall(1);
        world.step();
        if (world.won) break;
      }
    }
    return { screen: world.won ? SCREEN_WIN : SCREEN_PLAY };
  }
  // Default: motion. A short run: the ball is mid-swing, the cart is
  // mid-floor, and the tower is still standing — the game in action, not won.
  world.reset(0);
  runMotion(world, 1.4);
  return { screen: SCREEN_PLAY };
}

export { SCREEN_TITLE };
