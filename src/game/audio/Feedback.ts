import { Howl } from 'howler'
import type { Settings } from '../../services/save'
import type { Action } from '../equipment/capabilities'

const sounds: Record<string, [number, number]> = {
  click: [0, 225],
  snap: [1010, 538],
  servo: [2210, 1060],
  air: [7310, 980],
  power: [5380, 1770],
  jet: [7280, 1970],
  success: [9620, 803],
}
const voiceLines = {
  welcome: '欢迎回来，小小机甲师！',
  empty: '请选择你的装备。',
  helmet: '头盔安装完成！',
  missing: '这边还差一个卡扣！',
  help: '要我帮你装好吗？',
  power: '能量核心已启动！',
  random: '哇，这个搭配真酷！',
  ready: '机甲准备就绪！',
  count: '三、二、一，出发！',
}
export type Prompt = keyof typeof voiceLines

/** Short, cancellable effects. Speech stays on the device and never queues behind a stale cue. */
export class Feedback {
  private bank?: Howl
  private settings: Settings
  private spoken?: SpeechSynthesisUtterance
  private lastLine = -Infinity
  private last = new Map<string, number>()
  private activated = false
  private pending?: string
  private helmetTimer?: ReturnType<typeof setTimeout>
  private local?: SpeechSynthesisVoice
  onVoice?: (enabled: boolean) => void
  constructor(settings: Settings) {
    this.settings = { ...settings }
    document.addEventListener('visibilitychange', this.visibility)
    window.speechSynthesis?.addEventListener('voiceschanged', this.voices)
  }
  private visibility = () => {
    if (document.hidden) this.stop()
  }
  voices = () => {
    const inventory = window.speechSynthesis?.getVoices() || []
    this.local = inventory.find(
      (v) =>
        v.localService &&
        /^(zh([-_]?(CN|Hans))?|cmn)([-_]|$)/i.test(v.lang) &&
        !/(TW|HK|Hant|yue)/i.test(v.lang),
    )
    this.onVoice?.(!!this.local)
  }
  enable() {
    if (this.activated) return
    this.activated = true
    this.voices()
    this.bank = new Howl({ src: ['/audio/workshop.mp3'], sprite: sounds, volume: 0.52 })
    this.bank.once('load', () => {
      const name = this.pending
      this.pending = undefined
      if (name) this.play(name)
    })
  }
  configure(settings: Settings) {
    const prev = this.settings
    this.settings = { ...settings }
    if (!settings.sound) {
      this.pending = undefined
      this.bank?.stop()
    }
    if (settings.sound && !prev.sound) this.play('click')
    if (!settings.voice) this.silence()
    if (settings.voice && !prev.voice) this.say('welcome')
    if (settings.haptics && !prev.haptics) this.vibrate()
    if (!settings.haptics && prev.haptics) this.cancelHaptics()
  }
  play(name: string) {
    if (!this.bank || !this.settings.sound || document.hidden || !sounds[name]) return
    if (this.bank.state() !== 'loaded') {
      this.pending = name
      return
    }
    const id = this.bank.play(name)
    if (name === 'air') this.bank.rate(1.85, id)
    this.bank.volume(name === 'click' ? 0.32 : name === 'power' || name === 'jet' ? 0.38 : 0.56, id)
  }
  private vibrate() {
    if (this.settings.haptics && !document.hidden && navigator.userActivation?.hasBeenActive)
      navigator.vibrate?.(16)
  }
  private cancelHaptics() {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(0)
  }
  say(line: Prompt) {
    if (!this.local || !this.activated || !this.settings.voice || document.hidden) return
    const now = performance.now()
    if (now - this.lastLine < 2600 || now - (this.last.get(line) ?? -Infinity) < 11500) return
    this.silence()
    const speech = (this.spoken = new SpeechSynthesisUtterance(voiceLines[line]))
    speech.voice = this.local
    speech.lang = this.local.lang
    speech.rate = 0.98
    speech.pitch = 1.05
    speech.volume = 0.65
    speech.onend = speech.onerror = () => {
      if (this.spoken === speech) this.spoken = undefined
    }
    this.lastLine = now
    this.last.set(line, now)
    window.speechSynthesis.speak(speech)
  }
  private silence() {
    if (this.spoken) window.speechSynthesis?.cancel()
    this.spoken = undefined
  }
  equip(putOn: boolean, helmet: boolean) {
    clearTimeout(this.helmetTimer)
    this.play(putOn ? 'air' : 'servo')
    if (putOn)
      this.helmetTimer = setTimeout(() => {
        this.play('snap')
        this.vibrate()
        if (helmet) this.say('helmet')
      }, 1050)
  }
  effect(name: string) {
    if (name === 'missing' || name === 'help') {
      this.say(name)
      return
    }
    this.play(name)
    if (name === 'snap' || name === 'success') this.vibrate()
    if (name === 'power') this.say('power')
  }
  action(name: Action) {
    this.effect(
      ['fly', 'jump', 'hover', 'spray', 'freeze', 'dash'].includes(name)
        ? 'jet'
        : name === 'core'
          ? 'power'
          : 'servo',
    )
  }
  stop() {
    this.pending = undefined
    clearTimeout(this.helmetTimer)
    this.bank?.stop()
    this.silence()
    this.cancelHaptics()
  }
  dispose() {
    this.stop()
    this.bank?.unload()
    document.removeEventListener('visibilitychange', this.visibility)
    window.speechSynthesis?.removeEventListener('voiceschanged', this.voices)
  }
}
