<script setup lang="ts">
import type { SliderRootEmits, SliderRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { cn } from 'cn'
import {
  SliderRange,
  SliderRoot,
  SliderThumb,
  SliderTrack,
  useForwardPropsEmits,
} from 'reka-ui'

const props = defineProps<SliderRootProps & {
  class?: HTMLAttributes['class']
  thumbAriaLabelledby?: string
}>()
const emits = defineEmits<SliderRootEmits>()
const forwardedProps = useForwardPropsEmits(
  reactiveOmit(props, 'class', 'thumbAriaLabelledby'),
  emits,
)
</script>

<template>
  <SliderRoot
    data-slot="slider"
    v-bind="forwardedProps"
    :class="cn(
      'relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50',
      props.class,
    )"
  >
    <SliderTrack class="bg-muted relative grow overflow-hidden rounded-full data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5">
      <SliderRange class="bg-primary absolute data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full" />
    </SliderTrack>
    <SliderThumb
      data-slot="slider-thumb"
      :aria-labelledby="props.thumbAriaLabelledby"
      class="border-primary bg-background ring-offset-background focus-visible:ring-ring size-4 shrink-0 rounded-full border shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
    />
  </SliderRoot>
</template>
