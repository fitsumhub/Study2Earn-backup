/*
 * The cover's laptop is one object in two parts: its screen is ordinary HTML (so the preview stays
 * sharp and readable) and its body is WebGL. Both are placed from the numbers below, and the WebGL
 * camera matches the CSS perspective, so the two parts line up at every size and angle.
 *
 * Lengths are in scene units. The box is 6.24 units wide, whatever its size on screen.
 * Angles are in degrees and follow CSS: a positive pitch tips the top edge away.
 */
export const HERO = {
  boxW: 6.24,
  boxH: 5.4,
  /** Distance from the viewer to the picture plane: CSS `perspective`, and the camera's position. */
  eye: 13,
  hingeY: -1.2,
  hingeZ: -0.7,
  /** Resting pose, before the pointer adds its tilt. */
  pitch: -9,
  yaw: -4,
  /** How far the lid leans back from upright. */
  lean: 13,
  screenW: 4.46,
  screenH: 3.06,
  bezel: 0.1,
  bezelBottom: 0.16,
  lidDepth: 0.07,
  cornerRadius: 0.16,
  baseDepth: 3,
  baseHeight: 0.13,
} as const;

/** The pointer tilts the laptop by at most this many degrees. */
export const HERO_MAX_TILT = 6;

/** Current pointer tilt. HeroDevice writes it and the WebGL scene reads it on every frame. */
export const heroTilt = { pitch: 0, yaw: 0 };
