import { expect, test } from 'vitest'
import { Reaction } from '../src/game/animation/Reaction'
import { idlePose } from '../src/game/character/Pilot'
import { slots } from '../src/config/equipment'

test('each installation and removal returns to rest without affecting a subsequent reaction', () => {
  const pose = idlePose()
  const reaction = new Reaction()
  for (const slot of slots) {
    for (const putOn of [true, false]) {
      reaction.start(slot, putOn)
      let moved = false,
        grip = 0,
        lift = 0
      for (let i = 0; i < 161; i++) {
        reaction.update(pose, 1 / 60)
        moved ||= JSON.stringify(pose) !== JSON.stringify(idlePose())
        grip = Math.max(grip, pose.grip)
        lift = Math.max(lift, pose.lift)
      }
      expect(moved).toBe(true)
      if (putOn && slot === 'boots') expect(lift).toBeGreaterThan(0.24)
      if (putOn && slot === 'arms') expect(grip).toBe(1)
      expect(pose).toEqual(idlePose())
      expect(reaction.active).toBe(false)
    }
  }
})
