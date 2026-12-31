<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGame } from '../stores/game'
import { catalog, character, slots, slotName, swatches, type Preset } from '../config/equipment'
import { current, definition, steps, type Project } from '../game/equipment/assembly'
import { paint, swatchNames, type ColorScope } from '../game/equipment/coloring'
import type { Quality } from '../services/save'
import Icon from './Icon.vue'

const game = useGame()
const emit = defineEmits<{ load: [project: Project]; retry: [] }>()
const qualities: Record<Quality, string> = { auto: '自动', low: '流畅', standard: '标准', high: '高清' }
const controls = { sound: '机械音效', voice: '中文语音', haptics: '震动反馈' }
const scopes: Record<ColorScope, string> = { all: '整套', item: '单件', part: '零件', light: '灯光' }
const palette = ref<ColorScope>('item')
const worn = computed(() => slots.flatMap((slot) => current(game.project, slot) ?? []))
const choice = ref<Preset>()
const target = computed(() => worn.value.find((w) => w.id === choice.value) ?? worn.value[0])
const partId = ref('')
const availableParts = computed(() =>
  target.value ? steps(target.value).filter((p) => target.value.attached.includes(p.id)) : [],
)
const selection = computed(() => {
  const w = target.value
  if (!w) return
  if (palette.value === 'light') return w.colors.light
  if (palette.value === 'part') return w.colors[partId.value] ?? w.colors.coat
  return w.colors.coat
})
const title = computed(() => {
  switch (game.panel) {
    case 'library':
      return '人物与机甲'
    case 'settings':
      return '实验室设置'
    case 'colors':
      return '调色工坊'
    case 'gallery':
      return '我的机甲'
    case 'download':
      return '离线资源'
    case 'reset':
      return '恢复默认装备？'
    case 'clear':
      return '全部拆卸？'
    case 'help':
      return '怎么玩'
    default:
      return ''
  }
})
const modifying = computed(() => game.mode === 'bench' || game.mode === 'home')
function changeChoice(id?: Preset) {
  choice.value = id
  const w = target.value
  partId.value = w?.attached.includes(w.step) ? w.step : (availableParts.value[0]?.id ?? '')
}
watch(
  () => game.panel,
  (panel) => {
    if (panel === 'colors' || panel === 'settings') {
      changeChoice(game.work?.id)
      palette.value = game.mode === 'bench' && partId.value ? 'part' : 'item'
    }
  },
  { immediate: true },
)
function close() {
  if (!game.busy) game.panel = null
}
function color(value?: string) {
  const w = target.value
  if (!w) return
  game.edit((project) => paint(project, palette.value, w.id, partId.value, value))
}
function toggle(key: keyof typeof controls) {
  game.settings[key] = !game.settings[key]
  void game.persist()
}
async function collect() {
  if (game.busy || game.temporary) return
  await game.collect()
  close()
  if (!game.failed) game.notify('已收藏到「我的机甲」')
}
function wornIds(project: Project) {
  return slots.map((key) => project.worn[key]).filter((id): id is Preset => !!id)
}
function chooseQuality(key: Quality) {
  game.settings.quality = key
  void game.persist()
}
</script>

<template>
  <div
    v-if="title"
    class="shade"
    :class="{ 'color-sheet': game.panel === 'colors' }"
    @click.self="close"
    @keydown.esc.stop="close"
  >
    <section class="window" role="dialog" aria-modal="true" :aria-label="title">
      <div class="panel-head">
        <h2>{{ title }}</h2>
        <button @click="close" class="round" aria-label="关闭"><Icon name="close" /></button>
      </div>
      <slot name="library" v-if="game.panel === 'library'" />
      <template v-else-if="game.panel === 'settings'">
        <div class="choices">
          <button
            v-for="(name, key) in controls"
            :key="key"
            class="switch"
            role="switch"
            :aria-label="name"
            :aria-checked="game.settings[key]"
            @click="toggle(key)"
          >
            {{ name }}
            <i></i>
          </button>
        </div>
        <strong>画面质量</strong>
        <div class="choices">
          <button
            class="small-blue"
            v-for="(name, key) in qualities"
            :key="key"
            :aria-pressed="game.settings.quality === key"
            @click="chooseQuality(key)"
          >
            {{ name }}
          </button>
        </div>
        <div class="choices panel-links">
          <button class="small-blue" @click="game.panel = 'help'">
            <Icon name="tool" />
            怎么玩
          </button>
          <button class="small-blue" @click="game.panel = 'download'">
            <Icon name="download" />
            离线资源
          </button>
        </div>
        <template v-if="modifying && worn.length">
          <button class="small-blue" v-if="game.work" @click="game.panel = 'reset'">
            <Icon :name="game.slot" />
            重置{{ catalog[game.work.id].name }}
          </button>
          <button class="small-blue" @click="game.panel = 'clear'">
            <Icon name="remove" />
            全部拆卸
          </button>
        </template>
        <slot name="status" />
      </template>
      <template v-else-if="game.panel === 'help'">
        <p>
          点左侧头像换人物或穿整套机甲。点人物选部位，再点装备图片试穿。再点一次可以脱下。滑动人物能转身，两指张开能放大。选中穿好的头盔、胸甲或背包，点左侧「试动」看看它怎么动。
        </p>
        <p>点「拼装」，把零件拖到发光的接口。也可以先选零件，再点加号。看到黄色卡扣，记得一边点一下。</p>
        <p>装好后按住试动，松手停下。点「试穿」回到升降台。点「启动机甲」就能使用装好的功能。</p>
        <p>
          装上双筒背包和喷射战靴就能飞。戴上鲨鱼头盔，装好水下推进器，就能潜水。两只重型机械拳可以搬重物。
        </p>
        <button class="primary" @click="close">知道啦</button>
      </template>
      <template v-else-if="game.panel === 'colors'">
        <template v-if="target">
          <div class="choices">
            <button
              class="small-blue"
              v-for="(name, key) in scopes"
              :key="key"
              :aria-pressed="palette === key"
              :disabled="key === 'part' && !partId"
              @click="palette = key"
            >
              {{ name }}
            </button>
          </div>
          <div class="parts paint-target" v-if="palette !== 'all'">
            <button
              v-for="w in worn"
              :key="w.id"
              class="small-blue"
              :aria-pressed="w.id === target.id"
              @click="changeChoice(w.id)"
            >
              <Icon :name="catalog[w.id].slot" />
              {{ slotName[catalog[w.id].slot] }}
            </button>
          </div>
          <div class="parts paint-target" v-if="palette === 'part'">
            <button
              class="small-blue"
              v-for="p in availableParts"
              :key="p.id"
              :aria-pressed="p.id === partId"
              @click="partId = p.id"
            >
              {{ p.name }}
            </button>
          </div>
          <div class="color-picker">
            <button
              v-for="(value, i) in swatches"
              :key="value"
              :aria-label="swatchNames[i]"
              :aria-pressed="selection === value"
              @click="color(value)"
            >
              <i :style="{ '--swatch': value }"><Icon v-if="selection === value" name="check" /></i>
            </button>
          </div>
          <div class="command-bar">
            <button class="small-blue" @click="color()">恢复原色</button>
            <button class="primary" @click="close">完成</button>
          </div>
        </template>
        <template v-else>
          <p>先穿一件装备，再来调色吧！</p>
          <button class="primary" @click="close">去选装备</button>
        </template>
      </template>
      <template v-else-if="game.panel === 'gallery'">
        <button class="primary" :disabled="game.temporary || !worn.length" @click="collect">
          <Icon name="save" />
          收藏当前搭配
        </button>
        <p v-if="game.temporary">正在临时体验，原作品和收藏已保留。</p>
        <p v-if="!game.save.favorites.length">收藏的搭配会保存在这台设备上。</p>
        <p v-else>{{ modifying ? '加载前会保留现在的作品。' : '返回改装后，就能加载收藏。' }}</p>
        <button
          class="small-blue"
          v-if="modifying && game.save.recovery"
          :disabled="game.temporary"
          @click="emit('load', game.save.recovery)"
        >
          <Icon name="undo" />
          恢复上个作品
        </button>
        <div class="saved-build" v-for="entry of game.save.favorites" :key="entry.created">
          <b>
            {{ entry.name }}
            <br />
            <small>{{ character(entry.project.character).name }}</small>
          </b>
          <div class="saved-parts">
            <img
              v-for="id in wornIds(entry.project)"
              :key="id"
              :src="catalog[id].thumbnail"
              :alt="catalog[id].name"
            />
          </div>
          <button
            class="small-blue"
            :aria-label="'加载' + entry.name"
            :disabled="!modifying || game.temporary || game.busy"
            @click="emit('load', entry.project)"
          >
            加载
          </button>
        </div>
      </template>
      <template v-else-if="game.panel === 'clear' || game.panel === 'reset'">
        <p v-if="game.panel === 'clear'">六个部位都会脱下。拼装进度、托盘、颜色和收藏都会保留。</p>
        <template v-else-if="game.work">
          <p>
            只重置「{{
              catalog[game.work.id].name
            }}」。会恢复默认零件和颜色，重新锁紧卡扣，清空这件装备的托盘。
          </p>
          <p v-if="game.work.tray.length">
            托盘里有{{ game.work.tray.map((id) => definition(game.work!, id)?.name).join('、') }}。
          </p>
          <p>其他装备和收藏都会保留。</p>
        </template>
        <div class="command-bar">
          <button class="small-blue" @click="close">取消</button>
          <button v-if="game.panel === 'clear'" class="primary" @click="game.removeAll()">确认拆卸</button>
          <button v-else-if="game.work" class="primary" @click="game.resetItem(game.work.id)">
            确认重置
          </button>
        </div>
      </template>
      <slot v-else-if="game.panel === 'download'" name="download" />
    </section>
  </div>
</template>
