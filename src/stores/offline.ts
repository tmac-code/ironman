import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { summarize, type Resource, type ResourceList } from '../offline/manifest'

const spaceProblem = '存储空间不足，请腾出空间后重试。已下载的文件会保留。'
const networkProblem = '下载中断，请检查网络后重试。已下载的文件会保留。'

async function intact(cache: Cache, file: Resource) {
  const response = await cache.match(file.path)
  if (!response || response.headers.get('X-Workshop-Hash') !== file.hash) return false
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength !== file.bytes) return false
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const hex = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
  return file.hash === hex
}

export const useOffline = defineStore('offline', () => {
  const manifest = shallowRef<ResourceList>()
  const available = shallowRef(new Set<string>())
  const online = ref(navigator.onLine)
  const downloading = ref(false)
  const installing = ref(false)
  const checking = ref(false)
  const issue = ref('')
  const free = ref<number>()
  const update = ref(false)
  const supported =
    import.meta.env.PROD && isSecureContext && 'serviceWorker' in navigator && 'caches' in window
  let registration: ServiceWorkerRegistration | undefined
  let cancel: AbortController | undefined
  let controller: AbortController | undefined
  let checkingTask: Promise<void> | undefined
  let paused = false
  let replacing = false
  const list = computed(() => manifest.value?.files ?? [])
  const summary = computed(() => summarize(list.value, available.value))
  const label = computed(() =>
    summary.value.full
      ? '全部内容可离线'
      : summary.value.base
        ? '基础内容可离线'
        : !supported
          ? '需要安全的正式构建'
          : installing.value
            ? '正在准备基础内容'
            : '基础内容待补齐',
  )

  async function readStatus() {
    const data = manifest.value
    if (!data) return
    const cache = await caches.open(data.namespace + data.version)
    const files = new Set<string>()
    await Promise.all(
      data.files.map(async (file) => {
        if (await intact(cache, file)) files.add(file.path)
      }),
    )
    if (data !== manifest.value) return
    available.value = files
    try {
      const info = await navigator.storage?.estimate()
      if (info?.quota !== undefined) free.value = Math.max(0, info.quota - (info.usage ?? 0))
    } catch {
      free.value = undefined
    }
  }
  async function refresh() {
    if (!manifest.value) return
    if (!checkingTask) {
      checking.value = true
      checkingTask = readStatus()
        .catch(() => {
          available.value = new Set()
          issue.value = '无法读取资源缓存，请检查浏览器的存储设置。'
        })
        .finally(() => {
          checking.value = false
          checkingTask = undefined
        })
    }
    await checkingTask
  }
  async function connect() {
    if (!navigator.serviceWorker.controller) return
    try {
      const result = await fetch('/resources.json', { cache: 'no-store' })
      if (!result.ok) throw new Error()
      manifest.value = (await result.json()) as ResourceList
      await checkingTask
      await refresh()
      installing.value = false
      if (summary.value.base) issue.value = ''
    } catch {
      issue.value = networkProblem
      installing.value = false
    }
  }
  function signal() {
    online.value = navigator.onLine
    void refresh()
  }
  function watchWorker(reg: ServiceWorkerRegistration) {
    update.value = !!reg.waiting
    function track() {
      const installing = reg.installing
      if (!installing) return
      installing.addEventListener(
        'statechange',
        () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) update.value = true
          if (installing.state === 'redundant' && !manifest.value) {
            installingFailure()
          }
        },
        { signal: controller!.signal },
      )
    }
    reg.addEventListener('updatefound', track, { signal: controller!.signal })
    track()
  }
  function installingFailure() {
    installing.value = false
    issue.value ||= '基础资源暂未下载完成，请联网重试。'
  }
  async function start() {
    if (!supported) return
    controller?.abort()
    controller = new AbortController()
    const options = { signal: controller.signal }
    const sw = navigator.serviceWorker
    installing.value = !sw.controller
    window.addEventListener('online', signal, options)
    window.addEventListener('offline', signal, options)
    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden) signal()
      },
      options,
    )
    sw.addEventListener(
      'message',
      (event) => {
        if (event.data?.problem === 'space') issue.value = spaceProblem
        if (event.data?.problem === 'base') issue.value = networkProblem
      },
      options,
    )
    sw.addEventListener(
      'controllerchange',
      () => {
        if (replacing) {
          location.reload()
          return
        }
        if (manifest.value) {
          update.value = true
          return
        }
        void connect()
      },
      options,
    )
    if (sw.controller) await connect()
    try {
      registration = await sw.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      watchWorker(registration)
      if (sw.controller && !manifest.value) await connect()
    } catch {
      if (!sw.controller) installingFailure()
    }
  }
  async function download(paths?: string[]) {
    if (downloading.value) return
    if (!manifest.value) {
      issue.value = ''
      await start()
      return
    }
    cancel = new AbortController()
    const { signal } = cancel
    downloading.value = true
    issue.value = ''
    paused = false
    try {
      await refresh()
      const missing = list.value.filter(
        (f) => !available.value.has(f.path) && (!paths || paths.includes(f.path)),
      )
      const needs = missing.reduce((bytes, item) => bytes + item.bytes, 0)
      if (free.value !== undefined && needs > free.value) {
        issue.value = spaceProblem
        return
      }
      for (const file of missing) {
        if (paused) break
        const response = await fetch(file.path, {
          cache: 'no-store',
          headers: { 'X-Workshop-Download': '1' },
          signal,
        })
        if (response.status === 507) {
          issue.value = spaceProblem
          break
        }
        if (response.status === 409) {
          issue.value = '资源版本有变化，请联网重新打开游戏。'
          break
        }
        if (!response.ok) throw new Error()
        await response.arrayBuffer()
        available.value = new Set(available.value).add(file.path)
      }
    } catch {
      if (!paused) issue.value = networkProblem
    } finally {
      if (paused) issue.value = '下载已暂停。重试只补齐缺少的文件。'
      await checkingTask
      await refresh()
      if (!issue.value && !paths && !summary.value.full) issue.value = '校验未通过，请重试补齐。'
      cancel = undefined
      downloading.value = false
    }
  }
  function pause() {
    paused = true
    cancel?.abort()
  }
  function activate() {
    replacing = true
    if (registration?.waiting) registration.waiting.postMessage('activate')
    else location.reload()
  }
  async function clearExtras() {
    if (!manifest.value || downloading.value) return
    try {
      const cache = await caches.open(manifest.value.namespace + manifest.value.version)
      await Promise.all(list.value.filter((f) => !f.base).map((file) => cache.delete(file.path)))
      issue.value = ''
      await refresh()
    } catch {
      issue.value = '资源清理失败，请重试。'
    }
  }
  function dispose() {
    pause()
    controller?.abort()
  }
  return {
    manifest,
    available,
    online,
    downloading,
    installing,
    checking,
    issue,
    free,
    update,
    supported,
    summary,
    label,
    start,
    refresh,
    download,
    pause,
    activate,
    clearExtras,
    dispose,
  }
})
