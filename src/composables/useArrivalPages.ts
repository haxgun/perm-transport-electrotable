import { computed, ref, watch, type Ref } from 'vue'
import type { BoardArrival } from '@transport-board/shared'

export function rowsThatFit(height: number, rowHeight: number) {
  return rowHeight > 0 ? Math.max(1, Math.floor(height / rowHeight)) : 1
}

export function useArrivalPages<T extends BoardArrival>(arrivals: Ref<T[]>, capacity: Ref<number>, seconds: () => number) {
  const page = ref(0)
  const pageCount = computed(() => Math.ceil(arrivals.value.length / capacity.value))
  const rows = computed(() => {
    const start = page.value * capacity.value
    return arrivals.value.slice(start, start + capacity.value)
  })

  watch([pageCount, seconds, capacity], ([count, delay], _, onCleanup) => {
    page.value = 0
    if (count < 2) return
    const timer = window.setInterval(() => {
      page.value = (page.value + 1) % count
    }, delay * 1000)
    onCleanup(() => window.clearInterval(timer))
  }, { immediate: true })

  return { rows, page, pageCount }
}
