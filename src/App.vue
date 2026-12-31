<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

const core = new URLSearchParams(location.search).get('preview') === 'core'
const Screen = defineAsyncComponent(
  core ? () => import('./components/CorePreview.vue') : () => import('./components/Workshop.vue'),
)
function reveal() {
  document.getElementById('startup')?.remove()
  document.getElementById('app')?.removeAttribute('inert')
}
</script>
<template><Screen @opened="reveal" /></template>
