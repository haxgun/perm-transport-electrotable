import { describe, expect, it } from 'vitest'
import { formatPermDate, TransPerm, TransPermException } from '../src'

describe('TransPerm', () => {
  it('uses Perm local date at the UTC date boundary', () => {
    expect(formatPermDate(new Date('2026-10-30T20:00:00.000Z'))).toBe('31.10.2026')
  })

  it('reports upstream HTTP failures as TransPermException with status', async () => {
    const client = new TransPerm({
      fetch: async () => new Response(null, { status: 503 }),
    })

    await expect(client.getAuto(1072)).rejects.toMatchObject({
      name: 'TransPermException',
      status: 503,
    })
  })

  it('reports invalid JSON as a typed API exception', async () => {
    const client = new TransPerm({
      fetch: async () => new Response('<html>maintenance</html>', { status: 200 }),
    })

    await expect(client.getAuto(1072)).rejects.toBeInstanceOf(TransPermException)
  })
})
