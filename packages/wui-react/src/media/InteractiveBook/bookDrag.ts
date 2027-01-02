/** Pitch this close to a flat pose lets a horizontal drag spin the book. */
const FLAT_PITCH_SLACK = 28

/** True when the closed book is laid near face-up or face-down. */
export function bookFaceIsFlat(pitch: number) {
  const turn = ((pitch % 360) + 360) % 360
  return Math.min(Math.abs(turn - 90), Math.abs(turn - 270)) <= FLAT_PITCH_SLACK
}

/**
 * Map a closed-book drag onto pitch, yaw, and roll.
 * Upright, horizontal drag yaws. Laid flat, the same drag rolls clockwise or counterclockwise.
 * The axis is chosen from the pitch at the start of the drag.
 */
export function dragClosedBookOrientation(
  start: { x: number; y: number; z: number },
  deltaX: number,
  deltaY: number,
  facingBack: boolean,
  pitchLocked = false
) {
  const turn = deltaX * (facingBack ? -0.75 : 0.75)
  const flat = bookFaceIsFlat(start.x)
  // Flip roll when pitched back (e.g. -90°) so the near edge follows the pointer on both flat faces.
  const rollSign = Math.sin((start.x * Math.PI) / 180) < 0 ? -1 : 1
  return {
    x: pitchLocked ? start.x : start.x + deltaY * 0.55,
    y: flat ? start.y : start.y + turn,
    z: flat ? start.z + turn * rollSign : start.z,
  }
}
