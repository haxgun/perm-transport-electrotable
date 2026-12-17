import { defineStore } from 'pinia'

export const BOARD_TEXT_SCALES = [100, 110, 120, 130, 140] as const

export type BoardTextScale = (typeof BOARD_TEXT_SCALES)[number]

function isBoardTextScale(value: number): value is BoardTextScale {
  return BOARD_TEXT_SCALES.some((scale) => scale === value)
}

export const useBoardSettingsStore = defineStore('board-settings', {
  state: () => ({
    collapsed: false,
    pageSeconds: 5,
    hiddenRoutes: {} as Record<string, string>,
    transportTypeId: 0 as number | null,
    routeId: '80' as string | null,
    stoppointId: 54700 as number | null,
    textScale: 100 as BoardTextScale,
  }),
  actions: {
    toggleRoute(id: string, label: string) {
      if (this.hiddenRoutes[id]) delete this.hiddenRoutes[id]
      else this.hiddenRoutes[id] = label
    },
    setTransportType(transportTypeId: number) {
      this.$patch({ transportTypeId, routeId: null, stoppointId: null })
    },
    setRoute(routeId: string) {
      this.$patch({ routeId, stoppointId: null })
    },
    setStop(stoppointId: number | null) {
      this.stoppointId = stoppointId
    },
    setTextScale(value: number) {
      if (isBoardTextScale(value)) this.textScale = value
    },
    normalizeTextScale() {
      if (!isBoardTextScale(this.textScale)) this.textScale = 100
    },
    resetSelection() {
      this.$patch({ transportTypeId: null, routeId: null, stoppointId: null })
    },
  },
  persist: {
    key: 'transport-board.selection.v1',
    pick: ['pageSeconds', 'collapsed', 'hiddenRoutes', 'transportTypeId', 'routeId', 'stoppointId', 'textScale'],
  },
})
