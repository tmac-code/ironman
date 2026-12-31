import {
  catalog,
  chassis,
  defaultCharacter,
  isTemplate,
  slots,
  turbineParts,
  type PartDefinition,
  type Preset,
  type Slot,
  type Theme,
} from '../../config/equipment'

export interface AssemblyState {
  id: Preset
  attached: string[]
  locks: Record<string, string[]>
  tray: string[]
  colors: Record<string, string>
  step: string
  core: Theme
  shoulders: Theme
}
export type LoadoutState = Record<Slot, Preset | null>
export interface Project {
  character: string
  worn: LoadoutState
  works: Partial<Record<Preset, AssemblyState>>
}
export const clone = <T>(item: T): T => JSON.parse(JSON.stringify(item))
export const emptyProject = (): Project => ({
  character: defaultCharacter,
  worn: { helmet: null, chest: null, arms: null, legs: null, boots: null, pack: null },
  works: {},
})

export function definition(work: AssemblyState, id: string) {
  return catalog[work.id].parts.find((part) => part.id === id)
}
export function current(project: Project, slot: Slot) {
  const id = project.worn[slot]
  return id ? project.works[id] : undefined
}

export function steps(work: AssemblyState) {
  return catalog[work.id].parts.filter((p) => {
    if (p.bench) return work.core === 'flame'
    if (p.socket === 'core') return p.variant === work.core
    if (p.socket === 'shoulders') return p.variant === work.shoulders
    return true
  })
}
export function missingLocks(work: AssemblyState, id: string) {
  const part = definition(work, id)
  return (part?.locks ?? []).filter((key) => !work.locks[id]?.includes(key))
}

/** Detached subassemblies keep their internal links, but cannot power a suit. */
export function connected(work: AssemblyState | undefined, id: string, powered = true): boolean {
  if (!work || !work.attached.includes(id)) return false
  const part = definition(work, id)
  if (!part || (powered && missingLocks(work, id).length)) return false
  if (id === 'core-flame' && !connected(work, 'frame')) return false
  return !part.parent || connected(work, part.parent, powered)
}

export function looseLocks(project: Project) {
  return slots.flatMap((slot) => {
    const work = current(project, slot)
    if (!work) return []
    return catalog[work.id].parts.flatMap((p) => {
      if (!p.locks || !connected(work, p.id, false)) return []
      return missingLocks(work, p.id).map((side) => ({ preset: work.id, part: p.id, side }))
    })
  })
}
export function complete(work?: AssemblyState): boolean {
  if (!work) return false
  const required = catalog[work.id].parts.filter((p) => !p.optional && !p.bench && p.socket !== 'core')
  if (chassis(catalog[work.id]) && !installedCore(work)) return false
  return required.every((p) => connected(work, p.id))
}

export function installedCore(work?: AssemblyState) {
  if (!work) return
  return catalog[work.id].parts.find((p) => p.socket === 'core' && connected(work, p.id))?.variant
}
export function nextStep(work: AssemblyState) {
  return steps(work).find((p) => !p.optional && !connected(work, p.id))
}

export function newAssembly(id: Preset, ready = false): AssemblyState {
  const theme = catalog[id].template ?? 'flame'
  const work: AssemblyState = {
    id,
    attached: [],
    locks: {},
    tray: [],
    colors: {},
    step: '',
    core: theme,
    shoulders: theme,
  }
  if (ready) assist(work, true)
  work.step = nextStep(work)?.id ?? steps(work)[0].id
  return work
}

export function equip(project: Project, id: Preset, manual = false) {
  const slot = catalog[id].slot
  if (!manual && project.worn[slot] === id) {
    project.worn[slot] = null
    return
  }
  project.works[id] ??= newAssembly(id, !manual || catalog[id].parts.length === 1)
  project.worn[slot] = id
}

export function matches(source: Preset, partId: string, target: Preset, socket: string) {
  const part = catalog[source].parts.find((p) => p.id === partId)
  if (!part || part.socket !== socket) return false
  if (source === target) return true
  return chassis(catalog[source]) && chassis(catalog[target]) && (socket === 'core' || socket === 'shoulders')
}

export type FitResult =
  { ok: true } | { ok: false; reason: 'missing' | 'wrong' | 'occupied' | 'attached'; part?: string }
export function checkFit(work: AssemblyState, part: PartDefinition, socket: string): FitResult {
  if (!matches(work.id, part.id, work.id, socket)) return { ok: false, reason: 'wrong' }
  if (work.attached.includes(part.id)) return { ok: false, reason: 'attached' }
  if (part.parent && !connected(work, part.parent)) return { ok: false, reason: 'missing', part: part.parent }
  if (part.bench && !connected(work, 'support')) return { ok: false, reason: 'missing', part: 'support' }
  if (part.id === 'core-flame' && !connected(work, 'frame')) {
    return { ok: false, reason: 'missing', part: turbineParts.find((p) => !connected(work, p.id))?.id }
  }
  const old = work.attached.find((id) => definition(work, id)?.socket === part.socket)
  return old ? { ok: false, reason: 'occupied', part: old } : { ok: true }
}

export function detach(work: AssemblyState, id: string): boolean {
  const part = definition(work, id)
  if (!part || !work.attached.includes(id)) return false
  // An opened cartridge cannot remain in the chest socket.
  if (part.bench && work.attached.includes('core-flame')) detach(work, 'core-flame')
  work.attached = work.attached.filter((key) => key !== id)
  delete work.locks[id]
  work.tray.push(id)
  work.step = id
  return true
}

export function attach(work: AssemblyState, id: string, socket: string, replace = false): FitResult {
  const part = definition(work, id)
  if (!part) return { ok: false, reason: 'wrong' }
  const fit = checkFit(work, part, socket)
  if (!fit.ok) {
    if (!replace || fit.reason !== 'occupied' || !fit.part) return fit
    detach(work, fit.part)
  }
  work.attached.push(id)
  work.tray = work.tray.filter((key) => key !== id)
  if (part.socket === 'core') work.core = part.variant!
  if (part.socket === 'shoulders') work.shoulders = part.variant!
  work.step = nextStep(work)?.id ?? id
  return { ok: true }
}

export function latch(work: AssemblyState, id: string, side: string) {
  if (!connected(work, id, false) || !missingLocks(work, id).includes(side)) return false
  ;(work.locks[id] ??= []).push(side)
  work.step = nextStep(work)?.id ?? id
  return true
}

/** Use the same validation as hand assembly. Leave optional pieces as edited. */
export function assist(work: AssemblyState, includeOptional = false) {
  for (const p of steps(work)) {
    if (p.optional && !includeOptional) continue
    if (!work.attached.includes(p.id)) attach(work, p.id, p.socket)
    for (const side of missingLocks(work, p.id)) latch(work, p.id, side)
  }
}

/** The bench and the trial use the same locked path to a functional module. */
export function localControl(work: AssemblyState, id: string) {
  const item = catalog[work.id]
  const part = definition(work, id)
  let target = id
  if (chassis(item)) target = 'core-' + work.core
  if (isTemplate(work.id, 'ocean', 'pack')) target = 'guard'
  if (isTemplate(work.id, 'thunder', 'arms')) target = 'fist' + part?.side
  if (isTemplate(work.id, 'flame', 'helmet') && id === 'shell') target = 'visor'
  if (isTemplate(work.id, 'flame', 'pack') && ['control', 'mount'].includes(id)) {
    target = connected(work, 'railR') ? 'railR' : 'railL'
  }
  const locks = connected(work, target, false) ? missingLocks(work, target) : []
  return { target, locks, allowed: connected(work, id) && connected(work, target) }
}
