import { isGameSave } from './validate'
import { openDB } from 'idb'
import type { Project } from '../game/equipment/assembly'
import { defaultCharacter, type Slot } from '../config/equipment'
import { retiredCharacters } from '../config/content'

export type Quality = 'auto' | 'low' | 'standard' | 'high'
export interface Settings {
  sound: boolean
  voice: boolean
  haptics: boolean
  quality: Quality
}
export interface Collection {
  name: string
  project: Project
  created: number
}
export interface GameSave {
  version: 1
  project: Project
  slot: Slot
  selection: Record<Slot, string>
  bench: boolean
  settings: Settings
  favorites: Collection[]
  recovery: Project | null
}

async function db() {
  return openDB('little-mech-builder', 1, {
    upgrade(database) {
      database.createObjectStore('workshop')
    },
  })
}

export function migrateCharacters(save: GameSave) {
  let changed = false
  for (const project of [save.project, save.recovery, ...save.favorites.map((f) => f.project)]) {
    if (project && (project.character === undefined || retiredCharacters.has(project.character))) {
      project.character = defaultCharacter
      changed = true
    }
  }
  return changed
}

export async function readSave(): Promise<GameSave | undefined> {
  const database = await db()
  try {
    // Migrate only a validated snapshot, atomically with the read from IndexedDB.
    const tx = database.transaction('workshop', 'readwrite')
    const save: unknown = await tx.store.get('current')
    if (save !== undefined && !isGameSave(save)) throw new Error('存档不完整或版本不兼容')
    if (save && migrateCharacters(save)) await Promise.all([tx.store.put(save, 'current'), tx.done])
    return save
  } finally {
    database.close()
  }
}
export async function writeSave(snapshot: GameSave) {
  const database = await db()
  try {
    await database.put('workshop', snapshot, 'current')
  } finally {
    database.close()
  }
}
