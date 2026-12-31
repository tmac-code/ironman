import { MathUtils } from 'three'
import type { Slot } from '../../config/equipment'
import type { Pose } from '../character/Pilot'

/** A glance, hand check or landing belongs to the current installation only. */
export class Reaction {
  private slot?: Slot
  private time = 0
  private installing = false
  start(slot: Slot, putOn: boolean) {
    this.slot = slot
    this.installing = putOn
    this.time = 0
  }
  clear() {
    this.slot = undefined
  }
  get active() {
    return !!this.slot
  }

  update(pose: Pose, dt: number) {
    const t = (this.time += dt)
    const slot = this.slot
    pose.look = pose.grip = pose.lift = pose.bend = pose.reach = pose.toe = 0
    if (!slot) return
    const gate = (start: number, full: number, until: number, end: number) =>
      MathUtils.smoothstep(t, start, full) * (1 - MathUtils.smoothstep(t, until, end))
    if (!this.installing) {
      pose.reach = 0.24 * gate(0.28, 0.62, 0.7, 1.17)
      pose.look = -0.28 * gate(0.18, 0.56, 0.64, 1.14)
    } else if (slot === 'arms') {
      pose.reach = 0.77 * gate(0.93, 1.42, 1.9, 2.35)
      pose.look = 0.93 * gate(0.88, 1.4, 1.93, 2.32)
      pose.grip = gate(1.43, 1.66, 1.8, 2.13)
    } else if (slot === 'boots') {
      // Squat before takeoff. A short ballistic hop ends on both soles.
      const u = MathUtils.clamp((t - 1.08) / 0.49, 0, 1)
      pose.look = 0.7 * gate(0.15, 0.48, 0.8, 1.12)
      pose.bend = 0.47 * gate(0.68, 0.94, 0.97, 1.09) + 0.39 * gate(1.51, 1.64, 1.68, 2.06)
      pose.lift = 0.26 * 4 * u * (1 - u)
      pose.toe = 0.47 * gate(1, 1.17, 1.33, 1.57)
    } else if (slot === 'legs') {
      pose.look = 0.68 * gate(0.18, 0.55, 0.92, 1.43)
      pose.bend = 0.36 * gate(1.01, 1.39, 1.48, 1.85)
    } else if (slot === 'helmet') {
      pose.look = 0.67 * gate(0, 0.39, 1, 1.6)
    } else if (slot === 'chest') {
      pose.look = 0.9 * gate(0.25, 0.7, 1.42, 1.95)
    } else {
      pose.reach = 0.16 * gate(0.31, 0.87, 1.35, 1.75)
    }
    if (t >= (this.installing ? 2.36 : 1.2)) this.clear()
  }
}
