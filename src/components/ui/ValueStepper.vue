<script setup lang="ts">
import { computed } from 'vue'
import { Minus, Plus } from '@lucide/vue'
import { Button } from './button'

const props = defineProps<{
  id: string
  label: string
  values: readonly number[]
  unit: string
  modelValue: number
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const index = computed(() => props.values.indexOf(props.modelValue))

function step(direction: number) {
  const value = props.values[index.value + direction]
  if (value !== undefined) emit('update:modelValue', value)
}
</script>

<template>
  <div class="setting-row">
    <label :for="id">{{ label }}</label>
    <div class="stepper">
      <Button :disabled="index <= 0" :aria-label="'Уменьшить — ' + label" @click="step(-1)">
        <Minus aria-hidden="true" />
      </Button>
      <select
        :id="id"
        :value="modelValue"
        @change="emit('update:modelValue', Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-for="value in values" :key="value" :value="value">{{ value }}{{ unit }}</option>
      </select>
      <Button :disabled="index >= values.length - 1" :aria-label="'Увеличить — ' + label" @click="step(1)">
        <Plus aria-hidden="true" />
      </Button>
    </div>
  </div>
</template>
