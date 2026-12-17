<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

defineProps<{ name: string, pageSeconds?: number }>()
const viewport = ref<HTMLElement>()
const text = ref<HTMLElement>()
const overflow = ref(0)
let observer: ResizeObserver | undefined

onMounted(() => {
  if (!viewport.value || !text.value || !window.ResizeObserver) return
  observer = new ResizeObserver(() => {
    if (text.value && viewport.value) overflow.value = Math.max(0, text.value.offsetWidth - viewport.value.clientWidth)
  })
  observer.observe(viewport.value)
  observer.observe(text.value)
})
onUnmounted(() => observer?.disconnect())
</script>

<template>
  <div ref="viewport" class="route-name" :title="name">
    <span ref="text" :class="{ scroll: overflow }" :style="{ '--offset': -overflow + 'px', '--duration': Math.min(pageSeconds ?? Infinity, 3 + overflow / 30) + 's' }">{{ name }}</span>
  </div>
</template>
