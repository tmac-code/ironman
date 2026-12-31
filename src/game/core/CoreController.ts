import { MathUtils, Mesh, type MeshStandardMaterial } from 'three'
import { Viewport, disposeObjects, loadModel } from './Viewport'
import { gestures } from './gestures'

export class CoreController {
  private readonly viewport: Viewport
  private removeGestures?: () => void
  active = false

  constructor(canvas: HTMLCanvasElement) {
    this.viewport = new Viewport(canvas)
  }

  async start(toggle: () => void) {
    const vp = this.viewport
    const model = await loadModel('/models/equipment/flame/lightning.glb')
    if (vp.disposed) return disposeObjects(model)
    const rotor = model.getObjectByName('coreRotor')
    if (!rotor || !model.getObjectByName('clampL') || !model.getObjectByName('clampR')) {
      disposeObjects(model)
      throw new Error('缺少涡轮或锁扣')
    }
    const lamps = new Set<MeshStandardMaterial>()
    model.traverse((obj) => {
      if (obj instanceof Mesh && obj.material.name === 'energy') lamps.add(obj.material)
    })
    model.rotation.set(0.15, -0.23, 0)
    vp.scene.add(model)
    this.removeGestures = gestures(vp.canvas, {
      tap: toggle,
      drag: (dx, dy) => {
        model.rotation.y += dx * 0.012
        model.rotation.x = MathUtils.clamp(model.rotation.x + dy * 0.009, -1, 1)
        vp.canvas.dataset.angle = model.rotation.y.toFixed(3)
      },
      zoom: (factor) => {
        vp.camera.zoom = MathUtils.clamp(vp.camera.zoom * factor, 0.7, 2)
        vp.camera.updateProjectionMatrix()
        vp.canvas.dataset.zoom = vp.camera.zoom.toFixed(3)
      },
    })
    vp.start(
      (dt) => {
        if (this.active) rotor.rotation.z -= dt * 5
        lamps.forEach((m) => {
          m.emissiveIntensity = this.active ? 3 : 0.25
        })
        vp.fps = this.active ? 60 : 30
      },
      (ratio) => {
        vp.camera.position.z = 7.3 / Math.min(ratio, 1)
      },
    )
    vp.render()
  }

  dispose() {
    this.removeGestures?.()
    this.viewport.dispose()
  }
}
