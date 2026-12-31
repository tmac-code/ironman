import { actionIds, motion } from '../../config/content'
import { MathUtils } from 'three'
import { defaults, type Models } from '../equipment/Models'
import { idlePose, type Pose } from '../character/Pilot'
import { canRun, type Action, type Capabilities } from '../equipment/capabilities'

const smooth = (n: number, lo: number, hi: number) => MathUtils.smoothstep(n, lo, hi)
const ramp = (time: number, duration = 0.28) => Math.min(1, time / duration)
export const stopName = Object.fromEntries(
  actionIds.filter((id) => motion[id].stop).map((id) => [id, motion[id].stop]),
) as Partial<Record<Action, string>>
export class Trial {
  private caps?: Capabilities
  private elapsed = 0
  private elapsedAction = 0
  private landing = 0
  private altitude = 0.86
  private current: Action | null = null
  private countdown = 0
  private finish?: () => void
  private idle?: () => void
  private visor = false
  private deployed = false
  private rail = false
  private brace = false
  private coreTest = 0
  private nozzleTest = 0
  private lamp = false
  private ears: [number, number] = [0, 0]
  private waiting?: () => void
  private hero = 0
  private twist = 0
  private targetSpin = 0
  stageDim = 0
  orbit = 0
  dive = 0
  jet = 0
  boots = 0
  hold = 0
  spray = 0
  freeze = 0
  dash = 0
  focus = 0
  handFocus = 0
  onCue?: (id: string) => void
  onCount?: (n: number) => void
  constructor(
    private models: Models,
    private pose: Pose,
  ) {}

  begin(caps: Capabilities, complete: () => void, idle: () => void) {
    this.reset()
    this.caps = caps
    this.finish = complete
    this.idle = idle
    this.aimHands(caps.actionHands.fist ?? caps.hands)
    this.visor = caps.actions.includes('visor')
    this.rail = caps.actions.includes('hover')
    this.lamp = caps.actions.includes('lamp')
    this.models.dynamics.hideLoose = true
  }
  private aimHands(hands: ('L' | 'R')[]) {
    this.pose.left = Number(hands.includes('L'))
    this.pose.right = Number(hands.includes('R'))
  }
  reset() {
    this.caps = undefined
    this.finish = this.waiting = this.idle = undefined
    this.current = null
    this.nozzleTest = this.coreTest = 0
    this.brace = this.deployed = this.rail = this.visor = this.lamp = false
    this.ears = [0, 0]
    this.elapsed = this.elapsedAction = this.landing = this.countdown = this.hero = this.twist = 0
    this.orbit =
      this.handFocus =
      this.focus =
      this.dive =
      this.stageDim =
      this.jet =
      this.boots =
      this.hold =
      this.spray =
      this.freeze =
      this.dash =
        0
    this.altitude = 0.86
    this.targetSpin = 0
    Object.assign(this.pose, idlePose())
    Object.assign(this.models.dynamics, defaults())
  }
  skip() {
    if (this.caps && this.finish) {
      this.elapsed = this.caps.duration
      this.intro(0)
    }
  }
  private intro(dt: number) {
    const caps = this.caps!
    const prev = this.elapsed
    this.elapsed = Math.min(caps.duration, this.elapsed + dt)
    const t = this.elapsed
    const full = caps.full
    const n = t / caps.duration
    const d = this.models.dynamics
    const cross = (at: number) => prev < at && t >= at
    if (cross(full ? 1.2 : 0.18)) this.onCue?.('servo')
    if (caps.core && cross(full ? 2.2 : caps.duration * 0.52)) this.onCue?.('power')
    const activeJet = caps.intro === 'fly' || caps.intro === 'hover'
    if (activeJet && cross(full ? 5 : caps.duration * 0.7)) this.onCue?.('jet')
    if (full && t >= 4 && t < 7) {
      const value = Math.ceil(7 - t)
      if (value !== this.countdown) {
        this.countdown = value
        this.onCount?.(value)
      }
    }
    this.stageDim = smooth(n, 0, 0.14) * (1 - smooth(n, 0.81, 1))
    this.orbit = full ? smooth(t, 4, 5.18) * Math.PI * 2 : 0
    this.focus = full ? Math.sin(smooth(t, 3.7, 5.5) * Math.PI) : Math.sin(n * Math.PI) * 0.38
    const handOnly = caps.duration === 1 && caps.actions.includes('fist')
    this.handFocus = handOnly ? smooth(n, 0, 0.24) * (1 - smooth(n, 0.71, 1)) : 0
    d.charge = smooth(n, 0.23, 0.64)
    d.visor = this.visor ? (full ? smooth(t, 1.09, 1.53) : smooth(n, 0.02, 0.49)) : 0
    d.grip = caps.actions.includes('fist') ? smooth(n, 0.12, 0.28) : 0
    d.open = this.rail ? smooth(n, 0.43, 0.62) : 0
    d.nozzle = smooth(n, 0.6, 0.74)
    d.power = smooth(n, 0.29, 0.44)
    d.spin += dt * d.power * 9
    d.lamp = this.lamp && n > 0.36
    this.pose.grip = d.grip
    this.pose.reach = 0.39 * d.grip + 0.26 * this.handFocus
    this.pose.look = 0.71 * Math.sin(smooth(n, 0.08, 0.45) * Math.PI)
    const launch = smooth(n, 0.715, 0.896)
    this.pose.fly = activeJet ? launch : 0
    this.pose.lift = activeJet ? launch * 0.71 : 0
    this.pose.bend = !activeJet && caps.intro === 'carry' ? launch * 0.32 : 0
    if (caps.intro === 'dive') this.dive = launch * 0.54
    this.jet = activeJet ? launch : 0
    this.boots = caps.intro === 'fly' ? launch : 0
    this.pose.reach += smooth(n, 0.82, 1) * 0.25
    if (n === 1) {
      // Both natural completion and skipping converge on this exact pose.
      this.orbit = this.handFocus = this.focus = this.stageDim = 0
      this.countdown = 0
      this.hero = 1
      d.spin = 0
      this.onCount?.(0)
      const complete = this.finish
      this.finish = undefined
      complete?.()
    }
  }
  use(action: Action) {
    const d = this.models.dynamics
    if (!this.caps?.actions.includes(action) || this.finish || this.waiting || this.landing) return
    if (!canRun(action, this.current)) return
    if (this.current === action) {
      this.stop()
      return
    }
    if (action === 'visor') {
      if (this.current !== 'dive') this.visor = !this.visor
      return
    }
    if (action === 'earL' || action === 'earR') {
      const idx = action === 'earL' ? 0 : 1
      this.ears[idx] = this.ears[idx] ? 0 : 0.61
      return
    }
    if (action === 'lamp') {
      this.lamp = !this.lamp
      return
    }
    if (action === 'rail' || action === 'wings') {
      if (this.current !== 'fly' && this.current !== 'hover') this.rail = !this.rail
      return
    }
    if (action === 'fins') {
      this.deployed = !this.deployed
      return
    }
    if (action === 'brace') {
      this.brace = !this.brace
      return
    }
    if (action === 'nozzle' && this.current) {
      this.nozzleTest = 1.4
      return
    }
    if ((action === 'core' || action === 'propeller') && this.current) {
      this.coreTest = 2.5
      return
    }
    if (
      this.current &&
      (this.current === 'propeller' || this.current === 'core' || this.current === 'nozzle')
    )
      this.current = null
    if (this.current) return
    this.aimHands(this.caps.actionHands[action] ?? this.caps.hands)
    this.current = action
    this.hero = 0

    this.elapsedAction = 0
    if (action === 'fly' || action === 'hover' || action === 'dash') this.rail = true
    if (action === 'dive') this.visor = true
    if (action === 'carry' || action === 'grab') d.grip = 0
  }
  get hasBlock() {
    return !!this.caps?.actions.some((a) => ['carry', 'grab', 'spray', 'claw', 'freeze'].includes(a))
  }
  usingHand(side: 'L' | 'R') {
    return !!(side === 'L' ? this.pose.left : this.pose.right)
  }
  get assisted() {
    return this.caps?.assistedGrip ?? false
  }
  get active() {
    return this.current
  }
  get toggles(): Action[] {
    const flags: Partial<Record<Action, boolean>> = {
      visor: this.visor,
      lamp: this.lamp,
      rail: this.rail && !!this.caps?.actions.includes('rail'),
      wings: this.rail && !!this.caps?.actions.includes('wings'),
      fins: this.deployed,
      brace: this.brace,
      earL: !!this.ears[0],
      earR: !!this.ears[1],
    }
    return (Object.keys(flags) as Action[]).filter((a) => flags[a])
  }
  get stopping() {
    return this.landing > 0 || !!this.waiting
  }
  turn(direction: number) {
    this.twist += direction * 0.6
  }
  rise(direction: number) {
    this.altitude = MathUtils.clamp(this.altitude + direction * 0.32, 0.48, 1.85)
  }
  stop() {
    if (this.current && !this.landing) this.landing = 0.55
  }
  leave(done: () => void) {
    this.waiting = done
    this.hero = 0
    this.stop()
  }
  update(dt: number) {
    if (!this.caps) return
    if (this.finish) {
      this.intro(dt)
      return
    }
    const caps = this.caps
    const p = this.pose
    const d = this.models.dynamics
    const a = this.current
    const boost = a && caps.boosted.includes(a)
    const speed = boost ? 1.38 : 1
    this.coreTest = Math.max(0, this.coreTest - dt)
    this.nozzleTest = Math.max(0, this.nozzleTest - dt)
    this.elapsedAction += dt
    const t = this.elapsedAction
    if (a && t >= (motion[a].seconds ?? Infinity)) this.stop()
    this.hero = Math.max(0, this.hero - dt * 1.1)
    const h = this.hero
    const fade = this.landing ? this.landing / 0.55 : 1
    const phase = ramp(t) * fade
    const flight = a === 'fly' || a === 'hover'
    const carrying = a === 'grab' || a === 'carry' || a === 'claw'
    const jumping = a === 'jump' ? Math.min(1, t / 1.4) : 0
    const swim = a === 'dive' && d.visor > 0.95
    const ease = (x: number, y: number, rate = 9) => MathUtils.damp(x, y, rate, dt)
    const lifting = carrying ? smooth(t * speed, 0.32, 0.95) * fade : 0
    const grasp = carrying && a !== 'claw'
    const grips = grasp || a === 'pump' || a === 'spray' || a === 'fist'
    this.hold = carrying ? lifting : 0
    this.spray = a === 'spray' ? phase : 0
    d.freeze = this.freeze = a === 'freeze' ? phase : 0
    d.dash = this.dash = a === 'dash' ? phase * smooth(t, 0.13, 0.55) : 0
    this.dive = ease(this.dive, swim ? fade : 0, 5)
    this.jet = ease(this.jet, flight ? fade : this.dash * 1.18)
    this.boots = ease(this.boots, a === 'fly' ? fade : a === 'jump' ? Math.sin(jumping * Math.PI) * fade : 0)
    d.visor = ease(d.visor, this.visor ? 1 : 0, 12)
    d.open = ease(d.open, this.rail ? 1 : 0)
    d.nozzle = ease(
      d.nozzle,
      a === 'nozzle' || this.nozzleTest ? Math.sin(t * 5) * 0.6 + 0.48 : flight ? 1 : 0.67,
    )
    d.grip = ease(d.grip, Math.max(grips ? phase : 0, h))
    d.lamp = this.lamp
    for (const i of [0, 1]) d.ears[i] = ease(d.ears[i], this.ears[i])
    d.deploy = ease(d.deploy, this.deployed || swim ? 1 : 0)
    d.brace = ease(d.brace, this.brace ? 1 : 0)
    d.claw = ease(d.claw, a === 'claw' ? phase : 0)
    d.power = ease(d.power, a?.length ? 1 : 0.5)
    d.charge = 1
    this.targetSpin = ease(
      this.targetSpin,
      a === 'core' || a === 'propeller' || swim || this.coreTest ? speed * 14 : 3,
    )
    d.spin += this.targetSpin * dt
    p.grip = d.grip
    p.carry = ease(p.carry, grasp ? phase : 0)
    p.reach = ease(
      p.reach,
      grasp
        ? phase * (0.62 + 0.28 * lifting)
        : a === 'spray' || a === 'freeze'
          ? phase
          : Math.max(h * 0.52, a === 'fist' ? 0.65 * phase : 0),
    )
    p.bend = ease(p.bend, a === 'squat' || a === 'bend' ? phase : carrying ? (1 - lifting) * phase * 0.89 : 0)
    p.toe = ease(p.toe, a === 'toe' ? phase : 0)
    p.fly = ease(p.fly, flight ? phase : this.dash)
    const flightHeight = flight ? (a === 'fly' ? this.altitude : 0.55) * fade : 0
    const jump = 4 * jumping * (1 - jumping) * (boost ? 1.45 : 0.95) * fade
    p.lift = ease(
      p.lift,
      flightHeight + jump + 0.42 * this.dash + (swim ? 0.28 * phase : 0),
      flight ? 4 * speed : 12,
    )
    p.swim = ease(p.swim, swim || a === 'kick' ? Math.sin(t * 8 * speed) * phase : 0, 21)
    if (swim || a === 'kick') p.bend = (0.24 + 0.12 * Math.sin(t * 8 * speed)) * phase
    this.orbit = ease(this.orbit, this.twist + this.dash * 1.14, 6)
    if (this.landing) {
      this.landing = Math.max(0, this.landing - dt)
      if (!this.landing) {
        this.current = null
        p.lift = 0
        this.jet =
          this.boots =
          this.hold =
          this.dive =
          this.spray =
          this.freeze =
          this.dash =
          d.freeze =
          d.dash =
            0
        this.idle?.()
      }
    }
    if (!this.current && this.waiting && p.lift < 0.04 && this.dive < 0.05) {
      const done = this.waiting
      this.reset()
      done()
    }
  }
}
