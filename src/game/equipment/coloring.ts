import { slots, type Preset } from '../../config/equipment'
import { current, type Project } from './assembly'

export type ColorScope = 'all' | 'item' | 'part' | 'light'

/** Only recolor the selected preset(s). An empty color restores the source materials. */
export function paint(project: Project, scope: ColorScope, id: Preset, part: string, color?: string) {
  for (const slot of slots) {
    const target = current(project, slot)
    if (!target || (scope !== 'all' && target.id !== id)) continue
    const colors = target.colors
    if (scope === 'part' || scope === 'light') {
      const key = scope === 'light' ? 'light' : part
      if (color) colors[key] = color
      else if (scope === 'part' && (colors.coat || colors['core-flame'])) colors[key] = ''
      else delete colors[key]
      continue
    }
    // Preserve custom colors on pieces resting in the tray.
    if (!color && scope === 'all') {
      target.colors = {}
      continue
    }
    for (const key of target.attached) delete colors[key]
    if (color) colors.coat = color
    else delete colors.coat
  }
}

export const swatchNames = [
  '烈焰橙',
  '宝石红',
  '阳光黄',
  '青草绿',
  '薄荷绿',
  '能量青',
  '深海蓝',
  '星空紫',
  '樱花粉',
  '金属白',
  '钛银灰',
  '深空黑',
]
