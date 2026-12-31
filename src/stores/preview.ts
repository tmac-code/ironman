import { defineStore } from 'pinia'

export const usePreview = defineStore('preview', {
  state: () => ({ ready: false, active: false, error: false }),
  actions: {
    toggle() {
      if (this.ready) this.active = !this.active
    },
  },
})
