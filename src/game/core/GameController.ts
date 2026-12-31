import { Group, MathUtils, Vector3, Mesh, PlaneGeometry, MeshBasicMaterial, CanvasTexture } from 'three'
import type { Quality } from '../../services/save'
import { QualityControl } from './Quality'
import { gestures } from './gestures'
import { Viewport, loadModel, disposeObjects } from './Viewport'
import { Lab } from '../environment/Lab'
import { Pilot, idlePose } from '../character/Pilot'
import { catalog, characters, character, type Character, type Slot } from '../../config/equipment'
import type { Mode } from '../../stores/game'
import { connected, type AssemblyState, type Project } from '../equipment/assembly'
import { Models, defaults, pilotURL } from '../equipment/Models'
import { Trial } from '../animation/Trial'
import { Propulsion } from '../effects/Propulsion'
import { WornPreview } from '../animation/WornPreview'
import { Reaction } from '../animation/Reaction'
import { Installation } from '../animation/Installation'

function contactShadow() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(2,16,38,.93)')
  gradient.addColorStop(0.5, 'rgba(8,34,69,.57)')
  gradient.addColorStop(1, 'rgba(1,35,66,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const mesh = new Mesh(
    new PlaneGeometry(2.66, 1.63),
    new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.022
  return mesh
}

export class GameController {
  readonly quality = new QualityControl(
    navigator.hardwareConcurrency <= 4 ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 3,
  )
  readonly vp: Viewport
  readonly lab: Lab
  readonly person = new Group()
  private shadow = contactShadow()
  private release: () => void
  private yaw = -0.094
  private zoom = 1
  private time = 0
  private bench = 0
  private torso = false
  private topFraction = 0
  private benchYaw = 0
  private benchZoom = 1
  private mode: Mode = 'home'
  private reach = 0
  private operation = 0
  private target = new Vector3()
  private anim?: Installation
  private reaction = new Reaction()
  readonly preview = new WornPreview()
  private project?: Project
  private exhibit?: AssemblyState
  private testing = false
  private effects: Propulsion
  trial!: Trial
  private response = 0
  pilot?: Pilot
  models!: Models
  readonly pose = idlePose()
  onPick?: (slot: Slot) => void
  onTarget?: () => void
  onPress?: (held: boolean) => void
  private pilots = new Map<string, Pilot>()
  private async prepare(profile: Character) {
    if (this.pilots.has(profile.model)) return
    const model = await loadModel(profile.model)
    if (this.vp.disposed || this.pilots.has(profile.model)) return disposeObjects(model)
    try {
      const pilot = new Pilot(model, profile)
      model.traverse((node) => {
        if (node instanceof Mesh) node.castShadow = true
      })
      this.pilots.set(profile.model, pilot)
    } catch (err) {
      disposeObjects(model)
      throw err
    }
  }
  async init() {
    await this.prepare(character())
    if (this.vp.disposed) return
    this.pilot = this.pilots.get(pilotURL)!
    this.person.add(this.pilot.body)
    this.models = new Models(this.pilot)
    this.vp.scene.add(this.models.table)
    this.anim = new Installation(this.models)
    this.trial = new Trial(this.models, this.pose)
  }
  has(path: string) {
    return this.pilots.has(path) || this.models.has(path)
  }
  async ensure(paths: string[]) {
    const gear: string[] = []
    const tasks: Promise<void>[] = []
    for (const path of new Set(paths)) {
      const profile = Object.values(characters).find((p) => p.model === path)
      if (profile) tasks.push(this.prepare(profile))
      else gear.push(path)
    }
    // Wait for independent resources so usable pieces survive a partial cache miss.
    const results = await Promise.allSettled([...tasks, ...gear.map((path) => this.models.ensure([path]))])
    for (const result of results) if (result.status === 'rejected') throw result.reason
  }
  private changePilot(id: string) {
    const pilot = this.pilots.get(character(id).model)
    if (!pilot) throw new Error('人物资源未就绪')
    this.trial.reset()
    this.models.setPilot(pilot)
    this.pilot?.body.removeFromParent()
    this.pilot = pilot
    this.person.add(pilot.body)
    // Keep the always-available fallback. Reload other profiles on demand, including undo.
    for (const [path, cached] of this.pilots)
      if (cached !== pilot && path !== pilotURL) {
        cached.dispose()
        disposeObjects(cached.body)
        this.pilots.delete(path)
      }
    this.wave()
  }
  constructor(canvas: HTMLCanvasElement, topInset: () => number = () => 0) {
    const vp = (this.vp = new Viewport(canvas))
    this.lab = new Lab(vp.scene)
    this.effects = new Propulsion(vp.scene)
    this.lab.platform.traverse((node) => {
      if (node instanceof Mesh) node.receiveShadow = true
    })
    vp.scene.add(this.person, this.shadow)
    this.release = gestures(canvas, {
      tap: (x, y) => {
        if (this.mode === 'bench') {
          const r = canvas.getBoundingClientRect()
          if (
            Math.abs(x - r.left - r.width / 2) < r.width * 0.33 &&
            Math.abs(y - r.top - r.height / 2) < r.height * 0.32
          )
            this.onTarget?.()
          return
        }
        if (this.mode !== 'home') return
        const slot = this.pilot?.pick(this.vp.camera, canvas, x, y)
        if (slot) this.onPick?.(slot)
      },
      drag: (dx) => {
        this.quality.touch()
        if (this.mode === 'bench') this.benchYaw += dx * 0.011
        else if (this.mode !== 'transform') this.yaw += dx * 0.011
      },
      zoom: (factor) => {
        this.quality.touch()
        if (this.mode === 'bench') this.benchZoom = MathUtils.clamp(this.benchZoom * factor, 0.73, 2.25)
        else if (this.mode !== 'transform') this.zoom = MathUtils.clamp(this.zoom * factor, 0.84, 2.5)
      },
      press: (x, y) => {
        this.quality.touch()
        if (this.mode !== 'bench') return
        const r = canvas.getBoundingClientRect()
        if (
          Math.abs(x - r.left - r.width / 2) < r.width * 0.33 &&
          Math.abs(y - r.top - r.height / 2) < r.height * 0.32
        )
          this.onPress?.(true)
      },
      release: () => this.onPress?.(false),
    })
    vp.start(
      (dt) => this.frame(dt),
      () => {
        // The camera covers the entire background. Slide its framing below
        // the measured header so the top of the helmet clears tall insets.
        this.topFraction = Math.min(0.39, topInset() / canvas.clientHeight)
        this.frame(0)
      },
    )
  }
  sync(project: Project, mode: Mode, work?: AssemblyState, focus = '') {
    this.quality.touch()
    const previous = this.project
    const switched = mode !== this.mode
    const changed =
      previous && (Object.keys(project.worn) as Slot[]).filter((k) => previous.worn[k] !== project.worn[k])
    const slot = changed?.length === 1 && !switched && mode === 'home' ? changed[0] : undefined
    const benchSlot = mode === 'bench' && work ? catalog[work.id].slot : undefined
    const old = work && previous?.works[work.id]
    const added =
      !switched && old && work && old !== work
        ? work.attached.filter((id) => connected(work, id, false) && !connected(old, id, false))
        : []
    const removed =
      !switched && old && work && old !== work
        ? old.attached.filter((id) => connected(old, id, false) && !connected(work, id, false))
        : []
    this.anim?.stop()
    this.reaction.clear()
    this.preview.reset(this.models.dynamics)
    if (this.pilot?.profile.id !== character(project.character).id) this.changePilot(project.character)
    if (slot) this.reaction.start(slot, !!project.worn[slot])
    if (benchSlot && removed.length) this.anim?.remove(benchSlot, removed[0])
    if (slot && previous?.worn[slot]) this.anim?.remove(slot)
    this.mode = mode
    this.exhibit = mode === 'bench' ? work : undefined
    this.torso =
      !!this.exhibit &&
      catalog[this.exhibit.id].slot === 'chest' &&
      (focus.startsWith('core-') || focus.startsWith('shoulders-'))
    if (switched && mode !== 'trial') {
      this.testing = false
      this.benchYaw = 0
      this.benchZoom = 1
      if (mode === 'home' || mode === 'bench') this.trial.reset()
    }
    const stand = this.exhibit && !this.torso ? { work: this.exhibit, focus } : undefined
    this.models.sync(project, stand)
    this.models.releaseUnused(project)
    this.project = project
    if (benchSlot && added.length) this.anim?.assemble(benchSlot, added)
    if (benchSlot)
      this.lab.gripTarget.set(this.torso ? 1.04 : 1.39, this.torso ? 3.76 : 2.97, this.torso ? 0.58 : 1.96)
    if (slot) {
      const heights: Record<Slot, number> = {
        helmet: 4.94,
        chest: 3.8,
        arms: 3.1,
        legs: 1.8,
        boots: 0.77,
        pack: 3.85,
      }
      this.lab.gripTarget.set(slot === 'arms' ? 1.68 : 1.31, heights[slot], slot === 'pack' ? -0.78 : 0.28)
    }
    if (slot && project.worn[slot]) {
      this.anim?.attach(slot)
      this.assist()
    }
    this.lab.training.visible = mode === 'trial'
  }
  setQuality(mode: Quality) {
    this.quality.change(mode)
    this.applyQuality()
  }
  private applyQuality() {
    const { profile, level } = this.quality
    this.effects.particles = profile.particles
    this.vp.scene.environmentIntensity = profile.reflections
    this.vp.shadows(level === 'high')
    this.vp.setResolution(profile.dpr)
  }
  assist() {
    this.operation = 1.4
  }
  wave() {
    this.response = 2.1
  }
  test(hold: boolean) {
    this.testing = hold
    if (!hold && this.mode === 'bench' && this.models) Object.assign(this.models.dynamics, defaults())
  }
  previewOnBody(slot: Slot, action: Parameters<WornPreview['start']>[1]) {
    if (this.mode !== 'home') return
    this.preview.reset(this.models.dynamics)
    this.preview.start(slot, action, this.yaw)
    this.quality.touch()
  }
  picture() {
    this.vp.render()
    return this.vp.canvas.toDataURL('image/png')
  }
  private frame(dt: number) {
    this.time += dt
    this.operation = Math.max(0, this.operation - dt)
    this.response = Math.max(0, this.response - dt)
    this.anim?.update(dt)
    const { camera } = this.vp
    const inTrial = this.mode === 'trial' || this.mode === 'transform'
    if (inTrial) this.trial?.update(dt)
    else this.reaction.update(this.pose, dt)
    if (this.mode === 'home' && this.models) this.preview.update(dt, this.models.dynamics)
    const lift = this.pose.lift
    this.bench = MathUtils.damp(this.bench, this.mode === 'bench' ? 1 : 0, 8, dt)
    this.reach = MathUtils.damp(this.reach, this.operation > 0.3 ? 1 : 0, 9, dt)
    const b = this.bench
    const aspect = Math.max(0.2, camera.aspect)
    const margin = Math.max(0, this.topFraction - (inTrial ? 0.078 : 0.111))
    const handView = this.trial?.handFocus ?? 0
    const size = this.pilot?.profile.scale ?? 1
    const screenHeight =
      ((((7.52 + lift * 0.73 - (this.trial?.focus ?? 0) * 1.35 - handView * 3.9) /
        (inTrial ? 1 : this.zoom)) *
        Math.max(1, (inTrial ? 0.47 : 0.58) / aspect)) /
        (1 - margin)) *
      Math.max(0.91, size)
    const closeHeight = ((this.torso ? 2.1 * size : 3.48) / this.benchZoom) * Math.max(1, 0.74 / aspect)
    const height = MathUtils.lerp(screenHeight, closeHeight, b)
    const z = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)))
    const handX = (this.pose.left - this.pose.right) * 0.67 * handView
    this.target.set(
      handX * size,
      MathUtils.lerp(
        (3.12 + lift * 0.53 - 0.35 * handView) * size + margin * screenHeight * 0.5,
        this.torso ? 3.82 * size : 2.91,
        b,
      ),
      b * (this.torso ? 0.5 : this.lab.pad.z),
    )
    camera.position.copy(this.target)
    camera.position.z += z
    camera.position.y += MathUtils.lerp(0.36, this.torso ? 0.018 : 0.94, b)
    camera.lookAt(this.target)
    this.person.rotation.y = this.torso
      ? this.benchYaw
      : this.yaw + (this.trial?.orbit ?? 0) + this.preview.orbit
    this.person.visible = this.torso || b < 0.45
    this.shadow.visible = this.person.visible
    this.shadow.material.opacity = 1 - Math.min(0.75, lift * 0.4)
    this.vp.fill.intensity = 0.55 * (1 - (this.trial?.stageDim ?? 0) * 0.72)
    this.vp.key.intensity = 1.88 - (this.trial?.stageDim ?? 0) * 0.58
    const waveTime = this.time % 17
    this.pose.wave =
      this.mode !== 'home' || this.reaction.active
        ? 0
        : this.response
          ? Math.min(1, this.response * 3, (2.1 - this.response) * 3)
          : waveTime > 6 && waveTime < 8
            ? Math.min(1, (waveTime - 6) * 3, (8 - waveTime) * 3)
            : 0
    this.pilot?.update(this.time, dt, this.pose)
    if (this.models) {
      const table = this.models.table
      const preview = this.testing && this.exhibit
      const motion = preview ? Math.sin(this.time * 5) : 0
      table.position.set(0, 2.98 + motion * 0.038, 1.95)
      table.rotation.x = motion * 0.068
      table.rotation.z = motion * 0.04
      table.rotation.y =
        this.benchYaw + (this.exhibit && catalog[this.exhibit.id].slot === 'pack' ? Math.PI : 0)
      const d = this.models.dynamics
      if (!inTrial) {
        d.grip = this.pose.grip
        if (!this.preview.active) d.power = this.testing ? 1 : 0
        if (this.testing) {
          d.spin += dt * 9
          d.grip = 1
          d.open = 1
          d.nozzle = 1
          d.freeze = d.dash = d.deploy = d.brace = d.claw = 1
          d.visor = Math.min(1, d.visor + dt * 2.5)
          d.lamp = true
          d.ears = [0.51, 0.51]
        }
      }
      this.models.update(this.time)
      this.effects.update(this.models, this.pilot!, this.trial, this.lab, this.time)
    }
    const moving =
      inTrial ||
      this.testing ||
      this.preview.active ||
      this.reaction.active ||
      this.pose.wave > 0 ||
      !!this.anim?.active ||
      this.operation > 0
    if (this.quality.frame(dt, moving)) this.applyQuality()
    this.vp.fps = this.quality.rate
    if (this.vp.stats && this.models) {
      const data = this.vp.canvas.dataset
      const d = this.models.dynamics
      data.character = this.pilot!.profile.id
      data.freeze = this.trial.freeze.toFixed(2)
      data.dash = this.trial.dash.toFixed(2)
      data.wing = (this.models.pivot('foldL')?.rotation.z ?? 0).toFixed(2)
      data.quality = this.quality.level
      data.yaw = this.person.rotation.y.toFixed(3)
      data.zoom = (this.mode === 'bench' ? this.benchZoom : this.zoom).toFixed(3)
      data.spin = d.spin.toFixed(3)
      data.visor = d.visor.toFixed(2)
      data.rail = d.open.toFixed(2)
      data.power = d.power.toFixed(2)
      data.action = this.trial.active ?? ''
      data.hold = this.trial.hold.toFixed(2)
      data.lift = this.pose.lift.toFixed(2)
      data.dive = this.trial.dive.toFixed(2)
      data.jet = this.trial.jet.toFixed(2)
      data.boots = this.trial.boots.toFixed(2)
      data.grip = d.grip.toFixed(2)
      data.hidden = String(d.hideLoose)
      data.testing = String(this.testing)
      data.preview = d.previewSlot ?? ''
      data.exhibitScale = this.models.table.visible ? this.models.table.scale.x.toFixed(2) : '0'
      data.installing = String(!!this.anim?.active)
    }
    this.lab.update(
      this.time,
      this.torso ? 0 : b,
      this.reach,
      this.operation > 0.45 ? 1 : 0,
      this.trial?.dive ?? 0,
    )
  }
  dispose() {
    this.release()
    this.anim?.dispose()
    this.models?.dispose()
    for (const pilot of this.pilots.values()) {
      pilot.dispose()
      pilot.body.removeFromParent()
      disposeObjects(pilot.body)
    }
    this.pilots.clear()
    this.vp.dispose()
  }
}
