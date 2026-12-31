import { describe, it, expect } from 'vitest'
import { WornPreview, previewAction } from '../src/game/animation/WornPreview'
import { defaults } from '../src/game/equipment/Models'
import { capabilities } from '../src/game/equipment/capabilities'
import { emptyProject, equip } from '../src/game/equipment/assembly'
import { catalog, type Preset } from '../src/config/equipment'

describe('mounted mechanism previews', () => {
  for (const id of [
    'flame-helmet',
    'thunder-helmet',
    'flame-chest',
    'flame-pack',
    'ocean-pack',
    'thunder-pack',
  ] as Preset[]) {
    it(id + ' restores the sleeping pose and viewing angle', () => {
      const p = emptyProject()
      equip(p, id)
      const slot = catalog[id].slot
      const action = previewAction(slot, capabilities(p))!
      expect(action).toBeTruthy()
      const sequence = new WornPreview()
      const d = defaults()
      sequence.start(slot, action, 12.61)
      for (let i = 0; i < 62; i++) sequence.update(1 / 60, d)
      expect(d.previewSlot).toBe(slot)
      expect(Math.abs(sequence.orbit)).toBeLessThanOrEqual(Math.PI)
      if (action === 'visor') expect(d.visor).toBe(1)
      if (action === 'core' || action === 'propeller') expect(d.spin).toBeGreaterThan(1)
      for (let i = 0; i < 155; i++) sequence.update(1 / 60, d)
      expect(sequence.active).toBe(false)
      expect(sequence.orbit).toBe(0)
      expect(d).toEqual(defaults())
    })
  }
  it('does not offer a loose cartridge for a powered preview', () => {
    const p = emptyProject()
    equip(p, 'flame-chest')
    p.works['flame-chest']!.locks['core-flame'] = ['R']
    expect(previewAction('chest', capabilities(p))).toBeUndefined()
  })
})
