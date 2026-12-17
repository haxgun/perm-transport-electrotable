import { defineStore } from 'pinia'
import type { BoardStop } from '@transport-board/shared'

export interface StopChoice extends BoardStop {
  routeId: string
  transportTypeId: number
  transportName: string
}

export function stopKey(stop: StopChoice) {
  return `${stop.transportTypeId}:${stop.stoppointId}`
}

export const useWorkspace = defineStore('workspace', {
  state: () => ({
    theme: 'system' as 'light' | 'dark' | 'system',
    favorites: [] as StopChoice[],
  }),
  actions: {
    toggleFavorite(stop: StopChoice) {
      const index = this.favorites.findIndex(item => stopKey(item) === stopKey(stop))
      if (index >= 0) this.favorites.splice(index, 1)
      else this.favorites.push(stop)
    },
  },
  persist: { key: 'transport-board.workspace.v1', pick: ['theme', 'favorites'] },
})
