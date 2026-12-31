<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { previewAction } from '../game/animation/WornPreview'
import { Feedback } from '../game/audio/Feedback'
import Resources from './Resources.vue'
import { useOffline } from '../stores/offline'
import { useGame } from '../stores/game'
import { GameController } from '../game/core/GameController'
import { catalog, preset, choicesFor, character, slots, type Preset } from '../config/equipment'
import { newAssembly, complete, type Project } from '../game/equipment/assembly'
import Library from './Library.vue'
import { allResources, resourcesFor } from '../game/equipment/Models'
import type { Action } from '../game/equipment/capabilities'
import GamePanels from './GamePanels.vue'
import TrialBar from './TrialBar.vue'
import Workbench from './Workbench.vue'
import EquipmentBar from './EquipmentBar.vue'
import Icon from './Icon.vue'
import '../styles/game.css'

const emit = defineEmits<{ opened: [] }>()
const game = useGame()
const offline = useOffline()
const ids = Object.keys(catalog) as Preset[]
const localAction = computed(() => previewAction(game.slot, game.caps))
function preview() {
  if (!localAction.value || !controller || game.busy) return
  controller.previewOnBody(game.slot, localAction.value)
  feedback?.action(localAction.value)
}
const missing = computed(() => (offline.online ? [] : ids.filter((id) => !canUse(id))))
let originalPaths: string[] = []
function pathsFor(id: Preset) {
  return resourcesFor(game.project.works[id] ?? newAssembly(id, true))
}
function available(path: string) {
  return offline.manifest ? offline.available.has(path) : offline.online || !!controller?.has(path)
}
function canUse(id: Preset) {
  return pathsFor(id).every((path) =>
    offline.manifest
      ? offline.available.has(path)
      : !!controller?.models?.has(path) ||
        (offline.online && (!offline.supported || id.startsWith('flame-'))),
  )
}
async function recover() {
  if (game.busy || offline.downloading || !game.temporary) return
  await offline.download(originalPaths)
  if (!(await ensure(originalPaths))) {
    game.panel = null
    game.notify('请联网补齐，原作品仍然保留')
    return
  }
  game.recover()
  game.notify('已恢复原作品')
}
const surface = ref<HTMLCanvasElement>()
const header = ref<HTMLElement>()
const showGesture = ref(true)
const engaged = ref<Action[]>([])
const failure = ref('')
const recovering = ref(false)
const count = ref(0)
const exiting = ref(false)
const bench = ref<InstanceType<typeof Workbench>>()
let controller: GameController | undefined
let feedback: Feedback | undefined
let skipped = false
const voiceReady = ref(false)
function buttonClick(e: MouseEvent) {
  if (!(e.target instanceof Element) || !e.target.closest('button')) return
  feedback?.enable()
  feedback?.play('click')
}
function skip() {
  skipped = true
  feedback?.stop()
  controller?.trial.skip()
}
async function choose(id: Preset, manual: boolean) {
  if (!game.ready || game.busy || !controller) return
  const takingOff = !manual && game.project.worn[catalog[id].slot] === id
  if (!takingOff && !(await ensure(pathsFor(id)))) return
  game.wear(id, manual)
  if (!manual) feedback?.equip(!!game.work, game.slot === 'helmet')
  if (!manual && game.work && !complete(game.work)) game.notify('还没装完，点「拼装」继续吧！')
}
async function changePilot(id: string) {
  if (!game.ready || game.busy) return
  if (!(await ensure([character(id).model]))) return (game.panel = null)
  if (game.switchCharacter(id)) feedback?.play('success')
}
async function changeSuit(group: string) {
  if (!game.ready || game.busy) return
  if (!(await ensure(slots.flatMap((s) => pathsFor(preset(group, s)))))) return (game.panel = null)
  if (game.wearSuit(group)) {
    feedback?.equip(true, true)
    if (!game.caps.full) game.notify('还没装完，点「拼装」继续吧！')
  }
}
async function selectItem(id: Preset) {
  if (!game.ready || game.busy) return
  game.panel = null
  if (game.project.worn[catalog[id].slot] === id) game.select(catalog[id].slot)
  else await choose(id, false)
}
async function undo() {
  if (!game.prior || game.busy || !controller) return
  const paths = allResources(game.prior)
  if (paths.every((p) => controller!.has(p)) || (await ensure(paths))) game.undo()
}
async function random() {
  if (!controller || game.busy) return
  const picks = slots.flatMap((slot) => {
    const choices = choicesFor(slot)
      .map((item) => item.id)
      .filter(canUse)
    return choices.length ? [choices[Math.floor(Math.random() * choices.length)]] : []
  })
  if (!picks.length) {
    game.notify('还没有可用资源，请先联网下载')
    return
  }
  if (!(await ensure(picks.flatMap(pathsFor)))) return
  if (game.randomize((id) => picks.includes(id))) feedback?.say('random')
  else game.notify('下载更多装备，就能试试新搭配')
}
async function ensure(paths: string[]) {
  if (!controller || game.busy) return false
  if (!offline.online && offline.manifest && paths.some((p) => !offline.available.has(p))) {
    game.notify('需要联网下载，作品已保留')
    return false
  }
  game.busy = true
  try {
    const restoreCache = paths.filter(
      (path) => offline.manifest && !offline.available.has(path) && controller!.has(path),
    )
    if (restoreCache.length) await offline.download(restoreCache)
    await controller.ensure(paths)
    if (paths.some((p) => !offline.available.has(p))) void offline.refresh()
    return true
  } catch {
    game.notify('需要联网下载，作品已保留')
    return false
  } finally {
    game.busy = false
  }
}
async function load(project: Project) {
  if (!(await ensure(allResources(project)))) {
    game.panel = null
    game.notify('收藏还缺资源，联网后再试')
    return
  }
  game.load(project)
  game.notify('已保留原作品，可从收藏恢复')
}
function picture() {
  if (!controller || !game.ready) return
  try {
    const file = document.createElement('a')
    file.href = controller.picture()
    file.download = '小小机甲师-' + Date.now() + '.png'
    file.click()
    game.notify('照片已生成')
  } catch {
    game.notify('暂时无法拍照，请重试')
  }
}
async function launch(other = false) {
  if (!controller || game.busy || !game.ready || game.mode !== 'home') return
  const caps = game.caps
  if (!other && caps.locks.length) {
    feedback?.say('missing')
    game.panel = 'loose'
    return
  }
  if (!caps.actions.length) {
    if (caps.mode === 'empty') {
      feedback?.say('empty')
      game.notify('点一点下面的装备，选一件吧！')
    } else {
      controller.wave()
      game.notify('来看看你的新造型！')
    }
    return
  }
  feedback?.stop()
  count.value = 0
  skipped = false
  game.view('transform')
  await nextTick()
  controller.trial.begin(
    caps,
    () => {
      engaged.value = controller!.trial.toggles
      game.view('trial')
      feedback?.play('success')
      if (caps.full && !skipped) feedback?.say('ready')
    },
    () => (game.action = null),
  )
}
function useAction(act: Action) {
  if (!controller || controller.trial.stopping) return
  controller.trial.use(act)
  feedback?.action(act)
  game.action = controller.trial.active
  engaged.value = controller.trial.toggles
}
function exitTrial() {
  if (!controller || exiting.value) return
  exiting.value = true
  feedback?.stop()
  controller.trial.leave(() => {
    game.view('home')
    exiting.value = false
  })
}
function handleLoose(auto: boolean) {
  const part = game.caps.locks[0]
  game.panel = null
  if (auto) {
    game.edit((d) => {
      for (const loose of game.caps.locks) {
        const work = d.works[loose.preset]!
        const locks = (work.locks[loose.part] ??= [])
        locks.push(loose.side)
      }
    })
    controller?.assist()
    void launch()
  } else {
    game.select(catalog[part.preset].slot, catalog[part.preset].theme)
    game.work!.step = part.part
    game.view('bench')
  }
}
function sync() {
  if (game.ready) controller?.sync(game.project, game.mode, game.work, game.work?.step)
}
watch(
  [() => game.mode, () => game.project, () => (game.mode === 'bench' ? game.work?.step : undefined)],
  sync,
)
watch(
  () => game.settings.quality,
  (mode) => controller?.setQuality(mode),
)
watch(
  () => game.settings,
  (s) => feedback?.configure(s),
  { deep: true },
)
onMounted(async () => {
  try {
    await game.restore()
    feedback = new Feedback(game.settings)
    feedback.onVoice = (active) => (voiceReady.value = active)
    feedback.voices()
    controller = new GameController(surface.value!, () => header.value!.getBoundingClientRect().bottom + 6)
    controller.vp.onContext = (lost) => {
      recovering.value = lost
      if (lost) feedback?.stop()
    }
    await controller.init()
    controller.setQuality(game.settings.quality)
    controller.onPick = (slot) => game.select(slot)
    controller.trial.onCue = (id) => {
      // Leave space for the spoken countdown in the seven-second sequence.
      if (id === 'power' && game.caps.full) feedback?.play(id)
      else feedback?.effect(id)
    }
    controller.trial.onCount = (n) => {
      count.value = n
      if (n === 3) feedback?.say('count')
    }
    controller.onTarget = () => bench.value?.tapTarget()
    controller.onPress = (held) => (held ? bench.value?.start() : bench.value?.stop())
    originalPaths = allResources(game.project)
    try {
      await controller.ensure(originalPaths)
    } catch {
      // Missing cosmetics may never replace a valid saved project.
      game.temporarySession(
        (id) => pathsFor(id).every((path) => controller!.has(path)),
        !controller.has(character(game.project.character).model),
      )
    }
    controller.sync(game.project, game.mode, game.work, game.work?.step)
    await controller.vp.nextPaint()
    game.ready = true
    void offline.start()
  } catch (err) {
    console.error(err)
    failure.value = '暂时无法显示机甲，请检查浏览器的 WebGL 2 支持。'
  } finally {
    emit('opened')
  }
})
onBeforeUnmount(() => {
  offline.dispose()
  feedback?.dispose()
  controller?.dispose()
})
function toggleSound() {
  game.settings.sound = !game.settings.sound
  void game.persist()
}
</script>
<template>
  <main
    class="game"
    :data-offline="offline.summary.full ? 'all' : offline.summary.base ? 'base' : 'pending'"
    @pointerdown.capture="feedback?.enable()"
    @click.capture="buttonClick"
    :aria-busy="!game.ready || game.busy || recovering"
    :data-mode="game.mode"
  >
    <header
      ref="header"
      class="hud"
      :class="{ hidden: game.mode === 'transform' }"
      :inert="game.mode === 'transform'"
    >
      <button aria-label="设置" class="round" @click="game.panel = 'settings'">
        <Icon name="settings" />
      </button>
      <div class="brand" aria-label="小小机甲师">
        <b>小小</b>
        <b>机甲师</b>
      </div>
      <button aria-label="音效" class="round" :aria-pressed="game.settings.sound" @click="toggleSound">
        <Icon :name="game.settings.sound ? 'sound' : 'muted'" />
      </button>
    </header>
    <div class="stage">
      <canvas ref="surface" aria-label="机甲实验室" @pointerdown="showGesture = false" />
      <div
        v-if="game.ready && showGesture && game.mode === 'home' && !game.message"
        aria-hidden="true"
        class="gesture-tip"
      >
        <Icon name="orbit" />
        滑动转身
      </div>
      <div id="guide"></div>
      <div v-if="game.mode !== 'transform'" class="tools">
        <button class="round" aria-label="换色" @click="game.panel = 'colors'">
          <Icon name="palette" />
        </button>
        <button class="round" aria-label="拍照" @click="picture"><Icon name="camera" /></button>
      </div>
      <div v-if="game.mode === 'home' || game.mode === 'bench'" class="tools left">
        <button
          v-if="game.mode === 'home'"
          class="round pilot-picker"
          aria-label="人物与机甲"
          @click="game.panel = 'library'"
        >
          <img :src="character(game.project.character).thumbnail" alt="" />
          <span>换装</span>
        </button>
        <button v-if="game.prior" class="round" aria-label="撤销" @click="undo">
          <Icon name="undo" />
        </button>
        <button
          v-if="game.mode === 'home' && game.work && localAction"
          class="round operate"
          :aria-label="'试动' + catalog[game.work.id].name"
          @click="preview"
        >
          <Icon name="play" />
          试动
        </button>
      </div>
      <div v-if="game.message" class="toast" role="status">{{ game.message }}</div>
      <div v-if="failure" class="toast" role="alert">{{ failure }}</div>
    </div>
    <EquipmentBar
      v-if="game.mode === 'home'"
      :missing="missing"
      @choose="choose"
      @random="random"
      @launch="launch()"
    />
    <Workbench
      v-else-if="game.mode === 'bench' && game.work"
      ref="bench"
      :ensure="ensure"
      @effect="feedback?.effect($event)"
      @help="controller?.assist()"
      @exit="game.view('home')"
      @testing="controller?.test($event)"
    />
    <TrialBar
      v-else-if="game.mode === 'trial'"
      :engaged="engaged"
      @use="useAction"
      @exit="exitTrial"
      @rise="controller?.trial.rise($event)"
      @turn="controller?.trial.turn($event)"
    />
    <div v-else-if="game.mode === 'transform'" class="cutscene">
      <strong v-if="count">{{ count }}</strong>
      <button class="small-blue" @click="skip">跳过</button>
    </div>
    <div v-if="recovering" class="pending" role="status">正在恢复画面，作品已保留</div>
    <div class="pending" v-else-if="game.busy && !failure" role="status">
      <Icon name="settings" />
      模型准备中…
    </div>
    <div v-if="game.failed" class="status-alert" role="alert">
      {{ game.readFailed ? '读不到存档，原作品已保留' : '未能保存，作品还在本页' }}
      <button :disabled="game.busy" @click="game.retry()">重试</button>
    </div>
    <div v-else-if="game.temporary && game.mode !== 'transform'" class="status-alert" role="status">
      临时体验，原作品已保留
      <button @click="game.panel = 'download'">补齐</button>
    </div>
    <GamePanels @load="load">
      <template #library>
        <Library
          :available="available"
          :missing="missing"
          @pilot="changePilot"
          @suit="changeSuit"
          @item="selectItem"
        />
      </template>
      <template #download><Resources @recover="recover" /></template>
      <template #status>
        <button class="cache-label" @click="game.panel = 'download'">
          {{ offline.update ? '新版已就绪' : offline.label }}
        </button>
        <p v-if="game.settings.voice && !voiceReady">这台设备未提供本地普通话声音，当前使用文字提示。</p>
      </template>
    </GamePanels>
    <div v-if="game.panel === 'loose'" class="shade">
      <section class="window" role="dialog" aria-label="卡扣未锁紧">
        <h2>还有卡扣没扣好</h2>
        <p>
          {{
            game.caps.locks
              .map(
                (l) => catalog[l.preset].name + (l.side === 'L' ? '左扣' : l.side === 'R' ? '右扣' : '卡扣'),
              )
              .join('、')
          }}
        </p>
        <button class="primary" @click="handleLoose(false)">自己扣好</button>
        <button class="small-blue" @click="handleLoose(true)">机械臂代装</button>
        <button class="small-blue" v-if="game.caps.actions.length" @click="launch(true)">先试其他</button>
        <button @click="game.panel = null">取消</button>
      </section>
    </div>
  </main>
</template>
