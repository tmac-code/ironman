<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { slots, slotName, choicesFor, themeName, type Preset } from '../config/equipment'
import { useGame } from '../stores/game'
import Icon from './Icon.vue'

defineProps<{ missing: Preset[] }>()
const emit = defineEmits<{
  choose: [id: Preset, manual: boolean]
  random: []
  launch: []
}>()
const game = useGame()
const choices = computed(() => choicesFor(game.slot))
const page = ref(0)
const pages = computed(() => (choices.value.length <= 4 ? 1 : Math.ceil(choices.value.length / 3)))
const visible = computed(() =>
  pages.value === 1 ? choices.value : choices.value.slice(page.value * 3, page.value * 3 + 3),
)
watch(
  () => game.selection,
  (id) => {
    page.value =
      pages.value === 1 ? 0 : Math.max(0, Math.floor(choices.value.findIndex((item) => item.id === id) / 3))
  },
  { immediate: true },
)
let origin = 0
let slide = false
const fallback = ref(new Set<string>())
function browse(e: PointerEvent) {
  const dx = e.clientX - origin
  if (Math.abs(dx) < 44) return
  slide = true
  if (pages.value > 1) page.value = (page.value + (dx < 0 ? 1 : -1) + pages.value) % pages.value
  else game.select(slots[(slots.indexOf(game.slot) + (dx < 0 ? 1 : slots.length - 1)) % slots.length])
}
function choose(id: Preset, manual: boolean) {
  if (!slide) emit('choose', id, manual)
}
function startBrowse(event: PointerEvent) {
  origin = event.clientX
  slide = false
}
</script>

<template>
  <nav class="dock" aria-label="装备栏">
    <div class="categories">
      <button
        v-for="key of slots"
        :key="key"
        :aria-pressed="game.slot === key"
        :class="{ chosen: game.slot === key, filled: game.project.worn[key] }"
        @click="game.select(key)"
      >
        <Icon :name="key" />
        <span>{{ slotName[key] }}</span>
      </button>
    </div>
    <div
      class="shelf"
      :class="{ four: choices.length === 4, paged: pages > 1 }"
      @pointerdown="startBrowse"
      @pointerup="browse"
    >
      <div
        v-for="item of visible"
        :key="item.id"
        class="card"
        :data-theme="item.theme"
        :class="{
          current: game.selection === item.id,
          equipped: game.project.worn[game.slot] === item.id,
        }"
      >
        <button
          class="wear"
          :aria-pressed="game.project.worn[game.slot] === item.id"
          :aria-label="themeName[item.theme] + ' ' + item.name"
          @click="choose(item.id, false)"
        >
          <img
            v-if="!fallback.has(item.id)"
            :src="item.thumbnail"
            draggable="false"
            alt=""
            @error="fallback.add(item.id)"
          />
          <Icon v-else :name="game.slot" />
          <i v-if="game.project.worn[game.slot] === item.id"><Icon name="check" /></i>
          <span v-else-if="missing.includes(item.id)" class="download-tag">
            <Icon name="download" />
            联网下载
          </span>
        </button>
        <button class="build-part" :aria-label="'精细拼装 ' + item.name" @click="choose(item.id, true)">
          <Icon name="tool" />
          {{ item.parts.length > 1 ? '拼装' : '试动' }}
        </button>
      </div>
      <button
        v-if="pages > 1"
        class="more-equipment"
        aria-label="下一页装备"
        @click="!slide && (page = (page + 1) % pages)"
      >
        <Icon name="back" />
        <span>{{ page + 1 }} / {{ pages }}</span>
      </button>
    </div>
    <div class="command-bar">
      <button class="tile" aria-label="随机搭配" @click="emit('random')"><Icon name="dice" /></button>
      <button class="launch" @click="emit('launch')">
        <Icon name="rocket" />
        启动机甲
      </button>
      <button class="tile" aria-label="收藏与保存" @click="game.panel = 'gallery'">
        <Icon name="save" />
      </button>
    </div>
  </nav>
</template>
