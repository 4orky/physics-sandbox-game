// Scrapyard Tumble — parts, levels and scoring.
//
// A "part" is a small assembly of particles and links with a kind and a
// place in the world: beams, balls, wheels, crates (some starred), ropes,
// the driveable cart and the wrecking ball. Levels are built from parts on
// top of static platforms. Scoring watches starred crates: a star crate
// counts as toppled the moment it leaves the platform it started on.
import {
  CRATE_BREAK_STRAIN,
  CRATE_TOPPLE_POINTS,
  GROUND_Y,
  LEVELS,
  MAX_PARTS,
  ROPE_BREAK_STRAIN,
  STAR_CRATE_POINTS,
  WIN_BONUS,
  WRECKING_BALL_MASS,
  WRECKING_BALL_RADIUS,
} from './config.js';
import { makeLink, makeParticle, makeSegment } from './physics.js';

let nextPartId = 1;

export function createParts(physics) {
  const parts = [];
  let score = 0;
  let starsLeft = 0;
  let starsTotal = 0;
  let levelId = 0;
  let won = false;
  let cart = null;
  let wreckingBall = null;
  let flagX = 0;
  let flagReached = false;

  function registerPart(kind, particles, links, extra = {}) {
    const part = {
      id: nextPartId++,
      kind,
      particles,
      links,
      star: extra.star ?? false,
      scored: false,
      homeY: extra.homeY ?? null,
      homeX: extra.homeX ?? null,
      label: extra.label ?? kind,
      color: extra.color ?? '#c98f4e',
      ...extra,
    };
    for (const p of particles) p.partId = part.id;
    for (const l of links) l.partId = part.id;
    parts.push(part);
    return part;
  }

  function dropPart(part) {
    for (const p of part.particles) physics.removeParticle(p);
    const index = parts.indexOf(part);
    if (index >= 0) parts.splice(index, 1);
    return part;
  }

  // ---- part factories -------------------------------------------------

  function addBeam(x1, y1, x2, y2) {
    const a = makeParticle(x1, y1, 1, 5);
    const b = makeParticle(x2, y2, 1, 5);
    physics.addParticle(a);
    physics.addParticle(b);
    const link = makeLink(a, b, 'beam');
    physics.addLink(link);
    return registerPart('beam', [a, b], [link], { color: '#d9a45b' });
  }

  function addBall(x, y, radius = 16) {
    const p = makeParticle(x, y, radius / 8, radius);
    physics.addParticle(p);
    return registerPart('ball', [p], [], { color: '#e05252' });
  }

  function addWheel(x, y, radius = 22) {
    const p = makeParticle(x, y, radius / 7, radius);
    physics.addParticle(p);
    return registerPart('wheel', [p], [], { color: '#3d3d3d' });
  }

  function addCrate(x, y, size = 44, star = false, homeY = null) {
    const half = size / 2;
    const mass = 1.6;
    // The corners are only anchor points for the crate's shape: they carry
    // almost no collision radius, or two stacked crates' corner points
    // interpenetrate and the pile explodes on the first step. The fat centre
    // particle is the crate's real collision body.
    const corners = [
      makeParticle(x - half, y - half, mass, 1),
      makeParticle(x + half, y - half, mass, 1),
      makeParticle(x + half, y + half, mass, 1),
      makeParticle(x - half, y + half, mass, 1),
    ];
    for (const p of corners) physics.addParticle(p);
    // A fat centre particle is what makes crates stack: corner points alone
    // slip past each other and the pile collapses into itself, but two
    // centre circles rest stably 40 px apart — about one crate's height.
    const centreParticle = makeParticle(x, y, 1.0, 20);
    physics.addParticle(centreParticle);
    const links = [];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    for (const [i, j] of edges) {
      const link = makeLink(corners[i], corners[j], 'rigid', CRATE_BREAK_STRAIN);
      physics.addLink(link);
      links.push(link);
    }
    for (const corner of corners) {
      const link = makeLink(centreParticle, corner, 'rigid', CRATE_BREAK_STRAIN);
      physics.addLink(link);
      links.push(link);
    }
    return registerPart('crate', [...corners, centreParticle], links, {
      star,
      size,
      homeX: x,
      // Rows are built 56 px apart so they never interpenetrate, but settle
      // 40 px apart; home is the settled height, so settling never scores.
      homeY: homeY ?? y,
      color: star ? '#f2b705' : '#8a6b46',
    });
  }

  function addRope(x1, y1, x2, y2) {
    const a = makeParticle(x1, y1, 0.6, 4);
    const b = makeParticle(x2, y2, 0.6, 4);
    physics.addParticle(a);
    physics.addParticle(b);
    const link = makeLink(a, b, 'rope', ROPE_BREAK_STRAIN);
    physics.addLink(link);
    return registerPart('rope', [a, b], [link], { color: '#d8cfc0' });
  }

  /** The driveable cart: a plank body on two wheels, steered with A / D. */
  function addCart(x, y) {
    const bodyA = makeParticle(x - 34, y - 14, 1.2, 5);
    const bodyB = makeParticle(x + 34, y - 14, 1.2, 5);
    const wheelL = makeParticle(x - 24, y + 10, 3, 20);
    const wheelR = makeParticle(x + 24, y + 10, 3, 20);
    for (const p of [bodyA, bodyB, wheelL, wheelR]) physics.addParticle(p);
    const links = [];
    for (const [a, b] of [[bodyA, bodyB], [bodyA, wheelL], [bodyB, wheelR], [bodyA, wheelR], [bodyB, wheelL]]) {
      const link = makeLink(a, b, 'rigid', 0.5);
      physics.addLink(link);
      links.push(link);
    }
    const part = registerPart('cart', [bodyA, bodyB, wheelL, wheelR], links, { color: '#4e9a51' });
    cart = { part, wheelL, wheelR, bodyA, bodyB };
    return part;
  }

  /** The wrecking ball: a heavy ball on a rope from a ceiling crane mount. */
  function addWreckingBall(anchorX, anchorY, ballX, ballY) {
    const anchor = makeParticle(anchorX, anchorY, 0, 4);
    anchor.pinned = true;
    const ball = makeParticle(ballX, ballY, WRECKING_BALL_MASS, WRECKING_BALL_RADIUS);
    physics.addParticle(anchor);
    physics.addParticle(ball);
    const link = makeLink(anchor, ball, 'rope', 1);
    physics.addLink(link);
    const part = registerPart('wrecking', [anchor, ball], [link], { color: '#2b2b2b' });
    wreckingBall = { part, anchor, ball, link };
    return part;
  }

  // ---- levels ----------------------------------------------------------

  function buildLevel(id) {
    physics.clear();
    parts.length = 0;
    score = 0;
    starsLeft = 0;
    starsTotal = 0;
    won = false;
    cart = null;
    wreckingBall = null;
    flagReached = false;
    levelId = id;
    if (id === 0) buildStarTower();
    else if (id === 1) buildGapCrossing();
    else buildPyramid();
    return LEVELS[id];
  }

  function platform(x1, y, x2) {
    physics.addSegment(makeSegment(x1, y, x2, y, 12));
  }

  function buildStarTower() {
    // The yard: a ramp on the left (with a support post), the star platform
    // on the right. The cart rolls down the ramp and rams the platform leg.
    physics.addSegment(makeSegment(120, 540, 430, 648, 14));
    physics.addSegment(makeSegment(120, 540, 120, 648, 12));
    platform(880, 560, 1240);
    physics.addSegment(makeSegment(880, 560, 880, GROUND_Y, 12));
    // Six starred crates as a 3-wide, 2-tall block on the platform. The
    // columns are straight, never straddled: a crate resting on two crates
    // below wedges them apart in this engine (its bottom corners press the
    // two centre discs below at an angle), so a pyramid stack explodes on
    // the first step. Rows sit 56 px apart at build and settle 40 px apart.
    const baseY = 560 - 22;
    for (const x of [940, 1010, 1080]) addCrate(x, baseY, 44, true);
    for (const x of [940, 1010, 1080]) addCrate(x, baseY - 56, 44, true, baseY - 40);
    starsTotal = 6;
    starsLeft = 6;
    // A cart at the top of the ramp, ready to roll down and help.
    addCart(210, 470);
    // The wrecking ball hangs low from the crane rail, so its swing sweeps
    // right through the crate tower instead of over it.
    addWreckingBall(760, 60, 760, 540);
  }

  function buildGapCrossing() {
    // Two cliffs with a gap between them; the flag waits on the far side.
    physics.addSegment(makeSegment(120, 560, 560, 560, 14));
    physics.addSegment(makeSegment(820, 560, 1240, 560, 14));
    physics.addSegment(makeSegment(120, 560, 120, GROUND_Y, 12));
    physics.addSegment(makeSegment(1240, 560, 1240, GROUND_Y, 12));
    flagX = 1150;
    addCart(220, 500);
    // A starter stack of beams and crates so the player is never stuck: the
    // crate waits on the far cliff, out of the cart's path along the near
    // cliff (a crate left there gets bulldozed into the gap).
    addCrate(1150, 530, 40, false);
    addBeam(340, 540, 420, 540);
    addWreckingBall(700, 80, 700, 500);
  }

  function buildPyramid() {
    platform(360, 560, 1040);
    physics.addSegment(makeSegment(360, 560, 360, GROUND_Y, 12));
    physics.addSegment(makeSegment(1040, 560, 1040, GROUND_Y, 12));
    // A stepped pyramid of crates, starred ones crowning the top. Each row
    // is left-aligned under the one below, so every crate sits squarely on
    // the crate beneath it — straight columns, never straddled (see the
    // tower above for why straddles explode in this engine).
    const size = 44;
    const baseY = 560 - size / 2;
    const rows = [5, 4, 3, 2, 1];
    rows.forEach((count, row) => {
      const y = baseY - row * 56;
      for (let i = 0; i < count; i += 1) {
        const star = row === 4 || (row === 3 && i === 0);
        addCrate(560 + i * 70, y, size, star, baseY - row * 40);
      }
    });
    starsTotal = 2;
    starsLeft = 2;
    addCart(220, 560);
    addWreckingBall(700, 60, 700, 500);
  }

  // ---- scoring ---------------------------------------------------------

  function centre(part) {
    const xs = part.particles.map((p) => p.x);
    const ys = part.particles.map((p) => p.y);
    return {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
  }

  /** Called every step: award points for crates leaving their perch. */
  function updateScoring(events) {
    for (const part of parts) {
      if (part.kind !== 'crate' || part.scored) continue;
      const c = centre(part);
      // A crate has left its perch when it has slid well sideways or dropped
      // well below where it started — no matter which side it fell off.
      const movedSideways = Math.abs(c.x - part.homeX) > 45;
      const dropped = c.y > part.homeY + 30;
      if (movedSideways || dropped) {
        part.scored = true;
        const points = part.star ? STAR_CRATE_POINTS : CRATE_TOPPLE_POINTS;
        score += points;
        if (part.star) starsLeft = Math.max(0, starsLeft - 1);
        events.push({ type: 'score', points, x: c.x, y: c.y, star: part.star });
      }
    }
    if (levelId === 1 && cart && !flagReached) {
      const c = centre(cart.part);
      if (c.x > flagX - 20) {
        flagReached = true;
        won = true;
        score += WIN_BONUS;
        events.push({ type: 'win', points: WIN_BONUS, x: c.x, y: c.y });
      }
    }
    if ((levelId === 0 || levelId === 2) && starsTotal > 0 && starsLeft === 0 && !won) {
      won = true;
      score += WIN_BONUS;
      events.push({ type: 'win', points: WIN_BONUS, x: 640, y: 300 });
    }
  }

  function drive(direction) {
    if (!cart) return;
    // Push the wheels sideways, capped at a brisk driving speed: without
    // the cap, holding the key adds velocity every step and the cart
    // becomes a rocket instead of a vehicle.
    for (const wheel of [cart.wheelL, cart.wheelR]) {
      wheel.px -= direction * 0.35;
      const vx = wheel.x - wheel.px;
      const maxV = 7;
      if (Math.abs(vx) > maxV) wheel.px = wheel.x - Math.sign(vx) * maxV;
    }
  }

  function swingBall(direction) {
    if (!wreckingBall) return;
    // Pump the swing to full amplitude in the pressed direction: set the
    // ball's sideways velocity outright, so one press always re-energises it.
    const ball = wreckingBall.ball;
    ball.px = ball.x - direction * 8.5;
  }

  return {
    parts,
    buildLevel,
    addBeam,
    addBall,
    addWheel,
    addCrate,
    addRope,
    addCart,
    addWreckingBall,
    dropPart,
    updateScoring,
    drive,
    swingBall,
    centre,
    get score() { return score; },
    get starsLeft() { return starsLeft; },
    get starsTotal() { return starsTotal; },
    get levelId() { return levelId; },
    get level() { return LEVELS[levelId]; },
    get won() { return won; },
    get cart() { return cart; },
    get wreckingBall() { return wreckingBall; },
    get flagX() { return flagX; },
    get flagReached() { return flagReached; },
    get partCount() { return parts.length; },
  };
}
