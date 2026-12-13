<template>
  <div class="d-flex flex-column gap-2 sfa-status-color-field">
    <!-- Gene - Dec, 13, 2026: label background picker when font controls are shown too -->
    <div v-if="showTypography" class="small fw-semibold text-secondary">Background color</div>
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

    <!--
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
    -->
    <!-- Gene - Dec, 13, 2026: optional font color picker + presets and bold toggle -->
    <div v-if="showTypography" class="d-flex flex-column gap-2 pt-2 border-top">
      <div class="d-flex align-items-center justify-content-between">
        <span class="small fw-semibold text-secondary">Font color</span>
        <span class="small text-secondary fst-italic">leave blank for auto contrast</span>
      </div>
      <div class="d-flex align-items-center gap-2">
        <input
          :id="inputId ? `${inputId}-font-picker` : undefined"
          type="color"
          class="form-control form-control-color flex-shrink-0 sfa-status-color-native"
          :value="fontPickerHex"
          :disabled="disabled"
          aria-label="Font color picker"
          @input="onPickFont($event.target.value)"
        />
        <InputText
          :id="inputId ? `${inputId}-font` : undefined"
          :model-value="fontColor || ''"
          :disabled="disabled"
          :invalid="Boolean(shownFontError)"
          maxlength="50"
          placeholder="Auto contrast (or #FFFFFF, #111827)"
          class="flex-grow-1 p-inputtext-sm font-monospace"
          aria-label="Font color"
          @update:model-value="onTypeFont"
        />
        <Button
          v-if="clearable"
          type="button"
          icon="pi pi-times"
          severity="secondary"
          text
          size="small"
          :disabled="disabled || !fontColor"
          v-tooltip.top="'Reset to auto font color'"
          aria-label="Reset font color"
          @click="emit('update:fontColor', '')"
        />
      </div>

      <div class="d-flex flex-wrap gap-1" role="group" aria-label="Preset font colors">
        <button
          v-for="preset in STATUS_FONT_COLOR_PRESETS"
          :key="`font-${preset.value}`"
          type="button"
          class="sfa-status-color-swatch"
          :class="{ 'sfa-status-color-swatch-active': isActiveFontPreset(preset.value) }"
          :style="{ backgroundColor: preset.value }"
          :disabled="disabled"
          :title="`Font ${preset.label} ${preset.value}`"
          :aria-label="`Font ${preset.label} ${preset.value}`"
          :aria-pressed="isActiveFontPreset(preset.value)"
          @click="emit('update:fontColor', preset.value)"
        ></button>
      </div>

      <small v-if="shownFontError" class="text-danger">{{ shownFontError }}</small>

      <div class="d-flex align-items-center justify-content-between gap-2 pt-1">
        <span class="small fw-semibold text-secondary">Font weight</span>
        <div class="btn-group btn-group-sm" role="group" aria-label="Font weight">
          <button
            v-for="opt in weightOptions"
            :key="String(opt.value)"
            type="button"
            class="btn"
            :class="[normalizedIsBold === opt.value ? 'btn-primary' : 'btn-outline-secondary', opt.cls]"
            :disabled="disabled"
            :aria-pressed="normalizedIsBold === opt.value"
            @click="emit('update:isBold', opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showPreview" class="d-flex align-items-center gap-2 small text-secondary pt-1">
      <span>Preview:</span>
      <span
        class="badge rounded-pill sfa-status-badge border"
        :class="hasCustomBg ? 'sfa-status-badge-custom' : getFallbackStatusBadgeClass(previewLabel)"
        :style="previewStyle || undefined"
      >
        {{ previewLabel || 'Status' }}
      </span>
      <span v-if="previewHint" class="fst-italic">{{ previewHint }}</span>
    </div>

    <small v-if="shownError" class="text-danger">{{ shownError }}</small>
  </div>
</template>

<script setup>
// Gene - Dec, 13, 2026: color input for Status.color (native picker, text, presets, clear, live preview)
import { computed } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
// import {
//   STATUS_COLOR_PRESETS,
//   buildStatusBadgeStyle,
//   getFallbackStatusBadgeClass,
//   toPickerHex,
//   validateStatusColor
// } from '../utils/statusColor.js'
// Gene - Dec, 13, 2026: font color presets, bold normalization, and custom background check
import {
  STATUS_COLOR_PRESETS,
  STATUS_FONT_COLOR_PRESETS,
  buildStatusBadgeStyle,
  getFallbackStatusBadgeClass,
  hasCustomStatusBackground,
  normalizeIsBold,
  toPickerHex,
  validateStatusColor
} from '../utils/statusColor.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  // Gene - Dec, 13, 2026: optional font color and bold props (keep isBold untyped so null stays null)
  fontColor: { type: String, default: '' },
  isBold: { default: null },
  fontError: { type: String, default: '' },
  showTypography: { type: Boolean, default: true },
  label: { type: String, default: 'Status color' },
  inputId: { type: String, default: '' },
  previewLabel: { type: String, default: '' },
  showPreview: { type: Boolean, default: true },
  clearable: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  error: { type: String, default: '' }
})

// const emit = defineEmits(['update:modelValue'])
const emit = defineEmits(['update:modelValue', 'update:fontColor', 'update:isBold'])

const weightOptions = [
  { label: 'Default', value: null, cls: '' },
  { label: 'Normal', value: false, cls: 'fw-normal' },
  { label: 'Bold', value: true, cls: 'fw-bold' }
]

const pickerHex = computed(() => toPickerHex(props.modelValue))
const hasCustomBg = computed(() => hasCustomStatusBackground(props.modelValue))
const normalizedIsBold = computed(() => normalizeIsBold(props.isBold))
const fontPickerHex = computed(() => toPickerHex(props.fontColor, hasCustomBg.value ? '#FFFFFF' : '#111827'))
// const previewStyle = computed(() => buildStatusBadgeStyle(props.modelValue))
const previewStyle = computed(() =>
  buildStatusBadgeStyle(props.modelValue, {
    fontColor: props.fontColor,
    isBold: normalizedIsBold.value
  })
)
const previewHint = computed(() => {
  if (!previewStyle.value) return 'no custom style, default badge'
  const parts = []
  if (!hasCustomBg.value) parts.push('default bg')
  if (!props.fontColor) parts.push(hasCustomBg.value ? 'auto font' : 'default font')
  if (normalizedIsBold.value === true) parts.push('bold')
  else if (normalizedIsBold.value === false) parts.push('normal weight')
  return parts.join(', ')
})
const shownError = computed(() => props.error || validateStatusColor(props.modelValue))
const shownFontError = computed(() => props.fontError || validateStatusColor(props.fontColor))

const onPick = (hex) => emit('update:modelValue', String(hex || '').toUpperCase())
const onType = (val) => emit('update:modelValue', String(val ?? ''))
const isActivePreset = (hex) => String(props.modelValue || '').trim().toLowerCase() === hex.toLowerCase()
const onPickFont = (hex) => emit('update:fontColor', String(hex || '').toUpperCase())
const onTypeFont = (val) => emit('update:fontColor', String(val ?? ''))
const isActiveFontPreset = (hex) => String(props.fontColor || '').trim().toLowerCase() === hex.toLowerCase()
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
