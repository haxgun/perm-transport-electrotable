import { TransPermException } from './TransPermException'

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue }

export interface TransPermOptions {
  baseUrl?: string
  fetch?: typeof globalThis.fetch
  timeoutMs?: number
}

const DEFAULT_BASE_URL = 'https://map.gortransperm.ru/json'
const DEFAULT_TIMEOUT_MS = 10_000

export class TransPerm {
  private readonly baseUrl: string
  private readonly fetcher: typeof globalThis.fetch
  private readonly timeoutMs: number

  constructor(options: TransPermOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
    this.fetcher = options.fetch ?? globalThis.fetch
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    if (!Number.isFinite(this.timeoutMs) || this.timeoutMs <= 0) {
      throw new RangeError('timeoutMs must be a positive number.')
    }
  }

  getRouteTypesTree(date: string): Promise<JsonValue> {
    return this.query(`/route-types-tree/${this.segment(date)}/`)
  }

  getFullRoute(date: string, routeId: string | number): Promise<JsonValue> {
    return this.query(`/full-route/${this.segment(date)}/${this.segment(routeId)}/`)
  }

  getStoppointRoutes(date: string, stoppointId: string | number): Promise<JsonValue> {
    return this.query(`/stoppoint-routes/${this.segment(date)}/${this.segment(stoppointId)}`)
  }

  getArrivalTimesVehicles(stoppointId: string | number): Promise<JsonValue> {
    return this.query(this.cacheBust(`/arrival-times-vehicles/${this.segment(stoppointId)}`))
  }

  getStoppointTimeTable(date: string, stoppointId: string | number): Promise<JsonValue> {
    return this.query(this.cacheBust(
      `/stoppoint-time-table/${this.segment(date)}/${this.segment(stoppointId)}`,
    ))
  }

  getTimeTableH(
    date: string,
    routeId: string | number,
    stoppointId: string | number,
  ): Promise<JsonValue> {
    return this.query(
      `/time-table-h/${this.segment(date)}/${this.segment(routeId)}/${this.segment(stoppointId)}`,
    )
  }

  getMovingAutos(routeId: string | number): Promise<JsonValue> {
    return this.query(this.cacheBust(`/get-moving-autos/-${this.segment(routeId)}-`))
  }

  getAuto(vehicleId: string | number): Promise<JsonValue> {
    return this.query(`/autos/${this.segment(vehicleId)}`)
  }

  search(query: string): Promise<JsonValue> {
    return this.query(`/search?q=${encodeURIComponent(query)}`)
  }

  getNews(): Promise<JsonValue> {
    return this.query(this.cacheBust('/news-links'))
  }

  getBoards(): Promise<JsonValue> {
    return this.query('/boards')
  }

  getTicketPoints(): Promise<JsonValue> {
    return this.query('/ticket-points')
  }

  private segment(value: string | number): string {
    return encodeURIComponent(String(value))
  }

  private cacheBust(path: string): string {
    return `${path}?_=${Math.floor(Date.now() / 1000)}`
  }

  private async query(path: string): Promise<JsonValue> {
    const url = `${this.baseUrl}${path}`
    let response: Response
    try {
      response = await this.fetcher(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (cause) {
      throw new TransPermException('Не удалось выполнить запрос к API Перми.', { url, cause })
    }

    if (!response.ok) {
      throw new TransPermException(`API Перми ответил HTTP ${response.status}.`, {
        url,
        status: response.status,
      })
    }

    try {
      return await response.json() as JsonValue
    } catch (cause) {
      throw new TransPermException('API Перми вернул некорректный JSON.', {
        url,
        status: response.status,
        cause,
      })
    }
  }
}

export function formatPermDate(date = new Date()): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Asia/Yekaterinburg',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}
