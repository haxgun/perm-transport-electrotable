import type { BoardArrival } from '@transport-board/shared'

export type ArrivalRow = BoardArrival & { rowId: number }

function seconds(value: string) {
  const [hours = 0, minutes = 0, seconds = 0] = value.split(':').map(Number)
  return hours * 3600 + minutes * 60 + seconds
}

// Forecasts have no trip ID. Match the closest times first so two buses
// on the same route don't swap identities when the first one disappears.
export function matchArrivals(next: BoardArrival[], previous: ArrivalRow[], newId: () => number): ArrivalRow[] {
  const candidates = []
  for (const [index, item] of next.entries()) {
    for (const old of previous) {
      if (item.routeId !== old.routeId || item.vehiclePlate !== old.vehiclePlate) continue
      const delta = Math.abs(seconds(item.arrivalTime) - seconds(old.arrivalTime))
      const distance = Math.min(delta, 86400 - delta)
      if (distance <= 180) candidates.push({ index, rowId: old.rowId, distance })
    }
  }

  const matched = new Map<number, number>()
  const used = new Set<number>()
  for (const { index, rowId } of candidates.sort((a, b) => a.distance - b.distance)) {
    if (matched.has(index) || used.has(rowId)) continue
    matched.set(index, rowId)
    used.add(rowId)
  }
  return next.map((item, index) => ({ ...item, rowId: matched.get(index) ?? newId() }))
}
