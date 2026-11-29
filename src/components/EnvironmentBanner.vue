<!-- Gene - Nov, 29, 2026: High-visibility top banner for non-production (staging/UAT/QA) environments -->
<template>
  <div
    v-if="envInfo.isNonProduction"
    class="sfa-tracker-env-banner d-flex align-items-center justify-content-center gap-2 px-3 py-1 text-center fw-semibold"
    role="status"
    aria-live="polite"
    style="font-size: 0.78rem; line-height: 1.3; background-color: #f59e0b; color: #111827; border-bottom: 1px solid #d97706; flex-shrink: 0; z-index: 1040;"
  >
    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
    <span>{{ envInfo.label }} ENVIRONMENT</span>
    <span class="d-none d-sm-inline fw-normal">— Test data only. Changes do not affect production.</span>
  </div>
</template>

<script setup>
import { getAppEnvironment } from '../utils/appEnvironment.js'

const envInfo = getAppEnvironment()
</script>
