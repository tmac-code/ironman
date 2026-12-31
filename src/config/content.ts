// Shared by the offline import tools and the game. Keep this module free of browser and Node APIs.
export const slots = ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack'] as const
export const themes = ['flame', 'ocean', 'thunder'] as const
export const defaultCharacter = 'acan'
// Keep old IDs reserved so a later import cannot reinterpret a saved character.
export const retiredCharacters: ReadonlySet<string> = new Set(['boy', 'lan'])
export const sides = ['L', 'R'] as const
export type Slot = (typeof slots)[number]
export type Theme = (typeof themes)[number]
export type Side = (typeof sides)[number]
export type Preset = `${string}-${Slot}`
export const slotName: Record<Slot, string> = {
  helmet: '头盔',
  chest: '胸甲',
  arms: '手臂',
  legs: '腿甲',
  boots: '战靴',
  pack: '背包',
}

// Rule files can use existing motion handlers but never supply executable code.
export const actions = {
  visor: { name: '开合面罩', icon: 'helmet', stop: '开合面罩' },
  earL: { name: '转左耳', icon: 'ear', stop: '收回左耳' },
  earR: { name: '转右耳', icon: 'ear', stop: '收回右耳' },
  lamp: { name: '工作灯', icon: 'lamp', stop: '关闭工作灯' },
  core: { name: '核心试转', icon: 'light', seconds: 3 },
  pump: { name: '液压试动', icon: 'tool', group: 'hands', seconds: 1.4 },
  fist: { name: '握拳', icon: 'arms', group: 'hands', stop: '张手' },
  grab: { name: '抓取', icon: 'box', group: 'hands', stop: '放下' },
  spray: { name: '喷水', icon: 'drop', group: 'hands', seconds: 2.4 },
  carry: { name: '搬运', icon: 'box', group: 'hands', stop: '放下重物' },
  bend: { name: '屈膝', icon: 'legs', group: 'motion', seconds: 1.45 },
  fins: { name: '展开鱼鳍', icon: 'fin', stop: '收起鱼鳍' },
  squat: { name: '下蹲', icon: 'legs', group: 'motion', seconds: 1.58 },
  toe: { name: '踮脚', icon: 'boots', group: 'motion', seconds: 1.3 },
  jump: { name: '喷射跳跃', icon: 'jump', group: 'motion', seconds: 1.4 },
  kick: { name: '蹬水', icon: 'boots', group: 'motion', seconds: 2.5 },
  brace: { name: '展开支撑', icon: 'tool', stop: '收起支撑' },
  rail: { name: '伸缩支架', icon: 'expand', stop: '收拢支架' },
  wings: { name: '展开飞翼', icon: 'wings', stop: '收拢飞翼' },
  nozzle: { name: '转动喷口', icon: 'orbit', seconds: 1.4 },
  hover: {
    name: '悬浮',
    icon: 'hover',
    group: 'motion',
    stop: '降落',
    seconds: 3.4,
    blocks: ['rail', 'wings'],
  },
  fly: { name: '飞行', icon: 'rocket', group: 'motion', stop: '降落', blocks: ['rail', 'wings'] },
  propeller: { name: '推进试转', icon: 'propeller', seconds: 2.6 },
  dive: { name: '潜水', icon: 'dive', group: 'motion', stop: '上浮', blocks: ['visor'] },
  claw: { name: '辅助夹取', icon: 'tool', group: 'hands', stop: '松开' },
  dash: { name: '加速冲刺', icon: 'light', group: 'motion', seconds: 2.5, blocks: ['rail', 'wings'] },
  freeze: { name: '冰冻', icon: 'snow', group: 'hands', seconds: 3.3 },
} as const
export type Action = keyof typeof actions
export const actionIds = Object.keys(actions) as Action[]
export const motion: Record<
  Action,
  {
    name: string
    icon: string
    stop?: string
    seconds?: number
    group?: 'hands' | 'motion'
    blocks?: readonly string[]
  }
> = actions

export const anchors = [
  'pelvis',
  'spine',
  'head',
  'armL',
  'armR',
  'foreL',
  'foreR',
  'handL',
  'handR',
  'thighL',
  'thighR',
  'shinL',
  'shinR',
  'footL',
  'footR',
] as const
export type Anchor = (typeof anchors)[number]
export const joints = [
  ...anchors,
  'eyeL',
  'eyeR',
  'hair',
  'hairAccessory',
  'palmL',
  'palmR',
  'digitsL',
  'digitsR',
] as const
export const mountSlots: Record<Slot, readonly Anchor[]> = {
  helmet: ['head'],
  chest: ['spine', 'armL', 'armR', 'pelvis'],
  arms: ['armL', 'armR', 'foreL', 'foreR', 'handL', 'handR'],
  legs: ['thighL', 'thighR', 'shinL', 'shinR', 'pelvis'],
  boots: ['footL', 'footR'],
  pack: ['spine'],
}
export function anchorOf(name: string) {
  return anchors.find((b) => name.startsWith('at_' + b) && !/[a-z]/.test(name[3 + b.length] ?? ''))
}

export interface Fit {
  offset?: [number, number, number]
  scale?: number
}
export interface Avatar {
  rig: 'rigid' | 'native'
  scale?: number
  bones?: Partial<Record<(typeof joints)[number], string>>
  fit?: Partial<Record<Slot, Fit>>
  materials?: Record<string, string>
  blink?: string
  smile?: string
}
export interface Component {
  id: string
  name: string
  parent?: string
  side?: Side
  optional?: boolean
  locks?: readonly string[]
}
export interface Rule {
  // Without "parts" the whole item must be complete. Traits never depend on other traits.
  parts?: string[]
  traits?: string[]
  needs?: string[]
  actions?: Action[]
  boosts?: Action[]
  hands?: Side[]
}
export const inputs = [
  'visor',
  'open',
  'nozzle',
  'power',
  'spin',
  'grip',
  'deploy',
  'brace',
  'claw',
  'freeze',
  'dash',
  'lamp',
] as const
export interface Driver {
  node: string
  input: (typeof inputs)[number]
  property: 'rotation' | 'position'
  axis: 'x' | 'y' | 'z'
  amount: number
}
export interface ItemSpec {
  slot: Slot
  name: string
  template?: Theme
  parts?: Component[]
  rules?: Rule[]
  drivers?: Driver[]
  paint?: string[]
  light?: string
  covers?: ('hair' | 'palmL' | 'palmR')[]
}
export type Pack = { id: string; name: string } & (
  { kind: 'character'; avatar: Avatar } | { kind: 'suit' | 'equipment'; items: ItemSpec[] }
)
export const packRoot = (id: string) => '/models/library/' + id + '/'
export const stableKey = (key: unknown): key is string =>
  typeof key === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(key) && !Object.hasOwn(Object.prototype, key)
export const colorCode = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
export const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}
function keys(o: unknown, fields: readonly string[], label: string): asserts o is Record<string, unknown> {
  check(record(o), label + ' 应是对象')
  for (const k of Object.keys(o)) check(fields.includes(k), label + ' 含有未知字段 ' + k)
}
const text = (v: unknown) =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 64 && !/[\x00-\x1F]/.test(v)
const ident = (v: unknown) =>
  typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v) && !Object.hasOwn(Object.prototype, v)
const range = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

function list(v: unknown, test: (s: unknown) => boolean, label: string) {
  if (v === undefined) return
  check(
    Array.isArray(v) && v.length > 0 && new Set(v).size === v.length && v.every(test),
    label + ' 含有无效、空或重复的值',
  )
}
function avatar(raw: unknown) {
  keys(raw, ['rig', 'scale', 'bones', 'fit', 'materials', 'blink', 'smile'], 'avatar')
  check(raw.rig === 'rigid' || raw.rig === 'native', '缺少人物绑定方式 rigid 或 native')
  if (raw.scale !== undefined) check(range(raw.scale, 0.7, 1.2), '人物倍率需在 0.7 至 1.2 之间')
  if (raw.bones !== undefined) {
    keys(raw.bones, joints, 'bones')
    list(Object.values(raw.bones), text, 'bones')
  }
  if (raw.fit !== undefined) {
    keys(raw.fit, slots, 'fit')
    for (const f of Object.values(raw.fit)) {
      keys(f, ['offset', 'scale'], 'fit 部位')
      if (f.scale !== undefined) check(range(f.scale, 0.5, 2), '装备倍率超出范围')
      if (f.offset !== undefined)
        check(
          Array.isArray(f.offset) && f.offset.length === 3 && f.offset.every((n) => range(n, -1, 1)),
          '挂点偏移应为三个 -1 至 1 的坐标',
        )
    }
  }
  if (raw.materials !== undefined)
    check(
      record(raw.materials) &&
        Object.entries(raw.materials).every(([name, color]) => text(name) && colorCode(color)),
      '人物材质颜色无效',
    )
  for (const key of ['blink', 'smile'])
    if (raw[key] !== undefined) check(raw.rig === 'native' && text(raw[key]), '表情形态键需用 native 绑定')
  if (raw.blink && raw.smile) check(raw.smile !== raw.blink, '笑容和眨眼不能使用同一个形态键')
  if (raw.rig === 'rigid') check(!raw.bones, '自定义骨骼名称需要 native 绑定')
}
export function checkRules(rules: unknown, partKeys: readonly string[], label: string) {
  if (rules === undefined) return
  check(Array.isArray(rules), label + ' 缺少能力列表')
  for (const r of rules) {
    keys(r, ['actions', 'parts', 'traits', 'needs', 'boosts', 'hands'], label + ' 能力')
    list(r.parts, (x) => partKeys.includes(String(x)) && typeof x === 'string', label + ' 能力零件')
    list(r.needs, ident, label + ' 能力前提')
    list(r.traits, ident, label + ' 能力标签')
    list(r.hands, (x) => x === 'L' || x === 'R', label + ' 左右手')
    for (const k of ['actions', 'boosts'])
      list(r[k], (x) => typeof x === 'string' && Object.hasOwn(actions, x), label + ' ' + k)
    check(!r.needs || !r.traits, '跨件条件不能再生成标签')
    check(r.actions || r.traits || r.hands || r.boosts, label + ' 能力规则为空')
  }
}
function item(raw: unknown) {
  keys(raw, ['slot', 'name', 'template', 'parts', 'rules', 'drivers', 'paint', 'light', 'covers'], '装备')
  check(slots.some((s) => s === raw.slot) && text(raw.name), '装备部位或名称无效')
  check(raw.template === undefined || themes.some((t) => t === raw.template), '未知动作模板')
  check(!(raw.parts && raw.template), '自定义零件与模板只能选一种')
  const known: string[] = []
  if (raw.parts !== undefined) {
    check(Array.isArray(raw.parts) && raw.parts.length > 0, '至少需要一个零件')
    for (const p of raw.parts) {
      keys(p, ['id', 'name', 'side', 'optional', 'locks', 'parent'], '零件')
      check(ident(p.id) && !known.includes(p.id as string) && text(p.name), '零件编号、名称或唯一性无效')
      const id = String(p.id)
      check(
        !['coat', 'light', 'core', 'shoulders', 'base', 'gear', 'rotor', 'window', 'frame'].includes(id) &&
          !id.startsWith('core-') &&
          !id.startsWith('shoulders-'),
        '保留的零件编号 ' + id,
      )
      check(p.side === undefined || p.side === 'L' || p.side === 'R', '未知侧别')
      check(
        p.parent === undefined || (typeof p.parent === 'string' && known.includes(p.parent)),
        '父件必须先于子件 ' + id,
      )
      check(p.optional === undefined || typeof p.optional === 'boolean', '可选标志无效')
      list(p.locks, (k) => ['L', 'R', 'center'].some((s) => s === k), '卡扣')
      if (Array.isArray(p.locks))
        check(!p.locks.includes('center') || p.locks.length === 1, '中扣与左右扣不能共用')
      known.push(id)
    }
    check(
      raw.parts.some((p) => !p.optional),
      '至少需要一个必装零件',
    )
    for (const p of raw.parts)
      if (!p.optional && p.parent)
        check(!raw.parts.find((a) => a.id === p.parent)?.optional, '必装件不能依赖可选件')
  }
  if (known.length > 1) check(!known.includes('unit'), 'unit 只用于整体件')
  if (!raw.template) checkRules(raw.rules, known.length ? known : ['unit'], String(raw.name))
  if (raw.light !== undefined) check(colorCode(raw.light), '灯光颜色无效')
  list(raw.paint, text, '换色材质')
  if (raw.covers !== undefined) {
    const possible = raw.slot === 'arms' ? ['palmL', 'palmR'] : raw.slot === 'helmet' ? ['hair'] : []
    check(
      Array.isArray(raw.covers) &&
        new Set(raw.covers).size === raw.covers.length &&
        raw.covers.every((k) => possible.includes(k)),
      '遮挡部位不匹配',
    )
  }
  if (raw.drivers !== undefined) {
    check(Array.isArray(raw.drivers), '机构驱动应为数组')
    const used = new Set<string>()
    for (const d of raw.drivers) {
      keys(d, ['node', 'input', 'property', 'axis', 'amount'], '机构驱动')
      check(
        ident(d.node) &&
          inputs.some((s) => s === d.input) &&
          ['x', 'y', 'z'].some((s) => s === d.axis) &&
          (d.property === 'rotation' || d.property === 'position') &&
          range(d.amount, -20, 20),
        '机构驱动参数无效',
      )
      const key = [d.node, d.property, d.axis].join('/')
      check(!used.has(key), '同一个轴不应被重复驱动')
      used.add(key)
    }
  }
}
export function readLibrary(raw: unknown): Pack[] {
  check(Array.isArray(raw), '资源库必须为数组')
  const used = new Set<string>([...themes, ...retiredCharacters])
  for (const p of raw) {
    keys(p, ['id', 'name', 'kind', 'avatar', 'items'], '资源包')
    check(stableKey(p.id) && !used.has(p.id), '资源包编号不合法或重复 ' + String(p.id))
    used.add(p.id)
    check(text(p.name), '资源包缺少名称')
    if (p.kind === 'character') {
      check(!p.items, '人物不能包含装备')
      avatar(p.avatar)
    } else {
      check((p.kind === 'suit' || p.kind === 'equipment') && !p.avatar, '资源类型错误')
      check(
        Array.isArray(p.items) && p.items.length === (p.kind === 'suit' ? slots.length : 1),
        '套装需要六个部位，单件需要一个部位',
      )
      p.items.forEach(item)
      check(new Set(p.items.map((x) => x.slot)).size === p.items.length, '相同部位重复')
    }
  }
  return raw as Pack[]
}
