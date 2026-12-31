<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { usePreview } from '../stores/preview'
import { CoreController } from '../game/core/CoreController'

const emit = defineEmits<{ opened: [] }>()
const preview = usePreview()
const canvas = ref<HTMLCanvasElement>()
let controller: CoreController | undefined
function toggle() {
  preview.toggle()
  if (controller) controller.active = preview.active
}
function retry() {
  location.reload()
}
onMounted(async () => {
  try {
    controller = new CoreController(canvas.value!)
    await controller.start(toggle)
    preview.ready = true
  } catch (error) {
    console.error(error)
    preview.error = true
  } finally {
    emit('opened')
  }
})
onBeforeUnmount(() => controller?.dispose())
</script>

<template>
  <main class="core-check" :class="{ active: preview.active }">
    <header>
      <span>小小机甲师</span>
      <h1>闪电涡轮核心</h1>
    </header>
    <section>
      <div class="coil" />
      <canvas ref="canvas" aria-label="闪电涡轮模型" />
    </section>
    <footer v-if="!preview.error">
      <p>{{ preview.ready ? '滑动旋转 · 双指缩放' : '正在装入核心…' }}</p>
      <button :disabled="!preview.ready" :aria-pressed="preview.active" @click="toggle">
        {{ preview.active ? '停止试转' : '通电试转' }}
      </button>
    </footer>
    <footer v-else>
      <p>请检查网络和浏览器的 WebGL 2 支持</p>
      <button @click="retry">重新加载</button>
    </footer>
  </main>
</template>

<style scoped>
.core-check {
  font-family: system-ui, sans-serif;
  text-align: center;
  color: #f7fdff;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  box-sizing: border-box;
  height: 100dvh;
  padding: max(env(safe-area-inset-top), 5dvh) 0 max(env(safe-area-inset-bottom), 6dvh);
  background: radial-gradient(ellipse at 50% 48%, #08608b, #072d54 58%, #031734);
}
header span {
  color: #6cefff;
  letter-spacing: 0.22em;
  font-weight: 800;
}
h1 {
  font-size: clamp(21px, 4.5dvh, 45px);
  margin: 0.12em 0 0;
  font-weight: 950;
}
section {
  position: relative;
  min-height: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.coil {
  width: min(90vw, 51dvh);
  aspect-ratio: 1;
  border: 3px solid #76eeff80;
  border-radius: 50%;
  box-shadow:
    0 0 15px #68e4ff66,
    inset 0 0 25px #68e4ff40;
  outline: dashed #79efff40 1px;
  outline-offset: 12px;
}
.active .coil {
  box-shadow:
    0 0 30px #00eeffcc,
    inset 0 0 75px #00f7ff99;
}
canvas {
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  touch-action: none;
  cursor: grab;
}
footer p {
  color: #c9ecff;
  margin: 0 0 2.8dvh;
  font-size: 16px;
}
button {
  cursor: pointer;
  font-weight: 900;
  font-size: clamp(20px, 3dvh, 32px);
  color: #542000;
  padding: 0.5em 1.9em;
  min-height: 48px;
  border: 3px solid #fff9ba;
  border-radius: 1em;
  background: linear-gradient(#ffeb65, #ff9416);
  box-shadow:
    0 5px #c74905,
    0 12px 18px #00163299;
}
button:active {
  transform: translateY(4px);
}
button:disabled {
  opacity: 0.6;
}
</style>
