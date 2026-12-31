import { expect, test } from 'vitest'
import { QualityControl } from '../src/game/core/Quality'

test('automatic quality only samples activity, protects low memory and avoids oscillation', () => {
  const q = new QualityControl(true)
  expect(q.level).toBe('low')
  expect(q.rate).toBe(30)
  for (let i = 0; i < 180; i++) q.frame(1 / 30, false)
  expect(q.rate).toBe(12)
  for (let i = 0; i < 250; i++) q.frame(1 / 30, true)
  expect(q.level).toBe('standard')
  for (let i = 0; i < 100 && q.level !== 'low'; i++) q.frame(1 / 12, true)
  expect(q.level).toBe('low')
  for (let i = 0; i < 300; i++) q.frame(1 / 30, true)
  expect(q.level).toBe('low')
  q.change('high')
  for (let i = 0; i < 350; i++) q.frame(1 / 15, true)
  expect(q.level).toBe('high')
  expect(q.rate).toBe(60)
})
test('high refresh and slow frames affect the active automatic level', () => {
  const q = new QualityControl()
  for (let i = 0; i < 510; i++) q.frame(1 / 60, true)
  expect(q.level).toBe('high')
  for (let i = 0; i < 120; i++) q.frame(1 / 30, true)
  expect(q.level).toBe('standard')
  for (let i = 0; i < 300; i++) q.frame(0, false)
  expect(q.level).toBe('standard')
})
