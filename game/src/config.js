// Scrapyard Tumble — tuning constants. One place for every number the
// physics, the tools and the levels share, so playtesting is tuning here.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const GRAVITY = 1400;
export const TOOLBAR_WIDTH = 96;
export const GROUND_Y = 648;
export const WALL_LEFT = 96;
export const WALL_RIGHT = 1272;

// Verlet solver.
export const SOLVER_ITERATIONS = 8;
export const AIR_DRAG = 0.999;
export const GROUND_FRICTION = 0.98;
export const WALL_BOUNCE = 0.35;
export const LINK_STIFFNESS = 0.9;
export const ROPE_STIFFNESS = 1.0;

// Breakage: a link snaps when stretched past this fraction of its rest length.
export const BEAM_BREAK_STRAIN = 0.22;
export const CRATE_BREAK_STRAIN = 0.3;
export const ROPE_BREAK_STRAIN = 0.35;

// Scoring.
export const STAR_CRATE_POINTS = 100;
export const CRATE_TOPPLE_POINTS = 25;
export const WIN_BONUS = 250;

// Wrecking ball and quake.
export const WRECKING_BALL_RADIUS = 34;
export const WRECKING_BALL_MASS = 14;
export const QUAKE_STRENGTH = 620;

// Drive: force applied to cart wheels while A / D is held.
export const DRIVE_FORCE = 2600;
export const MAX_PARTS = 420;

export const BEST_KEY = 'scrapyard-tumble-best';
export const LEVELS = [
  { id: 0, name: 'Star Tower', hint: 'Knock all 6 starred crates off the platform' },
  { id: 1, name: 'Gap Crossing', hint: 'Bridge the gap, then drive the cart to the flag' },
  { id: 2, name: 'Pyramid Panic', hint: 'Flatten the pyramid — every crate off its perch scores' },
];
