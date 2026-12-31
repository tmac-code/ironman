import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  catalog,
  preset,
  slots,
  choicesFor,
  characters,
  defaultCharacter,
  suits,
  type Preset,
  type Slot,
} from '../config/equipment'
import { clone, current, emptyProject, equip, newAssembly, type Project } from '../game/equipment/assembly'
import { capabilities, type Action } from '../game/equipment/capabilities'
import { readSave, writeSave, type GameSave } from '../services/save'

export type Mode = 'home' | 'bench' | 'transform' | 'trial'
export type Panel =
  | 'library'
  | 'settings'
  | 'colors'
  | 'gallery'
  | 'loose'
  | 'reset'
  | 'replace'
  | 'clear'
  | 'download'
  | 'help'
  | null

function initialState(): GameSave {
  return {
    version: 1,
    project: emptyProject(),
    slot: 'helmet',
    bench: false,
    recovery: null,
    selection: {
      helmet: 'flame',
      chest: 'flame',
      arms: 'flame',
      legs: 'flame',
      boots: 'flame',
      pack: 'flame',
    },
    settings: { sound: true, voice: true, haptics: true, quality: 'auto' },
    favorites: [],
  }
}

export const useGame = defineStore('game', () => {
  const save = ref<GameSave>(initialState())
  const prior = ref<Project | null>(null)
  const mode = ref<Mode>('home')
  const panel = ref<Panel>(null)
  const action = ref<Action | null>(null)
  const ready = ref(false)
  const busy = ref(false)
  const failed = ref(false)
  const temporary = ref(false)
  const message = ref('')
  const project = computed(() => save.value.project)
  const slot = computed(() => save.value.slot)
  const selection = computed(() => preset(save.value.selection[slot.value], slot.value))
  const work = computed(() => current(project.value, slot.value))
  const caps = computed(() => capabilities(project.value))
  const settings = computed(() => save.value.settings)
  let timer: ReturnType<typeof setTimeout>
  let pending = Promise.resolve()
  const readFailed = ref(false)
  let protectedSave: GameSave | undefined

  function notify(text: string, ms = 2400) {
    clearTimeout(timer)
    message.value = text
    timer = setTimeout(() => {
      message.value = ''
    }, ms)
  }
  function persist() {
    if (temporary.value || readFailed.value || !ready.value) return pending
    const snapshot = clone(save.value)
    pending = pending
      .then(() => writeSave(snapshot))
      .then(
        () => {
          failed.value = false
        },
        () => {
          failed.value = true
        },
      )
    return pending
  }
  async function restore() {
    try {
      const data = await readSave()
      if (data) save.value = data
      readFailed.value = false
      failed.value = false
      mode.value = save.value.bench && work.value ? 'bench' : 'home'
    } catch {
      readFailed.value = true
      failed.value = true
    }
  }
  async function retry() {
    if (busy.value || !ready.value || temporary.value) return
    let recovered = false
    if (readFailed.value) {
      busy.value = true
      try {
        const data = await readSave()
        if (data) {
          // The first read failed. Never discard edits made while it was
          // unavailable, or replace an older project without a recovery copy.
          if (!Object.keys(project.value.works).length && !save.value.favorites.length) {
            location.reload()
            return
          }
          const favorites = data.favorites
          if (data.recovery) favorites.push({ name: '先前备份', project: data.recovery, created: Date.now() })
          for (const item of save.value.favorites) {
            item.name = '机甲 ' + (favorites.length + 1)
            favorites.push(item)
          }
          save.value.favorites = favorites
          save.value.recovery = data.project
          recovered = true
        }
        readFailed.value = false
      } catch {
        notify('仍然读不到存档，作品留在本页')
        return
      } finally {
        busy.value = false
      }
    }
    await persist()
    if (!failed.value) notify(recovered ? '已保存，原作品可从收藏恢复' : '作品已保存')
  }
  function temporarySession(available: (id: Preset) => boolean, fallbackCharacter = false) {
    if (temporary.value) return
    protectedSave = clone(save.value)
    temporary.value = true
    if (fallbackCharacter) project.value.character = defaultCharacter
    prior.value = null
    for (const slot of slots) {
      const id = project.value.worn[slot]
      if (id && !available(id)) project.value.worn[slot] = null
    }
    view('home')
  }
  function recover() {
    if (!protectedSave) return
    save.value = protectedSave
    protectedSave = undefined
    prior.value = null
    temporary.value = false
    view(save.value.bench && work.value ? 'bench' : 'home')
  }
  function view(next: Mode) {
    mode.value = next
    action.value = null
    panel.value = null
    save.value.bench = next === 'bench'
    void persist()
  }
  function select(next: Slot, theme?: string) {
    save.value.slot = next
    if (theme) save.value.selection[next] = theme
    else void persist()
  }

  /** Commit a whole operation at once. Cancelled/no-op edits preserve the undo point. */
  function edit(change: (draft: Project) => void) {
    const before = project.value
    const next = clone(before)
    change(next)
    if (JSON.stringify(before) === JSON.stringify(next)) return false
    prior.value = before
    save.value.project = next
    void persist()
    return true
  }
  function undo() {
    if (!prior.value) return false
    save.value.project = prior.value
    prior.value = null
    for (const key of slots) {
      const id = project.value.worn[key]
      if (id) save.value.selection[key] = catalog[id].theme
    }
    if (mode.value === 'bench' && !work.value) view('home')
    void persist()
    return true
  }
  function wear(id: Preset, manual = false) {
    const item = catalog[id]
    select(item.slot, item.theme)
    edit((d) => equip(d, id, manual))
    if (manual) view('bench')
  }
  function switchCharacter(id: string) {
    if (!Object.hasOwn(characters, id)) return false
    const changed = edit((d) => {
      d.character = id
    })
    panel.value = null
    return changed
  }
  function wearSuit(theme: string) {
    if (!suits.includes(theme)) return false
    const changed = edit((d) => {
      for (const key of slots) {
        const id = preset(theme, key)
        if (d.worn[key] !== id) equip(d, id)
        save.value.selection[key] = theme
      }
    })
    panel.value = null
    return changed
  }
  function randomize(available: (id: Preset) => boolean) {
    return edit((d) => {
      for (const key of slots) {
        const choices = choicesFor(key)
          .map((item) => item.id)
          .filter(available)
        if (!choices.length) continue
        const id = choices[Math.floor(Math.random() * choices.length)]
        if (d.worn[key] !== id) equip(d, id)
        save.value.selection[key] = catalog[id].theme
      }
    })
  }
  function removeAll() {
    edit((d) => {
      d.worn = emptyProject().worn
    })
    view('home')
  }
  function resetItem(id: Preset) {
    edit((d) => {
      d.works[id] = newAssembly(id, true)
    })
    panel.value = null
  }
  function collect() {
    if (temporary.value) return pending
    const item = {
      project: clone(project.value),
      created: Date.now(),
      name: '机甲 ' + (save.value.favorites.length + 1),
    }
    save.value.favorites.unshift(item)
    return persist()
  }
  function load(snapshot: Project) {
    if (temporary.value) return
    save.value.recovery = clone(project.value)
    edit((d) => Object.assign(d, clone(snapshot)))
    if (!snapshot.worn[slot.value]) save.value.slot = slots.find((key) => snapshot.worn[key]) ?? 'helmet'
    for (const key of slots) {
      const id = project.value.worn[key]
      if (id) save.value.selection[key] = catalog[id].theme
    }
    view('home')
  }
  return {
    save,
    prior,
    mode,
    panel,
    action,
    ready,
    busy,
    failed,
    readFailed,
    temporary,
    message,
    project,
    slot,
    selection,
    work,
    caps,
    settings,
    notify,
    persist,
    restore,
    retry,
    view,
    select,
    edit,
    undo,
    wear,
    randomize,
    switchCharacter,
    wearSuit,
    removeAll,
    resetItem,
    collect,
    load,
    temporarySession,
    recover,
  }
})
