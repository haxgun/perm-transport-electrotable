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
        :disabled="disabled"
        :aria-label="ariaLabel"
        class="picker"
      >
        <span class="picker-value">{{ selectedOption?.label ?? placeholder }}</span>
        <ChevronDown :size="16" class="chevron" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        align="start"
        side="bottom"
        :side-offset="4"
        :collision-padding="12"
        :aria-label="ariaLabel"
        class="menu"
      >
        <Input
          type="search"
          :value="searchQuery"
          :placeholder="searchPlaceholder"
          :aria-label="`Поиск: ${ariaLabel.toLocaleLowerCase('ru-RU')}`"
          autocomplete="off"
          class="filter"
          @input="updateSearchQuery"
        />
        <div
          v-if="filteredOptions.length > 0"
          role="listbox"
          :aria-label="ariaLabel"
          class="options"
        >
          <div
            v-for="group in groupedOptions"
            :key="group.label || 'ungrouped'"
            role="group"
            :aria-label="group.label || undefined"
            class="option-group"
          >
            <p
              v-if="group.label"
              class="group-title"
            >
              {{ group.label }}
            </p>
            <Button
              v-for="option in group.options"
              :key="option.value"
              type="button"
              role="option"
              :aria-selected="option.value === modelValue"
              class="option"
              @click="selectOption(option)"
            >
              <span class="option-label">{{ option.label }}</span>
              <span class="detail">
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
          class="empty"
          role="status"
        >
          {{ normalizedQuery ? noResultsText : emptyText }}
        </p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
