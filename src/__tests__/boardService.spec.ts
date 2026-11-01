import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  findBoardVehicleArrival,
  getBoardRoutes,
  getBoardStops,
  getPermDateInputValue,
} from '../services/board'

const routeId = 'board-stop-cache-check'

function getUpstreamUrl(input: RequestInfo | URL): URL {
  const requestUrl = input instanceof URL
    ? input.href
    : typeof input === 'string'
      ? input
      : input.url
  const upstreamUrl = new URL(requestUrl).searchParams.get('url')
  if (!upstreamUrl) throw new Error('Expected the GorTrans URL in the proxy request.')
  return new URL(upstreamUrl)
}

describe('board stop metadata cache', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reuses a successful response only for the same route and Perm service date', async () => {
    const requestedUrls: string[] = []
    let responseNumber = 0
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const inputUrl = input instanceof URL
        ? input.href
        : typeof input === 'string'
          ? input
          : input.url
      const proxyUrl = new URL(inputUrl)
      const upstreamUrl = proxyUrl.searchParams.get('url')
      if (!upstreamUrl) throw new Error('Expected the GorTrans URL in the proxy request.')
      requestedUrls.push(upstreamUrl)

      responseNumber += 1
      return new Response(JSON.stringify({
        routeId,
        fwdStoppoints: [{ stoppointId: 1, stoppointName: `Остановка ${responseNumber}` }],
        bkwdStoppoints: [],
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    const first = await getBoardStops(routeId, undefined, '2026-10-30')
    const cached = await getBoardStops(routeId, undefined, '2026-10-30')
    const nextDate = await getBoardStops(routeId, undefined, '2026-10-31')

    expect(cached).toBe(first)
    expect(nextDate.directions[0]?.stops[0]?.stoppointName).toBe('Остановка 2')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(requestedUrls.map((url) => new URL(url).pathname)).toEqual([
      `/json/full-route/30.10.2026/${routeId}/`,
      `/json/full-route/31.10.2026/${routeId}/`,
    ])
  })
})

describe('board route catalog', () => {
  afterEach(() => vi.restoreAllMocks())

  it('keeps route IDs that are reused by different transport types', async () => {
    const routeTree = [
      {
        routeTypeId: 0,
        title: 'Автобусы',
        children: [{
          routeTypeId: 0,
          routeId: 'shared-route',
          routeNumber: '2',
          title: '2, Автобус №2',
        }],
      },
      {
        routeTypeId: 2,
        title: 'Трамваи',
        children: [{
          routeTypeId: 2,
          routeId: 'shared-route',
          routeNumber: '2',
          title: '2, Трамвай №2',
        }],
      },
    ]
    const requestedPaths: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      requestedPaths.push(getUpstreamUrl(input).pathname)
      return new Response(JSON.stringify(routeTree), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    const response = await getBoardRoutes(undefined, '2026-11-01')
    expect(requestedPaths).toEqual(['/json/route-types-tree/01.11.2026/'])

    expect(response.transportTypes).toEqual([
      { transportTypeId: 0, name: 'Автобусы' },
      { transportTypeId: 2, name: 'Трамваи' },
    ])
    expect(response.routes).toEqual([
      {
        routeId: 'shared-route',
        routeNumber: '2',
        routeName: 'Автобус №2',
        transportTypeId: 0,
      },
      {
        routeId: 'shared-route',
        routeNumber: '2',
        routeName: 'Трамвай №2',
        transportTypeId: 2,
      },
    ])
  })
})

describe('Perm date input', () => {
  it('formats the date in Perm time rather than the device timezone', () => {
    expect(getPermDateInputValue(new Date('2026-10-30T19:00:00.000Z'))).toBe('2026-10-31')
  })
})

describe('vehicle plate lookup', () => {
  afterEach(() => vi.restoreAllMocks())

  const movingAutos = {
    status: 'success',
    autos: [{
      kodPe: 1236,
      routeType: 0,
      routeId: '80',
      routeNumber: '80',
      gosNom: 'Р749УС159',
    }],
  }

  it('matches Latin-typed Russian plates and returns the selected stop time', async () => {
    const requestedPaths: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = getUpstreamUrl(input).pathname
      requestedPaths.push(path)
      if (path === '/json/get-moving-autos/-80-') {
        return new Response(JSON.stringify(movingAutos), { status: 200 })
      }
      if (path === '/json/autos/1236') {
        return new Response(JSON.stringify({
          status: 'success',
          data: {
            vehicleInfo: {
              routeId: '80',
              routeNumber: '80',
              routeName: 'ДДК им. Кирова — Ипподром',
              routeTypeId: 0,
              stopTimes: [{
                stopId: 54800,
                arrivalTime: '12:10:00',
                stopName: 'Трамвайная прямая',
              }],
            },
          },
        }), { status: 200 })
      }
      throw new Error(`Unexpected endpoint: ${path}`)
    })

    const arrival = await findBoardVehicleArrival(
      '80',
      0,
      54800,
      'P749YC159',
      undefined,
      new Date('2026-11-01T07:05:00.000Z'),
    )

    expect(arrival).toEqual({
      routeId: '80',
      routeNumber: '80',
      routeName: 'ДДК им. Кирова — Ипподром',
      vehiclePlate: 'Р749УС159',
      arrivalTime: '12:10:00',
      arrivalMinutes: 5,
    })
    expect(requestedPaths).toEqual(['/json/get-moving-autos/-80-', '/json/autos/1236'])
  })

  it('does not query vehicle details when the plate is absent from the selected route', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(movingAutos), { status: 200 }),
    )

    const arrival = await findBoardVehicleArrival('80', 0, 54800, 'А001АА159')

    expect(arrival).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
