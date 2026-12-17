import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rowsThatFit, useArrivalPages } from '../composables/useArrivalPages'

function setup(count: number) {
  const arrivals = ref(Array.from({ length: count }, (_, index) => ({
    routeId: String(index), routeNumber: String(index), routeName: 'Маршрут',
    arrivalMinutes: index, arrivalTime: '12:00',
  })))
  const delay = ref(5)
  const capacity = ref(5)
  const scope = effectScope()
  const pages = scope.run(() => useArrivalPages(arrivals, capacity, () => delay.value))!
  return { ...pages, arrivals, delay, capacity, scope }
}

describe('arrival pages', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('shows only whole rows and restarts paging after a resize', async () => {
    const { capacity, rows, page, pageCount, scope } = setup(15)
    capacity.value = rowsThatFit(639, 80)
    await nextTick()
    expect(rows.value).toHaveLength(7)
    vi.advanceTimersByTime(5000)
    expect(rows.value[0]?.routeId).toBe('7')
    capacity.value = rowsThatFit(240, 80)
    await nextTick()
    expect(page.value).toBe(0)
    expect(rows.value).toHaveLength(3)
    expect(pageCount.value).toBe(5)
    capacity.value = rowsThatFit(1200, 80)
    await nextTick()
    expect(vi.getTimerCount()).toBe(0)
    scope.stop()
  })

  it('cycles five at a time, keeping a partial last page', () => {
    const { rows, page, scope } = setup(12)
    expect(rows.value).toHaveLength(5)
    vi.advanceTimersByTime(4999)
    expect(page.value).toBe(0)
    vi.advanceTimersByTime(1)
    expect(rows.value.map(item => item.routeId)).toEqual(['5', '6', '7', '8', '9'])
    vi.advanceTimersByTime(5000)
    expect(rows.value.map(item => item.routeId)).toEqual(['10', '11'])
    vi.advanceTimersByTime(5000)
    expect(page.value).toBe(0)
    scope.stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('runs only for more than five arrivals and responds to interval changes', async () => {
    const { arrivals, rows, page, delay, scope } = setup(10)
    delay.value = 10
    await nextTick()
    vi.advanceTimersByTime(5000)
    expect(page.value).toBe(0)
    vi.advanceTimersByTime(5000)
    expect(page.value).toBe(1)
    arrivals.value.splice(5)
    await nextTick()
    expect(rows.value).toHaveLength(5)
    expect(vi.getTimerCount()).toBe(0)
    scope.stop()
  })
})
