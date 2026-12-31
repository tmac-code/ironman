import { sides, type Action, type Rule, type Slot, type Theme } from './content'

const moduleRules: Partial<Record<`${Theme}-${Slot}`, Rule[]>> = {
  'flame-helmet': [
    { parts: ['visor'], actions: ['visor'] },
    { parts: ['earL'], actions: ['earL'] },
    { parts: ['earR'], actions: ['earR'] },
  ],
  'ocean-helmet': [{ actions: ['visor'], traits: ['sealed'] }],
  'thunder-helmet': [{ actions: ['lamp'] }],
  'flame-arms': sides.flatMap((side): Rule[] => [
    { parts: ['glove' + side], actions: ['fist', 'grab'], hands: [side] },
    { parts: ['piston' + side], actions: ['pump'] },
    { parts: ['glove' + side, 'piston' + side], traits: ['assistedGrip'] },
  ]),
  'ocean-arms': [{ actions: ['spray'], hands: ['L', 'R'] }],
  'thunder-arms': [
    ...sides.map((side): Rule => ({ parts: ['fist' + side], actions: ['fist'], hands: [side] })),
    { parts: ['fistL', 'fistR'], actions: ['carry'] },
  ],
  'flame-legs': [{ actions: ['bend'] }],
  'ocean-legs': [{ actions: ['fins'] }],
  'thunder-legs': [{ actions: ['squat'] }],
  'flame-boots': [{ actions: ['toe', 'jump'], traits: ['thrust'] }],
  'ocean-boots': [{ actions: ['kick'] }],
  'thunder-boots': [{ actions: ['brace'] }],
  'flame-pack': [
    ...sides.flatMap((side): Rule[] => [
      { parts: ['rail' + side], actions: ['rail'] },
      { parts: ['jet' + side], actions: ['nozzle'] },
    ]),
    { actions: ['hover'] },
    { needs: ['thrust'], actions: ['fly'] },
  ],
  'ocean-pack': [
    { parts: ['guard'], actions: ['propeller'] },
    { parts: ['guard'], needs: ['sealed'], actions: ['dive'] },
  ],
  'thunder-pack': [{ actions: ['claw'] }],
}
const boosts: Record<Theme, Action[]> = {
  flame: ['jump', 'fly'],
  ocean: ['propeller', 'dive'],
  thunder: ['carry'],
}
export function templateRules(theme: Theme, slot: Slot): Rule[] {
  if (slot === 'chest')
    return (Object.keys(boosts) as Theme[]).map((t) => ({
      parts: ['core-' + t],
      actions: ['core'],
      boosts: boosts[t],
    }))
  return moduleRules[`${theme}-${slot}`] ?? []
}
