<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

const now = ref(new Date())
const permTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Yekaterinburg',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
const formattedTime = computed(() => permTimeFormatter.format(now.value))
let clockTimer: number | undefined

onMounted(() => {
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})
onUnmounted(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
})
</script>

<template>
  <time :datetime="now.toISOString()" :aria-label="formattedTime" class="clock">
    <span v-for="(digit, index) in formattedTime" :key="index" aria-hidden="true">
      <Transition name="digit">
        <span :key="digit">{{ digit }}</span>
      </Transition>
    </span>
  </time>
</template>
