export type LensAxis = { strain: number; velocity: number }

// Advance the same damped spring for an optical aperture in small time steps.
// Callers keep the velocity through a reversal.
export function bendLens(axis: LensAxis, target: number, step: number) {
  axis.velocity += ((target - axis.strain) * 360 - axis.velocity * 25) * step
  axis.strain += axis.velocity * step
}
