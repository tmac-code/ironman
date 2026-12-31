<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useGame } from '../stores/game'
import { character } from '../config/equipment'
import { useOffline } from '../stores/offline'
import { humanSize } from '../offline/manifest'
import Icon from './Icon.vue'

const emit = defineEmits<{ recover: [] }>()
const game = useGame()
const offline = useOffline()
const confirm = ref(false)
onMounted(() => void offline.refresh())
async function update() {
  await game.persist()
  if (!game.failed && !game.temporary) offline.activate()
}
async function clear() {
  await offline.clearExtras()
  confirm.value = false
}
</script>
<template>
  <p v-if="!offline.supported">离线模式需要在本机或 HTTPS 地址打开正式构建。当前可在线体验。</p>
  <template v-else-if="confirm">
    <p>
      清理已下载的扩展资源？{{
        character().name
      }}、烈焰先锋、作品和收藏都会保留。再次使用扩展模型时需要联网补齐。
    </p>
    <div class="command-bar">
      <button class="small-blue" @click="confirm = false">取消</button>
      <button class="primary" @click="clear">确认清理</button>
    </div>
  </template>
  <template v-else>
    <strong class="offline-label" role="status">{{ offline.label }}</strong>
    <div class="storage" v-if="offline.manifest">
      <progress max="100" :value="offline.summary.percent" aria-label="下载进度"></progress>
      <b>{{ offline.summary.percent }}%</b>
      <p>已下载 {{ humanSize(offline.summary.done) }} / {{ humanSize(offline.summary.total) }}</p>
      <p>
        还需 {{ humanSize(offline.summary.total - offline.summary.done) }}
        <span v-if="offline.free !== undefined">· 可用 {{ humanSize(offline.free) }}</span>
      </p>
      <small>资源版本 {{ offline.manifest.version }}</small>
    </div>
    <p v-if="offline.issue" role="alert">{{ offline.issue }}</p>
    <p v-else-if="!offline.online">当前离线，已下载的装备可继续使用。</p>
    <button
      v-if="offline.update"
      class="primary"
      @click="update"
      :disabled="game.failed || game.temporary || offline.downloading"
    >
      重开并使用新版
    </button>
    <button v-if="offline.downloading" class="small-blue" @click="offline.pause()">暂停下载</button>
    <button
      v-else-if="!offline.summary.full && !offline.installing"
      class="primary"
      @click="offline.download()"
    >
      <Icon name="download" />
      {{ offline.issue ? '重试下载' : '下载全部资源' }}
    </button>
    <button v-if="game.temporary" class="small-blue" :disabled="offline.downloading" @click="emit('recover')">
      补齐并恢复原作品
    </button>
    <button
      class="small-blue"
      @click="offline.refresh()"
      :disabled="!offline.manifest || offline.downloading || offline.checking"
    >
      重新检查
    </button>
    <button @click="confirm = true" :disabled="offline.downloading || !offline.manifest">清理扩展资源</button>
  </template>
</template>

<style scoped>
.offline-label {
  color: #86ffe7;
}
.storage {
  padding: 14px 12px;
  border-radius: 15px;
  background: #042855;
}
progress {
  width: 78%;
  height: 19px;
  accent-color: #12dfbd;
  vertical-align: middle;
}
.storage b {
  margin-left: 3%;
}
.storage p {
  margin: 7px 0;
  font-size: 14px;
}
.storage small {
  color: #98c4f0;
  font-size: 12px;
}
</style>
