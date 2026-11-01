import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from 'vue'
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
})
