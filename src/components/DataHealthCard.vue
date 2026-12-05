<!-- Gene - Dec, 5, 2026: collapsible Data Health & Needs Attention summary card for the Executive Dashboard -->
<template>
  <div class="card shadow-sm border-0 rounded-4 p-3 p-md-4 bg-body sfa-tracker-data-health-card">
    <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap">
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <i
          class="pi"
          :class="headerIconClass"
          style="font-size: 1.05rem;"
          aria-hidden="true"
        ></i>
        <h3 class="fs-5 fw-bold text-body mb-0">Data Health &amp; Needs Attention</h3>
        <span
          v-if="!loading"
          class="badge rounded-pill border px-2.5 py-1 small fw-semibold"
          :class="statusBadgeClass"
        >
          {{ statusBadgeLabel }}
        </span>
        <span
          v-else
          class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25 px-2.5 py-1 small"
        >
          Scanning...
        </span>
      </div>

      <div class="d-flex align-items-center gap-2">
        <Button
          class="p-button-secondary p-button-sm p-button-outlined shadow-xs rounded-3"
          aria-label="Refresh health checks"
          v-tooltip.bottom="'Re-run health checks'"
          :loading="loading"
          @click="emit('refresh')"
        >
          <i v-if="!loading" class="pi pi-refresh" style="font-size: 0.78rem;"></i>
        </Button>

        <Button
          class="p-button-secondary p-button-sm p-button-outlined shadow-xs rounded-3"
          :aria-expanded="!collapsed"
          :aria-label="collapsed ? 'Expand Data Health card' : 'Collapse Data Health card'"
          @click="collapsed = !collapsed"
        >
          <i :class="['pi', collapsed ? 'pi-chevron-down' : 'pi-chevron-up']" style="font-size: 0.78rem;"></i>
        </Button>
      </div>
    </div>

    <div v-if="!collapsed" class="mt-3">
      <div
        v-if="!loading && normalizedItems.length === 0"
        class="alert alert-success py-2 px-3 mb-0 small rounded-3 d-flex align-items-center gap-2 sfa-tracker-data-health-all-clear"
        role="status"
      >
        <i class="pi pi-check-circle flex-shrink-0" aria-hidden="true"></i>
        <span>All clear. No silent assignment, permission, KYC, or plant flow warnings detected.</span>
      </div>

      <div v-else-if="normalizedItems.length > 0" class="row g-2">
        <div
          v-for="item in normalizedItems"
          :key="item.id"
          class="col-12 col-md-6 col-xl-4"
        >
          <button
            type="button"
            class="w-100 h-100 text-start p-3 rounded-3 border bg-body-tertiary d-flex flex-column gap-1.5 transition-all sfa-tracker-data-health-item"
            :class="itemBorderClass(item.severity)"
            @click="onSelectItem(item)"
          >
            <div class="d-flex align-items-center justify-content-between gap-2 w-100">
              <div class="d-flex align-items-center gap-2 min-w-0">
                <i
                  :class="['pi', item.icon || 'pi-exclamation-triangle', iconColorClass(item.severity), 'flex-shrink-0']"
                  aria-hidden="true"
                ></i>
                <span class="fw-semibold text-body small text-truncate">{{ item.title }}</span>
              </div>
              <span
                class="badge rounded-pill border fw-semibold flex-shrink-0"
                :class="countPillClass(item.severity)"
              >
                {{ item.count }}
              </span>
            </div>

            <div class="small text-secondary flex-grow-1" style="font-size: 0.78rem; line-height: 1.4;">
              {{ item.detail }}
            </div>

            <div class="d-flex align-items-center gap-1 small fw-semibold text-primary mt-1" style="font-size: 0.75rem;">
              <span>Inspect &amp; fix</span>
              <i class="pi pi-arrow-right" style="font-size: 0.68rem;" aria-hidden="true"></i>
            </div>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import { summarizeDataHealth } from '../utils/dataHealthSummary'

const props = defineProps({
  items: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['navigate', 'refresh'])

const collapsed = ref(false)

const normalizedItems = computed(() => (
  Array.isArray(props.items) ? props.items.filter(item => item && typeof item === 'object') : []
))

const summary = computed(() => summarizeDataHealth(normalizedItems.value))

const headerIconClass = computed(() => {
  if (props.loading) return 'pi-shield text-secondary'
  if (summary.value.dangerCount > 0) return 'pi-exclamation-circle text-danger'
  if (summary.value.itemCount > 0) return 'pi-exclamation-triangle text-warning'
  return 'pi-verified text-success'
})

const statusBadgeClass = computed(() => {
  if (summary.value.dangerCount > 0) {
    return 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'
  }
  if (summary.value.itemCount > 0) {
    return 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
  }
  return 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
})

const statusBadgeLabel = computed(() => {
  if (summary.value.itemCount === 0) return 'All Clear'
  return `${summary.value.itemCount} ${summary.value.itemCount === 1 ? 'area' : 'areas'} need attention`
})

const itemBorderClass = (severity) => {
  if (severity === 'danger') return 'border-danger border-opacity-25'
  if (severity === 'info') return 'border-info border-opacity-25'
  return 'border-warning border-opacity-25'
}

const iconColorClass = (severity) => {
  if (severity === 'danger') return 'text-danger'
  if (severity === 'info') return 'text-info'
  return 'text-warning'
}

const countPillClass = (severity) => {
  if (severity === 'danger') return 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'
  if (severity === 'info') return 'bg-info bg-opacity-10 text-info border-info border-opacity-25'
  return 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
}

const onSelectItem = (item) => {
  emit('navigate', {
    path: item.routePath || '/',
    query: item.routeQuery || {}
  })
}
</script>

<style scoped>
.sfa-tracker-data-health-item:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
}
</style>
