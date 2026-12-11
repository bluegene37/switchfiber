<!-- Gene - Dec, 11, 2026: Super-Admin-only developer diagnostic card showing target API server and database -->
<template>
  <div class="rounded-4 border bg-body-tertiary p-3 p-md-4 mb-4 sfa-tracker-settings-dev-server-card">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 pb-3 mb-3 border-bottom">
      <div>
        <div class="d-flex align-items-center flex-wrap gap-2">
          <h6 class="fw-bold text-body mb-0 d-flex align-items-center gap-2">
            <i class="pi pi-database text-primary"></i>
            <span>Developer Target: Server &amp; Database</span>
          </h6>
          <span class="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 rounded-pill px-2.5 py-1 d-inline-flex align-items-center gap-1" style="font-size: 0.68rem;">
            <i class="pi pi-shield" style="font-size: 0.65rem;"></i>
            <span>Super Admin Only</span>
          </span>
        </div>
        <p class="small text-secondary mb-0 mt-1">
          Live backend host, database target, and proxy routing details for developer checks.
        </p>
      </div>

      <div class="d-flex align-items-center gap-2 flex-shrink-0">
        <span
          class="badge rounded-pill px-2.5 py-1 border fw-semibold font-monospace"
          :class="envBadgeClass"
          style="font-size: 0.7rem;"
        >
          {{ envDisplayTag }}
        </span>
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary rounded-3 px-2.5 py-1 d-inline-flex align-items-center gap-1.5"
          :disabled="isRefreshing"
          @click="$emit('refresh')"
        >
          <i class="pi pi-refresh" :class="{ 'pi-spin': isRefreshing }" style="font-size: 0.78rem;"></i>
          <span>{{ isRefreshing ? 'Checking...' : 'Refresh' }}</span>
        </button>
      </div>
    </div>

    <!-- Safety Alerts -->
    <div
      v-if="info.isLocalFrontendToProdApi"
      class="alert alert-warning d-flex align-items-start gap-2 rounded-3 p-2.5 px-3 mb-3 small"
      role="status"
    >
      <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0"></i>
      <div>
        <strong>Localhost -> Production API:</strong>
        <span>
          This local session (<code>{{ info.frontendHost }}</code>) is pointing to the live production server
          (<code>{{ info.apiServerHost || info.apiServerUrl }}</code>). Changes saved here affect live data.
        </span>
      </div>
    </div>

    <div
      v-if="info.isFailoverActive"
      class="alert alert-warning d-flex align-items-start gap-2 rounded-3 p-2.5 px-3 mb-3 small"
      role="status"
    >
      <i class="pi pi-arrow-right-arrow-left mt-0.5 flex-shrink-0"></i>
      <div>
        <strong>Proxy Failover Active:</strong>
        <span>Requests recently failed over to the fallback upstream server.</span>
      </div>
    </div>

    <div
      v-if="!info.backendConfigured"
      class="alert alert-danger d-flex align-items-start gap-2 rounded-3 p-2.5 px-3 mb-3 small"
      role="alert"
    >
      <i class="pi pi-times-circle mt-0.5 flex-shrink-0"></i>
      <div>
        <strong>Backend Not Configured:</strong>
        <span><code>BACKEND_API_URL</code> is not set for this non-production proxy.</span>
      </div>
    </div>

    <!-- Primary Target Cards -->
    <div class="row g-3 mb-3">
      <!-- Target API Server -->
      <div class="col-12 col-md-6">
        <div class="p-3 rounded-3 bg-body border h-100 d-flex flex-column justify-content-between gap-2">
          <div>
            <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
              <span class="small fw-semibold text-secondary d-flex align-items-center gap-1.5">
                <i class="pi pi-server text-primary" style="font-size: 0.85rem;"></i>
                <span>Target API Server</span>
              </span>
              <span class="badge bg-body-tertiary text-secondary border rounded-pill px-2 py-0.5" style="font-size: 0.66rem;">
                {{ info.apiServerSource }}
              </span>
            </div>

            <div class="d-flex align-items-center justify-content-between gap-2">
              <code class="fw-bold text-body text-break" style="font-size: 0.9rem;">
                {{ info.apiServerUrl }}
              </code>
              <button
                v-if="info.backendConfigured && info.apiServerUrl && info.apiServerUrl !== 'Not configured'"
                type="button"
                class="btn btn-sm btn-link text-secondary p-1 flex-shrink-0"
                title="Copy Target API Server"
                @click="copyValue('API Server', info.apiServerUrl)"
              >
                <i :class="copiedKey === 'API Server' ? 'pi pi-check text-success' : 'pi pi-copy'"></i>
              </button>
            </div>
          </div>

          <div class="pt-2 border-top d-flex align-items-center justify-content-between flex-wrap gap-2 text-secondary" style="font-size: 0.74rem;">
            <span>{{ info.serverLabel }}</span>
            <span v-if="info.observedServerSoftware" class="font-monospace">{{ info.observedServerSoftware }}</span>
          </div>
        </div>
      </div>

      <!-- Database Target -->
      <div class="col-12 col-md-6">
        <div class="p-3 rounded-3 bg-body border h-100 d-flex flex-column justify-content-between gap-2">
          <div>
            <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
              <span class="small fw-semibold text-secondary d-flex align-items-center gap-1.5">
                <i class="pi pi-database text-primary" style="font-size: 0.85rem;"></i>
                <span>Database Target</span>
              </span>
              <span class="badge bg-body-tertiary text-secondary border rounded-pill px-2 py-0.5" style="font-size: 0.66rem;">
                {{ info.databaseSourceLabel }}
              </span>
            </div>

            <template v-if="info.hasExplicitDatabaseInfo">
              <div v-if="info.databaseName" class="d-flex align-items-center justify-content-between gap-2">
                <code class="fw-bold text-body text-break" style="font-size: 0.9rem;">
                  {{ info.databaseName }}
                </code>
                <button
                  type="button"
                  class="btn btn-sm btn-link text-secondary p-1 flex-shrink-0"
                  title="Copy Database Name"
                  @click="copyValue('Database Name', info.databaseName)"
                >
                  <i :class="copiedKey === 'Database Name' ? 'pi pi-check text-success' : 'pi pi-copy'"></i>
                </button>
              </div>
              <div v-if="info.databaseServer" class="d-flex align-items-center justify-content-between gap-2 mt-1">
                <span class="small text-secondary text-break">
                  Host: <code class="text-body fw-semibold">{{ info.databaseServer }}</code>
                </span>
                <button
                  type="button"
                  class="btn btn-sm btn-link text-secondary p-1 flex-shrink-0"
                  title="Copy Database Host"
                  @click="copyValue('Database Host', info.databaseServer)"
                >
                  <i :class="copiedKey === 'Database Host' ? 'pi pi-check text-success' : 'pi pi-copy'"></i>
                </button>
              </div>
            </template>

            <template v-else>
              <div class="fw-semibold text-body small text-break">
                {{ info.inferredDatabaseLabel }}
              </div>
              <p class="text-secondary mb-0 mt-1.5" style="font-size: 0.72rem; line-height: 1.4;">
                The backend hides its internal DB name by default. To show an exact name, set
                <code>DB_NAME</code> / <code>DB_SERVER</code> in Application Configuration,
                <code>DATABASE_NAME</code> / <code>DATABASE_SERVER</code> in Azure App Settings,
                <code>VITE_DB_NAME</code> / <code>VITE_DB_SERVER</code> in <code>.env</code>, or return
                <code>X-Database-Name</code> / <code>X-Database-Server</code> headers.
              </p>
            </template>
          </div>

          <div class="pt-2 border-top d-flex align-items-center justify-content-between flex-wrap gap-2 text-secondary" style="font-size: 0.74rem;">
            <span>API Status: <strong :class="isApiDown ? 'text-danger' : 'text-success'">{{ isApiDown ? 'Offline' : 'Online' }}</strong></span>
            <span v-if="info.lastObservedAt" class="font-monospace">Synced</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Technical Routing Summary -->
    <div class="rounded-3 bg-body border p-3 small">
      <div class="row g-2">
        <div class="col-12 col-sm-6 col-xl-4">
          <span class="text-secondary d-block" style="font-size: 0.72rem;">Environment</span>
          <span class="fw-semibold text-body">{{ info.environmentLabel }}</span>
        </div>
        <div class="col-12 col-sm-6 col-xl-4">
          <span class="text-secondary d-block" style="font-size: 0.72rem;">Client API Base</span>
          <code class="text-body">{{ info.clientBaseUrl }}</code>
        </div>
        <div class="col-12 col-sm-6 col-xl-4">
          <span class="text-secondary d-block" style="font-size: 0.72rem;">Routing Mode</span>
          <span class="fw-semibold text-body">{{ info.proxyModeLabel }}</span>
        </div>
        <div class="col-12 col-sm-6 col-xl-4">
          <span class="text-secondary d-block" style="font-size: 0.72rem;">Frontend Host</span>
          <span class="font-monospace text-body">{{ info.frontendHost }} ({{ info.buildMode }})</span>
        </div>
        <div class="col-12 col-sm-6 col-xl-8">
          <span class="text-secondary d-block" style="font-size: 0.72rem;">Failover Upstream</span>
          <span class="fw-semibold text-body">{{ info.failoverLabel }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  info: {
    type: Object,
    required: true
  },
  isRefreshing: {
    type: Boolean,
    default: false
  },
  isApiDown: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['refresh', 'copied'])

const copiedKey = ref('')

const envDisplayTag = computed(() =>
  String(props.info?.environmentLabel || props.info?.shortEnvTag || 'UNKNOWN').toUpperCase()
)

const envBadgeClass = computed(() => {
  const sev = props.info?.badgeSeverity
  if (sev === 'danger') {
    return 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'
  }
  if (sev === 'warning') {
    return 'bg-warning bg-opacity-10 text-warning-emphasis border-warning border-opacity-25'
  }
  return 'bg-info bg-opacity-10 text-info-emphasis border-info border-opacity-25'
})

const copyValue = async (label, value) => {
  if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(String(value))
    copiedKey.value = label
    emit('copied', { label, value: String(value) })
    setTimeout(() => {
      if (copiedKey.value === label) copiedKey.value = ''
    }, 2000)
  } catch {
    // Ignore clipboard permission errors
  }
}
</script>
