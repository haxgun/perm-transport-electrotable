<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import type {
  BoardArrival,
  BoardArrivalsResponse,
  BoardRoute,
  BoardStopDirection,
  BoardStopDirectionId,
  BoardTransportType,
} from '@transport-board/shared'
import StopArrivalBoard from '../components/StopArrivalBoard.vue'
import {
  findBoardVehicleArrival,
  getBoardArrivals,
  getBoardRoutes,
  getBoardStops,
  getPermDateInputValue,
} from '../services/board'
import { useBoardSettingsStore } from '../stores/boardSettings'

const ARRIVALS_REFRESH_INTERVAL_MS = 60_000
type SelectionMode = 'manual' | 'search'
type SearchMethod = 'route-stop' | 'plate'

const settingsStore = useBoardSettingsStore()
settingsStore.normalizeTextScale()
const {
  transportTypeId: selectedTransportTypeId,
  routeId: selectedRouteId,
  stoppointId: selectedStopId,
  textScale,
} = storeToRefs(settingsStore)

const initialPermDate = getPermDateInputValue()
const selectionMode = ref<SelectionMode>('manual')
const searchMethod = ref<SearchMethod>('route-stop')
const searchDate = ref(initialPermDate)
const todayPermDate = ref(initialPermDate)
const loadedRoutesDate = ref(initialPermDate)
const selectedSearchDirectionId = ref<BoardStopDirectionId | null>(null)
const transportTypes = ref<BoardTransportType[]>([])
const routes = ref<BoardRoute[]>([])
const directions = ref<BoardStopDirection[]>([])
const arrivals = ref<BoardArrivalsResponse | null>(null)
const plateSearchResult = ref<BoardArrival | null>(null)
const routesLoading = ref(false)
const stopsLoading = ref(false)
const arrivalsLoading = ref(false)
const plateSearchLoading = ref(false)
const routesError = ref('')
const stopsError = ref('')
const arrivalsError = ref('')
const plateSearchError = ref('')

let routesController: AbortController | null = null
let stopsController: AbortController | null = null
let arrivalsController: AbortController | null = null
let plateSearchController: AbortController | null = null
let arrivalsRefreshTimer: number | null = null

const boardError = computed(() => routesError.value || stopsError.value || arrivalsError.value)
const displayedArrivals = computed(() => {
  const vehicle = plateSearchResult.value
  const stopId = selectedStopId.value
  return vehicle && stopId !== null
    ? { stoppointId: stopId, arrivals: [vehicle] }
    : arrivals.value
})

function errorMessage(caught: unknown, fallback: string): string {
  if (caught instanceof TypeError) return 'Не удалось связаться с сервисом данных. Проверьте подключение.'
  return caught instanceof Error ? caught.message : fallback
}

function clearPlateSearch() {
  plateSearchController?.abort()
  plateSearchController = null
  plateSearchLoading.value = false
  plateSearchResult.value = null
  plateSearchError.value = ''
}

async function loadArrivals(stopId: number, transportTypeId: number, preserveCurrent = false) {
  arrivalsController?.abort()
  const controller = new AbortController()
  arrivalsController = controller
  if (!preserveCurrent) arrivals.value = null
  arrivalsError.value = ''
  arrivalsLoading.value = true

  try {
    arrivals.value = await getBoardArrivals(stopId, transportTypeId, controller.signal)
  } catch (caught) {
    if (controller.signal.aborted) return
    arrivalsError.value = errorMessage(caught, 'Не удалось загрузить ближайший транспорт.')
  } finally {
    if (!controller.signal.aborted) arrivalsLoading.value = false
  }
}

async function selectRoute(routeId: string, preferredStopId?: number, autoSelectStop = true) {
  const route = routes.value.find((item) =>
    item.routeId === routeId && item.transportTypeId === selectedTransportTypeId.value,
  )
  if (!route) return

  clearPlateSearch()
  selectedSearchDirectionId.value = null
  settingsStore.setRoute(routeId)
  directions.value = []
  arrivals.value = null
  stopsError.value = ''
  arrivalsError.value = ''
  arrivalsController?.abort()
  arrivalsLoading.value = false

  stopsController?.abort()
  const controller = new AbortController()
  stopsController = controller
  stopsLoading.value = true

  try {
    const response = await getBoardStops(routeId, controller.signal, loadedRoutesDate.value)
    if (controller.signal.aborted) return
    directions.value = response.directions
    if (!autoSelectStop) {
      settingsStore.setStop(null)
      return
    }

    const stops = response.directions.flatMap((direction) => direction.stops)
    const preferredStop = preferredStopId === undefined
      ? undefined
      : stops.find((stop) => stop.stoppointId === preferredStopId)
    const initialStop = preferredStop ?? (routeId === '80'
      ? stops.find((stop) => stop.stoppointId === 54700)
      : undefined)
    const stopId = initialStop?.stoppointId ?? stops[0]?.stoppointId ?? null
    settingsStore.setStop(stopId)
    if (stopId !== null) void loadArrivals(stopId, route.transportTypeId)

  } catch (caught) {
    if (controller.signal.aborted) return
    stopsError.value = errorMessage(caught, 'Не удалось загрузить остановки маршрута.')
  } finally {
    if (!controller.signal.aborted) stopsLoading.value = false
  }
}

function selectTransportType(transportTypeId: number) {
  if (!transportTypes.value.some((type) => type.transportTypeId === transportTypeId)) return
  const firstRoute = routes.value.find((route) => route.transportTypeId === transportTypeId)
  if (!firstRoute) return

  clearPlateSearch()
  selectedSearchDirectionId.value = null
  settingsStore.setTransportType(transportTypeId)
  void selectRoute(firstRoute.routeId)
}

function selectSearchRoute(routeId: string, transportTypeId: number) {
  if (
    selectionMode.value !== 'search'
    || !routes.value.some((route) =>
      route.routeId === routeId && route.transportTypeId === transportTypeId,
    )
  ) return

  settingsStore.setTransportType(transportTypeId)
  void selectRoute(routeId, undefined, false)
}

function selectSearchDirection(directionId: BoardStopDirectionId) {
  if (
    selectionMode.value !== 'search'
    || !directions.value.some((direction) =>
      direction.direction === directionId && direction.stops.length > 0,
    )
  ) return

  selectedSearchDirectionId.value = directionId
  settingsStore.setStop(null)
  clearPlateSearch()
  arrivalsController?.abort()
  arrivals.value = null
  arrivalsError.value = ''
  arrivalsLoading.value = false
}

function selectStop(stopId: number) {
  const transportTypeId = selectedTransportTypeId.value
  if (
    transportTypeId === null
    || !directions.value.some((direction) =>
      (selectionMode.value !== 'search' || direction.direction === selectedSearchDirectionId.value)
      && direction.stops.some((stop) => stop.stoppointId === stopId),
    )
  ) return

  clearPlateSearch()
  settingsStore.setStop(stopId)
  void loadArrivals(stopId, transportTypeId)
}

function resetSelection() {
  stopsController?.abort()
  arrivalsController?.abort()
  clearPlateSearch()
  settingsStore.resetSelection()
  selectedSearchDirectionId.value = null
  directions.value = []
  arrivals.value = null
  stopsError.value = ''
  arrivalsError.value = ''
  stopsLoading.value = false
  arrivalsLoading.value = false
}

function changeSelectionMode(nextMode: SelectionMode) {
  if (nextMode === selectionMode.value) return
  selectionMode.value = nextMode
  searchMethod.value = 'route-stop'
  selectedSearchDirectionId.value = null
  clearPlateSearch()

  if (nextMode === 'search') {
    resetSelection()
    if (loadedRoutesDate.value !== searchDate.value) {
      transportTypes.value = []
      routes.value = []
      void loadRoutes(searchDate.value, false)
    }
    return
  }

  const currentDate = getPermDateInputValue()
  todayPermDate.value = currentDate
  if (loadedRoutesDate.value !== currentDate) {
    stopsController?.abort()
    arrivalsController?.abort()
    directions.value = []
    arrivals.value = null
    transportTypes.value = []
    routes.value = []
    void loadRoutes(currentDate, true)
  }
}

function changeSearchMethod(method: SearchMethod) {
  if (method === searchMethod.value) return
  searchMethod.value = method
  clearPlateSearch()
}

function changeSearchDate(dateInput: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput) || dateInput === searchDate.value) return
  searchDate.value = dateInput
  resetSelection()
  transportTypes.value = []
  routes.value = []
  void loadRoutes(dateInput, false)
}

async function searchVehicleByPlate(plate: string) {
  const routeId = selectedRouteId.value
  const transportTypeId = selectedTransportTypeId.value
  const stopId = selectedStopId.value
  if (
    selectionMode.value !== 'search'
    || searchMethod.value !== 'plate'
    || routeId === null
    || transportTypeId === null
    || stopId === null
  ) return
  clearPlateSearch()
  if (searchDate.value !== todayPermDate.value) {
    plateSearchError.value = 'Поиск по госномеру доступен только для текущей даты.'
    return
  }
  if (plate.trim().length < 4) {
    plateSearchError.value = 'Введите госномер полностью.'
    return
  }

  const controller = new AbortController()
  plateSearchController = controller
  plateSearchLoading.value = true
  try {
    const result = await findBoardVehicleArrival(
      routeId,
      transportTypeId,
      stopId,
      plate,
      controller.signal,
    )
    if (controller.signal.aborted) return
    if (!result) {
      plateSearchError.value = 'На выбранном маршруте не найден транспорт с этим госномером, прибывающий к выбранной остановке.'
      return
    }
    plateSearchResult.value = result
  } catch (caught) {
    if (controller.signal.aborted) return
    plateSearchError.value = errorMessage(caught, 'Не удалось выполнить поиск по госномеру.')
  } finally {
    if (!controller.signal.aborted) plateSearchLoading.value = false
  }
}

function changeTextScale(value: number) {
  settingsStore.setTextScale(value)
}

async function loadRoutes(dateInput: string, restoreSelection: boolean) {
  routesController?.abort()
  const controller = new AbortController()
  routesController = controller
  routesLoading.value = true
  routesError.value = ''

  try {
    const response = await getBoardRoutes(controller.signal, dateInput)
    if (controller.signal.aborted) return
    transportTypes.value = response.transportTypes
    routes.value = response.routes
    loadedRoutesDate.value = dateInput
    if (!restoreSelection) return

    const selectionWasReset = selectedTransportTypeId.value === null
      && selectedRouteId.value === null
      && selectedStopId.value === null
    const restoredRoute = selectedRouteId.value !== null && selectedTransportTypeId.value !== null
      ? response.routes.find((route) =>
        route.routeId === selectedRouteId.value
        && route.transportTypeId === selectedTransportTypeId.value,
      )
      : undefined
    const initialRoute = selectionWasReset
      ? undefined
      : restoredRoute
        ?? response.routes.find((route) => route.routeId === '80' && route.transportTypeId === 0)
        ?? response.routes[0]
    if (initialRoute) {
      const preferredStopId = restoredRoute ? selectedStopId.value ?? undefined : undefined
      settingsStore.setTransportType(initialRoute.transportTypeId)
      await selectRoute(initialRoute.routeId, preferredStopId)
    }

  } catch (caught) {
    if (controller.signal.aborted) return
    routesError.value = errorMessage(caught, 'Не удалось загрузить виды транспорта и маршруты.')
  } finally {
    if (!controller.signal.aborted) routesLoading.value = false
  }
}

onMounted(() => {
  void loadRoutes(todayPermDate.value, true)
  arrivalsRefreshTimer = window.setInterval(() => {
    todayPermDate.value = getPermDateInputValue()
    const stopId = selectedStopId.value
    const transportTypeId = selectedTransportTypeId.value
    if (
      document.visibilityState !== 'visible'
      || stopId === null
      || transportTypeId === null
      || arrivalsLoading.value
      || plateSearchLoading.value
      || plateSearchResult.value !== null
    ) return

    void loadArrivals(stopId, transportTypeId, true)
  }, ARRIVALS_REFRESH_INTERVAL_MS)
})
onUnmounted(() => {
  if (arrivalsRefreshTimer !== null) window.clearInterval(arrivalsRefreshTimer)
  routesController?.abort()
  stopsController?.abort()
  arrivalsController?.abort()
  plateSearchController?.abort()
})
</script>

<template>
  <main class="grid min-h-screen w-full content-start justify-items-center bg-[var(--color-bg)] p-[clamp(12px,3vw,36px)]">
    <StopArrivalBoard
      :transport-types="transportTypes"
      :selected-transport-type-id="selectedTransportTypeId"
      :routes="routes"
      :selected-route-id="selectedRouteId"
      :directions="directions"
      :selected-stop-id="selectedStopId"
      :text-scale="textScale"
      :arrivals="displayedArrivals"
      :routes-loading="routesLoading"
      :stops-loading="stopsLoading"
      :arrivals-loading="arrivalsLoading"
      :error="boardError"
      :selection-mode="selectionMode"
      :search-method="searchMethod"
      :search-date="searchDate"
      :selected-search-direction-id="selectedSearchDirectionId"
      :can-search-plate="searchDate === todayPermDate"
      :plate-search-loading="plateSearchLoading"
      :plate-search-error="plateSearchError"
      @select-transport-type="selectTransportType"
      @select-route="selectRoute"
      @select-stop="selectStop"
      @reset-selection="resetSelection"
      @change-text-scale="changeTextScale"
      @change-selection-mode="changeSelectionMode"
      @change-search-method="changeSearchMethod"
      @change-search-date="changeSearchDate"
      @select-search-route="selectSearchRoute"
      @select-search-direction="selectSearchDirection"
      @search-vehicle="searchVehicleByPlate"
    />
  </main>
</template>

