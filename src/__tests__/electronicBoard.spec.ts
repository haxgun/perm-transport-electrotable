import { describe, expect, it } from 'vitest'
import { isUrgentArrival } from '@transport-board/shared'
import { matchArrivals } from '../composables/arrivalIdentity'

describe('arrival urgency', () => {
  it('marks arrivals from zero through five minutes as urgent', () => {
    expect(isUrgentArrival(0)).toBe(true)
    expect(isUrgentArrival(5)).toBe(true)
    expect(isUrgentArrival(5.01)).toBe(false)
    expect(isUrgentArrival(-1)).toBe(false)
  })
})

describe('forecast identity', () => {
  function trip(arrivalTime: string, routeId = '80') {
    return { routeId, routeName: 'Южная', routeNumber: routeId, arrivalMinutes: 5, arrivalTime }
  }

  it('keeps later buses when the first disappears and forecasts shift', () => {
    let n = 0
    const id = () => ++n
    const previous = matchArrivals([trip('12:00:00'), trip('12:02:00'), trip('12:08:00')], [], id)
    const next = matchArrivals([trip('12:01:50'), trip('12:08:23'), trip('12:19:00')], previous, id)
    expect(next.map(item => item.rowId)).toEqual([2, 3, 4])
  })

  it('keeps distinct keys for duplicate times, different routes and midnight corrections', () => {
    let n = 0
    const id = () => ++n
    const previous = matchArrivals([trip('23:59:50'), trip('23:59:50')], [], id)
    const next = matchArrivals([trip('00:00:05'), trip('00:00:05'), trip('00:00:05', '13')], previous, id)
    expect(next.map(item => item.rowId)).toEqual([1, 2, 3])
  })
})
