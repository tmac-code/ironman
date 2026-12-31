import {
  Color,
  CylinderGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import type { Models } from '../equipment/Models'
import type { Pilot } from '../character/Pilot'
import type { Trial } from '../animation/Trial'
import type { Lab } from '../environment/Lab'
import { sides } from '../../config/equipment'

function plasma() {
  const cone = new CylinderGeometry(0.175, 0.012, 1.65, 16, 5, true).translate(0, -0.825, 0)
  const material = new ShaderMaterial({
    uniforms: { tick: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying float power;
      varying vec3 tint;
      varying float center;
      uniform float tick;
      void main(){
        vec3 pos=position;
        power=uv.y;
        tint=instanceColor;
        pos.y *= 1.+.072*sin(tick*20.+pos.x*9.);
        pos.x += (1.-power)*.046*cos(power*8.+tick*15.);
        vec4 viewPos=modelViewMatrix*instanceMatrix*vec4(pos,1.);
        vec3 n=normalize(normalMatrix * mat3(instanceMatrix) * normal);
        center=abs(dot(n, normalize(-viewPos.xyz)));
        gl_Position=projectionMatrix*viewPos;
      }`,
    fragmentShader: `
      varying float power;
      varying float center;
      varying vec3 tint;
      void main(){
        float tip=smoothstep(.02,.62,power);
        float core=smoothstep(.35,1.06,center*power+.27*power);
        gl_FragColor=vec4(mix(tint,vec3(1.),core),(.34+.62*center)*tip);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new InstancedMesh(cone, material, 6)
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}

/** Local sockets drive all six jet cones, the droplets and the training block. */
export class Propulsion {
  private jets = plasma()
  private drops = new InstancedMesh(
    new SphereGeometry(0.052, 7, 5),
    new MeshBasicMaterial({ color: 0x85faff, transparent: true, opacity: 0.81 }),
    40,
  )
  private crystals = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshStandardMaterial({
      color: 0x99efff,
      emissive: 0x166eb2,
      metalness: 0.11,
      roughness: 0.12,
      flatShading: true,
      transparent: true,
      opacity: 0.91,
    }),
    22,
  )
  private point = new Object3D()
  private a = new Vector3()
  private b = new Vector3()
  private tint = new Color()
  particles = 24
  constructor(parent: Object3D) {
    this.drops.frustumCulled = false
    this.drops.visible = false
    this.crystals.frustumCulled = false
    this.crystals.visible = false
    parent.add(this.jets, this.drops, this.crystals)
  }
  private plume(nozzle: Object3D | undefined, strength: number, color: string, sole?: number) {
    if (!nozzle || strength < 0.04) return
    const p = this.point,
      small = sole !== undefined
    p.position.set(0, small ? -0.323 : -0.24, sole ?? 0)
    nozzle.localToWorld(p.position)
    nozzle.getWorldQuaternion(p.quaternion)
    const size = (small ? 0.63 : 1) * Math.max(0.24, strength)
    p.scale.set(size, size * (small ? 1 : 1.12), size)
    p.updateMatrix()
    this.jets.setColorAt(this.jets.count, this.tint.set(color))
    this.jets.setMatrixAt(this.jets.count++, p.matrix)
  }
  update(models: Models, pilot: Pilot, trial: Trial, lab: Lab, t: number) {
    const plume = this.jets
    plume.count = 0
    if (trial.jet > 0.04 || trial.boots > 0.04) {
      const main = models.modules('pack')[0]?.work.colors.light || '#02ceff'
      const boot = models.modules('boots')[0]?.work.colors.light || '#02ceff'
      for (const s of sides) {
        this.plume(models.pivot('nozzle' + s), trial.jet, main)
        this.plume(pilot.bones['foot' + s], trial.boots, boot, 0.28)
        this.plume(pilot.bones['foot' + s], trial.boots, boot, -0.09)
      }
    }
    plume.visible = plume.count > 0
    if (plume.visible) {
      plume.material.uniforms.tick.value = t
      plume.instanceMatrix.needsUpdate = true
      plume.instanceColor!.needsUpdate = true
    }
    if (lab.training.visible) this.positionBlock(models, pilot, trial, lab)
    const frost = trial.freeze > 0.04
    this.crystals.visible = frost
    if (frost) {
      const p = this.point
      for (let i = 0; i < this.crystals.count; i++) {
        const angle = i * 2.4
        const growth = trial.freeze * (0.91 + 0.09 * Math.sin(i + t * 6))
        const radius = (i < 15 ? 0.31 : 0.16) * growth
        p.position.copy(lab.block.position)
        p.position.x += Math.cos(angle) * radius
        p.position.z += Math.sin(angle) * radius
        p.position.y += (i < 15 ? 0.04 : 0.25) * growth
        p.rotation.set(0.29 * Math.sin(angle), angle, 0.46 * Math.cos(angle))
        p.scale.set(0.18, 0.42 + 0.14 * Math.sin(3.47 * i), 0.19).multiplyScalar(growth)
        p.updateMatrix()
        this.crystals.setMatrixAt(i, p.matrix)
      }
      this.crystals.instanceMatrix.needsUpdate = true
    }
    const spray = trial.spray > 0.05 || frost
    const dash = trial.dash > 0.06
    const bubbles = trial.dive > 0.05 || trial.active === 'propeller'
    this.drops.visible = spray || bubbles || dash
    if (this.drops.visible) {
      const p = this.point
      p.quaternion.identity()
      this.drops.count = this.particles
      for (let i = 0; i < this.particles; i++) {
        const a = i * 2.398,
          u = (t * (dash ? 2.45 : spray ? 1.5 : 0.54) + i / this.particles) % 1
        p.scale.setScalar((0.85 + 0.49 * Math.cos(a)) * (spray ? Math.max(trial.freeze, trial.spray) : 1))
        if (dash) {
          p.position.set(Math.cos(a) * 1.44, 2.97 + 2.17 * Math.sin(a), 2.2 - u * 5.5)
          pilot.body.localToWorld(p.position)
          pilot.body.getWorldQuaternion(p.quaternion)
          p.scale.set(0.26, 0.26, 7).multiplyScalar(trial.dash * Math.sin(Math.PI * u))
        } else if (spray) {
          const hand = pilot.bones[i % 2 ? 'handL' : 'handR']
          hand.localToWorld(p.position.set(0, -0.27, 0.07))
          p.position.lerp(lab.block.position, u)
          p.position.x += 0.058 * Math.sin(a)
          p.position.y += 2.09 * u * (1 - u)
          p.position.z += 0.6 * u * (1 - u)
        } else p.position.set(Math.sin(a) * (1.1 + 0.17 * Math.sin(t + a)), u * 6, 0.93 * Math.cos(a))
        p.updateMatrix()
        this.drops.setMatrixAt(i, p.matrix)
      }
      this.drops.instanceMatrix.needsUpdate = true
    }
  }
  private positionBlock(models: Models, pilot: Pilot, trial: Trial, lab: Lab) {
    const { block } = lab
    const two = trial.active === 'carry'
    const arm = trial.active === 'claw'
    const raised = trial.hold
    const size = two ? 1.56 : arm ? 1.28 : trial.assisted ? 1.09 : 0.76
    block.visible = trial.hasBlock
    if (!block.visible) return
    block.scale.setScalar(size)
    block.position.set(1.32, size * 0.41, 0.77)
    block.quaternion.identity()
    if (!raised) return
    const points = [this.a, this.b]
    let count = 0
    for (const s of sides) {
      if (arm) {
        const tip = models.pivot('auxFore' + s)
        if (tip) tip.localToWorld(points[count++].set((s === 'L' ? 1 : -1) * 0.113, 0.744, 0.3))
      } else if (two || trial.usingHand(s)) {
        pilot.bones['hand' + s].localToWorld(points[count++].set(0, -0.16, -0.04))
      }
    }
    if (!count) return
    if (count === 2) {
      const width = this.a.distanceTo(this.b)
      this.a.lerp(this.b, 0.5)
      block.scale.x += (Math.max(0.3, (width - (arm ? 0.04 : 0.26)) / 0.8) - size) * raised
    } else {
      pilot.body.getWorldDirection(this.b)
      this.a.addScaledVector(this.b, 0.34 * size)
    }
    block.position.lerp(this.a, raised)
    block.quaternion.slerp(pilot.body.getWorldQuaternion(this.point.quaternion), raised)
  }
}
