<template>
  <div class="d-flex flex-column gap-2 sfa-status-color-field">
    <div class="d-flex align-items-center gap-2">
      <input
        :id="inputId ? `${inputId}-picker` : undefined"
        type="color"
        class="form-control form-control-color flex-shrink-0 sfa-status-color-native"
        :value="pickerHex"
        :disabled="disabled"
        :aria-label="`${label} picker`"
        @input="onPick($event.target.value)"
      />
      <InputText
        :id="inputId"
        :model-value="modelValue || ''"
        :disabled="disabled"
        :invalid="Boolean(shownError)"
        maxlength="50"
        placeholder="#22C55E, rgb(...), emerald, red-500"
        class="flex-grow-1 p-inputtext-sm font-monospace"
        :aria-label="label"
        @update:model-value="onType"
      />
      <Button
        v-if="clearable"
        type="button"
        icon="pi pi-times"
        severity="secondary"
        text
        size="small"
        :disabled="disabled || !modelValue"
        v-tooltip.top="'Clear color'"
        aria-label="Clear color"
        @click="emit('update:modelValue', '')"
      />
    </div>

    <div class="d-flex flex-wrap gap-1" role="group" aria-label="Preset colors">
      <button
        v-for="preset in STATUS_COLOR_PRESETS"
        :key="preset.value"
        type="button"
        class="sfa-status-color-swatch"
        :class="{ 'sfa-status-color-swatch-active': isActivePreset(preset.value) }"
        :style="{ backgroundColor: preset.value }"
        :disabled="disabled"
        :title="`${preset.label} ${preset.value}`"
        :aria-label="`${preset.label} ${preset.value}`"
        :aria-pressed="isActivePreset(preset.value)"
        @click="emit('update:modelValue', preset.value)"
      ></button>
    </div>

    <div v-if="showPreview" class="d-flex align-items-center gap-2 small text-secondary">
      <span>Preview:</span>
      <span
        class="badge rounded-pill sfa-status-badge border"
        :class="previewStyle ? 'sfa-status-badge-custom' : getFallbackStatusBadgeClass(previewLabel)"
        :style="previewStyle || undefined"
      >
        {{ previewLabel || 'Status' }}
      </span>
      <span v-if="!previewStyle" class="fst-italic">no color, default badge</span>
    </div>

    <small v-if="shownError" class="text-danger">{{ shownError }}</small>
  </div>
</template>

<script setup>
// Gene - Dec, 13, 2026: color input for Status.color (native picker, text, presets, clear, live preview)
import { computed } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import {
  STATUS_COLOR_PRESETS,
  buildStatusBadgeStyle,
  getFallbackStatusBadgeClass,
  toPickerHex,
  validateStatusColor
} from '../utils/statusColor.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: 'Status color' },
  inputId: { type: String, default: '' },
  previewLabel: { type: String, default: '' },
  showPreview: { type: Boolean, default: true },
  clearable: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  error: { type: String, default: '' }
})

const emit = defineEmits(['update:modelValue'])

const pickerHex = computed(() => toPickerHex(props.modelValue))
const previewStyle = computed(() => buildStatusBadgeStyle(props.modelValue))
const shownError = computed(() => props.error || validateStatusColor(props.modelValue))

const onPick = (hex) => emit('update:modelValue', String(hex || '').toUpperCase())
const onType = (val) => emit('update:modelValue', String(val ?? ''))
const isActivePreset = (hex) => String(props.modelValue || '').trim().toLowerCase() === hex.toLowerCase()
</script>

<style scoped>
.sfa-status-color-native {
  width: 2.4rem;
  height: 2.1rem;
  padding: 0.15rem;
}

.sfa-status-color-swatch {
  width: 1.35rem;
  height: 1.35rem;
  border-radius: 50%;
  border: 2px solid var(--bs-body-bg);
  box-shadow: 0 0 0 1px var(--bs-border-color);
  padding: 0;
  cursor: pointer;
  transition: transform 0.1s ease;
}

.sfa-status-color-swatch:hover:not(:disabled) {
  transform: scale(1.12);
}

.sfa-status-color-swatch-active {
  box-shadow: 0 0 0 2px var(--bs-emphasis-color);
}
</style>
