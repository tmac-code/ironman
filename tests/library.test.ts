import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readLibrary, slots, anchorOf, type Pack } from '../src/config/content'
import { catalog, character, choicesFor, preset, registerPacks, suits } from '../src/config/equipment'
import {
  current,
  emptyProject,
  clone,
  equip,
  detach,
  attach,
  latch,
  complete,
} from '../src/game/equipment/assembly'
import { capabilities, canRun } from '../src/game/equipment/capabilities'
import { Models, resourcesFor, allResources, defaults } from '../src/game/equipment/Models'
import { Pilot, idlePose } from '../src/game/character/Pilot'
import { Trial } from '../src/game/animation/Trial'
import { applyFinish, keepMaterials } from '../src/game/equipment/appearance'
import { useGame } from '../src/stores/game'
import { isGameSave } from '../src/services/validate'
import { Bone, BoxGeometry, Group, MeshStandardMaterial, Mesh, Quaternion, Texture, Vector3 } from 'three'

const set: Pack = {
  id: 'test-voyager',
  name: '远航者',
  kind: 'suit',
  items: slots.map((slot) => ({
    name: '远航者 ' + slot,
    slot,
    ...(slot === 'helmet'
      ? { rules: [{ traits: ['sealed'] }] }
      : slot === 'pack'
        ? { rules: [{ needs: ['sealed'], actions: ['dive' as const] }] }
        : {}),
  })),
}
const sample = {
  id: 'ice',
  kind: 'equipment',
  name: '冰',
  items: [{ slot: 'pack', name: '冰翼', parts: [{ id: 'unit', name: '冰' }] }],
}
describe('资源定义的边界', () => {
  it.each([
    { ...sample, id: '../pack' },
    { ...sample, id: 'boy' },
    { ...sample, id: 'lan' },
    { ...sample, id: 'flame' },
    { ...sample, id: 'constructor' },
    { ...sample, id: 'x', file: 'https://example.invalid/a.glb' },
    { ...set, items: [] },
    { kind: 'character', name: '错', id: 'head', avatar: { rig: 'native', scale: 1.7 } },
    { kind: 'character', name: '错', id: 'head', avatar: { rig: 'rigid', bones: { head: 'nose' } } },
    { kind: 'character', name: '错', id: 'head', avatar: { rig: 'native', fit: { head: { scale: 1 } } } },
    {
      kind: 'character',
      name: '错',
      id: 'head',
      avatar: { rig: 'native', fit: { arms: { offset: [0, NaN, 1] } } },
    },
  ])('拒绝不安全、重复或缺件配置 %#', (raw) => expect(() => readLibrary([raw])).toThrow())
  it.each([
    { parts: [{ name: '错', id: 'blade', parent: 'blade' }] },
    { parts: [{ name: '错', id: 'core' }] },
    { parts: [{ name: '错', id: 'arm', locks: ['center', 'L'] }] },
    {
      parts: [
        { name: '错', id: 'arm', optional: true },
        { name: '错', id: 'upper', parent: 'arm' },
      ],
    },
    { rules: [{ actions: ['new-script'] }] },
    { rules: [{ needs: ['a'], traits: ['b'] }] },
    { rules: [{ parts: ['missing'], actions: ['fly'] }] },
    { drivers: [{ node: 'fold', input: 'open', property: 'rotation', axis: 'w', amount: 1 }] },
    { paint: ['enamel', 'enamel'] },
    { covers: ['hair'] },
    {
      drivers: [
        { node: 'fold', input: 'open', property: 'rotation', axis: 'z', amount: 1 },
        { node: 'fold', input: 'power', property: 'rotation', axis: 'z', amount: -1 },
      ],
    },
    { rules: [{ actions: ['fist'], hands: ['X'] }] },
    { rules: [{ needs: ['thrust'], actions: ['fly', 'fly'] }] },
    { light: 'red' },
    { template: 'flame' },
  ])('校验父件、能力、材质和机构参数 %#', (overrides) => {
    expect(() => readLibrary([{ ...sample, items: [{ ...sample.items[0], ...overrides }] }])).toThrow()
  })
  it('能读带后缀的挂点，拒绝相似的非标准词', () => {
    expect(anchorOf('at_head.001')).toBe('head')
    expect(anchorOf('at_handLGrip')).toBe('handL')
    expect(anchorOf('at_headset')).toBeUndefined()
  })
  it('登记失败不污染当前资源库', () => {
    const n = choicesFor('pack').length
    expect(() => registerPacks([sample, sample])).toThrow()
    expect(choicesFor('pack')).toHaveLength(n)
    expect(catalog['ice-pack']).toBeUndefined()
  })
})
describe('新增内容走通用系统', () => {
  it('保留拆卸和配色进度，整套换装一次撤销', () => {
    setActivePinia(createPinia())
    const game = useGame()
    game.wear('frost-pack')
    game.edit((p) => {
      const w = current(p, 'pack')!
      detach(w, 'wingL')
      w.colors.wingL = '#ffffff'
    })
    const old = clone(game.project)
    expect(old.character).toBe('acan')
    expect(game.switchCharacter('boy')).toBe(false)
    expect(game.switchCharacter('lan')).toBe(false)
    registerPacks([{ id: 'test-pilot', name: '测试人物', kind: 'character', avatar: { rig: 'native' } }])
    expect(game.switchCharacter('test-pilot')).toBe(true)
    expect(game.switchCharacter('missing')).toBe(false)
    expect(game.project.works).toEqual(old.works)
    expect(game.wearSuit('frost')).toBe(false)
    expect(game.wearSuit('flame')).toBe(true)
    expect(game.caps.full).toBe(true)
    expect(game.project.character).toBe('test-pilot')
    expect(game.undo()).toBe(true)
    expect(game.project).toEqual({ ...old, character: 'test-pilot' })
    expect(game.selection).toBe('frost-pack')
    expect(isGameSave(game.save)).toBe(true)
    game.temporarySession(() => true, true)
    expect(game.project.character).toBe('acan')
    game.recover()
    expect(game.project.character).toBe('test-pilot')
  })
  it('完整读取旧存档结构，识别非法角色和跨栏选择', () => {
    setActivePinia(createPinia())
    const record = clone(useGame().save)
    Reflect.deleteProperty(record.project, 'character')
    expect(isGameSave(record)).toBe(true)
    expect(character(record.project.character).id).toBe('acan')
    record.project.character = 'missing'
    expect(isGameSave(record)).toBe(false)
    record.project.character = 'acan'
    record.selection.boots = 'frost'
    expect(isGameSave(record)).toBe(false)
  })
  it('第四套机甲不依赖任何旧核心，可用跨套标签', () => {
    registerPacks([set])
    setActivePinia(createPinia())
    const game = useGame()
    expect(suits).toContain(set.id)
    game.wearSuit(set.id)
    expect(game.caps.full).toBe(true)
    expect(game.caps.actions).toEqual(['dive'])
    expect(allResources(game.project)).toHaveLength(7)
    expect(resourcesFor(current(game.project, 'chest')!)).toEqual(['/models/library/test-voyager/chest.glb'])
    game.wear('ocean-pack')
    expect(game.caps.actions).toContain('dive')
    game.wear('flame-helmet')
    expect(game.caps.actions).not.toContain('dive')
    expect(isGameSave(game.save)).toBe(true)
  })
  it('共用胸甲模板只加载当前包的外壳，不叠加同款胸甲', () => {
    registerPacks([
      {
        id: 'alt',
        name: '替换外壳',
        kind: 'equipment',
        items: [{ name: '支架', slot: 'chest', template: 'flame' }],
      },
    ])
    const project = emptyProject()
    equip(project, 'alt-chest')
    const chest = current(project, 'chest')!
    expect(complete(chest)).toBe(true)
    expect(resourcesFor(chest)).toEqual([
      '/models/library/alt/chest.glb',
      '/models/equipment/flame/lightning.glb',
    ])
  })
  it('锁紧两翼才有能力，推力战靴解锁飞行和冲刺', () => {
    const p = emptyProject()
    equip(p, preset('frost', 'pack'))
    expect(capabilities(p).actions).toEqual(['wings', 'hover', 'freeze'])
    const w = current(p, 'pack')!
    equip(p, 'flame-boots')
    expect(capabilities(p).actions).toEqual(expect.arrayContaining(['fly', 'dash']))
    expect(detach(w, 'wingR')).toBe(true)
    expect(capabilities(p).actions).toEqual(['toe', 'jump'])
    expect(attach(w, 'wingR', 'wingR').ok).toBe(true)
    expect(capabilities(p).mode).toBe('unlock')
    expect(capabilities(p).actions).not.toContain('freeze')
    expect(latch(w, 'wingR', 'center')).toBe(true)
    expect(capabilities(p).actions).toContain('freeze')
    detach(w, 'harness')
    expect(capabilities(p).actions).not.toContain('fly')
  })
  it('同穿单手手套和冰翼时，握拳和冰冻使用各自的手', () => {
    const p = emptyProject()
    equip(p, 'flame-arms')
    equip(p, 'frost-pack')
    const arm = current(p, 'arms')!
    detach(arm, 'gloveR')
    const caps = capabilities(p)
    expect(caps.actionHands.fist).toEqual(['L'])
    expect(caps.actionHands.grab).toEqual(['L'])
    expect(caps.actionHands.freeze).toEqual(['L', 'R'])
    const pose = idlePose()
    const trial = new Trial({ dynamics: defaults() } as Models, pose)
    trial.begin(
      caps,
      () => {},
      () => {},
    )
    trial.skip()
    trial.use('fist')
    expect([pose.left, pose.right]).toEqual([1, 0])
    trial.use('fist')
    expect(trial.stopping).toBe(true)
    for (let i = 0; i < 36; i++) trial.update(1 / 60)
    expect(trial.active).toBeNull()
    trial.use('freeze')
    expect(trial.active).toBe('freeze')
    expect([pose.left, pose.right]).toEqual([1, 1])
  })
  it('冰冻、冲刺自动停止，飞行时禁止收翼', () => {
    const p = emptyProject()
    equip(p, 'flame-boots')
    equip(p, 'frost-pack')
    const trial = new Trial({ dynamics: defaults() } as Models, idlePose())
    trial.begin(
      capabilities(p),
      () => {},
      () => {},
    )
    trial.skip()
    expect(trial.toggles).toContain('wings')
    for (const action of ['freeze', 'dash'] as const) {
      trial.use(action)
      trial.update(0.8)
      expect(trial[action]).toBeGreaterThan(0.8)
      expect(canRun('fly', action)).toBe(false)
      for (let i = 0; i < 50; i++) trial.update(0.1)
      expect(trial.active).toBe(null)
      expect(trial[action]).toBe(0)
    }
    expect(canRun('wings', 'fly')).toBe(false)
  })
})
describe('原生材质和骨骼', () => {
  it('独立换色保留贴图、材质透明度和原色', () => {
    const texture = new Texture()
    const mat = new MeshStandardMaterial({
      color: '#22abff',
      map: texture,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    })
    mat.name = 'hull'
    const a = new Mesh(new BoxGeometry(), mat),
      b = new Mesh(a.geometry, mat)
    const left = keepMaterials(a, ['hull'])
    const right = keepMaterials(b, ['hull'])
    applyFinish(left, '#ff0000', true)
    expect(a.material.color.getHexString()).toBe('ff0000')
    expect(a.material.map).toBe(texture)
    expect(b.material.color.getHexString()).toBe('22abff')
    expect(a.material.opacity).toBeLessThan(mat.opacity)
    applyFinish(left, undefined, false)
    expect(a.material.opacity).toBe(0.64)
    expect(a.material.depthWrite).toBe(false)
    expect(left[0].material.color.equals(right[0].color)).toBe(true)
  })
  it('角色骨骼保留自定义名称、初始旋转和表情', () => {
    const root = new Group()
    const child = (parent: Group | Bone, name: string, y = 0) => {
      const n = new Bone()
      n.name = name
      n.position.y = y
      parent.add(n)
      return n
    }
    const hips = child(root, 'hips', 2.74)
    const spine = child(hips, 'spine', 0.22)
    const head = child(spine, 'head', 1.53)
    head.rotation.x = 0.32
    for (const s of ['L', 'R']) {
      child(child(child(spine, 'arm' + s), 'fore' + s), 'hand' + s)
      child(child(child(hips, 'thigh' + s), 'shin' + s, -1.275), 'foot' + s, -1.159)
    }
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.morphTargetDictionary = { Blink: 0, Smile: 1 }
    mesh.morphTargetInfluences = [0, 0]
    head.add(mesh)
    const pilot = new Pilot(root, {
      ...character(),
      id: 'test',
      rig: 'native',
      bones: { pelvis: 'hips' },
      scale: 0.94,
      blink: 'Blink',
      smile: 'Smile',
    })
    expect(pilot.sockets.head.getWorldQuaternion(new Quaternion()).w).toBeCloseTo(1)
    const pose = idlePose()
    pose.wave = 0.8
    pilot.update(3.64, 0, pose)
    const q = head.quaternion.clone()
    for (let i = 0; i < 100; i++) pilot.update(3.64, 0, pose)
    expect(head.quaternion.angleTo(q)).toBeLessThan(0.0001)
    expect(mesh.morphTargetInfluences).toEqual([0.97, 0.8])
    expect(hips.getWorldPosition(new Vector3()).y).toBeCloseTo(2.74 * 0.94)
    pilot.dispose()
  })
})
