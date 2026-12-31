import { names, partsFor, preset, part, type EquipmentDefinition } from './parts'
import imported from './library.json' with { type: 'json' }
import {
  slots,
  themes,
  sides,
  defaultCharacter,
  readLibrary,
  packRoot,
  checkRules,
  type Avatar,
  type Slot,
  type Theme,
  type Side,
  type Preset,
} from './content'
import { templateRules } from './abilities'
export { slots, themes, sides, slotName, type Slot, type Theme, type Side, type Preset } from './content'
export const themeName: Record<string, string> = {
  flame: '烈焰先锋',
  ocean: '深海鲨鱼',
  thunder: '雷霆工程师',
}
export const themeColors: Record<Theme, [string, string]> = {
  flame: ['#ff7314', '#22e5ff'],
  ocean: ['#137aea', '#58fbff'],
  thunder: ['#ffbc09', '#ffdd52'],
}
export const swatches = [
  '#ff7314',
  '#f33936',
  '#ffbd09',
  '#83d43a',
  '#00bea0',
  '#26e6ff',
  '#137aea',
  '#7743da',
  '#ff6aa4',
  '#f6f8ff',
  '#9dacc0',
  '#1c2f49',
]
export { coreName, turbineParts, preset, type PartDefinition, type EquipmentDefinition } from './parts'

export const catalog = Object.fromEntries(
  themes.flatMap((theme) =>
    slots.map((slot) => {
      const id = preset(theme, slot)
      const equipment: EquipmentDefinition = {
        id,
        theme,
        slot,
        name: names[theme][slot],
        template: theme,
        rules: templateRules(theme, slot),
        parts: partsFor(theme, slot),
        model: `/models/equipment/${theme}/${slot}.glb`,
        thumbnail: `/icons/${id}.webp`,
      }
      return [id, equipment]
    }),
  ),
) as Record<Preset, EquipmentDefinition>

export { defaultCharacter }
export interface Character extends Avatar {
  id: string
  name: string
  model: string
  thumbnail: string
}
export const characters: Record<string, Character> = {}
export const suits: string[] = [...themes]
export function character(id?: string) {
  const key = id ?? defaultCharacter
  if (!Object.hasOwn(characters, key)) throw new Error('未知角色 ' + key)
  return characters[key]
}
export function chassis(item: EquipmentDefinition) {
  return item.slot === 'chest' && !!item.template
}
export function registerPacks(raw: unknown) {
  const definitions: EquipmentDefinition[] = []
  const pilots: Character[] = []
  const packs = readLibrary(raw)
  for (const pack of packs) {
    const { id, name } = pack
    if (Object.hasOwn(themeName, id) || Object.hasOwn(characters, id)) throw new Error('重复模型 ' + id)
    const path = packRoot(id)
    if (pack.kind === 'character') {
      pilots.push({
        ...pack.avatar,
        id,
        name,
        model: path + 'character.glb',
        thumbnail: path + 'character.webp',
      })
      continue
    }
    for (const item of pack.items) {
      const { slot, template } = item
      const parts = template
        ? partsFor(template, slot)
        : (item.parts?.map((p) => part(p.id, p.name, p)) ?? [part('unit', item.name)])
      const rules = item.rules ?? (template ? templateRules(template, slot) : [])
      checkRules(
        rules,
        parts.map((p) => p.id),
        item.name,
      )
      const key = preset(id, slot)
      definitions.push({
        ...item,
        id: key,
        theme: id,
        parts,
        rules,
        imported: true,
        model: path + slot + '.glb',
        thumbnail: path + slot + '.webp',
      })
    }
  }
  for (const p of pilots) characters[p.id] = p
  for (const p of packs)
    if (p.kind !== 'character') {
      themeName[p.id] = p.name
      if (p.kind === 'suit') suits.push(p.id)
    }
  for (const eq of definitions) catalog[eq.id] = eq
}
registerPacks(imported)
export const choicesFor = (slot: Slot) => Object.values(catalog).filter((item) => item.slot === slot)
export const isTemplate = (id: Preset, theme: Theme, slot: Slot) =>
  catalog[id].slot === slot && catalog[id].template === theme

export function pieceImage(item: EquipmentDefinition, key: string) {
  if (key === 'unit') return item.thumbnail
  const part = item.parts.find((p) => p.id === key)
  if (item.imported && !part?.bench && (!part?.variant || part.variant === item.template))
    return packRoot(item.theme) + item.slot + '-' + key + '.webp'
  const source = part?.bench ? 'flame-chest' : part?.variant ? preset(part.variant, 'chest') : item.id
  return '/icons/parts/' + source + '-' + key + '.webp'
}
