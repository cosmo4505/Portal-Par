// Every tunable number lives here so game feel can be adjusted in one place.
// Distances are board units (the felt is BOARD.w x BOARD.h), speeds are units/second.

/** The level selector and test hooks. Off unless the address ends in ?dev=1. */
export const DEV = /[?&]dev=1\b/.test(globalThis.location?.search ?? '');

export const BOARD = { w: 960, h: 540, frame: 34 };

export const PHYS = {
  step: 1 / 240,
  ballR: 11,
  cupR: 18,

  maxShot: 1400,
  minShot: 90,
  maxSpeed: 1700,

  // Deceleration = flat + drag * speed. The flat part gives a crisp stop.
  felt: { flat: 110, drag: 0.9 },
  sand: { flat: 620, drag: 3.2 },

  wood: { bounce: 0.78, grip: 0.985 },
  rubber: { bounce: 0.96, grip: 1, kick: 90, kickAbove: 40 },

  squeeze: 150, // speed of a ball popping out from under a closing gate

  // Belts carry the ball at their own speed; these set how firmly they grip it.
  belt: { flat: 260, drag: 1.2 },
  buttonR: 24, // how close the ball's centre must pass to press a button
  doorTime: 0.6,

  // Balls entering a ring leave its partner at the same speed.
  portal: { ring: 24, catchAt: 19 },
  // Planets pull hardest up close. The pull fades as a ball slows, so it can always come to rest.
  planet: { pull: 1900, fullAbove: 160 },

  // The cup catches slower balls near its rim and faster balls through its centre.
  cup: {
    catchEdge: 260,
    catchCentre: 640,
    rimPull: 8000, // bends balls that are too fast: the lip-out
    rimDrag: 6,
    slopeReach: 8, // gentle funnel just outside the rim, for slow balls only
    slopePull: 280,
    slopeBelow: 220,
  },
};

export const AIM = {
  cancelAt: 0.07, // pull shorter than this fraction of a full pull cancels
  swingTime: 0.07, // seconds between release and club contact
  previewBase: 110,
  previewPower: 260,
};

export const RULES = {
  crownMargin: 1, // strokes under par needed for the gold crown
  revivesPerAttempt: 1,
};
