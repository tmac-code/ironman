import {
  sides,
  themes,
  type Slot,
  type Theme,
  type Preset,
  type Rule,
  type Driver,
  type Component,
} from './content.ts'
export const coreName: Record<Theme, string> = {
  flame: '闪电核心',
  ocean: '海洋核心',
  thunder: '齿轮核心',
}
export const names: Record<Theme, Record<Slot, string>> = {
  flame: {
    helmet: '焰猫头盔',
    chest: '闪电涡轮胸甲',
    arms: '液压重装臂',
    legs: '涡轮喷射腿甲',
    boots: '双涡轮喷射战靴',
    pack: '双筒喷射背包',
  },
  ocean: {
    helmet: '鲨鱼头盔',
    chest: '海洋核心胸甲',
    arms: '水流手套',
    legs: '鱼鳍腿甲',
    boots: '潜水战靴',
    pack: '水下推进器',
  },
  thunder: {
    helmet: '工程头盔',
    chest: '齿轮核心胸甲',
    arms: '重型机械拳',
    legs: '液压腿甲',
    boots: '重力战靴',
    pack: '机械辅助臂',
  },
}

export interface PartDefinition extends Component {
  socket: string
  variant?: Theme
  bench?: boolean
}

export interface EquipmentDefinition {
  id: Preset
  slot: Slot
  theme: string
  template?: Theme
  rules: Rule[]
  drivers?: Driver[]
  paint?: string[]
  light?: string
  covers?: ('hair' | 'palmL' | 'palmR')[]
  imported?: boolean
  name: string
  model: string
  thumbnail: string
  parts: PartDefinition[]
}

export function preset(theme: string, slot: Slot): Preset {
  return `${theme}-${slot}`
}

export function part(id: string, name: string, options: Partial<PartDefinition> = {}): PartDefinition {
  return { id, name, socket: id, ...options }
}
function pair(id: string, name: string, options: Partial<PartDefinition> = {}) {
  return sides.map((side) => part(id + side, (side === 'L' ? '左' : '右') + name, { side, ...options }))
}
export const turbineParts = [
  part('base', '能源底座', { bench: true }),
  part('gear', '环形齿轮', { bench: true, parent: 'base' }),
  part('rotor', '金属涡轮', { bench: true, parent: 'gear' }),
  part('window', '透明盖板', { bench: true, parent: 'rotor' }),
  part('frame', '六边外框', { bench: true, parent: 'window' }),
]
export function partsFor(theme: Theme, slot: Slot): PartDefinition[] {
  if (slot === 'chest') {
    return [
      part('support', '胸甲支撑'),
      ...turbineParts,
      ...themes.map((t) =>
        part('core-' + t, coreName[t], {
          socket: 'core',
          variant: t,
          parent: 'support',
          locks: sides,
        }),
      ),
      ...themes.map((t) =>
        part('shoulders-' + t, ['烈焰', '深海', '雷霆'][themes.indexOf(t)] + '肩甲', {
          socket: 'shoulders',
          variant: t,
          parent: 'support',
          optional: true,
        }),
      ),
    ]
  }
  if (theme === 'flame') {
    if (slot === 'helmet')
      return [
        part('shell', '头盔主体'),
        part('visor', '折叠面罩', { parent: 'shell' }),
        ...pair('ear', '猫耳', { parent: 'shell', optional: true }),
      ]
    if (slot === 'arms')
      return [...pair('upper', '上臂'), ...pair('piston', '液压前臂'), ...pair('glove', '手套')]
    if (slot === 'pack')
      return [
        part('mount', '背包底座'),
        part('control', '控制模块', { parent: 'mount' }),
        ...pair('rail', '支架', { parent: 'mount' }),
        ...pair('jet', '推进筒').map((p) => ({ ...p, parent: 'rail' + p.side })),
      ]
  }
  if (theme === 'ocean' && slot === 'pack')
    return [
      part('mount', '推进底座'),
      part('impeller', '推进叶轮', { parent: 'mount' }),
      part('guard', '防护罩', { parent: 'impeller', locks: ['center'] }),
    ]
  if (theme === 'thunder' && slot === 'arms')
    return [
      ...pair('wrist', '腕座'),
      ...pair('drive', '传动齿轮').map((p) => ({ ...p, parent: 'wrist' + p.side })),
      ...pair('fist', '拳甲', { locks: ['center'] }).map((p) => ({ ...p, parent: 'drive' + p.side })),
    ]
  return [part('unit', names[theme][slot])]
}
