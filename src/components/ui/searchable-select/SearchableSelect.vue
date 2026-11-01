<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, Check } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
} from 'reka-ui'

interface SearchOption {
  value: string
  label: string
  description?: string
  group?: string
}

const props = withDefaults(defineProps<{
  id?: string
  options: SearchOption[]
  modelValue?: string
  placeholder: string
  searchPlaceholder: string
  ariaLabel: string
  noResultsText?: string
  emptyText?: string
  disabled?: boolean
}>(), {
  noResultsText: 'Совпадений не найдено.',
  emptyText: 'Нет доступных вариантов.',
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const isOpen = ref(false)
const searchQuery = ref('')

function normalize(value: string): string {
  return value.trim()
    .toLocaleLowerCase('ru-RU')
    .replaceAll('ё', 'е')
    .replace(/[‐‑‒–—―−]/g, ' ')
    .replaceAll('-', ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const normalizedQuery = computed(() => normalize(searchQuery.value))
const filteredOptions = computed(() => {
  if (!normalizedQuery.value) return props.options
  return props.options.filter((option) =>
    normalize(`${option.label} ${option.description ?? ''}`)
      .includes(normalizedQuery.value),
  )
})
const groupedOptions = computed(() => {
  const groups = new Map<string, SearchOption[]>()
  for (const option of filteredOptions.value) {
    const group = option.group ?? ''
    const options = groups.get(group)
    if (options) options.push(option)
    else groups.set(group, [option])
  }
  return [...groups].map(([label, options]) => ({ label, options }))
})
const selectedOption = computed(() =>
  props.options.find((option) => option.value === props.modelValue),
)

function selectOption(option: SearchOption) {
  emit('update:modelValue', option.value)
  searchQuery.value = ''
  isOpen.value = false
}

function updateSearchQuery(event: Event) {
  searchQuery.value = (event.currentTarget as HTMLInputElement).value
}
</script>

<template>
  <PopoverRoot v-model:open="isOpen">
    <PopoverTrigger as-child>
      <Button
        :id="id"
        type="button"
        variant="outline"
        :disabled="disabled"
        :aria-label="ariaLabel"
        class="min-h-11 h-auto w-full min-w-0 justify-between gap-2 rounded-[11px] border-border bg-[var(--color-surface)] px-3 py-2 text-left text-[13px] font-normal text-[var(--color-text)] hover:bg-[var(--color-surface)] max-[700px]:px-[9px] max-[700px]:text-[12px]"
      >
        <span class="min-w-0 truncate">{{ selectedOption?.label ?? placeholder }}</span>
        <ChevronDown :size="16" class="shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        align="start"
        side="bottom"
        :side-offset="4"
        :collision-padding="12"
        :aria-label="ariaLabel"
        class="z-50 grid w-[var(--reka-popover-trigger-width)] min-w-[min(18rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] gap-2 rounded-xl border border-border bg-[var(--color-surface)] p-2 text-[var(--color-text)] shadow-lg"
      >
        <Input
          type="search"
          :value="searchQuery"
          :placeholder="searchPlaceholder"
          :aria-label="`Поиск: ${ariaLabel.toLocaleLowerCase('ru-RU')}`"
          autocomplete="off"
          class="min-h-10 rounded-lg bg-[var(--color-surface)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
          @input="updateSearchQuery"
        />
        <div
          v-if="filteredOptions.length > 0"
          role="listbox"
          :aria-label="ariaLabel"
          class="grid max-h-60 gap-1 overflow-y-auto"
        >
          <div
            v-for="group in groupedOptions"
            :key="group.label || 'ungrouped'"
            role="group"
            :aria-label="group.label || undefined"
            class="grid gap-1"
          >
            <p
              v-if="group.label"
              class="m-0 px-2 pt-1 text-[11px] font-semibold text-[var(--color-muted)]"
            >
              {{ group.label }}
            </p>
            <Button
              v-for="option in group.options"
              :key="option.value"
              type="button"
              variant="ghost"
              size="sm"
              role="option"
              :aria-selected="option.value === modelValue"
              class="min-h-10 h-auto w-full justify-between gap-2 whitespace-normal rounded-lg px-2 py-2 text-left text-[12px] font-normal text-[var(--color-text)] hover:bg-[var(--color-bg)]"
              @click="selectOption(option)"
            >
              <span class="min-w-0 text-left leading-normal">{{ option.label }}</span>
              <span class="flex shrink-0 items-center gap-1 text-[10px] text-[var(--color-muted)]">
                {{ option.description }}
                <Check
                  v-if="option.value === modelValue"
                  :size="14"
                  aria-hidden="true"
                />
              </span>
            </Button>
          </div>
        </div>
        <p
          v-else
          class="m-0 px-2 py-3 text-center text-[12px] font-normal text-[var(--color-muted)]"
          role="status"
        >
          {{ normalizedQuery ? noResultsText : emptyText }}
        </p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
