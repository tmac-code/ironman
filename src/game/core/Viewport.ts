import {
  PCFShadowMap,
  AmbientLight,
  DirectionalLight,
  Mesh,
  SkinnedMesh,
  InstancedMesh,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
  type Object3D,
  type Texture,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

export async function loadModel(url: string) {
  return (await loader.loadAsync(url)).scene
}

export function disposeObjects(root: Object3D) {
  const resources = new Set<{ dispose(): void }>()
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return
    resources.add(node.geometry)
    if (node instanceof SkinnedMesh) resources.add(node.skeleton)
    if (node instanceof InstancedMesh) resources.add(node)
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(mat)
      for (const entry of Object.values(mat)) {
        if ((entry as Texture | null)?.isTexture) resources.add(entry as Texture)
      }
    }
  })
  resources.forEach((resource) => resource.dispose())
  root.clear()
}

/** Owns one canvas and one render loop. No Three objects enter the Vue store. */
export class Viewport {
  readonly renderer: WebGLRenderer
  readonly camera = new PerspectiveCamera(36, 1, 0.02, 100)
  readonly scene = new Scene()
  readonly key = new DirectionalLight(0xfff2dd, 1.88)
  readonly rim = new DirectionalLight(0xabeaff, 1.57)
  readonly fill = new AmbientLight(0xe3f4ff, 0.55)
  private readonly observer: ResizeObserver
  private environment: ReturnType<PMREMGenerator['fromScene']>
  private lost = false
  onContext?: (lost: boolean) => void
  private last = 0
  private frameId = 0
  private onNextPaint?: () => void
  private frame?: (delta: number) => void
  private sizeChange?: (ratio: number) => void
  private pixelRatio = 1.75
  readonly stats = new URLSearchParams(location.search).get('stats') === '1'
  private tick = 0
  private stamp = 0
  private samples = 0
  fps = 60
  disposed = false

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    // Count shadow and color passes together in the profiling view.
    if (this.stats) this.renderer.info.autoReset = false
    this.key.position.set(-3, 5, 4)
    this.rim.position.set(3, 3, -4)
    this.key.shadow.mapSize.set(1024, 1024)
    this.key.shadow.normalBias = 0.009
    this.key.shadow.bias = -0.0006
    this.renderer.shadowMap.type = PCFShadowMap
    this.scene.add(this.key, this.rim, this.fill)
    this.environment = this.lighting()
    this.scene.environmentIntensity = 0.72
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    document.addEventListener('visibilitychange', this.visibility)
  }

  private lighting() {
    const room = new RoomEnvironment()
    const pmrem = new PMREMGenerator(this.renderer)
    try {
      const target = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 64 })
      this.scene.environment = target.texture
      return target
    } finally {
      room.dispose()
      pmrem.dispose()
    }
  }
  private onLost = (event: Event) => {
    event.preventDefault()
    this.lost = true
    this.visibility()
    this.onContext?.(true)
  }
  private onRestored = () => {
    // Three restores the context first. Regenerate the studio reflection
    // render target, which has no CPU texture copy to re-upload.
    this.environment.dispose()
    this.environment = this.lighting()
    this.lost = false
    this.resize()
    this.visibility()
    this.onContext?.(false)
  }
  shadows(active: boolean) {
    if (this.renderer.shadowMap.enabled === active) return
    this.key.castShadow = active
    this.renderer.shadowMap.enabled = active
    this.scene.traverse((o) => {
      if (o instanceof Mesh && o.receiveShadow) o.material.needsUpdate = true
    })
    if (!active) {
      this.key.shadow.map?.dispose()
      this.key.shadow.map = null
    }
  }
  setResolution(maxDpr: number) {
    if (maxDpr === this.pixelRatio) return
    this.pixelRatio = maxDpr
    this.resize()
  }

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h || this.disposed || this.lost) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.pixelRatio))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.sizeChange?.(this.camera.aspect)
    this.camera.updateProjectionMatrix()
  }

  private visibility = () => {
    cancelAnimationFrame(this.frameId)
    this.last = 0
    this.samples = this.stamp = 0
    if (this.stats) this.canvas.dataset.paused = String(document.hidden || this.lost)
    if (this.frame && !document.hidden && !this.disposed && !this.lost)
      this.frameId = requestAnimationFrame(this.draw)
  }

  /** Keep startup visible until the assembled scene has had a chance to reach the screen. */
  nextPaint() {
    return new Promise<void>((resolve) => {
      this.onNextPaint = resolve
    })
  }

  private draw = (now: number) => {
    if (this.disposed || document.hidden || this.lost) return
    this.frameId = requestAnimationFrame(this.draw)
    const elapsed = now - this.last
    if (elapsed < 1000 / this.fps - 0.9) return
    this.frame?.(this.last ? Math.min(elapsed / 1000, 0.35) : 0)
    this.last = now
    this.render()
    if (this.onNextPaint) {
      const done = this.onNextPaint
      this.onNextPaint = undefined
      requestAnimationFrame(done)
    }
  }

  render() {
    if (this.stats) this.renderer.info.reset()
    this.renderer.render(this.scene, this.camera)
    if (this.stats) {
      const now = performance.now()
      const data = this.canvas.dataset
      const { render, memory } = this.renderer.info
      data.calls = String(render.calls)
      data.triangles = String(render.triangles)
      data.textures = String(memory.textures)
      data.geometries = String(memory.geometries)
      data.frame = String(++this.tick)
      data.rate = String(this.fps)
      if (!this.stamp) this.stamp = now
      if (now - this.stamp > 1000) {
        data.fps = ((this.samples * 1000) / (now - this.stamp)).toFixed(1)
        this.samples = 0
        this.stamp = now
      }
      this.samples++
    }
  }

  start(frame: (delta: number) => void, sizeChange: (ratio: number) => void) {
    this.frame = frame
    this.sizeChange = sizeChange
    this.resize()
    this.visibility()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.observer.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    document.removeEventListener('visibilitychange', this.visibility)
    disposeObjects(this.scene)
    this.key.shadow.dispose()
    this.environment.dispose()
    this.renderer.dispose()
  }
}
