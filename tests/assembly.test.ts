import { describe, expect, it } from 'vitest'
import { catalog, themes, slots, preset, type Preset } from '../src/config/equipment'
import {
  assist,
  attach,
  checkFit,
  clone,
  complete,
  connected,
  definition,
  detach,
  emptyProject,
  equip,
  latch,
  matches,
  newAssembly,
  steps,
  type AssemblyState,
  type Project,
} from '../src/game/equipment/assembly'
import { capabilities, canRun } from '../src/game/equipment/capabilities'

function wear(...ids: Preset[]) {
  const project = emptyProject()
  for (const id of ids) equip(project, id)
  return project
}
function addPart(work: AssemblyState, id: string, replace = false) {
  expect(attach(work, id, definition(work, id)!.socket, replace)).toEqual({ ok: true })
}

describe('workbench', () => {
  it('rejects unsupported, wrong-side and incompatible connections without mutation', () => {
    const pack = newAssembly('flame-pack')
    const original = clone(pack)
    expect(attach(pack, 'jetL', 'jetL')).toMatchObject({ ok: false, reason: 'missing', part: 'railL' })
    expect(attach(pack, 'jetL', 'jetR')).toMatchObject({ ok: false, reason: 'wrong' })
    expect(attach(pack, 'wristR', 'wristR')).toMatchObject({ ok: false, reason: 'wrong' })
    expect(matches('ocean-pack', 'mount', 'flame-pack', 'mount')).toBe(false)
    expect(matches('flame-chest', 'rotor', 'ocean-chest', 'rotor')).toBe(false)
    expect(pack).toEqual(original)
  })
  it('requires both latches after assembling the cartridge on a supported chest', () => {
    const project = emptyProject()
    equip(project, 'flame-chest', true)
    const work = project.works['flame-chest']!
    expect(checkFit(work, definition(work, 'rotor')!, 'rotor')).toMatchObject({ part: 'gear' })
    for (const id of ['support', 'base', 'gear', 'rotor', 'window', 'frame', 'core-flame']) addPart(work, id)
    expect(latch(work, 'core-flame', 'L')).toBe(true)
    expect(latch(work, 'core-flame', 'L')).toBe(false)
    expect(capabilities(project).locks).toMatchObject([{ side: 'R' }])
    expect(capabilities(project).actions).not.toContain('core')
    latch(work, 'core-flame', 'R')
    expect(capabilities(project).actions).toEqual(['core'])
    expect(complete(work)).toBe(true)
    detach(work, 'support')
    expect(work.tray).toEqual(['support'])
    expect(connected(work, 'core-flame')).toBe(false)
    addPart(work, 'support')
    expect(connected(work, 'core-flame')).toBe(true)
  })
  it('keeps tray contents, colors, and unfinished locks on a round trip', () => {
    const project = wear('flame-chest')
    const work = project.works['flame-chest']!
    detach(work, 'shoulders-flame')
    work.colors.base = '#eebb11'
    work.locks['core-flame'] = ['L']
    const snapshot = clone(work)
    equip(project, 'ocean-chest')
    equip(project, 'flame-chest')
    expect(work).toEqual(snapshot)
    assist(work)
    expect(work.tray).toEqual(['shoulders-flame'])
    expect(work.colors.base).toEqual('#eebb11')
    expect(work.locks['core-flame']).toEqual(['L', 'R'])
  })
  it('preserves the rest of the suit when the jet support comes off', () => {
    const project = wear('flame-pack', 'flame-boots')
    const work = project.works['flame-pack']!
    expect(capabilities(project).actions).toEqual(expect.arrayContaining(['fly', 'hover', 'jump']))
    detach(work, 'railR')
    expect(work.tray).toEqual(['railR'])
    expect(work.attached).toContain('jetR')
    expect(connected(work, 'jetR')).toBe(false)
    expect(capabilities(project).actions).toEqual(expect.arrayContaining(['jump', 'nozzle']))
    expect(capabilities(project).actions).not.toContain('fly')
    expect(capabilities(project).actions).not.toContain('hover')
    addPart(work, 'railR')
    expect(capabilities(project).actions).toContain('fly')
  })
  it('assembly paths work for every preset', () => {
    for (const id of Object.keys(catalog) as Preset[]) {
      const work = newAssembly(id)
      expect(complete(work)).toBe(false)
      for (const p of steps(work)) {
        if (p.optional) continue
        addPart(work, p.id)
        for (const side of p.locks ?? []) latch(work, p.id, side)
      }
      expect(complete(work), id).toBe(true)
    }
  })
})

describe('ability conditions', () => {
  it('keeps unpowered, demo and independently usable module states separate', () => {
    const project = emptyProject()
    expect(capabilities(project).mode).toBe('empty')
    equip(project, 'flame-chest', true)
    addPart(project.works['flame-chest']!, 'support')
    expect(capabilities(project).mode).toBe('show')
    equip(project, 'flame-arms', true)
    addPart(project.works['flame-arms']!, 'gloveL')
    expect(capabilities(project)).toMatchObject({ mode: 'transform', duration: 1, assistedGrip: false })
    expect(capabilities(project).actions).toEqual(['fist', 'grab'])
    addPart(project.works['flame-arms']!, 'pistonL')
    expect(capabilities(project).assistedGrip).toBe(true)
  })
  it('removing optional modules does not disable the visor or full transform', () => {
    const project = wear(...slots.map((slot) => preset('flame', slot)))
    detach(project.works['flame-helmet']!, 'earL')
    detach(project.works['flame-chest']!, 'shoulders-flame')
    expect(capabilities(project)).toMatchObject({ full: true, duration: 7, intro: 'fly' })
    expect(capabilities(project).actions).toContain('visor')
    expect(capabilities(project).actions).not.toContain('earL')
  })
  it('requires the sealed hood only for diving and both fists only for heavy loads', () => {
    const project = wear('ocean-pack', 'ocean-helmet', 'thunder-arms')
    expect(capabilities(project).actions).toEqual(expect.arrayContaining(['dive', 'carry']))
    equip(project, 'ocean-helmet')
    detach(project.works['thunder-arms']!, 'driveR')
    expect(capabilities(project).actions).toEqual(expect.arrayContaining(['propeller', 'fist']))
    expect(capabilities(project).actions).not.toContain('dive')
    expect(capabilities(project).actions).not.toContain('carry')
    expect(canRun('fly', 'carry')).toBe(false)
    expect(canRun('visor', 'dive')).toBe(false)
  })
  it('keeps base actions when replacing or removing the matching core', () => {
    const project = wear('flame-chest', 'ocean-helmet', 'flame-boots', 'flame-pack', 'thunder-arms')
    const work = project.works['flame-chest']!
    expect(capabilities(project).boosted).toEqual(['jump', 'fly'])
    equip(project, 'ocean-pack')
    expect(capabilities(project).actions).toEqual(expect.arrayContaining(['jump', 'carry', 'dive']))
    expect(capabilities(project).actions).not.toContain('hover')
    for (const theme of ['ocean', 'thunder'] as const) {
      const id = 'core-' + theme
      expect(attach(work, id, 'core')).toMatchObject({ ok: false, reason: 'occupied' })
      addPart(work, id, true)
      expect(capabilities(project).boosted).toEqual([])
      latch(work, id, 'L')
      latch(work, id, 'R')
      expect(capabilities(project).boosted).toEqual(theme === 'ocean' ? ['propeller', 'dive'] : ['carry'])
    }
    detach(work, 'core-thunder')
    expect(capabilities(project).actions).toEqual(expect.arrayContaining(['jump', 'carry', 'dive']))
    expect(capabilities(project).boosted).toEqual([])
  })
  it('checks all 9 core and 9 shoulder pairings, including the replace confirmation', () => {
    for (const body of themes)
      for (const variant of themes) {
        const work = newAssembly(preset(body, 'chest'), true)
        for (const socket of ['core', 'shoulders']) {
          const id = socket + '-' + variant
          expect(matches(preset(variant, 'chest'), id, work.id, socket)).toBe(true)
          if (variant === body) continue
          if (id === 'core-flame') {
            for (const p of ['base', 'gear', 'rotor', 'window', 'frame']) addPart(work, p)
          }
          const before = clone(work)
          expect(attach(work, id, socket)).toMatchObject({ reason: 'occupied' })
          expect(work).toEqual(before)
          addPart(work, id, true)
          expect(work.tray).toContain(socket + '-' + body)
          if (socket === 'core') {
            latch(work, id, 'L')
            latch(work, id, 'R')
          }
          expect(complete(work)).toBe(true)
        }
      }
  })
  it('enumerates 4096 distinct states, including 729 complete suits', () => {
    let full = 0
    const unique = new Set<string>()
    const presetWorks: Project['works'] = {}
    for (const id of Object.keys(catalog) as Preset[]) presetWorks[id] = newAssembly(id, true)
    for (let n = 0; n < 4096; n++) {
      const project = emptyProject()
      project.works = presetWorks
      slots.forEach((slot, i) => {
        const code = (n >> (i * 2)) & 3
        project.worn[slot] = code === 0 ? null : preset(themes[code - 1], slot)
      })
      unique.add(JSON.stringify(project.worn))
      const caps = capabilities(project)
      if (caps.full) full++
      expect(caps.full).toBe(Object.values(project.worn).every(Boolean))
      expect(caps.actions.includes('fly')).toBe(
        project.worn.pack === 'flame-pack' && project.worn.boots === 'flame-boots',
      )
      expect(caps.actions.includes('dive')).toBe(
        project.worn.pack === 'ocean-pack' && project.worn.helmet === 'ocean-helmet',
      )
      expect(caps.actions.includes('carry')).toBe(project.worn.arms === 'thunder-arms')
    }
    expect(unique.size).toBe(4096)
    expect(full).toBe(729)
  })
})
