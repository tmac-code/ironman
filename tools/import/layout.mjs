import { Document } from '@gltf-transform/core'
import { copyToDocument } from '@gltf-transform/functions'
import {
  check,
  anchors,
  anchorOf,
  joints,
  slots,
  themes,
  slotName,
  mountSlots,
  readLibrary,
  checkRules,
} from '../../src/config/content.ts'
import { partsFor } from '../../src/config/parts.ts'
import { metrics } from './model-io.mjs'
import { rootSkinMeshes } from './skin.mjs'

function uniqueNodes(root, name) {
  const all = root.listNodes().filter((n) => n.getName() === name)
  check(all.length === 1, '需要一个名为 ' + name + ' 的节点，实际 ' + all.length + ' 个')
  return all[0]
}
const identity = (node) => node.getMatrix().every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-5)
const sameNames = (names, expected) =>
  names.length === expected.length && expected.every((n) => names.includes(n))
const templateKeys = (theme, slot) =>
  partsFor(theme, slot)
    .filter((p) => !p.bench && p.id !== 'core-flame' && (!p.variant || p.variant === theme))
    .map((p) => p.id)
function restOf(node) {
  const m = node.getWorldMatrix()
  return [m[12], m[13], m[14]]
}
function normalizePilot(doc, avatar, notes) {
  const root = doc.getRoot()
  if (avatar.rig === 'native') {
    const morphs = new Set(root.listMeshes().flatMap((mesh) => mesh.getExtras().targetNames ?? []))
    if (!avatar.blink && morphs.has('Blink') && avatar.smile !== 'Blink') avatar.blink = 'Blink'
    if (!avatar.smile && morphs.has('Smile') && avatar.blink !== 'Smile') avatar.smile = 'Smile'
  }
  // A namespace such as "Rig:Head" is removed by GLTFLoader. Only normalize
  // explicitly mapped bones, leaving the delivered source intact.
  for (const [joint, source] of Object.entries(avatar.bones ?? {})) {
    if (!/[\s\[\].:/]/.test(source)) continue
    const alias = 'pilot_' + joint
    check(!root.listNodes().some((n) => n.getName() === alias), '导出骨骼别名冲突 ' + alias)
    uniqueNodes(root, source).setName(alias)
    avatar.bones[joint] = alias
    notes.push('骨骼别名 ' + source + ' → ' + alias)
  }
  const { dimensions, min } = metrics(doc)
  const height = dimensions[1]
  check(height > 0, '人物高度为零')
  if (avatar.rig === 'native' && (height < 4.2 || height > 6.9 || Math.abs(min[1]) > 0.25)) {
    const factor = 5.58 / height
    const frame = doc
      .createNode('gameScale')
      .setScale([factor, factor, factor])
      .setTranslation([0, -min[1] * factor, 0])
    const scene = root.listScenes()[0]
    for (const child of scene.listChildren()) frame.addChild(child)
    scene.addChild(frame)
    notes.push('已统一人物高度至 5.58 并对齐脚底，倍率 ' + factor.toFixed(5) + '，请核对穿戴位置')
  }
}

export function verifyCharacter(doc, avatar) {
  const root = doc.getRoot()
  const stats = metrics(doc)
  const map = avatar.bones ?? {}
  const resolve = (k) => map[k] ?? k
  const missing = anchors.filter((k) => !stats.nodes.includes(resolve(k)))
  check(!missing.length, '人物缺少挂点 ' + missing.join('、') + '，请绑定或填写 avatar.bones')
  const names = joints.map(resolve)
  check(new Set(names).size === names.length, '不能将不同关节映射到同一节点')
  const hierarchy = {
    spine: 'pelvis',
    head: 'spine',
    arm: 'spine',
    fore: 'arm',
    hand: 'fore',
    thigh: 'pelvis',
    shin: 'thigh',
    foot: 'shin',
  }
  const positions = {}
  for (const key of joints) {
    const name = resolve(key)
    check(!/[\s\[\].:/]/.test(name), '关节名会被 Three.js 改写，请清除空格或标点 ' + name)
    if (!map[key] && !anchors.includes(key) && !stats.nodes.includes(name)) continue
    const node = uniqueNodes(root, name)
    if (avatar.rig === 'rigid')
      check(!node.getMesh() && node.listChildren().length, '刚性关节必须是包含子物体的空物体 ' + name)
    if (!anchors.includes(key)) continue
    const scale = node.getWorldScale()
    check(
      scale.every((n) => Number.isFinite(n) && n > 0) && Math.max(...scale) / Math.min(...scale) < 1.002,
      '请先应用骨骼的非均匀缩放或镜像 ' + name,
    )
    positions[key] = restOf(node)
    const base = key.replace(/[LR]$/, '')
    const parent = hierarchy[base]
    if (!parent) continue
    const required = resolve(['spine', 'pelvis'].includes(parent) ? parent : parent + key.slice(-1))
    let ancestor = node.getParentNode()
    while (ancestor && ancestor.getName() !== required) ancestor = ancestor.getParentNode()
    check(ancestor, name + ' 必须属于 ' + required + ' 的子树')
  }
  const { min, max, dimensions } = stats
  check(
    dimensions[1] >= 4.2 && dimensions[1] <= 6.9 && Math.abs(min[1]) < 0.26,
    '人物高度应为 4.2～6.9，脚底在 Y=0。当前高度 ' + dimensions[1] + '，脚底 ' + min[1],
  )
  check(
    positions.head[1] > positions.spine[1] &&
      positions.spine[1] > positions.pelvis[1] &&
      positions.head[1] < max[1],
    '头部、脊柱、髋部挂点高度顺序错误',
  )
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1
    check(
      positions['hand' + side][0] * sign > 0 && positions['foot' + side][0] * sign > 0,
      '角色自身左侧为 +X，右侧为 -X，请核对 ' + side,
    )
    check(
      positions['thigh' + side][1] > positions['shin' + side][1] &&
        positions['shin' + side][1] > positions['foot' + side][1],
      '腿部挂点顺序错误 ' + side,
    )
  }
  const morphs = root.listMeshes().flatMap((mesh) => mesh.getExtras().targetNames ?? [])
  if (avatar.rig === 'rigid')
    check(!stats.textures && !stats.skins && !morphs.length, '有蒙皮、贴图或表情，请选 native 绑定')
  for (const name of [avatar.blink, avatar.smile].filter(Boolean))
    check(morphs.includes(name), '缺少表情形态键 ' + name)
  for (const name of Object.keys(avatar.materials ?? {}))
    check(stats.materials.includes(name), '找不到人物材质 ' + name)
  return positions
}

export async function splitSuit(doc) {
  const scene = doc.getRoot().listScenes()[0]
  const groups = scene.listChildren()
  check(
    sameNames(
      groups.map((n) => n.getName()),
      slots,
    ),
    '整套机甲需要六个独立分组或六个文件 ' + slots.join('、') + '，当前需人工分件',
  )
  const files = {}
  for (const slot of slots) {
    // Copy only this slot's dependencies. Pruning a detached parent alone can leave
    // its children, meshes and textures in all six resulting GLBs.
    const part = new Document().setLogger(doc.getLogger())
    for (const ext of doc.getRoot().listExtensionsUsed())
      part.createExtension(ext.constructor).setRequired(ext.isRequired())
    const dst = part.createScene(scene.getName())
    const group = groups.find((n) => n.getName() === slot)
    check(identity(group) && !group.getMesh(), slot + ' 的外层分组必须为空物体且已应用变换')
    const copied = copyToDocument(part, doc, group.listChildren())
    for (const input of group.listChildren()) {
      const child = copied.get(input)
      // A Blender scene cannot use the name "unit" for both legs and boots.
      if (child.getName() === slot + '__unit') child.setName('unit')
      dst.addChild(child)
    }
    files[slot] = part
  }
  return files
}
function normalize(doc, slot, notes) {
  const scene = doc.getRoot().listScenes()[0]
  const roots = scene.listChildren()
  const unit = () => doc.createNode('unit')
  if (roots.length && roots.every((n) => anchorOf(n.getName()))) {
    const group = unit()
    for (const mount of roots) group.addChild(mount)
    scene.addChild(group)
    notes.push('已将挂点归入 unit')
  } else if (!roots.some((n) => n.listChildren().some((c) => c.getName().startsWith('at_')))) {
    check(
      !doc
        .getRoot()
        .listNodes()
        .some((n) => n.getName().startsWith('at_')),
      '挂点层级不正确，请用零件 > at_关节 > 网格',
    )
    const anchor = { helmet: 'head', pack: 'spine', chest: 'spine' }[slot]
    check(anchor, '左右肢体需明确各自挂点 ' + mountSlots[slot].join('、'))
    const mount = doc.createNode('at_' + anchor)
    for (const child of roots) mount.addChild(child)
    scene.addChild(unit().addChild(mount))
    notes.push('按局部原点挂到 ' + anchor + '，正式安装前请检查穿戴位置')
  }
}
function guess(doc, slot, label) {
  const roots = doc
    .getRoot()
    .listScenes()[0]
    .listChildren()
    .map((n) => n.getName())
  const simple = { slot, name: label }
  if (sameNames(roots, ['unit'])) {
    const scene = doc.getRoot().listScenes()[0]
    const hint = themes.find(
      (t) => scene.getName() === 'mech_fitting_' + t && sameNames(roots, templateKeys(t, slot)),
    )
    return hint ? { ...simple, template: hint } : simple
  }
  const match = themes.find((t) => sameNames(roots, templateKeys(t, slot)))
  if (match) return { ...simple, template: match }
  return { ...simple, parts: roots.map((id) => ({ id, name: id })) }
}
export function verifyEquipment(doc, item) {
  const { slot, template } = item
  const root = doc.getRoot()
  const scene = root.listScenes()[0]
  const stats = metrics(doc)
  check(!stats.skins, '机甲需要独立的刚性部件，请先烘焙已绑定的皮肤')
  const ids = template ? templateKeys(template, slot) : (item.parts?.map((p) => p.id) ?? ['unit'])
  check(
    sameNames(stats.roots, ids),
    '模型根零件与清单不符，应为 ' + ids.join('、') + '，实际为 ' + stats.roots.join('、'),
  )
  const allParts = template ? partsFor(template, slot).map((p) => p.id) : ids
  checkRules(item.rules, allParts, item.name)
  const attached = []
  for (const group of scene.listChildren()) {
    check(
      identity(group) && !group.getMesh() && group.listChildren().length,
      '零件 ' + group.getName() + ' 应为无变换的空分组，位移放在 at_ 挂点上',
    )
    for (const node of group.listChildren()) {
      const anchor = anchorOf(node.getName())
      check(
        anchor && mountSlots[slot].includes(anchor),
        slotName[slot] + ' 的挂点不匹配 ' + node.getName() + '，应为 at_' + mountSlots[slot].join('、at_'),
      )
      let mesh = false
      node.traverse((n) => {
        if (n.getMesh()) mesh = true
      })
      check(mesh, '空挂点 ' + node.getName())
      attached.push(anchor)
    }
  }
  check(
    Math.max(...stats.dimensions) >= 0.02 &&
      Math.max(...stats.dimensions) <= 9 &&
      [...stats.min, ...stats.max].every((x) => Math.abs(x) < 7),
    '装备范围异常，请核对局部原点和单位',
  )
  for (const drive of item.drivers ?? []) {
    const node = uniqueNodes(root, drive.node)
    check(
      node.getParentNode() && !node.getMesh() && node.listChildren().length,
      '驱动节点必须是挂点或其下带网格的独立空物体 ' + drive.node,
    )
  }
  for (const name of item.paint ?? []) check(stats.materials.includes(name), '缺少换色材质 ' + name)
  return attached
}
export function prepareLayout(delivery, docs, notes) {
  const { pack, target } = delivery
  if (target === 'character') {
    pack.avatar ??= { rig: 'native' }
    readLibrary([pack])
    normalizePilot(docs.character, pack.avatar, notes)
    rootSkinMeshes(docs.character)
    verifyCharacter(docs.character, pack.avatar)
  } else {
    const required = target === 'suit' ? slots : [target]
    check(sameNames(Object.keys(docs), required), '文件部位不匹配，应为 ' + required.join('、'))
    for (const slot of required) normalize(docs[slot], slot, notes)
    pack.items ??= required.map((slot) =>
      guess(docs[slot], slot, target === 'suit' ? pack.name + '·' + slotName[slot] : pack.name),
    )
    readLibrary([pack])
    for (const item of pack.items) verifyEquipment(docs[item.slot], item)
    if (pack.items.some((i) => !i.template && !i.rules?.length))
      notes.push('无能力配置的部件只提供外观与拼装')
  }
  return pack
}
