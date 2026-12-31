import { createPinia } from 'pinia'
import { expect, test } from 'vitest'
import { usePreview } from '../src/stores/preview'

test('the turbine can only run when the model is ready', () => {
  const state = usePreview(createPinia())
  state.toggle()
  expect(state.active).toBe(false)
  state.ready = true
  state.toggle()
  expect(state.active).toBe(true)
  state.toggle()
  expect(state.active).toBe(false)
})
