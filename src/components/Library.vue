<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  characters,
  suits,
  themeName,
  catalog,
  slots,
  slotName,
  choicesFor,
  preset,
  type Preset,
} from '../config/equipment'
import { useGame } from '../stores/game'
import { actionName, capabilities, type Action } from '../game/equipment/capabilities'
import { emptyProject, equip } from '../game/equipment/assembly'
import Icon from './Icon.vue'

const game = useGame()
const props = defineProps<{ available: (path: string) => boolean; missing: Preset[] }>()
const emit = defineEmits<{ pilot: [id: string]; suit: [id: string]; item: [id: Preset] }>()
const tabs = ['人物', '套装', '单件']
const tab = ref(0)
const category = ref(game.slot)
const signature: Action[] = [
  'fly',
  'dive',
  'carry',
  'jump',
  'spray',
  'grab',
  'claw',
  'freeze',
  'dash',
  'hover',
  'wings',
  'lamp',
  'core',
]
const loadouts = suits.map((id) => {
  const set = slots.map((s) => catalog[preset(id, s)])
  const project = emptyProject()
  set.forEach((item) => equip(project, item.id))
  const caps = capabilities(project)
  const abilities = [...new Set([...signature, ...caps.actions])]
    .filter((a) => caps.actions.includes(a))
    .slice(0, 3)
  return { id, set, detail: abilities.map((a) => actionName[a]).join(' · ') }
})
const singles = computed(() => choicesFor(category.value))
function supports(id: Preset) {
  const item = catalog[id]
  return [...new Set(item.rules.flatMap((r) => (!r.needs ? (r.actions ?? []) : [])))]
    .slice(0, 3)
    .map((a) => actionName[a])
    .join(' · ')
}
</script>
<template>
  <div class="choices">
    <button
      v-for="(name, index) in tabs"
      :key="name"
      class="small-blue"
      :aria-pressed="tab === index"
      @click="tab = index"
    >
      {{ name }}
    </button>
  </div>
  <template v-if="tab === 0">
    <div class="roster">
      <button
        v-for="person of characters"
        :key="person.id"
        :aria-pressed="game.project.character === person.id"
        class="entry portrait"
        :aria-label="'选择人物 ' + person.name"
        @click="emit('pilot', person.id)"
      >
        <img :src="person.thumbnail" alt="" />
        <b>{{ person.name }}</b>
        <small v-if="!props.available(person.model)">需联网</small>
        <Icon v-else-if="game.project.character === person.id" name="check" />
      </button>
    </div>
    <p v-if="Object.keys(characters).length > 1">换个驾驶员，保留身上的机甲。</p>
    <p v-else>点「套装」穿上整套机甲，或选「单件」自由搭配。</p>
  </template>
  <template v-else-if="tab === 1">
    <div class="rack">
      <button
        v-for="{ id, set, detail } of loadouts"
        :key="id"
        class="entry"
        :aria-label="'穿上套装 ' + themeName[id]"
        :aria-pressed="set.every((item) => game.project.worn[item.slot] === item.id)"
        @click="emit('suit', id)"
      >
        <span class="kit"><img v-for="item of set" :key="item.slot" :src="item.thumbnail" alt="" /></span>
        <span>
          <b>{{ themeName[id] }}</b>
          <small>{{ detail || '外观套装' }}</small>
          <small v-if="set.some((item) => props.missing.includes(item.id))">需联网</small>
        </span>
        <Icon v-if="set.every((item) => game.project.worn[item.slot] === item.id)" name="check" />
      </button>
    </div>
    <p>一次穿上六件，保留每件的颜色和拼装进度。装好零件就能试用对应能力。</p>
  </template>
  <template v-else>
    <div class="slot-list">
      <button
        v-for="slot in slots"
        :key="slot"
        :aria-label="'挑选' + slotName[slot]"
        :aria-pressed="category === slot"
        @click="category = slot"
      >
        <Icon :name="slot" />
        {{ slotName[slot] }}
      </button>
    </div>
    <div class="rack">
      <button
        v-for="item of singles"
        :key="item.id"
        class="entry"
        :aria-label="'选择装备 ' + item.name"
        :aria-pressed="game.project.worn[category] === item.id"
        @click="emit('item', item.id)"
      >
        <img :src="item.thumbnail" alt="" />
        <span>
          <b>{{ item.name }}</b>
          <small>{{ supports(item.id) || '外观装备' }}</small>
          <small v-if="props.missing.includes(item.id)">需联网</small>
        </span>
        <Icon v-if="game.project.worn[category] === item.id" name="check" />
      </button>
    </div>
  </template>
</template>
<style scoped>
.roster,
.rack {
  display: grid;
  gap: 10px;
  overflow: auto;
  min-height: 108px;
  max-height: 54dvh;
  padding: 4px 3px 6px;
}
.roster {
  grid-template-columns: repeat(auto-fit, minmax(28%, 1fr));
}
.entry {
  border-radius: 19px;
  overflow: hidden;
  padding: 7px 8px;
  gap: 9px;
  text-align: left;
  background: radial-gradient(ellipse at 20% 0%, #288ec7, #0c488c 64%, #08376a);
  border: 2px solid #59c9ff;
  box-shadow:
    inset 0 2px 2px #dcffff61,
    0 3px #00234c;
  justify-content: start;
  font-size: clamp(15px, 4.4cqw, 20px);
  overflow-wrap: anywhere;
}
.entry small {
  display: block;
  font-size: 12px;
  color: #c7f6ff;
  margin-top: 4px;
}
.entry img {
  width: 24%;
  aspect-ratio: 1;
  object-fit: contain;
  filter: drop-shadow(0 3px 3px #001d4e66);
}
.entry[aria-pressed='true'] {
  border-color: #ffe769;
  background: radial-gradient(ellipse at 20% 0%, #36a7e1, #1358a4);
  color: #fff8bc;
}
.entry .icon {
  position: absolute;
  right: 6px;
  top: 6px;
  background: #008e78;
  border-radius: 50%;
  border: 1px solid #acffe6;
  padding: 3px;
  color: white;
}
.portrait {
  flex-direction: column;
  gap: 2px;
  padding: 6px 5px 12px;
}
.portrait img {
  width: 90%;
  max-height: 21dvh;
}
.kit {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  width: 35%;
  flex-shrink: 0;
}
.kit img {
  width: 100%;
}
.slot-list {
  display: flex;
  overflow: auto;
  align-items: center;
  justify-content: space-between;
}
.slot-list button {
  font-size: 14px;
  flex-direction: column;
  gap: 4px;
  border-radius: 10px;
}
.slot-list button[aria-pressed='true'] {
  color: #ffed94;
  background: #032954;
}
</style>
