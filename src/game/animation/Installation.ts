import { gsap } from 'gsap'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { Object3D, SkinnedMesh } from 'three'
import type { Slot } from '../../config/equipment'
import type { Models } from '../equipment/Models'

const duration: Record<Slot, number> = {
  helmet: 1.6,
  chest: 1.8,
  arms: 1.6,
  legs: 1.5,
  boots: 1.2,
  pack: 1.8,
}

/** A removable clone shares geometry, only its transform has a short lifetime. */
export class Installation {
  private clips = gsap.timeline({ paused: true })
  private outgoing: Object3D[] = []
  private entering: Object3D[] = []
  elapsed = 0
  active = false
  slot?: Slot
  constructor(private models: Models) {}
  private direction(slot: Slot, node: Object3D) {
    const right = node.parent?.name.endsWith('R')
    if (slot === 'helmet') return { y: 3.5, z: -0.3 }
    if (slot === 'pack') return { z: -3.7, y: 0.43 }
    if (slot === 'boots') return { y: -1.6, z: 0.26 }
    if (slot === 'chest') return { z: 2.5, y: 0.19 }
    return { x: right ? -2.8 : 2.8, y: 0.16 }
  }
  remove(slot: Slot, id?: string) {
    this.stop()
    for (const { offset } of this.models.modules(slot, id)) {
      if (!offset.parent || !offset.visible) continue
      const ghost = clone(offset)
      offset.parent.add(ghost)
      this.outgoing.push(ghost)
      this.clips.to(ghost.position, { ...this.direction(slot, ghost), duration: 0.55, ease: 'power2.in' }, 0)
      this.clips.to(ghost.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.22 }, 0.34)
    }
    this.active = this.outgoing.length > 0
    this.slot = slot
  }
  assemble(slot: Slot, changed: string[]) {
    this.slot = slot
    const targets = this.models
      .modules(slot)
      .filter((m) => changed.includes(m.id) && m.offset.visible && !m.ghost)
    targets.forEach(({ offset }, index) => {
      const destination = offset.position.clone()
      const start = 0.06 + (index / targets.length) * 0.23
      const side = offset.userData.part.endsWith('R') ? -1 : 1
      const scale = this.models.table.visible ? this.models.table.scale.x : 1
      const local = slot === 'chest'
      this.clips.fromTo(
        offset.position,
        {
          x: destination.x + (local ? 0 : (0.64 * side) / scale),
          y: destination.y + 0.38 / scale,
          z: destination.z + 0.52 / scale,
        },
        { x: destination.x, y: destination.y, z: destination.z, duration: 0.47, ease: 'power3.inOut' },
        start,
      )
      this.clips.fromTo(
        offset.rotation,
        { z: side * 0.24 },
        { z: 0, duration: 0.45, ease: 'power2.out' },
        start,
      )
      this.clips.fromTo(
        offset.scale,
        { x: 0.7, y: 0.7, z: 0.7 },
        { x: 1, y: 1, z: 1, duration: 0.45, ease: 'power3.out' },
        start,
      )
      this.entering.push(offset)
      offset.userData.destination = destination
    })
    this.active = this.active || !!targets.length
  }
  attach(slot: Slot, id?: string) {
    this.slot = slot
    const durationSec = duration[slot]
    const targets = this.models.modules(slot, id)
    targets.forEach(({ offset }, index) => {
      const phase = 0.03 + (index / Math.max(1, targets.length)) * 0.32
      const node = offset
      this.entering.push(node)
      this.clips.fromTo(
        node.position,
        this.direction(slot, node),
        { x: 0, y: 0, z: 0, duration: durationSec * 0.47, ease: 'power3.inOut' },
        phase * durationSec,
      )
      this.clips.fromTo(
        node.scale,
        { x: 0.1, y: 0.1, z: 0.1 },
        { x: 1, y: 1, z: 1, duration: durationSec * 0.23, ease: 'power2.out' },
        phase * durationSec,
      )
      this.clips.fromTo(
        node.rotation,
        { y: slot === 'helmet' ? -1 : 0.39 },
        { y: 0, duration: durationSec * 0.5, ease: 'power2.out' },
        phase * durationSec,
      )
    })
    this.active = targets.length > 0 || this.active
  }
  update(dt: number) {
    if (!this.active) return
    this.elapsed += dt
    this.clips.time(this.elapsed)
    if (this.elapsed >= this.clips.duration()) this.stop()
  }
  stop() {
    this.clips.clear()
    for (const ghost of this.outgoing) {
      ghost.removeFromParent()
      ghost.traverse((node) => {
        if (node instanceof SkinnedMesh) node.skeleton.dispose()
      })
    }
    for (const node of this.entering) {
      node.scale.setScalar(1)
      if (node.userData.destination) node.position.copy(node.userData.destination)
      else node.position.set(0, 0, 0)
      delete node.userData.destination
      node.rotation.set(0, 0, 0)
    }
    this.elapsed = 0
    this.entering = []
    this.outgoing = []
    this.active = false
  }
  dispose() {
    this.stop()
    this.clips.kill()
  }
}
