import { describe, expect, it, vi } from 'vitest'
import { Trial } from '../src/game/animation/Trial'
import { idlePose } from '../src/game/character/Pilot'
import { defaults, type Models } from '../src/game/equipment/Models'
import { capabilities } from '../src/game/equipment/capabilities'
import { emptyProject, equip } from '../src/game/equipment/assembly'
import { preset, slots, type Preset } from '../src/config/equipment'

function performanceFor(...ids: Preset[]) {
  const project = emptyProject()
  for (const id of ids) equip(project, id)
  const pose = idlePose()
  const d = defaults()
  const trial = new Trial({ dynamics: d } as Models, pose)
  const complete = vi.fn(),
    idle = vi.fn(),
    count = vi.fn(),
    cue = vi.fn()
  trial.onCount = count
  trial.onCue = cue
  const caps = capabilities(project)
  trial.begin(caps, complete, idle)
  const advance = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) trial.update(1 / 60)
  }
  const result = () => ({
    pose,
    d,
    orbit: trial.orbit,
    jet: trial.jet,
    boots: trial.boots,
    dive: trial.dive,
    dim: trial.stageDim,
    focus: trial.focus,
    action: trial.active,
  })
  return { trial, advance, complete, idle, count, cue, pose, d, caps, result }
}
describe('transformation and controls', () => {
  for (const theme of ['flame', 'ocean', 'thunder'] as const) {
    it(theme + ' finishes on the identical frame when interrupted', () => {
      const suit = slots.map((slot) => preset(theme, slot))
      const played = performanceFor(...suit)
      const skipped = performanceFor(...suit)
      for (let i = 0; i < 70 && !played.complete.mock.calls.length; i++) played.trial.update(0.1)
      if (!played.complete.mock.calls.length) played.trial.update(0.001)
      expect(played.caps.duration).toBe(7)
      expect(played.complete).toHaveBeenCalledOnce()
      expect(played.count.mock.calls.flat()).toEqual([3, 2, 1, 0])
      skipped.advance(4.5)
      skipped.trial.skip()
      skipped.trial.skip()
      expect(skipped.complete).toHaveBeenCalledOnce()
      expect(skipped.count.mock.calls.flat()).toEqual([3, 0])
      expect(skipped.result()).toEqual(played.result())
      const cues = skipped.cue.mock.calls.length
      skipped.advance(4)
      expect(skipped.cue.mock.calls.length).toBe(cues)
      expect(skipped.count.mock.calls.flat()).toEqual([3, 0])
    })
  }
  it('short introduction skips the countdown and only lights an installed core', () => {
    const { advance, complete, count, cue, caps } = performanceFor('flame-helmet')
    expect(caps.duration).toBe(1)
    advance(1.05)
    expect(complete).toHaveBeenCalledOnce()
    expect(count.mock.calls.flat().filter(Boolean)).toEqual([])
    expect(cue).not.toHaveBeenCalledWith('power')
    expect(cue).not.toHaveBeenCalledWith('jet')
  })
  it('turns, rises and lands with all six nozzles synchronized', () => {
    const { trial, advance, pose, d, idle } = performanceFor('flame-boots', 'flame-pack')
    trial.skip()
    trial.use('fly')
    advance(1.4)
    expect(trial.jet).toBeCloseTo(trial.boots)
    expect(d.open).toBeCloseTo(1)
    const y = pose.lift
    trial.turn(-1)
    trial.rise(1)
    trial.use('jump')
    trial.use('rail')
    advance(1)
    expect(trial.active).toBe('fly')
    expect(d.open).toBeCloseTo(1)
    expect(pose.lift).toBeGreaterThan(y)
    expect(trial.orbit).toBeLessThan(-0.5)
    const done = vi.fn()
    trial.leave(done)
    expect(done).not.toHaveBeenCalled()
    advance(1)
    expect(done).toHaveBeenCalledOnce()
    expect(idle).toHaveBeenCalledOnce()
    expect(d).toEqual(defaults())
    expect(pose).toEqual(idlePose())
    expect(trial.jet + trial.boots).toBe(0)
  })
  it('limits hovering, seals before diving and allows opening after surfacing', () => {
    const air = performanceFor('flame-pack')
    air.trial.skip()
    air.trial.use('fly')
    expect(air.trial.active).toBeNull()
    air.trial.use('hover')
    air.advance(2)
    expect(air.pose.lift).toBeGreaterThan(0.4)
    expect(air.trial.boots).toBe(0)
    air.advance(3)
    expect(air.trial.active).toBeNull()
    const sea = performanceFor('ocean-pack', 'ocean-helmet')
    sea.trial.skip()
    sea.trial.use('visor')
    sea.advance(1.2)
    expect(sea.d.visor).toBeLessThan(0.02)
    sea.trial.use('dive')
    sea.advance(0.1)
    expect(sea.trial.dive).toBeLessThan(0.01)
    sea.trial.use('visor')
    sea.advance(1)
    expect(sea.d.visor).toBeCloseTo(1)
    expect(sea.trial.dive).toBeGreaterThan(0.9)
    sea.trial.use('dive')
    sea.advance(1)
    sea.trial.use('visor')
    sea.advance(1)
    expect(sea.d.visor).toBeLessThan(0.01)
    expect(sea.trial.dive).toBe(0)
  })
  it('sets down a heavy block before closing the trial', () => {
    const { trial, advance } = performanceFor('thunder-arms')
    trial.skip()
    trial.use('carry')
    advance(1.5)
    expect(trial.hold).toBe(1)
    const done = vi.fn()
    trial.leave(done)
    advance(0.3)
    expect(trial.hold).toBeGreaterThan(0)
    expect(trial.hold).toBeLessThan(1)
    expect(done).not.toHaveBeenCalled()
    advance(0.5)
    expect(done).toHaveBeenCalledOnce()
    expect(trial.hold).toBe(0)
  })
})

it('a standalone fist gets a close view and releases the camera on skip', () => {
  const part = performanceFor('thunder-arms')
  part.advance(0.5)
  expect(part.trial.handFocus).toBe(1)
  expect(part.pose.reach).toBeGreaterThan(0.6)
  part.trial.skip()
  expect(part.trial.handFocus).toBe(0)
  expect(part.d.charge).toBe(1)
  part.trial.reset()
  expect(part.d.charge).toBe(0)
})

it('tracks active accessory switches without taking over a running movement', () => {
  const item = performanceFor('thunder-helmet', 'ocean-legs', 'flame-boots', 'flame-pack')
  item.trial.skip()
  item.trial.use('fly')
  item.trial.use('rail')
  item.trial.use('lamp')
  item.trial.use('fins')
  expect(item.trial.toggles).toEqual(['rail', 'fins'])
  expect(item.trial.active).toBe('fly')
})
