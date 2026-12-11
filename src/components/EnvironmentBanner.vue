<!-- Gene - Nov, 29, 2026: High-visibility top banner for non-production (staging/UAT/QA) environments -->
<template>
  <!--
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
  -->
  <!-- Gene - Dec, 11, 2026: add Open Live button inside staging banner for signed-in admins -->
  <div
    v-if="envInfo.isNonProduction"
    class="sfa-tracker-env-banner d-flex align-items-center justify-content-center flex-wrap gap-2 px-3 py-1 text-center fw-semibold"
    role="status"
    aria-live="polite"
    style="font-size: 0.78rem; line-height: 1.3; background-color: #f59e0b; color: #111827; border-bottom: 1px solid #d97706; flex-shrink: 0; z-index: 1040;"
  >
    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
    <span>{{ envInfo.label }} ENVIRONMENT</span>
    <span class="d-none d-sm-inline fw-normal">— Test data only. Changes do not affect production.</span>
    <a
      v-if="showBannerLiveSwitch"
      :href="liveEnv.url"
      target="_blank"
      rel="noopener noreferrer"
      class="badge rounded-pill text-decoration-none d-inline-flex align-items-center gap-1 px-2.5 py-1 ms-1 sfa-tracker-env-banner-live-link"
      style="background-color: #111827; color: #fef3c7; font-size: 0.72rem;"
      :title="`Open ${liveEnv.fullName} (${liveEnv.host}) in a new tab`"
    >
      <i class="pi pi-globe" style="font-size: 0.68rem;" aria-hidden="true"></i>
      <span>Open Live</span>
      <i class="pi pi-external-link" style="font-size: 0.62rem;" aria-hidden="true"></i>
    </a>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useAuthStore } from '../stores/auth.js'
import { useEnvironmentSwitch } from '../composables/useEnvironmentSwitch.js'
import { getAppEnvironment } from '../utils/appEnvironment.js'

const envInfo = getAppEnvironment()
const authStore = useAuthStore()
const { canSwitchEnvironment, liveEnv } = useEnvironmentSwitch()

const showBannerLiveSwitch = computed(
  () => authStore.isAuthenticated && canSwitchEnvironment.value && Boolean(liveEnv.value?.url)
)
</script>
