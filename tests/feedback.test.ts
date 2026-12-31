import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Feedback } from '../src/game/audio/Feedback'
import type { Settings } from '../src/services/save'

const bank = vi.hoisted(() => ({
  state: vi.fn(() => 'loaded'),
  once: vi.fn(),
  play: vi.fn(),
  volume: vi.fn(),
  stop: vi.fn(),
  unload: vi.fn(),
  rate: vi.fn(),
}))
vi.mock('howler', () => ({
  Howl: class {
    constructor() {
      return bank
    }
  },
}))
const defaults: Settings = { sound: true, haptics: true, voice: true, quality: 'auto' }
let lab: Feedback
const local = { lang: 'zh-CN', localService: true }
const voices = [{ lang: 'zh-CN', localService: false }, { lang: 'zh-Hant-TW', localService: true }, local]
const speech = Object.assign(new EventTarget(), {
  getVoices: vi.fn(() => voices),
  speak: vi.fn(),
  cancel: vi.fn(),
})
const vibration = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }))
  vi.stubGlobal('window', { speechSynthesis: speech })
  vi.stubGlobal('navigator', { vibrate: vibration, userActivation: { hasBeenActive: true } })
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  )
  lab = new Feedback(defaults)
})
afterEach(() => {
  lab.dispose()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('limits repeated speech, prefers local Mandarin, and cancels the count on skip', () => {
  lab.say('ready')
  expect(speech.speak).not.toHaveBeenCalled()
  lab.enable()
  lab.say('missing')
  lab.say('help')
  vi.advanceTimersByTime(5000)
  lab.say('missing')
  expect(speech.speak).toHaveBeenCalledOnce()
  lab.say('count')
  expect(speech.speak).toHaveBeenLastCalledWith(
    expect.objectContaining({ voice: local, text: '三、二、一，出发！' }),
  )
  const count = speech.cancel.mock.calls.length
  lab.stop()
  expect(speech.cancel).toHaveBeenCalledTimes(count + 1)
  vi.advanceTimersByTime(12000)
  lab.say('missing')
  expect(speech.speak).toHaveBeenCalledTimes(3)
})
it('avoids network voices and stops a scheduled installation on hide', () => {
  speech.getVoices.mockReturnValueOnce(voices.slice(0, 2))
  lab.enable()
  lab.say('ready')
  expect(speech.speak).not.toHaveBeenCalled()
  lab.voices()
  lab.equip(true, true)
  Object.assign(document, { hidden: true })
  document.dispatchEvent(new Event('visibilitychange'))
  Object.assign(document, { hidden: false })
  vi.advanceTimersByTime(3000)
  expect(bank.play).not.toHaveBeenCalledWith('snap')
  expect(speech.speak).not.toHaveBeenCalled()
  lab.dispose()
  expect(bank.unload).toHaveBeenCalled()
})
it('operates the sound, voice and vibration switches independently', () => {
  lab.enable()
  lab.configure({ ...defaults, sound: false })
  lab.effect('power')
  lab.effect('snap')
  expect(bank.play).not.toHaveBeenCalled()
  expect(speech.speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: '能量核心已启动！' }))
  expect(vibration).toHaveBeenCalledWith(16)
  lab.configure({ ...defaults, voice: false, haptics: false })
  vi.advanceTimersByTime(3000)
  lab.equip(true, true)
  vi.advanceTimersByTime(1100)
  expect(bank.play).toHaveBeenCalledWith('snap')
  expect(speech.speak).toHaveBeenCalledOnce()
  expect(vibration).toHaveBeenLastCalledWith(0)
})

it('never replays a pending cue after a skipped intro finishes loading', () => {
  lab.enable()
  bank.state.mockReturnValueOnce('loading')
  lab.play('jet')
  lab.stop()
  bank.once.mock.calls[0][1]()
  expect(bank.play).not.toHaveBeenCalled()
})
