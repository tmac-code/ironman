export interface Resource {
  path: string
  bytes: number
  hash: string
  base: boolean
}
export interface ResourceList {
  version: string
  namespace: string
  files: Resource[]
}

export function humanSize(bytes: number) {
  const mb = bytes / 1_000_000
  return mb >= 1000
    ? (mb / 1000).toFixed(1) + ' GB'
    : mb >= 1
      ? mb.toFixed(2) + ' MB'
      : Math.ceil(bytes / 1000) + ' KB'
}

export function summarize(files: Resource[], available: ReadonlySet<string>) {
  const ready = files.filter((file) => available.has(file.path))
  const bytes = (items: Resource[]) => items.reduce((n, item) => n + item.bytes, 0)
  const total = bytes(files)
  const done = bytes(ready)
  return {
    total,
    done,
    count: ready.length,
    base: files.length > 0 && files.every((file) => !file.base || available.has(file.path)),
    full: files.length > 0 && ready.length === files.length,
    percent: total ? Math.floor((done * 100) / total) : 0,
  }
}
