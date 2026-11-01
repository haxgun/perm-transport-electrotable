export interface BoardTransportType {
  transportTypeId: number
  name: string
}

export interface BoardRoute {
  routeId: string
  routeNumber: string
  routeName: string
  transportTypeId: number
}

export interface BoardStop {
  stoppointId: number
  stoppointName: string
  note?: string
}

export type BoardStopDirectionId = 'forward' | 'backward'

export interface BoardStopDirection {
  direction: BoardStopDirectionId
  label: string
  stops: BoardStop[]
}

export interface BoardRoutesResponse {
  transportTypes: BoardTransportType[]
  routes: BoardRoute[]
}

export interface BoardStopsResponse {
  routeId: string
  directions: BoardStopDirection[]
}

export interface BoardArrival {
  routeId: string
  routeNumber: string
  routeName: string
  arrivalTime: string
  vehiclePlate?: string
  arrivalMinutes: number
}

export interface BoardArrivalsResponse {
  stoppointId: number
  arrivals: BoardArrival[]
}

export function isUrgentArrival(arrivalMinutes: number): boolean {
  return arrivalMinutes >= 0 && arrivalMinutes <= 5
}
