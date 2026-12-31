import { OrthographicCamera, Vector3 } from 'three'
import { anchors } from '../src/config/content'
import { loadModel, Viewport } from '../src/game/core/Viewport'

// Use the original bind pose for measurements. The gameplay rig animates the shoulders even at idle.
export async function diagram() {
  const pilot = await loadModel('/design/templates/characters/pilot-reference/model.glb')
  const width = 690,
    height = 454
  const vp = new Viewport(document.querySelector('canvas')!)
  vp.scene.add(pilot)
  try {
    vp.renderer.setPixelRatio(2)
    vp.renderer.setSize(width, height, false)
    const w = height / 6.2
    const camera = new OrthographicCamera(-width / (2 * w), width / (2 * w), 3.1, -3.1, 0.01, 40)
    camera.position.set(0, 2.8, 11)
    vp.renderer.render(vp.scene, camera)
    const points = anchors.map((key) => {
      const v = pilot.getObjectByName(key)!.getWorldPosition(new Vector3())
      const rest = v.toArray()
      v.project(camera)
      return { key, rest, x: (width * (1 + v.x)) / 2, y: (height * (1 - v.y)) / 2 }
    })
    return { image: vp.canvas.toDataURL('image/png'), width, height, points }
  } finally {
    vp.dispose()
  }
}
