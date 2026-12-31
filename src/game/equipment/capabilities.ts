import { catalog, slots, sides, type Slot } from '../../config/equipment'
import { motion, actionIds, type Action, type Rule, type Side } from '../../config/content'
import { complete, connected, current, installedCore, looseLocks, type Project } from './assembly'
export type { Action } from '../../config/content'
export const actionName = Object.fromEntries(actionIds.map((id) => [id, motion[id].name])) as Record<
  Action,
  string
>
export const moving = actionIds.filter((id) => motion[id].group === 'motion')
export const bothHands = actionIds.filter((id) => motion[id].group === 'hands')

/** First collect physically connected traits, then resolve cross-slot actions and boosts in one pass. */
export function capabilities(project: Project) {
  const active = new Set<Action>()
  const sources = new Set<Slot>()
  const traits = new Set<string>()
  const boosts = new Set<Action>()
  const hands = new Set<Side>()
  const actionHands: Partial<Record<Action, Side[]>> = {}
  const bySlot: Partial<Record<Slot, Action[]>> = {}
  const enabled: { slot: Slot; rule: Rule }[] = []
  for (const slot of slots) {
    const work = current(project, slot)
    if (!work) continue
    for (const rule of catalog[work.id].rules) {
      if (!(rule.parts ? rule.parts.every((id) => connected(work, id)) : complete(work))) continue
      rule.traits?.forEach((t) => traits.add(t))
      enabled.push({ slot, rule })
    }
  }
  for (const { slot, rule } of enabled) {
    if (rule.needs?.some((t) => !traits.has(t))) continue
    rule.hands?.forEach((s) => hands.add(s))
    rule.boosts?.forEach((a) => boosts.add(a))
    if (rule.actions?.length) {
      sources.add(slot)
      for (const a of rule.actions) {
        active.add(a)
        const local = (bySlot[slot] ??= [])
        if (!local.includes(a)) local.push(a)
        if (rule.hands)
          actionHands[a] = sides.filter(
            (side) => rule.hands!.includes(side) || actionHands[a]?.includes(side),
          )
      }
    }
  }
  const core = installedCore(current(project, 'chest'))
  const full = slots.every((s) => complete(current(project, s)))
  const actions = [...active]
  const locks = looseLocks(project)
  const worn = slots.some((slot) => {
    const w = current(project, slot)
    return w && catalog[w.id].parts.some((p) => !p.bench && connected(w, p.id))
  })
  return {
    actions,
    full,
    core,
    locks,
    bySlot,
    actionHands,
    boosted: actions.filter((a) => boosts.has(a)),
    hands: sides.filter((s) => hands.has(s)),
    assistedGrip: traits.has('assistedGrip'),
    duration: full ? 7 : sources.size === 1 ? 1 : sources.size <= 3 ? 2 : 3,
    intro: (['fly', 'hover', 'dive', 'carry'] as Action[]).find((a) => active.has(a)),
    mode: locks.length ? 'unlock' : !worn ? 'empty' : actions.length ? 'transform' : 'show',
  } as const
}
export type Capabilities = ReturnType<typeof capabilities>

export function canRun(next: Action, ongoing: Action | null) {
  if (!ongoing || next === ongoing) return true
  if (motion[ongoing].blocks?.includes(next)) return false
  return !(motion[next].group && motion[ongoing].group)
}
