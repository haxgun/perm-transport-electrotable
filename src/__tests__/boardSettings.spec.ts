import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { useBoardSettingsStore } from '../stores/boardSettings'

const STORAGE_KEY = 'transport-board.selection.v1'
const storage = {
  values: new Map<string, string>(),
  clear() {
    this.values.clear()
  },
  getItem(key: string) {
    return this.values.get(key) ?? null
  },
  setItem(key: string, value: string) {
    this.values.set(key, value)
  },
}


function activateFreshPinia() {
  const pinia = createPinia().use(createPersistedState({ storage }))
  createApp({}).use(pinia)
  setActivePinia(pinia)
}

beforeEach(() => {
  storage.clear()
  activateFreshPinia()
})

afterEach(() => storage.clear())

describe('persistent board settings', () => {
  it('restores the previous selection and persists appearance independently of reset', () => {
    storage.setItem(STORAGE_KEY, JSON.stringify({
      transportTypeId: 2,
      routeId: '802',
      stoppointId: 54800,
    }))

    const settings = useBoardSettingsStore()
    expect(settings.transportTypeId).toBe(2)
    expect(settings.routeId).toBe('802')
    expect(settings.stoppointId).toBe(54800)
    expect(settings.textScale).toBe(100)

    settings.setTextScale(130)
    settings.resetSelection()
    activateFreshPinia()

    const restored = useBoardSettingsStore()
    expect(restored.transportTypeId).toBeNull()
    expect(restored.routeId).toBeNull()
    expect(restored.stoppointId).toBeNull()
    expect(restored.textScale).toBe(130)
  })

  it('accepts only supported text scale steps', () => {
    const settings = useBoardSettingsStore()
    settings.setTextScale(130)
    settings.setTextScale(125)

    expect(settings.textScale).toBe(130)
  })

  it('restores the interval, route filters and collapsed panel', async () => {
    const settings = useBoardSettingsStore()
    expect(settings.pageSeconds).toBe(5)
    settings.pageSeconds = 10
    settings.collapsed = true
    settings.toggleRoute('0:80', '80')
    await nextTick()
    activateFreshPinia()
    const restored = useBoardSettingsStore()
    expect(restored.pageSeconds).toBe(10)
    expect(restored.collapsed).toBe(true)
    expect(restored.hiddenRoutes).toEqual({ '0:80': '80' })
    restored.toggleRoute('0:80', '80')
    expect(restored.hiddenRoutes).toEqual({})
  })
})
