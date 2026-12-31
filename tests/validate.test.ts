import { expect, it } from 'vitest'
import { createPinia } from 'pinia'
import { migrateCharacters } from '../src/services/save'
import { isGameSave } from '../src/services/validate'
import { useGame } from '../src/stores/game'
import { catalog, type Preset } from '../src/config/equipment'
import { clone, detach } from '../src/game/equipment/assembly'
import { paint } from '../src/game/equipment/coloring'

it('accepts every default preset, independent favorites and a partially disassembled support', async () => {
  const game = useGame(createPinia())
  expect(isGameSave(game.save)).toBe(true)
  for (const id of Object.keys(catalog) as Preset[]) game.wear(id)
  await game.collect()
  game.wear('flame-chest')
  game.edit((p) => detach(p.works['flame-chest']!, 'support'))
  game.load(game.save.favorites[0].project)
  expect(isGameSave(clone(game.save))).toBe(true)
})

it('retains a local factory color override without changing the other components', () => {
  const game = useGame(createPinia())
  game.wear('flame-helmet')
  paint(game.project, 'all', 'flame-helmet', '', '#7743da')
  paint(game.project, 'part', 'flame-helmet', 'shell')
  expect(game.work!.colors).toEqual({ coat: '#7743da', shell: '' })
  expect(isGameSave(clone(game.save))).toBe(true)
})

it('rejects invalid data before blank or incompatible saves can overwrite an original', () => {
  const game = useGame(createPinia())
  game.wear('flame-chest')
  const data = clone(game.save)
  for (const bad of [
    null,
    {},
    { version: 1 },
    { ...data, version: 2 },
    { ...data, recovery: {} },
    { ...data, settings: { voice: true } },
    { ...data, favorites: [{ project: 123 }] },
  ])
    expect(isGameSave(bad)).toBe(false)
  data.project.worn.chest = 'thunder-chest'
  expect(isGameSave(data)).toBe(false)
  data.project.worn.chest = 'flame-chest'
  data.project.works['flame-chest']!.locks['core-flame'] = ['not-a-latch']
  expect(isGameSave(data)).toBe(false)
})

it('旧作品、收藏和恢复备份只替换人物，保留装备、配色与拼装进度', async () => {
  const game = useGame(createPinia())
  game.wear('frost-pack')
  paint(game.project, 'all', 'frost-pack', '', '#7743da')
  await game.collect()
  game.wear('flame-chest')
  game.edit((p) => detach(p.works['flame-chest']!, 'support'))
  const expected = clone(game.save)
  expected.recovery = clone(expected.project)
  const save = clone(expected)
  save.project.character = 'lan'
  save.favorites[0].project.character = 'boy'
  Reflect.deleteProperty(save.recovery!, 'character')
  expect(isGameSave(save)).toBe(true)
  expect(migrateCharacters(save)).toBe(true)
  expect(save).toEqual(expected)
  expect(migrateCharacters(save)).toBe(false)
  save.favorites[0].project.character = 'unknown'
  expect(isGameSave(save)).toBe(false)
})
