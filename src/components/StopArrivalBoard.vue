<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import type {
  BoardArrivalsResponse,
  BoardRoute,
  BoardStop,
  BoardStopDirection,
  BoardStopDirectionId,
  BoardTransportType,
} from '@transport-board/shared'
import { isUrgentArrival } from '@transport-board/shared'
import { Expand, Shrink, SlidersHorizontal, Star, X, RotateCcw, ChevronDown, Settings2, Monitor, Moon, Sun, Check } from '@lucide/vue'
import { useWorkspace, stopKey, type StopChoice } from '../stores/workspace'
import { BOARD_TEXT_SCALES, useBoardSettingsStore } from '../stores/boardSettings'
import ValueStepper from './ui/ValueStepper.vue'
import RouteName from './RouteName.vue'
import { matchArrivals, type ArrivalRow } from '../composables/arrivalIdentity'
import { rowsThatFit, useArrivalPages } from '../composables/useArrivalPages'
import PermClock from './PermClock.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SearchableSelect from '@/components/ui/searchable-select/SearchableSelect.vue'
import { Label } from '@/components/ui/label'

const props = defineProps<{
  updatedAt: Date | null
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
  choose: [choice: StopChoice]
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
const settings = useBoardSettingsStore()
const workspace = useWorkspace()
const themes = {
  system: { name: 'Как в системе', icon: Monitor, next: 'light' },
  light: { name: 'Светлая', icon: Sun, next: 'dark' },
  dark: { name: 'Тёмная', icon: Moon, next: 'system' },
} as const
const theme = computed(() => themes[workspace.theme])
const themeLabel = computed(() => `Тема «${theme.value.name}». Переключить на «${themes[theme.value.next].name}»`)


watchEffect(() => {
  document.documentElement.style.colorScheme = workspace.theme === 'system' ? 'light dark' : workspace.theme
  const color = getComputedStyle(document.documentElement).backgroundColor
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
})

const current = computed<StopChoice | null>(() => {
  if (!selectedStop.value || !props.selectedRouteId || props.selectedTransportTypeId === null) return null
  const type = props.transportTypes.find(item => item.transportTypeId === props.selectedTransportTypeId)
  return {
    ...selectedStop.value,
    transportTypeId: props.selectedTransportTypeId,
    routeId: props.selectedRouteId,
    transportName: type?.name ?? '',
  }
})
const favorite = computed(() => {
  const stop = current.value
  return stop && workspace.favorites.some(item => stopKey(item) === stopKey(stop))
})
const updatedTime = computed(() => props.updatedAt?.toLocaleTimeString('ru-RU', {
  timeZone: 'Asia/Yekaterinburg', hour: '2-digit', minute: '2-digit', second: '2-digit',
}))
function routeKey(routeId: string) {
  return `${props.selectedTransportTypeId}:${routeId}`
}
const routeChoices = computed(() => {
  const choices = new Map<string, { number: string, name: string }>()
  for (const item of props.arrivals?.arrivals ?? []) {
    choices.set(routeKey(item.routeId), { number: item.routeNumber, name: item.routeName })
  }
  // Keep the saved label available even when a hidden route has no current arrivals.
  for (const [key, label] of Object.entries(settings.hiddenRoutes)) {
    if (choices.has(key)) continue
    const [number, ...name] = label.split(' · ')
    choices.set(key, { number: number ?? '', name: name.join(' · ') })
  }
  return [...choices].map(([key, route]) => ({
    key, ...route, enabled: !settings.hiddenRoutes[key],
  }))
})
const enabledCount = computed(() => routeChoices.value.filter(route => route.enabled).length)

let lastRowId = 0
const forecast = computed<ArrivalRow[]>((previous) =>
  matchArrivals(props.arrivals?.arrivals ?? [], previous ?? [], () => ++lastRowId),
)
function toggleSettings(event: MouseEvent) {
  const toggle = () => {
    settings.collapsed = !settings.collapsed
    return nextTick()
  }
  if (event.detail && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(toggle)
  } else {
    void toggle()
  }
}

function beforeLeave(element: Element) {
  if (!element.hasAttribute('data-row')) return
  const id = Number(element.getAttribute('data-row'))
  if (!forecast.value.some(item => item.rowId === id)) element.classList.add('departing')
}

const visibleArrivals = computed(() => forecast.value.filter(item =>
  item.vehiclePlate || !settings.hiddenRoutes[routeKey(item.routeId)],
))
const listSpace = ref<HTMLElement | null>(null)
const rowMeasure = ref<HTMLElement | null>(null)
const capacity = ref(1)
watch([listSpace, rowMeasure], ([space, measure], _, onCleanup) => {
  if (!space || !measure) return
  const resize = () => {
    capacity.value = rowsThatFit(space.getBoundingClientRect().height, measure.getBoundingClientRect().height)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(space)
  observer.observe(measure)
  onCleanup(() => observer.disconnect())
  resize()
}, { flush: 'post' })
const { rows, page, pageCount } = useArrivalPages(visibleArrivals, capacity, () => settings.pageSeconds)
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
const minuteForms = new Intl.PluralRules('ru')
function formatMinutes(value: number): string {
  const minutes = Math.max(0, Math.ceil(value))
  const form = minuteForms.select(minutes)
  return `${minutes} ${form === 'one' ? 'минута' : form === 'few' ? 'минуты' : 'минут'}`
}

function formatArrivalTime(value: string): string {
  return /^\d{1,2}:\d{2}/.exec(value)?.[0] ?? value
}

onMounted(() => {
  fullscreenSupported.value = document.fullscreenEnabled
    && typeof screenElement.value?.requestFullscreen === 'function'
  updateFullscreenState()
  document.addEventListener('fullscreenchange', updateFullscreenState)
})
onUnmounted(() => {
  document.removeEventListener('fullscreenchange', updateFullscreenState)
})
</script>

<template>
  <div class="tools">
    <Button
      class="theme-toggle"
      :aria-label="themeLabel"
      :title="themeLabel"
      @click="workspace.theme = theme.next"
    >
      <component :is="theme.icon" :key="workspace.theme" aria-hidden="true" />
    </Button>
    <Button
      class="settings-toggle"
      :aria-expanded="!settings.collapsed"
      aria-controls="settings"
      :aria-label="settings.collapsed ? 'Открыть настройки' : 'Свернуть настройки'"
      @click="toggleSettings"
    >
      <SlidersHorizontal aria-hidden="true" /><span>Настройки</span>
    </Button>
  </div>
  <div class="layout" :class="{ compact: settings.collapsed }">
    <section
      ref="screenElement"
      class="board"
      :aria-busy="isBusy"
      :style="{ '--scale': textScale / 100 }"
      aria-labelledby="stop-name"
    >
      <header>
        <div>
          <h2 :key="selectedStop?.stoppointId" id="stop-name">{{ selectedStop?.stoppointName ?? 'Ближайшие прибытия' }}</h2>
          <p v-if="selectedStop?.note">{{ selectedStop.note }}</p>
        </div>
        <PermClock />
        <div v-if="!isFullscreen && current" class="board-actions">
          <Button
            :aria-label="favorite ? 'Убрать из избранного' : 'Добавить в избранное'"
            :title="favorite ? 'Убрать из избранного' : 'Добавить в избранное'"
            @click="workspace.toggleFavorite(current)"
          ><Star :key="String(favorite)" :fill="favorite ? 'var(--amber)' : 'none'" /></Button>
        </div>
        <Button
          v-if="fullscreenSupported"
          class="fullscreen"
          :aria-label="isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'"
          :title="isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'"
          @click="toggleFullscreen"
        >
          <Shrink v-if="isFullscreen" aria-hidden="true" />
          <Expand v-else aria-hidden="true" />
        </Button>
      </header>
      <p v-if="fullscreenError" role="alert">{{ fullscreenError }}</p>
      <p v-if="isLoading" class="message" role="status">Загружаем табло…</p>
      <p v-else-if="error" class="message" role="alert">{{ error }}</p>
      <p v-else-if="!arrivals" class="message">Выберите маршрут и остановку</p>
      <template v-else>
        <div class="columns" aria-hidden="true">
          <span>Маршрут</span>
          <span>Прибытие</span>
        </div>
        <div ref="listSpace" class="arrival-space" :style="{ '--capacity': capacity }">
          <span ref="rowMeasure" aria-hidden="true" class="row-measure" />
          <TransitionGroup
            :key="page + '-' + capacity"
            tag="ol"
            name="trip"
            aria-label="Ближайший транспорт на остановке"
            @before-leave="beforeLeave"
          >
            <li
              v-for="arrival in rows"
              :key="arrival.rowId"
              :data-row="arrival.rowId"
            >
              <span class="number">{{ arrival.routeNumber }}</span>
              <div>
                <RouteName :name="arrival.routeName" :page-seconds="pageCount > 1 ? settings.pageSeconds : undefined" />
                <small v-if="arrival.vehiclePlate">Госномер {{ arrival.vehiclePlate }}</small>
              </div>
              <div class="eta">
                <Transition name="minutes">
                  <strong
                    :key="formatMinutes(arrival.arrivalMinutes)"
                    :class="{ soon: isUrgentArrival(arrival.arrivalMinutes) }"
                  >
                    <span :class="{ blink: Math.ceil(arrival.arrivalMinutes) === 5 }">{{ formatMinutes(arrival.arrivalMinutes) }}</span>
                  </strong>
                </Transition>
                <time :datetime="arrival.arrivalTime">{{ formatArrivalTime(arrival.arrivalTime) }}</time>
              </div>
            </li>
            <li v-if="!visibleArrivals.length" key="empty" class="message" role="status">
              {{ arrivals.arrivals.length ? 'Все маршруты скрыты в настройках' : 'Нет данных о ближайших прибытиях' }}
            </li>
          </TransitionGroup>
        </div>
      </template>
      <p v-if="arrivals && updatedTime && !error && !isLoading" class="updated">
        <span v-if="pageCount > 1" class="page-count">
          Страница {{ page + 1 }} из {{ pageCount }}
          <span class="progress" aria-hidden="true">
            <span :key="[page, pageCount, capacity, settings.pageSeconds].join('-')" :style="{ animationDuration: settings.pageSeconds + 's' }" />
          </span>
        </span>
        <span><span class="updated-label">Обновлено </span><time aria-label="Последнее обновление" :datetime="updatedAt?.toISOString()">{{ updatedTime }}</time></span>
      </p>
    </section>
    <aside id="settings" v-show="!settings.collapsed" aria-labelledby="arrival-board-settings-heading">
      <div class="settings-heading">
        <h2 id="arrival-board-settings-heading">Выбор остановки</h2>
        <Settings2 aria-hidden="true" />
      </div>
      <div class="controls">
        <details v-if="workspace.favorites.length" class="favorites">
          <summary>
            <Star aria-hidden="true" />
            Избранное
            <span>{{ workspace.favorites.length }}</span>
            <ChevronDown aria-hidden="true" />
          </summary>
          <div
            v-for="item in workspace.favorites"
            :key="stopKey(item)"
            class="shortcut"
          >
            <button
              class="choose-favorite"
              :aria-current="current && stopKey(item) === stopKey(current) ? 'true' : undefined"
              :disabled="!routes.length || routesLoading"
              @click="emit('choose', item)"
            >
              <span>{{ item.stoppointName }} <Check v-if="current && stopKey(item) === stopKey(current)" aria-hidden="true" /></span>
              <small>{{ [item.transportName, item.note].filter(Boolean).join(' · ') }}</small>
            </button>
            <button
              class="remove-favorite"
              :aria-label="'Удалить из избранного ' + item.stoppointName"
              title="Удалить из избранного"
              @click="workspace.toggleFavorite(item)"
            ><X aria-hidden="true" /></button>
          </div>
        </details>
        <div>
          <div class="segments" role="group" aria-label="Способ выбора транспорта">
            <Button
              :aria-pressed="selectionMode === 'manual'"
              @click="handleSelectionModeChange('manual')"
            >
              Вручную
            </Button>
            <Button
              :aria-pressed="selectionMode === 'search'"
              @click="handleSelectionModeChange('search')"
            >
              Поиск
            </Button>
          </div>
        </div>

        <template v-if="selectionMode === 'manual'">
          <div>
            <Label for="transport-type-select">Вид транспорта</Label>
            <select
              id="transport-type-select"
              :value="transportTypes.length ? selectedTransportTypeId ?? '' : ''"
              :disabled="routesLoading || transportTypes.length === 0"
              @change="handleTransportTypeChange(($event.target as HTMLSelectElement).value)"
            >
              <option disabled value="">Выберите транспорт</option>
              <option
                v-for="transportType in transportTypes"
                :key="transportType.transportTypeId"
                :value="String(transportType.transportTypeId)"
              >
                {{ transportType.name }} — {{ routeCountsByTransportType.get(transportType.transportTypeId) ?? 0 }}
              </option>
            </select>
          </div>
          <div>
            <Label for="route-select">Маршрут</Label>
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
          <div>
            <Label for="stop-select">Остановка</Label>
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
          <div>
            <Label for="search-service-date">Дата</Label>
            <Input
              id="search-service-date"
              type="date"
              :value="searchDate"
              @change="handleSearchDateChange"
            />
            <p>
              Дата влияет на список маршрутов и остановок. Прогноз всегда на сегодня.
            </p>
          </div>

          <div>
            <div class="segments" role="group" aria-label="Поиск транспорта">
              <Button
                :aria-pressed="searchMethod === 'route-stop'"
                @click="handleSearchMethodChange('route-stop')"
              >
                По маршруту
              </Button>
              <Button
                :aria-pressed="searchMethod === 'plate'"
                @click="handleSearchMethodChange('plate')"
              >
                По госномеру
              </Button>
            </div>
          </div>

          <div>
            <Label for="search-route">Маршрут</Label>
            <SearchableSelect
              id="search-route"
              :model-value="selectedSearchRouteValue"
              :options="searchRouteOptions"
              :disabled="routesLoading || routes.length === 0"
              placeholder="Выберите маршрут"
              search-placeholder="Номер или название маршрута"
              ariaLabel="Маршрут"
              no-results-text="На эту дату маршруты не найдены."
              empty-text="Нет маршрутов на выбранную дату."
              @update:model-value="handleSearchRouteChange"
            />
            <p
              v-if="routesLoading"
              role="status"
            >
              Загружаем маршруты на выбранную дату…
            </p>
          </div>

          <div>
            <Label for="search-direction">Направление</Label>
            <select
              id="search-direction"
              :value="selectedSearchDirectionId ?? ''"
              :disabled="stopsLoading || availableSearchDirections.length === 0"
              @change="handleSearchDirectionChange(($event.target as HTMLSelectElement).value)"
            >
              <option disabled value="">Выберите направление</option>
              <option
                v-for="direction in availableSearchDirections"
                :key="direction.direction"
                :value="direction.direction"
              >
                {{ direction.label }}
              </option>
            </select>
          </div>

          <div>
            <Label for="search-stop">Остановка</Label>
            <SearchableSelect
              id="search-stop"
              :model-value="selectedStopId === null ? undefined : String(selectedStopId)"
              :options="searchStopOptions"
              :disabled="stopsLoading || selectedSearchDirectionId === null"
              placeholder="Выберите остановку"
              search-placeholder="Название остановки"
              ariaLabel="Остановка"
              no-results-text="Остановки не найдены."
              empty-text="В этом направлении нет остановок."
              @update:model-value="handleSearchStopChange"
            />
            <p
              v-if="selectedSearchDirectionId === null"
            >
              Сначала выберите направление.
            </p>
          </div>

          <div
            v-if="searchMethod === 'plate' && selectedStopId !== null"
          >
            <Label for="vehicle-plate-search">Поиск по госномеру</Label>
            <Input
              id="vehicle-plate-search"
              type="search"
              :value="plateSearchQuery"
              placeholder="Например, Р749УС159"
              autocomplete="off"
              autocapitalize="characters"
              aria-label="Государственный номер транспортного средства"
              @input="updatePlateSearchQuery"
              @keydown.enter.prevent="handlePlateSearch"
            />
            <p
              v-if="!canSearchPlate"
            >
              Поиск по госномеру доступен только для текущей даты: API показывает движущийся транспорт.
            </p>
            <Button
              class="find"
              :disabled="!canSearchPlate || plateSearchLoading || plateSearchQuery.trim().length < 4"
              @click="handlePlateSearch"
            >
              <span>{{ plateSearchLoading ? 'Ищем транспорт…' : 'Найти транспорт' }}</span>
            </Button>
            <p v-if="plateSearchError" role="alert">
              {{ plateSearchError }}
            </p>
          </div>
        </template>

        <details v-if="routeChoices.length" class="route-filter">
          <summary>
            Маршруты на табло
            <span>{{ enabledCount }} из {{ routeChoices.length }}</span>
            <ChevronDown aria-hidden="true" />
          </summary>
          <div class="route-options">
            <label v-for="route in routeChoices" :key="route.key">
              <span class="route-badge">{{ route.number }}</span>
              <span>{{ route.name }}</span>
              <input
                type="checkbox"
                role="switch"
                :checked="route.enabled"
                @change="settings.toggleRoute(route.key, route.number + ' · ' + route.name)"
              >
            </label>
          </div>
          <Button
            v-if="enabledCount < routeChoices.length"
            class="show-routes"
            @click="settings.hiddenRoutes = {}"
          >Показать все</Button>
        </details>
        <div class="display-options">
          <ValueStepper
            id="page-seconds"
            v-model="settings.pageSeconds"
            label="Смена страниц"
            :values="[3, 5, 10, 15, 30, 60]"
            unit=" с"
          />
          <ValueStepper
            id="board-text-scale"
            label="Масштаб табло"
            :values="BOARD_TEXT_SCALES"
            unit="%"
            :model-value="textScale"
            @update:model-value="emit('changeTextScale', $event)"
          />
        </div>
        <Button
          class="reset"
          aria-label="Сбросить выбор транспорта, маршрута и остановки"
          :disabled="routesLoading || !hasSelection"
          @click="emit('resetSelection')"
        >
          <RotateCcw aria-hidden="true" /><span>Сбросить выбор</span>
        </Button>
      </div>
    </aside>
  </div>
</template>
