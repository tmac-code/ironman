import { MathUtils } from 'three'
import type { Slot } from '../../config/equipment'
import { defaults, type Dynamics } from '../equipment/Models'
import type { Action, Capabilities } from '../equipment/capabilities'

// Brief, grounded previews for mechanisms that can run while worn.
const previews: Partial<Record<Slot, Action[]>> = {
  helmet: ['visor', 'lamp', 'earL', 'earR'],
  chest: ['core'],
  pack: ['wings', 'rail', 'nozzle', 'propeller', 'claw'],
}
export const previewAction = (slot: Slot, caps: Capabilities) =>
  previews[slot]?.find((a) => caps.bySlot[slot]?.includes(a))

export class WornPreview {
  private time = 0
  private turn = 0
  private slot?: Slot
  private action?: Action
  orbit = 0
  get active() {
    return !!this.slot
  }
  start(slot: Slot, action: Action, yaw: number) {
    this.slot = slot
    this.action = action
    const target = (slot === 'pack' ? 0.88 * Math.PI : 0.12) - yaw
    this.turn = Math.atan2(Math.sin(target), Math.cos(target))
    this.time = this.orbit = 0
  }
  reset(d: Dynamics) {
    if (!this.slot) return
    this.slot = this.action = undefined
    this.time = this.orbit = 0
    Object.assign(d, defaults())
  }
  update(dt: number, d: Dynamics) {
    if (!this.slot) return
    const t = (this.time += dt)
    const back = this.slot === 'pack'
    const length = back ? 3.5 : 2.3
    if (t >= length) {
      this.reset(d)
      return
    }
    const fade = (start: number, end: number) => MathUtils.smoothstep(t, start, end)
    const activate = back ? 0.53 : 0.12
    const power = fade(activate, activate + 0.41) * (1 - fade(length - activate - 0.41, length - activate))
    this.orbit = this.turn * fade(0, activate + 0.2) * (1 - fade(length - activate - 0.2, length))
    d.previewSlot = this.slot
    if (this.slot === 'helmet') {
      d.lamp = this.action === 'lamp' && power > 0.45
      d.visor = this.action === 'visor' ? power : 0
      d.ears = [power * 0.51, power * 0.51]
    } else if (this.action === 'core' || this.action === 'propeller') {
      d.power = power
      d.spin += dt * power * 11
    } else if (this.action === 'claw') {
      d.claw = power
    } else {
      d.open = d.nozzle = power
    }
  }
}
