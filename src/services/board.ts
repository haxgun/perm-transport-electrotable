import { formatPermDate, TransPerm, type JsonValue } from '@transport-board/transperm-api'
import type {
  BoardArrival,
  BoardArrivalsResponse,
  BoardRoute,
  BoardRoutesResponse,
  BoardStop,
  BoardStopDirection,
  BoardStopDirectionId,
  BoardStopsResponse,
  BoardTransportType,
} from '@transport-board/shared'

const CORS_PROXY_ENDPOINT = 'https://proxy.cors.dev/raw'
const PROXY_TIMEOUT_MS = 30_000
const boardStopsCache = new Map<string, BoardStopsResponse>()
const permDateInputFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Yekaterinburg',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function proxyFetch(signal?: AbortSignal): typeof globalThis.fetch {
  return (input, init) => {
    const upstreamUrl = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url
    const proxyUrl = new URL(CORS_PROXY_ENDPOINT)
    proxyUrl.searchParams.set('url', upstreamUrl)
    const signalForRequest = signal && init?.signal
      ? AbortSignal.any([signal, init.signal])
      : signal ?? init?.signal
    return globalThis.fetch(proxyUrl, {
      ...init,
      signal: signalForRequest,
    })
  }
}

function createTransPerm(signal?: AbortSignal): TransPerm {
  return new TransPerm({ fetch: proxyFetch(signal), timeoutMs: PROXY_TIMEOUT_MS })
}

export function getPermDateInputValue(date = new Date()): string {
  const parts = Object.fromEntries(
    permDateInputFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}

function formatServiceDate(dateInput?: string): string {
  if (dateInput === undefined) return formatPermDate()

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput)
  if (!match) throw new RangeError('Дата маршрута указана в неверном формате.')
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12))
  if (date.toISOString().slice(0, 10) !== dateInput) {
    throw new RangeError('Дата маршрута указана неверно.')
  }
  return formatPermDate(date)
}

function parseBoardRoutes(value: JsonValue): BoardRoutesResponse {
  if (!Array.isArray(value)) throw new Error('API Перми вернул список маршрутов в неверном формате.')

  const routesById = new Map<string, BoardRoute>()
  const transportTypesById = new Map<number, BoardTransportType>()
  for (const typeValue of value) {
    if (!isObject(typeValue) || typeof typeValue.routeTypeId !== 'number' || !Number.isInteger(typeValue.routeTypeId)) continue
    if (typeof typeValue.title !== 'string' || !Array.isArray(typeValue.children)) continue

    const transportTypeId = typeValue.routeTypeId
    const transportTypeName = typeValue.title.trim()
    if (!transportTypeName) continue

    for (const routeValue of typeValue.children) {
      if (!isObject(routeValue) || routeValue.routeTypeId !== transportTypeId) continue
      if (typeof routeValue.routeId !== 'string' || typeof routeValue.routeNumber !== 'string') continue
      if (typeof routeValue.title !== 'string') continue

      const title = routeValue.title.trim()
      const delimiter = title.indexOf(',')
      routesById.set(`${transportTypeId}:${routeValue.routeId}`, {
        routeId: routeValue.routeId,
        routeNumber: routeValue.routeNumber,
        routeName: delimiter >= 0 ? title.slice(delimiter + 1).trim() : title,
        transportTypeId,
      })
      transportTypesById.set(transportTypeId, {
        transportTypeId,
        name: transportTypeName,
      })
    }
  }

  const routes = [...routesById.values()]
  if (routes.length === 0) throw new Error('API Перми не вернул маршруты.')
  return { transportTypes: [...transportTypesById.values()], routes }
}

function parseBoardStop(value: unknown): BoardStop | null {
  if (!isObject(value) || !Number.isInteger(value.stoppointId) || typeof value.stoppointName !== 'string') {
    return null
  }
  if (value.note !== undefined && typeof value.note !== 'string') return null

  return {
    stoppointId: value.stoppointId as number,
    stoppointName: value.stoppointName,
    ...(typeof value.note === 'string' ? { note: value.note } : {}),
  }
}

function parseBoardStopDirection(
  values: unknown[],
  direction: BoardStopDirectionId,
  seen: Set<number>,
): BoardStopDirection {
  const stops: BoardStop[] = []
  for (const stopValue of values) {
    const stop = parseBoardStop(stopValue)
    if (!stop || seen.has(stop.stoppointId)) continue
    seen.add(stop.stoppointId)
    stops.push(stop)
  }

  const directionName = direction === 'forward' ? 'Прямое направление' : 'Обратное направление'
  const firstStopName = stops[0]?.stoppointName
  const lastStopName = stops[stops.length - 1]?.stoppointName
  const label = firstStopName && lastStopName
    ? `${directionName}: ${firstStopName} → ${lastStopName}`
    : directionName
  return { direction, label, stops }
}

function parseStoppointRouteNames(value: JsonValue): Map<string, string> {
  const names = new Map<string, string>()
  if (!isObject(value) || !Array.isArray(value.routeTypes)) return names

  for (const typeValue of value.routeTypes) {
    if (!isObject(typeValue) || !Array.isArray(typeValue.children)) continue
    for (const routeValue of typeValue.children) {
      if (!isObject(routeValue)) continue
      if (typeof routeValue.routeId === 'string' && typeof routeValue.routeName === 'string') {
        names.set(routeValue.routeId, routeValue.routeName)
      }
    }
  }

  return names
}

function parseArrivals(
  value: JsonValue,
  routeNames: ReadonlyMap<string, string>,
  transportTypeId: number,
): BoardArrival[] {
  if (!isObject(value) || !Array.isArray(value.routeTypes)) {
    throw new Error('API Перми вернул прогноз прибытия в неверном формате.')
  }

  const arrivals: BoardArrival[] = []
  for (const typeValue of value.routeTypes) {
    if (!isObject(typeValue) || typeValue.routeTypeId !== transportTypeId || !Array.isArray(typeValue.routes)) continue

    for (const routeValue of typeValue.routes) {
      if (!isObject(routeValue) || !Array.isArray(routeValue.vehicles)) continue
      const routeNumber = typeof routeValue.routeNumber === 'string' || typeof routeValue.routeNumber === 'number'
        ? String(routeValue.routeNumber)
        : ''
      if (!routeNumber) continue
      const routeId = typeof routeValue.routeId === 'string' ? routeValue.routeId : routeNumber

      for (const vehicleValue of routeValue.vehicles) {
        if (!isObject(vehicleValue) || typeof vehicleValue.arrivalTime !== 'string') continue
        if (typeof vehicleValue.arrivalMinutes !== 'number' || !Number.isFinite(vehicleValue.arrivalMinutes) || vehicleValue.arrivalMinutes < 0) continue

        arrivals.push({
          routeId,
          routeNumber,
          routeName: routeNames.get(routeId) ?? routeNumber,
          arrivalTime: vehicleValue.arrivalTime,
          arrivalMinutes: vehicleValue.arrivalMinutes,
        })
      }
    }
  }

  return arrivals.sort((left, right) => left.arrivalMinutes - right.arrivalMinutes)
}

export async function getBoardRoutes(
  signal?: AbortSignal,
  dateInput?: string,
): Promise<BoardRoutesResponse> {
  const serviceDate = formatServiceDate(dateInput)
  return parseBoardRoutes(await createTransPerm(signal).getRouteTypesTree(serviceDate))
}

export async function getBoardStops(
  routeId: string,
  signal?: AbortSignal,
  dateInput?: string,
): Promise<BoardStopsResponse> {
  const serviceDate = formatServiceDate(dateInput)
  const cacheKey = `${serviceDate}:${routeId}`
  const cachedResponse = boardStopsCache.get(cacheKey)
  if (cachedResponse) return cachedResponse

  const value = await createTransPerm(signal).getFullRoute(serviceDate, routeId)
  if (!isObject(value) || String(value.routeId) !== routeId) {
    throw new Error('API Перми вернул неверный маршрут.')
  }
  if (!Array.isArray(value.fwdStoppoints) || !Array.isArray(value.bkwdStoppoints)) {
    throw new Error('API Перми вернул список остановок в неверном формате.')
  }

  const seen = new Set<number>()
  const directions = [
    parseBoardStopDirection(value.fwdStoppoints, 'forward', seen),
    parseBoardStopDirection(value.bkwdStoppoints, 'backward', seen),
  ]
  const response = { routeId, directions }
  boardStopsCache.set(cacheKey, response)
  return response
}

const PLATE_LETTER_MAP: Readonly<Record<string, string>> = {
  A: 'А',
  B: 'В',
  E: 'Е',
  K: 'К',
  M: 'М',
  H: 'Н',
  O: 'О',
  P: 'Р',
  C: 'С',
  T: 'Т',
  Y: 'У',
  X: 'Х',
}

function normalizePlate(value: string): string {
  return value.toLocaleUpperCase('ru-RU')
    .replace(/[\s-]/g, '')
    .replace(/[ABEKMHOPCTYX]/g, (letter) => PLATE_LETTER_MAP[letter] ?? letter)
}

interface BoardMovingVehicle {
  vehicleId: number
  routeId: string
  routeNumber: string
  transportTypeId: number
  plate: string
}

function parseMovingVehicles(
  value: JsonValue,
  routeId: string,
  transportTypeId: number,
): BoardMovingVehicle[] {
  if (!isObject(value) || !Array.isArray(value.autos)) {
    throw new Error('API Перми вернул список движущегося транспорта в неверном формате.')
  }

  const vehicles: BoardMovingVehicle[] = []
  for (const item of value.autos) {
    if (!isObject(item)) continue
    const itemRouteTypeId = typeof item.routeTypeId === 'number' ? item.routeTypeId : item.routeType
    const routeNumber = typeof item.routeNumber === 'number' || typeof item.routeNumber === 'string'
      ? String(item.routeNumber)
      : ''
    if (
      !Number.isInteger(item.kodPe)
      || typeof item.routeId !== 'string'
      || item.routeId !== routeId
      || itemRouteTypeId !== transportTypeId
      || !routeNumber
      || typeof item.gosNom !== 'string'
      || !item.gosNom.trim()
    ) continue

    vehicles.push({
      vehicleId: item.kodPe as number,
      routeId,
      routeNumber,
      transportTypeId,
      plate: item.gosNom.trim(),
    })
  }
  return vehicles
}

function minutesUntilPermTime(arrivalTime: string, now: Date): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(arrivalTime)
  if (!match) return null

  const currentTimeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Yekaterinburg',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const currentHour = Number(currentTimeParts.find(({ type }) => type === 'hour')?.value)
  const currentMinute = Number(currentTimeParts.find(({ type }) => type === 'minute')?.value)
  let minutes = Number(match[1]) * 60 + Number(match[2]) - currentHour * 60 - currentMinute
  if (minutes < 0) minutes += 24 * 60
  return minutes
}

function parseVehicleArrival(
  value: JsonValue,
  routeId: string,
  transportTypeId: number,
  stopId: number,
  plate: string,
  now: Date,
): BoardArrival | null {
  if (!isObject(value) || !isObject(value.data) || !isObject(value.data.vehicleInfo)) return null
  const info = value.data.vehicleInfo
  if (
    info.routeId !== routeId
    || info.routeTypeId !== transportTypeId
    || typeof info.routeNumber !== 'string'
    || typeof info.routeName !== 'string'
    || !Array.isArray(info.stopTimes)
  ) return null

  for (const stopTime of info.stopTimes) {
    if (!isObject(stopTime) || stopTime.stopId !== stopId || typeof stopTime.arrivalTime !== 'string') continue
    const arrivalMinutes = minutesUntilPermTime(stopTime.arrivalTime, now)
    if (arrivalMinutes === null) continue
    return {
      routeId,
      routeNumber: info.routeNumber,
      routeName: info.routeName,
      vehiclePlate: plate,
      arrivalTime: stopTime.arrivalTime,
      arrivalMinutes,
    }
  }
  return null
}

export async function findBoardVehicleArrival(
  routeId: string,
  transportTypeId: number,
  stopId: number,
  plate: string,
  signal?: AbortSignal,
  now = new Date(),
): Promise<BoardArrival | null> {
  const normalizedPlate = normalizePlate(plate)
  if (!normalizedPlate) return null

  const transPerm = createTransPerm(signal)
  const vehicles = parseMovingVehicles(
    await transPerm.getMovingAutos(routeId),
    routeId,
    transportTypeId,
  )
  const vehicle = vehicles.find((item) => normalizePlate(item.plate) === normalizedPlate)
  if (!vehicle) return null

  const vehicleInfo = await transPerm.getAuto(vehicle.vehicleId)
  return parseVehicleArrival(
    vehicleInfo,
    routeId,
    transportTypeId,
    stopId,
    vehicle.plate,
    now,
  )
}

export async function getBoardArrivals(
  stoppointId: number,
  transportTypeId: number,
  signal?: AbortSignal,
): Promise<BoardArrivalsResponse> {
  const serviceDate = formatPermDate()
  const transPerm = createTransPerm(signal)
  const [arrivalPayload, routePayload] = await Promise.all([
    transPerm.getArrivalTimesVehicles(stoppointId),
    transPerm.getStoppointRoutes(serviceDate, stoppointId).catch((error: unknown) => {
      if (signal?.aborted) throw error
      console.warn(`Не удалось загрузить названия маршрутов для остановки ${stoppointId}:`, error)
      return null
    }),
  ])

  return {
    stoppointId,
    arrivals: parseArrivals(arrivalPayload, parseStoppointRouteNames(routePayload), transportTypeId),
  }
}
