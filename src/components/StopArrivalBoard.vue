<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type {
  BoardArrivalsResponse,
  BoardRoute,
  BoardStop,
  BoardStopDirection,
  BoardStopDirectionId,
  BoardTransportType,
} from '@transport-board/shared'
import { isUrgentArrival } from '@transport-board/shared'
import { Bus, CalendarDays, Expand, MapPin, RotateCcw, Route, Search, Shrink } from '@lucide/vue'
import PermClock from './PermClock.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SearchableSelect from '@/components/ui/searchable-select/SearchableSelect.vue'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const props = defineProps<{
  transportTypes: BoardTransportType[]
  selectedTransportTypeId: number | null
  routes: BoardRoute[]
  selectedRouteId: string | null
  directions: BoardStopDirection[]
  selectedStopId: number | null
  textScale: number
  arrivals: BoardArrivalsResponse | null
  routesLoading: boolean
  stopsLoading: boolean
  arrivalsLoading: boolean
  error: string
  selectionMode: 'manual' | 'search'
  searchMethod: 'route-stop' | 'plate'
  searchDate: string
  selectedSearchDirectionId: BoardStopDirectionId | null
  canSearchPlate: boolean
  plateSearchLoading: boolean
  plateSearchError: string
}>()

const emit = defineEmits<{
  selectTransportType: [transportTypeId: number]
  selectRoute: [routeId: string]
  selectStop: [stopId: number]
  resetSelection: []
  changeTextScale: [textScale: number]
  changeSelectionMode: [mode: 'manual' | 'search']
  changeSearchMethod: [method: 'route-stop' | 'plate']
  changeSearchDate: [date: string]
  selectSearchRoute: [routeId: string, transportTypeId: number]
  selectSearchDirection: [directionId: BoardStopDirectionId]
  searchVehicle: [plate: string]
}>()
const plateSearchQuery = ref('')

function stopLabel(stop: BoardStop): string {
  return stop.note ? `${stop.stoppointName} — ${stop.note}` : stop.stoppointName
}

const selectedStop = computed(() =>
  props.directions.flatMap((direction) => direction.stops)
    .find((stop) => stop.stoppointId === props.selectedStopId) ?? null,
)
const footerStopName = computed(() => selectedStop.value?.stoppointName ?? 'Остановка не выбрана')
const footerDirection = computed(() => selectedStop.value?.note ?? '')
const visibleRoutes = computed(() =>
  props.selectedTransportTypeId === null
    ? []
    : props.routes.filter((route) => route.transportTypeId === props.selectedTransportTypeId),
)
const manualRouteOptions = computed(() => visibleRoutes.value.map((route) => ({
  value: route.routeId,
  label: `${route.routeNumber} — ${route.routeName}`,
})))
const manualStopOptions = computed(() => props.directions.flatMap((direction) =>
  direction.stops.map((stop) => ({
    value: String(stop.stoppointId),
    label: stopLabel(stop),
    group: direction.label,
  })),
))
const routeCountsByTransportType = computed(() => {
  const counts = new Map<number, number>()
  for (const route of props.routes) {
    counts.set(route.transportTypeId, (counts.get(route.transportTypeId) ?? 0) + 1)
  }
  return counts
})
const selectedSearchRoute = computed(() =>
  props.routes.find((route) =>
    route.routeId === props.selectedRouteId
    && route.transportTypeId === props.selectedTransportTypeId,
  ) ?? null,
)
const selectedSearchRouteValue = computed(() => {
  const route = selectedSearchRoute.value
  return route ? `${route.transportTypeId}:${route.routeId}` : undefined
})
const searchRouteOptions = computed(() => props.routes.map((route) => ({
  value: `${route.transportTypeId}:${route.routeId}`,
  label: `${route.routeNumber} — ${route.routeName}`,
  description: props.transportTypes.find((type) =>
    type.transportTypeId === route.transportTypeId,
  )?.name,
})))
const availableSearchDirections = computed(() =>
  props.directions.filter((direction) => direction.stops.length > 0),
)
const selectedSearchDirection = computed(() =>
  props.directions.find((direction) =>
    direction.direction === props.selectedSearchDirectionId,
  ) ?? null,
)
const searchStopOptions = computed(() => {
  const direction = selectedSearchDirection.value
  return direction
    ? direction.stops.map((stop) => ({
        value: String(stop.stoppointId),
        label: stopLabel(stop),
        group: direction.label,
      }))
    : []
})
watch(
  () => [
    props.selectionMode,
    props.searchMethod,
    props.searchDate,
    props.selectedTransportTypeId,
    props.selectedRouteId,
    props.selectedSearchDirectionId,
    props.selectedStopId,
  ],
  () => {
    plateSearchQuery.value = ''
  },
)
const hasSelection = computed(() =>
  props.selectedTransportTypeId !== null
  || props.selectedRouteId !== null
  || props.selectedStopId !== null,
)
const hasStops = computed(() =>
  props.directions.some((direction) => direction.stops.length > 0),
)
const isLoading = computed(() =>
  props.routesLoading
  || props.stopsLoading
  || (props.arrivalsLoading && !props.arrivals),
)
const isBusy = computed(() => isLoading.value || props.arrivalsLoading)
const screenElement = ref<HTMLElement | null>(null)
const isFullscreen = ref(false)
const fullscreenSupported = ref(false)
const fullscreenError = ref('')
const footerStopViewport = ref<HTMLElement | null>(null)
const footerStopText = ref<HTMLElement | null>(null)
const footerDirectionViewport = ref<HTMLElement | null>(null)
const footerDirectionText = ref<HTMLElement | null>(null)
const stopFooterOverflows = ref(false)
const directionFooterOverflows = ref(false)
let footerResizeObserver: ResizeObserver | undefined

function updateFooterOverflow() {
  const stopViewport = footerStopViewport.value
  const stopText = footerStopText.value
  stopFooterOverflows.value = Boolean(
    stopViewport && stopText && stopText.scrollWidth > stopViewport.clientWidth,
  )

  const directionViewport = footerDirectionViewport.value
  const directionText = footerDirectionText.value
  directionFooterOverflows.value = Boolean(
    footerDirection.value
      && directionViewport
      && directionText
      && directionText.scrollWidth > directionViewport.clientWidth,
  )
}

function updateFullscreenState() {
  isFullscreen.value = document.fullscreenElement === screenElement.value
}

async function toggleFullscreen() {
  const screen = screenElement.value
  if (!screen || !fullscreenSupported.value) return

  fullscreenError.value = ''
  try {
    if (document.fullscreenElement === screen) {
      await document.exitFullscreen()
    } else {
      await screen.requestFullscreen()
    }
  } catch {
    fullscreenError.value = 'Не удалось переключить полноэкранный режим.'
  }
}

function handleTransportTypeChange(value: unknown) {
  const transportTypeId = Number(value)
  if (Number.isInteger(transportTypeId) && transportTypeId >= 0) {
    emit('selectTransportType', transportTypeId)
  }
}

function handleRouteChange(value: unknown) {
  if (typeof value === 'string' && value.length > 0) emit('selectRoute', value)
}

function handleStopChange(value: unknown) {
  const stopId = Number(value)
  if (Number.isInteger(stopId) && stopId > 0) emit('selectStop', stopId)
}

function updatePlateSearchQuery(event: Event) {
  plateSearchQuery.value = (event.currentTarget as HTMLInputElement).value
}

function handleSelectionModeChange(mode: 'manual' | 'search') {
  emit('changeSelectionMode', mode)
}

function handleSearchMethodChange(method: 'route-stop' | 'plate') {
  emit('changeSearchMethod', method)
}

function handleSearchDateChange(event: Event) {
  const value = (event.currentTarget as HTMLInputElement).value
  if (value) emit('changeSearchDate', value)
}

function handleSearchRouteSelect(route: BoardRoute) {
  plateSearchQuery.value = ''
  emit('selectSearchRoute', route.routeId, route.transportTypeId)
}
function handleSearchRouteChange(value: unknown) {
  if (typeof value !== 'string') return
  const route = props.routes.find((item) =>
    `${item.transportTypeId}:${item.routeId}` === value,
  )
  if (route) handleSearchRouteSelect(route)
}

function handleSearchStopSelect(stopId: number) {
  const stop = selectedSearchDirection.value?.stops.find((item) => item.stoppointId === stopId)
  if (stop) emit('selectStop', stopId)
}
function handleSearchStopChange(value: unknown) {
  const stopId = Number(value)
  if (Number.isInteger(stopId) && stopId > 0) handleSearchStopSelect(stopId)
}

function handleSearchDirectionChange(value: unknown) {
  if (value === 'forward' || value === 'backward') {
    emit('selectSearchDirection', value)
  }
}

function handlePlateSearch() {
  emit('searchVehicle', plateSearchQuery.value.trim())
}
function handleTextScaleChange(values: number[] | undefined) {
  const value = values?.[0]
  if (value !== undefined && Number.isInteger(value)) emit('changeTextScale', value)
}

function formatMinutes(value: number): string {
  return `${Math.max(0, Math.ceil(value))} мин`
}

function formatArrivalTime(value: string): string {
  return /^\d{1,2}:\d{2}/.exec(value)?.[0] ?? value
}

onMounted(() => {
  fullscreenSupported.value = document.fullscreenEnabled
    && typeof screenElement.value?.requestFullscreen === 'function'
  if (typeof ResizeObserver !== 'undefined') {
    footerResizeObserver = new ResizeObserver(updateFooterOverflow)
    for (const element of [
      footerStopViewport.value,
      footerStopText.value,
      footerDirectionViewport.value,
      footerDirectionText.value,
    ]) {
      if (element) footerResizeObserver.observe(element)
    }
  }
  updateFooterOverflow()
  updateFullscreenState()
  document.addEventListener('fullscreenchange', updateFullscreenState)
})
onUnmounted(() => {
  document.removeEventListener('fullscreenchange', updateFullscreenState)
  footerResizeObserver?.disconnect()
})
</script>

<template>
  <section
    class="w-full max-w-[1440px] rounded-[22px] border border-border bg-[var(--color-surface)] p-[clamp(16px,3vw,26px)] shadow-[var(--shadow-card)]"
    aria-labelledby="arrival-board-heading"
  >
    <header class="mb-[18px] flex items-center justify-between gap-5 max-[700px]:flex-wrap max-[700px]:gap-[13px]">
      <h1
        id="arrival-board-heading"
        class="m-0 flex min-w-0 flex-1 items-center gap-3 text-[clamp(18px,2.4vw,30px)] font-[750] tracking-[-0.045em]"
      >
        <img
          src="/favicon.svg"
          alt=""
          width="48"
          height="48"
          class="h-12 w-12 shrink-0 rounded-xl max-[700px]:h-10 max-[700px]:w-10"
        >
        <span class="min-w-0">Электронное табло для Пермского транспорта</span>
      </h1>
      <Button
        v-if="!isFullscreen"
        type="button"
        variant="outline"
        size="lg"
        class="min-h-11 gap-2 rounded-[11px] border-border bg-[var(--color-surface)] px-[14px] text-[13px] font-[650] text-[var(--color-text)] whitespace-nowrap hover:border-[var(--color-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-text)] focus-visible:outline-offset-2 max-[700px]:self-start"
        aria-label="Открыть табло на весь экран"
        :aria-pressed="isFullscreen"
        :disabled="!fullscreenSupported"
        :title="fullscreenSupported ? undefined : 'Полноэкранный режим недоступен в браузере'"
        @click="toggleFullscreen"
      >
        <Expand :size="16" aria-hidden="true" />
        <span>На весь экран</span>
      </Button>
    </header>
    <p
      v-if="fullscreenError"
      class="mb-[18px] mt-[-8px] text-[13px] text-[#ff9d91]"
      role="alert"
    >
      {{ fullscreenError }}
    </p>
    <div class="arrival-board__layout grid grid-cols-[minmax(0,1fr)_minmax(270px,330px)] items-start gap-[clamp(18px,3vw,32px)] max-[900px]:grid-cols-[minmax(0,1fr)]">
      <div
        ref="screenElement"
        class="arrival-board__screen relative isolate overflow-hidden rounded-[calc(15px*var(--board-spacing-scale))] border border-[#292923] bg-[#070807] px-[calc(20px*var(--board-spacing-scale))] pb-[calc(10px*var(--board-spacing-scale))] pt-[calc(14px*var(--board-spacing-scale))] font-matrix text-[#e2e1da] shadow-[inset_0_0_28px_rgb(0_0_0_/_75%),0_9px_20px_rgb(15_16_13_/_16%)] before:pointer-events-none before:absolute before:inset-0 before:z-0 before:bg-[radial-gradient(circle,rgba(238,236,222,0.24)_0.7px,transparent_0.9px)] before:opacity-[0.38] before:content-[''] before:[background-size:4px_4px] after:pointer-events-none after:absolute after:inset-0 after:z-0 after:bg-[linear-gradient(0deg,transparent_50%,rgba(0,0,0,0.22)_50%)] after:opacity-50 after:content-[''] after:[background-size:100%_4px] max-[700px]:px-[calc(12px*var(--board-spacing-scale))] max-[700px]:pb-[calc(9px*var(--board-spacing-scale))] max-[700px]:pt-[calc(12px*var(--board-spacing-scale))] screen-fullscreen:flex screen-fullscreen:h-full screen-fullscreen:min-h-0 screen-fullscreen:w-full screen-fullscreen:max-w-none screen-fullscreen:flex-col screen-fullscreen:overflow-hidden screen-fullscreen:rounded-none screen-fullscreen:border-0 screen-fullscreen:p-[calc(clamp(16px,3vw,36px)*var(--board-spacing-scale))] screen-fullscreen:shadow-none"
:aria-busy="isBusy"
        :style="{ '--board-text-scale': textScale / 100, '--board-spacing-scale': textScale / 100 }"
      >
        <Button
          v-if="isFullscreen"
          type="button"
          variant="ghost"
          class="absolute right-[calc(clamp(8px,1vw,16px)*var(--board-spacing-scale))] top-[calc(clamp(8px,1vw,16px)*var(--board-spacing-scale))] z-10 grid h-[calc(44px*var(--board-spacing-scale))] w-[calc(44px*var(--board-spacing-scale))] place-items-center rounded-[calc(11px*var(--board-spacing-scale))] border border-white/20 bg-[rgb(7_8_7_/_90%)] p-0 text-[#e2e1da] hover:bg-[#20221e]"
          aria-label="Выйти из полноэкранного режима"
          title="Выйти из полноэкранного режима"
          @click="toggleFullscreen"
        >
          <Shrink :size="20 * textScale / 100" aria-hidden="true" />
        </Button>
        <div
          class="relative z-[1] grid grid-cols-[minmax(0,1fr)_calc(140px*var(--board-spacing-scale))] gap-[calc(16px*var(--board-spacing-scale))] border-b border-white/[0.12] pb-[calc(8px*var(--board-spacing-scale))] text-[calc(11px*var(--board-text-scale))] uppercase tracking-[0.08em] text-[#888a81] max-[700px]:grid-cols-[calc(40px*var(--board-spacing-scale))_minmax(0,1fr)_calc(108px*var(--board-spacing-scale))] max-[700px]:gap-[calc(8px*var(--board-spacing-scale))] max-[700px]:text-[calc(10px*var(--board-text-scale))] screen-fullscreen:pr-[calc(56px*var(--board-spacing-scale))] screen-fullscreen:pb-[calc(12px*var(--board-spacing-scale))] screen-fullscreen:text-[calc(14px*var(--board-text-scale))]"
          aria-hidden="true"
        >
          <span class="max-[700px]:hidden">Маршрут и направление</span>
          <span class="hidden max-[700px]:inline">Маршрут</span>
          <span class="text-right">Прибытие</span>
        </div>

        <p
          v-if="isLoading"
          class="relative z-[1] m-0 px-[calc(8px*var(--board-spacing-scale))] py-[calc(28px*var(--board-spacing-scale))] text-center text-[calc(18px*var(--board-text-scale))] text-[#c6c4bb]"
          role="status"
          aria-live="polite"
        >
          Загружаем табло…
        </p>
        <p
          v-else-if="error"
          class="relative z-[1] m-0 px-[calc(8px*var(--board-spacing-scale))] py-[calc(28px*var(--board-spacing-scale))] text-center text-[calc(18px*var(--board-text-scale))] text-[#ff9d91]"
          role="alert"
        >
          {{ error }}
        </p>
        <p
          v-else-if="arrivals && arrivals.arrivals.length === 0"
          class="relative z-[1] m-0 px-[calc(8px*var(--board-spacing-scale))] py-[calc(28px*var(--board-spacing-scale))] text-center text-[calc(18px*var(--board-text-scale))] text-[#c6c4bb]"
          role="status"
        >
          Сейчас нет данных о ближайшем транспорте на этой остановке.
        </p>
        <p
          v-else-if="!arrivals"
          class="relative z-[1] m-0 px-[calc(8px*var(--board-spacing-scale))] py-[calc(28px*var(--board-spacing-scale))] text-center text-[calc(18px*var(--board-text-scale))] text-[#c6c4bb]"
        >
          Выберите маршрут и остановку.
        </p>
        <ol
          v-else
          class="relative z-[1] m-0 max-h-[min(62vh,520px)] list-none overflow-y-auto p-0 [scrollbar-color:#55564d_#11120f] [scrollbar-width:thin] screen-fullscreen:flex-1 screen-fullscreen:min-h-0 screen-fullscreen:max-h-none"
          aria-label="Ближайший транспорт на остановке"
        >
          <li
            v-for="(arrival, index) in arrivals.arrivals"
            :key="`${arrival.routeId}-${arrival.arrivalTime}-${index}`"
            class="relative z-[1] grid min-h-[calc(54px*var(--board-spacing-scale))] grid-cols-[calc(48px*var(--board-spacing-scale))_minmax(0,1fr)_calc(140px*var(--board-spacing-scale))] items-center gap-[calc(16px*var(--board-spacing-scale))] border-b border-white/[0.08] max-[700px]:grid-cols-[calc(40px*var(--board-spacing-scale))_minmax(0,1fr)_calc(108px*var(--board-spacing-scale))] max-[700px]:gap-[calc(8px*var(--board-spacing-scale))] screen-fullscreen:min-h-[clamp(calc(60px*var(--board-spacing-scale)),7.5vh,calc(84px*var(--board-spacing-scale)))]"
          >
            <span
              class="text-[calc(30px*var(--board-text-scale))] font-bold leading-none text-[#f69d2c] [text-shadow:0_0_8px_rgba(246,157,44,0.24)] max-[700px]:text-[calc(22px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(28px*var(--board-text-scale)),calc(2.6vw*var(--board-text-scale)),calc(38px*var(--board-text-scale)))]"
            >{{ arrival.routeNumber }}</span>
            <div class="grid min-w-0 gap-[calc(2px*var(--board-spacing-scale))]">
              <span
                class="overflow-hidden text-ellipsis whitespace-nowrap text-[calc(24px*var(--board-text-scale))] font-medium leading-[1.3] text-[#c8c8c0] max-[700px]:text-[calc(15px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(20px*var(--board-text-scale)),calc(1.8vw*var(--board-text-scale)),calc(28px*var(--board-text-scale)))]"
              >{{ arrival.routeName }}</span>
              <span
                v-if="arrival.vehiclePlate"
                class="truncate text-[calc(14px*var(--board-text-scale))] text-[#9b9d94] max-[700px]:text-[calc(11px*var(--board-text-scale))]"
              >Госномер: {{ arrival.vehiclePlate }}</span>
            </div>
            <span class="grid justify-items-end gap-0 text-right">
              <strong
                class="whitespace-nowrap text-[calc(24px*var(--board-text-scale))] font-[650] text-[#f0eee6] motion-reduce:animate-none max-[700px]:text-[calc(20px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(24px*var(--board-text-scale)),calc(2.2vw*var(--board-text-scale)),calc(32px*var(--board-text-scale)))]"
                :class="{ 'animate-arrival-blink': isUrgentArrival(arrival.arrivalMinutes) }"
              >
                {{ formatMinutes(arrival.arrivalMinutes) }}
              </strong>
              <time
                class="text-[calc(18px*var(--board-text-scale))] text-[#8f9088] max-[700px]:text-[calc(12px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(13px*var(--board-text-scale)),calc(1vw*var(--board-text-scale)),calc(16px*var(--board-text-scale)))]"
                :datetime="arrival.arrivalTime"
              >{{ formatArrivalTime(arrival.arrivalTime) }}</time>
            </span>
          </li>
        </ol>

        <footer class="relative z-[1] flex items-center justify-start gap-[calc(clamp(8px,1.2vw,16px)*var(--board-spacing-scale))] pt-[calc(16px*var(--board-spacing-scale))] text-[#e2e1da]">
          <div class="flex min-w-0 flex-1 items-center gap-[calc(12px*var(--board-spacing-scale))]">
            <span
              ref="footerStopViewport"
              :class="footerDirection ? '' : 'flex-1'"
              :title="footerStopName"
              class="min-w-0 overflow-hidden whitespace-nowrap text-[calc(26px*var(--board-text-scale))] font-extrabold max-[700px]:text-[calc(20px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(22px*var(--board-text-scale)),calc(2vw*var(--board-text-scale)),calc(30px*var(--board-text-scale)))]"
            >
              <span
                class="inline-flex w-max whitespace-nowrap"
                :class="{ 'animate-footer-marquee motion-reduce:animate-none': stopFooterOverflows }"
              >
                <span class="inline-flex shrink-0">
                  <span ref="footerStopText" class="inline-block whitespace-nowrap">{{ footerStopName }}</span>
                </span>
                <span
                  v-if="stopFooterOverflows"
                  class="inline-flex shrink-0"
                  aria-hidden="true"
                >
                  <span class="inline-block whitespace-nowrap">{{ footerStopName }}</span>
                </span>
              </span>
            </span>
            <span
              ref="footerDirectionViewport"
              v-show="footerDirection"
              :title="footerDirection"
              class="min-w-0 flex-1 overflow-hidden text-[calc(21px*var(--board-text-scale))] text-[#b1b1b1] max-[700px]:text-[calc(16px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(22px*var(--board-text-scale)),calc(2vw*var(--board-text-scale)),calc(30px*var(--board-text-scale)))]"
            >
              <span
                class="inline-flex w-max whitespace-nowrap"
                :class="{ 'animate-footer-marquee motion-reduce:animate-none': directionFooterOverflows }"
              >
                <span class="inline-flex shrink-0 pr-[calc(48px*var(--board-spacing-scale))]">
                  <span
                    ref="footerDirectionText"
                    class="inline-block whitespace-nowrap before:content-['·_']"
                  >{{ footerDirection }}</span>
                </span>
                <span
                  v-if="directionFooterOverflows"
                  class="inline-flex shrink-0 pr-[calc(48px*var(--board-spacing-scale))]"
                  aria-hidden="true"
                >
                  <span class="inline-block whitespace-nowrap before:content-['·_']">{{ footerDirection }}</span>
                </span>
              </span>
            </span>
          </div>
          <PermClock
            class="ml-auto shrink-0 text-[calc(24px*var(--board-text-scale))] font-bold tracking-[0.03em] text-[#f0eee6] max-[700px]:text-[calc(20px*var(--board-text-scale))] screen-fullscreen:text-[clamp(calc(22px*var(--board-text-scale)),calc(2vw*var(--board-text-scale)),calc(30px*var(--board-text-scale)))]"
          />
        </footer>
      </div>
      <aside class="rounded-2xl border border-border bg-[var(--color-bg)] p-[18px]" aria-labelledby="arrival-board-settings-heading">
        <h2 id="arrival-board-settings-heading" class="mb-4 mt-0 text-base font-bold">
          Настройки
        </h2>
        <div class="grid grid-cols-1 gap-[14px] max-[700px]:gap-2.5">
          <div class="grid gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
            <span>Способ выбора транспорта</span>
            <div class="grid grid-cols-2 gap-2">
              <Button
                type="button"
                :variant="selectionMode === 'manual' ? 'default' : 'outline'"
                size="sm"
                class="min-h-11 h-auto w-full whitespace-normal rounded-[11px] px-2 text-center text-[12px] font-semibold"
                :aria-pressed="selectionMode === 'manual'"
                @click="handleSelectionModeChange('manual')"
              >
                Вручную
              </Button>
              <Button
                type="button"
                :variant="selectionMode === 'search' ? 'default' : 'outline'"
                size="sm"
                class="min-h-11 h-auto w-full whitespace-normal rounded-[11px] px-2 text-center text-[12px] font-semibold"
                :aria-pressed="selectionMode === 'search'"
                @click="handleSelectionModeChange('search')"
              >
                Через поиск
              </Button>
            </div>
          </div>

          <template v-if="selectionMode === 'manual'">
            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="transport-type-select" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <Bus :size="14" aria-hidden="true" />
                <span>Вид транспорта</span>
              </Label>
              <Select
                :model-value="selectedTransportTypeId === null ? undefined : String(selectedTransportTypeId)"
                :disabled="routesLoading || transportTypes.length === 0"
                @update:model-value="handleTransportTypeChange"
              >
                <SelectTrigger
                  id="transport-type-select"
                  class="min-h-11 min-w-0 max-w-full rounded-[11px] bg-[var(--color-surface)] px-3 py-0 text-[13px] text-[var(--color-text)] max-[700px]:px-[9px] max-[700px]:pr-7 max-[700px]:text-[12px]"
                  aria-label="Выберите вид транспорта"
                >
                  <SelectValue placeholder="Выберите транспорт" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="transportType in transportTypes"
                    :key="transportType.transportTypeId"
                    :value="String(transportType.transportTypeId)"
                  >
                    {{ transportType.name }} — {{ routeCountsByTransportType.get(transportType.transportTypeId) ?? 0 }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="route-select" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <Route :size="14" aria-hidden="true" />
                <span>Маршрут</span>
                <span class="ml-auto text-[11px] font-normal text-[var(--color-muted)]">{{ visibleRoutes.length }}</span>
              </Label>
              <SearchableSelect
                id="route-select"
                :model-value="selectedRouteId ?? undefined"
                :options="manualRouteOptions"
                :disabled="routesLoading || visibleRoutes.length === 0"
                placeholder="Выберите маршрут"
                search-placeholder="Номер или название маршрута"
                ariaLabel="Выберите маршрут"
                no-results-text="Маршрут не найден."
                empty-text="Нет доступных маршрутов."
                @update:model-value="handleRouteChange"
              />
            </div>
            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="stop-select" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <MapPin :size="14" aria-hidden="true" />
                <span>Остановка</span>
              </Label>
              <SearchableSelect
                id="stop-select"
                :model-value="selectedStopId === null ? undefined : String(selectedStopId)"
                :options="manualStopOptions"
                :disabled="routesLoading || stopsLoading || !hasStops"
                placeholder="Выберите остановку"
                search-placeholder="Название остановки"
                ariaLabel="Выберите остановку"
                no-results-text="Остановка не найдена."
                empty-text="Нет доступных остановок."
                @update:model-value="handleStopChange"
              />
            </div>
          </template>

          <template v-else>
            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="search-service-date" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <CalendarDays :size="14" aria-hidden="true" />
                <span>Дата маршрута</span>
              </Label>
              <Input
                id="search-service-date"
                type="date"
                :value="searchDate"
                class="min-h-11 rounded-[11px] bg-[var(--color-surface)] text-[13px] text-[var(--color-text)]"
                @change="handleSearchDateChange"
              />
              <p class="m-0 text-[11px] font-normal leading-relaxed text-[var(--color-muted)]">
                Дата задаёт список маршрутов и остановок. Прибытия показываются по текущему прогнозу.
              </p>
            </div>

            <div class="grid gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <span>Поиск транспорта</span>
              <div class="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  :variant="searchMethod === 'route-stop' ? 'default' : 'outline'"
                  size="sm"
                  class="min-h-11 h-auto w-full whitespace-normal rounded-[11px] px-2 text-center text-[12px] font-semibold"
                  :aria-pressed="searchMethod === 'route-stop'"
                  @click="handleSearchMethodChange('route-stop')"
                >
                  Маршрут и остановка
                </Button>
                <Button
                  type="button"
                  :variant="searchMethod === 'plate' ? 'default' : 'outline'"
                  size="sm"
                  class="min-h-11 h-auto w-full whitespace-normal rounded-[11px] px-2 text-center text-[12px] font-semibold"
                  :aria-pressed="searchMethod === 'plate'"
                  @click="handleSearchMethodChange('plate')"
                >
                  По госномеру
                </Button>
              </div>
            </div>

            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="search-route" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <Route :size="14" aria-hidden="true" />
                <span>Выбор маршрута</span>
              </Label>
              <SearchableSelect
                id="search-route"
                :model-value="selectedSearchRouteValue"
                :options="searchRouteOptions"
                :disabled="routesLoading || routes.length === 0"
                placeholder="Выберите маршрут"
                search-placeholder="Номер или название маршрута"
                ariaLabel="Выбор маршрута"
                no-results-text="На эту дату маршруты не найдены."
                empty-text="Нет маршрутов на выбранную дату."
                @update:model-value="handleSearchRouteChange"
              />
              <p
                v-if="routesLoading"
                class="m-0 text-[11px] font-normal text-[var(--color-muted)]"
                role="status"
              >
                Загружаем маршруты на выбранную дату…
              </p>
            </div>

            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="search-direction" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <span>Выбор направления</span>
              </Label>
              <Select
                :model-value="selectedSearchDirectionId ?? undefined"
                :disabled="stopsLoading || availableSearchDirections.length === 0"
                @update:model-value="handleSearchDirectionChange"
              >
                <SelectTrigger
                  id="search-direction"
                  class="min-h-11 min-w-0 max-w-full rounded-[11px] bg-[var(--color-surface)] px-3 py-0 text-[13px] text-[var(--color-text)] max-[700px]:px-[9px] max-[700px]:pr-7 max-[700px]:text-[12px]"
                  aria-label="Выберите направление"
                >
                  <SelectValue placeholder="Сначала выберите маршрут" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="direction in availableSearchDirections"
                    :key="direction.direction"
                    :value="direction.direction"
                  >
                    {{ direction.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
              <Label for="search-stop" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <MapPin :size="14" aria-hidden="true" />
                <span>Выбор остановки</span>
              </Label>
              <SearchableSelect
                id="search-stop"
                :model-value="selectedStopId === null ? undefined : String(selectedStopId)"
                :options="searchStopOptions"
                :disabled="stopsLoading || selectedSearchDirectionId === null"
                placeholder="Выберите остановку"
                search-placeholder="Название остановки"
                ariaLabel="Выбор остановки"
                no-results-text="Остановки не найдены."
                empty-text="В этом направлении нет остановок."
                @update:model-value="handleSearchStopChange"
              />
              <p
                v-if="selectedSearchDirectionId === null"
                class="m-0 text-[11px] font-normal text-[var(--color-muted)]"
              >
                Сначала выберите направление.
              </p>
            </div>

            <div
              v-if="searchMethod === 'plate' && selectedStopId !== null"
              class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]"
            >
              <Label for="vehicle-plate-search" class="flex items-center gap-1.5 text-[12px] font-[650]">
                <Search :size="14" aria-hidden="true" />
                <span>Поиск по госномеру</span>
              </Label>
              <Input
                id="vehicle-plate-search"
                type="search"
                :value="plateSearchQuery"
                placeholder="Например, Р749УС159"
                autocomplete="off"
                autocapitalize="characters"
                class="min-h-11 rounded-[11px] bg-[var(--color-surface)] text-[13px] uppercase text-[var(--color-text)] placeholder:normal-case placeholder:text-[var(--color-muted)]"
                aria-label="Государственный номер транспортного средства"
                @input="updatePlateSearchQuery"
                @keydown.enter.prevent="handlePlateSearch"
              />
              <p
                v-if="!canSearchPlate"
                class="m-0 text-[11px] font-normal text-[var(--color-muted)]"
              >
                Поиск по госномеру доступен только для текущей даты: API показывает движущийся транспорт.
              </p>
              <Button
                type="button"
                variant="outline"
                class="min-h-11 w-full justify-center gap-2 rounded-[11px] border-border text-[13px] text-[var(--color-text)]"
                :disabled="!canSearchPlate || plateSearchLoading || plateSearchQuery.trim().length < 4"
                @click="handlePlateSearch"
              >
                <Search :size="16" aria-hidden="true" />
                <span>{{ plateSearchLoading ? 'Ищем транспорт…' : 'Найти транспорт' }}</span>
              </Button>
              <p v-if="plateSearchError" class="m-0 text-[12px] font-normal text-[#b9382a]" role="alert">
                {{ plateSearchError }}
              </p>
            </div>
          </template>

          <div class="grid min-w-0 gap-1.5 text-[12px] font-[650] text-[var(--color-muted)]">
            <Label id="board-text-scale-label" class="flex items-center gap-1.5 text-[12px] font-[650]">
              Масштаб текста и отступов
            </Label>
            <div class="flex items-center gap-3">
              <Slider
                id="board-text-scale"
                :model-value="[textScale]"
                :min="100"
                :max="140"
                :step="10"
                thumb-aria-labelledby="board-text-scale-label"
                class="min-w-0 flex-1 py-2"
                @update:model-value="handleTextScaleChange"
              />
              <output class="min-w-10 text-right text-sm text-[var(--color-text)]" aria-live="polite">
                {{ textScale }}%
              </output>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            class="min-h-11 w-full justify-center gap-2 rounded-[11px] border-border text-[13px] text-[var(--color-text)]"
            aria-label="Сбросить выбор транспорта, маршрута и остановки"
            :disabled="routesLoading || !hasSelection"
            @click="emit('resetSelection')"
          >
            <RotateCcw :size="16" aria-hidden="true" />
            <span>Сбросить выбор</span>
          </Button>
        </div>
      </aside>
    </div>
  </section>
</template>
