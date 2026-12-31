<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useGame } from '../stores/game'
import {
  catalog,
  chassis,
  coreName,
  pieceImage,
  preset,
  themeName,
  themes,
  turbineParts,
  type PartDefinition,
  type Theme,
} from '../config/equipment'
import {
  assist,
  attach,
  checkFit,
  connected,
  definition,
  detach,
  latch,
  localControl,
  matches,
  missingLocks,
  steps,
  type AssemblyState,
} from '../game/equipment/assembly'
import { coreURL } from '../game/equipment/Models'
import Icon from './Icon.vue'

const props = defineProps<{ ensure: (urls: string[]) => Promise<boolean> }>()
const emit = defineEmits<{ help: []; testing: [active: boolean]; effect: [key: string]; exit: [] }>()
const game = useGame()
const work = computed(() => game.work!)
const item = computed(() => catalog[work.value.id])
const part = computed(() => definition(work.value, work.value.step) ?? steps(work.value)[0])
const attached = computed(() => work.value.attached.includes(part.value.id))
const fixed = computed(() => connected(work.value, part.value.id))
const locks = computed(() =>
  attached.value && connected(work.value, part.value.id, false)
    ? missingLocks(work.value, part.value.id)
    : [],
)
const isCore = computed(() => part.value.socket === 'core')
const canSpin = computed(
  () => fixed.value && (isCore.value || part.value.id === 'guard' || part.value.id.startsWith('fist')),
)
const trialText = computed(() =>
  isCore.value || part.value.id === 'guard'
    ? '按住试转'
    : part.value.id.startsWith('fist') || part.value.id.startsWith('glove')
      ? '按住试握'
      : '按住试动',
)
const parts = computed(() => steps(work.value))
const target = ref<HTMLElement>()
const list = ref<HTMLElement>()
const held = ref(false)
const replacement = ref<{ old: string; next: string }>()
const drag = ref<{ id: string; x: number; y: number; over: boolean }>()
let pointer: { id: number; x: number; y: number; part: string } | undefined
let ignoreClick = false

function commit(fn: (w: AssemblyState) => void, sound = 'snap') {
  const id = work.value.id
  if (game.edit((d) => fn(d.works[id]!))) {
    emit('effect', sound)
    emit('help')
  }
}
function choose(id: string) {
  if (held.value || game.busy) return
  work.value.step = id
  void game.persist()
}
function fit(id = part.value.id, confirm = false) {
  const p = definition(work.value, id)!
  const result = checkFit(work.value, p, p.socket)
  if (!result.ok) {
    if (result.reason === 'missing') {
      const name = definition(work.value, result.part!)?.name
      game.notify('先装' + (name ?? '支撑件') + '，也可以请机械臂帮忙')
      emit('effect', 'help')
      if (result.part) choose(result.part)
      return
    }
    if (result.reason === 'occupied' && !confirm) {
      replacement.value = { old: result.part!, next: id }
      return
    }
    if (result.reason !== 'occupied') return
  }
  commit((w) => {
    attach(w, id, p.socket, confirm)
    if (p.locks) w.step = id
  })
  if (missingLocks(work.value, id).length) game.notify('按下高亮的卡扣')
}
function lock(side: string) {
  if (!locks.value.includes(side)) return
  const id = part.value.id
  commit((w) => {
    latch(w, id, side)
  })
  if (connected(work.value, id)) {
    choose(id)
    game.notify('锁紧啦，按住试一试！')
  } else {
    game.notify('还差' + (side === 'L' ? '右' : '左') + '扣')
    emit('effect', 'missing')
  }
}
async function variant(socket: 'core' | 'shoulders', theme: Theme) {
  const current = work.value
  const id = socket + '-' + theme
  if (current.attached.includes(id)) return choose(id)
  const model = theme === item.value.template ? item.value.model : catalog[preset(theme, 'chest')].model
  if (!(await props.ensure([model, ...(theme === 'flame' ? [coreURL] : [])]))) return
  if (!game.work || work.value !== current) return
  if (!connected(work.value, 'support')) {
    choose('support')
    game.notify('先安好胸甲支撑')
    return
  }
  const old = work.value.attached.find((other) => definition(work.value, other)?.socket === socket)
  if (old) replacement.value = { old, next: id }
  else installVariant(id)
}
function installVariant(id: string) {
  const p = definition(work.value, id)!
  commit((w) => {
    if (id === 'core-flame') {
      // A compatible replacement is a cartridge. Retain any customization of its layers.
      for (const layer of turbineParts) {
        if (!w.attached.includes(layer.id)) attach(w, layer.id, layer.socket)
      }
    }
    attach(w, id, p.socket, true)
    w.step = id
  })
}
function confirmReplacement() {
  const swap = replacement.value!
  if (swap.next.startsWith('core-') || swap.next.startsWith('shoulders-')) installVariant(swap.next)
  else fit(swap.next, true)
  replacement.value = undefined
}
function remove() {
  const id = part.value.id
  commit((w) => detach(w, id), 'servo')
}
function completeMissing() {
  commit((w) => {
    assist(w)
    if (part.value.optional && !w.attached.includes(part.value.id))
      attach(w, part.value.id, part.value.socket)
    if (chassis(item.value)) w.step = 'core-' + w.core
  }, 'servo')
}
function start(e?: PointerEvent) {
  if (!attached.value || held.value) return
  const control = localControl(work.value, part.value.id)
  const todo = control.locks
  if (todo.length) {
    choose(control.target)
    const label = todo.length === 2 ? '左右扣' : todo[0] === 'L' ? '左扣' : todo[0] === 'R' ? '右扣' : '卡扣'
    game.notify('先按下' + label)
    emit('effect', 'missing')
    return
  }
  if (!fixed.value) {
    game.notify('先把支撑件装回去')
    return
  }
  if (!control.allowed) {
    game.notify('先把' + (definition(work.value, control.target)?.name ?? '功能件') + '装好吧')
    return
  }
  if (e) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  held.value = true
  emit('testing', true)
  emit('effect', part.value.id.startsWith('core-') ? 'power' : 'servo')
}
function stop() {
  if (!held.value) return
  held.value = false
  emit('testing', false)
}
function tapTarget() {
  if (!attached.value) fit()
}
function down(e: PointerEvent, id: string) {
  if (pointer || game.busy || e.button !== 0) return
  ignoreClick = false
  pointer = { x: e.clientX, y: e.clientY, id: e.pointerId, part: id }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!pointer || e.pointerId !== pointer.id || !target.value) return
  if (!drag.value && Math.abs(pointer.y - e.clientY) < 9) return
  const r = target.value.getBoundingClientRect()
  const x = e.clientX,
    y = e.clientY - 48
  const over = x > r.left - 24 && x < r.right + 24 && y > r.top - 36 && y < r.bottom + 36
  drag.value = { id: pointer.part, x, y, over }
  ignoreClick = true
}
function up(e: PointerEvent) {
  if (e.pointerId !== pointer?.id) return
  if (drag.value && e.type === 'pointerup') {
    if (!drag.value.over) game.notify('移到发光接口再放手')
    else if (!matches(work.value.id, drag.value.id, work.value.id, part.value.socket))
      game.notify('这里要装' + part.value.name + '，换一个接口吧')
    else fit(drag.value.id)
  }
  pointer = undefined
  drag.value = undefined
  setTimeout(() => {
    ignoreClick = false
  }, 0)
}
function tray(id: string) {
  if (ignoreClick) return
  const p = definition(work.value, id)!
  if (p.variant) void variant(p.socket as 'core' | 'shoulders', p.variant)
  else {
    choose(id)
    fit(id)
  }
}
watch(
  () => work.value?.step,
  async () => {
    stop()
    await nextTick()
    list.value
      ?.querySelector('[aria-current="step"]')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  },
  { immediate: true },
)
onBeforeUnmount(stop)
defineExpose({ tapTarget, start, stop })
</script>

<template>
  <section class="dock work">
    <Teleport to="#guide">
      <div class="step-title">{{ part.name }}</div>
      <div class="socket" ref="target" :class="{ good: drag?.over, waiting: !attached }">
        <button v-if="!attached" class="aim" :aria-label="'安装' + part.name" @click="fit()">
          <Icon name="plus" />
        </button>
        <template v-if="locks.length">
          <button
            v-for="key of part.locks"
            :key="key"
            class="catch round"
            :class="'side-' + key"
            :disabled="!locks.includes(key)"
            @click="lock(key)"
            :aria-label="key === 'L' ? '左扣' : key === 'R' ? '右扣' : '锁紧卡扣'"
          >
            <Icon :name="locks.includes(key) ? 'lock' : 'check'" />
            <span v-if="key !== 'center'">{{ key === 'L' ? '左扣' : '右扣' }}</span>
          </button>
        </template>
      </div>
      <div v-if="canSpin" class="stage-note">{{ held ? '松手停止' : trialText }}</div>
    </Teleport>
    <div class="work-heading">
      <button aria-label="返回改装" @click="emit('exit')"><Icon name="back" /></button>
      <strong>{{ item.name }}</strong>
      <button aria-label="机械臂补齐" class="helper" @click="completeMissing">
        <Icon name="robot" />
        帮我装
      </button>
    </div>
    <div class="parts" ref="list">
      <button
        v-for="(p, index) of parts"
        :key="p.id"
        class="piece"
        :aria-label="p.name"
        :data-piece="p.id"
        :aria-current="part.id === p.id ? 'step' : undefined"
        :class="{ done: connected(work, p.id) }"
        @click="!ignoreClick && choose(p.id)"
        @pointerdown="down($event, p.id)"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @lostpointercapture="up"
      >
        <span>{{ connected(work, p.id) ? '✓' : index + 1 }}</span>
        <img :src="pieceImage(item, p.id)" alt="" draggable="false" />
        {{ p.name }}
      </button>
    </div>
    <div v-if="chassis(item)" class="exchange parts">
      <button
        v-for="theme of themes"
        :key="theme"
        :class="{ installed: work.attached.includes('core-' + theme) }"
        @click="variant('core', theme)"
      >
        {{ coreName[theme] }}
      </button>
      <button
        v-for="theme of themes"
        :key="'s' + theme"
        :class="{ installed: work.attached.includes('shoulders-' + theme) }"
        @click="variant('shoulders', theme)"
      >
        {{ themeName[theme].slice(0, 2) }}肩甲
      </button>
    </div>
    <div class="tray parts" aria-label="零件托盘">
      <b>托盘</b>
      <span v-if="!work.tray.length">拆下的零件会放在这里</span>
      <button
        v-for="id in work.tray"
        :key="id"
        @click="tray(id)"
        @pointerdown="down($event, id)"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @lostpointercapture="up"
      >
        <img :src="pieceImage(item, id)" alt="" draggable="false" />
        {{ definition(work, id)?.name }}
      </button>
    </div>
    <div class="command-bar">
      <button class="small-blue" :disabled="!attached" @click="remove">取下</button>
      <button v-if="!attached" class="primary" @click="fit()">装上</button>
      <button
        v-else
        class="primary"
        :class="{ held }"
        @pointerdown="start"
        @pointerup="stop"
        @lostpointercapture="stop"
        @pointercancel="stop"
        @keydown.space.prevent="start()"
        @keyup.space="stop"
        @blur="stop"
      >
        {{ held ? '松手停止' : trialText }}
      </button>
      <button class="small-blue" @click="emit('exit')">试穿</button>
    </div>
    <Teleport to="body">
      <div
        v-if="drag"
        class="drag-part"
        :class="{ good: drag.over }"
        :style="{ left: drag.x + 'px', top: drag.y + 'px' }"
      >
        <img :src="pieceImage(item, drag.id)" alt="" draggable="false" />
        {{ definition(work, drag.id)?.name }}
      </div>
    </Teleport>
    <Teleport to=".game">
      <div v-if="replacement" class="shade">
        <section class="window" role="dialog" aria-label="确认替换">
          <h2>换上{{ definition(work, replacement.next)?.name }}？</h2>
          <div class="swap-pair">
            <img :src="pieceImage(item, replacement.old)" alt="" />
            <Icon name="back" />
            <img :src="pieceImage(item, replacement.next)" alt="" />
          </div>
          <p>{{ definition(work, replacement.old)?.name }}会放进托盘，原来的颜色和内部拼装都会保留。</p>
          <div class="command-bar">
            <button class="small-blue" @click="replacement = undefined">取消</button>
            <button class="primary" @click="confirmReplacement">换上</button>
          </div>
        </section>
      </div>
    </Teleport>
  </section>
</template>
