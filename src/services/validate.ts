import { catalog, characters, preset, slots, themes, type Preset } from '../config/equipment'
import { retiredCharacters } from '../config/content'
import type { Project } from '../game/equipment/assembly'
import type { GameSave } from './save'

const record = (obj: unknown): obj is Record<string, unknown> =>
  obj !== null && typeof obj === 'object' && !Array.isArray(obj)

function isProject(value: unknown): value is Project {
  if (!record(value) || !record(value.works) || !record(value.worn)) return false
  if (
    value.character !== undefined &&
    (typeof value.character !== 'string' ||
      (!Object.hasOwn(characters, value.character) && !retiredCharacters.has(value.character)))
  )
    return false
  const { works, worn } = value
  for (const [key, w] of Object.entries(works)) {
    const item = catalog[key as Preset]
    if (!Object.hasOwn(catalog, key) || !record(w) || w.id !== key) return false
    if (!themes.some((t) => t === w.core) || !themes.some((t) => t === w.shoulders)) return false
    const part = (name: unknown) => item.parts.find((p) => p.id === name)
    if (!part(w.step) || !record(w.colors) || !record(w.locks)) return false
    for (const [id, color] of Object.entries(w.colors)) {
      if (!part(id) && id !== 'coat' && id !== 'light') return false
      if (typeof color !== 'string' || (color !== '' && !/^#[a-f0-9]{6}$/i.test(color))) return false
    }
    if (!Array.isArray(w.attached) || !Array.isArray(w.tray)) return false
    const all = [...w.attached, ...w.tray]
    if (new Set(all).size !== all.length || !all.every(part)) return false
    const sockets = w.attached.map((id) => part(id)!.socket)
    if (new Set(sockets).size !== sockets.length) return false
    for (const [id, latched] of Object.entries(w.locks)) {
      if (
        !Array.isArray(latched) ||
        !w.attached.includes(id) ||
        !latched.every((side) => part(id)?.locks?.includes(side))
      )
        return false
    }
  }
  return slots.every((s) => {
    const key = worn[s]
    return (
      key === null ||
      (typeof key === 'string' && Object.hasOwn(works, key) && catalog[key as Preset]?.slot === s)
    )
  })
}

/** Refuse to replace an unknown or truncated save with a fresh game. */
export function isGameSave(value: unknown): value is GameSave {
  if (!record(value) || value.version !== 1 || !isProject(value.project) || typeof value.bench !== 'boolean')
    return false
  const { settings, selection, favorites } = value
  if (!record(settings) || !record(selection) || !Array.isArray(favorites)) return false
  if (
    !['sound', 'voice', 'haptics'].every((k) => typeof settings[k] === 'boolean') ||
    !['auto', 'low', 'standard', 'high'].some((q) => q === settings.quality)
  )
    return false
  if (
    !slots.some((s) => s === value.slot) ||
    !slots.every((s) => typeof selection[s] === 'string' && Object.hasOwn(catalog, preset(selection[s], s)))
  )
    return false
  if (value.recovery !== null && !isProject(value.recovery)) return false
  return favorites.every(
    (f) => record(f) && typeof f.name === 'string' && Number.isFinite(f.created) && isProject(f.project),
  )
}
