import { expect, test } from 'vitest'
import { createPinia } from 'pinia'
import { catalog, preset, sides, themes, type Preset } from '../src/config/equipment'
import {
  assist,
  attach,
  clone,
  connected,
  current,
  definition,
  detach,
  emptyProject,
  equip,
  latch,
  localControl,
  newAssembly,
  steps,
} from '../src/game/equipment/assembly'
import { paint } from '../src/game/equipment/coloring'
import { capabilities, type Action } from '../src/game/equipment/capabilities'
import { useGame } from '../src/stores/game'

export const matrix: Record<Preset, Action[]> = {
  'flame-helmet': ['visor', 'earL', 'earR'],
  'flame-chest': ['core'],
  'flame-arms': ['fist', 'grab', 'pump'],
  'flame-legs': ['bend'],
  'flame-boots': ['toe', 'jump'],
  'flame-pack': ['rail', 'nozzle', 'hover'],
  'ocean-helmet': ['visor'],
  'ocean-chest': ['core'],
  'ocean-arms': ['spray'],
  'ocean-legs': ['fins'],
  'ocean-boots': ['kick'],
  'ocean-pack': ['propeller'],
  'thunder-helmet': ['lamp'],
  'thunder-chest': ['core'],
  'thunder-arms': ['fist', 'carry'],
  'thunder-legs': ['squat'],
  'thunder-boots': ['brace'],
  'thunder-pack': ['claw'],
}

for (const id of Object.keys(matrix) as Preset[]) {
  test(id + ' supports independent mounting, editing and automatic completion', () => {
    const project = emptyProject()
    const slot = catalog[id].slot
    equip(project, id)
    const w = current(project, slot)!
    expect(new Set(capabilities(project).actions)).toEqual(new Set(matrix[id]))
    paint(project, 'item', id, '', '#137aea')
    paint(project, 'light', id, '', '#f33936')
    expect(w.colors).toEqual({ coat: '#137aea', light: '#f33936' })
    for (const part of steps(w)) {
      const snapshot = clone(w)
      paint(project, 'part', id, part.id, '#00bea0')
      expect(detach(w, part.id)).toBe(true)
      expect(w.tray).toEqual(part.bench ? ['core-flame', part.id] : [part.id])
      expect(connected(w, part.id)).toBe(false)
      expect(w.colors[part.id]).toBe('#00bea0')
      expect(attach(w, part.id, part.socket)).toEqual({ ok: true })
      for (const key of part.locks ?? []) latch(w, part.id, key)
      Object.assign(w, snapshot)
    }
    const progress = clone(w)
    equip(project, id)
    expect(current(project, slot)).toBeUndefined()
    expect(capabilities(project).mode).toBe('empty')
    equip(project, id)
    expect(current(project, slot)).toEqual(progress)
    const manual = newAssembly(id)
    const first = steps(manual)[0]
    attach(manual, first.id, first.socket)
    manual.colors[first.id] = '#00bea0'
    assist(manual)
    expect(manual.colors[first.id]).toBe('#00bea0')
    for (const part of steps(manual)) {
      expect(connected(manual, part.id)).toBe(!part.optional)
    }
    project.works[id] = manual
    const required = matrix[id].filter((a) => a !== 'earL' && a !== 'earR')
    expect(new Set(capabilities(project).actions)).toEqual(new Set(required))
    paint(project, 'all', id, '')
    expect(manual.colors).toEqual({})
  })
}

test('the local test button cannot bypass a loose functional assembly', () => {
  for (const [id, lock] of [
    ['flame-chest', 'core-flame'],
    ['thunder-arms', 'fistL'],
    ['ocean-pack', 'guard'],
  ] as const) {
    const w = newAssembly(id, true)
    w.locks[lock] = []
    for (const piece of steps(w)) {
      if (id === 'thunder-arms' && piece.side === 'R') continue
      expect(localControl(w, piece.id).allowed).toBe(false)
    }
  }
})

test('a neighboring preset in every slot preserves the customized work left on the tray', () => {
  for (const { id, slot, theme } of Object.values(catalog)) {
    const project = emptyProject()
    equip(project, id)
    const original = current(project, slot)!
    const part = steps(original)[0]
    paint(project, 'part', id, part.id, '#22e5ff')
    expect(detach(original, part.id)).toBe(true)
    const snapshot = clone(original)
    for (const otherTheme of themes) {
      if (otherTheme === theme) continue
      const other = preset(otherTheme, slot)
      equip(project, other)
      expect(current(project, slot)).toEqual(newAssembly(other, true))
      equip(project, id)
      expect(current(project, slot)).toEqual(snapshot)
    }
  }
})

test('the arm completes either missing side without replacing an assembled or painted half', () => {
  for (const id of ['flame-pack', 'flame-arms', 'thunder-arms'] as const) {
    for (const existing of sides) {
      const assembly = newAssembly(id)
      const all = steps(assembly)
      for (const part of all.filter((p) => !p.side || p.side === existing)) {
        expect(attach(assembly, part.id, part.socket)).toEqual({ ok: true })
        for (const key of part.locks ?? []) expect(latch(assembly, part.id, key)).toBe(true)
        assembly.colors[part.id] = '#137aea'
      }
      const old = clone(assembly)
      expect(all.some((p) => !connected(assembly, p.id))).toBe(true)
      assist(assembly)
      expect(all.every((p) => connected(assembly, p.id))).toBe(true)
      expect(assembly.attached.slice(0, old.attached.length)).toEqual(old.attached)
      expect(assembly.colors).toEqual(old.colors)
      expect(assembly.locks).toMatchObject(old.locks)
      const ready = clone(assembly)
      assist(assembly)
      expect(assembly).toEqual(ready)
    }
  }
  const helmet = newAssembly('flame-helmet', true)
  detach(helmet, 'earL')
  assist(helmet)
  expect(connected(helmet, 'earL')).toBe(false)
  expect(connected(helmet, 'earR')).toBe(true)
})
test('bulk coloring and single-item reset only touch their intended presets', () => {
  const game = useGame(createPinia())
  game.wear('ocean-helmet')
  game.wear('flame-helmet')
  game.wear('thunder-arms')
  game.edit((p) => paint(p, 'all', 'flame-helmet', '', '#137aea'))
  expect(game.project.works['ocean-helmet']?.colors).toEqual({})
  expect(game.project.works['thunder-arms']?.colors).toEqual({ coat: '#137aea' })
  const before = clone(game.project)
  game.resetItem('flame-helmet')
  expect(game.project.works['flame-helmet']?.colors).toEqual({})
  expect(game.project.works['thunder-arms']).toEqual(before.works['thunder-arms'])
  game.undo()
  expect(game.project).toEqual(before)
})
test('a temporary session cannot overwrite a saved work or collection', async () => {
  const game = useGame(createPinia())
  game.wear('ocean-helmet')
  game.wear('thunder-arms', true)
  game.edit((p) => paint(p, 'all', 'thunder-arms', '', '#137aea'))
  await game.collect()
  const before = clone(game.save)
  game.temporarySession(() => false)
  game.wear('flame-helmet')
  await game.collect()
  game.load(before.project)
  expect(game.mode).toBe('home')
  expect(game.save.favorites).toEqual(before.favorites)
  expect(game.project.worn.helmet).toBe('flame-helmet')
  game.recover()
  expect(game.save).toEqual(before)
  expect(game.mode).toBe('bench')
})
