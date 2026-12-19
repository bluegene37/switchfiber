<!-- Gene - Dec, 19, 2026: compact Welcome-banner mode and full card mode for Switch Fiber Tech iOS and Android QR links -->
<template>
  <div class="sfa-tracker-mobile-apps-root">
    <!-- Compact mode for embedding inside the Home Welcome hero -->
    <div
      v-if="compact"
      class="rounded-3 bg-body-secondary border border-secondary-subtle p-2 sfa-tracker-mobile-apps-card sfa-tracker-mobile-apps-compact"
    >
      <div class="d-flex align-items-center justify-content-between gap-2 mb-1 px-1">
        <span class="d-inline-flex align-items-center gap-1 fw-bold text-body" style="font-size: 0.72rem;">
          <i class="pi pi-mobile text-primary" style="font-size: 0.72rem;" aria-hidden="true"></i>
          <span>Switch Fiber Tech App</span>
        </span>
        <span class="text-secondary text-nowrap" style="font-size: 0.64rem;">Tap QR to enlarge</span>
      </div>

      <div class="d-flex flex-wrap flex-sm-nowrap align-items-stretch gap-2">
        <div
          v-for="app in mobileApps"
          :key="app.key"
          class="rounded-3 bg-body border p-2 d-flex align-items-center gap-2 flex-fill sfa-tracker-mobile-app-tile"
          :class="app.statusTone === 'warning' ? 'border-warning border-opacity-50' : 'border-secondary-subtle'"
        >
          <button
            type="button"
            class="btn p-0 border-0 bg-transparent flex-shrink-0 sfa-tracker-qr-trigger"
            :aria-label="`Enlarge ${app.appName} ${app.platform} QR code`"
            @click="openQrModal(app)"
          >
            <div
              class="rounded-2 border border-secondary-subtle d-flex align-items-center justify-content-center"
              style="width: 64px; height: 64px; padding: 4px; background: #ffffff;"
            >
              <svg
                v-if="app.qr"
                :viewBox="app.qr.viewBox"
                class="w-100 h-100 d-block"
                role="img"
                :aria-label="`${app.appName} ${app.platform} QR code`"
              >
                <rect :width="app.qr.viewBoxSize" :height="app.qr.viewBoxSize" fill="#ffffff" />
                <path :d="app.qr.path" fill="#111827" shape-rendering="crispEdges" />
              </svg>
            </div>
          </button>

          <div class="d-flex flex-column justify-content-between gap-1 min-w-0">
            <div class="d-flex align-items-center gap-1 flex-nowrap">
              <i
                :class="['pi', app.icon, app.statusTone === 'warning' ? 'text-warning-emphasis' : 'text-success']"
                style="font-size: 0.72rem;"
                aria-hidden="true"
              ></i>
              <span class="fw-bold text-body text-nowrap" style="font-size: 0.72rem;">{{ app.platform }}</span>
            </div>

            <span
              class="badge rounded-pill border px-2 py-0 text-nowrap align-self-start"
              :class="statusBadgeClass(app.statusTone)"
              style="font-size: 0.61rem; line-height: 1.5;"
            >
              {{ app.key === 'ios' ? 'App Store' : app.statusLabel }}
            </span>

            <span
              v-if="app.requiresEmailApproval"
              class="d-inline-flex align-items-center gap-1 text-warning-emphasis text-nowrap"
              style="font-size: 0.63rem; line-height: 1.2;"
              :title="app.requirementNote"
            >
              <i class="pi pi-envelope flex-shrink-0" style="font-size: 0.6rem;" aria-hidden="true"></i>
              <span>Email req. to install</span>
            </span>

            <div class="d-flex align-items-center gap-1 pt-1">
              <a
                :href="app.url"
                target="_blank"
                rel="noopener noreferrer"
                class="btn rounded-2 fw-semibold d-inline-flex align-items-center gap-1 text-decoration-none text-nowrap"
                :class="app.statusTone === 'warning' ? 'btn-outline-secondary' : 'btn-primary'"
                style="padding: 0.14rem 0.42rem; font-size: 0.66rem; line-height: 1.25;"
              >
                <span>{{ app.key === 'ios' ? 'Open' : 'Opt-In' }}</span>
                <i class="pi pi-external-link" style="font-size: 0.56rem;" aria-hidden="true"></i>
              </a>

              <button
                type="button"
                class="btn btn-outline-secondary rounded-2 d-inline-flex align-items-center justify-content-center"
                style="padding: 0.14rem 0.34rem; font-size: 0.66rem; line-height: 1.25;"
                :aria-label="`Copy ${app.appName} ${app.platform} link`"
                :title="copiedKey === app.key ? 'Copied' : `Copy ${app.platform} link`"
                @click="copyLink(app)"
              >
                <i
                  :class="['pi', copiedKey === app.key ? 'pi-check text-success' : 'pi-copy']"
                  style="font-size: 0.62rem;"
                  aria-hidden="true"
                ></i>
              </button>

              <button
                type="button"
                class="btn btn-outline-secondary rounded-2 d-inline-flex align-items-center justify-content-center"
                style="padding: 0.14rem 0.34rem; font-size: 0.66rem; line-height: 1.25;"
                :aria-label="`Zoom ${app.appName} ${app.platform} QR code`"
                title="Enlarge QR"
                @click="openQrModal(app)"
              >
                <i class="pi pi-search-plus" style="font-size: 0.62rem;" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Full standalone card mode (preserved for wider layouts) -->
    <div v-else class="card border-0 shadow-sm rounded-4 p-3 p-md-4 bg-body sfa-tracker-mobile-apps-card">
    <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap">
      <div class="d-flex align-items-center gap-2.5">
        <div
          class="rounded-3 bg-primary bg-opacity-10 text-primary p-2 d-flex align-items-center justify-content-center flex-shrink-0"
          style="width: 36px; height: 36px;"
        >
          <i class="pi pi-mobile" aria-hidden="true"></i>
        </div>
        <div>
          <h5 class="fw-bold text-body mb-0 fs-6">Switch Fiber Tech Mobile App</h5>
          <span class="text-secondary text-xs">Install the field technician app on iOS or join Android Closed Testing</span>
        </div>
      </div>

      <button
        type="button"
        class="btn btn-sm btn-outline-secondary rounded-3 p-1 d-inline-flex align-items-center justify-content-center"
        style="width: 28px; height: 28px;"
        :aria-expanded="!collapsed"
        :title="collapsed ? 'Expand Mobile App section' : 'Collapse Mobile App section'"
        :aria-label="collapsed ? 'Expand Mobile App section' : 'Collapse Mobile App section'"
        @click="collapsed = !collapsed"
      >
        <i :class="['pi', collapsed ? 'pi-chevron-down' : 'pi-chevron-up', 'text-xs']" aria-hidden="true"></i>
      </button>
    </div>

    <div v-if="!collapsed" class="row g-3 align-items-stretch mt-2">
      <div
        v-for="app in mobileApps"
        :key="app.key"
        class="col-12 col-xl-6"
      >
        <div
          class="p-3 rounded-4 bg-body-secondary border h-100 d-flex flex-column justify-content-between gap-3"
          :class="app.statusTone === 'warning' ? 'border-warning border-opacity-50' : 'border-secondary-subtle'"
        >
          <div class="d-flex flex-column gap-3">
            <!-- Platform header and status badge -->
            <div class="d-flex align-items-start justify-content-between gap-2 flex-wrap">
              <div class="d-flex align-items-center gap-2 min-w-0">
                <div
                  class="rounded-3 p-2 d-flex align-items-center justify-content-center flex-shrink-0"
                  :class="app.statusTone === 'warning' ? 'bg-warning bg-opacity-10 text-warning-emphasis' : 'bg-success bg-opacity-10 text-success'"
                  style="width: 34px; height: 34px;"
                >
                  <i :class="['pi', app.icon]" aria-hidden="true"></i>
                </div>
                <div class="min-w-0">
                  <div class="fw-bold text-body small">{{ app.appName }} ({{ app.platform }})</div>
                  <div class="text-secondary text-xs">{{ app.storeName }}</div>
                </div>
              </div>

              <span
                class="badge rounded-pill border px-2.5 py-1 text-xs fw-semibold flex-shrink-0"
                :class="statusBadgeClass(app.statusTone)"
              >
                {{ app.statusLabel }}
              </span>
            </div>

            <!-- QR code tile and action details -->
            <div class="d-flex flex-column flex-sm-row align-items-center align-items-sm-start gap-3">
              <button
                type="button"
                class="btn p-0 border-0 bg-transparent text-center flex-shrink-0 sfa-tracker-qr-trigger"
                :aria-label="`Enlarge ${app.appName} ${app.platform} QR code`"
                @click="openQrModal(app)"
              >
                <div
                  class="rounded-3 border border-secondary-subtle p-2 shadow-xs d-flex align-items-center justify-content-center"
                  style="width: 128px; height: 128px; background: #ffffff;"
                >
                  <svg
                    v-if="app.qr"
                    :viewBox="app.qr.viewBox"
                    class="w-100 h-100 d-block"
                    role="img"
                    :aria-label="`${app.appName} ${app.platform} QR code`"
                  >
                    <rect :width="app.qr.viewBoxSize" :height="app.qr.viewBoxSize" fill="#ffffff" />
                    <path :d="app.qr.path" fill="#111827" shape-rendering="crispEdges" />
                  </svg>
                </div>
                <span class="d-inline-flex align-items-center justify-content-center gap-1 text-secondary text-xs mt-1">
                  <i class="pi pi-search-plus" style="font-size: 0.68rem;" aria-hidden="true"></i>
                  <span>Tap to enlarge</span>
                </span>
              </button>

              <div class="d-flex flex-column gap-2 flex-grow-1 w-100 min-w-0">
                <p class="small text-secondary mb-0" style="line-height: 1.45;">
                  {{ app.description }}
                </p>

                <div
                  v-if="app.requiresEmailApproval"
                  class="rounded-3 p-2.5 bg-warning bg-opacity-10 border border-warning border-opacity-25 small d-flex align-items-start gap-2"
                >
                  <i class="pi pi-envelope text-warning-emphasis flex-shrink-0 mt-1" aria-hidden="true"></i>
                  <div class="min-w-0">
                    <div class="fw-semibold text-body">{{ app.requirementTitle }}</div>
                    <div class="text-secondary text-xs mt-0.5" style="line-height: 1.4;">
                      {{ app.requirementNote }}
                    </div>
                  </div>
                </div>

                <div class="d-flex flex-wrap align-items-center gap-2 pt-1">
                  <a
                    :href="app.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-sm rounded-3 px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 text-decoration-none"
                    :class="app.statusTone === 'warning' ? 'btn-outline-secondary' : 'btn-primary'"
                  >
                    <i :class="['pi', app.icon]" aria-hidden="true"></i>
                    <span>{{ app.actionLabel }}</span>
                    <i class="pi pi-external-link" style="font-size: 0.7rem;" aria-hidden="true"></i>
                  </a>

                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary rounded-3 px-2.5 py-1.5 fw-medium d-inline-flex align-items-center gap-1.5"
                    :aria-label="`Copy ${app.appName} ${app.platform} link`"
                    @click="copyLink(app)"
                  >
                    <i
                      :class="['pi', copiedKey === app.key ? 'pi-check text-success' : 'pi-copy']"
                      aria-hidden="true"
                    ></i>
                    <span>{{ copiedKey === app.key ? 'Copied' : 'Copy Link' }}</span>
                  </button>

                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary rounded-3 px-2.5 py-1.5 fw-medium d-inline-flex align-items-center gap-1.5"
                    @click="openQrModal(app)"
                  >
                    <i class="pi pi-qrcode" aria-hidden="true"></i>
                    <span>Enlarge QR</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="pt-2 border-top border-secondary-subtle d-flex align-items-center justify-content-between gap-2">
            <a
              :href="app.url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-secondary text-decoration-none text-break font-monospace small sfa-tracker-mobile-app-url"
              style="font-size: 0.74rem;"
            >
              {{ app.url }}
            </a>
          </div>
        </div>
      </div>
    </div>
    </div>

    <!-- Enlarged QR code modal -->
    <Dialog
      v-model:visible="qrModalVisible"
      :modal="true"
      :dismissableMask="true"
      :draggable="false"
      :style="{ width: '92vw', maxWidth: '400px' }"
      :header="selectedApp ? `${selectedApp.appName} (${selectedApp.platform})` : 'Mobile App QR Code'"
    >
      <div v-if="selectedApp" class="d-flex flex-column align-items-center gap-3 text-center">
        <span
          class="badge rounded-pill border px-2.5 py-1 text-xs fw-semibold"
          :class="statusBadgeClass(selectedApp.statusTone)"
        >
          {{ selectedApp.statusLabel }}
        </span>

        <div
          class="rounded-4 border border-secondary-subtle p-3 shadow-sm d-flex align-items-center justify-content-center"
          style="width: 240px; height: 240px; background: #ffffff;"
        >
          <svg
            v-if="selectedApp.qr"
            :viewBox="selectedApp.qr.viewBox"
            class="w-100 h-100 d-block"
            role="img"
            :aria-label="`${selectedApp.appName} ${selectedApp.platform} enlarged QR code`"
          >
            <rect :width="selectedApp.qr.viewBoxSize" :height="selectedApp.qr.viewBoxSize" fill="#ffffff" />
            <path :d="selectedApp.qr.path" fill="#111827" shape-rendering="crispEdges" />
          </svg>
        </div>

        <div
          v-if="selectedApp.requiresEmailApproval"
          class="rounded-3 p-2.5 bg-warning bg-opacity-10 border border-warning border-opacity-25 small text-start d-flex align-items-start gap-2 w-100"
        >
          <i class="pi pi-envelope text-warning-emphasis flex-shrink-0 mt-1" aria-hidden="true"></i>
          <div>
            <div class="fw-semibold text-body">{{ selectedApp.requirementTitle }}</div>
            <div class="text-secondary text-xs mt-0.5" style="line-height: 1.4;">
              {{ selectedApp.requirementNote }}
            </div>
          </div>
        </div>

        <a
          :href="selectedApp.url"
          target="_blank"
          rel="noopener noreferrer"
          class="text-secondary text-decoration-none text-break font-monospace small"
          style="font-size: 0.74rem;"
        >
          {{ selectedApp.url }}
        </a>

        <div class="d-flex flex-wrap justify-content-center gap-2 w-100 pt-1">
          <a
            :href="selectedApp.url"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-sm rounded-3 px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 text-decoration-none"
            :class="selectedApp.statusTone === 'warning' ? 'btn-outline-secondary' : 'btn-primary'"
          >
            <i :class="['pi', selectedApp.icon]" aria-hidden="true"></i>
            <span>Open Link</span>
            <i class="pi pi-external-link" style="font-size: 0.7rem;" aria-hidden="true"></i>
          </a>

          <button
            type="button"
            class="btn btn-sm btn-outline-secondary rounded-3 px-3 py-1.5 fw-medium d-inline-flex align-items-center gap-1.5"
            @click="copyLink(selectedApp)"
          >
            <i
              :class="['pi', copiedKey === selectedApp.key ? 'pi-check text-success' : 'pi-copy']"
              aria-hidden="true"
            ></i>
            <span>{{ copiedKey === selectedApp.key ? 'Copied' : 'Copy Link' }}</span>
          </button>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script setup>
// Gene - Dec, 19, 2026: wire local QR generation, copy feedback, and zoom modal for mobile app links
import { onBeforeUnmount, ref } from 'vue'
import Dialog from 'primevue/dialog'
import { getMobileAppsWithQr } from '../utils/mobileAppLinks.js'

const props = defineProps({
  compact: {
    type: Boolean,
    default: false
  }
})

const mobileApps = getMobileAppsWithQr()
const collapsed = ref(false)
const qrModalVisible = ref(false)
const selectedApp = ref(null)
const copiedKey = ref('')
let copyTimer = null

const statusBadgeClass = (tone) => {
  if (tone === 'warning') {
    return 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
  }
  return 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
}

const openQrModal = (app) => {
  selectedApp.value = app
  qrModalVisible.value = true
}

const copyLink = async (app) => {
  if (!app?.url || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(app.url)
    copiedKey.value = app.key
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      if (copiedKey.value === app.key) copiedKey.value = ''
    }, 2000)
  } catch {
    // Skip copy feedback when clipboard access is blocked
  }
}

onBeforeUnmount(() => {
  if (copyTimer) {
    clearTimeout(copyTimer)
    copyTimer = null
  }
})
</script>

<style scoped>
.sfa-tracker-qr-trigger {
  transition: transform 0.15s ease-in-out;
}

.sfa-tracker-qr-trigger:hover {
  transform: translateY(-1px);
}

.sfa-tracker-mobile-app-url:hover {
  text-decoration: underline !important;
}
</style>
