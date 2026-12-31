import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Fog,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three'
import { group, Shapes } from '../core/shapes'

const navy = '#183457',
  shell = '#c1d8ee',
  frame = '#5c7faa',
  dark = '#24486b',
  gold = '#ffae1a',
  light = '#43ebff'
const pi = Math.PI

/** Distant skyline, drawn once on the window backdrop to avoid tiny meshes. */
function skyline() {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 896
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const sky = ctx.createLinearGradient(0, 0, 0, 896)
  sky.addColorStop(0, '#2e94f1')
  sky.addColorStop(0.46, '#98d8ff')
  sky.addColorStop(0.77, '#f0faff')
  sky.addColorStop(1, '#94c7ec')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 1536, 896)
  let seed = 42
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  for (let i = 0; i < 32; i++) {
    const x = rnd() * 1580,
      y = 120 + rnd() * 420
    for (let n = 0; n < 6; n++) {
      ctx.fillStyle = 'rgba(255,255,255,.37)'
      ctx.beginPath()
      ctx.ellipse(x + n * 24, y - rnd() * 26, 38 + rnd() * 40, 10 + rnd() * 36, 0, 0, 2 * pi)
      ctx.fill()
    }
  }
  for (let layer = 0; layer < 3; layer++) {
    for (let x = -30; x < 1550;) {
      const width = 18 + rnd() * 54,
        y = 575 + layer * 66 - rnd() * 170
      ctx.fillStyle = ['#d4e8f5', '#a6d2f6', '#8ebbe2'][layer]
      ctx.fillRect(x, y, width, 896 - y)
      ctx.fillStyle = '#ffffff66'
      ctx.fillRect(x + 3, y + 3, width * 0.24, 896 - y)
      ctx.fillRect(x + width * 0.4, y - 20, 5, 26)
      for (let h = y + 8; h < 896; h += 18) ctx.fillRect(x + width * 0.37, h, width * 0.53, 6)
      x += width + 4 + rnd() * 18
    }
  }
  // Blur once after drawing, rather than allocating a filtered layer per window.
  ctx.filter = 'blur(4px)'
  ctx.drawImage(canvas, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

class RobotArm {
  readonly base: Group
  readonly elbow: Group
  readonly tip: Group
  readonly fingers: Group[] = []
  constructor(
    parent: Group,
    readonly side: number,
  ) {
    this.base = group(parent, side * 3.25, 0.58, -0.85)
    this.elbow = group(this.base, 0, 2.15, 0)
    this.tip = group(this.elbow, 0, 1.68, 0)
    for (const [segment, length] of [
      [this.base, 2.15],
      [this.elbow, 1.68],
    ] as const) {
      const body = new Shapes()
      body.cyl(navy, [0, 0, 0], 0.305, 0.305, 0.45, 16, [pi / 2, 0, 0])
      body.cyl(shell, [0, 0, 0.245], 0.227, 0.227, 0.08, 16, [pi / 2, 0, 0])
      body.cyl(frame, [0, 0, 0.29], 0.155, 0.155, 0.05, 16, [pi / 2, 0, 0])
      body.cyl(dark, [0, length * 0.5, 0], 0.13, 0.16, length - 0.24, 10)
      body.cyl(gold, [0, length * 0.48, 0], 0.195, 0.25, length - 0.63, 8)
      body.box(navy, [0, length * 0.49, 0.213], [0.145, length * 0.44, 0.07])
      body.box(light, [0, length * 0.5, 0.254], [0.055, length * 0.31, 0.02])
      body.finish(segment)
    }
    const hand = new Shapes()
    hand.cyl(dark, [0, 0, 0], 0.17, 0.25, 0.33, 12)
    hand.cyl(gold, [0, 0.16, 0], 0.215, 0.215, 0.115, 12)
    hand.finish(this.tip)
    for (const s of [-1, 1]) {
      const finger = group(this.tip, s * 0.15, 0.18, 0)
      const claw = new Shapes()
      claw.box(dark, [s * 0.055, 0.113, 0], [0.08, 0.285, 0.1], [0, 0, -s * 0.42])
      claw.box(frame, [s * 0.06, 0.315, 0], [0.07, 0.19, 0.09], [0, 0, s * 0.6])
      claw.finish(finger)
      this.fingers.push(finger)
    }
  }
  update(t: number, reach: number, grip: number, height: number, depth: number, width: number, park: number) {
    // Two-link inverse kinematics, with the grippers pointing at opposite edges of the work.
    const side = this.side
    const lift = Math.max(0.58, height - 3.02)
    const dx = 2.66 - width,
      dy = height - lift
    const bend = Math.acos(
      MathUtils.clamp((dx * dx + dy * dy - 2.15 ** 2 - 1.68 ** 2) / (2 * 2.15 * 1.68), -0.99, 0.99),
    )
    const turn = Math.atan2(dx, dy) - Math.atan2(1.68 * Math.sin(bend), 2.15 + 1.68 * Math.cos(bend))
    this.base.position.set(
      side * MathUtils.lerp(3.28, 2.66, reach),
      MathUtils.lerp(0.58, lift, reach),
      MathUtils.lerp(-0.95, depth, reach),
    )
    this.base.rotation.z = side * MathUtils.lerp(0.08 + 0.04 * Math.sin(t + side) - 0.195 * park, turn, reach)
    this.elbow.rotation.z = side * MathUtils.lerp(0.63 + 0.06 * Math.sin(t * 0.7), bend, reach)
    this.tip.rotation.z = side * MathUtils.lerp(1.7, pi / 2 - turn - bend, reach)
    this.fingers.forEach((f, i) => {
      f.rotation.z = (i === 0 ? -1 : 1) * (0.48 * grip - 0.25)
    })
  }
}

export class Lab {
  gripTarget = new Vector3(1.39, 3, 0.54)
  private arms: RobotArm[]
  private parked = 0
  private lastTime = 0
  private halo: Mesh<RingGeometry, MeshBasicMaterial>
  readonly platform: Group
  readonly bench: Group
  readonly training: Group
  private readonly room: Group
  private readonly water: Mesh<PlaneGeometry, MeshBasicMaterial>
  readonly block: Group
  readonly pad = new Vector3(0, 2.14, 1.95)
  private readonly display: Group

  constructor(scene: Scene) {
    scene.background = new Color('#82c5f0')
    scene.fog = new Fog('#9edaff', 12.7, 32)
    this.room = group(scene)
    const windowPlane = new Mesh(
      new PlaneGeometry(34, 19.83),
      new MeshBasicMaterial({ map: skyline(), fog: false }),
    )
    windowPlane.position.set(0, 4.55, -14)
    this.room.add(windowPlane)
    const structure = new Shapes(),
      strips = new Shapes()
    structure.cyl('#a3c5df', [0, -0.57, 0], 14, 14, 0.16, 64)
    for (const radius of [3.45, 5.8, 6.4, 8]) {
      structure.add(new TorusGeometry(radius, 0.042, 4, 64), navy, [0, -0.47, 0], [pi / 2, 0, 0])
      strips.add(new TorusGeometry(radius + 0.13, 0.022, 4, 64), light, [0, -0.47, 0], [pi / 2, 0, 0])
    }
    for (const r of [5.4, 5.9]) {
      structure.add(new TorusGeometry(r, 0.19, 8, 48, pi), frame, [0, 1.13, -5.1])
      strips.add(new TorusGeometry(r - 0.135, 0.045, 5, 48, pi), '#efffff', [0, 1.13, -4.94])
    }
    for (let i = -5; i <= 5; i++) {
      const angle = i * 0.228,
        x = 7 * Math.sin(angle),
        z = -7 * Math.cos(angle)
      structure.box(shell, [x, 0.18, z], [1.61, 1.26, 0.68], [0, -angle, 0])
      structure.box(frame, [x, 0.57, z + 0.14], [1.6, 0.45, 0.48], [0, -angle, 0])
      strips.box(light, [x, 0.76, z + 0.44], [1.36, 0.07, 0.1], [0, -angle, 0])
      if (i !== 0) structure.box('#a9c4df', [x * 1.09, 4.2, z], [0.115, 9.3, 0.35], [0, -angle, -i * 0.055])
    }
    for (const side of [-1, 1]) {
      const x = 3.85 * side
      structure.box(dark, [x, 1.5, -3.96], [2.05, 3.9, 1])
      structure.box(shell, [x, 3.41, -3.96], [2.22, 0.32, 1.2])
      structure.box(frame, [x, 1, -3.4], [1.96, 2.95, 0.22])
      for (let i = 0; i < 4; i++) {
        structure.box(navy, [x, 0.1 + 0.76 * i, -3.29], [1.73, 0.61, 0.09])
        structure.box('#aec7df', [x, 0.23 + 0.76 * i, -3.22], [1.38, 0.13, 0.08])
        strips.box(light, [x - 0.53 * side, 0.02 + 0.76 * i, -3.2], [0.22, 0.081, 0.07])
      }
      structure.cyl(dark, [3.25 * side, 0.02, -0.85], 0.57, 0.71, 0.94, 20)
      structure.cyl(gold, [3.25 * side, 0.42, -0.85], 0.44, 0.56, 0.22, 20)
    }
    structure.finish(this.room)
    strips.finish(this.room, true)
    this.display = group(this.room)
    for (const s of [-1, 1]) {
      const display = group(this.display, 2.54 * s, 2.12, -3.86)
      display.rotation.y = -s * 0.59
      const pane = new Mesh(
        new PlaneGeometry(1.15, 1.38),
        new MeshBasicMaterial({
          color: 0x188ee0,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      )
      display.add(pane)
      const marks = new Shapes()
      for (const w of [-1, 1]) {
        marks.box('#acfaff', [w * 0.57, 0, 0.01], [0.022, 1.38, 0.015])
        marks.box('#acfaff', [0, w * 0.68, 0.01], [1.15, 0.022, 0.015])
      }
      for (let k = 0; k < 4; k++)
        marks.box(light, [-0.06 * k, -0.52 + k * 0.09, 0.01], [0.93 - 0.12 * k, 0.022, 0.02])
      marks.add(new RingGeometry(0.235, 0.265, 16), '#a9f9ff', [0, 0.21, 0.01])
      marks.add(new RingGeometry(0.168, 0.182, 6), '#ffffff', [0, 0.21, 0.01])
      marks.finish(display, true)
    }
    this.arms = [new RobotArm(this.room, -1), new RobotArm(this.room, 1)]

    this.platform = group(scene)
    const pad = new Shapes(),
      neon = new Shapes()
    pad.cyl(navy, [0, -0.38, 0], 2.26, 2.43, 0.19, 48)
    pad.cyl(shell, [0, -0.21, 0], 2.18, 2.29, 0.2, 48)
    pad.cyl(dark, [0, -0.08, 0], 2.13, 2.2, 0.09, 48)
    pad.cyl('#456584', [0, -0.035, 0], 1.79, 1.87, 0.065, 48)
    pad.cyl('#64809c', [0, -0.023, 0], 1.44, 1.46, 0.049, 48)
    for (let i = 0; i < 24; i++) {
      const a = (i * pi) / 12
      const at = (r: number, y: number): [number, number, number] => [Math.sin(a) * r, y, Math.cos(a) * r]
      pad.box(i % 3 ? shell : frame, at(2.02, -0.042), [0.49, 0.116, 0.24], [0, a, 0])
      if (i % 3 === 0) neon.box(light, at(2.146, -0.034), [0.28, 0.05, 0.028], [0, a, 0])
      neon.box(i % 3 ? light : gold, at(2.255, -0.218), [0.29, 0.056, 0.074], [0, a, 0])
    }
    for (const r of [1.23, 1.49, 1.828])
      neon.add(new RingGeometry(r, r + 0.035, 64), light, [0, 0.006, 0], [-pi / 2, 0, 0])
    pad.finish(this.platform)
    neon.finish(this.platform, true)
    this.halo = new Mesh(
      new RingGeometry(1.49, 1.57, 64),
      new MeshBasicMaterial({
        color: 0x38ecff,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.halo.rotation.x = -pi / 2
    this.halo.position.y = 0.012
    this.platform.add(this.halo)

    this.bench = group(scene, 0, -3.4, this.pad.z)
    const desk = new Shapes()
    desk.cyl(navy, [0, 1, 0], 1.4, 1, 1.68)
    desk.cyl(frame, [0, 1.78, 0], 1.75, 1.48, 0.29)
    desk.cyl(gold, [0, 1.929, 0], 1.744, 1.75, 0.1)
    desk.cyl(dark, [0, 2, 0], 1.57, 1.7, 0.104)
    desk.cyl(shell, [0, 2.06, 0], 1.28, 1.36, 0.09)
    desk.cyl(frame, [0, 2.111, 0], 1.16, 1.22, 0.06)
    desk.add(new RingGeometry(0.97, 1.025, 48), light, [0, 2.143, 0], [-pi / 2, 0, 0])
    desk.finish(this.bench)
    this.training = group(scene)
    this.training.visible = false
    this.block = group(this.training, 1.26, 0.41, 1)
    const crate = new Shapes()
    crate.box(gold, [0, 0, 0], [0.8, 0.8, 0.8])
    for (const x of [-0.25, 0.25]) crate.box(navy, [x, 0, 0], [0.12, 0.82, 0.82])
    crate.box(light, [0, 0, 0.43], [0.24, 0.12, 0.03])
    crate.finish(this.block)
    this.water = new Mesh(
      new PlaneGeometry(32, 20),
      new MeshBasicMaterial({
        color: 0x007bbc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    )
    this.water.position.set(0, 3, 3.5)
    scene.add(this.water)
    this.water.visible = false
  }

  update(t: number, bench: number, reach: number, grip: number, underwater: number) {
    this.bench.position.y = -3.4 * (1 - bench)
    this.bench.visible = bench > 0.001
    this.halo.material.opacity = 0.43 + 0.18 * Math.sin(t * 2)
    this.display.position.y = 0.047 * Math.sin(t * 1.25)
    const { x, y, z } = this.gripTarget
    const dt = t - this.lastTime
    this.lastTime = t
    this.parked = MathUtils.damp(this.parked, this.training.visible ? 1 : 0, 6, Math.max(0, dt))
    this.arms.forEach((arm) => arm.update(t, reach, grip, y, z, x, this.parked))
    this.water.visible = underwater > 0.01
    this.water.material.opacity = underwater * 0.41
  }
}
