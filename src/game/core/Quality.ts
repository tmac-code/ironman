import type { Quality } from '../../services/save'

export const levels = {
  low: { dpr: 1, motion: 30, idle: 12, particles: 12, reflections: 0.49 },
  standard: { dpr: 1.6, motion: 60, idle: 18, particles: 24, reflections: 0.72 },
  high: { dpr: 2.4, motion: 60, idle: 24, particles: 40, reflections: 0.87 },
}
export type Level = keyof typeof levels

/** Measure active frames only. Slow starts and background tabs must not force a downgrade. */
export class QualityControl {
  mode: Quality = 'auto'
  level: Level = 'standard'
  private samples = 0
  private seconds = 0
  private consecutive = 0
  private cooldown = 0
  private awake = 2
  private initial: Level

  constructor(lowMemory = false) {
    this.initial = lowMemory ? 'low' : 'standard'
    this.level = this.initial
  }
  change(mode: Quality) {
    this.mode = mode
    this.level = mode === 'auto' ? this.initial : mode
    this.samples = this.seconds = this.consecutive = this.cooldown = 0
    this.touch()
  }
  touch() {
    this.awake = 1.8
  }
  get profile() {
    return levels[this.level]
  }
  get rate() {
    return this.awake > 0 ? this.profile.motion : this.profile.idle
  }
  frame(dt: number, moving: boolean) {
    if (moving) this.touch()
    else this.awake = Math.max(0, this.awake - dt)
    if (this.mode !== 'auto' || !dt || !this.awake || dt > 0.28) return false
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.samples++
    this.seconds += dt
    if (this.seconds < 1.5) return false
    const rate = this.samples / this.seconds
    this.samples = this.seconds = 0
    const low = this.level === 'low'
    if (!low && rate < (this.level === 'high' ? 42 : 27)) {
      this.consecutive = 0
      this.level = this.level === 'high' ? 'standard' : 'low'
      this.cooldown = 12
      return true
    }
    this.consecutive = rate > (low ? 28 : 54) ? this.consecutive + 1 : 0
    if (this.level !== 'high' && !this.cooldown && this.consecutive >= 5) {
      this.level = low ? 'standard' : 'high'
      this.consecutive = 0
      return true
    }
    return false
  }
}
