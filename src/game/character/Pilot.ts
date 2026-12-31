import {
  AnimationClip,
  AnimationMixer,
  Bone,
  Group,
  MathUtils,
  NumberKeyframeTrack,
  Object3D,
  Raycaster,
  Vector2,
  Vector3,
  Quaternion,
  Mesh,
  MeshStandardMaterial,
  Matrix4,
  SkinnedMesh,
} from 'three'
import { joints, anchors } from '../../config/content'
import { sides, character, type Character, type Slot } from '../../config/equipment'
import { batchRigid, skinRigid } from '../core/rigid'
import type { PerspectiveCamera } from 'three'

export interface Pose {
  wave: number
  grip: number
  bend: number
  lift: number
  reach: number
  look: number
  fly: number
  toe: number
  carry: number
  swim: number
  left: number
  right: number
}
export const idlePose = (): Pose => ({
  wave: 0,
  grip: 0,
  bend: 0,
  lift: 0,
  reach: 0,
  look: 0,
  fly: 0,
  toe: 0,
  carry: 0,
  swim: 0,
  left: 1,
  right: 1,
})
const anchorSlot: Record<string, Slot> = {
  head: 'helmet',
  spine: 'chest',
  pelvis: 'legs',
  arm: 'arms',
  fore: 'arms',
  hand: 'arms',
  shin: 'legs',
  thigh: 'legs',
  foot: 'boots',
}

export class Pilot {
  readonly bones: Record<string, Object3D> = Object.create(null)
  readonly sockets: Record<string, Object3D> = Object.create(null)
  readonly rest = new Map<string, Vector3>()
  private readonly transforms: { node: Object3D; before: Quaternion; after: Quaternion }[] = []
  private readonly morphs: { weights: number[]; index: number; blink: boolean }[] = []
  private readonly eyeScale: number[]
  private readonly coverScale: Record<string, Vector3> = {}
  private readonly hip: Vector3
  private readonly hipFrame: Matrix4
  private readonly hair: { scale: Vector3; y: number }
  private readonly stride: number
  private readonly shift = new Vector3()
  readonly profile: Character
  readonly body: Group
  private readonly mixer: AnimationMixer
  private ray = new Raycaster()
  constructor(root: Group, profile: Character = character()) {
    this.body = root
    this.profile = profile
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (
          material instanceof MeshStandardMaterial &&
          profile.materials &&
          Object.hasOwn(profile.materials, material.name)
        )
          material.color.set(profile.materials[material.name])
      }
      for (const name of [profile.blink, profile.smile]) {
        if (!name) continue
        const index = node.morphTargetDictionary?.[name]
        if (typeof index === 'number' && node.morphTargetInfluences)
          this.morphs.push({ weights: node.morphTargetInfluences, index, blink: name === profile.blink })
      }
    })
    if (profile.rig === 'rigid') this.batch(root)
    // Compute the rest frame once. A native armature may use different local axes
    // for each bone. Sockets and pose deltas are expressed in the same Y-up frame.
    root.updateWorldMatrix(true, true)
    const b = this.bones
    for (const key of joints) {
      const name = profile.bones?.[key] ?? key
      const joint = root.getObjectByName(name)
      if (!joint) {
        if (anchors.some((a) => a === key)) throw new Error('人物缺少关节 ' + name)
        b[key] = new Object3D()
        continue
      }
      b[key] = joint
      const slot = anchorSlot[key.replace(/[LR]$/, '')]
      if (!slot && !key.startsWith('digits')) continue
      if (slot) {
        joint.userData.slot = slot
        const socket = new Group()
        socket.name = 'socket_' + key
        socket.quaternion.copy(joint.getWorldQuaternion(new Quaternion())).invert()
        socket.scale.setScalar(1 / joint.getWorldScale(new Vector3()).x)
        this.rest.set(key, joint.getWorldPosition(new Vector3()))
        joint.add(socket)
        this.sockets[key] = socket
      }
      if (key !== 'pelvis' && profile.rig === 'native')
        this.transforms.push({
          node: joint,
          before: joint.parent!.getWorldQuaternion(new Quaternion()).invert(),
          after: joint.getWorldQuaternion(new Quaternion()),
        })
    }
    this.eyeScale = sides.map((side) => b['eye' + side].scale.y)
    for (const key of ['palmL', 'palmR', 'hairAccessory']) this.coverScale[key] = b[key].scale.clone()
    this.hip = b.pelvis.position.clone()
    this.hipFrame = b.pelvis.parent!.matrixWorld.clone().invert().setPosition(0, 0, 0)
    this.stride = this.rest.get('thighL')!.y - this.rest.get('footL')!.y
    this.hair = { scale: b.hair.scale.clone(), y: b.hair.position.y }
    root.scale.multiplyScalar(profile.scale ?? 1)
    this.mixer = new AnimationMixer(b.spine)
    const y = b.spine.scale.y
    const breath = new AnimationClip('breath', 3.6, [
      new NumberKeyframeTrack('.scale[y]', [0, 1.65, 3.6], [y, y * 1.012, y]),
    ])
    this.mixer.clipAction(breath).play()
  }
  helmet(on: boolean) {
    this.cover('hairAccessory', on)
    const hair = this.bones.hair
    hair.scale.copy(this.hair.scale)
    if (on) hair.scale.multiply(this.shift.set(0.87, 0.65, 0.85))
    hair.position.y = this.hair.y - (on ? 0.01 : 0)
  }
  cover(key: 'hairAccessory' | 'palmL' | 'palmR', on: boolean) {
    const node = this.bones[key]
    node.visible = !on
    // A skinned surface remains visible if just its driving bone is hidden.
    node.scale.copy(this.coverScale[key])
    if (on && node instanceof Bone && this.profile.rig === 'native') node.scale.multiplyScalar(0.001)
  }
  private batch(root: Group) {
    const surfaces = batchRigid(root, 0.015, 0.68)
    const nodes: Object3D[] = []
    root.traverse((n) => {
      if (n !== root && n.children.length) nodes.push(n)
    })
    for (const node of nodes) {
      const bone = new Bone()
      bone.name = node.name
      bone.position.copy(node.position)
      bone.quaternion.copy(node.quaternion)
      bone.scale.copy(node.scale)
      bone.add(...node.children)
      node.parent!.add(bone)
      node.removeFromParent()
      bone.userData.slot = anchorSlot[node.name.replace(/[LR]$/, '')]
      this.bones[bone.name] = bone
    }
    skinRigid(
      root,
      surfaces.filter(({ mesh }) => !mesh.parent?.name.match(/^(palm|digits|hairAccessory)/)),
    )
  }
  pick(camera: PerspectiveCamera, canvas: HTMLCanvasElement, x: number, y: number): Slot | undefined {
    const rect = canvas.getBoundingClientRect()
    this.ray.setFromCamera(
      new Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2),
      camera,
    )
    for (const hit of this.ray.intersectObject(this.body, true)) {
      let node: Object3D | null = hit.object
      if (hit.object instanceof SkinnedMesh && hit.face) {
        const weights = hit.object.geometry.getAttribute('skinWeight')
        const indices = hit.object.geometry.getAttribute('skinIndex')
        let best = 0
        for (let i = 1; i < weights.itemSize; i++)
          if (weights.getComponent(hit.face.a, i) > weights.getComponent(hit.face.a, best)) best = i
        node = hit.object.skeleton.bones[indices.getComponent(hit.face.a, best)]
      }
      let chosen: Slot | undefined
      while (node) {
        if (!node.visible) {
          chosen = undefined
          break
        }
        chosen ??= node.userData.slot
        node = node.parent
      }
      if (chosen) return chosen
    }
  }
  update(t: number, dt: number, p: Pose) {
    this.mixer.update(dt)
    const b = this.bones
    const blink = Math.max(0.03, Math.min(1, Math.abs((t % 4.8) - 3.64) * 9))
    if (!this.profile.blink) {
      b.eyeL.scale.y = this.eyeScale[0] * blink
      b.eyeR.scale.y = this.eyeScale[1] * blink
    }
    for (const m of this.morphs) m.weights[m.index] = m.blink ? 1 - blink : Math.max(p.wave, p.fly * 0.45)
    for (const tr of this.transforms) tr.node.quaternion.identity()
    b.head.rotation.set(
      -0.028 + 0.023 * Math.sin(t * 1.7) + p.look * 0.33,
      0.095 * Math.sin(t * 0.78) - 0.075,
      0.039 * Math.sin(t * 0.92) + 0.033,
    )
    const flex = 0.74 * p.bend
    this.shift.set(0, -this.stride * (1 - Math.cos(flex)) + p.lift + p.toe * 0.105, -0.115 * Math.sin(flex))
    b.pelvis.position.copy(this.hip).add(this.shift.applyMatrix4(this.hipFrame))
    b.spine.rotation.set(
      0.12 * p.bend + 0.107 * p.fly,
      0.025 * Math.sin(t * 0.8) - 0.071 * p.fly,
      -0.045 * p.fly,
    )
    for (const side of sides) {
      const s = side === 'L' ? 1 : -1
      const wave = s === -1 ? p.wave : 0
      const raise = wave * 0.96
      const arm = side === 'L' ? p.left : p.right
      const reach = p.reach * arm
      const curl = p.carry * arm
      b['arm' + side].rotation.set(
        -0.05 - reach * 0.94 + wave * 0.14 + (0.19 * s - 0.04) * p.fly,
        -s * curl * 0.135,
        s *
          (0.022 +
            0.018 * Math.sin(t * 1.8) +
            raise +
            p.fly * (s === -1 ? 0.44 : 0.28) +
            reach * 0.04 -
            0.124 * curl),
      )
      b['fore' + side].rotation.set(
        -0.208 - 0.055 * s * (1 - curl) - reach * 0.48,
        -s * 0.09,
        s * (-0.112 + wave * (1.42 + Math.sin(t * 9) * 0.26)),
      )
      b['hand' + side].rotation.set(
        -0.045 - 0.28 * curl - 0.19 * p.fly,
        s * (0.28 + 0.86 * curl + 0.3 * p.fly),
        wave * Math.sin(t * 12) * 0.27,
      )
      b['digits' + side].rotation.x = MathUtils.lerp(0.03, 1.72, p.grip * arm)
      b['thigh' + side].rotation.x = -flex - p.fly * (s === -1 ? 1.22 : -0.084) + s * p.swim * 0.33
      b['shin' + side].rotation.x = 2 * flex + p.fly * (s === -1 ? 0.68 : 0.24) - s * p.swim * 0.19
      b['foot' + side].rotation.set(-flex + p.toe * 0.34 + p.fly * (s === -1 ? -0.27 : 0.19), 0.14 * s, 0)
    }
    for (const tr of this.transforms) tr.node.quaternion.premultiply(tr.before).multiply(tr.after)
  }
  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.bones.spine)
  }
}
