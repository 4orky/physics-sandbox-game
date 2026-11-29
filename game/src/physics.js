// Scrapyard Tumble — the Verlet physics engine.
//
// Everything in the world is a particle (a point with a previous position,
// which is how Verlet integration stores velocity) joined by links. A beam is
// two particles and a link; a crate is four particles with edge links and two
// diagonals so it holds its shape; a wheel is one heavy particle with a
// radius. Links carry a strain value each step so the renderer can colour
// them from calm green to about-to-snap red, and they snap past their break
// strain. Static segments (ground, walls, platforms) are capsules that
// particles bounce and slide along.
import {
  AIR_DRAG,
  BEAM_BREAK_STRAIN,
  GRAVITY,
  GROUND_FRICTION,
  GROUND_Y,
  LINK_STIFFNESS,
  ROPE_STIFFNESS,
  SOLVER_ITERATIONS,
  VIEW,
  WALL_BOUNCE,
  WALL_LEFT,
  WALL_RIGHT,
} from './config.js';

let nextParticleId = 1;
let nextLinkId = 1;

/** A point mass. `pinned` particles never move (sky pins, crane mounts). */
export function makeParticle(x, y, mass = 1, radius = 4) {
  return {
    id: nextParticleId++,
    x, y, px: x, py: y,
    mass, invMass: mass > 0 ? 1 / mass : 0,
    radius,
    pinned: false,
    // Scratch values the solver writes each step; the renderer reads strain.
    strain: 0,
    // Which part this particle belongs to, for scoring and rendering.
    partId: 0,
    // Last impact speed, for thud sounds and dust.
    impact: 0,
  };
}

/**
 * A link between two particles. `kind` is 'beam' (pushes and pulls, can snap),
 * 'rope' (pulls only, can snap) or 'rigid' (crate edges and diagonals, snap
 * only under extreme strain). `breakStrain` is the stretch fraction that
 * snaps it; Infinity means unbreakable.
 */
export function makeLink(a, b, kind = 'beam', breakStrain = BEAM_BREAK_STRAIN) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    id: nextLinkId++,
    a, b, kind,
    rest: Math.hypot(dx, dy),
    stiffness: kind === 'rope' ? ROPE_STIFFNESS : LINK_STIFFNESS,
    breakStrain,
    strain: 0,
    broken: false,
    partId: 0,
  };
}

/** A static capsule segment: ground, walls, platforms and ramps. */
export function makeSegment(x1, y1, x2, y2, thickness = 10) {
  return { x1, y1, x2, y2, thickness };
}

export function createPhysics() {
  const particles = [];
  const links = [];
  const segments = [];
  let gravityScale = 1;

  function addParticle(particle) {
    particles.push(particle);
    return particle;
  }

  function addLink(link) {
    links.push(link);
    return link;
  }

  function addSegment(segment) {
    segments.push(segment);
    return segment;
  }

  function removeParticle(particle) {
    const index = particles.indexOf(particle);
    if (index >= 0) particles.splice(index, 1);
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].a === particle || links[i].b === particle) links.splice(i, 1);
    }
  }

  function removeLink(link) {
    const index = links.indexOf(link);
    if (index >= 0) links.splice(index, 1);
  }

  /** Merge `drop` into `keep`: every link that named `drop` now names `keep`,
   * and `drop` leaves the world. This is how two beams snap onto one joint:
   * a zero-length weld link would read as infinite strain and snap on the
   * first step, but a shared particle is a real joint. Positions must already
   * coincide, so no link's rest length changes. */
  function weldParticles(keep, drop) {
    if (keep === drop) return;
    for (const link of links) {
      if (link.a === drop) link.a = keep;
      if (link.b === drop) link.b = keep;
    }
    removeParticle(drop);
  }

  /** Verlet step: integrate, then relax links, then collide, several times. */
  function step(dt, onBreak) {
    const gravity = GRAVITY * gravityScale * dt * dt;
    for (const p of particles) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * AIR_DRAG;
      const vy = (p.y - p.py) * AIR_DRAG;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + gravity;
    }

    for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration += 1) {
      for (const link of links) {
        if (link.broken) continue;
        const { a, b } = link;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const stretch = (dist - link.rest) / link.rest;
        link.strain = stretch;
        if (stretch > link.breakStrain) {
          link.broken = true;
          if (onBreak) onBreak(link);
          continue;
        }
        // Ropes only pull: slack ropes do nothing.
        if (link.kind === 'rope' && stretch <= 0) continue;
        // A pinned particle is an anchor: it has no inverse mass, so the
        // solver never drags it — pinning only the integration step lets a
        // link pull a "pinned" joint all over the yard.
        const aInv = a.pinned ? 0 : a.invMass;
        const bInv = b.pinned ? 0 : b.invMass;
        const totalInv = aInv + bInv;
        if (totalInv === 0) continue;
        const diff = ((dist - link.rest) / dist) * link.stiffness;
        const aShare = aInv / totalInv;
        const bShare = bInv / totalInv;
        a.x += dx * diff * aShare;
        a.y += dy * diff * aShare;
        b.x -= dx * diff * bShare;
        b.y -= dy * diff * bShare;
      }
      collideParticles();
      // Positional fixes run every iteration; velocity fixes (friction and
      // bounce) run once, on the last iteration, or a resting body loses
      // most of its speed every step and a rolling cart stops dead.
      const settleVelocities = iteration === SOLVER_ITERATIONS - 1;
      collideSegments(settleVelocities);
      collideLinks(settleVelocities);
      collideBounds(settleVelocities);
    }

    // Drop broken links so the world stays small.
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].broken) links.splice(i, 1);
    }
  }

  /** Circle-to-circle push-apart, weighted by inverse mass. */
  function collideParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const minDist = a.radius + b.radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist || distSq === 0) continue;
        const dist = Math.sqrt(distSq);
        const overlap = (minDist - dist) / dist;
        const aInv = a.pinned ? 0 : a.invMass;
        const bInv = b.pinned ? 0 : b.invMass;
        const totalInv = aInv + bInv;
        if (totalInv === 0) continue;
        const aShare = aInv / totalInv;
        const bShare = bInv / totalInv;
        a.x -= dx * overlap * aShare;
        a.y -= dy * overlap * aShare;
        b.x += dx * overlap * bShare;
        b.y += dy * overlap * bShare;
        const impact = Math.abs((a.x - a.px) - (b.x - b.px)) + Math.abs((a.y - a.py) - (b.y - b.py));
        a.impact = Math.max(a.impact, impact);
        b.impact = Math.max(b.impact, impact);
      }
    }
  }

  /** Particles slide and bounce along static segments (platforms, ramps). */
  function collideSegments(settleVelocities) {
    for (const p of particles) {
      if (p.pinned) continue;
      for (const s of segments) {
        const sx = s.x2 - s.x1;
        const sy = s.y2 - s.y1;
        const lenSq = sx * sx + sy * sy || 1;
        let t = ((p.x - s.x1) * sx + (p.y - s.y1) * sy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + sx * t;
        const cy = s.y1 + sy * t;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const minDist = p.radius + s.thickness / 2;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist || distSq === 0) continue;
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        p.x += dx * push;
        p.y += dy * push;
        // Kill the velocity component into the segment: friction, not bounce.
        if (!settleVelocities) continue;
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const nx = dx / dist;
        const ny = dy / dist;
        const into = vx * nx + vy * ny;
        if (into < 0) {
          p.px = p.x - (vx - nx * into * 1.4) * GROUND_FRICTION;
          p.py = p.y - (vy - ny * into * 1.4) * GROUND_FRICTION;
        }
        p.impact = Math.max(p.impact, Math.abs(into));
      }
    }
  }

  /**
   * Particles rest and roll on beam links, so a bridge deck is drivable:
   * without this, a wheel falls through the deck between the beam's joint
   * particles, and a crate placed on a bridge falls straight through it.
   * Only the particle is pushed — the beam is far stiffer than anything
   * resting on it — and a link's own endpoint particles are skipped.
   */
  function collideLinks(settleVelocities) {
    for (const link of links) {
      if (link.broken || link.kind !== 'beam') continue;
      const { a, b } = link;
      const sx = b.x - a.x;
      const sy = b.y - a.y;
      const lenSq = sx * sx + sy * sy || 1;
      for (const p of particles) {
        if (p.pinned || p === a || p === b) continue;
        let t = ((p.x - a.x) * sx + (p.y - a.y) * sy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + sx * t;
        const cy = a.y + sy * t;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const minDist = p.radius + 4;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist || distSq === 0) continue;
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        p.x += dx * push;
        p.y += dy * push;
        if (!settleVelocities) continue;
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const nx = dx / dist;
        const ny = dy / dist;
        const into = vx * nx + vy * ny;
        if (into < 0) {
          p.px = p.x - (vx - nx * into * 1.4) * GROUND_FRICTION;
          p.py = p.y - (vy - ny * into * 1.4) * GROUND_FRICTION;
        }
        p.impact = Math.max(p.impact, Math.abs(into));
      }
    }
  }

  /** Floor, ceiling and side walls. */
  function collideBounds(settleVelocities) {
    for (const p of particles) {
      if (p.pinned) continue;
      if (p.y > GROUND_Y - p.radius) {
        const impact = p.y - p.py;
        p.y = GROUND_Y - p.radius;
        if (settleVelocities) {
          p.py = p.y + impact * WALL_BOUNCE;
          p.px = p.x - (p.x - p.px) * GROUND_FRICTION;
        }
        p.impact = Math.max(p.impact, Math.abs(impact));
      }
      if (p.y < p.radius) {
        p.y = p.radius;
        if (settleVelocities) p.py = p.y - (p.y - p.py) * WALL_BOUNCE;
      }
      if (p.x < WALL_LEFT + p.radius) {
        p.x = WALL_LEFT + p.radius;
        if (settleVelocities) p.px = p.x - (p.x - p.px) * WALL_BOUNCE;
      }
      if (p.x > WALL_RIGHT - p.radius) {
        p.x = WALL_RIGHT - p.radius;
        if (settleVelocities) p.px = p.x - (p.x - p.px) * WALL_BOUNCE;
      }
    }
  }

  /** Shake every free particle sideways; the quake tool. */
  function shake(strength) {
    for (const p of particles) {
      if (p.pinned) continue;
      p.px -= (Math.random() - 0.5) * strength;
      p.py -= Math.random() * strength * 0.4;
    }
  }

  /** Nearest particle within `radius` of a point, for grabbing and erasing. */
  function nearestParticle(x, y, radius) {
    let best = null;
    let bestDist = radius;
    for (const p of particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  /** Nearest link whose midpoint is within `radius` of a point. */
  function nearestLink(x, y, radius) {
    let best = null;
    let bestDist = radius;
    for (const link of links) {
      const mx = (link.a.x + link.b.x) / 2;
      const my = (link.a.y + link.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestDist) {
        bestDist = d;
        best = link;
      }
    }
    return best;
  }

  return {
    particles,
    links,
    segments,
    addParticle,
    addLink,
    addSegment,
    removeParticle,
    removeLink,
    step,
    shake,
    nearestParticle,
    nearestLink,
    weldParticles,
    setGravityScale(value) { gravityScale = value; },
    get gravityScale() { return gravityScale; },
    clear() {
      particles.length = 0;
      links.length = 0;
      segments.length = 0;
    },
  };
}

// Keep the view constants reachable from physics for the parts module.
export const WORLD_WIDTH = VIEW.width;
export const WORLD_HEIGHT = VIEW.height;
