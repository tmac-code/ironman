import { createPinia } from 'pinia'
import { expect, test } from 'vitest'
import { useGame } from '../src/stores/game'
import { clone, detach } from '../src/game/equipment/assembly'

test('a multi-part removal and its locks and colors have a single undo point', () => {
  const game = useGame(createPinia())
  game.wear('flame-chest')
  game.edit((draft) => {
    draft.works['flame-chest']!.colors.support = '#ff0011'
  })
  const original = clone(game.project)
  game.edit((draft) => detach(draft.works['flame-chest']!, 'support'))
  expect(game.caps.actions).not.toContain('core')
  expect(game.edit(() => {})).toBe(false)
  expect(game.undo()).toBe(true)
  expect(game.project).toEqual(original)
  expect(game.undo()).toBe(false)
})
test('randomize and strip restore the entire outfit', () => {
  const game = useGame(createPinia())
  game.wear('thunder-arms')
  const original = clone(game.project)
  game.randomize((id) => id.startsWith('flame-') && !id.endsWith('-arms'))
  expect(game.project.worn.arms).toBe('thunder-arms')
  expect(game.caps.actions).toContain('fly')
  game.undo()
  expect(game.project).toEqual(original)
  game.removeAll()
  expect(game.caps.mode).toBe('empty')
  game.undo()
  expect(game.project).toEqual(original)
})
test('load creates an independent working copy and preserves the previous project', async () => {
  const game = useGame(createPinia())
  game.wear('flame-helmet')
  const original = clone(game.project)
  await game.collect()
  game.wear('thunder-helmet')
  const second = clone(game.project)
  game.load(game.save.favorites[0].project)
  game.edit((d) => detach(d.works['flame-helmet']!, 'visor'))
  expect(game.save.favorites[0].project).toEqual(original)
  expect(game.save.recovery).toEqual(second)
  game.load(game.save.recovery!)
  expect(game.project).toEqual(second)
})
