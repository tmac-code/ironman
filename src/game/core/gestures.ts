export interface TouchHandlers {
  tap(x: number, y: number): void
  drag(dx: number, dy: number): void
  zoom(scale: number): void
  press?(x: number, y: number): void
  release?(): void
}

/** Pointer capture keeps a drag inside its original viewport, including on cancellation. */
export function gestures(target: HTMLElement, handlers: TouchHandlers) {
  const input = new AbortController()
  const options = { signal: input.signal }
  const pointers = new Map<number, PointerEvent>()
  let origin: PointerEvent | undefined
  let moved = false
  const distance = (a: PointerEvent, b: PointerEvent) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  target.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      target.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, e)
      if (pointers.size === 1) {
        origin = e
        moved = false
        handlers.press?.(e.clientX, e.clientY)
      } else {
        moved = true
        handlers.release?.()
      }
    },
    options,
  )
  target.addEventListener(
    'pointermove',
    (e) => {
      const prev = pointers.get(e.pointerId)
      if (!prev || !origin) return
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId)!
        handlers.zoom(distance(other, e) / Math.max(1, distance(other, prev)))
      } else if (pointers.size === 1 && (moved || distance(e, origin) > 6)) {
        if (!moved) handlers.release?.()
        moved = true
        handlers.drag(e.clientX - prev.clientX, e.clientY - prev.clientY)
      }
      pointers.set(e.pointerId, e)
    },
    options,
  )
  const end = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    handlers.release?.()
    if (!moved && e.type === 'pointerup' && origin && distance(origin, e) <= 6) {
      handlers.tap(e.clientX, e.clientY)
    }
    if (pointers.size === 0) origin = undefined
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    target.addEventListener(name, end, options)
  }
  target.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      handlers.zoom(Math.exp(-e.deltaY * 0.001))
    },
    { ...options, passive: false },
  )
  return () => {
    input.abort()
    pointers.clear()
    handlers.release?.()
  }
}
