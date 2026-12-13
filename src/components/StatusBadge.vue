<template>
  <span
    class="badge rounded-pill sfa-status-badge border"
    :class="badgeClass"
    :style="badgeStyle || undefined"
  >
    <span>{{ displayLabel }}</span>
    <span v-if="isInactive" class="ms-1 opacity-75" style="font-size: 0.68rem;">(Inactive)</span>
  </span>
</template>

<script setup>
// Gene - Dec, 13, 2026: reusable status pill applying v2 Status.color with readable contrast and fallback styling
import { computed } from 'vue'
import { useStatusStore } from '../stores/statuses'
// import { buildStatusBadgeStyle, getFallbackStatusBadgeClass } from '../utils/statusColor'
// Gene - Dec, 13, 2026: support optional fontColor and isBold props/store overrides
import {
  buildStatusBadgeStyle,
  getFallbackStatusBadgeClass,
  hasCustomStatusBackground,
  normalizeIsBold
} from '../utils/statusColor'

const props = defineProps({
  value: { type: [String, Number], default: '' },
  type: { type: String, default: '' },
  label: { type: String, default: '' },
  color: { type: String, default: '' },
  fontColor: { type: String, default: '' },
  isBold: { default: null },
  size: { type: String, default: 'md' },
  showInactiveTag: { type: Boolean, default: false }
})

const statusStore = useStatusStore()

const resolvedColor = computed(() => {
  if (props.color && String(props.color).trim()) return String(props.color).trim()
  return statusStore.getStatusColor(props.type, props.value) || ''
})

const storedTextStyle = computed(() => statusStore.getStatusTextStyle(props.type, props.value))
const resolvedFontColor = computed(() => {
  if (props.fontColor && String(props.fontColor).trim()) return String(props.fontColor).trim()
  return storedTextStyle.value.fontColor || ''
})
const resolvedIsBold = computed(() => {
  const explicit = normalizeIsBold(props.isBold)
  return explicit !== null ? explicit : storedTextStyle.value.isBold
})
const hasCustomBg = computed(() => hasCustomStatusBackground(resolvedColor.value))

const displayLabel = computed(() => {
  if (props.label && String(props.label).trim()) return String(props.label).trim()
  const raw = props.value !== null && props.value !== undefined ? String(props.value).trim() : ''
  if (!raw) return '-'
  return statusStore.getLabel(props.type, raw) || raw
})

// const badgeStyle = computed(() => buildStatusBadgeStyle(resolvedColor.value))
const badgeStyle = computed(() =>
  buildStatusBadgeStyle(resolvedColor.value, {
    fontColor: resolvedFontColor.value,
    isBold: resolvedIsBold.value
  })
)

const isInactive = computed(() => {
  if (!props.showInactiveTag) return false
  return statusStore.isStatusDisabled(props.type, props.value)
})

// const badgeClass = computed(() => [
//   badgeStyle.value ? 'sfa-status-badge-custom' : getFallbackStatusBadgeClass(props.value || displayLabel.value),
//   props.size === 'sm' ? 'sfa-status-badge-sm' : ''
// ])
const badgeClass = computed(() => [
  hasCustomBg.value ? 'sfa-status-badge-custom' : getFallbackStatusBadgeClass(props.value || displayLabel.value),
  props.size === 'sm' ? 'sfa-status-badge-sm' : ''
])
</script>
