import { describe, expect, it } from 'vitest'
import { isUrgentArrival } from '@transport-board/shared'

describe('arrival urgency', () => {
  it('marks arrivals from zero through five minutes as urgent', () => {
    expect(isUrgentArrival(0)).toBe(true)
    expect(isUrgentArrival(5)).toBe(true)
    expect(isUrgentArrival(5.01)).toBe(false)
    expect(isUrgentArrival(-1)).toBe(false)
  })
})
