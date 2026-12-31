<script setup lang="ts">
import { motion } from '../config/content'
import { computed } from 'vue'
import { useGame } from '../stores/game'
import { actionName, canRun, type Action } from '../game/equipment/capabilities'
import { stopName } from '../game/animation/Trial'
import Icon from './Icon.vue'

const game = useGame()
const props = defineProps<{ engaged: Action[] }>()
function label(act: Action) {
  if (game.action === act && !stopName[act]) return '停止'
  if (props.engaged.includes(act)) {
    return stopName[act] || actionName[act]
  }
  return actionName[act]
}
const emit = defineEmits<{ use: [act: Action]; exit: []; rise: [dir: number]; turn: [dir: number] }>()
const priority: Action[] = ['fly', 'dive', 'carry', 'fist', 'jump', 'hover', 'propeller', 'grab']
const actions = computed(() =>
  [...new Set([...priority, ...game.caps.actions])].filter((a) => game.caps.actions.includes(a)),
)
</script>
<template>
  <nav class="dock test-area" aria-label="试用动作">
    <div v-if="game.action === 'fly'" class="flight">
      <button
        v-for="[label, key] of [
          ['左转', 'left'],
          ['升高', 'up'],
          ['降低', 'down'],
          ['右转', 'right'],
        ]"
        :key="key"
        class="small-blue"
        @click="
          key === 'left' || key === 'right'
            ? emit('turn', key === 'left' ? -1 : 1)
            : emit('rise', key === 'up' ? 1 : -1)
        "
      >
        <Icon name="back" :class="key" />
        {{ label }}
      </button>
    </div>
    <div class="control-grid" :class="{ many: actions.length > 9 }">
      <button
        v-for="act of actions"
        :key="act"
        class="small-blue"
        :class="{ fired: game.action === act, engaged: engaged.includes(act) }"
        :aria-pressed="game.action === act || engaged.includes(act)"
        :disabled="!canRun(act, game.action)"
        @click="emit('use', act)"
      >
        <Icon :name="game.action === act && !stopName[act] ? 'stop' : motion[act].icon" />
        <Icon v-if="game.caps.boosted.includes(act)" class="boost" name="light" />
        {{ label(act) }}
      </button>
    </div>
    <div class="command-bar">
      <button class="tile" @click="game.panel = 'gallery'" aria-label="收藏与保存">
        <Icon name="save" />
      </button>
      <button v-if="game.action && stopName[game.action]" class="primary" @click="emit('use', game.action)">
        {{ stopName[game.action] }}
      </button>
      <button class="small-blue" @click="emit('exit')">
        <Icon name="back" />
        返回改装
      </button>
    </div>
  </nav>
</template>
